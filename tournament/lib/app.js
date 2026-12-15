/**
 * HTTP API shared by the local server (server.js) and Vercel (api/index.js).
 *   store   – lib/store.js (file or Postgres)
 *   notify  – async (state) => void, called after every public change (Socket.IO and/or Supabase)
 *   realtime – what the browser should use: { mode: 'socket' | 'supabase' | 'poll', supabase }
 */
const crypto = require('crypto');
const express = require('express');
const core = require('./core');

function createApp({ store, notify = async () => {}, realtime = { mode: 'poll' }, adminPassword, defaultPassword }) {
  const ADMIN_TOKEN = crypto.createHmac('sha256', adminPassword).update('tournament-admin').digest('hex');
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '5mb' }));

  const isAdmin = req => {
    const t = String(req.get('x-admin-token') || '');
    return t.length === ADMIN_TOKEN.length && crypto.timingSafeEqual(Buffer.from(t), Buffer.from(ADMIN_TOKEN));
  };
  const fail = (res, e) => {
    if (!e.status) console.error(e);
    res.status(e.status || (e.code ? 503 : 400)).json({ error: e.code ? 'Database unavailable, try again' : e.message });
  };
  // Apply a change, then tell every open phone.
  const change = async (fn, { silent = false } = {}) => {
    const out = await store.update(fn, { silent });
    if (!silent) await notify(out.state);
    return out;
  };

  app.get(['/health', '/api/health'], async (_req, res) => {
    try { await store.read(); res.json({ ok: true, storage: store.kind, realtime: realtime.mode }); }
    catch (e) { res.status(503).json({ ok: false, storage: store.kind, error: 'Database unreachable' }); }
  });

  // What the browser should use for live updates. Only public values (Supabase anon key is public by design).
  app.get('/api/config', (_req, res) => {
    res.set('Cache-Control', 'public, max-age=60');
    const sb = realtime.supabase;
    res.json({ realtime: realtime.mode, ...(sb ? { supabaseUrl: sb.url, supabaseAnonKey: sb.anonKey, channel: sb.channel } : {}) });
  });

  // Public scores. ?v=<version> responses are cached at the CDN so a thousand phones fetching the
  // same update cost one database read; ?fresh=… always skips the cache.
  app.get('/api/state', async (req, res) => {
    try {
      const st = core.publicState(await store.read());
      const v = +req.query.v || 0;
      if (req.query.fresh) res.set('Cache-Control', 'no-store');
      else if (v && st.updatedAt >= v) res.set('Cache-Control', 'public, max-age=0, s-maxage=300');
      else res.set('Cache-Control', 'public, max-age=0, s-maxage=2, stale-while-revalidate=10');
      res.json(st);
    } catch (e) { fail(res, e); }
  });

  app.post('/api/login', (req, res) => {
    if (String(req.body?.password || '') !== adminPassword) return res.status(401).json({ error: 'Wrong password' });
    res.json({ token: ADMIN_TOKEN, defaultPassword });
  });

  app.post('/api/action', async (req, res) => {
    if (!isAdmin(req)) return res.status(401).json({ error: 'Not logged in' });
    const { type, ...payload } = req.body || {};
    try {
      const { result } = await change(s => core.applyAction(s, type, payload, 'admin'));
      res.json({ ok: true, ...(result || {}) });
    } catch (e) { fail(res, e); }
  });

  app.get('/api/backup', async (req, res) => {
    if (!isAdmin(req)) return res.status(401).json({ error: 'Not logged in' });
    res.set('Cache-Control', 'no-store');
    try { res.json(await store.read()); } catch (e) { fail(res, e); }
  });

  app.get('/api/admin/scorers', async (req, res) => {
    if (!isAdmin(req)) return res.status(401).json({ error: 'Not logged in' });
    res.set('Cache-Control', 'no-store');
    try { res.json((await store.read()).scorers); } catch (e) { fail(res, e); }
  });

  // ---- Public team registration (spam-limited per device)
  app.post('/api/register', async (req, res) => {
    const key = 'reg:' + (req.ip || 'unknown');
    try {
      if (await store.isLocked(key)) return res.status(429).json({ error: 'Too many registrations from this device. Try again later.' });
      // not silent: the version bump pings open organiser screens so the new sign-up shows up live
      const { result } = await change(s => core.applyAction(s, 'submitRegistration', { reg: req.body }, 'public'));
      await store.failedPin(key); // counts submissions: 8 per 15 minutes per device
      res.json({ ok: true, ...result });
    } catch (e) { fail(res, e); }
  });
  app.get('/api/admin/registrations', async (req, res) => {
    if (!isAdmin(req)) return res.status(401).json({ error: 'Not logged in' });
    res.set('Cache-Control', 'no-store');
    try { res.json((await store.read()).registrations); } catch (e) { fail(res, e); }
  });

  // ---- Sideline scorers: 4-digit PIN, limited to the matches assigned to them
  app.post('/api/scorer/login', async (req, res) => {
    const ip = req.ip || 'unknown';
    try {
      if (await store.isLocked(ip)) return res.status(429).json({ error: 'Too many tries. Wait a few minutes.' });
      const pin = String(req.body?.pin || '').trim();
      const st = await store.read();
      const sc = /^\d{4}$/.test(pin) && st.scorers.find(x => x.pin === pin);
      if (!sc) { await store.failedPin(ip); return res.status(401).json({ error: 'Wrong PIN' }); }
      await store.clearPin(ip);
      if (sc.blocked) return res.status(403).json({ error: 'Your access was turned off by the organiser' });
      await change(s => core.applyAction(s, 'touchScorer', { id: sc.id }, 'scorer'), { silent: true }).catch(() => {});
      res.json({ token: core.scorerToken(sc, ADMIN_TOKEN), scorer: { id: sc.id, name: sc.name } });
    } catch (e) { fail(res, e); }
  });

  app.get('/api/scorer/me', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      const sc = core.scorerFromToken(await store.read(), req.get('x-scorer-token'), ADMIN_TOKEN);
      if (!sc) return res.status(401).json({ error: 'You were logged out by the organiser' });
      await change(s => core.applyAction(s, 'touchScorer', { id: sc.id }, 'scorer'), { silent: true }).catch(() => {});
      res.json({ id: sc.id, name: sc.name });
    } catch (e) { fail(res, e); }
  });

  app.post('/api/scorer/action', async (req, res) => {
    const { type, ...payload } = req.body || {};
    const token = req.get('x-scorer-token');
    try {
      // Re-check the token inside the locked transaction so a kick-out can't race an action.
      const { result } = await change(s => {
        const sc = core.scorerFromToken(s, token, ADMIN_TOKEN);
        if (!sc) throw new core.HttpError(401, 'You were logged out by the organiser');
        return core.applyScorerAction(s, sc, type, payload);
      });
      res.json({ ok: true, ...(result || {}) });
    } catch (e) { fail(res, e); }
  });

  return app;
}

module.exports = { createApp };

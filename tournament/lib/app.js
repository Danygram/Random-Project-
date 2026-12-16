/**
 * HTTP API shared by the local server (server.js) and Vercel (api/index.js).
 *   store   – lib/store.js (file or Postgres)
 *   notify  – async (state) => void, called after every public change (Socket.IO and/or Supabase)
 *   realtime – what the browser should use: { mode: 'socket' | 'supabase' | 'poll', supabase }
 */
const crypto = require('crypto');
const express = require('express');
const core = require('./core');
const { sampleSvg } = require('./samples');

function createApp({ store, notify = async () => {}, realtime = { mode: 'poll' }, adminPassword, defaultPassword }) {
  const ADMIN_TOKEN = crypto.createHmac('sha256', adminPassword).update('tournament-admin').digest('hex');
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '8mb' }));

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
  const BUILD = (process.env.VERCEL_GIT_COMMIT_SHA || process.env.BUILD_ID || '').slice(0, 12);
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
      if (BUILD) res.set('X-Build', BUILD); // lets open pages notice a new deploy and reload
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

  // ---- Gallery: photos are resized on the organiser's phone, stored by id, served with long CDN caching
  const decodeImage = dataUrl => {
    const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''));
    if (!m) throw new core.HttpError(400, 'Photo must be a JPEG, PNG or WebP image');
    const buf = Buffer.from(m[2], 'base64');
    if (buf.length > 3.5 * 1024 * 1024) throw new core.HttpError(413, 'Photo is too large');
    return { mime: m[1], buf };
  };
  app.post('/api/gallery/upload', async (req, res) => {
    if (!isAdmin(req)) return res.status(401).json({ error: 'Not logged in' });
    try {
      const full = decodeImage(req.body?.full), thumb = decodeImage(req.body?.thumb || req.body?.full);
      const id = crypto.randomBytes(8).toString('hex');
      await store.putImage(id, full.mime, full.buf);
      await store.putImage(id + '_t', thumb.mime, thumb.buf);
      await change(s => core.applyAction(s, 'addPhoto', { photo: { id, caption: req.body?.caption, tag: req.body?.tag, w: req.body?.w, h: req.body?.h } }, 'admin'));
      res.json({ ok: true, id });
    } catch (e) { fail(res, e); }
  });
  app.post('/api/gallery/delete', async (req, res) => {
    if (!isAdmin(req)) return res.status(401).json({ error: 'Not logged in' });
    try {
      const id = String(req.body?.id || '');
      await change(s => core.applyAction(s, 'deletePhoto', { id }, 'admin'));
      if (!id.startsWith('sample-')) { await store.deleteImage(id); await store.deleteImage(id + '_t'); }
      res.json({ ok: true });
    } catch (e) { fail(res, e); }
  });
  app.get('/api/gallery/img/:id', async (req, res) => {
    const id = String(req.params.id || '');
    try {
      const sm = /^sample-(\d)(_t)?$/.exec(id);
      if (sm) { // drawn on the fly in the tournament's team colours
        res.set('Content-Type', 'image/svg+xml'); res.set('Cache-Control', 'public, max-age=3600, s-maxage=86400');
        return res.send(sampleSvg(+sm[1], await store.read()));
      }
      if (!/^[a-f0-9]{16}(_t)?$/.test(id)) return res.status(404).end();
      const img = await store.getImage(id);
      if (!img) return res.status(404).end();
      res.set('Content-Type', img.mime); res.set('Cache-Control', 'public, max-age=31536000, immutable');
      res.send(img.data);
    } catch (e) { res.status(500).end(); }
  });

  // ---- Sideline scorers: join the lobby with name + phone; score only matches the organiser assigns
  app.post('/api/scorer/join', async (req, res) => {
    const key = 'join:' + (req.ip || 'unknown');
    try {
      if (await store.isLocked(key)) return res.status(429).json({ error: 'Too many tries. Wait a few minutes.' });
      await store.failedPin(key); // counts joins: 8 per 15 minutes per device
      const { state, result } = await change(s => core.applyAction(s, 'joinLobby', { name: req.body?.name, phone: req.body?.phone }, 'scorer'));
      const sc = state.scorers.find(x => x.id === result.id);
      res.json({ token: core.scorerToken(sc, ADMIN_TOKEN), scorer: { id: sc.id, name: sc.name } });
    } catch (e) { fail(res, e); }
  });

  app.get('/api/scorer/me', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      const sc = core.scorerFromToken(await store.read(), req.get('x-scorer-token'), ADMIN_TOKEN);
      if (!sc) return res.status(401).json({ error: 'You were logged out by the organiser' });
      await change(s => core.applyAction(s, 'touchScorer', { id: sc.id }, 'scorer'), { silent: true }).catch(() => {});
      res.json({ id: sc.id, name: sc.name, newDevice: !!sc.newDevice });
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

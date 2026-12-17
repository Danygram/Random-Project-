/**
 * HTTP API shared by the local server (server.js) and Vercel (api/index.js).
 *   store   – lib/store.js (file or Postgres)
 *   notify  – async (state, tid) => void, called after every public change (Socket.IO and/or Supabase)
 *
 * Two independent tournaments: 'main' (Senior, at /) and 'u16' (at /u16). Requests say which with
 * ?t=u16 (no t = main). Each has its own data; the scorer lobby is shared and lives in 'main'.
 *   realtime – what the browser should use: { mode: 'socket' | 'supabase' | 'poll', supabase }
 */
const crypto = require('crypto');
const express = require('express');
const core = require('./core');
const { sampleSvg } = require('./samples');

const TOURNAMENTS = ['main', 'u16'];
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
  // Which tournament a request is about. Unknown ids are refused rather than quietly sent to main.
  const tidOf = req => {
    const t = String(req.query.t || 'main');
    if (!TOURNAMENTS.includes(t)) throw new core.HttpError(404, 'Unknown tournament');
    return t;
  };
  // Apply a change, then tell every open phone (of that tournament).
  const change = async (fn, { silent = false, tid = 'main' } = {}) => {
    const out = await store.update(fn, { silent, tid });
    if (!silent) await notify(out.state, tid);
    return out;
  };
  // Shared scorer lobby: scorers are stored in 'main'. For another tournament, the lobby is lent to
  // the action (so assigning / scoring can check it) and never saved into that tournament's data.
  const withLobby = (lobby, fn) => s => {
    if (!lobby) return fn(s);
    const own = s.scorers; s.scorers = lobby;
    try { const out = fn(s); out.state.scorers = []; return out; } finally { if (s.scorers === lobby) s.scorers = own; }
  };
  const lobbyFor = async tid => tid === 'main' ? null : (await store.read('main')).scorers;
  const SCORER_ADMIN = ['allowScorerDevice', 'renameScorer', 'kickScorer', 'kickAllScorers', 'blockScorer', 'deleteScorer'];

  app.get(['/health', '/api/health'], async (_req, res) => {
    try { await store.read('main'); res.json({ ok: true, storage: store.kind, realtime: realtime.mode }); }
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
      const st = core.publicState(await store.read(tidOf(req)));
      const v = +req.query.v || 0;
      if (BUILD) res.set('X-Build', BUILD); // lets open pages notice a new deploy and reload
      if (req.query.fresh) res.set('Cache-Control', 'no-store');
      else if (v && st.updatedAt >= v) res.set('Cache-Control', 'public, max-age=0, s-maxage=300');
      else res.set('Cache-Control', 'public, max-age=0, s-maxage=2, stale-while-revalidate=10');
      res.json(st);
    } catch (e) { fail(res, e); }
  });

  // Small summary of a tournament for the "tap here for the other tournament" link.
  app.get('/api/summary', async (req, res) => {
    try {
      const s = await store.read(tidOf(req));
      const live = s.matches.filter(m => ['1h', 'ht', '2h'].includes(m.status)).length;
      const next = s.matches.filter(m => m.status === 'scheduled' && m.kickoff).sort((a, b) => a.kickoff.localeCompare(b.kickoff))[0];
      res.set('Cache-Control', 'public, max-age=0, must-revalidate, s-maxage=10');
      res.json({ name: s.tournament.name, live, played: s.matches.filter(m => m.status === 'ft').length, total: s.matches.length, teams: s.teams.length, next: next ? next.kickoff : null });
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
      const tid = tidOf(req);
      // Scorer-lobby actions always go to the shared lobby (main); deleting a scorer also frees
      // their matches in the other tournament(s).
      if (SCORER_ADMIN.includes(type)) {
        const { result } = await change(s => core.applyAction(s, type, payload, 'admin'), { tid: 'main' });
        if (type === 'deleteScorer') for (const t of TOURNAMENTS) if (t !== 'main') await change(s => core.applyAction(s, 'unassignScorer', { id: payload.id }, 'admin'), { tid: t });
        return res.json({ ok: true, ...(result || {}) });
      }
      const lobby = await lobbyFor(tid);
      const { result } = await change(withLobby(lobby, s => core.applyAction(s, type, payload, 'admin')), { tid });
      res.json({ ok: true, ...(result || {}) });
    } catch (e) { fail(res, e); }
  });

  app.get('/api/backup', async (req, res) => {
    if (!isAdmin(req)) return res.status(401).json({ error: 'Not logged in' });
    res.set('Cache-Control', 'no-store');
    try { res.json(await store.read(tidOf(req))); } catch (e) { fail(res, e); }
  });

  app.get('/api/admin/scorers', async (req, res) => {
    if (!isAdmin(req)) return res.status(401).json({ error: 'Not logged in' });
    res.set('Cache-Control', 'no-store');
    try { res.json((await store.read('main')).scorers); } catch (e) { fail(res, e); }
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
      await change(s => core.applyAction(s, 'addPhoto', { photo: { id, caption: req.body?.caption, tag: req.body?.tag, w: req.body?.w, h: req.body?.h } }, 'admin'), { tid: tidOf(req) });
      res.json({ ok: true, id });
    } catch (e) { fail(res, e); }
  });
  // Team logo: resized on the organiser's phone, stored like gallery photos, shown instead of the colour.
  app.post('/api/team/logo', async (req, res) => {
    if (!isAdmin(req)) return res.status(401).json({ error: 'Not logged in' });
    try {
      const tid = tidOf(req), teamId = String(req.body?.id || '');
      let logo = '';
      if (!req.body?.remove) {
        const img = decodeImage(req.body?.data);
        if (img.buf.length > 600 * 1024) throw new core.HttpError(413, 'Logo is too large');
        logo = crypto.randomBytes(8).toString('hex');
        await store.putImage(logo, img.mime, img.buf);
      }
      await change(s => core.applyAction(s, 'updateTeam', { team: { id: teamId, logo } }, 'admin'), { tid });
      res.json({ ok: true, logo });
    } catch (e) { fail(res, e); }
  });
  app.post('/api/gallery/delete', async (req, res) => {
    if (!isAdmin(req)) return res.status(401).json({ error: 'Not logged in' });
    try {
      const id = String(req.body?.id || '');
      await change(s => core.applyAction(s, 'deletePhoto', { id }, 'admin'), { tid: tidOf(req) });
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
        return res.send(sampleSvg(+sm[1], await store.read(tidOf(req))));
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
      // matches given to scorers in the other tournament(s) count too (new-phone protection)
      const busyIds = [];
      for (const t of TOURNAMENTS) if (t !== 'main') for (const m of (await store.read(t)).matches) if (m.scorerId && m.status !== 'ft') busyIds.push(m.scorerId);
      const { state, result } = await change(s => core.applyAction(s, 'joinLobby', { name: req.body?.name, phone: req.body?.phone, busyIds }, 'scorer'), { tid: 'main' });
      const sc = state.scorers.find(x => x.id === result.id);
      res.json({ token: core.scorerToken(sc, ADMIN_TOKEN), scorer: { id: sc.id, name: sc.name } });
    } catch (e) { fail(res, e); }
  });

  app.get('/api/scorer/me', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      const sc = core.scorerFromToken(await store.read('main'), req.get('x-scorer-token'), ADMIN_TOKEN);
      if (!sc) return res.status(401).json({ error: 'You were logged out by the organiser' });
      await change(s => core.applyAction(s, 'touchScorer', { id: sc.id }, 'scorer'), { silent: true, tid: 'main' }).catch(() => {});
      // unfinished matches this scorer has, per tournament (so the pad can send them to the right one)
      const matches = {};
      for (const t of TOURNAMENTS) matches[t] = (await store.read(t)).matches.filter(m => m.scorerId === sc.id && m.status !== 'ft').length;
      res.json({ id: sc.id, name: sc.name, newDevice: !!sc.newDevice, matches });
    } catch (e) { fail(res, e); }
  });

  app.post('/api/scorer/action', async (req, res) => {
    const { type, ...payload } = req.body || {};
    const token = req.get('x-scorer-token');
    try {
      const tid = tidOf(req);
      const lobby = await lobbyFor(tid);
      // Main: re-check the token inside the locked transaction so a kick-out can't race an action.
      // Other tournaments: checked against the shared lobby read just before.
      const { result } = await change(withLobby(lobby, s => {
        const sc = core.scorerFromToken(s, token, ADMIN_TOKEN);
        if (!sc) throw new core.HttpError(401, 'You were logged out by the organiser');
        return core.applyScorerAction(s, sc, type, payload);
      }), { tid });
      res.json({ ok: true, ...(result || {}) });
    } catch (e) { fail(res, e); }
  });

  return app;
}

module.exports = { createApp, TOURNAMENTS };

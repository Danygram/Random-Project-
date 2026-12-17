/**
 * Tournament Live — long-running server (local development, Render, any VPS).
 * Serves public/, the API (lib/app.js) and live updates over Socket.IO.
 * For Vercel + Supabase, see api/index.js and DEPLOY.md.
 *
 * Env: ADMIN_PASSWORD, DATABASE_URL (optional Postgres, e.g. Supabase), DATA_FILE, PORT,
 *      SUPABASE_URL + SUPABASE_ANON_KEY (+ SUPABASE_SERVICE_ROLE_KEY) to also broadcast via Supabase.
 */
const path = require('path');
const http = require('http');
const express = require('express');
const { Server } = require('socket.io');
const { createApp, TOURNAMENTS } = require('./lib/app');
const { createStore } = require('./lib/store');
const { publicState } = require('./lib/core');
const { supabaseConfig, supabaseBroadcast } = require('./lib/realtime');

const PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin';
const store = createStore({
  databaseUrl: process.env.DATABASE_URL || process.env.POSTGRES_URL || '',
  dataFile: process.env.DATA_FILE || path.join(__dirname, 'data', 'tournament.json'),
});
const supabase = supabaseConfig();

let io;
const app = createApp({
  store,
  adminPassword: ADMIN_PASSWORD,
  defaultPassword: !process.env.ADMIN_PASSWORD,
  realtime: { mode: 'socket' },
  notify: async (state, tid = 'main') => {
    io.emit(tid === 'main' ? 'state' : `state:${tid}`, publicState(state));
    await supabaseBroadcast(supabase, state.updatedAt, tid);
  },
});
const root = express();
root.use(express.static(path.join(__dirname, 'public')));
// Each extra tournament has its own address (e.g. /u16) serving the same app.
root.get(TOURNAMENTS.filter(t => t !== 'main').flatMap(t => [`/${t}`, `/${t}/`]), (_req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
root.use(app);
const server = http.createServer(root);
io = new Server(server);
io.on('connection', async socket => { for (const t of TOURNAMENTS) try { socket.emit(t === 'main' ? 'state' : `state:${t}`, publicState(await store.read(t))); } catch {} });

store.read('main').then(() => server.listen(PORT, () => {
  console.log(`Tournament Live on http://localhost:${PORT} (storage: ${store.kind})`);
  if (!process.env.ADMIN_PASSWORD) console.log('WARNING: ADMIN_PASSWORD not set — using "admin"');
}));

/**
 * Tournament Live — Vercel serverless entry point.
 * Every /api/* request (see vercel.json) is handled by the shared Express app.
 * Data: Supabase Postgres (DATABASE_URL or POSTGRES_URL). Live updates: Supabase Realtime broadcast.
 */
const { createApp } = require('../lib/app');
const { createStore } = require('../lib/store');
const { supabaseConfig, supabaseBroadcast } = require('../lib/realtime');

const databaseUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL || '';
const supabase = supabaseConfig();

let app;
if (!databaseUrl) {
  // Serverless functions have no lasting disk, so refuse to run without a database.
  const express = require('express');
  app = express();
  app.all('*', (_req, res) => res.status(500).json({ error: 'Database not configured. Set DATABASE_URL (Supabase connection string) in Vercel › Settings › Environment Variables.' }));
} else {
  app = createApp({
    store: createStore({ databaseUrl }),
    adminPassword: process.env.ADMIN_PASSWORD || 'admin',
    defaultPassword: !process.env.ADMIN_PASSWORD,
    realtime: supabase ? { mode: 'supabase', supabase } : { mode: 'poll' },
    notify: (state, tid) => supabaseBroadcast(supabase, state.updatedAt, tid),
  });
}

module.exports = app;

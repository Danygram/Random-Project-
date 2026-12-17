/**
 * Storage for the tournament document.
 *  - Postgres (Supabase or any Postgres): DATABASE_URL / POSTGRES_URL. Every change runs in a
 *    transaction with SELECT … FOR UPDATE, so two scorers saving at once never overwrite each other.
 *  - JSON file: local development / single server.
 * Both expose: read(tid), update(fn, { silent, tid }), and PIN-attempt tracking for scorer logins.
 * tid picks the tournament: 'main' (the original one) or another id such as 'u16'. Each is its own
 * document (its own row / file), so the two tournaments never touch each other's data.
 */
const fs = require('fs');
const path = require('path');
const core = require('./core');

const LOCK_AFTER = 8;          // wrong PINs …
const LOCK_MINUTES = 15;       // … locks that device for this long

// ---------------------------------------------------------------- file store
const fresh = tid => tid === 'main' ? core.newDemoState() : core.newEmptyState(tid.toUpperCase() + ' Tournament');
function createFileStore(file) {
  const states = new Map();
  let queue = Promise.resolve();
  const tries = new Map();
  const fileFor = tid => tid === 'main' ? file : file.replace(/(\.json)?$/, `-${tid}.json`);
  const load = tid => {
    if (states.has(tid)) return states.get(tid);
    let st;
    try { st = core.migrateState(JSON.parse(fs.readFileSync(fileFor(tid), 'utf8'))); }
    catch { st = fresh(tid); write(tid, st); }
    states.set(tid, st);
    return st;
  };
  const write = (tid, st) => {
    const f = fileFor(tid);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f + '.tmp', JSON.stringify(st));
    fs.renameSync(f + '.tmp', f);
  };
  return {
    kind: 'file',
    async read(tid = 'main') { return load(tid); },
    update(fn, { silent = false, tid = 'main' } = {}) {
      const job = queue.then(() => {
        const { state: next, result } = fn(load(tid));
        if (!silent) next.updatedAt = Math.max(Date.now(), (next.updatedAt || 0) + 1);
        states.set(tid, next);
        write(tid, next);
        return { state: next, result };
      });
      queue = job.catch(() => {});
      return job;
    },
    async isLocked(ip) { const r = tries.get(ip); return !!r && r.until > Date.now(); },
    async failedPin(ip) {
      const r = tries.get(ip) || { n: 0, until: 0 };
      r.n++; if (r.n >= LOCK_AFTER) { r.until = Date.now() + LOCK_MINUTES * 60000; r.n = 0; }
      tries.set(ip, r);
    },
    async clearPin(ip) { tries.delete(ip); },
    // gallery photos live next to the data file
    async putImage(id, mime, buf) { const d = path.join(path.dirname(file), 'gallery'); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, id), buf); fs.writeFileSync(path.join(d, id + '.mime'), mime); },
    async getImage(id) { const d = path.join(path.dirname(file), 'gallery'); try { return { mime: fs.readFileSync(path.join(d, id + '.mime'), 'utf8'), data: fs.readFileSync(path.join(d, id)) }; } catch { return null; } },
    async deleteImage(id) { const d = path.join(path.dirname(file), 'gallery'); for (const f of [id, id + '.mime']) try { fs.unlinkSync(path.join(d, f)); } catch {} },
  };
}

// ---------------------------------------------------------------- Postgres store
// Supabase's pooled connection string carries sslmode=require; node-postgres would then insist on
// verifying Supabase's certificate chain, so we strip it and set TLS options ourselves.
function pgConfig(url) {
  const u = new URL(url);
  const local = ['localhost', '127.0.0.1'].includes(u.hostname);
  for (const k of ['sslmode', 'sslrootcert', 'supa', 'pgbouncer']) u.searchParams.delete(k);
  return { connectionString: u.toString(), ssl: local ? false : { rejectUnauthorized: false }, max: 2, idleTimeoutMillis: 10000, connectionTimeoutMillis: 8000 };
}

function createPgStore(url) {
  const { Pool } = require('pg');
  // Reuse one pool per warm serverless instance.
  const key = '__tournamentPool:' + url;
  const pool = global[key] || (global[key] = new Pool(pgConfig(url)));
  let ready = global[key + ':ready'];
  const init = () => (ready ||= (global[key + ':ready'] = (async () => {
    await pool.query(`CREATE TABLE IF NOT EXISTS tournament_state (
      id TEXT PRIMARY KEY, data JSONB NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
    await pool.query(`CREATE TABLE IF NOT EXISTS scorer_login_attempts (
      ip TEXT PRIMARY KEY, n INT NOT NULL DEFAULT 0, locked_until TIMESTAMPTZ)`);
    await pool.query(`CREATE TABLE IF NOT EXISTS gallery_images (
      id TEXT PRIMARY KEY, mime TEXT NOT NULL, data BYTEA NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
    // Supabase exposes tables through its public API; RLS with no policies keeps them private.
    try { await pool.query('ALTER TABLE tournament_state ENABLE ROW LEVEL SECURITY'); await pool.query('ALTER TABLE scorer_login_attempts ENABLE ROW LEVEL SECURITY'); await pool.query('ALTER TABLE gallery_images ENABLE ROW LEVEL SECURITY'); } catch {}
    await pool.query(`INSERT INTO tournament_state (id, data) VALUES ('main', $1) ON CONFLICT (id) DO NOTHING`, [JSON.stringify(core.newDemoState())]);
  })().catch(e => { ready = global[key + ':ready'] = null; throw e; })));
  // Other tournaments (e.g. 'u16') get their own row the first time they're opened.
  const made = global[key + ':made'] || (global[key + ':made'] = new Set(['main']));
  const ensure = async tid => {
    await init();
    if (made.has(tid)) return;
    await pool.query(`INSERT INTO tournament_state (id, data) VALUES ($1, $2) ON CONFLICT (id) DO NOTHING`, [tid, JSON.stringify(fresh(tid))]);
    made.add(tid);
  };

  return {
    kind: 'postgres',
    async read(tid = 'main') {
      await ensure(tid);
      const { rows } = await pool.query(`SELECT data FROM tournament_state WHERE id = $1`, [tid]);
      return core.migrateState(rows[0].data);
    },
    async update(fn, { silent = false, tid = 'main' } = {}) {
      await ensure(tid);
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const { rows } = await client.query(`SELECT data FROM tournament_state WHERE id = $1 FOR UPDATE`, [tid]);
        const { state, result } = fn(core.migrateState(rows[0].data));
        if (!silent) state.updatedAt = Math.max(Date.now(), (state.updatedAt || 0) + 1);
        await client.query(`UPDATE tournament_state SET data = $1, updated_at = now() WHERE id = $2`, [JSON.stringify(state), tid]);
        await client.query('COMMIT');
        return { state, result };
      } catch (e) {
        try { await client.query('ROLLBACK'); } catch {}
        throw e;
      } finally { client.release(); }
    },
    async isLocked(ip) {
      await init();
      const { rows } = await pool.query(`SELECT 1 FROM scorer_login_attempts WHERE ip = $1 AND locked_until > now()`, [ip]);
      return rows.length > 0;
    },
    async failedPin(ip) {
      await init();
      await pool.query(`INSERT INTO scorer_login_attempts (ip, n) VALUES ($1, 1)
        ON CONFLICT (ip) DO UPDATE SET
          n = CASE WHEN scorer_login_attempts.n + 1 >= ${LOCK_AFTER} THEN 0 ELSE scorer_login_attempts.n + 1 END,
          locked_until = CASE WHEN scorer_login_attempts.n + 1 >= ${LOCK_AFTER} THEN now() + interval '${LOCK_MINUTES} minutes' ELSE scorer_login_attempts.locked_until END`, [ip]);
    },
    async clearPin(ip) { await init(); await pool.query(`DELETE FROM scorer_login_attempts WHERE ip = $1`, [ip]); },
    // gallery photos are stored in the database (served through the CDN with long caching)
    async putImage(id, mime, buf) { await init(); await pool.query(`INSERT INTO gallery_images (id, mime, data) VALUES ($1, $2, $3) ON CONFLICT (id) DO UPDATE SET mime = EXCLUDED.mime, data = EXCLUDED.data`, [id, mime, buf]); },
    async getImage(id) { await init(); const { rows } = await pool.query(`SELECT mime, data FROM gallery_images WHERE id = $1`, [id]); return rows[0] || null; },
    async deleteImage(id) { await init(); await pool.query(`DELETE FROM gallery_images WHERE id = $1`, [id]); },
  };
}

function createStore({ databaseUrl, dataFile }) {
  return databaseUrl ? createPgStore(databaseUrl) : createFileStore(dataFile);
}

module.exports = { createStore, createFileStore, createPgStore };

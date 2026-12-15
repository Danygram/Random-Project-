/**
 * Tournament Live — server
 * ------------------------
 * One tournament per deployment. Public visitors see fixtures, live scores,
 * standings, bracket and top scorers, pushed in real time over Socket.IO.
 * Admins (ADMIN_PASSWORD) update everything from /#/admin.
 *
 * State is a single JSON document saved to DATA_FILE after every change.
 */

const fs = require('fs');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const express = require('express');
const { Server } = require('socket.io');

const PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin';
const DATA_FILE = process.env.DATA_FILE || path.join(__dirname, 'data', 'tournament.json');
const ADMIN_TOKEN = crypto.createHmac('sha256', ADMIN_PASSWORD).update('tournament-admin').digest('hex');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.json({ limit: '5mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

const uid = () => crypto.randomBytes(5).toString('hex');

function emptyState() {
  return {
    tournament: {
      name: 'My Tournament',
      subtitle: '',
      location: '',
      dates: '',
      halfMinutes: 10,
      playersPerSide: 7,   // 5s, 6s, 7s ... 11s
      squadMax: 0,         // 0 = no limit
      rollingSubs: true,
      referees: [],
      scorerControls: null, // null = everything allowed; else { goal: true, assist: false, ... }
      pointsWin: 3,
      pointsDraw: 1,
      announcement: '',
    },
    teams: [],
    matches: [],
    scorers: [], // { id, name, pin } — sideline data-entry people (never sent to the public)
    updatedAt: Date.now(),
  };
}

function demoState() {
  const s = emptyState();
  s.tournament = {
    ...s.tournament,
    name: 'Champions Cup 2026',
    subtitle: '7-a-side Football Tournament',
    location: 'City Sports Arena',
    dates: '20 Dec 2026',
    referees: ['John Mathew', 'Ahmed Khan', 'Rahul Nair'],
    playersPerSide: 7, squadMax: 12, halfMinutes: 10, rollingSubs: true,
    announcement: 'Welcome! Group games are 2 × 10 minutes, 7-a-side. Top 2 from each group go to the semi-finals.',
  };
  const names = [
    ['Red Lions', 'A', '#e53935'], ['Blue Sharks', 'A', '#1e88e5'], ['Green Eagles', 'A', '#43a047'], ['Golden Bulls', 'A', '#f9a825'],
    ['Black Panthers', 'B', '#37474f'], ['White Wolves', 'B', '#90a4ae'], ['Orange Tigers', 'B', '#fb8c00'], ['Purple Falcons', 'B', '#8e24aa'],
  ];
  s.teams = names.map(([name, group, color]) => ({ id: uid(), name, short: name.split(' ').map(w => w[0]).join('').toUpperCase(), group, color }));
  const first = ['Alex', 'Ben', 'Chris', 'Dan', 'Eli', 'Finn', 'Gabe', 'Hari', 'Ivan', 'Jay', 'Kai', 'Leo', 'Max', 'Nico'];
  const surnames = ['Shah', 'Khan', 'Silva', 'Ortiz', 'Brown', 'Nair', 'Costa', 'Ali', 'Reyes', 'Mehta', 'Lopez', 'Das', 'Park', 'Hill'];
  const pos = ['GK', 'DF', 'DF', 'MF', 'MF', 'FW', 'FW', 'GK', 'DF', 'MF'];
  s.teams.forEach((t, ti) => {
    t.players = pos.map((p, i) => ({ id: uid(), name: `${first[(i + ti * 3) % 14]} ${surnames[(i * 5 + ti) % 14]}`, number: String(i === 0 ? 1 : i + 2), pos: p }));
    t.formation = '2-2-2';
    t.starters = t.players.slice(0, 7).map(p => p.id);
  });
  const start = new Date();
  start.setHours(start.getHours() + 1, 0, 0, 0);
  generateGroupFixtures(s, { groups: ['A', 'B'], legs: 1, start: start.toISOString(), interval: 25, pitches: 2 });
  const last = Math.max(...s.matches.map(m => +new Date(m.kickoff)));
  const ko = (round, home, away, off) => s.matches.push(newMatch({
    stage: 'knockout', round, homeLabel: home, awayLabel: away,
    kickoff: new Date(last + off * 60000).toISOString(), pitch: 'Pitch 1',
  }));
  ko('Semi-final', '1st Group A', '2nd Group B', 30);
  ko('Semi-final', '1st Group B', '2nd Group A', 30);
  ko('Final', 'Winner SF1', 'Winner SF2', 60);
  return s;
}

function newMatch(p = {}) {
  return {
    id: uid(),
    stage: p.stage || 'group',
    group: p.group || '',
    round: p.round || '',
    home: p.home || null,
    away: p.away || null,
    homeLabel: p.homeLabel || '',
    awayLabel: p.awayLabel || '',
    kickoff: p.kickoff || '',
    pitch: p.pitch || '',
    referee: p.referee || '',
    status: 'scheduled', // scheduled | 1h | ht | 2h | ft
    clockStart: null,
    clockOffset: 0,
    penalties: null, // { home, away }
    lineups: { home: null, away: null }, // { formation, starters: [playerId], subs: [playerId] }
    stats: null, // manual override { home: {possession, shots, ...}, away: {...} }
    scorerId: null, // sideline scorer allowed to enter this match
    poss: { home: 0, away: 0, side: null, since: null }, // live possession clock (ms)
    events: [], // { id, type: goal|og|yellow|red, side: home|away, player, minute }
  };
}

// ---------------------------------------------------------------------------
// Storage: Postgres when DATABASE_URL is set (permanent), else a JSON file.
// The whole tournament is one JSON document, saved after every change.
// ---------------------------------------------------------------------------

const DATABASE_URL = process.env.DATABASE_URL || '';
let pool = null;
let state;

async function loadState() {
  if (DATABASE_URL) {
    const { Pool } = require('pg');
    const local = /@(localhost|127\.0\.0\.1)[:/]/.test(DATABASE_URL) || /host=\/|localhost/.test(DATABASE_URL.split('@')[1] || '');
    pool = new Pool({ connectionString: DATABASE_URL, ssl: local ? false : { rejectUnauthorized: false }, max: 3 });
    await pool.query(`CREATE TABLE IF NOT EXISTS tournament_state (
      id TEXT PRIMARY KEY, data JSONB NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
    const { rows } = await pool.query("SELECT data FROM tournament_state WHERE id = 'main'");
    if (rows[0]) { state = rows[0].data; migrate(); console.log('Loaded tournament from Postgres'); return; }
    state = demoState(); save(); console.log('Postgres empty — created demo tournament'); return;
  }
  try {
    state = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    migrate();
  } catch {
    state = demoState();
    save();
  }
}

// Postgres writes are serialised and coalesced: only the latest state is written.
let dbBusy = false, dbDirty = false;
async function flushDb() {
  if (!pool || dbBusy) { dbDirty = true; return; }
  dbBusy = true; dbDirty = false;
  try {
    await pool.query(
      `INSERT INTO tournament_state (id, data, updated_at) VALUES ('main', $1, now())
       ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`, [JSON.stringify(state)]);
  } catch (e) { console.error('DB save failed, retrying:', e.message); setTimeout(() => { dbDirty = true; flushDb(); }, 3000); }
  dbBusy = false;
  if (dbDirty) flushDb();
}

// Bring older saved data up to the current shape.
function migrate() {
  state.tournament = { ...emptyState().tournament, ...state.tournament };
  state.scorers ||= [];
  for (const sc of state.scorers) { sc.ver ||= 0; sc.blocked = !!sc.blocked; }
  for (const t of state.teams) { t.players ||= []; t.formation ||= ''; t.starters ||= []; }
  for (const m of state.matches) { m.scorerId ||= null; m.poss ||= { home: 0, away: 0, side: null, since: null }; m.referee ||= ''; m.lineups ||= { home: null, away: null }; if (m.stats === undefined) m.stats = null; }
}

function save() {
  state.updatedAt = Date.now();
  if (pool) { dbDirty = true; flushDb(); return; }
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  const tmp = DATA_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(state));
  fs.renameSync(tmp, DATA_FILE);
}

// ---------------------------------------------------------------------------
// Fixture generation (round robin, circle method)
// ---------------------------------------------------------------------------

function roundRobin(ids) {
  const list = [...ids];
  if (list.length % 2) list.push(null);
  const n = list.length;
  const rounds = [];
  for (let r = 0; r < n - 1; r++) {
    const pairs = [];
    for (let i = 0; i < n / 2; i++) {
      const a = list[i], b = list[n - 1 - i];
      if (a && b) pairs.push(r % 2 ? [b, a] : [a, b]);
    }
    rounds.push(pairs);
    list.splice(1, 0, list.pop());
  }
  return rounds;
}

function generateGroupFixtures(s, { groups, legs = 1, start, interval = 20, pitches = 1, replace = true }) {
  groups = groups && groups.length ? groups : [...new Set(s.teams.map(t => t.group).filter(Boolean))];
  if (replace) s.matches = s.matches.filter(m => !(m.stage === 'group' && groups.includes(m.group) && m.status === 'scheduled' && !m.events.length));
  const perGroup = groups.map(g => {
    let rounds = roundRobin(s.teams.filter(t => t.group === g).map(t => t.id));
    if (legs === 2) rounds = rounds.concat(rounds.map(r => r.map(([a, b]) => [b, a])));
    return { g, rounds };
  });
  const maxRounds = Math.max(0, ...perGroup.map(x => x.rounds.length));
  const ordered = [];
  for (let r = 0; r < maxRounds; r++) {
    for (const { g, rounds } of perGroup) for (const [home, away] of rounds[r] || []) ordered.push({ g, r, home, away });
  }
  const t0 = start ? new Date(start).getTime() : NaN;
  const refs = s.tournament.referees || [];
  pitches = Math.max(1, +pitches || 1);
  ordered.forEach((f, i) => {
    s.matches.push(newMatch({
      stage: 'group', group: f.g, round: `Round ${f.r + 1}`, home: f.home, away: f.away,
      kickoff: isNaN(t0) ? '' : new Date(t0 + Math.floor(i / pitches) * interval * 60000).toISOString(),
      pitch: pitches > 1 ? `Pitch ${(i % pitches) + 1}` : '',
      referee: refs.length ? refs[i % refs.length] : '',
    }));
  });
  return ordered.length;
}

// ---------------------------------------------------------------------------
// Admin actions
// ---------------------------------------------------------------------------

const findMatch = id => {
  const m = state.matches.find(x => x.id === id);
  if (!m) throw new Error('Match not found');
  return m;
};
const clean = v => String(v ?? '').trim().slice(0, 120);
const EVENT_TYPES = ['goal', 'og', 'yellow', 'red', 'shot_on', 'shot_off', 'save', 'interception', 'tackle', 'foul', 'corner', 'offside'];
// What a sideline scorer may record. The organiser picks these in Settings › Scorer settings.
const SCORER_CONTROLS = ['clock', 'possession', 'goal', 'assist', 'og', 'shot_off', 'shot_on', 'save', 'interception', 'tackle', 'foul', 'yellow', 'red', 'corner', 'offside'];
const allowed = key => { const c = state.tournament.scorerControls; return !c || !!c[key]; };
function scorerMayDo(type, payload, m) {
  if (type === 'setStatus') return allowed('clock');
  if (type === 'setPossession') return allowed('possession');
  if (type === 'setAssist') return allowed('assist');
  if (type === 'addEvent') {
    const t = payload.event?.type;
    if (!SCORER_CONTROLS.includes(t) || !allowed(t)) return false;
    if (t === 'goal' && payload.event.assist && !allowed('assist')) return false;
    return true;
  }
  if (type === 'removeEvent') { // may only undo event types they're allowed to enter
    const e = m.events.find(x => x.id === payload.eventId);
    return !!e && allowed(e.type);
  }
  return false;
}
function scorerName(name) {
  const n = clean(name);
  if (n.length < 2) throw new Error('Scorer name is required (at least 2 letters)');
  return n;
}
function findScorer(id) {
  const sc = state.scorers.find(x => x.id === id);
  if (!sc) throw new Error('Scorer not found');
  return sc;
}
function newPin() {
  const used = new Set((state?.scorers || []).map(x => x.pin));
  let pin;
  do pin = String(crypto.randomInt(0, 10000)).padStart(4, '0'); while (used.has(pin));
  return pin;
}
function stopPossession(m) {
  if (m.poss?.side && m.poss.since) m.poss[m.poss.side] += Date.now() - m.poss.since;
  if (m.poss) { m.poss.side = null; m.poss.since = null; }
}
const STAT_KEYS = ['possession', 'shots', 'shotsOnTarget', 'corners', 'fouls', 'offsides', 'saves', 'passes', 'interceptions', 'tackles'];
const cleanFormation = f => (String(f || '').match(/\d+/g) || []).slice(0, 6).join('-') || '';
const MATCH_FIELDS = ['stage', 'group', 'round', 'home', 'away', 'homeLabel', 'awayLabel', 'kickoff', 'pitch', 'referee'];

const actions = {
  saveTournament({ tournament }) {
    const t = state.tournament;
    for (const k of ['name', 'subtitle', 'location', 'dates']) if (k in tournament) t[k] = clean(tournament[k]);
    if ('announcement' in tournament) t.announcement = String(tournament.announcement || '').slice(0, 1000);
    for (const k of ['halfMinutes', 'pointsWin', 'pointsDraw', 'squadMax']) if (k in tournament) t[k] = Math.max(0, +tournament[k] || 0);
    if ('playersPerSide' in tournament) t.playersPerSide = Math.min(11, Math.max(3, +tournament.playersPerSide || 7));
    if ('rollingSubs' in tournament) t.rollingSubs = !!tournament.rollingSubs && tournament.rollingSubs !== 'false';
    if ('referees' in tournament) {
      const list = Array.isArray(tournament.referees) ? tournament.referees : String(tournament.referees || '').split('\n');
      t.referees = [...new Set(list.map(clean).filter(Boolean))].slice(0, 50);
    }
  },
  addTeam({ team }) {
    if (!clean(team.name)) throw new Error('Team name required');
    state.teams.push({ id: uid(), name: clean(team.name), short: clean(team.short).slice(0, 4).toUpperCase(), group: clean(team.group).toUpperCase(), color: clean(team.color) || '#1e88e5', players: [], formation: '', starters: [] });
  },
  updateTeam({ team }) {
    const t = state.teams.find(x => x.id === team.id);
    if (!t) throw new Error('Team not found');
    if ('name' in team) t.name = clean(team.name) || t.name;
    if ('short' in team) t.short = clean(team.short).slice(0, 4).toUpperCase();
    if ('group' in team) t.group = clean(team.group).toUpperCase();
    if ('color' in team) t.color = clean(team.color) || t.color;
  },
  saveSquad({ id, players, formation, starters }) {
    const t = state.teams.find(x => x.id === id);
    if (!t) throw new Error('Team not found');
    const max = state.tournament.squadMax || 60;
    const named = (players || []).filter(p => clean(p.name));
    if (named.length > max) throw new Error(`Squad limit is ${max} players`);
    t.players = named.slice(0, 60).map(p => ({
      id: p.id || uid(), name: clean(p.name), number: clean(p.number).slice(0, 3), pos: clean(p.pos).slice(0, 3).toUpperCase(),
    }));
    const ids = new Set(t.players.map(p => p.id));
    if (formation !== undefined) t.formation = cleanFormation(formation);
    if (starters !== undefined) t.starters = (starters || []).map(x => (ids.has(x) ? x : null));
  },
  saveLineup({ id, side, lineup, asDefault }) {
    const m = findMatch(id);
    if (!['home', 'away'].includes(side)) throw new Error('Bad side');
    if (!lineup) { m.lineups[side] = null; return; }
    const formation = cleanFormation(lineup.formation);
    const starters = (lineup.starters || []).map(x => x || null);
    const subs = (lineup.subs || []).filter(Boolean);
    m.lineups = m.lineups || { home: null, away: null };
    m.lineups[side] = { formation, starters, subs };
    const t = state.teams.find(x => x.id === m[side]);
    if (asDefault && t) { t.formation = formation; t.starters = starters; }
  },
  saveStats({ id, stats }) {
    const m = findMatch(id);
    if (!stats) { m.stats = null; return; }
    const out = { home: {}, away: {} };
    for (const side of ['home', 'away']) for (const k of STAT_KEYS) {
      const v = stats[side]?.[k];
      if (v !== '' && v != null && !isNaN(+v)) out[side][k] = Math.max(0, Math.round(+v));
    }
    if (out.home.possession != null && out.away.possession == null) out.away.possession = Math.max(0, 100 - out.home.possession);
    m.stats = out;
  },
  addScorer({ name }) {
    const n = scorerName(name);
    if (state.scorers.some(x => x.name.toLowerCase() === n.toLowerCase())) throw new Error('A scorer with this name already exists');
    state.scorers.push({ id: uid(), name: n, pin: newPin(), ver: 0, blocked: false });
  },
  updateScorer({ id, name, newPin: regen }) {
    const sc = findScorer(id);
    if (name !== undefined) sc.name = scorerName(name);
    if (regen) { sc.pin = newPin(); sc.ver++; } // old PIN and open sessions stop working immediately
  },
  // Kick out: ends the scorer's session now; their next tap logs them out. PIN unchanged.
  setScorerControls({ controls }) {
    const out = {};
    for (const k of SCORER_CONTROLS) out[k] = !!controls?.[k];
    state.tournament.scorerControls = out;
  },
  kickScorer({ id }) { findScorer(id).ver++; },
  kickAllScorers() { for (const sc of state.scorers) sc.ver++; },
  // Block: kicks out and refuses the PIN until unblocked.
  blockScorer({ id, blocked }) { const sc = findScorer(id); sc.blocked = !!blocked; if (sc.blocked) sc.ver++; },
  deleteScorer({ id }) {
    state.scorers = state.scorers.filter(x => x.id !== id);
    for (const m of state.matches) if (m.scorerId === id) m.scorerId = null;
  },
  assignScorer({ id, scorerId }) {
    const m = findMatch(id);
    if (scorerId && !state.scorers.some(x => x.id === scorerId)) throw new Error('Scorer not found');
    m.scorerId = scorerId || null;
  },
  assignScorerPitch({ pitch, scorerId }) {
    if (scorerId && !state.scorers.some(x => x.id === scorerId)) throw new Error('Scorer not found');
    let n = 0;
    for (const m of state.matches) if ((m.pitch || '') === (pitch || '') && m.status !== 'ft') { m.scorerId = scorerId || null; n++; }
    if (!n) throw new Error('No unfinished matches on that pitch');
  },
  deleteTeam({ id }) {
    if (state.matches.some(m => (m.home === id || m.away === id) && m.status !== 'scheduled')) throw new Error('Team has played matches — delete those first');
    state.teams = state.teams.filter(t => t.id !== id);
    state.matches = state.matches.filter(m => m.home !== id && m.away !== id);
  },
  generateFixtures(opts) {
    const n = generateGroupFixtures(state, opts);
    if (!n) throw new Error('No fixtures generated — assign teams to groups first');
  },
  addMatch({ match }) {
    const m = newMatch();
    for (const k of MATCH_FIELDS) if (k in match) m[k] = match[k] || (k === 'home' || k === 'away' ? null : '');
    state.matches.push(m);
  },
  updateMatch({ match }) {
    const m = findMatch(match.id);
    for (const k of MATCH_FIELDS) if (k in match) m[k] = match[k] || (k === 'home' || k === 'away' ? null : '');
    if ('penalties' in match) m.penalties = match.penalties;
  },
  deleteMatch({ id }) {
    state.matches = state.matches.filter(m => m.id !== id);
  },
  setStatus({ id, status }) {
    const m = findMatch(id);
    const half = state.tournament.halfMinutes || 0;
    if (!['scheduled', '1h', 'ht', '2h', 'ft'].includes(status)) throw new Error('Bad status');
    m.status = status;
    if (status !== '1h' && status !== '2h') stopPossession(m);
    if (status === 'scheduled') m.poss = { home: 0, away: 0, side: null, since: null };
    if (status === '1h') { m.clockStart = Date.now(); m.clockOffset = 0; }
    else if (status === '2h') { m.clockStart = Date.now(); m.clockOffset = half; }
    else m.clockStart = null;
    if (status === 'scheduled') m.clockOffset = 0;
  },
  addEvent({ id, event }, by = 'admin') {
    const m = findMatch(id);
    if (!EVENT_TYPES.includes(event.type) || !['home', 'away'].includes(event.side)) throw new Error('Bad event');
    const e = {
      id: uid(), type: event.type, side: event.side, player: clean(event.player),
      minute: event.minute === '' || event.minute == null ? currentMinute(m) : +event.minute, by, at: Date.now(),
    };
    if (event.playerId) e.playerId = clean(event.playerId);
    if (event.type === 'goal' && clean(event.assist)) { e.assist = clean(event.assist); if (event.assistId) e.assistId = clean(event.assistId); }
    m.events.push(e);
    return { eventId: e.id };
  },
  setAssist({ id, eventId, assist, assistId }) {
    const e = findMatch(id).events.find(x => x.id === eventId);
    if (!e || e.type !== 'goal') throw new Error('Goal not found');
    e.assist = clean(assist) || undefined; e.assistId = clean(assistId) || undefined;
  },
  setPossession({ id, side }) {
    const m = findMatch(id);
    if (side && !['home', 'away'].includes(side)) throw new Error('Bad side');
    const was = m.poss.side;
    stopPossession(m);
    if (side && side !== was) { m.poss.side = side; m.poss.since = Date.now(); }
  },
  removeEvent({ id, eventId }) {
    const m = findMatch(id);
    m.events = m.events.filter(e => e.id !== eventId);
  },
  setScore({ id, home, away }) {
    // Quick score entry: add or remove unnamed goals until the totals match.
    const m = findMatch(id);
    for (const [side, target] of [['home', +home], ['away', +away]]) {
      if (!(target >= 0)) continue;
      let cur = m.events.filter(e => (e.type === 'goal' || e.type === 'og') && e.side === side).length;
      while (cur < target) { m.events.push({ id: uid(), type: 'goal', side, player: '', minute: null }); cur++; }
      while (cur > target) {
        const idx = findLastIndex(m.events, e => (e.type === 'goal' || e.type === 'og') && e.side === side && !e.player);
        const any = idx >= 0 ? idx : findLastIndex(m.events, e => (e.type === 'goal' || e.type === 'og') && e.side === side);
        m.events.splice(any, 1); cur--;
      }
    }
  },
  restore({ data }) {
    if (!data || !Array.isArray(data.teams) || !Array.isArray(data.matches) || !data.tournament) throw new Error('Invalid backup file');
    state = data;
    migrate();
  },
  reset({ demo, setup }) {
    state = demo ? demoState() : emptyState();
    if (setup) actions.saveTournament({ tournament: setup });
  },
};

function findLastIndex(arr, fn) {
  for (let i = arr.length - 1; i >= 0; i--) if (fn(arr[i])) return i;
  return -1;
}

function currentMinute(m) {
  if (!m.clockStart) return m.status === 'ht' ? state.tournament.halfMinutes : null;
  return m.clockOffset + Math.floor((Date.now() - m.clockStart) / 60000) + 1;
}

// ---------------------------------------------------------------------------
// HTTP API
// ---------------------------------------------------------------------------

function isAdmin(req) {
  const token = String(req.get('x-admin-token') || '');
  return token.length === ADMIN_TOKEN.length && crypto.timingSafeEqual(Buffer.from(token), Buffer.from(ADMIN_TOKEN));
}

app.get('/health', (_req, res) => res.json({ ok: true, storage: pool ? 'postgres' : 'file' }));
// The public never sees scorer names or PINs.
const publicState = () => ({ ...state, scorers: undefined });
const broadcast = () => io.emit('state', publicState());
app.get('/api/state', (_req, res) => res.json(publicState()));

// ---- Sideline scorers: 4-digit PIN, limited to the matches assigned to them
const scorerToken = sc => crypto.createHmac('sha256', ADMIN_TOKEN).update(`scorer:${sc.id}:${sc.pin}:${sc.ver || 0}`).digest('hex');
function scorerFrom(req) {
  const t = String(req.get('x-scorer-token') || '');
  return t && state.scorers.find(sc => {
    if (sc.blocked) return false;
    const want = scorerToken(sc);
    return want.length === t.length && crypto.timingSafeEqual(Buffer.from(want), Buffer.from(t));
  });
}
const pinTries = new Map(); // ip -> { n, until }
app.post('/api/scorer/login', (req, res) => {
  const ip = req.ip, now = Date.now(), rec = pinTries.get(ip) || { n: 0, until: 0 };
  if (rec.until > now) return res.status(429).json({ error: 'Too many tries. Wait a few minutes.' });
  const pin = String(req.body?.pin || '').trim();
  const sc = /^\d{4}$/.test(pin) && state.scorers.find(x => x.pin === pin);
  if (!sc) {
    rec.n++; if (rec.n >= 8) { rec.until = now + 15 * 60000; rec.n = 0; }
    pinTries.set(ip, rec);
    return res.status(401).json({ error: 'Wrong PIN' });
  }
  pinTries.delete(ip);
  if (sc.blocked) return res.status(403).json({ error: 'Your access was turned off by the organiser' });
  sc.lastSeen = Date.now();
  res.json({ token: scorerToken(sc), scorer: { id: sc.id, name: sc.name } });
});
app.get('/api/scorer/me', (req, res) => {
  const sc = scorerFrom(req);
  if (!sc) return res.status(401).json({ error: 'You were logged out by the organiser' });
  sc.lastSeen = Date.now();
  res.json({ id: sc.id, name: sc.name });
});
const SCORER_ACTIONS = ['setStatus', 'addEvent', 'removeEvent', 'setAssist', 'setPossession'];
app.post('/api/scorer/action', (req, res) => {
  const sc = scorerFrom(req);
  if (!sc) return res.status(401).json({ error: 'You were logged out by the organiser' });
  sc.lastSeen = Date.now();
  const { type, ...payload } = req.body || {};
  if (!SCORER_ACTIONS.includes(type)) return res.status(403).json({ error: 'Not allowed' });
  const m = state.matches.find(x => x.id === payload.id);
  if (!m || m.scorerId !== sc.id) return res.status(403).json({ error: 'This match is not assigned to you' });
  if (!scorerMayDo(type, payload, m)) return res.status(403).json({ error: 'The organiser has turned this control off' });
  try {
    const out = actions[type](payload, 'scorer:' + sc.name);
    save(); broadcast();
    res.json({ ok: true, ...(out || {}) });
  } catch (e) { res.status(400).json({ error: e.message }); }
});
app.get('/api/admin/scorers', (req, res) => {
  if (!isAdmin(req)) return res.status(401).json({ error: 'Not logged in' });
  res.json(state.scorers);
});

app.post('/api/login', (req, res) => {
  if (String(req.body?.password || '') !== ADMIN_PASSWORD) return res.status(401).json({ error: 'Wrong password' });
  res.json({ token: ADMIN_TOKEN, defaultPassword: !process.env.ADMIN_PASSWORD });
});

app.post('/api/action', (req, res) => {
  if (!isAdmin(req)) return res.status(401).json({ error: 'Not logged in' });
  const { type, ...payload } = req.body || {};
  const fn = actions[type];
  if (!fn) return res.status(400).json({ error: 'Unknown action' });
  try {
    const out = fn(payload, 'admin');
    save();
    broadcast();
    res.json({ ok: true, ...(out || {}) });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

app.get('/api/backup', (req, res) => {
  if (!isAdmin(req)) return res.status(401).json({ error: 'Not logged in' });
  res.json(state);
});

io.on('connection', socket => socket.emit('state', publicState()));

loadState().then(() => server.listen(PORT, () => {
  console.log(`Tournament Live on http://localhost:${PORT}`);
  if (!process.env.ADMIN_PASSWORD) console.log('WARNING: ADMIN_PASSWORD not set — using "admin"');
}));

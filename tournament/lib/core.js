/**
 * Tournament Live — core logic (no I/O)
 * All tournament rules and actions. Works on a plain JSON state object, so the same
 * code runs on a long-lived server (local / Render) and on Vercel serverless functions.
 */
const crypto = require('crypto');

let state; // the state being worked on during one synchronous run()

const uid = () => crypto.randomBytes(5).toString('hex');

function emptyState() {
  return {
    tournament: {
      name: 'My Tournament',
      subtitle: '',
      location: '',
      dates: '',
      halfMinutes: 10,     // group-stage half length
      koHalfMinutes: 0,    // knockout half length (0 = same as group stage)
      periods: 2,          // 2 = two halves, 1 = one straight period (no half time)
      koPeriods: 0,        // knockouts: 0 = same as groups
      playersPerSide: 7,   // 5s, 6s, 7s ... 11s
      squadMax: 0,         // 0 = no limit
      rollingSubs: true,
      offsides: true,      // tournament rule: false = no offsides (removed from every score pad)
      referees: [],
      scorerControls: null, // Professional mode: null = everything allowed; else { goal: true, assist: false, ... }
      scoringMode: 'pro',   // default for every match: 'pro' (full set) or 'lite' (clock + goals + assists)
      format: '',          // '' = manual, or a preset (see FORMATS): fixtures + knockout slots that fill themselves
      pointsWin: 3,
      pointsDraw: 1,
      announcement: '',
    },
    teams: [],
    matches: [],
    scorers: [], // { id, name, phone, ver, blocked, newDevice, joinedAt, lastSeen } — sideline scorers (never sent to the public)
    gallery: [], // { id, caption, tag, w, h, at, sample? } — photo files are stored separately (store.putImage)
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
  s.gallery = samplePhotos();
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
    halfMinutes: p.halfMinutes || null, // this match only (null = stage default)
    periods: p.periods || null,         // this match only: 1 or 2 (null = stage default)
    status: 'scheduled', // scheduled | 1h | ht | 2h | ft
    clockStart: null,
    clockOffset: 0,
    penalties: null, // { home, away }
    lineups: { home: null, away: null }, // { formation, starters: [playerId], subs: [playerId] }
    stats: null, // manual override { home: {possession, shots, ...}, away: {...} }
    scorerId: null, // sideline scorer allowed to enter this match
    scoringMode: null, // this match only: 'pro' | 'lite' (null = tournament default)
    showStats: true,   // organiser can hide this match's stats from the public
    ftAt: null,        // when full time was set (scorers get a short grace window, then it locks)
    locked: null,      // organiser override: true = locked, false = unlocked, null = automatic
    poss: { home: 0, away: 0, side: null, since: null }, // live possession clock (ms)
    events: [], // { id, type: goal|og|yellow|red, side: home|away, player, minute }
  };
}

// Bring older saved data up to the current shape.
function migrate() {
  state.tournament = { ...emptyState().tournament, ...state.tournament };
  state.scorers ||= [];
  if (!Array.isArray(state.gallery)) state.gallery = samplePhotos(); // first run with the gallery: a few sample pictures
  for (const sc of state.scorers) { sc.ver ||= 0; sc.blocked = !!sc.blocked; sc.newDevice = !!sc.newDevice; sc.phone ||= ''; }
  for (const t of state.teams) { t.players ||= []; t.formation ||= ''; t.starters ||= []; }
  for (const m of state.matches) {
    // events can only exist once a match has kicked off; clear leftovers from older versions
    if (m.status === 'scheduled' && m.events?.length) { m.events = []; m.stats = null; m.penalties = null; }
    if (m.halfMinutes === undefined) m.halfMinutes = null;
    if (m.showStats === undefined) m.showStats = true;
    if (m.scoringMode === undefined) m.scoringMode = null; m.scorerId ||= null; m.poss ||= { home: 0, away: 0, side: null, since: null }; m.referee ||= ''; m.lineups ||= { home: null, away: null }; if (m.stats === undefined) m.stats = null; }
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
// Lite scoring: match clock + goals (incl. own goals) + who scored + who assisted.
const LITE_CONTROLS = ['clock', 'goal', 'og', 'assist'];
const modeFor = m => (m && m.scoringMode) || state.tournament.scoringMode || 'pro';
const allowed = (key, m) => {
  if (key === 'offside' && state.tournament.offsides === false) return false;
  if (modeFor(m) === 'lite') return LITE_CONTROLS.includes(key);
  const c = state.tournament.scorerControls; return !c || !!c[key];
};
function scorerMayDo(type, payload, m) {
  if (type === 'setStatus' || type === 'undoStatus') return allowed('clock', m);
  if (type === 'setPossession') return allowed('possession', m);
  if (type === 'setAssist') return allowed('assist', m);
  if (type === 'addEvent') {
    const t = payload.event?.type;
    if (!SCORER_CONTROLS.includes(t) || !allowed(t, m)) return false;
    if (t === 'goal' && payload.event.assist && !allowed('assist', m)) return false;
    return true;
  }
  if (type === 'removeEvent') { // may only undo event types they're allowed to enter
    const e = m.events.find(x => x.id === payload.eventId);
    return !e || allowed(e.type, m); // already gone (e.g. sent twice while offline) = fine
  }
  return false;
}
// Offline scoring: actions sent late carry `ago` (ms since the tap) so clock, minutes and
// possession use when it really happened. Capped at 20 minutes.
// Sample gallery pictures (drawn on the server, see lib/samples.js); the organiser can remove them.
const SAMPLE_CAPTIONS = [
  ['Opening kick-off under the lights', 'Opening'], ['Goal! The celebration', 'Goals'], ['Team line-up before the first match', 'Teams'],
  ['The trophy waiting for its winner', 'Prize giving'], ['Fans on the sideline', 'Fans'], ['Referee and captains at the coin toss', 'Matchday'],
  ['Golden hour at the ground', 'Matchday'], ['Penalty shoot-out drama', 'Goals'],
];
function samplePhotos() {
  const t = Date.now();
  return SAMPLE_CAPTIONS.map(([caption, tag], i) => ({ id: 'sample-' + (i + 1), caption, tag, w: 1200, h: i % 3 === 2 ? 1500 : 800, at: t - i * 60000, sample: true }));
}
const actionTime = ago => { const a = +ago; return Number.isFinite(a) && a > 0 && a <= 20 * 60000 ? Date.now() - a : Date.now(); };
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
function cleanPhone(p) {
  const d = String(p || '').replace(/[^\d+]/g, '').replace(/(?!^)\+/g, '');
  if (d.replace(/\D/g, '').length < 7 || d.replace(/\D/g, '').length > 15) throw new HttpError(400, 'Enter a valid phone number');
  return d;
}
// Same person whether or not they type the country code: compare the last 8 digits.
const phoneKey = p => String(p || '').replace(/\D/g, '').slice(-8);
// Stop the possession clock: nobody has the ball. `stoppedAt` lets the score pad remind the
// scorer to give possession again once play restarts.
function stopPossession(m, t = Date.now()) {
  if (m.poss?.side && m.poss.since) { t = Math.max(t, m.poss.since); m.poss[m.poss.side] += t - m.poss.since; }
  if (m.poss) { m.poss.side = null; m.poss.since = null; m.poss.stoppedAt = t; }
}
function givePossession(m, side, t = Date.now()) {
  stopPossession(m, t);
  m.poss.side = side; m.poss.since = Math.max(t, m.poss.stoppedAt || 0); m.poss.stoppedAt = null;
}
// Events that stop play: the ball is dead until the scorer gives possession again.
const DEAD_BALL = ['foul', 'yellow', 'red', 'corner', 'offside', 'shot_off', 'goal', 'og'];
// Events that win the ball: possession moves to that team (only if possession is being tracked).
const WINS_BALL = ['interception', 'tackle'];
const STAT_KEYS = ['possession', 'shots', 'shotsOnTarget', 'corners', 'fouls', 'offsides', 'saves', 'passes', 'interceptions', 'tackles'];
const cleanFormation = f => (String(f || '').match(/\d+/g) || []).slice(0, 6).join('-') || '';
const MATCH_FIELDS = ['stage', 'group', 'round', 'home', 'away', 'homeLabel', 'awayLabel', 'kickoff', 'pitch', 'referee'];

// Format presets. Sources: 'A:1' = 1st in group A (the league is group A), 'W:<matchId>' = winner of that match.
const FORMATS = {
  league_only: { league: true, min: 2 },
  league_final: { league: true, min: 2, final: ['A:1', 'A:2'] },
  league_semis: { league: true, min: 4, semis: [['A:1', 'A:4'], ['A:2', 'A:3']] },
  groups_semis: { league: false, min: 4, semis: [['A:1', 'B:2'], ['B:1', 'A:2']] },
};
const ordinalWord = n => ['', '1st', '2nd', '3rd', '4th', '5th', '6th'][n] || n + 'th';
function srcLabel(src) {
  const p = /^([A-Z]):(\d)$/.exec(src || '');
  if (p) return `${ordinalWord(+p[2])} ${state.tournament.format && FORMATS[state.tournament.format]?.league ? 'League' : 'Group ' + p[1]}`;
  if (/^W:/.test(src || '')) return 'Winner semi-final';
  return '';
}
const goalsOf = (m, side) => m.events.filter(e => (e.type === 'goal' || e.type === 'og') && e.side === side).length;
function winnerSide(m) {
  if (m.status !== 'ft') return null;
  const h = goalsOf(m, 'home'), a = goalsOf(m, 'away');
  if (h !== a) return h > a ? 'home' : 'away';
  if (m.penalties && +m.penalties.home !== +m.penalties.away) return +m.penalties.home > +m.penalties.away ? 'home' : 'away';
  return null;
}
// Same order as the public table: points, goal difference, goals scored, name.
function groupTable(g) {
  const T = state.tournament;
  const rows = state.teams.filter(t => t.group === g).map(t => ({ t, pts: 0, gf: 0, ga: 0 }));
  const get = id => rows.find(r => r.t.id === id);
  for (const m of state.matches) {
    if (m.stage !== 'group' || m.group !== g || m.status !== 'ft') continue;
    const H = get(m.home), A = get(m.away); if (!H || !A) continue;
    const h = goalsOf(m, 'home'), a = goalsOf(m, 'away');
    H.gf += h; H.ga += a; A.gf += a; A.ga += h;
    if (h > a) H.pts += T.pointsWin; else if (h < a) A.pts += T.pointsWin; else { H.pts += T.pointsDraw; A.pts += T.pointsDraw; }
  }
  return rows.sort((x, y) => y.pts - x.pts || (y.gf - y.ga) - (x.gf - x.ga) || y.gf - x.gf || x.t.name.localeCompare(y.t.name));
}
function resolveSrc(src) {
  const p = /^([A-Z]):(\d)$/.exec(src || '');
  if (p) {
    const gm = state.matches.filter(m => m.stage === 'group' && m.group === p[1]);
    if (!gm.length || gm.some(m => m.status !== 'ft')) return null; // wait until every league/group match is finished
    return groupTable(p[1])[+p[2] - 1]?.t.id || null;
  }
  if (/^W:/.test(src || '')) {
    const m = state.matches.find(x => x.id === src.slice(2)); const w = m && winnerSide(m);
    return w ? m[w] || null : null;
  }
  return null;
}
// Fill knockout teams from their sources. Never touches a match that has kicked off, and never
// overrides a team the organiser picked by hand (until they set it back to TBD).
function resolveKnockouts() {
  for (let pass = 0; pass < 3; pass++) { // semis → final in one go
    let changed = false;
    for (const m of state.matches) {
      if (m.stage !== 'knockout' || m.status !== 'scheduled') continue;
      for (const sd of ['home', 'away']) {
        const src = m[sd + 'Src']; if (!src) continue;
        if (m[sd] && !m[sd + 'Auto']) continue;
        const want = resolveSrc(src);
        if ((m[sd] || null) !== want) { m[sd] = want; m[sd + 'Auto'] = !!want; changed = true; }
      }
    }
    if (!changed) break;
  }
}

const actions = {
  saveTournament({ tournament }) {
    const t = state.tournament;
    for (const k of ['name', 'subtitle', 'location', 'dates']) if (k in tournament) t[k] = clean(tournament[k]);
    if ('announcement' in tournament) t.announcement = String(tournament.announcement || '').slice(0, 1000);
    for (const k of ['halfMinutes', 'koHalfMinutes', 'pointsWin', 'pointsDraw', 'squadMax']) if (k in tournament) t[k] = Math.max(0, +tournament[k] || 0);
    for (const k of ['periods', 'koPeriods']) if (k in tournament) t[k] = [1, 2].includes(+tournament[k]) ? +tournament[k] : (k === 'periods' ? 2 : 0);
    if ('playersPerSide' in tournament) t.playersPerSide = Math.min(11, Math.max(3, +tournament.playersPerSide || 7));
    if ('rollingSubs' in tournament) t.rollingSubs = !!tournament.rollingSubs && tournament.rollingSubs !== 'false';
    if ('offsides' in tournament) t.offsides = !!tournament.offsides && tournament.offsides !== 'false';
    if ('referees' in tournament) {
      const list = Array.isArray(tournament.referees) ? tournament.referees : String(tournament.referees || '').split('\n');
      t.referees = [...new Set(list.map(clean).filter(Boolean))].slice(0, 50);
    }
  },
  addTeam({ team }) {
    if (!clean(team.name)) throw new Error('Team name required');
    state.teams.push({ id: uid(), name: clean(team.name), short: clean(team.short).slice(0, 4).toUpperCase(), group: clean(team.group).toUpperCase(), color: clean(team.color) || '#1e88e5', org: clean(team.org), players: [], formation: '', starters: [] });
  },
  updateTeam({ team }) {
    const t = state.teams.find(x => x.id === team.id);
    if (!t) throw new Error('Team not found');
    if ('name' in team) t.name = clean(team.name) || t.name;
    if ('org' in team) t.org = clean(team.org);
    if ('short' in team) t.short = clean(team.short).slice(0, 4).toUpperCase();
    if ('group' in team) t.group = clean(team.group).toUpperCase();
    if ('color' in team) t.color = clean(team.color) || t.color;
    if ('logo' in team) t.logo = /^[a-f0-9]{16}$/.test(String(team.logo || '')) ? team.logo : ''; // uploaded logo (shown instead of the colour)
  },
  saveSquad({ id, players, formation, starters }) {
    const t = state.teams.find(x => x.id === id);
    if (!t) throw new Error('Team not found');
    const max = state.tournament.squadMax || 60;
    const named = (players || []).filter(p => clean(p.name));
    if (named.length > max) throw new Error(`Squad limit is ${max} players`);
    t.players = named.slice(0, 60).map(p => ({
      id: p.id || uid(), name: clean(p.name), number: clean(p.number).slice(0, 3), pos: clean(p.pos).slice(0, 3).toUpperCase(),
      ...(p.captain ? { captain: true } : {}),
    }));
    let capSeen = false; // one captain per team
    for (const p of t.players) if (p.captain) { if (capSeen) delete p.captain; capSeen = true; }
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
  // A volunteer joins the scorer lobby with name + phone. The phone number identifies them.
  // Joining again with a number already in the lobby logs the old phone out, and if they have
  // a match, they can't score until the organiser taps "Allow" (stops anyone taking over a match).
  joinLobby({ name, phone, busyIds = [] }) {
    const n = scorerName(name);
    const ph = cleanPhone(phone);
    let sc = state.scorers.find(x => x.phone && phoneKey(x.phone) === phoneKey(ph));
    if (sc) {
      if (sc.blocked) throw new HttpError(403, 'Your access was turned off by the organiser');
      sc.ver = (sc.ver || 0) + 1;
      sc.name = n;
      if (state.matches.some(m => m.scorerId === sc.id && m.status !== 'ft') || busyIds.includes(sc.id)) sc.newDevice = true;
    } else {
      if (state.scorers.length >= 60) throw new HttpError(429, 'The scorer lobby is full. Ask the organiser.');
      sc = { id: uid(), name: n, phone: ph, ver: 0, blocked: false, newDevice: false, joinedAt: Date.now() };
      state.scorers.push(sc);
    }
    sc.lastSeen = Date.now();
    return { id: sc.id, name: sc.name, ver: sc.ver };
  },
  allowScorerDevice({ id }) { findScorer(id).newDevice = false; },
  renameScorer({ id, name }) { findScorer(id).name = scorerName(name); },
  setScorerControls({ controls }) {
    const out = {};
    for (const k of SCORER_CONTROLS) out[k] = !!controls?.[k];
    state.tournament.scorerControls = out;
  },
  touchScorer({ id }) { const sc = state.scorers.find(x => x.id === id); if (sc) sc.lastSeen = Date.now(); },
  // Kick out: their next tap logs them out. They can rejoin, but must be allowed again before scoring.
  kickScorer({ id }) { const sc = findScorer(id); sc.ver++; sc.newDevice = true; },
  kickAllScorers() { for (const sc of state.scorers) { sc.ver++; sc.newDevice = true; } },
  // Block: kicks out and refuses to let them rejoin until unblocked.
  blockScorer({ id, blocked }) { const sc = findScorer(id); sc.blocked = !!blocked; if (sc.blocked) sc.ver++; },
  deleteScorer({ id }) {
    state.scorers = state.scorers.filter(x => x.id !== id);
    for (const m of state.matches) if (m.scorerId === id) m.scorerId = null;
  },
  // Shared scorer lobby: a scorer removed in one tournament loses their matches in the other too.
  unassignScorer({ id }) { for (const m of state.matches) if (m.scorerId === id) m.scorerId = null; },
  // Tournament format preset: builds the league/group fixtures and the knockout matches, whose
  // teams fill in by themselves once the league/groups (or the semi-finals) are finished.
  buildFormat({ format, legs = 1, start, interval = 25, pitches = 1 }) {
    const F = FORMATS[format];
    if (!F) throw new Error('Pick a format');
    if (state.matches.some(m => m.status !== 'scheduled')) throw new HttpError(409, 'Some matches have already kicked off. Reset them to Scheduled first, or edit fixtures by hand.');
    if (F.league) { if (state.teams.length < F.min) throw new Error(`This format needs at least ${F.min} teams (you have ${state.teams.length})`); for (const t of state.teams) t.group = 'A'; }
    else for (const g of ['A', 'B']) {
      const n = state.teams.filter(t => t.group === g).length;
      if (n < 2) throw new Error(`Group ${g} needs at least 2 teams (it has ${n}). Set each team's group in Teams.`);
    }
    if (!F.league && state.teams.some(t => !['A', 'B'].includes(t.group))) throw new Error('Every team must be in group A or B (Teams tab)');
    state.matches = []; // nothing has kicked off (checked above), so start clean
    const groupsList = F.league ? ['A'] : ['A', 'B'];
    pitches = Math.max(1, Math.min(8, +pitches || 1));
    const n = generateGroupFixtures(state, { groups: groupsList, legs: +legs === 2 ? 2 : 1, start, interval, pitches, replace: false });
    state.tournament.format = format;
    const t0 = start ? new Date(start).getTime() : NaN;
    const slotMs = Math.max(1, +interval || 25) * 60000;
    let slot = Math.ceil(n / pitches); // next free time slot after the league/groups
    const at = sl => isNaN(t0) ? '' : new Date(t0 + sl * slotMs).toISOString();
    const pitchName = i => pitches > 1 ? `Pitch ${(i % pitches) + 1}` : '';
    const ko = (round, home, away, sl, pi, labels) => { const m = newMatch({ stage: 'knockout', round, kickoff: at(sl), pitch: pitchName(pi) }); m.homeSrc = home; m.awaySrc = away; m.homeLabel = labels ? labels[0] : srcLabel(home); m.awayLabel = labels ? labels[1] : srcLabel(away); state.matches.push(m); return m; };
    if (F.semis) {
      const [a, b] = F.semis;
      const sf1 = ko('Semi-final', a[0], a[1], slot, 0);
      const sf2 = ko('Semi-final', b[0], b[1], pitches > 1 ? slot : slot + 1, 1);
      slot += pitches > 1 ? 1 : 2;
      ko('Final', 'W:' + sf1.id, 'W:' + sf2.id, slot, 0, ['Winner SF1', 'Winner SF2']);
    } else if (F.final) ko('Final', F.final[0], F.final[1], slot, 0);
    return { matches: state.matches.length };
  },
  assignScorer({ id, scorerId, mode }) {
    const m = findMatch(id);
    if (scorerId && !state.scorers.some(x => x.id === scorerId)) throw new Error('Scorer not found');
    m.scorerId = scorerId || null;
    if (mode !== undefined) m.scoringMode = ['pro', 'lite'].includes(mode) ? mode : null;
  },
  setMatchMode({ id, mode }) { findMatch(id).scoringMode = ['pro', 'lite'].includes(mode) ? mode : null; },
  setScoringMode({ mode }) {
    if (!['pro', 'lite'].includes(mode)) throw new Error('Mode must be Professional or Lite');
    state.tournament.scoringMode = mode;
  },
  addPhoto({ photo }) {
    if (!/^[a-z0-9]{6,24}$/i.test(String(photo?.id || ''))) throw new Error('Bad photo');
    if (state.gallery.some(p => p.id === photo.id)) return;
    state.gallery.unshift({ id: photo.id, caption: String(photo.caption || '').trim().slice(0, 140), tag: clean(photo.tag).slice(0, 40), w: Math.round(+photo.w) || 0, h: Math.round(+photo.h) || 0, at: Date.now() });
    if (state.gallery.length > 400) throw new Error('Gallery is full (400 photos)');
  },
  updatePhoto({ id, caption, tag }) {
    const p = state.gallery.find(x => x.id === id); if (!p) throw new Error('Photo not found');
    if (caption !== undefined) p.caption = String(caption || '').trim().slice(0, 140);
    if (tag !== undefined) p.tag = clean(tag).slice(0, 40);
  },
  deletePhoto({ id }) { state.gallery = state.gallery.filter(x => x.id !== id); },
  removeSamplePhotos() { state.gallery = state.gallery.filter(x => !x.sample); },
  setShowStats({ id, show }) { findMatch(id).showStats = !!show; },
  // Organiser only: lock / unlock a finished match for scorers.
  setMatchLock({ id, locked }) { const m = findMatch(id); m.locked = !!locked; },
  assignScorerPitch({ pitch, scorerId, mode }) {
    if (scorerId && !state.scorers.some(x => x.id === scorerId)) throw new Error('Scorer not found');
    let n = 0;
    for (const m of state.matches) if ((m.pitch || '') === (pitch || '') && m.status !== 'ft') {
      m.scorerId = scorerId || null; n++;
      if (mode !== undefined) m.scoringMode = ['pro', 'lite'].includes(mode) ? mode : null;
    }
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
    if ('halfMinutes' in match) m.halfMinutes = +match.halfMinutes > 0 ? Math.min(90, Math.round(+match.halfMinutes)) : null;
    if ('periods' in match) m.periods = [1, 2].includes(+match.periods) ? +match.periods : null;
    state.matches.push(m);
  },
  updateMatch({ match }) {
    const m = findMatch(match.id);
    for (const sd of ['home', 'away']) if (sd in match && (match[sd] || null) !== m[sd]) m[sd + 'Auto'] = false; // organiser picked a team by hand
    for (const k of MATCH_FIELDS) if (k in match) m[k] = match[k] || (k === 'home' || k === 'away' ? null : '');
    if ('halfMinutes' in match) m.halfMinutes = +match.halfMinutes > 0 ? Math.min(90, Math.round(+match.halfMinutes)) : null;
    if ('periods' in match) m.periods = [1, 2].includes(+match.periods) ? +match.periods : null;
    if ('penalties' in match) m.penalties = match.penalties;
  },
  deleteMatch({ id }) {
    state.matches = state.matches.filter(m => m.id !== id);
  },
  setStatus({ id, status, ago }) {
    const m = findMatch(id);
    const half = halfFor(m), t = actionTime(ago);
    if (!['scheduled', '1h', 'ht', '2h', 'ft'].includes(status)) throw new Error('Bad status');
    if (m.status === status) return; // sent twice (offline retry): nothing to do
    if (status === 'ft') { m.ftAt = t; m.locked = null; } // locks for scorers after the grace window
    else if (m.status === 'ft') { m.ftAt = null; m.locked = null; }
    // remember where we were, so half time / full time / 2nd half can be undone
    m.statusLog = (m.statusLog || []).concat([{ status: m.status, clockStart: m.clockStart, clockOffset: m.clockOffset }]).slice(-10);
    m.status = status;
    if (status !== '1h' && status !== '2h') stopPossession(m, t);
    // Back to "not started" = undo the match everywhere: its goals, cards and stats are removed.
    if (status === 'scheduled') { m.poss = { home: 0, away: 0, side: null, since: null }; m.events = []; m.stats = null; m.penalties = null; m.statusLog = []; }
    if (status === '1h' || status === '2h') { stopPossession(m, t); } // play starts: waiting for first possession
    if (status === '1h') { m.clockStart = t; m.clockOffset = 0; }
    else if (status === '2h') { m.clockStart = t; m.clockOffset = half; }
    else m.clockStart = null;
    if (status === 'scheduled') m.clockOffset = 0;
  },
  // Undo the last half time / 2nd half / full time. The clock carries on as if it never happened.
  undoStatus({ id, from }) {
    const m = findMatch(id);
    if (from && m.status !== from) return; // already undone (offline resend)
    if (!['ht', '2h', 'ft'].includes(m.status) || !m.statusLog?.length) throw new HttpError(409, 'Nothing to undo');
    const prev = m.statusLog.pop();
    if (prev.status === 'scheduled') { m.statusLog.push(prev); throw new HttpError(409, 'Nothing to undo'); }
    stopPossession(m);
    m.status = prev.status; m.clockStart = prev.clockStart; m.clockOffset = prev.clockOffset;
  },
  addEvent({ id, event }, by = 'admin') {
    const m = findMatch(id);
    if (!EVENT_TYPES.includes(event.type) || !['home', 'away'].includes(event.side)) throw new Error('Bad event');
    if (m.status === 'scheduled') throw new HttpError(409, 'Kick off the match first');
    if (event.type === 'offside' && state.tournament.offsides === false) throw new HttpError(409, 'Offsides are switched off for this tournament');
    // Phones may make the id themselves (offline); the same id sent twice is saved once.
    const cid = /^[a-z0-9]{8,24}$/i.test(String(event.id || '')) ? String(event.id) : null;
    if (cid) { const dup = m.events.find(x => x.id === cid); if (dup) return { eventId: dup.id }; }
    const t = actionTime(event.ago);
    const e = {
      id: cid || uid(), type: event.type, side: event.side, player: clean(event.player),
      minute: event.minute === '' || event.minute == null ? currentMinute(m) : +event.minute, by, at: t,
    };
    if (event.playerId) e.playerId = clean(event.playerId);
    if (event.type === 'goal' && clean(event.assist)) { e.assist = clean(event.assist); if (event.assistId) e.assistId = clean(event.assistId); }
    m.events.push(e);
    const live = m.status === '1h' || m.status === '2h';
    const tracking = m.poss && (m.poss.side || m.poss.home + m.poss.away > 0);
    if (live && tracking) {
      if (DEAD_BALL.includes(e.type)) stopPossession(m, t);
      else if (WINS_BALL.includes(e.type)) givePossession(m, e.side, t);
    }
    return { eventId: e.id };
  },
  setAssist({ id, eventId, assist, assistId }) {
    const e = findMatch(id).events.find(x => x.id === eventId);
    if (!e || e.type !== 'goal') throw new Error('Goal not found');
    e.assist = clean(assist) || undefined; e.assistId = clean(assistId) || undefined;
  },
  setPossession({ id, side, ago }) {
    const m = findMatch(id);
    if (side && !['home', 'away'].includes(side)) throw new Error('Bad side');
    if (side && m.status !== '1h' && m.status !== '2h') throw new HttpError(409, 'Possession can only be tracked while the ball is in play');
    const was = m.poss.side, t = actionTime(ago);
    if (side && side !== was) givePossession(m, side, t);
    else stopPossession(m, t); // tapping the team that has the ball again = ball dead / paused
  },
  removeEvent({ id, eventId }) {
    const m = findMatch(id);
    m.events = m.events.filter(e => e.id !== eventId);
  },
  setScore({ id, home, away }) {
    // Quick score entry: add or remove unnamed goals until the totals match.
    const m = findMatch(id);
    if (m.status === 'scheduled') throw new HttpError(409, 'Kick off the match first (or mark it full time)');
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
    // Teams, matches and scores start again. The scorer lobby (shared by both tournaments) is kept,
    // and so are the photos when starting a new tournament (delete them in Photos if not wanted).
    const keep = { scorers: state.scorers || [], gallery: state.gallery || [] };
    state = demo ? demoState() : emptyState();
    state.scorers = keep.scorers;
    if (!demo) state.gallery = keep.gallery;
    if (setup) actions.saveTournament({ tournament: setup });
  },
};

function findLastIndex(arr, fn) {
  for (let i = arr.length - 1; i >= 0; i--) if (fn(arr[i])) return i;
  return -1;
}

// Half length for a match: its own setting, else knockout/group default.
function halfFor(m) {
  const T = state.tournament;
  return m.halfMinutes || (m.stage === 'knockout' && T.koHalfMinutes) || T.halfMinutes || 0;
}

function currentMinute(m) {
  if (!m.clockStart) return m.status === 'ht' ? halfFor(m) : null;
  return m.clockOffset + Math.floor((Date.now() - m.clockStart) / 60000) + 1;
}

// ---------------------------------------------------------------------------
// Public API of this module
// ---------------------------------------------------------------------------

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }

// Run fn against state s synchronously; returns the (possibly replaced) state and fn's result.
function run(s, fn) {
  state = s;
  try {
    const result = fn();
    return { state, result };
  } finally { state = undefined; }
}

// Apply an organiser or scorer action. Throws HttpError / Error on bad input.
function applyAction(s, type, payload, by) {
  const fn = actions[type];
  if (!fn) throw new HttpError(400, 'Unknown action');
  return run(s, () => { const r = fn(payload || {}, by); resolveKnockouts(); return r; });
}

// Finished matches lock for scorers LOCK_GRACE after full time (time to fix a mistake), or straight
// away if the organiser locks them. The organiser can unlock (and lock again) at any time.
const LOCK_GRACE = 3 * 60000;
function lockedForScorers(m) {
  if (m.status !== 'ft') return false;
  if (m.locked === true) return true;
  if (m.locked === false) return false;
  return Date.now() - (m.ftAt || 0) > LOCK_GRACE;
}
const SCORER_ACTIONS = ['undoStatus', 'setStatus', 'addEvent', 'removeEvent', 'setAssist', 'setPossession'];

// Scorer action: checks the match is theirs and the control is switched on, then applies it.
function applyScorerAction(s, sc, type, payload) {
  return run(s, () => {
    if (!SCORER_ACTIONS.includes(type)) throw new HttpError(403, 'Not allowed');
    const m = state.matches.find(x => x.id === payload.id);
    if (sc.newDevice) throw new HttpError(403, 'Waiting for the organiser to allow this phone');
    if (!m || m.scorerId !== sc.id) throw new HttpError(403, 'This match is not assigned to you');
    if (lockedForScorers(m)) throw new HttpError(403, 'This match is locked. Only the organiser can change it now.');
    if (!scorerMayDo(type, payload, m)) throw new HttpError(403, 'The organiser has turned this control off');
    const live = state.scorers.find(x => x.id === sc.id);
    if (live) live.lastSeen = Date.now();
    const r = actions[type](payload, 'scorer:' + sc.name);
    resolveKnockouts();
    return r;
  });
}

function migrateState(s) { return run(s, () => migrate()).state; }
function newDemoState() { return demoState(); }
function newEmptyState(name) { const s = emptyState(); if (name) s.tournament.name = name; return s; }

// The public never sees scorer names or phone numbers.
const publicState = s => ({ ...s, scorers: undefined });

const scorerToken = (sc, secret) => crypto.createHmac('sha256', secret).update(`scorer:${sc.id}:${sc.ver || 0}`).digest('hex');
function scorerFromToken(s, token, secret) {
  const t = String(token || '');
  return (t && s.scorers.find(sc => {
    if (sc.blocked) return false;
    const want = scorerToken(sc, secret);
    return want.length === t.length && crypto.timingSafeEqual(Buffer.from(want), Buffer.from(t));
  })) || null;
}

module.exports = { HttpError, FORMATS, newEmptyState, applyAction, applyScorerAction, migrateState, newDemoState, publicState, scorerToken, scorerFromToken };

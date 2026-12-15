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
      halfMinutes: 10,
      playersPerSide: 7,   // 5s, 6s, 7s ... 11s
      squadMax: 0,         // 0 = no limit
      rollingSubs: true,
      referees: [],
      scorerControls: null, // null = everything allowed; else { goal: true, assist: false, ... }
      pointsWin: 3,
      pointsDraw: 1,
      announcement: '',
      // Team registration (public form)
      regOpen: false,
      regDeadline: '',   // shown as text, e.g. "Friday 15 Dec"
      regFee: '',        // e.g. "BHD 20 per team — pay at the church office"
      regRules: '',
      regContact: '',    // organiser WhatsApp number, shown publicly
      regMaxTeams: 0,    // 0 = no limit
    },
    teams: [],
    matches: [],
    scorers: [], // { id, name, pin } — sideline data-entry people (never sent to the public)
    registrations: [], // team sign-ups from the public form (contact details never sent to the public)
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

// Bring older saved data up to the current shape.
function migrate() {
  state.tournament = { ...emptyState().tournament, ...state.tournament };
  state.scorers ||= [];
  state.registrations ||= [];
  for (const sc of state.scorers) { sc.ver ||= 0; sc.blocked = !!sc.blocked; }
  for (const t of state.teams) { t.players ||= []; t.formation ||= ''; t.starters ||= []; }
  for (const m of state.matches) { m.scorerId ||= null; m.poss ||= { home: 0, away: 0, side: null, since: null }; m.referee ||= ''; m.lineups ||= { home: null, away: null }; if (m.stats === undefined) m.stats = null; }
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
    if ('regOpen' in tournament) t.regOpen = tournament.regOpen === true || tournament.regOpen === 'true' || tournament.regOpen === 'on';
    for (const k of ['regDeadline', 'regFee', 'regContact']) if (k in tournament) t[k] = clean(tournament[k]);
    if ('regRules' in tournament) t.regRules = String(tournament.regRules || '').slice(0, 3000);
    if ('regMaxTeams' in tournament) t.regMaxTeams = Math.max(0, Math.round(+tournament.regMaxTeams || 0));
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
    state.teams.push({ id: uid(), name: clean(team.name), short: clean(team.short).slice(0, 4).toUpperCase(), group: clean(team.group).toUpperCase(), color: clean(team.color) || '#1e88e5', org: clean(team.org), players: [], formation: '', starters: [] });
  },
  // ---- Team registration
  submitRegistration({ reg }) {
    const T = state.tournament;
    if (!T.regOpen) throw new HttpError(403, 'Registration is closed');
    const active = state.registrations.filter(r => r.status !== 'rejected').length;
    if (T.regMaxTeams && active >= T.regMaxTeams) throw new HttpError(403, 'Registration is full');
    reg = reg || {};
    const name = clean(reg.team), captain = clean(reg.captain), phone = String(reg.phone || '').replace(/[^\d+]/g, '').slice(0, 16);
    if (name.length < 2) throw new HttpError(400, 'Team name is required');
    if (captain.length < 2) throw new HttpError(400, "Captain's name is required");
    if (phone.replace(/\D/g, '').length < 7) throw new HttpError(400, 'A valid phone / WhatsApp number is required');
    const taken = n => n.toLowerCase() === name.toLowerCase();
    if (state.teams.some(t => taken(t.name)) || state.registrations.some(r => r.status !== 'rejected' && taken(r.team))) throw new HttpError(400, 'That team name is already registered');
    const players = (Array.isArray(reg.players) ? reg.players : []).filter(p => clean(p?.name)).slice(0, 40)
      .map(p => ({ name: clean(p.name), number: clean(p.number).slice(0, 3), pos: ['GK', 'DF', 'MF', 'FW'].includes(p.pos) ? p.pos : '' }));
    const min = T.playersPerSide || 1, max = T.squadMax || 40;
    if (players.length < min) throw new HttpError(400, `Add at least ${min} players`);
    if (players.length > max) throw new HttpError(400, `Maximum ${max} players per team`);
    if (!reg.agree) throw new HttpError(400, 'Please agree to the rules');
    const ref = uid().slice(0, 5).toUpperCase();
    state.registrations.push({
      id: uid(), ref, at: Date.now(), status: 'pending', paid: false,
      team: name, org: clean(reg.org), captain, phone, email: clean(reg.email).slice(0, 80),
      color: /^#[0-9a-f]{6}$/i.test(reg.color) ? reg.color : '#1e88e5', players, notes: String(reg.notes || '').slice(0, 500),
    });
    return { ref };
  },
  approveRegistration({ id, group }) {
    const r = state.registrations.find(x => x.id === id);
    if (!r) throw new Error('Registration not found');
    if (r.status === 'approved') throw new Error('Already approved');
    if (state.teams.some(t => t.name.toLowerCase() === r.team.toLowerCase())) throw new Error('A team with this name already exists');
    const team = {
      id: uid(), name: r.team, short: r.team.split(/\s+/).map(w => w[0]).join('').slice(0, 4).toUpperCase(), group: clean(group).toUpperCase(),
      color: r.color, org: r.org, players: r.players.map(p => ({ id: uid(), ...p })), formation: '', starters: [],
    };
    state.teams.push(team);
    r.status = 'approved'; r.teamId = team.id;
  },
  rejectRegistration({ id }) { const r = state.registrations.find(x => x.id === id); if (!r) throw new Error('Registration not found'); r.status = 'rejected'; },
  setRegistrationPaid({ id, paid }) { const r = state.registrations.find(x => x.id === id); if (!r) throw new Error('Registration not found'); r.paid = !!paid; },
  deleteRegistration({ id }) { state.registrations = state.registrations.filter(x => x.id !== id); },
  updateTeam({ team }) {
    const t = state.teams.find(x => x.id === team.id);
    if (!t) throw new Error('Team not found');
    if ('name' in team) t.name = clean(team.name) || t.name;
    if ('org' in team) t.org = clean(team.org);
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
  touchScorer({ id }) { const sc = state.scorers.find(x => x.id === id); if (sc) sc.lastSeen = Date.now(); },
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
  return run(s, () => fn(payload || {}, by));
}

const SCORER_ACTIONS = ['setStatus', 'addEvent', 'removeEvent', 'setAssist', 'setPossession'];

// Scorer action: checks the match is theirs and the control is switched on, then applies it.
function applyScorerAction(s, sc, type, payload) {
  return run(s, () => {
    if (!SCORER_ACTIONS.includes(type)) throw new HttpError(403, 'Not allowed');
    const m = state.matches.find(x => x.id === payload.id);
    if (!m || m.scorerId !== sc.id) throw new HttpError(403, 'This match is not assigned to you');
    if (!scorerMayDo(type, payload, m)) throw new HttpError(403, 'The organiser has turned this control off');
    const live = state.scorers.find(x => x.id === sc.id);
    if (live) live.lastSeen = Date.now();
    return actions[type](payload, 'scorer:' + sc.name);
  });
}

function migrateState(s) { return run(s, () => migrate()).state; }
function newDemoState() { return demoState(); }

// The public never sees scorer names or PINs.
const publicState = s => ({ ...s, scorers: undefined, registrations: undefined });

const scorerToken = (sc, secret) => crypto.createHmac('sha256', secret).update(`scorer:${sc.id}:${sc.pin}:${sc.ver || 0}`).digest('hex');
function scorerFromToken(s, token, secret) {
  const t = String(token || '');
  return (t && s.scorers.find(sc => {
    if (sc.blocked) return false;
    const want = scorerToken(sc, secret);
    return want.length === t.length && crypto.timingSafeEqual(Buffer.from(want), Buffer.from(t));
  })) || null;
}

module.exports = { HttpError, applyAction, applyScorerAction, migrateState, newDemoState, publicState, scorerToken, scorerFromToken };

/* Tournament Live — client (public views + admin panel) */
(() => {
  'use strict';

  let S = null;                 // tournament state from server
  let token = localStorage.getItem('tl_admin') || '';
  let defaultPw = localStorage.getItem('tl_defpw') === '1';
  let matchFilter = 'all';
  let refFilter = '';
  let adminTab = 'live';
  let pendingRender = false;
  const prevScores = {};

  const $app = document.getElementById('app');

  // Line icons (24px grid, stroke = currentColor)
  const ICONS = {
    home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M10 21v-6h4v6"/>',
    calendar: '<rect x="3" y="4.5" width="18" height="16.5" rx="2.5"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/>',
    table: '<rect x="3" y="3.5" width="18" height="17" rx="2.5"/><path d="M3 9h18M3 14.5h18M9 9v11.5"/>',
    trophy: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4Z"/><path d="M17 5.5h2.5a2 2 0 0 1-2 3.5H17M7 5.5H4.5a2 2 0 0 0 2 3.5H7"/>',
    ball: '<circle cx="12" cy="12" r="9"/><path d="m12 7.5 4.3 3.1-1.6 5h-5.4l-1.6-5L12 7.5Z"/><path d="M12 3v4.5M16.3 10.6l4.3-1.3M14.7 15.6l2.6 3.8M9.3 15.6l-2.6 3.8M7.7 10.6 3.4 9.3"/>',
    share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>',
    link: '<path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1"/>',
    copy: '<rect x="8" y="8" width="13" height="13" rx="2.5"/><path d="M16 8V5.5A2.5 2.5 0 0 0 13.5 3h-8A2.5 2.5 0 0 0 3 5.5v8A2.5 2.5 0 0 0 5.5 16H8"/>',
    chat: '<path d="M4.5 19.5 5.8 15.7A8 8 0 1 1 8.5 18.4l-4 1.1Z"/><path d="M9 10.5c.4 1.6 1.9 3.1 3.5 3.6l1.2-1.1 1.8.9-.3 1.4c-3.4.3-7-3.3-6.7-6.7l1.4-.3.9 1.8L9 10.5Z"/>',
    pin: '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21Z"/><circle cx="12" cy="9.5" r="2.5"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14a6.5 6.5 0 0 1 3.5 6"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    megaphone: '<path d="M3 10v4a1 1 0 0 0 1 1h3l8 5V4L7 9H4a1 1 0 0 0-1 1Z"/><path d="M19 9a4 4 0 0 1 0 6"/>',
    whistle: '<path d="M11 9h10v3.5l-4.5 1.6A6 6 0 1 1 11 9Z"/><circle cx="9" cy="15" r="1.8"/><path d="M15 9V6.5"/>',
    shirt: '<path d="M8.5 3 3 6l2.2 4.2L7 9.3V21h10V9.3l1.8.9L21 6l-5.5-3a3.5 3.5 0 0 1-7 0Z"/>',
    chart: '<path d="M3 21h18"/><rect x="5" y="11" width="3.2" height="7" rx="1"/><rect x="10.4" y="6" width="3.2" height="12" rx="1"/><rect x="15.8" y="13" width="3.2" height="5" rx="1"/>',
    sliders: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
    radio: '<circle cx="12" cy="12" r="2.2"/><path d="M7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4M4.9 4.9a10 10 0 0 0 0 14.2M19.1 4.9a10 10 0 0 1 0 14.2"/>',
    play: '<path d="M7 4.5v15l12-7.5-12-7.5Z"/>',
    pause: '<path d="M8.5 5v14M15.5 5v14"/>',
    flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
    download: '<path d="M12 4v11M7 10l5 5 5-5M4 20h16"/>',
    upload: '<path d="M12 16V5M7 10l5-5 5 5M4 20h16"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
    chevron: '<path d="m6 9 6 6 6-6"/>',
    alert: '<path d="M12 3.5 2.5 20h19L12 3.5Z"/><path d="M12 10v4M12 17.2v.1"/>',
    crown: '<path d="m3 8 4.5 4L12 5l4.5 7L21 8l-2 11H5L3 8Z"/>',
    flame: '<path d="M12 3s5.5 4.5 5.5 10a5.5 5.5 0 0 1-11 0c0-2.6 1.6-4.3 1.6-4.3s.4 2.1 2 2.6C10.3 8 12 3 12 3Z"/>',
    cardIcon: '<rect x="6.5" y="3" width="11" height="18" rx="2"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16v4Z"/><path d="m13.5 6.5 4 4"/>',
    logout: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l-4-4 4-4M6 12h10"/>',
    eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    reset: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
    miss: '<circle cx="12" cy="12" r="9"/><path d="m15 9-6 6M9 9l6 6"/>',
    shield: '<path d="M12 3 4.5 6v6c0 4.4 3.2 7.8 7.5 9 4.3-1.2 7.5-4.6 7.5-9V6L12 3Z"/>',
    swap: '<path d="M4 8h13l-3.5-3.5M20 16H7l3.5 3.5"/>',
    boot: '<path d="M5 4v9.5c0 1 .5 2 1.5 2.5L12 19h8v-2.5c0-1.2-.8-2.2-2-2.4l-5-1L11 8V4H5Z"/><path d="M8 4v4"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
    pad: '<rect x="5" y="2.5" width="14" height="19" rx="3"/><path d="M10 18h4"/>',
    hand: '<path d="M7 11V5.5a1.5 1.5 0 0 1 3 0V10M10 9.5v-6a1.5 1.5 0 0 1 3 0V10M13 10V5a1.5 1.5 0 0 1 3 0v6M16 9.5a1.5 1.5 0 0 1 3 0V14a7 7 0 0 1-7 7h-1a6 6 0 0 1-5-2.7L3.6 15a1.5 1.5 0 0 1 2.4-1.8L7 14.5"/>',
    form: '<rect x="4.5" y="3" width="15" height="18" rx="2.5"/><path d="M8.5 8h7M8.5 12h7M8.5 16h4"/>',
    phone: '<path d="M5 4h3.5l1.5 4-2 1.5a11 11 0 0 0 5.5 5.5L15 13l4 1.5V18a2 2 0 0 1-2 2A15 15 0 0 1 3 6a2 2 0 0 1 2-2Z"/>',
    church: '<path d="M12 2v4M10 4h4M6 21V11l6-4 6 4v10M3 21h18M10 21v-4a2 2 0 0 1 4 0v4"/>',
    lock: '<rect x="4.5" y="10.5" width="15" height="10.5" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>',
  };
  const ic = (name, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;
  document.getElementById('logo').innerHTML = ic('ball');
  document.getElementById('share-btn').innerHTML = ic('share') + '<span>Share</span>';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ------------------------------------------------------------------ live updates
  // Local/Render: Socket.IO pushes the whole state. Vercel: Supabase Realtime sends a tiny
  // "changed" ping with the new version and we fetch it (CDN-cached per version).
  // Either way we also re-check in the background, so nobody is ever stuck on old scores.
  function applyState(st) {
    if (!st || !st.tournament) return;
    if (S && (st.updatedAt || 0) <= (S.updatedAt || 0)) return; // ignore old or duplicate copies
    S = st;
    if (token && route().name === 'admin') loadRegsSoon(); // new sign-ups appear without a reload
    document.title = S.tournament.name + ' — Live';
    document.getElementById('brand-name').textContent = S.tournament.name;
    scheduleRender();
  }
  async function fetchState(query = '') {
    try { const res = await fetch('/api/state' + query); if (res.ok) applyState(await res.json()); } catch {}
  }
  const fresh = () => fetchState('?fresh=' + Date.now());
  const conn = online => document.getElementById('conn').classList.toggle('hidden', online);
  const loadScript = src => new Promise((ok, bad) => { const el = document.createElement('script'); el.src = src; el.onload = ok; el.onerror = bad; document.head.appendChild(el); });
  // Background check: slow while realtime is healthy, every 5 s when it isn't.
  let every = 5000;
  (function loop() { setTimeout(() => { if (document.visibilityState === 'visible') fetchState(); loop(); }, every); })();
  (async () => {
    const cfg = await fetch('/api/config').then(x => x.json()).catch(() => ({ realtime: 'poll' }));
    try {
      if (cfg.realtime === 'socket') {
        await loadScript('/socket.io/socket.io.js');
        const socket = io();
        socket.on('state', applyState);
        socket.on('disconnect', () => { conn(false); every = 5000; });
        socket.on('connect', () => { conn(true); every = 60000; fresh(); });
      } else if (cfg.realtime === 'supabase') {
        await loadScript('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js');
        const client = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, { auth: { persistSession: false } });
        client.channel(cfg.channel)
          .on('broadcast', { event: 'changed' }, ({ payload }) => { if (!S || payload.v > S.updatedAt) fetchState('?v=' + payload.v); })
          .subscribe(status => {
            if (status === 'SUBSCRIBED') { conn(true); every = 30000; fresh(); }
            else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') { every = 5000; } // keep scores flowing by polling
          });
      }
    } catch { every = 5000; } // realtime unavailable: frequent checks instead
  })();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') fresh(); });
  window.addEventListener('online', fresh);

  function scheduleRender() {
    if (route().name === 'register' && document.getElementById('regform')) return; // keep what they've typed
    const a = document.activeElement;
    if (route().name === 'admin' && a && $app.contains(a) && /INPUT|SELECT|TEXTAREA/.test(a.tagName)) { pendingRender = true; return; }
    if (!document.getElementById('modal').classList.contains('hidden') && ['admin', 'score'].includes(route().name)) { pendingRender = true; return; }
    render();
  }
  $app.addEventListener('focusout', () => setTimeout(() => {
    if (pendingRender && !$app.contains(document.activeElement)) { pendingRender = false; scheduleRender(); }
  }, 50));

  // ------------------------------------------------------------------ helpers
  const team = id => S.teams.find(t => t.id === id);
  const goals = (m, side) => m.events.filter(e => (e.type === 'goal' || e.type === 'og') && e.side === side).length;
  const isLive = m => ['1h', 'ht', '2h'].includes(m.status);
  const played = m => m.status === 'ft';
  const byKick = (a, b) => (a.kickoff || '9').localeCompare(b.kickoff || '9');
  const groups = () => [...new Set(S.teams.map(t => t.group).filter(Boolean))].sort();
  const koRounds = () => [...new Set(S.matches.filter(m => m.stage === 'knockout').sort(byKick).map(m => m.round || 'Knockout'))];

  function minute(m) {
    if (m.status === 'ht') return 'HT';
    if (!m.clockStart) return '';
    const half = S.tournament.halfMinutes || 0;
    let min = m.clockOffset + Math.floor((Date.now() - m.clockStart) / 60000) + 1;
    const cap = m.status === '1h' ? half : half * 2;
    if (half && min > cap) return `${cap}+${min - cap}'`;
    return `${min}'`;
  }
  function statusHtml(m) {
    if (isLive(m)) return `<span class="live-badge" data-clock="${m.id}">${m.status === 'ht' ? 'HT' : minute(m) || 'LIVE'}</span>`;
    if (played(m)) return `<span class="ft">FT</span>`;
    return '';
  }
  const fmtTime = iso => iso ? new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'TBC';
  const fmtDay = iso => iso ? new Date(iso).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' }) : 'Date TBC';
  const dayKey = iso => iso ? new Date(iso).toDateString() : 'tbc';

  function sideName(m, side, withDot = true) {
    const t = team(m[side]);
    if (t) return `${withDot ? `<span class="dot" style="background:${esc(t.color)}"></span>` : ''}<span class="nm">${esc(t.name)}</span>`;
    return `${withDot ? '<span class="dot" style="background:#dfe5ee"></span>' : ''}<span class="nm placeholder">${esc(m[side + 'Label'] || 'TBD')}</span>`;
  }
  function winner(m) {
    if (!played(m)) return null;
    const h = goals(m, 'home'), a = goals(m, 'away');
    if (h !== a) return h > a ? 'home' : 'away';
    if (m.penalties && m.penalties.home !== m.penalties.away) return +m.penalties.home > +m.penalties.away ? 'home' : 'away';
    return null;
  }
  const stageLabel = m => m.stage === 'group' ? `Group ${m.group}${m.round ? ' · ' + m.round : ''}` : (m.round || 'Knockout');

  function matchRow(m) {
    const started = isLive(m) || played(m);
    const w = winner(m);
    const cls = s => (w ? (w === s ? 'win' : 'lose') : '');
    const h = goals(m, 'home'), a = goals(m, 'away');
    const key = m.id; const sc = `${h}-${a}`;
    const flash = prevScores[key] && prevScores[key] !== sc ? 'flash' : '';
    prevScores[key] = sc;
    return `<a class="match ${isLive(m) ? 'is-live' : ''} ${flash}" href="#/match/${m.id}">
      <div class="when">${started ? statusHtml(m) : fmtTime(m.kickoff)}${m.pitch ? `<small>${esc(m.pitch)}</small>` : ''}</div>
      <div class="teams">
        <div class="side ${cls('home')}">${sideName(m, 'home')}</div>
        <div class="side ${cls('away')}">${sideName(m, 'away')}</div>
        <div class="tag"><span>${esc(stageLabel(m))}</span>${m.referee ? `<span>${ic('whistle')}${esc(m.referee)}</span>` : ''}${m.penalties && played(m) ? ` · <span class="pens">Pens ${+m.penalties.home}-${+m.penalties.away}</span>` : ''}</div>
      </div>
      <div class="scores">${started ? `<span>${h}</span><span>${a}</span>` : ''}</div>
    </a>`;
  }

  // ------------------------------------------------------------------ lineups & stats
  const STATS = [['possession', 'Possession', '%'], ['shots', 'Shots'], ['shotsOnTarget', 'Shots on target'], ['saves', 'Saves'], ['interceptions', 'Interceptions'], ['tackles', 'Tackles'], ['passes', 'Passes'], ['corners', 'Corners'], ['fouls', 'Fouls'], ['offsides', 'Offsides']];
  const KEY_EVENTS = ['goal', 'og', 'yellow', 'red'];
  const TRACKED = ['shot_on', 'shot_off', 'save', 'interception', 'tackle', 'foul', 'corner', 'offside'];
  const EV_LABEL = { goal: 'Goal', og: 'Own goal', yellow: 'Yellow card', red: 'Red card', shot_on: 'Shot on target', shot_off: 'Shot', save: 'Save', interception: 'Interception', tackle: 'Tackle', foul: 'Foul', corner: 'Corner', offside: 'Offside' };
  // Scorer controls the organiser can switch on/off (Settings › Scorer settings)
  const CONTROL_GROUPS = [
    ['Match', [['clock', 'Match clock', 'Kick off, half time, full time'], ['possession', 'Possession', 'Who has the ball']]],
    ['Goals', [['goal', 'Goals'], ['assist', 'Assists'], ['og', 'Own goals']]],
    ['Attack', [['shot_off', 'Shots (missed)'], ['shot_on', 'Shots on target'], ['corner', 'Corners'], ['offside', 'Offsides']]],
    ['Defence', [['save', 'Saves'], ['interception', 'Interceptions'], ['tackle', 'Tackles']]],
    ['Discipline', [['foul', 'Fouls'], ['yellow', 'Yellow cards'], ['red', 'Red cards']]],
  ];
  const ALL_CONTROLS = CONTROL_GROUPS.flatMap(([, l]) => l.map(([k]) => k));
  const PRESETS = {
    'Goals only': ['clock', 'goal', 'og'],
    'Goals + assists': ['clock', 'goal', 'assist', 'og', 'yellow', 'red'],
    'Standard': ['clock', 'possession', 'goal', 'assist', 'og', 'shot_off', 'shot_on', 'save', 'corner', 'yellow', 'red'],
    'Full stats': ALL_CONTROLS,
    'Possession only': ['possession'],
  };
  const orgAllows = k => { const c = S.tournament.scorerControls; return !c || !!c[k]; };
  const controlsOn = () => ALL_CONTROLS.filter(orgAllows);
  const other = side => (side === 'home' ? 'away' : 'home');
  function possPct(m) {
    const p = m.poss; if (!p) return null;
    let h = p.home || 0, a = p.away || 0;
    if (p.side && p.since) { const d = Math.max(0, Date.now() - p.since); if (p.side === 'home') h += d; else a += d; }
    if (h + a < 3000) return null;
    const hp = Math.round(h / (h + a) * 100);
    return { home: hp, away: 100 - hp };
  }
  // Stats built from sideline taps. A keeper's save counts as a shot on target for the other team;
  // a goal counts as a shot on target. Organiser-entered numbers (m.stats) override any value.
  function autoStats(m) {
    const out = { home: {}, away: {} };
    const n = (side, t) => m.events.filter(e => e.side === side && e.type === t).length;
    if (m.events.some(e => TRACKED.includes(e.type))) {
      for (const side of ['home', 'away']) {
        const onT = n(side, 'goal') + n(side, 'shot_on') + n(other(side), 'save');
        Object.assign(out[side], {
          shotsOnTarget: onT, shots: onT + n(side, 'shot_off'), saves: n(side, 'save'), interceptions: n(side, 'interception'),
          tackles: n(side, 'tackle'), fouls: n(side, 'foul'), corners: n(side, 'corner'), offsides: n(side, 'offside'),
        });
      }
    }
    const pp = possPct(m);
    if (pp) { out.home.possession = pp.home; out.away.possession = pp.away; }
    return out;
  }
  function mergedStats(m) {
    const a = autoStats(m), man = m.stats || { home: {}, away: {} };
    const out = { home: {}, away: {} };
    for (const side of ['home', 'away']) for (const [k] of STATS) {
      const v = man[side]?.[k] != null ? man[side][k] : a[side][k];
      if (v != null) out[side][k] = v;
    }
    return out;
  }
  const FORMATIONS_BY = {
    3: ['1-1', '2'], 4: ['2-1', '1-2', '1-1-1'], 5: ['2-2', '2-1-1', '1-2-1', '3-1', '1-3'], 6: ['2-2-1', '3-1-1', '2-1-2', '3-2', '2-3'],
    7: ['2-3-1', '3-2-1', '2-2-2', '3-1-2', '3-3'], 8: ['3-3-1', '2-3-2', '3-2-2', '3-1-3', '2-4-1'], 9: ['3-4-1', '3-3-2', '4-3-1', '3-2-3'],
    10: ['3-4-2', '4-3-2', '4-4-1', '3-3-3'], 11: ['4-4-2', '4-3-3', '4-2-3-1', '3-5-2', '5-3-2', '4-1-4-1', '3-4-3'],
  };
  const pps = () => S.tournament.playersPerSide || 7;
  const formationsFor = n => FORMATIONS_BY[n] || [];
  const formatLabel = n => `${n}-a-side`;
  const refList = () => S.tournament.referees || [];
  const player = (tid, pid) => team(tid)?.players?.find(p => p.id === pid);
  const rowsOf = f => [1, ...(String(f || '').match(/\d+/g) || []).map(Number)];
  const slotCount = f => rowsOf(f).reduce((a, b) => a + b, 0);
  function lineupFor(m, side) {
    if (m.lineups && m.lineups[side]) return m.lineups[side];
    const t = team(m[side]);
    if (t && t.formation && (t.starters || []).some(Boolean)) return { formation: t.formation, starters: t.starters, subs: [], fromDefault: true };
    return null;
  }
  const shortName = n => { const p = String(n || '').trim().split(/\s+/); return p.length > 1 ? p[p.length - 1] : p[0] || ''; };
  // sides: [{ tid, lineup, half: 'bottom' | 'top' | 'full' }]
  function pitchHtml(sides) {
    const marks = sides.map(({ tid, lineup, half }) => {
      const t = team(tid), rows = rowsOf(lineup.formation), R = rows.length;
      const [y0, y1] = half === 'full' ? [91, 14] : [93, 57];
      let k = 0;
      return rows.map((n, ri) => {
        const y = R > 1 ? y0 + (y1 - y0) * ri / (R - 1) : y0;
        return Array.from({ length: n }, (_, j) => {
          const pid = lineup.starters[k++];
          const pl = player(tid, pid);
          let x = (j + 1) / (n + 1) * 100, yy = y;
          if (half === 'top') { yy = 100 - y; x = 100 - x; }
          return `<div class="pl" style="left:${x}%;top:${yy}%"><span class="shirt" style="background:${esc(t?.color || '#888')}">${esc(pl?.number || '')}</span><span class="pn">${esc(pl ? shortName(pl.name) : '—')}</span></div>`;
        }).join('');
      }).join('');
    }).join('');
    return `<div class="pitch ${sides.length === 1 ? 'single' : ''}"><div class="pitch-lines"><i class="mid"></i><i class="circle"></i><i class="box b1"></i><i class="box b2"></i></div>${marks}</div>`;
  }
  function lineupSection(m) {
    const H = lineupFor(m, 'home'), A = lineupFor(m, 'away');
    if (!H && !A) return '';
    const sides = [];
    if (H) sides.push({ tid: m.home, lineup: H, half: 'bottom' });
    if (A) sides.push({ tid: m.away, lineup: A, half: 'top' });
    const subs = (side, L) => {
      if (!L) return '';
      const t = team(m[side]);
      const used = new Set(L.starters);
      const list = (L.subs && L.subs.length ? L.subs : (t?.players || []).filter(p => !used.has(p.id)).map(p => p.id)).map(id => player(m[side], id)).filter(Boolean);
      return `<div><div class="lu-head"><span class="dot" style="background:${esc(t?.color || '#ccc')}"></span><span class="lu-name">${esc(t?.name || '')}</span><small>${esc(L.formation)}</small></div>
        ${list.length ? `<div class="sm-label">Substitutes</div>${list.map(p => `<div class="sub-row"><b>${esc(p.number)}</b> ${esc(p.name)} <small>${esc(p.pos)}</small></div>`).join('')}` : ''}</div>`;
    };
    return `<div class="section"><div class="section-head"><h2>Lineups</h2></div><div class="card pad">
      <div class="lu-labels"><span>${A ? `${esc(team(m.away)?.name || '')} · ${esc(A.formation)}` : ''}</span></div>
      ${pitchHtml(sides)}
      <div class="lu-labels"><span>${H ? `${esc(team(m.home)?.name || '')} · ${esc(H.formation)}` : ''}</span></div>
      <div class="grid2" style="margin-top:14px">${subs('home', H)}${subs('away', A)}</div></div></div>`;
  }
  // Stats are optional. A started/finished match without them shows a clear "not available" note.
  function statsSection(m) {
    if (m.status === 'scheduled') return '';
    const st = mergedStats(m);
    const hc = team(m.home)?.color || '#1e88e5', ac = team(m.away)?.color || '#e53935';
    const rows = STATS.filter(([k]) => (st.home[k] != null || st.away[k] != null) && ((+st.home[k] || 0) + (+st.away[k] || 0) > 0 || m.stats?.home?.[k] != null)).map(([k, l, u = '']) => {
      const h = +st.home[k] || 0, a = +st.away[k] || 0, tot = h + a || 1;
      return `<div class="st-row"><div class="st-top"><b>${h}${u}</b><span>${l}</span><b>${a}${u}</b></div>
        <div class="st-bar"><i style="width:${h / tot * 100}%;background:${esc(hc)}"></i><i style="width:${a / tot * 100}%;background:${esc(ac)}"></i></div></div>`;
    });
    const count = (side, type) => m.events.filter(e => e.side === side && e.type === type).length;
    const cardRow = (type, label) => count('home', type) + count('away', type) ? `<div class="st-row"><div class="st-top"><b>${count('home', type)}</b><span>${label}</span><b>${count('away', type)}</b></div></div>` : '';
    const cardRows = [cardRow('yellow', 'Yellow cards'), cardRow('red', 'Red cards')].join('');
    const note = rows.length ? '' : `<div class="st-empty">${ic('chart')}<div><b>Match stats not available</b><span>${isLive(m) ? 'Stats for this game haven\'t been added yet.' : 'The organiser hasn\'t added stats for this game.'}</span></div></div>`;
    return `<div class="section"><div class="section-head"><h2>Match stats</h2></div><div class="card pad">${note}${rows.join('')}${cardRows ? `<div class="${note ? 'st-cards-sep' : ''}">${cardRows}</div>` : ''}</div></div>`;
  }

  // ------------------------------------------------------------------ standings
  function standings(group) {
    const P = S.tournament;
    const rows = S.teams.filter(t => t.group === group).map(t => ({ t, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0, form: [] }));
    const get = id => rows.find(r => r.t.id === id);
    S.matches.filter(m => m.stage === 'group' && m.group === group && played(m)).sort(byKick).forEach(m => {
      const H = get(m.home), A = get(m.away);
      if (!H || !A) return;
      const h = goals(m, 'home'), a = goals(m, 'away');
      H.p++; A.p++; H.gf += h; H.ga += a; A.gf += a; A.ga += h;
      if (h > a) { H.w++; A.l++; H.pts += P.pointsWin; H.form.push('W'); A.form.push('L'); }
      else if (h < a) { A.w++; H.l++; A.pts += P.pointsWin; A.form.push('W'); H.form.push('L'); }
      else { H.d++; A.d++; H.pts += P.pointsDraw; A.pts += P.pointsDraw; H.form.push('D'); A.form.push('D'); }
    });
    return rows.sort((x, y) => y.pts - x.pts || (y.gf - y.ga) - (x.gf - x.ga) || y.gf - x.gf || x.t.name.localeCompare(y.t.name));
  }

  function standingsTable(g, compact = false) {
    const rows = standings(g);
    return `<div class="card"><div class="card-title"><span class="grp">${esc(g)}</span>Group ${esc(g)}</div><div class="table-wrap"><table class="std">
      <thead><tr><th>#</th><th class="team">Team</th><th>P</th>${compact ? '' : '<th class="hide-sm">W</th><th class="hide-sm">D</th><th class="hide-sm">L</th><th class="hide-sm">GF</th><th class="hide-sm">GA</th>'}<th>GD</th><th>Pts</th>${compact ? '' : '<th class="hide-sm">Form</th>'}</tr></thead>
      <tbody>${rows.map((r, i) => `<tr class="${i < 2 ? 'q' : ''}">
        <td class="pos">${i + 1}</td>
        <td class="team"><a href="#/team/${r.t.id}"><span class="dot" style="background:${esc(r.t.color)}"></span>${esc(r.t.name)}</a></td>
        <td>${r.p}</td>${compact ? '' : `<td class="hide-sm">${r.w}</td><td class="hide-sm">${r.d}</td><td class="hide-sm">${r.l}</td><td class="hide-sm">${r.gf}</td><td class="hide-sm">${r.ga}</td>`}
        <td>${r.gf - r.ga > 0 ? '+' : ''}${r.gf - r.ga}</td><td class="pts">${r.pts}</td>
        ${compact ? '' : `<td class="hide-sm"><span class="form">${r.form.slice(-5).map(f => `<i class="${f}">${f}</i>`).join('')}</span></td>`}
      </tr>`).join('') || `<tr><td colspan="12" class="empty">No teams</td></tr>`}</tbody></table></div></div>`;
  }

  function scorers() {
    const map = new Map();
    S.matches.forEach(m => m.events.forEach(e => {
      if (!e.player) return;
      const tid = e.type === 'og' ? (e.side === 'home' ? m.away : m.home) : m[e.side];
      const get = (name, t) => { const kk = name.toLowerCase() + '|' + t; if (!map.has(kk)) map.set(kk, { player: name, team: t, goals: 0, assists: 0, yellow: 0, red: 0 }); return map.get(kk); };
      const r = get(e.player, tid);
      if (e.type === 'goal' && e.assist) get(e.assist, m[e.side]).assists++;
      if (e.type === 'goal') r.goals++;
      if (e.type === 'yellow') r.yellow++;
      if (e.type === 'red') r.red++;
    }));
    return [...map.values()];
  }

  // ------------------------------------------------------------------ routing
  function route() {
    const parts = (location.hash.replace(/^#\/?/, '') || '').split('/');
    return { name: parts[0] || 'home', id: parts[1] };
  }
  window.addEventListener('hashchange', () => { if (typeof regDone !== 'undefined' && route().name !== 'register') regDone = null; window.scrollTo(0, 0); render(); });

  const NAV = [
    ['home', 'home', 'Home'], ['matches', 'calendar', 'Matches'], ['standings', 'table', 'Table'], ['bracket', 'trophy', 'Bracket'], ['stats', 'chart', 'Stats'],
  ];
  function renderNav() {
    const r = route().name;
    const active = { team: 'standings', match: 'matches' }[r] || r;
    const html = NAV.map(([k, i, l]) => `<a href="#/${k === 'home' ? '' : k}" class="${active === k ? 'active' : ''}">${ic(i)}${l}</a>`).join('');
    document.getElementById('bottomnav').innerHTML = html;
    document.getElementById('tabs').innerHTML = NAV.map(([k, i, l]) => `<a href="#/${k === 'home' ? '' : k}" class="${active === k ? 'active' : ''}">${ic(i)}${l}</a>`).join('');
  }

  function render() {
    if (!S) return;
    renderNav();
    const r = route();
    document.body.classList.toggle('scorer-mode', r.name === 'score');
    if (r.name === 'score') { $app.innerHTML = viewScore(r.id); bindScore(r.id); return; }
    const views = { register: viewRegister, home: viewHome, matches: viewMatches, standings: viewStandings, bracket: viewBracket, stats: viewStats, team: viewTeam, match: viewMatch, teams: viewTeams, admin: viewAdmin };
    $app.innerHTML = (views[r.name] || viewHome)(r.id) + (r.name === 'admin' ? '' : `<footer class="foot">Scores update live &nbsp;·&nbsp; <a href="#/teams">All teams</a> &nbsp;·&nbsp; <a href="#/admin">Organiser login</a></footer>`);
    bindView(r);
  }

  // ------------------------------------------------------------------ views
  function viewHome() {
    const T = S.tournament;
    const live = S.matches.filter(isLive).sort(byKick);
    const upcoming = S.matches.filter(m => m.status === 'scheduled').sort(byKick).slice(0, 5);
    const results = S.matches.filter(played).sort(byKick).reverse().slice(0, 5);
    const totalGoals = S.matches.reduce((n, m) => n + goals(m, 'home') + goals(m, 'away'), 0);
    return `
      <section class="hero">
        <div class="eyebrow"><i></i>${live.length ? 'Live now' : 'Tournament'}</div>
        <h1>${esc(T.name)}</h1>
        ${T.subtitle ? `<div class="sub">${esc(T.subtitle)}</div>` : ''}
        <div class="meta">
          ${T.location ? `<span class="chip">${ic('pin')}${esc(T.location)}</span>` : ''}
          ${T.dates ? `<span class="chip">${ic('calendar')}${esc(T.dates)}</span>` : ''}
          <span class="chip">${ic('users')}${formatLabel(T.playersPerSide || 7)}</span>
          ${T.halfMinutes ? `<span class="chip">${ic('clock')}2 × ${T.halfMinutes} min</span>` : ''}
        </div>
        <div class="stats-row">
          <div class="stat"><b>${S.teams.length}</b><span>Teams</span></div>
          <div class="stat"><b>${S.matches.filter(played).length}/${S.matches.length}</b><span>Played</span></div>
          <div class="stat"><b>${totalGoals}</b><span>Goals</span></div>
        </div>
      </section>
      ${live.length ? `<section class="section" id="live"><div class="section-head"><h2><span class="live-badge">LIVE</span> Now playing</h2></div>
        <div class="live-grid">${live.map(liveCard).join('')}</div></section>` : ''}
      ${T.announcement ? `<div class="announce">${ic('megaphone')}<div>${esc(T.announcement)}</div></div>` : ''}
      ${T.regOpen ? `<a class="reg-card" href="#/register"><div class="reg-ic">${ic('form')}</div><div class="grow"><b>Team registration is open</b><span>${T.regDeadline ? 'Closes ' + esc(T.regDeadline) : 'Sign your team up in 2 minutes'}${T.regFee ? ' · ' + esc(T.regFee) : ''}</span></div><span class="btn green sm">Register</span></a>` : ''}
      <div class="share-card"><div><h3>${ic('share')}Share this tournament</h3><p>Send the link to players and fans. It opens straight to live scores, fixtures and the table.</p></div>
        <div class="btn-row"><button class="btn wa" data-share="wa-page">${ic('chat')}WhatsApp</button><button class="btn sec" data-share="page">${ic('link')}Copy & share</button></div></div>
      <section class="section"><div class="section-head"><h2>Up next</h2><a href="#/matches">All matches${ic('arrow')}</a></div>
        <div class="card">${upcoming.map(matchRow).join('') || '<div class="empty">No upcoming matches</div>'}</div></section>
      ${results.length ? `<section class="section"><div class="section-head"><h2>Latest results</h2><a href="#/matches">All${ic('arrow')}</a></div>
        <div class="card">${results.map(matchRow).join('')}</div></section>` : ''}
      ${groups().length ? `<section class="section"><div class="section-head"><h2>Standings</h2><a href="#/standings">Full tables${ic('arrow')}</a></div>
        ${groups().map(g => standingsTable(g, true)).join('')}</section>` : ''}`;
  }

  function liveCard(m) {
    return `<a class="live-card" href="#/match/${m.id}">
      <div class="top"><span>${esc(stageLabel(m))}${m.pitch ? ' · ' + esc(m.pitch) : ''}</span>${statusHtml(m)}</div>
      <div class="row">
        <div class="t">${dotFor(m, 'home')}${nameFor(m, 'home')}</div>
        <div class="big">${goals(m, 'home')} - ${goals(m, 'away')}</div>
        <div class="t">${dotFor(m, 'away')}${nameFor(m, 'away')}</div>
      </div></a>`;
  }
  const dotFor = (m, s) => `<span class="dot lg" style="background:${esc(team(m[s])?.color || '#dfe5ee')}"></span>`;
  const nameFor = (m, s) => team(m[s]) ? esc(team(m[s]).name) : `<span class="placeholder">${esc(m[s + 'Label'] || 'TBD')}</span>`;

  function viewMatches() {
    const gs = groups();
    const hasKO = S.matches.some(m => m.stage === 'knockout');
    const filters = [['all', 'All'], ['live', 'Live'], ...gs.map(g => ['g:' + g, 'Group ' + g]), ...(hasKO ? [['ko', 'Knockout']] : []), ['done', 'Results']];
    let list = S.matches.slice().sort(byKick);
    if (matchFilter === 'live') list = list.filter(isLive);
    else if (matchFilter === 'ko') list = list.filter(m => m.stage === 'knockout');
    else if (matchFilter === 'done') list = list.filter(played).reverse();
    else if (matchFilter.startsWith('g:')) list = list.filter(m => m.stage === 'group' && m.group === matchFilter.slice(2));
    if (refFilter) list = list.filter(m => m.referee === refFilter);
    const byDay = [];
    list.forEach(m => {
      const k = dayKey(m.kickoff);
      let d = byDay.find(x => x.k === k);
      if (!d) byDay.push(d = { k, label: fmtDay(m.kickoff), items: [] });
      d.items.push(m);
    });
    const refs = [...new Set(S.matches.map(m => m.referee).filter(Boolean))].sort();
    return `<div class="filters">${filters.map(([k, l]) => `<button data-filter="${k}" class="${matchFilter === k ? 'active' : ''}">${l}</button>`).join('')}</div>
      ${refs.length ? `<div style="margin:-4px 2px 10px"><select class="in" id="ref-filter"><option value="">All referees</option>${refs.map(r => `<option ${refFilter === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select></div>` : ''}
      ${byDay.map(d => `${byDay.length > 1 ? `<div class="day-label">${esc(d.label)}</div>` : ''}<div class="card">${d.items.map(matchRow).join('')}</div>`).join('') || '<div class="card"><div class="empty">No matches here yet</div></div>'}`;
  }

  function viewStandings() {
    const gs = groups();
    return `<div class="section-head"><h2>Group standings</h2></div>
      ${gs.map(g => `<div class="section">${standingsTable(g)}</div>`).join('') || '<div class="card"><div class="empty">No groups yet</div></div>'}
      ${gs.length ? '<div class="legend" style="border:0">Top 2 (green) qualify · Sorted by points, goal difference, goals scored</div>' : ''}`;
  }

  function viewBracket() {
    const rounds = koRounds();
    if (!rounds.length) return '<div class="card"><div class="empty">The knockout bracket will appear here</div></div>';
    const ko = S.matches.filter(m => m.stage === 'knockout').sort(byKick);
    return `<div class="section-head"><h2>Knockout stage</h2></div><div class="bracket">${rounds.map(r => `
      <div class="b-col"><h3>${esc(r)}</h3><div class="b-list">${ko.filter(m => (m.round || 'Knockout') === r).map(m => {
        const w = winner(m), started = isLive(m) || played(m);
        const row = s => `<div class="b-row ${w === s ? 'win' : ''}"><span style="display:flex;gap:8px;align-items:center;min-width:0">${sideName(m, s)}</span><b>${started ? goals(m, s) : ''}${m.penalties && played(m) ? ` <small>(${+m.penalties[s]})</small>` : ''}</b></div>`;
        return `<a class="b-match ${/final/i.test(r) && !/semi|quarter/i.test(r) ? 'final' : ''}" href="#/match/${m.id}">${row('home')}${row('away')}
          <div class="b-meta"><span>${m.kickoff ? fmtTime(m.kickoff) : ''}${m.pitch ? ' · ' + esc(m.pitch) : ''}</span>${statusHtml(m)}</div></a>`;
      }).join('')}</div></div>`).join('')}</div>`;
  }

  function viewStats() {
    const all = scorers();
    const top = all.filter(r => r.goals).sort((a, b) => b.goals - a.goals || a.player.localeCompare(b.player));
    const cards = all.filter(r => r.yellow || r.red).sort((a, b) => (b.red * 3 + b.yellow) - (a.red * 3 + a.yellow));
    const row = (r, i, val) => `<div class="rank-row ${i === 0 ? 'top1' : ''}"><div class="n">${i === 0 && val === r.goals ? ic('crown') : i + 1}</div>
      <div class="who"><b>${esc(r.player)}</b><span><span class="dot" style="background:${esc(team(r.team)?.color || '#ccc')}"></span>${esc(team(r.team)?.name || '')}</span></div>
      <div class="v">${val}</div></div>`;
    const ast = all.filter(r => r.assists).sort((a, b) => b.assists - a.assists || a.player.localeCompare(b.player));
    const teamGoals = S.teams.map(t => ({ t, g: S.matches.reduce((n, m) => n + (m.home === t.id ? goals(m, 'home') : 0) + (m.away === t.id ? goals(m, 'away') : 0), 0) })).sort((a, b) => b.g - a.g).slice(0, 5);
    return `<div class="section"><div class="section-head"><h2>${ic('ball')}Top scorers</h2></div><div class="card">${top.map((r, i) => row(r, i, r.goals)).join('') || '<div class="empty">No goals recorded yet</div>'}</div></div>
      ${ast.length ? `<div class="section"><div class="section-head"><h2>${ic('arrow')}Top assists</h2></div><div class="card">${ast.map((r, i) => row(r, i, r.assists)).join('')}</div></div>` : ''}
      <div class="section"><div class="section-head"><h2>${ic('flame')}Highest scoring teams</h2></div><div class="card">${teamGoals.map((x, i) => `<div class="rank-row"><div class="n">${i + 1}</div><div class="who"><a href="#/team/${x.t.id}" style="display:flex;gap:8px;align-items:center;font-weight:700"><span class="dot" style="background:${esc(x.t.color)}"></span>${esc(x.t.name)}</a></div><div class="v">${x.g}</div></div>`).join('') || '<div class="empty">No teams</div>'}</div></div>
      ${cards.length ? `<div class="section"><div class="section-head"><h2>${ic('cardIcon')}Discipline</h2></div><div class="card">${cards.map((r, i) => `<div class="rank-row"><div class="n">${i + 1}</div><div class="who"><b>${esc(r.player)}</b><span>${esc(team(r.team)?.name || '')}</span></div><div class="v" style="font-size:14px">${r.yellow ? `<span class="card-y"></span> ${r.yellow}` : ''} ${r.red ? `<span class="card-r"></span> ${r.red}` : ''}</div></div>`).join('')}</div></div>` : ''}`;
  }

  function viewTeams() {
    return `<div class="section-head"><h2>Teams</h2></div><div class="card">${S.teams.slice().sort((a, b) => (a.group + a.name).localeCompare(b.group + b.name)).map(t => `
      <a class="list-row" href="#/team/${t.id}"><span class="dot lg" style="background:${esc(t.color)}"></span><div class="grow"><b>${esc(t.name)}</b><div class="sm">${[t.group ? 'Group ' + esc(t.group) : '', esc(t.org || '')].filter(Boolean).join(' · ')}</div></div>›</a>`).join('') || '<div class="empty">No teams yet</div>'}</div>`;
  }

  function viewTeam(id) {
    const t = team(id);
    if (!t) return '<div class="card"><div class="empty">Team not found</div></div>';
    const ms = S.matches.filter(m => m.home === id || m.away === id).sort(byKick);
    const st = t.group ? standings(t.group) : [];
    const pos = st.findIndex(r => r.t.id === id);
    const r = st[pos];
    const sc = scorers().filter(x => x.team === id && x.goals).sort((a, b) => b.goals - a.goals);
    return `<section class="hero"><div style="display:flex;gap:12px;align-items:center"><span class="dot" style="width:44px;height:44px;border-radius:12px;background:${esc(t.color)}"></span>
      <div><h1>${esc(t.name)}</h1><div class="sub">${[t.group ? `Group ${esc(t.group)}${pos >= 0 ? ` · ${ordinal(pos + 1)} place` : ''}` : '', esc(t.org || '')].filter(Boolean).join(' · ')}</div></div></div>
      ${r ? `<div class="stats-row"><div class="stat"><b>${r.pts}</b><span>Points</span></div><div class="stat"><b>${r.w}-${r.d}-${r.l}</b><span>W-D-L</span></div><div class="stat"><b>${r.gf}:${r.ga}</b><span>Goals</span></div></div>` : ''}
      </section>
      <div class="section"><div class="section-head"><h2>Matches</h2></div><div class="card">${ms.map(matchRow).join('') || '<div class="empty">No matches</div>'}</div></div>
      ${sc.length ? `<div class="section"><div class="section-head"><h2>Scorers</h2></div><div class="card">${sc.map((x, i) => `<div class="rank-row"><div class="n">${i + 1}</div><div class="who"><b>${esc(x.player)}</b></div><div class="v">${x.goals}</div></div>`).join('')}</div></div>` : ''}
      ${(t.players || []).length ? `<div class="section"><div class="section-head"><h2>Squad</h2>${t.formation ? `<span class="chip dark">${esc(t.formation)}</span>` : ''}</div>
        ${t.formation && (t.starters || []).some(Boolean) ? `<div class="card pad" style="margin-bottom:12px">${pitchHtml([{ tid: t.id, lineup: { formation: t.formation, starters: t.starters }, half: 'full' }])}</div>` : ''}
        <div class="card">${['GK', 'DF', 'MF', 'FW', ''].map(pos => t.players.filter(p => (p.pos || '') === pos || (pos === '' && !['GK', 'DF', 'MF', 'FW'].includes(p.pos)))).map(list => list.sort((a, b) => (+a.number || 99) - (+b.number || 99)).map(p => `<div class="list-row"><span class="shirt sm" style="background:${esc(t.color)}">${esc(p.number)}</span><div class="grow"><b>${esc(p.name)}</b></div><span class="sm">${esc(posName(p.pos))}</span></div>`).join('')).join('')}</div></div>` : ''}
      <div class="btn-row"><button class="btn sec" data-share="team">${ic('share')}Share team page</button></div>`;
  }
  const posName = p => ({ GK: 'Goalkeeper', DF: 'Defender', MF: 'Midfielder', FW: 'Forward' }[p] || p || '');
  const ordinal = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');

  function evIcon(e) {
    return { goal: ic('ball'), og: ic('ball') + '<small>OG</small>', yellow: '<span class="card-y"></span>', red: '<span class="card-r"></span>' }[e.type];
  }
  function viewMatch(id) {
    const m = S.matches.find(x => x.id === id);
    if (!m) return '<div class="card"><div class="empty">Match not found</div></div>';
    const started = isLive(m) || played(m);
    const evs = m.events.slice().sort((a, b) => (a.minute ?? 999) - (b.minute ?? 999));
    const scorerList = side => evs.filter(e => (e.type === 'goal' || e.type === 'og') && e.side === side && e.player).map(e => `<div>${esc(shortName(e.player))}${e.type === 'og' ? ' (OG)' : ''}${e.minute != null ? ` ${e.minute}'` : ''}</div>`).join('');
    const status = isLive(m) ? statusHtml(m) : played(m) ? 'Full time' : `${fmtDay(m.kickoff)} · ${fmtTime(m.kickoff)}`;
    return `<div class="md-head">
        <div class="crumb">${esc(stageLabel(m))}${m.pitch ? ' · ' + esc(m.pitch) : ''}${m.referee ? `<br>${ic('whistle')}Referee: ${esc(m.referee)}` : ''}</div>
        <div class="row">
          <a class="t" href="${team(m.home) ? '#/team/' + m.home : 'javascript:void 0'}">${dotFor(m, 'home')}${nameFor(m, 'home')}</a>
          <div class="big">${started ? `${goals(m, 'home')} - ${goals(m, 'away')}` : 'vs'}</div>
          <a class="t" href="${team(m.away) ? '#/team/' + m.away : 'javascript:void 0'}">${dotFor(m, 'away')}${nameFor(m, 'away')}</a>
        </div>
        <div class="status">${status}</div>
        ${m.penalties && played(m) ? `<div class="status">Penalties: ${+m.penalties.home} - ${+m.penalties.away}</div>` : ''}
        ${started ? `<div class="sc-list"><div>${scorerList('home')}</div><div>${scorerList('away')}</div></div>` : ''}
      </div>
      <div class="section" style="margin-top:16px"><div class="section-head"><h2>Match events</h2></div>
        <div class="card"><div class="timeline">${evs.filter(e => KEY_EVENTS.includes(e.type) && (e.player || e.type !== 'goal')).map(e => {
          const who = `<span class="pn2">${esc(e.player || '')}${e.assist ? `<small class="ast">Assist: ${esc(e.assist)}</small>` : ''}</span>`;
          return `<div class="ev">
          <div class="l">${e.side === 'home' ? `${who}<span class="evi">${evIcon(e)}</span>` : ''}</div>
          <div class="m">${e.minute != null ? e.minute + "'" : ''}</div>
          <div class="r">${e.side === 'away' ? `<span class="evi">${evIcon(e)}</span>${who}` : ''}</div></div>`; }).join('') || `<div class="empty">${started ? 'No events recorded' : 'Match not started yet'}</div>`}</div></div></div>
      ${statsSection(m)}${lineupSection(m)}
      <div class="btn-row"><button class="btn wa" data-share="wa-match">${ic('chat')}WhatsApp</button><button class="btn sec" data-share="match">${ic('share')}Share match</button></div>`;
  }

  // ------------------------------------------------------------------ sharing
  const siteUrl = () => location.origin + location.pathname;
  function shareText(kind) {
    const r = route(); const T = S.tournament;
    const n = (m, sd) => team(m[sd])?.name || m[sd + 'Label'] || 'TBD';
    const line = m => isLive(m) || played(m)
      ? `${n(m, 'home')} ${goals(m, 'home')}-${goals(m, 'away')} ${n(m, 'away')}${isLive(m) ? ` (${m.status === 'ht' ? 'HT' : minute(m) || 'LIVE'})` : ' (FT)'}`
      : `${fmtTime(m.kickoff)}  ${n(m, 'home')} vs ${n(m, 'away')}`;
    if (kind.includes('match')) {
      const m = S.matches.find(x => x.id === r.id);
      return { text: `*${T.name}*\n${stageLabel(m)}\n${line(m)}${m.referee ? `\nReferee: ${m.referee}` : ''}\n\nFollow it live:`, url: location.href };
    }
    if (kind === 'team') return { text: `*${team(r.id)?.name}* at *${T.name}*\nFixtures, results and squad:`, url: location.href };
    const fl = formatLabel(T.playersPerSide || 7);
    const meta = [(T.subtitle || '').includes(fl) ? '' : fl, T.location, T.dates].filter(Boolean).join(' · ');
    const live = S.matches.filter(isLive).sort(byKick);
    const next = S.matches.filter(m => m.status === 'scheduled').sort(byKick).slice(0, 3);
    let text = `*${T.name}*${T.subtitle ? '\n' + T.subtitle : ''}\n${meta}`;
    if (live.length) text += `\n\n*LIVE NOW*\n${live.map(m => '• ' + line(m)).join('\n')}`;
    else if (next.length) text += `\n\n*UP NEXT*\n${next.map(m => '• ' + line(m)).join('\n')}`;
    text += `\n\nLive scores, fixtures & table:`;
    return { text, url: siteUrl() };
  }
  async function share(kind = 'page') {
    const { text, url } = shareText(kind);
    const full = `${text}\n${url}`;
    const wa = `https://wa.me/?text=${encodeURIComponent(full)}`;
    if (kind.startsWith('wa-')) { window.open(wa, '_blank'); return; }
    const title = kind === 'page' ? 'Share tournament' : kind === 'team' ? 'Share team' : 'Share match';
    openModal(`<h3>${title}</h3><div class="stack">
      <div class="share-preview">${esc(text).replace(/\*([^*]+)\*/g, '<b>$1</b>').replace(/\n/g, '<br>')}<br><span class="share-url">${esc(url)}</span></div>
      <div class="share-actions">
        <a class="btn wa" target="_blank" rel="noopener" href="${wa}">${ic('chat')}WhatsApp</a>
        <button class="btn dark" id="copy-link">${ic('link')}Copy link</button>
        <button class="btn sec" id="copy-msg">${ic('copy')}Copy message</button>
        ${navigator.share ? `<button class="btn sec" id="native-share">${ic('share')}More apps</button>` : ''}
      </div></div>
      <div class="actions"><button class="btn ghost" data-close>Close</button></div>`);
    const copy = async (v, msg) => { try { await navigator.clipboard.writeText(v); } catch { const t = document.createElement('textarea'); t.value = v; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove(); } toast(msg); };
    document.getElementById('copy-link').onclick = () => copy(url, 'Link copied');
    document.getElementById('copy-msg').onclick = () => copy(full, 'Message copied');
    const ns = document.getElementById('native-share');
    if (ns) ns.onclick = () => navigator.share({ title: S.tournament.name, text, url }).catch(() => {});
  }
  document.getElementById('share-btn').onclick = () => share('page');

  // ------------------------------------------------------------------ modal/toast
  function openModal(html) {
    const el = document.getElementById('modal');
    el.innerHTML = `<div class="box">${html}</div>`;
    el.classList.remove('hidden');
    document.body.classList.add('modal-open');
    el.onclick = e => { if (e.target === el || e.target.closest('[data-close]')) closeModal(); };
    const f = el.querySelector('input:not([readonly]),select'); if (f) setTimeout(() => f.focus(), 30);
  }
  function closeModal() {
    document.getElementById('modal').classList.add('hidden');
    document.body.classList.remove('modal-open');
    if (pendingRender) { pendingRender = false; scheduleRender(); }
  }
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !document.getElementById('modal').classList.contains('hidden')) closeModal(); });
  let toastT;
  function toast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg; el.classList.remove('hidden', 'has-undo');
    clearTimeout(toastT); clearTimeout(typeof undoT === 'undefined' ? 0 : undoT); toastT = setTimeout(() => el.classList.add('hidden'), 2200);
  }

  // ------------------------------------------------------------------ live clock
  setInterval(() => {
    if (!S) return;
    document.querySelectorAll('[data-clock]').forEach(el => {
      const m = S.matches.find(x => x.id === el.dataset.clock);
      if (m && isLive(m)) el.textContent = m.status === 'ht' ? 'HT' : minute(m) || 'LIVE';
    });
  }, 1000);

  // ================================================================== ADMIN
  async function api(type, payload = {}) {
    const res = await fetch('/api/action', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-admin-token': token }, body: JSON.stringify({ type, ...payload }) });
    const out = await res.json().catch(() => ({}));
    if (res.status === 401) { token = ''; localStorage.removeItem('tl_admin'); render(); }
    if (!res.ok) { toast(out.error || 'Error'); throw new Error(out.error); }
    await fresh(); // show the change straight away, before the realtime ping arrives
    return out;
  }

  function viewAdmin() {
    if (!token) return `<div class="card pad stack" style="max-width:380px;margin:30px auto">
      <div class="logo" style="width:44px;height:44px;border-radius:13px">${ic('lock')}</div><h2 style="margin:0;letter-spacing:-.02em">Organiser login</h2><p style="margin:0;color:var(--muted)">Enter the admin password to update scores and fixtures.</p>
      <form id="login" class="stack"><input class="in" type="password" name="pw" placeholder="Password" autocomplete="current-password" required>
      <button class="btn green" style="width:100%">Log in</button></form>
      <a href="#/" class="back-link">${ic('back', 'sm')}Back to site</a></div>`;
    const tabs = [['live', 'radio', 'Live'], ['matches', 'calendar', 'Fixtures'], ['teams', 'users', 'Teams'], ['scorers', 'pad', 'Scorers'], ['settings', 'sliders', 'Settings']];
    if (adminScorers === null) loadScorers();
    if (adminRegs === null) loadRegs();
    const body = { live: adminLive, matches: adminMatches, teams: adminTeams, scorers: adminScorersTab, settings: adminSettings }[adminTab]();
    return `${defaultPw ? '<div class="warn">' + ic('alert') + '<div>Using the default password "admin". Set the ADMIN_PASSWORD environment variable on your server before sharing the site.</div></div>' : ''}
      <div class="admin-head"><h2>Organiser</h2>
      <div style="display:flex;gap:6px"><a class="btn sec sm" href="#/" aria-label="View site">${ic('eye')}<span class="lbl">View site</span></a><button class="btn ghost sm" data-share="page" aria-label="Share">${ic('share')}<span class="lbl">Share</span></button><button class="btn ghost sm" id="logout" aria-label="Log out">${ic('logout')}<span class="lbl">Log out</span></button></div></div>
      <form id="tname" class="card pad" style="margin-bottom:14px;display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap">
        <label class="f" style="flex:1 1 220px">Tournament name<input class="in" name="name" value="${esc(S.tournament.name)}" required placeholder="e.g. Champions Cup 2026"></label>
        <button class="btn green">Save name</button></form>
      <div class="admin-tabs">${tabs.map(([k, i, l]) => `<button data-atab="${k}" class="${adminTab === k ? 'active' : ''}">${ic(i)}${l}${k === 'teams' && pendingRegs() ? `<i class="tab-badge">${pendingRegs()}</i>` : ''}</button>`).join('')}</div>${body}`;
  }

  function adminLive() {
    const live = S.matches.filter(isLive).sort(byKick);
    const next = S.matches.filter(m => m.status === 'scheduled').sort(byKick).slice(0, 8);
    const done = S.matches.filter(played).sort(byKick).reverse();
    const block = (title, list) => list.length ? `<div class="section"><div class="section-head"><h2>${title}</h2></div><div class="card">${list.map(ctlCard).join('')}</div></div>` : '';
    const setup = !S.teams.length ? `<div class="card pad stack" style="margin-bottom:16px;border-top:3px solid var(--g-600)"><b>Set up your tournament</b>
      <div class="hint">Pick a name and format (5s, 7s, 11s…). Everything else is optional — or skip this and just add teams.</div>
      <div class="btn-row" style="margin:0"><button class="btn green" id="open-setup">${ic('plus')}Create tournament</button><button class="btn ghost" data-atab="teams">Skip, add teams</button></div></div>` : '';
    return setup + (block('Live now', live) + block('Up next', next) + block('Finished', done) || '<div class="card"><div class="empty">No matches. Add teams (Teams tab) and generate fixtures (Fixtures tab).</div></div>');
  }

  function ctlCard(m) {
    const next = {
      scheduled: ['1h', 'play', 'Kick off', 'green'],
      '1h': ['ht', 'pause', 'Half time', 'dark'],
      ht: ['2h', 'play', 'Start 2nd half', 'green'],
      '2h': ['ft', 'flag', 'Full time', 'dark'],
      ft: null,
    }[m.status];
    const evs = m.events.filter(e => KEY_EVENTS.includes(e.type)).map(e => `<span>${e.type === 'yellow' ? '<span class="card-y"></span>' : e.type === 'red' ? '<span class="card-r"></span>' : ic('ball')}<b>${esc(e.player ? shortName(e.player) : (e.type === 'og' ? 'OG' : 'Goal'))}</b>${e.minute != null ? `${e.minute}'` : ''}<small>${esc(team(m[e.side])?.short || (e.side === 'home' ? 'H' : 'A'))}</small><button data-rmev="${m.id}|${e.id}" aria-label="Remove event">${ic('x')}</button></span>`).join('');
    const row = side => `<div class="ctl-team">
        <div class="nm">${sideName(m, side)}</div>
        <div class="sc">${goals(m, side)}</div>
        <button class="btn green goal-btn" data-goal="${m.id}|${side}">${ic('plus')}Goal</button>
        <button class="btn sec card-btn" data-card="${m.id}|${side}" aria-label="Card">${ic('cardIcon')}</button>
      </div>`;
    const tool = (attr, icon, label, extra = '') => `<button class="btn sm ghost" ${attr}>${ic(icon)}<span>${label}</span>${extra}</button>`;
    return `<div class="ctl ${isLive(m) ? 'live' : ''}">
      <div class="hdr"><div class="meta"><span>${esc(stageLabel(m))}</span><span>${ic('clock')}${fmtTime(m.kickoff)}${m.pitch ? ' · ' + esc(m.pitch) : ''}</span><span>${ic('whistle')}${m.referee ? esc(m.referee) : '<span class="no-ref">No referee</span>'}</span><span>${ic('pad')}${scorerName(m.scorerId) ? esc(scorerName(m.scorerId)) : 'No scorer'}</span></div>${statusHtml(m) || '<span class="sched">Scheduled</span>'}</div>
      ${row('home')}${row('away')}
      ${evs ? `<div class="evs">${evs}</div>` : ''}
      ${next ? `<button class="btn ${next[3]} status-main" data-status="${m.id}|${next[0]}">${ic(next[1])}${next[2]}</button>` : ''}
      <div class="tools">
        <a class="btn sm sec pad-link" href="#/score/${m.id}">${ic('pad')}<span>Score pad</span></a>
        ${tool(`data-quick="${m.id}"`, 'edit', 'Score')}
        ${tool(`data-assign="${m.id}"`, 'user', 'Scorer')}
        ${tool(`data-events="${m.id}"`, 'list', 'Events', m.events.length ? `<i class="cnt">${m.events.length}</i>` : '')}
        ${tool(`data-ref="${m.id}"`, 'whistle', 'Referee')}
        ${tool(`data-lineup="${m.id}"`, 'shirt', 'Lineups', m.lineups && (m.lineups.home || m.lineups.away) ? ic('check', 'ok') : '')}
        ${tool(`data-stats="${m.id}"`, 'chart', 'Stats', m.stats ? ic('check', 'ok') : '')}
        ${m.stage === 'knockout' ? tool(`data-pens="${m.id}"`, 'ball', 'Penalties') : ''}
        ${m.status !== 'scheduled' ? tool(`data-undo="${m.id}"`, 'reset', 'Reset') : ''}
      </div></div>`;
  }

  function teamOptions(sel) {
    return `<option value="">— TBD —</option>` + S.teams.slice().sort((a, b) => a.name.localeCompare(b.name)).map(t => `<option value="${t.id}" ${t.id === sel ? 'selected' : ''}>${esc(t.name)}${t.group ? ' (' + esc(t.group) + ')' : ''}</option>`).join('');
  }
  const toLocalInput = iso => { if (!iso) return ''; const d = new Date(iso); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };

  function adminMatches() {
    const gs = groups();
    const now = new Date(); now.setMinutes(0, 0, 0); now.setHours(now.getHours() + 1);
    return `<div class="card pad stack"><b>Generate group fixtures (round robin)</b>
        <div style="font-size:13px;color:var(--muted)">Creates every team-vs-team match in each group. Replaces unplayed group fixtures for the chosen groups.</div>
        <form id="gen" class="stack">
          <div class="grid3">
            <label class="f">Groups<input class="in" name="groups" value="${esc(gs.join(','))}" placeholder="A,B"></label>
            <label class="f">Legs<select class="in" name="legs"><option value="1">Single</option><option value="2">Home & away</option></select></label>
            <label class="f">Pitches<input class="in" type="number" min="1" name="pitches" value="1"></label>
            <label class="f">First kickoff<input class="in" type="datetime-local" name="start" value="${toLocalInput(now.toISOString())}"></label>
            <label class="f">Slot (min)<input class="in" type="number" min="1" name="interval" value="${(S.tournament.halfMinutes || 10) * 2 + 5}"></label>
          </div>
          <button class="btn green">Generate fixtures</button></form></div>
      <div class="section" style="margin-top:16px"><div class="section-head"><h2>All matches (${S.matches.length})</h2><button class="btn sm green" id="add-match">+ Add match</button></div>
        <div class="card">${S.matches.slice().sort(byKick).map(m => `<div class="list-row"><div class="grow">
          <b>${nameFor(m, 'home')} vs ${nameFor(m, 'away')}</b>
          <div class="sm">${esc(stageLabel(m))} · ${m.kickoff ? fmtDay(m.kickoff) + ' ' + fmtTime(m.kickoff) : 'No time'}${m.pitch ? ' · ' + esc(m.pitch) : ''} · ${played(m) ? `FT ${goals(m, 'home')}-${goals(m, 'away')}` : isLive(m) ? 'LIVE' : 'Scheduled'}</div></div>
          <button class="btn sm sec" data-edit="${m.id}">Edit</button></div>`).join('') || '<div class="empty">No matches</div>'}</div></div>`;
  }

  function matchForm(m) {
    const isNew = !m; m = m || { stage: 'knockout', round: '', group: '', home: '', away: '', homeLabel: '', awayLabel: '', kickoff: '', pitch: '', referee: '' };
    openModal(`<h3>${isNew ? 'Add match' : 'Edit match'}</h3><form id="mform" class="stack">
      <div class="grid2"><label class="f">Stage<select class="in" name="stage"><option value="group" ${m.stage === 'group' ? 'selected' : ''}>Group</option><option value="knockout" ${m.stage === 'knockout' ? 'selected' : ''}>Knockout</option></select></label>
      <label class="f">Group (group stage)<input class="in" name="group" value="${esc(m.group)}" placeholder="A"></label></div>
      <label class="f">Round name<input class="in" name="round" value="${esc(m.round)}" placeholder="Round 1 / Quarter-final / Semi-final / Final" list="roundlist"></label>
      <datalist id="roundlist"><option>Round of 16</option><option>Quarter-final</option><option>Semi-final</option><option>3rd place</option><option>Final</option></datalist>
      <div class="grid2"><label class="f">Home team<select class="in" name="home">${teamOptions(m.home)}</select></label>
      <label class="f">Away team<select class="in" name="away">${teamOptions(m.away)}</select></label></div>
      <div class="grid2"><label class="f">Home placeholder<input class="in" name="homeLabel" value="${esc(m.homeLabel)}" placeholder="Winner Group A"></label>
      <label class="f">Away placeholder<input class="in" name="awayLabel" value="${esc(m.awayLabel)}" placeholder="2nd Group B"></label></div>
      <div class="grid2"><label class="f">Kickoff<input class="in" type="datetime-local" name="kickoff" value="${toLocalInput(m.kickoff)}"></label>
      <label class="f">Pitch / venue<input class="in" name="pitch" value="${esc(m.pitch)}" placeholder="Pitch 1"></label></div>
      <label class="f">Referee<input class="in" name="referee" value="${esc(m.referee || '')}" list="reflist" placeholder="Referee name"></label>
      <datalist id="reflist">${refList().map(x => `<option>${esc(x)}</option>`).join('')}</datalist>
      <div class="actions">${isNew ? '' : '<button type="button" class="btn red" id="del-match" style="margin-right:auto">Delete</button>'}<button type="button" class="btn ghost" data-close>Cancel</button><button class="btn green">Save</button></div></form>`);
    document.getElementById('mform').onsubmit = async e => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target));
      f.group = f.group.toUpperCase().trim();
      f.kickoff = f.kickoff ? new Date(f.kickoff).toISOString() : '';
      await api(isNew ? 'addMatch' : 'updateMatch', { match: isNew ? f : { ...f, id: m.id } });
      closeModal(); toast('Saved');
    };
    const del = document.getElementById('del-match');
    if (del) del.onclick = async () => { if (confirm('Delete this match?')) { await api('deleteMatch', { id: m.id }); closeModal(); toast('Deleted'); } };
  }

  function adminTeams() {
    const palette = ['#e53935', '#1e88e5', '#43a047', '#f9a825', '#8e24aa', '#fb8c00', '#00897b', '#37474f', '#d81b60', '#3949ab'];
    return `${regsSection()}<div class="card pad stack"><b>Add team</b><form id="addteam" style="display:flex;gap:8px;flex-wrap:wrap">
        <input class="color-in" type="color" name="color" value="${palette[S.teams.length % palette.length]}">
        <input class="in" name="name" placeholder="Team name" required style="flex:2 1 160px">
        <input class="in" name="group" placeholder="Group (A)" style="flex:1 1 80px" value="${esc(groups()[0] || 'A')}">
        <button class="btn green">Add</button></form>
        <div style="font-size:13px;color:var(--muted)">Tip: paste many names at once — one per line — using “Bulk add”. <button class="btn sm ghost" id="bulk">Bulk add</button></div></div>
      <div class="section" style="margin-top:16px"><div class="section-head"><h2>Teams (${S.teams.length})</h2></div><div class="card">
      ${S.teams.slice().sort((a, b) => (a.group + a.name).localeCompare(b.group + b.name)).map(t => `<form class="list-row" data-team="${t.id}">
        <input class="color-in" type="color" name="color" value="${esc(t.color)}">
        <input class="in" name="name" value="${esc(t.name)}" aria-label="Team name">
        <input class="in" name="group" value="${esc(t.group)}" placeholder="Grp" aria-label="Group">
        <button class="btn sm sec">${ic('check')}Save</button>
        <button type="button" class="btn sm ghost" data-squad="${t.id}">${ic('users')}${(t.players || []).length}</button>
        <button type="button" class="btn sm ghost" data-deflu="${t.id}">${ic('shirt')}${t.formation ? esc(t.formation) : 'Lineup'}</button>
        <button type="button" class="btn sm ghost" data-delteam="${t.id}" title="Delete team">${ic('x')}</button></form>`).join('') || '<div class="empty">No teams yet</div>'}</div></div>`;
  }

  function scorerSettingsCard() {
    const on = new Set(controlsOn());
    const preset = Object.entries(PRESETS).find(([, l]) => l.length === on.size && l.every(k => on.has(k)))?.[0];
    return `<form id="scorerctl" class="card pad stack" style="margin-top:16px">
      <div><b>Scorer settings</b><div class="hint" style="margin-top:4px">Choose what every sideline scorer can enter. Turned-off controls disappear from their score pad. You (organiser) always have everything.</div></div>
      <div class="preset-row">${Object.keys(PRESETS).map(n => `<button type="button" class="chip-btn ${preset === n ? 'on' : ''}" data-preset="${esc(n)}">${esc(n)}</button>`).join('')}</div>
      ${CONTROL_GROUPS.map(([g, list]) => `<div class="ctl-group"><div class="sm-label">${g}</div><div class="ctl-grid">${list.map(([k, l, d]) => `
        <label class="toggle"><input type="checkbox" name="${k}" ${on.has(k) ? 'checked' : ''}><span class="sw"></span><span class="tl">${l}${d ? `<small>${d}</small>` : ''}</span></label>`).join('')}</div></div>`).join('')}
      <div class="hint" id="ctl-count">${on.size} of ${ALL_CONTROLS.length} controls on${preset ? ` · ${esc(preset)}` : ' · Custom'}</div>
      <button class="btn green">${ic('check')}Save scorer settings</button></form>`;
  }

  function adminSettings() {
    const T = S.tournament;
    return `<form id="settings" class="card pad stack"><b>Tournament details</b>
        <label class="f">Name<input class="in" name="name" value="${esc(T.name)}" required></label>
        <label class="f">Subtitle<input class="in" name="subtitle" value="${esc(T.subtitle)}" placeholder="5-a-side Football Tournament"></label>
        <div class="grid2"><label class="f">Location<input class="in" name="location" value="${esc(T.location)}"></label>
        <label class="f">Dates<input class="in" name="dates" value="${esc(T.dates)}"></label></div>
        <div class="grid3"><label class="f">Half length (min)<input class="in" type="number" min="1" name="halfMinutes" value="${T.halfMinutes}"></label>
        <label class="f">Points for win<input class="in" type="number" min="0" name="pointsWin" value="${T.pointsWin}"></label>
        <label class="f">Points for draw<input class="in" type="number" min="0" name="pointsDraw" value="${T.pointsDraw}"></label></div>
        <label class="f">Announcement (shown on home page)<textarea class="in" name="announcement" rows="3">${esc(T.announcement)}</textarea></label>
        <b style="margin-top:8px">Format & rules</b>
        <div class="grid3">
          <label class="f">Format<select class="in" name="playersPerSide">${[5, 6, 7, 8, 9, 10, 11].map(n => `<option value="${n}" ${pps() === n ? 'selected' : ''}>${n}s (${formatLabel(n)})</option>`).join('')}</select></label>
          <label class="f">Max squad size<input class="in" type="number" min="0" name="squadMax" value="${T.squadMax || 0}" title="0 = no limit"></label>
          <label class="f">Substitutions<select class="in" name="rollingSubs"><option value="true" ${T.rollingSubs !== false ? 'selected' : ''}>Rolling (unlimited)</option><option value="false" ${T.rollingSubs === false ? 'selected' : ''}>Limited</option></select></label>
        </div>
        <b style="margin-top:8px">Referees</b>
        <label class="f">One referee per line. Used when generating fixtures (rotated across matches) and in each match's referee picker.<textarea class="in" name="referees" rows="4" placeholder="John Mathew&#10;Ahmed Khan">${esc(refList().join('\n'))}</textarea></label>
        <button class="btn green">Save settings</button></form>
      ${regSettingsCard()}
      ${scorerSettingsCard()}
      <div class="card pad stack" style="margin-top:16px"><b>Backup & reset</b>
        <div style="font-size:13px;color:var(--muted)">Download a backup regularly during the tournament. Restore it if the server restarts and data is lost.</div>
        <div class="btn-row" style="margin:0"><button class="btn sec" id="backup">${ic('download')}Download backup</button>
        <label class="btn sec">${ic('upload')}Restore backup<input type="file" id="restore" accept=".json,application/json" hidden></label></div>
        <div class="btn-row" style="margin:0"><button class="btn ghost" id="reset-empty">${ic('plus')}Create new tournament</button><button class="btn ghost" id="reset-demo">Load demo data</button></div></div>`;
  }

  function eventForm(matchId, side, kind) {
    const m = S.matches.find(x => x.id === matchId);
    const t = team(m[side]);
    const squadTeam = team(m[kind === 'goal' ? side : side]);
    const known = [...new Set([...(squadTeam?.players || []).map(p => p.name), ...S.matches.flatMap(x => x.events.filter(e => e.player && x[e.side] === m[side] && e.type !== 'og').map(e => e.player))])];
    const types = kind === 'goal' ? [['goal', ic('ball') + 'Goal'], ['og', 'Own goal']] : [['yellow', '<span class="card-y"></span>Yellow'], ['red', '<span class="card-r"></span>Red']];
    let type = types[0][0];
    openModal(`<h3>${kind === 'goal' ? 'Goal' : 'Card'} — ${t ? esc(t.name) : esc(m[side + 'Label'] || side)}</h3><form id="evform" class="stack">
      <div class="seg">${types.map(([k, l], i) => `<button type="button" data-type="${k}" class="${i ? '' : 'active'}">${l}</button>`).join('')}</div>
      <label class="f"><span id="pl-label">Player name (optional)</span><input class="in" name="player" list="players" autocomplete="off"></label>
      <datalist id="players">${known.map(p => `<option>${esc(p)}</option>`).join('')}</datalist>
      <label class="f">Minute (blank = current)<input class="in" type="number" min="0" name="minute" placeholder="${esc(minute(m).replace(/'/g, ''))}"></label>
      <div class="actions"><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn green">Add</button></div></form>`);
    document.querySelectorAll('#evform .seg button').forEach(b => b.onclick = () => {
      type = b.dataset.type;
      document.querySelectorAll('#evform .seg button').forEach(x => x.classList.toggle('active', x === b));
      document.getElementById('pl-label').textContent = type === 'og' ? 'Player who scored the own goal (opponent)' : 'Player name (optional)';
    });
    document.getElementById('evform').onsubmit = async e => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target));
      await api('addEvent', { id: matchId, event: { type, side, player: f.player, minute: f.minute } });
      closeModal(); toast(kind === 'goal' ? 'Goal added' : 'Card added');
    };
  }

  // ------------------------------------------------------------------ setup wizard & referee picker
  function setupWizard() {
    openModal(`<h3>Create new tournament</h3>
      <div class="warn">${ic('alert')}<div>This clears the current teams, matches and scores. Download a backup first if you need them.</div></div>
      <form id="wiz" class="stack">
        <label class="f">Tournament name <input class="in" name="name" placeholder="e.g. Champions Cup 2027" autofocus></label>
        <div><label class="f" style="margin-bottom:6px">Format</label>
        <div class="seg" id="wiz-fmt">${[5, 6, 7, 8, 9, 11].map(n => `<button type="button" data-n="${n}" class="${n === 7 ? 'active' : ''}">${n}s</button>`).join('')}</div></div>
        <details class="more"><summary><span>More details <span class="opt">— all optional, change any time in Settings</span></span>${ic('chevron')}</summary><div class="stack">
          <label class="f">Subtitle <span class="opt">optional</span><input class="in" name="subtitle" placeholder="e.g. Corporate Football League"></label>
          <div class="grid3">
            <label class="f">Half length (min)<input class="in" type="number" min="1" name="halfMinutes" placeholder="10"></label>
            <label class="f">Max squad size<input class="in" type="number" min="0" name="squadMax" placeholder="No limit"></label>
            <label class="f">Win / draw pts<input class="in" name="pts" placeholder="3 / 1"></label>
          </div>
          <div class="grid2"><label class="f">Location<input class="in" name="location"></label><label class="f">Dates<input class="in" name="dates" placeholder="e.g. 20–21 Dec"></label></div>
          <label class="f">Referees <span class="opt">one per line</span><textarea class="in" name="referees" rows="3"></textarea></label>
        </div></details>
        <div class="hint">Only the name matters, and even that can wait. Teams, squads, lineups, referees and stats are all optional.</div>
        <div class="actions"><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn green">${ic('check')}Create tournament</button></div></form>`);
    let n = 7;
    document.querySelectorAll('#wiz-fmt button').forEach(b => b.onclick = () => { n = +b.dataset.n; document.querySelectorAll('#wiz-fmt button').forEach(x => x.classList.toggle('active', x === b)); });
    document.getElementById('wiz').onsubmit = async e => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target));
      const [w, d] = String(f.pts || '3/1').split('/').map(x => parseInt(x));
      if (!confirm('Clear everything and create this tournament?')) return;
      await api('reset', { demo: false, setup: {
        name: f.name.trim() || 'My Tournament', subtitle: f.subtitle, location: f.location, dates: f.dates,
        halfMinutes: f.halfMinutes || 10, squadMax: f.squadMax || 0, playersPerSide: n,
        pointsWin: isNaN(w) ? 3 : w, pointsDraw: isNaN(d) ? 1 : d, referees: f.referees || '', announcement: '' } });
      closeModal(); adminTab = 'teams'; toast('Tournament created. Add your teams.'); render();
    };
  }

  function refereePicker(mid) {
    const m = S.matches.find(x => x.id === mid);
    openModal(`<h3>Referee</h3><div style="font-size:13px;color:var(--muted);margin:-8px 0 12px">${nameFor(m, 'home')} vs ${nameFor(m, 'away')} · ${fmtTime(m.kickoff)}</div>
      <form id="rf" class="stack">
        ${refList().length ? `<div class="ref-list">${refList().map(x => `<label><input type="radio" name="pick" value="${esc(x)}" ${m.referee === x ? 'checked' : ''}> ${esc(x)}</label>`).join('')}</div>` : '<div style="font-size:13px;color:var(--muted)">Tip: add your referees in Settings so you can just tap them here.</div>'}
        <label class="f">Or type a name<input class="in" name="other" value="${refList().includes(m.referee) ? '' : esc(m.referee || '')}"></label>
        <div class="actions"><button type="button" class="btn ghost" id="rf-clear" style="margin-right:auto">Remove</button><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn green">Save</button></div></form>`);
    const f = document.getElementById('rf');
    f.other.oninput = () => f.querySelectorAll('[name=pick]').forEach(x => x.checked = false);
    f.onsubmit = async e => { e.preventDefault(); const pick = f.querySelector('[name=pick]:checked')?.value; await api('updateMatch', { match: { id: mid, referee: f.other.value.trim() || pick || '' } }); closeModal(); toast('Referee saved'); };
    document.getElementById('rf-clear').onclick = async () => { await api('updateMatch', { match: { id: mid, referee: '' } }); closeModal(); };
  }

  // ------------------------------------------------------------------ squad / lineup / stats editors
  function squadForm(tid) {
    const t = team(tid);
    let rows = (t.players || []).map(p => ({ ...p }));
    const draw = () => {
      openModal(`<h3>Squad — ${esc(t.name)}</h3><form id="sqf" class="stack">
        <div class="sq-rows">${rows.map((p, i) => `<div class="sq-row" data-i="${i}">
          <input class="in" name="number" value="${esc(p.number)}" placeholder="#" style="width:56px;flex:none">
          <input class="in" name="name" value="${esc(p.name)}" placeholder="Player name">
          <select class="in" name="pos" style="width:72px;flex:none">${['', 'GK', 'DF', 'MF', 'FW'].map(x => `<option ${p.pos === x ? 'selected' : ''}>${x}</option>`).join('')}</select>
          <button type="button" class="btn sm ghost" data-rm="${i}">${ic('x')}</button></div>`).join('') || '<div class="empty">No players yet</div>'}</div>
        <div class="btn-row" style="margin:0"><button type="button" class="btn sm sec" id="sq-add">+ Add player</button><button type="button" class="btn sm ghost" id="sq-paste">Paste list</button></div>
        <div class="actions"><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn green">Save squad</button></div></form>`);
      const box = document.getElementById('sqf');
      const collect = () => { box.querySelectorAll('.sq-row').forEach(r => { const p = rows[+r.dataset.i]; p.number = r.querySelector('[name=number]').value; p.name = r.querySelector('[name=name]').value; p.pos = r.querySelector('[name=pos]').value; }); };
      box.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { collect(); rows.splice(+b.dataset.rm, 1); draw(); });
      document.getElementById('sq-add').onclick = () => { collect(); rows.push({ name: '', number: String(rows.length + 1), pos: '' }); draw(); const ins = document.querySelectorAll('#sqf [name=name]'); ins[ins.length - 1]?.focus(); };
      document.getElementById('sq-paste').onclick = () => {
        collect();
        const txt = prompt('One player per line. Optional: number and position, e.g.\n10 Leo Silva FW');
        if (!txt) return;
        txt.split('\n').map(l => l.trim()).filter(Boolean).forEach(l => {
          const m = l.match(/^(\d+)?\s*(.*?)\s*(GK|DF|MF|FW)?$/i);
          rows.push({ number: m[1] || '', name: m[2] || l, pos: (m[3] || '').toUpperCase() });
        });
        draw();
      };
      box.onsubmit = async e => { e.preventDefault(); collect(); await api('saveSquad', { id: tid, players: rows }); closeModal(); toast('Squad saved'); };
    };
    draw();
  }

  // ctx: { title, tid, formation, starters, subs, withSubs, onSave(lineup, asDefault), onClear, sideSwitch }
  function lineupEditor(ctx) {
    const t = team(ctx.tid);
    const players = (t?.players || []).slice().sort((a, b) => (+a.number || 99) - (+b.number || 99));
    let formation = ctx.formation || t?.formation || formationsFor(pps())[0] || '2-2-2';
    let starters = (ctx.starters || []).slice();
    let subs = new Set(ctx.subs || []);
    const draw = () => {
      const rows = rowsOf(formation);
      const need = slotCount(formation);
      starters.length = need;
      let k = 0;
      const slotHtml = rows.map((n, ri) => `<div class="slot-row"><span class="slot-lbl">${ri === 0 ? 'GK' : ri === 1 ? 'Defence' : ri === rows.length - 1 ? 'Attack' : 'Midfield'}</span>
        <div class="slot-sel">${Array.from({ length: n }, () => { const i = k++; return `<select class="in" data-slot="${i}"><option value="">—</option>${optGroups(players, starters[i])}</select>`; }).join('')}</div></div>`).join('');
      const used = new Set(starters.filter(Boolean));
      openModal(`<h3>${ctx.title}</h3>${ctx.sideSwitch || ''}
        ${!players.length ? `<div class="warn">${esc(t?.name || 'This team')} has no squad yet. Add players in Admin › Teams › Squad.</div>` : ''}
        <form id="luf" class="stack">
          <label class="f">Formation (outfield rows, back to front)<input class="in" name="formation" list="fmls" value="${esc(formation)}" placeholder="e.g. 2-3-1 or 4-4-2"></label>
          <datalist id="fmls">${formationsFor(pps()).map(f => `<option value="${f}">${formatLabel(pps())}</option>`).join('')}</datalist>
          <div style="font-size:12px;color:var(--muted)">${need} starters (1 GK + ${need - 1} outfield)</div>
          ${need !== pps() ? `<div class="warn" style="margin:0">This formation has ${need} players, but the tournament is ${formatLabel(pps())} (${pps()} players). Try ${formationsFor(pps()).slice(0, 3).join(', ')}.</div>` : ''}
          ${slotHtml}
          ${ctx.withSubs && players.length ? `<div><div class="sm-label">Substitutes</div><div class="subs-box">${players.filter(p => !used.has(p.id)).map(p => `<label><input type="checkbox" data-sub="${p.id}" ${subs.has(p.id) ? 'checked' : ''}> ${esc(p.number ? p.number + '. ' : '')}${esc(p.name)}</label>`).join('') || '<span class="sm">All players are starting</span>'}</div></div>` : ''}
          <div class="pitch-preview">${pitchHtml([{ tid: ctx.tid, lineup: { formation, starters }, half: 'full' }])}</div>
          ${ctx.withSubs ? `<label style="display:flex;gap:8px;align-items:center;font-size:14px"><input type="checkbox" name="asDefault"> Also save as ${esc(t?.name || 'team')}'s default lineup</label>` : ''}
          <div class="actions">${ctx.onClear ? '<button type="button" class="btn ghost" id="lu-clear" style="margin-right:auto">Clear</button>' : ''}<button type="button" class="btn ghost" data-close>Cancel</button><button class="btn green">Save lineup</button></div></form>`);
      const f = document.getElementById('luf');
      f.formation.onchange = () => { formation = f.formation.value.replace(/[^0-9-]/g, '') || formation; draw(); };
      f.querySelectorAll('[data-slot]').forEach(sel => sel.onchange = () => {
        const i = +sel.dataset.slot;
        const dup = starters.indexOf(sel.value);
        if (sel.value && dup >= 0 && dup !== i) starters[dup] = null; // a player can only fill one slot
        starters[i] = sel.value || null; subs.delete(sel.value); draw();
      });
      f.querySelectorAll('[data-sub]').forEach(cb => cb.onchange = () => { cb.checked ? subs.add(cb.dataset.sub) : subs.delete(cb.dataset.sub); });
      if (ctx.bindExtra) ctx.bindExtra();
      const clr = document.getElementById('lu-clear'); if (clr) clr.onclick = async () => { await ctx.onClear(); closeModal(); toast('Lineup cleared'); };
      f.onsubmit = async e => {
        e.preventDefault();
        formation = f.formation.value.replace(/[^0-9-]/g, '') || formation;
        await ctx.onSave({ formation, starters: starters.slice(0, slotCount(formation)), subs: [...subs].filter(id => !starters.includes(id)) }, f.asDefault?.checked);
        closeModal(); toast('Lineup saved');
      };
    };
    draw();
  }

  // Player options grouped by position, so the closed select shows just "10. Name"
  function optGroups(players, sel) {
    const groups = [['GK', 'Goalkeepers'], ['DF', 'Defenders'], ['MF', 'Midfielders'], ['FW', 'Forwards'], ['', 'Other']];
    const opt = p => `<option value="${p.id}" ${sel === p.id ? 'selected' : ''}>${esc(p.number ? p.number + '. ' : '')}${esc(p.name)}</option>`;
    return groups.map(([k, l]) => {
      const list = players.filter(p => k ? p.pos === k : !['GK', 'DF', 'MF', 'FW'].includes(p.pos));
      return list.length ? `<optgroup label="${l}">${list.map(opt).join('')}</optgroup>` : '';
    }).join('');
  }

  function matchLineup(mid, side = 'home') {
    const m = S.matches.find(x => x.id === mid);
    const cur = lineupFor(m, side);
    const sw = `<div class="seg" style="margin-bottom:12px">${['home', 'away'].map(sd => `<button type="button" data-lside="${sd}" class="${sd === side ? 'active' : ''}">${team(m[sd]) ? esc(team(m[sd]).name) : esc(m[sd + 'Label'] || sd)}</button>`).join('')}</div>`;
    if (!m[side]) { openModal(`<h3>Lineups</h3>${sw}<div class="warn">Pick the team for this match first (Fixtures › Edit).</div><div class="actions"><button class="btn ghost" data-close>Close</button></div>`); bindSw(); return; }
    function bindSw() { document.querySelectorAll('[data-lside]').forEach(b => b.onclick = () => matchLineup(mid, b.dataset.lside)); }
    lineupEditor({
      title: 'Match lineup', tid: m[side], formation: cur?.formation, starters: cur?.starters, subs: cur?.subs, withSubs: true, sideSwitch: sw, bindExtra: bindSw,
      onSave: (lineup, asDefault) => api('saveLineup', { id: mid, side, lineup, asDefault }),
      onClear: m.lineups?.[side] ? () => api('saveLineup', { id: mid, side, lineup: null }) : null,
    });
  }

  function statsForm(mid) {
    const m = S.matches.find(x => x.id === mid);
    const st = m.stats || { home: {}, away: {} };
    const au = autoStats(m);
    const ph = (side, k) => au[side][k] != null ? `placeholder="${au[side][k]} auto"` : '';
    openModal(`<h3>Match stats</h3><div class="hint" style="margin:-8px 0 12px">Grey numbers come from live scoring automatically. Type a number to override it, or clear it to go back to automatic. Leave blank anything you didn't track.</div>
      <form id="stf"><table class="st-edit"><thead><tr><th>${nameFor(m, 'home')}</th><th></th><th>${nameFor(m, 'away')}</th></tr></thead><tbody>
      ${STATS.map(([k, l, u]) => `<tr><td><input class="in" type="number" min="0" ${k === 'possession' ? 'max="100"' : ''} name="h_${k}" value="${st.home[k] ?? ''}" ${ph('home', k)}></td><td>${l}${u ? ' (' + u + ')' : ''}</td><td><input class="in" type="number" min="0" ${k === 'possession' ? 'max="100"' : ''} name="a_${k}" value="${st.away[k] ?? ''}" ${ph('away', k)}></td></tr>`).join('')}
      </tbody></table>
      <div class="actions">${m.stats ? '<button type="button" class="btn ghost" id="st-clear" style="margin-right:auto">Clear</button>' : ''}<button type="button" class="btn ghost" data-close>Cancel</button><button class="btn green">Save stats</button></div></form>`);
    const f = document.getElementById('stf');
    f.h_possession.oninput = () => { if (f.h_possession.value !== '') f.a_possession.value = Math.max(0, 100 - +f.h_possession.value); };
    f.a_possession.oninput = () => { if (f.a_possession.value !== '') f.h_possession.value = Math.max(0, 100 - +f.a_possession.value); };
    f.onsubmit = async e => {
      e.preventDefault();
      const out = { home: {}, away: {} };
      STATS.forEach(([k]) => { out.home[k] = f['h_' + k].value; out.away[k] = f['a_' + k].value; });
      await api('saveStats', { id: mid, stats: out }); closeModal(); toast('Stats saved');
    };
    const c = document.getElementById('st-clear'); if (c) c.onclick = async () => { await api('saveStats', { id: mid, stats: null }); closeModal(); };
  }

  // ================================================================== TEAM REGISTRATION
  const regUrl = () => `${location.origin}${location.pathname}#/register`;
  let regDraft = null, regDone = null;
  function newDraft() {
    const n = Math.max(S.tournament.playersPerSide || 7, 1);
    return { team: '', org: '', color: '#1e88e5', captain: '', phone: '', email: '', notes: '', agree: false, players: Array.from({ length: n }, (_, i) => ({ number: String(i + 1), name: '', pos: i === 0 ? 'GK' : '' })) };
  }
  function viewRegister() {
    const T = S.tournament;
    if (regDone) {
      const msg = `Hi, we've registered *${regDone.team}* for ${T.name}. Reference: ${regDone.ref}.`;
      return `<div class="reg-wrap"><div class="card pad reg-done">
        <div class="done-ic">${ic('check')}</div>
        <h2>Registration received</h2>
        <p class="hint">${esc(regDone.team)} is waiting for the organiser's approval.</p>
        <div class="ref">Reference <b>${esc(regDone.ref)}</b></div>
        ${T.regFee ? `<div class="fee-box">${ic('alert', 'sm')}<span><b>Registration fee:</b> ${esc(T.regFee)}</span></div>` : ''}
        <div class="btn-row" style="justify-content:center">
          ${T.regContact ? `<a class="btn wa" target="_blank" rel="noopener" href="https://wa.me/${esc(T.regContact.replace(/\D/g, ''))}?text=${encodeURIComponent(msg)}">${ic('chat')}Message the organiser</a>` : ''}
          <a class="btn sec" href="#/" id="reg-home">${ic('home')}Back to tournament</a></div></div></div>`;
    }
    if (!T.regOpen) return `<div class="reg-wrap"><div class="card pad reg-done"><div class="done-ic off">${ic('lock')}</div><h2>Registration is closed</h2>
      <p class="hint">${T.regContact ? 'Questions? Message the organiser.' : 'Check back later or ask the organiser.'}</p>
      <div class="btn-row" style="justify-content:center">${T.regContact ? `<a class="btn wa" target="_blank" rel="noopener" href="https://wa.me/${esc(T.regContact.replace(/\D/g, ''))}">${ic('chat')}WhatsApp organiser</a>` : ''}<a class="btn sec" href="#/">Back to tournament</a></div></div></div>`;
    const d = regDraft || (regDraft = newDraft());
    const min = T.playersPerSide || 1, max = T.squadMax || 40;
    const sw = ['#e53935', '#1e88e5', '#43a047', '#f9a825', '#8e24aa', '#fb8c00', '#00897b', '#0a0a0a', '#ffffff', '#d81b60'];
    return `<div class="reg-wrap">
      <section class="hero reg-hero"><div class="eyebrow"><i></i>Team registration</div><h1>${esc(T.name)}</h1>
        <div class="meta"><span class="chip">${ic('users')}${formatLabel(T.playersPerSide || 7)}</span>${T.regDeadline ? `<span class="chip">${ic('clock')}Closes ${esc(T.regDeadline)}</span>` : ''}${T.location ? `<span class="chip">${ic('pin')}${esc(T.location)}</span>` : ''}</div></section>
      ${T.regFee ? `<div class="fee-box">${ic('alert', 'sm')}<span><b>Registration fee:</b> ${esc(T.regFee)}</span></div>` : ''}
      <form id="regform" class="stack" novalidate>
        <div class="card pad stack"><div class="reg-step"><span>1</span>Team</div>
          <label class="f">Team name *<input class="in" name="team" value="${esc(d.team)}" maxlength="40" placeholder="e.g. St. Mary's Youth" autocomplete="off"></label>
          <label class="f"><span>Church / parish / group <span class="opt">· optional</span></span><input class="in" name="org" value="${esc(d.org)}" maxlength="60" placeholder="e.g. St. Mary's Church, Manama"></label>
          <div><label class="f">Team colour</label><div class="swatches">${sw.map(c => `<button type="button" class="swatch ${d.color === c ? 'on' : ''}" data-color="${c}" style="background:${c}" aria-label="${c}"></button>`).join('')}<input type="color" class="color-in" name="color" value="${esc(d.color)}" aria-label="Custom colour"></div></div>
        </div>
        <div class="card pad stack"><div class="reg-step"><span>2</span>Captain</div>
          <label class="f">Captain's name *<input class="in" name="captain" value="${esc(d.captain)}" maxlength="60" autocomplete="name"></label>
          <label class="f">WhatsApp / phone *<input class="in" name="phone" type="tel" value="${esc(d.phone)}" inputmode="tel" placeholder="+973 3xxx xxxx" autocomplete="tel"></label>
          <label class="f"><span>Email <span class="opt">· optional</span></span><input class="in" name="email" type="email" value="${esc(d.email)}" autocomplete="email"></label>
          <div class="hint">Only the organiser sees these details.</div>
        </div>
        <div class="card pad stack"><div class="reg-step"><span>3</span>Players <span class="opt" id="pcount">${d.players.filter(p => p.name.trim()).length} added · min ${min}, max ${max}</span></div>
          <div class="reg-players" id="regplayers">${regPlayerRows(d)}</div>
          <button type="button" class="btn sec" id="reg-addp" ${d.players.length >= max ? 'disabled' : ''}>${ic('plus')}Add player</button>
        </div>
        <div class="card pad stack"><div class="reg-step"><span>4</span>Confirm</div>
          ${T.regRules ? `<div class="rules-box">${esc(T.regRules)}</div>` : ''}
          <label class="f"><span>Anything the organiser should know? <span class="opt">· optional</span></span><textarea class="in" name="notes" rows="2" maxlength="500">${esc(d.notes)}</textarea></label>
          <label class="agree"><input type="checkbox" name="agree" ${d.agree ? 'checked' : ''}><span>${T.regRules ? 'We agree to the rules above' : 'We agree to play by the tournament rules and the referee’s decisions'}</span></label>
        </div>
        <button class="btn green reg-submit" id="reg-submit">${ic('check')}Submit registration</button>
      </form></div>`;
  }
  const regPlayerRows = d => d.players.map((p, i) => `<div class="rp-row" data-i="${i}">
      <input class="in rp-no" name="pno" value="${esc(p.number)}" inputmode="numeric" maxlength="3" placeholder="#" aria-label="Shirt number">
      <input class="in" name="pname" value="${esc(p.name)}" maxlength="60" placeholder="${i === 0 ? 'Goalkeeper name' : 'Player ' + (i + 1)}" aria-label="Player name">
      <select class="in rp-pos" name="ppos" aria-label="Position">${['', 'GK', 'DF', 'MF', 'FW'].map(x => `<option value="${x}" ${p.pos === x ? 'selected' : ''}>${x || 'Pos'}</option>`).join('')}</select>
      <button type="button" class="btn ghost sm" data-rp-rm="${i}" aria-label="Remove player">${ic('x')}</button></div>`).join('');

  function bindRegister() {
    const f = document.getElementById('regform');
    const home = document.getElementById('reg-home'); if (home) home.onclick = () => { regDone = null; };
    if (!f) return;
    const d = regDraft, T = S.tournament, max = T.squadMax || 40;
    const sync = () => {
      for (const k of ['team', 'org', 'captain', 'phone', 'email', 'notes']) d[k] = f.elements.namedItem(k).value;
      d.color = f.elements.namedItem('color').value; d.agree = f.elements.namedItem('agree').checked;
      f.querySelectorAll('.rp-row').forEach(row => { const p = d.players[+row.dataset.i]; p.number = row.querySelector('[name=pno]').value; p.name = row.querySelector('[name=pname]').value; p.pos = row.querySelector('[name=ppos]').value; });
      document.getElementById('pcount').textContent = `${d.players.filter(p => p.name.trim()).length} added · min ${T.playersPerSide || 1}, max ${max}`;
    };
    const redrawPlayers = () => { document.getElementById('regplayers').innerHTML = regPlayerRows(d); bindRows(); document.getElementById('reg-addp').disabled = d.players.length >= max; sync(); };
    const bindRows = () => f.querySelectorAll('[data-rp-rm]').forEach(b => b.onclick = () => { sync(); d.players.splice(+b.dataset.rpRm, 1); redrawPlayers(); });
    bindRows();
    f.addEventListener('input', sync); f.addEventListener('change', sync);
    f.querySelectorAll('[data-color]').forEach(b => b.onclick = () => { f.elements.namedItem('color').value = b.dataset.color; f.querySelectorAll('.swatch').forEach(x => x.classList.toggle('on', x === b)); sync(); });
    document.getElementById('reg-addp').onclick = () => {
      sync(); d.players.push({ number: String(d.players.length + 1), name: '', pos: '' }); redrawPlayers();
      const ins = f.querySelectorAll('[name=pname]'); ins[ins.length - 1]?.focus();
    };
    f.onsubmit = async e => {
      e.preventDefault(); sync();
      const bad = (name, msg) => { toast(msg); const el = f.elements.namedItem(name); el?.focus?.(); el?.classList?.add('err'); return true; };
      f.querySelectorAll('.err').forEach(x => x.classList.remove('err'));
      if (d.team.trim().length < 2 && bad('team', 'Team name is required')) return;
      if (d.captain.trim().length < 2 && bad('captain', "Captain's name is required")) return;
      if (d.phone.replace(/\D/g, '').length < 7 && bad('phone', 'Enter a WhatsApp / phone number')) return;
      const players = d.players.filter(p => p.name.trim());
      if (players.length < (T.playersPerSide || 1)) { toast(`Add at least ${T.playersPerSide} players`); f.querySelector('[name=pname]:placeholder-shown')?.focus(); return; }
      if (!d.agree) { toast('Please tick the agreement'); return; }
      const btn = document.getElementById('reg-submit'); btn.disabled = true; btn.textContent = 'Sending…';
      try {
        const res = await fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...d, players }) });
        const out = await res.json().catch(() => ({}));
        if (!res.ok) { toast(out.error || 'Could not send. Try again.'); btn.disabled = false; btn.innerHTML = ic('check') + 'Submit registration'; return; }
        regDone = { ref: out.ref, team: d.team.trim() }; regDraft = null;
        window.scrollTo(0, 0); render();
      } catch { toast('No connection. Try again.'); btn.disabled = false; btn.innerHTML = ic('check') + 'Submit registration'; }
    };
  }

  // ---- organiser side
  let adminRegs = null;
  async function loadRegs() {
    adminRegs = adminRegs || [];
    try { const res = await fetch('/api/admin/registrations', { headers: { 'x-admin-token': token } }); if (res.ok) { adminRegs = await res.json(); scheduleRender(); } } catch {}
  }
  let regsTimer = null;
  function loadRegsSoon() { if (!regsTimer) regsTimer = setTimeout(() => { regsTimer = null; loadRegs(); }, 400); }
  const pendingRegs = () => (adminRegs || []).filter(r => r.status === 'pending').length;
  function regsSection() {
    const list = (adminRegs || []).slice().sort((a, b) => ({ pending: 0, approved: 1, rejected: 2 }[a.status] - { pending: 0, approved: 1, rejected: 2 }[b.status]) || b.at - a.at);
    const T = S.tournament;
    const head = `<div class="section-head"><h2>Registrations${pendingRegs() ? ` <span class="tab-badge static">${pendingRegs()} new</span>` : ''}</h2>
      <span class="hint">${T.regOpen ? 'Open' : 'Closed'} · <a href="#/admin" id="to-regset">settings</a></span></div>`;
    if (!list.length) return `<div class="section">${head}<div class="card pad hint">${T.regOpen ? `No registrations yet. Share the link: <b>${esc(regUrl().replace(/^https?:\/\//, ''))}</b>` : 'Registration is closed. Open it in Settings → Team registration to let captains sign up themselves.'}</div></div>`;
    const groups = [...new Set(S.teams.map(t => t.group).filter(Boolean))].sort();
    return `<div class="section">${head}${list.map(r => `<div class="card reg-item ${r.status}">
      <div class="ri-top"><span class="dot lg" style="background:${esc(r.color)}"></span>
        <div class="grow"><b>${esc(r.team)}</b><div class="sm">${r.org ? esc(r.org) + ' · ' : ''}${r.players.length} players · ${ago(r.at)} · ref ${esc(r.ref)}</div></div>
        <span class="st-badge ${r.status}">${r.status === 'pending' ? 'New' : r.status === 'approved' ? 'Approved' : 'Rejected'}</span></div>
      <div class="ri-contact">${ic('user', 'sm')}<span>${esc(r.captain)}</span>
        <a class="btn sec sm" href="tel:${esc(r.phone)}">${ic('phone')}Call</a>
        <a class="btn wa sm" target="_blank" rel="noopener" href="https://wa.me/${esc(r.phone.replace(/\D/g, ''))}?text=${encodeURIComponent(`Hi ${r.captain}, about ${r.team}'s registration for ${T.name} (ref ${r.ref}): `)}">${ic('chat')}WhatsApp</a></div>
      ${r.email ? `<div class="sm ri-line">${esc(r.email)}</div>` : ''}
      ${r.notes ? `<div class="ri-notes">“${esc(r.notes)}”</div>` : ''}
      <details class="ri-players"><summary>Players (${r.players.length})${ic('chevron')}</summary><div>${r.players.map(p => `<span><b>${esc(p.number || '–')}</b> ${esc(p.name)} ${p.pos ? `<small>${p.pos}</small>` : ''}</span>`).join('')}</div></details>
      <div class="ri-actions">
        <label class="paid-tog"><input type="checkbox" data-paid="${r.id}" ${r.paid ? 'checked' : ''}><span class="sw"></span>Fee paid</label>
        ${r.status === 'pending' ? `<input class="in ri-group" data-grp="${r.id}" list="grp-list" placeholder="Group" value="${esc(groups[0] || 'A')}" aria-label="Group">
          <button class="btn green sm" data-approve="${r.id}">${ic('check')}Approve</button>
          <button class="btn ghost sm" data-reject="${r.id}">${ic('x')}Reject</button>`
        : `<button class="btn ghost sm" data-delreg="${r.id}">${ic('x')}Remove</button>`}
      </div></div>`).join('')}<datalist id="grp-list">${groups.map(g => `<option>${g}</option>`).join('')}</datalist></div>`;
  }
  function bindRegs() {
    const act = async (type, payload, msg) => { await api(type, payload); await loadRegs(); if (msg) toast(msg); };
    $app.querySelectorAll('[data-approve]').forEach(b => b.onclick = () => {
      const g = $app.querySelector(`[data-grp="${b.dataset.approve}"]`)?.value || '';
      act('approveRegistration', { id: b.dataset.approve, group: g }, 'Team approved and added');
    });
    $app.querySelectorAll('[data-reject]').forEach(b => b.onclick = () => { if (confirm('Reject this registration?')) act('rejectRegistration', { id: b.dataset.reject }, 'Rejected'); });
    $app.querySelectorAll('[data-delreg]').forEach(b => b.onclick = () => { if (confirm('Remove this registration from the list? (An approved team stays in the tournament.)')) act('deleteRegistration', { id: b.dataset.delreg }); });
    $app.querySelectorAll('[data-paid]').forEach(cb => cb.onchange = () => act('setRegistrationPaid', { id: cb.dataset.paid, paid: cb.checked }, cb.checked ? 'Marked paid' : 'Marked unpaid'));
    const ts = document.getElementById('to-regset');
    if (ts) ts.onclick = e => { e.preventDefault(); adminTab = 'settings'; render(); document.getElementById('regset')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
    const rs = document.getElementById('regset');
    if (rs) {
      rs.onsubmit = async e => {
        e.preventDefault();
        const g = n => rs.elements.namedItem(n);
        await api('saveTournament', { tournament: { regOpen: g('regOpen').checked, regDeadline: g('regDeadline').value, regFee: g('regFee').value, regMaxTeams: g('regMaxTeams').value, regContact: g('regContact').value, regRules: g('regRules').value } });
        toast('Registration settings saved');
      };
      document.getElementById('copy-reglink').onclick = async () => { try { await navigator.clipboard.writeText(regUrl()); toast('Link copied'); } catch { toast(regUrl()); } };
    }
  }
  function regSettingsCard() {
    const T = S.tournament;
    const msg = `Registration is open for *${T.name}*!${T.regDeadline ? `\nCloses: ${T.regDeadline}` : ''}${T.regFee ? `\nFee: ${T.regFee}` : ''}\n\nRegister your team here:\n${regUrl()}`;
    return `<form id="regset" class="card pad stack" style="margin-top:16px">
      <div><b>Team registration</b><div class="hint" style="margin-top:4px">Captains sign their team up from a public form. You approve each one and the team and squad are created for you. All fields optional.</div></div>
      <label class="toggle"><input type="checkbox" name="regOpen" ${T.regOpen ? 'checked' : ''}><span class="sw"></span><span class="tl">Registration open<small>Shows a "Register" button on the home page</small></span></label>
      <div class="grid2"><label class="f">Closes on<input class="in" name="regDeadline" value="${esc(T.regDeadline)}" placeholder="e.g. Friday 15 Dec"></label>
      <label class="f">Max teams<input class="in" type="number" min="0" name="regMaxTeams" value="${T.regMaxTeams || ''}" placeholder="No limit"></label></div>
      <label class="f">Fee & how to pay<input class="in" name="regFee" value="${esc(T.regFee)}" placeholder="e.g. BHD 20 per team, pay at the church office"></label>
      <label class="f">Organiser WhatsApp<input class="in" name="regContact" type="tel" value="${esc(T.regContact)}" placeholder="+973 3xxx xxxx"></label>
      <label class="f">Rules teams must agree to<textarea class="in" name="regRules" rows="4" placeholder="e.g. All players must be church members. Shin pads compulsory. Referee's decision is final.">${esc(T.regRules)}</textarea></label>
      <div class="btn-row" style="margin:0"><button class="btn green">${ic('check')}Save</button>
        <button type="button" class="btn sec" id="copy-reglink">${ic('link')}Copy form link</button>
        <a class="btn wa" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(msg)}">${ic('chat')}Share on WhatsApp</a></div></form>`;
  }

  // ------------------------------------------------------------------ sideline scorers (organiser side)
  let adminScorers = null; // [{ id, name, pin }] — only fetched with the admin token
  async function loadScorers() {
    adminScorers = adminScorers || [];
    try {
      const res = await fetch('/api/admin/scorers', { headers: { 'x-admin-token': token } });
      if (res.ok) { adminScorers = await res.json(); scheduleRender(); }
    } catch {}
  }
  const scorerName = id => (adminScorers || []).find(x => x.id === id)?.name || (id ? 'Assigned' : '');
  const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`; };
  const seenLabel = sc => sc.lastSeen ? `Active ${ago(sc.lastSeen)}` : 'Not logged in yet';
  const scoreUrl = () => `${location.origin}${location.pathname}#/score`;
  const scorerMsg = sc => `Hi ${sc.name}, you're a sideline scorer for *${S.tournament.name}*.\n\n1. Open: ${scoreUrl()}\n2. Enter your PIN: *${sc.pin}*\n3. Pick your match and score it live.${scorerGuide()}`;
  function scorerGuide() {
    const on = k => orgAllows(k);
    if (!PLAYER_ACTS.some(on)) return on('possession') ? '\n\nTap the team that has the ball to track possession.' : '';
    const lines = ['Tap a player = actions'];
    const d = [on('shot_off') && 'shot', on('save') && 'keeper: save'].filter(Boolean).join(', ');
    if (d) lines.push('Double-tap = ' + d);
    if (on('goal')) lines.push('Hold = goal');
    if (on('possession')) lines.push('Tap a team under "Who has the ball?" for possession');
    return '\n\n' + lines.join('\n');
  }

  function adminScorersTab() {
    const list = adminScorers || [];
    const pitches = [...new Set(S.matches.map(m => m.pitch || ''))].sort();
    const assigned = id => S.matches.filter(m => m.scorerId === id);
    return `<div class="card pad stack"><b>Sideline scorers</b>
        <div class="hint">Add a person for each ground. They get a 4-digit PIN, open <b>${esc(scoreUrl().replace(/^https?:\/\//, ''))}</b> on their phone and can only score the matches you give them. You can still edit everything they enter.</div>
        <div class="ctl-summary">${ic('sliders', 'sm')}<span>Scorers can enter: <b>${controlsOn().length === ALL_CONTROLS.length ? 'everything' : controlsOn().length ? controlsOn().length + ' of ' + ALL_CONTROLS.length + ' controls' : 'nothing (view only)'}</b></span><button type="button" class="btn ghost sm" data-atab="settings" id="to-scset">Change</button></div>
        <form id="addscorer" style="display:flex;gap:8px;flex-wrap:wrap"><input class="in" name="name" placeholder="Scorer name (required), e.g. Rahul – Pitch 1" required minlength="2" maxlength="60" autocomplete="off" style="flex:1 1 200px"><button class="btn green">${ic('plus')}Add scorer</button></form></div>
      <div class="section" style="margin-top:16px"><div class="section-head"><h2>Scorers (${list.length})</h2></div>
      ${list.length ? `<div class="kick-all-row"><button class="btn ghost sm" id="kick-all">${ic('logout')}Log out all scorers</button></div>` : ''}
      ${list.map(sc => `<div class="card scorer-card ${sc.blocked ? 'blocked' : ''}">
        <div class="sc-top"><div class="grow"><b>${esc(sc.name)}</b>
            <div class="sm">${sc.blocked ? '<span class="badge-blocked">Blocked</span> · ' : seenLabel(sc)} · ${assigned(sc.id).length} match${assigned(sc.id).length === 1 ? '' : 'es'}</div></div>
          <div class="pin ${sc.blocked ? 'off' : ''}" title="PIN">${esc(sc.pin)}</div></div>
        <div class="sc-actions">
          <a class="btn wa sm" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(scorerMsg(sc))}">${ic('chat')}Send</a>
          <button class="btn sec sm" data-copysc="${sc.id}">${ic('copy')}Copy</button>
          <button class="btn sec sm" data-rename="${sc.id}">${ic('edit')}Rename</button>
          <button class="btn dark sm" data-kick="${sc.id}" ${sc.blocked ? 'disabled' : ''}>${ic('logout')}Kick out</button>
          <button class="btn ghost sm" data-block="${sc.id}">${ic('lock')}${sc.blocked ? 'Unblock' : 'Block'}</button>
          <button class="btn ghost sm" data-newpin="${sc.id}">${ic('reset')}New PIN</button>
          <button class="btn ghost sm" data-delsc="${sc.id}">${ic('x')}Remove</button>
        </div>
        <div class="sc-assign"><select class="in" data-pitchfor="${sc.id}"><option value="">Give all matches on…</option>${pitches.map(p => `<option value="${esc(p)}">${esc(p || 'No pitch set')}</option>`).join('')}</select></div>
        ${assigned(sc.id).length ? `<div class="sc-matches">${assigned(sc.id).sort(byKick).map(m => `<span>${fmtTime(m.kickoff)} · ${nameFor(m, 'home')} v ${nameFor(m, 'away')}</span>`).join('')}</div>` : ''}
      </div>`).join('') || '<div class="card"><div class="empty">No scorers yet. Scoring is optional — you can also score from Live control.</div></div>'}</div>`;
  }

  function bindScorersTab() {
    const f = document.getElementById('addscorer');
    if (f) f.onsubmit = async e => {
      e.preventDefault();
      const name = f.elements.namedItem('name').value.trim();
      if (name.length < 2) { toast('Scorer name is required'); f.elements.namedItem('name').focus(); return; }
      await api('addScorer', { name }); await loadScorers(); toast('Scorer added');
    };
    const ts = document.getElementById('to-scset');
    if (ts) ts.onclick = () => { adminTab = 'settings'; render(); document.getElementById('scorerctl')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
    const ka = document.getElementById('kick-all');
    if (ka) ka.onclick = async () => { if (!confirm('Log out ALL scorers now? They can log in again with their PIN.')) return; await api('kickAllScorers'); await loadScorers(); toast('All scorers logged out'); };
    $app.querySelectorAll('[data-kick]').forEach(b => b.onclick = async () => {
      const sc = adminScorers.find(x => x.id === b.dataset.kick);
      if (!confirm(`Kick out ${sc.name}? Their next tap logs them out. Their PIN still works unless you block it.`)) return;
      await api('kickScorer', { id: sc.id }); await loadScorers(); toast(`${sc.name} kicked out`);
    });
    $app.querySelectorAll('[data-block]').forEach(b => b.onclick = async () => {
      const sc = adminScorers.find(x => x.id === b.dataset.block);
      const block = !sc.blocked;
      if (block && !confirm(`Block ${sc.name}? They're logged out now and their PIN won't work until you unblock.`)) return;
      await api('blockScorer', { id: sc.id, blocked: block }); await loadScorers(); toast(block ? `${sc.name} blocked` : `${sc.name} unblocked`);
    });
    $app.querySelectorAll('[data-rename]').forEach(b => b.onclick = async () => {
      const sc = adminScorers.find(x => x.id === b.dataset.rename);
      const name = (prompt('Scorer name (required)', sc.name) ?? '').trim();
      if (!name) return toast('Name not changed — a name is required');
      if (name.length < 2) return toast('Name needs at least 2 letters');
      await api('updateScorer', { id: sc.id, name }); await loadScorers(); toast('Renamed');
    });
    $app.querySelectorAll('[data-copysc]').forEach(b => b.onclick = async () => {
      const sc = adminScorers.find(x => x.id === b.dataset.copysc);
      try { await navigator.clipboard.writeText(scorerMsg(sc).replace(/\*/g, '')); toast('Copied'); } catch { toast('Copy failed'); }
    });
    $app.querySelectorAll('[data-newpin]').forEach(b => b.onclick = async () => {
      if (!confirm('Make a new PIN? The scorer is logged out and the old PIN stops working straight away.')) return;
      await api('updateScorer', { id: b.dataset.newpin, newPin: true }); await loadScorers(); toast('New PIN made');
    });
    $app.querySelectorAll('[data-delsc]').forEach(b => b.onclick = async () => {
      if (!confirm('Remove this scorer? Their matches become unassigned.')) return;
      await api('deleteScorer', { id: b.dataset.delsc }); await loadScorers(); toast('Scorer removed');
    });
    $app.querySelectorAll('[data-pitchfor]').forEach(sel => sel.onchange = async () => {
      if (!sel.value && sel.selectedIndex === 0) return;
      await api('assignScorerPitch', { pitch: sel.value, scorerId: sel.dataset.pitchfor }); toast('Matches assigned');
    });
  }

  function assignScorerModal(mid) {
    const m = S.matches.find(x => x.id === mid);
    const list = adminScorers || [];
    openModal(`<h3>Sideline scorer</h3><div class="hint" style="margin:-8px 0 12px">${nameFor(m, 'home')} vs ${nameFor(m, 'away')} · ${fmtTime(m.kickoff)}${m.pitch ? ' · ' + esc(m.pitch) : ''}</div>
      ${list.length ? `<form id="asf" class="ref-list">${list.map(sc => `<label><input type="radio" name="sc" value="${sc.id}" ${m.scorerId === sc.id ? 'checked' : ''}> ${esc(sc.name)} <span class="opt">PIN ${esc(sc.pin)}</span></label>`).join('')}
        <label><input type="radio" name="sc" value="" ${!m.scorerId ? 'checked' : ''}> No scorer</label></form>`
        : `<div class="hint">No scorers yet. Add them in the Scorers tab.</div>`}
      <div class="actions"><button class="btn ghost" data-close>Cancel</button>${list.length ? `<button class="btn green" id="as-save">Save</button>` : `<button class="btn green" id="as-go">Go to Scorers</button>`}</div>`);
    const sv = document.getElementById('as-save');
    if (sv) sv.onclick = async () => { const v = document.querySelector('#asf [name=sc]:checked')?.value || ''; await api('assignScorer', { id: mid, scorerId: v }); closeModal(); toast('Scorer saved'); };
    const go = document.getElementById('as-go');
    if (go) go.onclick = () => { closeModal(); adminTab = 'scorers'; render(); };
  }

  // Full event log: the organiser can check and delete anything a scorer entered.
  function eventsModal(mid) {
    const draw = () => {
      const m = S.matches.find(x => x.id === mid);
      const evs = m.events.slice().sort((a, b) => (b.at || 0) - (a.at || 0) || (b.minute ?? 0) - (a.minute ?? 0));
      openModal(`<h3>All match events</h3><div class="hint" style="margin:-8px 0 12px">${nameFor(m, 'home')} vs ${nameFor(m, 'away')} · newest first. Delete anything that's wrong.</div>
        <div class="ev-log">${evs.map(e => `<div class="ev-item">
          <span class="dot" style="background:${esc(team(m[e.side])?.color || '#ccc')}"></span>
          <div class="grow"><b>${esc(EV_LABEL[e.type] || e.type)}</b>${e.player ? ' · ' + esc(e.player) : ''}${e.assist ? ` <span class="opt">(assist ${esc(e.assist)})</span>` : ''}
            <div class="sm">${e.minute != null ? e.minute + "' · " : ''}${esc(team(m[e.side])?.name || e.side)}${e.by && e.by !== 'admin' ? ' · by ' + esc(e.by.replace('scorer:', '')) : ''}</div></div>
          <button class="btn ghost sm" data-del-ev="${e.id}" aria-label="Delete">${ic('x')}</button></div>`).join('') || '<div class="empty">No events yet</div>'}</div>
        <div class="actions"><button class="btn ghost" data-close>Close</button></div>`);
      document.querySelectorAll('[data-del-ev]').forEach(b => b.onclick = async () => { await api('removeEvent', { id: mid, eventId: b.dataset.delEv }); await refreshState(); draw(); });
    };
    draw();
  }

  async function refreshState() { await fresh(); }

  // ================================================================== SIDELINE SCORE PAD
  // Scorers log in with a 4-digit PIN and see only their assigned matches.
  // The organiser (admin token) can open the pad for any match.
  let scorer = JSON.parse(localStorage.getItem('tl_scorer') || 'null'); // { token, id, name }
  let pinBuf = '';
  const canScore = m => !!m && ((scorer && m.scorerId === scorer.id) || !!token);
  async function padApi(type, payload) {
    const m = S.matches.find(x => x.id === payload.id);
    const useScorer = scorer && m && m.scorerId === scorer.id;
    const res = await fetch(useScorer ? '/api/scorer/action' : '/api/action', {
      method: 'POST', headers: { 'Content-Type': 'application/json', [useScorer ? 'x-scorer-token' : 'x-admin-token']: useScorer ? scorer.token : token },
      body: JSON.stringify({ type, ...payload }),
    });
    const out = await res.json().catch(() => ({}));
    if (res.status === 401 && useScorer) { kickedOut(out.error); }
    if (!res.ok) { if (res.status !== 401) toast(out.error || 'Could not save'); return null; } // failures are shown, never thrown
    fresh();
    return out;
  }
  function kickedOut(msg) {
    scorer = null; localStorage.removeItem('tl_scorer'); pinBuf = '';
    buzz([80, 60, 80]);
    location.hash = '#/score';
    render();
    toast(msg || 'You were logged out by the organiser');
  }
  // Re-check the session whenever the scorer opens a screen (at most every 15 s)
  let lastCheck = 0;
  async function checkScorer() {
    if (!scorer || Date.now() - lastCheck < 15000) return;
    lastCheck = Date.now();
    try {
      const res = await fetch('/api/scorer/me', { headers: { 'x-scorer-token': scorer.token } });
      if (res.status === 401) kickedOut((await res.json().catch(() => ({}))).error);
    } catch {}
  }
  const buzz = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch {} };

  function padPlayers(m, side) {
    const t = team(m[side]); if (!t) return [];
    const L = lineupFor(m, side);
    const all = t.players || [];
    let list;
    if (L && L.starters.some(Boolean)) {
      const st = L.starters.filter(Boolean).map(id => all.find(p => p.id === id)).filter(Boolean);
      const rest = all.filter(p => !L.starters.includes(p.id));
      list = [...st.map((p, i) => ({ ...p, gk: i === 0 || p.pos === 'GK', bench: false })), ...rest.map(p => ({ ...p, gk: p.pos === 'GK', bench: true }))];
    } else list = all.map(p => ({ ...p, gk: p.pos === 'GK', bench: false }));
    return list;
  }

  function viewScore(id) {
    if (!scorer && !token) return viewPin();
    if (!id) return viewScoreList();
    const m = S.matches.find(x => x.id === id);
    if (!canScore(m)) return `<div class="card pad stack" style="max-width:420px;margin:30px auto;text-align:center"><b>This match isn't assigned to you</b><div class="hint">Ask the organiser to give you this match.</div><a class="btn sec" href="#/score">Back to my matches</a></div>`;
    return viewPad(m);
  }

  function viewPin() {
    return `<div class="pin-wrap">
      <div class="logo" style="width:52px;height:52px;border-radius:15px;margin:0 auto">${ic('pad')}</div>
      <h2>Scorer login</h2><p class="hint">Enter the 4-digit PIN from the organiser</p>
      <div class="pin-dots">${[0, 1, 2, 3].map(i => `<i class="${pinBuf.length > i ? 'on' : ''}"></i>`).join('')}</div>
      <div class="keypad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-key="${n}">${n}</button>`).join('')}<span></span><button data-key="0">0</button><button data-key="del" aria-label="Delete">${ic('back')}</button></div>
      <a href="#/" class="back-link" style="justify-content:center;width:100%">${ic('back', 'sm')}Back to site</a></div>`;
  }

  function viewScoreList() {
    const mine = S.matches.filter(m => (scorer && m.scorerId === scorer.id));
    const order = m => (isLive(m) ? 0 : m.status === 'scheduled' ? 1 : 2);
    mine.sort((a, b) => order(a) - order(b) || byKick(a, b));
    return `<div class="admin-head"><h2>${scorer ? 'Hi ' + esc(scorer.name.split(' ')[0]) : 'Score pad'}</h2>
        ${scorer ? `<button class="btn ghost sm" id="sc-logout">${ic('logout')}<span class="lbl">Log out</span></button>` : `<a class="btn ghost sm" href="#/admin">${ic('back')}<span class="lbl">Organiser</span></a>`}</div>
      <div class="hint" style="margin:-6px 2px 14px">${scorer ? 'Your matches. Tap one to start scoring.' : 'Open a match from Live control to score it.'}</div>
      ${mine.map(m => `<a class="card sc-match" href="#/score/${m.id}">
        <div class="hdr"><span>${esc(stageLabel(m))}${m.pitch ? ' · ' + esc(m.pitch) : ''}</span>${statusHtml(m) || `<span class="sched">${fmtTime(m.kickoff)}</span>`}</div>
        <div class="row"><span class="side">${sideName(m, 'home')}</span><b>${isLive(m) || played(m) ? goals(m, 'home') : ''}</b></div>
        <div class="row"><span class="side">${sideName(m, 'away')}</span><b>${isLive(m) || played(m) ? goals(m, 'away') : ''}</b></div></a>`).join('')
        || (scorer ? '<div class="card"><div class="empty">No matches assigned to you yet.<br>Ask the organiser to assign you.</div></div>' : '')}`;
  }

  // On the pad a scorer gets only the controls the organiser allows; the organiser gets everything.
  const padCan = (m, k) => (scorer && m.scorerId === scorer.id) ? orgAllows(k) : true;
  const PLAYER_ACTS = ['goal', 'og', 'shot_off', 'shot_on', 'save', 'interception', 'tackle', 'foul', 'yellow', 'red'];
  const dblAction = (m, gk) => gk ? (padCan(m, 'save') ? 'save' : null) : (padCan(m, 'shot_off') ? 'shot_off' : null);
  function viewPad(m) {
    const can = k => padCan(m, k);
    const anyPlayer = PLAYER_ACTS.some(can);
    const next = { scheduled: ['1h', 'play', 'Kick off', 'green'], '1h': ['ht', 'pause', 'Half time', 'dark'], ht: ['2h', 'play', 'Start 2nd half', 'green'], '2h': ['ft', 'flag', 'Full time', 'dark'], ft: null }[m.status];
    const pp = possPct(m);
    const col = side => {
      const t = team(m[side]); const ps = padPlayers(m, side);
      const tile = p => `<button class="ptile ${p.gk ? 'gk' : ''} ${p.bench ? 'bench' : ''}" data-side="${side}" data-pid="${p.id}" data-name="${esc(p.name)}" data-gk="${p.gk ? 1 : ''}">
          <span class="no" style="background:${esc(t?.color || '#888')}">${esc(p.number || '')}</span><span class="pn3">${esc(shortName(p.name) || p.name)}${p.gk ? '<i>GK</i>' : ''}</span></button>`;
      const starters = ps.filter(p => !p.bench), bench = ps.filter(p => p.bench);
      return `<div class="pcol">
        <div class="pcol-head"><span class="dot" style="background:${esc(t?.color || '#ccc')}"></span><span>${t ? esc(t.name) : esc(m[side + 'Label'] || side)}</span></div>
        ${anyPlayer ? `${starters.map(tile).join('')}
        ${bench.length ? `<div class="bench-lbl">Bench</div>${bench.map(tile).join('')}` : ''}
        <button class="ptile anon" data-side="${side}" data-pid="" data-name="" data-gk=""><span class="no">?</span><span class="pn3">${ps.length ? 'Other player' : 'Team (no squad)'}</span></button>` : ''}
        ${can('corner') || can('offside') ? `<div class="team-acts">${can('corner') ? `<button class="btn sec sm" data-tact="corner|${side}">${ic('flag')}Corner</button>` : ''}${can('offside') ? `<button class="btn sec sm" data-tact="offside|${side}">${ic('flag')}Offside</button>` : ''}</div>` : ''}
      </div>`;
    };
    const recent = m.events.slice().sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, 6);
    const live = m.status === '1h' || m.status === '2h';
    return `<div class="pad">
      <div class="pad-top">
        <a href="#/score" class="pad-back" aria-label="Back">${ic('back')}</a>
        <div class="pad-meta">${esc(stageLabel(m))}${m.pitch ? ' · ' + esc(m.pitch) : ''}</div>
        <div class="pad-status">${statusHtml(m) || `<span class="sched">${fmtTime(m.kickoff)}</span>`}</div>
      </div>
      <div class="pad-score"><span class="t">${nameFor(m, 'home')}</span><b>${goals(m, 'home')} – ${goals(m, 'away')}</b><span class="t">${nameFor(m, 'away')}</span></div>
      ${!can('clock') ? `<div class="hint pad-note">${ic('clock', 'sm')}${m.status === 'scheduled' ? 'Waiting for the organiser to start the match' : 'The organiser controls the match clock'}</div>`
        : next ? `<button class="btn ${next[3]} status-main" data-pstatus="${next[0]}">${ic(next[1])}${next[2]}</button>` : `<div class="hint" style="text-align:center;margin:8px 0">Full time. You can still fix events below.</div>`}
      ${can('possession') ? `<div class="poss ${live ? '' : 'off'}">
        <div class="poss-lbl"><span>Who has the ball?</span><span data-poss>${pp ? `${pp.home}% – ${pp.away}%` : ''}</span></div>
        <div class="poss-btns">${['home', 'away'].map(sd => `<button data-pside="${sd}" class="${m.poss?.side === sd ? 'on' : ''}" style="--c:${esc(team(m[sd])?.color || '#0d6142')}" ${live ? '' : 'disabled'}>${team(m[sd]) ? esc(team(m[sd]).name) : sd}</button>`).join('')}</div>
      </div>` : ''}
      ${anyPlayer ? `<div class="gesture-help">${gestureHelp(m).map(([g, t]) => `<span><b>${g}</b> ${t}</span>`).join('')}</div>` : ''}
      ${anyPlayer || can('corner') || can('offside') ? `<div class="pcols" id="pcols">${col('home')}${col('away')}</div>` : '<div id="pcols"></div>'}
      <div class="section" style="margin-top:18px"><div class="section-head"><h2>Recent</h2>${m.events.length > 6 ? `<span class="hint">${m.events.length} total</span>` : ''}</div>
        <div class="card">${recent.map(e => `<div class="ev-item"><span class="dot" style="background:${esc(team(m[e.side])?.color || '#ccc')}"></span>
          <div class="grow"><b>${esc(EV_LABEL[e.type])}</b>${e.player ? ' · ' + esc(e.player) : ''}${e.assist ? ` <span class="opt">(assist ${esc(shortName(e.assist))})</span>` : ''}<div class="sm">${e.minute != null ? e.minute + "'" : ''}</div></div>
          ${can(e.type) ? `<button class="btn ghost sm" data-undo-ev="${e.id}" aria-label="Delete">${ic('x')}</button>` : ''}</div>`).join('') || `<div class="empty">Nothing yet.${anyPlayer ? ' Tap a player to start.' : ''}</div>`}</div></div>
    </div>`;
  }

  function gestureHelp(m) {
    const can = k => padCan(m, k), out = [['Tap', 'all actions']];
    const d = [can('shot_off') && 'shot', can('save') && 'keeper: save'].filter(Boolean).join(' · ');
    if (d) out.push(['Double-tap', d]);
    if (can('goal')) out.push(['Hold', 'goal']);
    return out;
  }

  // Undo toast with an action button
  let undoT;
  function undoToast(msg, fn) {
    const el = document.getElementById('toast');
    el.innerHTML = `<span>${esc(msg)}</span><button id="undo-btn">Undo</button>`;
    el.classList.remove('hidden'); el.classList.add('has-undo');
    clearTimeout(undoT); clearTimeout(toastT);
    document.getElementById('undo-btn').onclick = async () => { el.classList.add('hidden'); await fn(); toast('Undone'); };
    undoT = setTimeout(() => { el.classList.add('hidden'); el.classList.remove('has-undo'); }, 5000);
  }

  async function record(mid, side, type, tile, extra = {}) {
    const name = tile?.dataset.name || '';
    const out = await padApi('addEvent', { id: mid, event: { type, side, player: name, playerId: tile?.dataset.pid || '', minute: '', ...extra } });
    if (!out) return null;
    buzz(type === 'goal' ? [30, 40, 30] : 15);
    undoToast(`${EV_LABEL[type]}${name ? ' · ' + shortName(name) : ''}`, () => padApi('removeEvent', { id: mid, eventId: out.eventId }));
    return out.eventId;
  }

  async function goalFlow(mid, tile) {
    const side = tile.dataset.side;
    const eventId = await record(mid, side, 'goal', tile);
    if (!eventId) return;
    const m = S.matches.find(x => x.id === mid);
    const mates = padPlayers(m, side).filter(p => p.id !== tile.dataset.pid);
    if (!mates.length || !padCan(m, 'assist')) return;
    openModal(`<h3>Goal${tile.dataset.name ? ' — ' + esc(shortName(tile.dataset.name)) : ''}</h3><div class="hint" style="margin:-8px 0 12px">Who assisted?</div>
      <div class="assist-grid">${mates.filter(p => !p.bench).concat(mates.filter(p => p.bench)).map(p => `<button class="btn sec" data-ast="${p.id}" data-astname="${esc(p.name)}"><span class="no sm" style="background:${esc(team(m[side])?.color || '#888')}">${esc(p.number || '')}</span>${esc(shortName(p.name))}</button>`).join('')}</div>
      <div class="actions"><button class="btn dark" data-close style="flex:1">No assist</button></div>`);
    document.querySelectorAll('[data-ast]').forEach(b => b.onclick = async () => {
      closeModal();
      if (await padApi('setAssist', { id: mid, eventId, assist: b.dataset.astname, assistId: b.dataset.ast })) toast('Assist · ' + shortName(b.dataset.astname));
    });
  }

  function actionSheet(mid, tile) {
    const gk = !!tile.dataset.gk, side = tile.dataset.side;
    const m = S.matches.find(x => x.id === mid);
    const acts = [
      ['goal', 'ball', 'Goal', 'green'], ['shot_off', 'miss', 'Shot (missed)'], ['shot_on', 'target', 'Shot on target'],
      ['save', 'shield', 'Save', gk ? 'hl' : ''], ['interception', 'swap', 'Interception'], ['tackle', 'boot', 'Tackle'],
      ['foul', 'whistle', 'Foul'], ['yellow', null, 'Yellow card'], ['red', null, 'Red card'], ['og', 'ball', 'Own goal'],
    ];
    if (gk) acts.unshift(acts.splice(3, 1)[0]);
    const shown = acts.filter(([t]) => padCan(m, t));
    if (!shown.length) return;
    openModal(`<div class="sheet-head"><span class="no" style="background:${esc(team(m[side])?.color || '#888')}">${esc(tile.querySelector('.no')?.textContent || '')}</span>
        <div><h3 style="margin:0">${esc(tile.dataset.name || 'Other player')}</h3><div class="hint">${esc(team(m[side])?.name || '')}</div></div></div>
      <div class="act-grid">${shown.map(([t, i, l, c = '']) => `<button class="act ${c}" data-act="${t}">${i ? ic(i) : `<span class="card-${t === 'yellow' ? 'y' : 'r'} big"></span>`}<span>${l}</span></button>`).join('')}</div>
      <div class="actions"><button class="btn ghost" data-close style="flex:1">Cancel</button></div>`);
    document.querySelectorAll('[data-act]').forEach(b => b.onclick = async () => {
      const t = b.dataset.act;
      closeModal();
      if (t === 'goal') return goalFlow(mid, tile);
      if (t === 'og') return record(mid, other(side), 'og', tile); // own goal counts for the other team
      record(mid, side, t, tile);
    });
  }

  function bindScore(id) {
    checkScorer();
    // PIN keypad
    document.querySelectorAll('[data-key]').forEach(b => b.onclick = async () => {
      const k = b.dataset.key;
      if (k === 'del') pinBuf = pinBuf.slice(0, -1); else if (pinBuf.length < 4) pinBuf += k;
      buzz(8);
      if (pinBuf.length === 4) {
        const res = await fetch('/api/scorer/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin: pinBuf }) });
        const out = await res.json().catch(() => ({}));
        pinBuf = '';
        if (!res.ok) { toast(out.error || 'Wrong PIN'); if (res.status === 403) buzz([120]); buzz([60, 40, 60]); render(); document.querySelector('.pin-dots')?.classList.add('shake'); return; }
        scorer = { token: out.token, ...out.scorer }; localStorage.setItem('tl_scorer', JSON.stringify(scorer));
        toast('Welcome, ' + scorer.name.split(' ')[0]);
      }
      render();
    });
    const lo = document.getElementById('sc-logout');
    if (lo) lo.onclick = () => { scorer = null; localStorage.removeItem('tl_scorer'); render(); };
    if (!id) return;
    const m = S.matches.find(x => x.id === id);
    if (!canScore(m)) return;
    const st = document.querySelector('[data-pstatus]');
    if (st) st.onclick = () => {
      const s2 = st.dataset.pstatus;
      if (s2 === 'ft' && !confirm('End the match? (Full time)')) return;
      padApi('setStatus', { id, status: s2 }).then(o => o && buzz(40));
    };
    document.querySelectorAll('[data-pside]').forEach(b => b.onclick = () => { padApi('setPossession', { id, side: b.dataset.pside }); buzz(10); });
    document.querySelectorAll('[data-tact]').forEach(b => b.onclick = () => { const [t, sd] = b.dataset.tact.split('|'); record(id, sd, t, null); });
    document.querySelectorAll('[data-undo-ev]').forEach(b => b.onclick = () => padApi('removeEvent', { id, eventId: b.dataset.undoEv }).then(o => o && toast('Deleted')));

    // Gestures on player tiles: tap = action sheet, double-tap = shot (keeper: save), hold = goal
    const pad = document.getElementById('pcols');
    let press = null, last = { key: null, t: 0 }, tapTimer = null;
    const clear = () => { if (press) { clearTimeout(press.timer); press.tile.classList.remove('pressed'); } press = null; };
    pad.addEventListener('contextmenu', e => { if (e.target.closest('.ptile')) e.preventDefault(); });
    pad.addEventListener('pointerdown', e => {
      const tile = e.target.closest('.ptile'); if (!tile) return;
      clear();
      tile.classList.add('pressed');
      press = { tile, x: e.clientX, y: e.clientY, long: false, timer: setTimeout(() => {
        if (!press) return;
        press.long = true; tile.classList.remove('pressed'); tile.classList.add('fired'); setTimeout(() => tile.classList.remove('fired'), 500);
        clearTimeout(tapTimer); last = { key: null, t: 0 };
        if (padCan(m, 'goal')) goalFlow(id, tile); else actionSheet(id, tile);
      }, 550) };
    });
    pad.addEventListener('pointermove', e => { if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 12) clear(); });
    pad.addEventListener('pointercancel', clear);
    pad.addEventListener('pointerup', () => {
      if (!press) return;
      const { tile, long } = press; clear();
      if (long) return;
      const key = tile.dataset.side + tile.dataset.pid, now = Date.now();
      if (last.key === key && now - last.t < 320) {
        clearTimeout(tapTimer); last = { key: null, t: 0 };
        tile.classList.add('fired'); setTimeout(() => tile.classList.remove('fired'), 400);
        const dbl = dblAction(m, !!tile.dataset.gk);
        if (dbl) record(id, tile.dataset.side, dbl, tile); else actionSheet(id, tile);
      } else {
        last = { key, t: now };
        tapTimer = setTimeout(() => { last = { key: null, t: 0 }; actionSheet(id, tile); }, 320);
      }
    });
  }

  // live possession % on the pad
  setInterval(() => {
    const el = document.querySelector('[data-poss]'); if (!el || !S) return;
    const m = S.matches.find(x => x.id === route().id); const pp = m && possPct(m);
    el.textContent = pp ? `${pp.home}% – ${pp.away}%` : '';
  }, 1000);

  // ------------------------------------------------------------------ event binding
  function bindView(r) {
    $app.querySelectorAll('[data-filter]').forEach(b => b.onclick = () => { matchFilter = b.dataset.filter; render(); });
    const rfl = document.getElementById('ref-filter'); if (rfl) rfl.onchange = () => { refFilter = rfl.value; render(); };
    $app.querySelectorAll('[data-share]').forEach(b => b.onclick = () => share(b.dataset.share));
    if (r.name === 'register') bindRegister();
    if (r.name !== 'admin') return;
    bindRegs();

    const login = document.getElementById('login');
    if (login) {
      login.onsubmit = async e => {
        e.preventDefault();
        const res = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: e.target.pw.value }) });
        const out = await res.json();
        if (!res.ok) return toast(out.error || 'Login failed');
        token = out.token; defaultPw = out.defaultPassword;
        localStorage.setItem('tl_admin', token); localStorage.setItem('tl_defpw', defaultPw ? '1' : '0');
        render();
      };
      return;
    }
    const on = (sel, fn) => $app.querySelectorAll(sel).forEach(el => el.onclick = e => fn(el, e));
    document.getElementById('logout').onclick = () => { token = ''; adminScorers = null; adminRegs = null; localStorage.removeItem('tl_admin'); render(); };
    on('[data-atab]', el => { adminTab = el.dataset.atab; render(); if (adminTab === 'scorers') loadScorers(); if (adminTab === 'teams') loadRegs(); });
    on('[data-goal]', el => { const [id, s] = el.dataset.goal.split('|'); eventForm(id, s, 'goal'); });
    on('[data-card]', el => { const [id, s] = el.dataset.card.split('|'); eventForm(id, s, 'card'); });
    on('[data-rmev]', el => { const [id, eventId] = el.dataset.rmev.split('|'); api('removeEvent', { id, eventId }); });
    on('[data-status]', el => { const [id, status] = el.dataset.status.split('|'); api('setStatus', { id, status }).then(() => toast(status === 'ft' ? 'Full time' : 'Updated')); });
    on('[data-undo]', el => { if (confirm('Move this match back to "scheduled"? Goals stay.')) api('setStatus', { id: el.dataset.undo, status: 'scheduled' }); });
    on('[data-quick]', el => {
      const m = S.matches.find(x => x.id === el.dataset.quick);
      openModal(`<h3>Set score</h3><form id="qs" class="stack"><div class="grid2">
        <label class="f">${nameFor(m, 'home')}<input class="in" type="number" min="0" name="home" value="${goals(m, 'home')}"></label>
        <label class="f">${nameFor(m, 'away')}<input class="in" type="number" min="0" name="away" value="${goals(m, 'away')}"></label></div>
        <label style="display:flex;gap:8px;align-items:center;font-size:14px"><input type="checkbox" name="ft" ${m.status === 'ft' ? 'checked' : ''}> Mark as full time</label>
        <div class="actions"><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn green">Save</button></div></form>`);
      document.getElementById('qs').onsubmit = async e => {
        e.preventDefault();
        const f = new FormData(e.target);
        await api('setScore', { id: m.id, home: f.get('home'), away: f.get('away') });
        if (f.get('ft') && m.status !== 'ft') await api('setStatus', { id: m.id, status: 'ft' });
        closeModal(); toast('Score saved');
      };
    });
    on('[data-pens]', el => {
      const m = S.matches.find(x => x.id === el.dataset.pens);
      openModal(`<h3>Penalty shootout</h3><form id="pf" class="stack"><div class="grid2">
        <label class="f">${nameFor(m, 'home')}<input class="in" type="number" min="0" name="home" value="${m.penalties?.home ?? ''}"></label>
        <label class="f">${nameFor(m, 'away')}<input class="in" type="number" min="0" name="away" value="${m.penalties?.away ?? ''}"></label></div>
        <div class="actions"><button type="button" class="btn ghost" id="clr-pens" style="margin-right:auto">Clear</button><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn green">Save</button></div></form>`);
      document.getElementById('pf').onsubmit = async e => { e.preventDefault(); const f = new FormData(e.target); await api('updateMatch', { match: { id: m.id, penalties: { home: +f.get('home'), away: +f.get('away') } } }); closeModal(); toast('Saved'); };
      document.getElementById('clr-pens').onclick = async () => { await api('updateMatch', { match: { id: m.id, penalties: null } }); closeModal(); };
    });
    on('[data-lineup]', el => matchLineup(el.dataset.lineup));
    on('[data-assign]', el => assignScorerModal(el.dataset.assign));
    on('[data-events]', el => eventsModal(el.dataset.events));
    bindScorersTab();
    on('[data-ref]', el => refereePicker(el.dataset.ref));
    const os = document.getElementById('open-setup'); if (os) os.onclick = () => setupWizard();
    on('[data-stats]', el => statsForm(el.dataset.stats));
    on('[data-squad]', el => squadForm(el.dataset.squad));
    on('[data-deflu]', el => {
      const t = team(el.dataset.deflu);
      lineupEditor({ title: `Default lineup — ${esc(t.name)}`, tid: t.id, formation: t.formation, starters: t.starters,
        onSave: l => api('saveSquad', { id: t.id, players: t.players, formation: l.formation, starters: l.starters }) });
    });
    const tn = document.getElementById('tname');
    if (tn) tn.onsubmit = async e => { e.preventDefault(); await api('saveTournament', { tournament: { name: tn.elements.namedItem('name').value } }); toast('Name saved'); };
    on('[data-edit]', el => matchForm(S.matches.find(x => x.id === el.dataset.edit)));
    const addM = document.getElementById('add-match'); if (addM) addM.onclick = () => matchForm(null);

    const gen = document.getElementById('gen');
    if (gen) gen.onsubmit = async e => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target));
      const gs = f.groups.split(',').map(s => s.trim().toUpperCase()).filter(Boolean);
      if (!confirm(`Generate fixtures for group(s) ${gs.join(', ')}? Unplayed group fixtures for these groups will be replaced.`)) return;
      await api('generateFixtures', { groups: gs, legs: +f.legs, pitches: +f.pitches, interval: +f.interval, start: f.start ? new Date(f.start).toISOString() : '' });
      toast('Fixtures generated');
    };

    const addT = document.getElementById('addteam');
    if (addT) addT.onsubmit = async e => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target));
      await api('addTeam', { team: f });
      toast('Team added');
    };
    $app.querySelectorAll('form[data-team]').forEach(fm => fm.onsubmit = async e => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(fm));
      await api('updateTeam', { team: { ...f, id: fm.dataset.team } });
      toast('Team saved');
    });
    on('[data-delteam]', el => { if (confirm('Delete this team and its unplayed matches?')) api('deleteTeam', { id: el.dataset.delteam }); });
    const bulk = document.getElementById('bulk');
    if (bulk) bulk.onclick = () => {
      openModal(`<h3>Bulk add teams</h3><form id="bf" class="stack"><label class="f">One team per line. Optional group after a comma, e.g. “Red Lions, A”<textarea class="in" name="list" rows="8"></textarea></label>
        <div class="actions"><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn green">Add all</button></div></form>`);
      document.getElementById('bf').onsubmit = async e => {
        e.preventDefault();
        const palette = ['#e53935', '#1e88e5', '#43a047', '#f9a825', '#8e24aa', '#fb8c00', '#00897b', '#37474f', '#d81b60', '#3949ab', '#6d4c41', '#00acc1'];
        const lines = e.target.list.value.split('\n').map(l => l.trim()).filter(Boolean);
        let i = S.teams.length;
        for (const l of lines) { const [name, group] = l.split(',').map(s => s.trim()); await api('addTeam', { team: { name, group: group || '', color: palette[i++ % palette.length] } }); }
        closeModal(); toast(`${lines.length} teams added`);
      };
    };

    const scf = document.getElementById('scorerctl');
    if (scf) {
      const count = () => { const n = ALL_CONTROLS.filter(k => scf.elements.namedItem(k).checked).length; document.getElementById('ctl-count').textContent = `${n} of ${ALL_CONTROLS.length} controls on · unsaved`; scf.querySelectorAll('[data-preset]').forEach(b => b.classList.remove('on')); };
      scf.querySelectorAll('input[type=checkbox]').forEach(cb => cb.onchange = () => {
        if (cb.name === 'assist' && cb.checked) scf.elements.namedItem('goal').checked = true; // assists need goals
        if (cb.name === 'goal' && !cb.checked) scf.elements.namedItem('assist').checked = false;
        count();
      });
      scf.querySelectorAll('[data-preset]').forEach(b => b.onclick = () => {
        const set = new Set(PRESETS[b.dataset.preset]);
        ALL_CONTROLS.forEach(k => { scf.elements.namedItem(k).checked = set.has(k); });
        count(); b.classList.add('on');
      });
      scf.onsubmit = async e => {
        e.preventDefault();
        const controls = Object.fromEntries(ALL_CONTROLS.map(k => [k, scf.elements.namedItem(k).checked]));
        if (!Object.values(controls).some(Boolean) && !confirm('Turn off ALL scorer controls? Scorers will only be able to view their matches.')) return;
        await api('setScorerControls', { controls }); toast('Scorer settings saved');
      };
    }
    const st = document.getElementById('settings');
    if (st) {
      st.onsubmit = async e => { e.preventDefault(); await api('saveTournament', { tournament: Object.fromEntries(new FormData(st)) }); toast('Settings saved'); };
      document.getElementById('backup').onclick = async () => {
        const res = await fetch('/api/backup', { headers: { 'x-admin-token': token } });
        const blob = new Blob([JSON.stringify(await res.json(), null, 2)], { type: 'application/json' });
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
        a.download = `tournament-backup-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.json`; a.click();
      };
      document.getElementById('restore').onchange = async e => {
        const file = e.target.files[0]; if (!file) return;
        try { const data = JSON.parse(await file.text()); if (confirm('Replace ALL current data with this backup?')) { await api('restore', { data }); toast('Backup restored'); } }
        catch { toast('Invalid file'); }
      };
      document.getElementById('reset-empty').onclick = () => setupWizard();
      document.getElementById('reset-demo').onclick = async () => { if (confirm('Replace ALL data with demo data?')) { await api('reset', { demo: true }); toast('Demo loaded'); } };
    }
  }

  // first load
  fetchState();
})();

/* Tournament Live — client (public views + admin panel) */
(() => {
  'use strict';

  // Two independent tournaments on one site: Senior at /, U16 at /u16. Every API call from this page
  // carries ?t=<id> so it reads and changes only this tournament. (The scorer lobby is shared.)
  const OTHER = { main: { id: 'u16', path: '/u16', label: 'U16' }, u16: { id: 'main', path: '/', label: 'Senior' } };
  const TID = location.pathname.replace(/\/+$/, '').toLowerCase() === '/u16' ? 'u16' : 'main';
  const HERE = TID === 'main' ? 'Senior' : 'U16';
  const SUFFIX = TID === 'main' ? '' : '_' + TID; // per-tournament storage keys on this phone
  const rawFetch = window.fetch.bind(window); // for asking about the *other* tournament
  if (TID !== 'main') {
    const f = rawFetch;
    window.fetch = (u, o) => f(typeof u === 'string' && u.startsWith('/api/') ? u + (u.includes('?') ? '&' : '?') + 't=' + TID : u, o);
  }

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
    image: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="8.5" cy="9.5" r="1.8"/><path d="m21 16-5-5-9 9"/>',
    chevL: '<path d="m15 6-6 6 6 6"/>',
    chevR: '<path d="m9 6 6 6-6 6"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.6v.4"/>',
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
    try { if (!st.__local) localStorage.setItem('tl_last_state' + SUFFIX, JSON.stringify(st)); } catch {} // for opening with no signal
    if (typeof outbox !== 'undefined' && outbox.length) outbox.forEach(it => applyLocal(it.type, it.payload, it.at)); // keep unsent taps visible
    if (token && route().name === 'admin') loadScorersSoon(); // new lobby joiners appear without a reload
    if (scorer) { noticeAssignments(); if (route().name === 'score') checkScorer(true); }
    document.title = S.tournament.name + ' — Live';
    document.getElementById('brand-name').textContent = S.tournament.name;
    scheduleRender();
  }
  async function fetchState(query = '') {
    try { const sentAt = Date.now(); const res = await fetch('/api/state' + query, { cache: 'no-store' }); if (res.ok) { if (query.startsWith('?fresh=')) { checkBuild(res.headers.get('x-build')); learnSkew(res, sentAt); } return applyState(await res.json()); } } catch {}
    // no signal: use the last copy this phone saw (newer than anything the offline cache may hold)
    if (!S) { try { const st = JSON.parse(localStorage.getItem('tl_last_state' + SUFFIX) || 'null'); if (st) applyState({ ...st, __local: true }); } catch {} }
  }
  const fresh = () => fetchState('?fresh=' + Date.now());
  // Match clocks use the server's time, so a phone whose clock is wrong still shows the right minute.
  let skew = 0;
  const now = () => Date.now() + skew;
  function learnSkew(res, sentAt) {
    const d = Date.parse(res.headers.get('date') || ''); if (!d) return;
    const mid = (sentAt + Date.now()) / 2, s2 = d + 500 - mid; // Date header has whole seconds
    if (Math.abs(s2) > 2500) skew = s2; else skew = 0;
  }
  // A new version was deployed while this page was open: reload once to pick it up
  // (unsaved scorer actions live in localStorage, so nothing is lost).
  let BUILD = null;
  function checkBuild(b) {
    if (!b) return;
    if (!BUILD) { BUILD = b; return; }
    if (b === BUILD || sessionStorage.getItem('tl_reloaded_for') === b) return;
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');
    if (typing || document.body.classList.contains('modal-open')) return; // try again on the next check
    sessionStorage.setItem('tl_reloaded_for', b); location.reload();
  }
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
        socket.on(TID === 'main' ? 'state' : 'state:' + TID, applyState);
        socket.on('disconnect', () => { conn(false); every = 5000; });
        socket.on('connect', () => { conn(true); every = 60000; fresh(); });
      } else if (cfg.realtime === 'supabase') {
        await loadScript('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js');
        const client = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, { auth: { persistSession: false } });
        client.channel(TID === 'main' ? cfg.channel : cfg.channel + '-' + TID)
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

  // Public pages: who runs the tournament (no organiser link here; organisers use /#/admin directly).
  const orgFooter = () => `<footer class="org-foot">
      <span class="of-logos"><img src="/brand-mgocsm.png" alt="MGOCSM crest" width="58" height="59"><img src="/brand-church.png" alt="St. Mary's Indian Orthodox Cathedral crest" width="86" height="96"></span>
      <span class="of-txt"><b>A tournament by <em>MGOCSM</em></b><small>A spiritual wing of St. Mary's Indian Orthodox Cathedral, Kingdom of Bahrain</small></span>
    </footer>`;
  // While a scorer is holding GOAL / Half time / a player, the pad must not be redrawn under their
  // finger (that would drop the hold, or let it fire after they let go). Redraw right after instead.
  let holdingNow = false, holdSafety = null;
  const holdStart = () => { holdingNow = true; clearTimeout(holdSafety); holdSafety = setTimeout(holdEnd, 6000); };
  function holdEnd() { clearTimeout(holdSafety); if (!holdingNow) return; holdingNow = false; if (pendingRender) { pendingRender = false; scheduleRender(); } }
  function scheduleRender() {
    if (holdingNow && route().name === 'score') { pendingRender = true; return; }
    const a = document.activeElement;
    if (['admin', 'score'].includes(route().name) && a && $app.contains(a) && /INPUT|SELECT|TEXTAREA/.test(a.tagName)) { pendingRender = true; return; }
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
    const half = halfFor(m);
    let min = m.clockOffset + Math.floor((now() - m.clockStart) / 60000) + 1;
    const cap = m.status === '1h' ? half : half * 2; // one-period matches never leave 1h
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

  // Readable text on a team colour (white jerseys get dark text) and a visible edge on white backgrounds.
  const ink = c => { const h = String(c || '').replace('#', ''); if (h.length < 6) return '#fff'; const [r, g, b] = [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16) / 255); return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.62 ? '#111' : '#fff'; };
  const cvars = c => `--c:${esc(c)};--ci:${ink(c)};--cb:${ink(c) === '#111' ? 'rgba(0,0,0,.3)' : esc(c)}`;
  const badgeStyle = c => `background:${esc(c)};color:${ink(c)}${ink(c) === '#111' ? ';text-shadow:none;box-shadow:inset 0 0 0 1px rgba(0,0,0,.2)' : ''}`;
  // No shirt numbers yet: show the player's initials instead.
  const initials = n => String(n || '').split(/\s+/).filter(w => /^[A-Za-z]/.test(w)).slice(0, 2).map(w => w[0].toUpperCase()).join('');
  const numOr = p => p ? (p.number || initials(p.name)) : '';
  const capTag = p => p && p.captain ? '<i class="cap">C</i>' : '';
  // Team marker: the team's logo if one was uploaded, otherwise its colour.
  const logoUrl = t => `/api/gallery/img/${t.logo}`;
  const dot = (t, cls = '', fb = '#ccc', st = '') => t && t.logo
    ? `<span class="dot logo ${cls}" style="background-image:url('${logoUrl(t)}');${st}" role="img" aria-label="${esc(t.name)} logo"></span>`
    : `<span class="dot ${cls}" style="background:${esc(t?.color || fb)};${st}"></span>`;
  function sideName(m, side, withDot = true) {
    const t = team(m[side]);
    if (t) return `${withDot ? dot(t) : ''}<span class="nm">${esc(t.name)}</span>`;
    return `${withDot ? '<span class="dot" style="background:#dfe5ee"></span>' : ''}<span class="nm placeholder">${esc(m[side + 'Label'] || 'TBD')}</span>`;
  }
  function winner(m) {
    if (!played(m)) return null;
    const h = goals(m, 'home'), a = goals(m, 'away');
    if (h !== a) return h > a ? 'home' : 'away';
    if (m.penalties && m.penalties.home !== m.penalties.away) return +m.penalties.home > +m.penalties.away ? 'home' : 'away';
    return null;
  }
  // A league is stored as one group (A); it is called "League" on screen.
  const isLeague = () => ['league_only', 'league_final', 'league_semis'].includes(S.tournament.format);
  const groupName = g => isLeague() ? 'League' : 'Group ' + g;
  const stageLabel = m => m.stage === 'group' ? `${groupName(m.group)}${m.round ? ' · ' + m.round : ''}` : (m.round || 'Knockout');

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
  const LITE = ['clock', 'goal', 'og', 'assist'];
  const modeOf = m => (m && m.scoringMode) || S.tournament.scoringMode || 'pro';
  const modeName = mode => (mode === 'lite' ? 'Lite' : 'Professional');
  const allowsFor = (m, k) => (k === 'offside' && S.tournament.offsides === false) ? false : (modeOf(m) === 'lite' ? LITE.includes(k) : orgAllows(k));
  const controlsOn = () => ALL_CONTROLS.filter(orgAllows);
  const halfFor = m => m.halfMinutes || (m.stage === 'knockout' && S.tournament.koHalfMinutes) || S.tournament.halfMinutes || 0;
  // 1 = one straight period (kick off → full time), 2 = two halves
  const periodsFor = m => m.periods || (m.stage === 'knockout' && S.tournament.koPeriods) || S.tournament.periods || 2;
  // "12 min · Final 2 × 8 min": how long matches are, for the top of the home page
  function matchLengths() {
    const fin = S.matches.find(m => m.stage === 'knockout' && /^final$/i.test((m.round || '').trim()));
    const rest = [...new Set(S.matches.filter(m => m !== fin).map(lenLabel).filter(Boolean))];
    if (!S.matches.length) return S.tournament.halfMinutes ? (S.tournament.periods === 1 ? `${S.tournament.halfMinutes} min` : `2 × ${S.tournament.halfMinutes} min`) : '';
    if (fin && lenLabel(fin) && rest.length === 1 && lenLabel(fin) !== rest[0]) return `${rest[0]} · Final ${lenLabel(fin)}`;
    const all = [...new Set(S.matches.map(lenLabel).filter(Boolean))];
    return all.length === 1 ? all[0] : all.join(' / ');
  }
  // Finished matches lock for scorers 3 minutes after full time (or when the organiser locks them).
  const LOCK_GRACE = 3 * 60000;
  const lockedForScorers = m => m.status === 'ft' && (m.locked === true || (m.locked !== false && now() - (m.ftAt || 0) > LOCK_GRACE));
  const lockLeft = m => m.status === 'ft' && m.locked == null && m.ftAt ? Math.max(0, LOCK_GRACE - (now() - m.ftAt)) : 0;
  const lenLabel = m => halfFor(m) ? (periodsFor(m) === 1 ? `${halfFor(m)} min` : `2 × ${halfFor(m)} min`) : '';
  const other = side => (side === 'home' ? 'away' : 'home');
  function possPct(m) {
    const p = m.poss; if (!p) return null;
    let h = p.home || 0, a = p.away || 0;
    if (p.side && p.since) { const d = Math.max(0, now() - p.since); if (p.side === 'home') h += d; else a += d; }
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
  // First name only (that's how people know each other). If two players in the same team share a
  // first name, add the surname's initial: "Alex S.".
  const shortName = (n, tid) => {
    const p = String(n || '').trim().split(/\s+/), f = p[0] || '';
    if (tid && p.length > 1) {
      const clash = (team(tid)?.players || []).some(x => x.name !== n && String(x.name || '').trim().split(/\s+/)[0].toLowerCase() === f.toLowerCase());
      if (clash) return `${f} ${p[p.length - 1][0]}.`;
    }
    return f;
  };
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
          return `<div class="pl" style="left:${x}%;top:${yy}%"><span class="shirt" style="${badgeStyle(t?.color || '#888')}">${esc(numOr(pl))}</span><span class="pn">${esc(pl ? shortName(pl.name, tid) : '—')}${pl?.captain ? ' (C)' : ''}</span></div>`;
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
      return `<div><div class="lu-head">${dot(t)}<span class="lu-name">${esc(t?.name || '')}</span><small>${esc(L.formation)}</small></div>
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
    if (m.showStats === false) return `<div class="section"><div class="section-head"><h2>Match stats</h2></div><div class="card pad"><div class="st-empty">${ic('chart')}<div><b>Match stats for this match are not available</b><span>Goals, scorers and assists are shown above.</span></div></div></div></div>`;
    const st = mergedStats(m);
    const hc = team(m.home)?.color || '#1e88e5', ac = team(m.away)?.color || '#e53935';
    const rows = STATS.filter(([k]) => !(k === 'offsides' && S.tournament.offsides === false)).filter(([k]) => (st.home[k] != null || st.away[k] != null) && ((+st.home[k] || 0) + (+st.away[k] || 0) > 0 || m.stats?.home?.[k] != null)).map(([k, l, u = '']) => {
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
    return `<div class="card${compact === 'mini' ? ' std-mini' : ''}"><div class="card-title"><span class="grp">${isLeague() ? ic('trophy') : esc(g)}</span>${esc(groupName(g))}</div><div class="table-wrap"><table class="std">
      <thead><tr><th>#</th><th class="team">Team</th><th>P</th>${compact ? '' : '<th class="hide-sm">W</th><th class="hide-sm">D</th><th class="hide-sm">L</th><th class="hide-sm">GF</th><th class="hide-sm">GA</th>'}<th>GD</th><th>Pts</th>${compact ? '' : '<th class="hide-sm">Form</th>'}</tr></thead>
      <tbody>${rows.map((r, i) => `<tr class="${i < 2 ? 'q' : ''}">
        <td class="pos">${i + 1}</td>
        <td class="team"><a href="#/team/${r.t.id}">${dot(r.t)}${esc(r.t.name)}</a></td>
        <td>${r.p}</td>${compact ? '' : `<td class="hide-sm">${r.w}</td><td class="hide-sm">${r.d}</td><td class="hide-sm">${r.l}</td><td class="hide-sm">${r.gf}</td><td class="hide-sm">${r.ga}</td>`}
        <td>${r.gf - r.ga > 0 ? '+' : ''}${r.gf - r.ga}</td><td class="pts">${r.pts}</td>
        ${compact ? '' : `<td class="hide-sm"><span class="form">${r.form.slice(-5).map(f => `<i class="${f}">${f}</i>`).join('')}</span></td>`}
      </tr>`).join('') || `<tr><td colspan="12" class="empty">No teams</td></tr>`}</tbody></table></div></div>`;
  }

  function scorers() {
    const map = new Map();
    S.matches.filter(m => isLive(m) || played(m)).forEach(m => m.events.forEach(e => {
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
  window.addEventListener('hashchange', () => {
    const md = document.getElementById('modal'); if (md && !md.classList.contains('hidden')) closeModal(); // leaving a screen closes its pop-up
    if (!(route().name === 'gallery' && route().id)) closeLightbox();
    window.scrollTo(0, 0); render();
  });

  const NAV = [
    ['home', 'home', 'Home'], ['matches', 'calendar', 'Matches'], ['standings', 'table', 'Table'], ['bracket', 'trophy', 'Bracket'], ['stats', 'chart', 'Stats'], ['gallery', 'image', 'Photos'],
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
    const views = { gallery: viewGallery, home: viewHome, matches: viewMatches, standings: viewStandings, bracket: viewBracket, stats: viewStats, team: viewTeam, match: viewMatch, teams: viewTeams, admin: viewAdmin };
    $app.innerHTML = (views[r.name] || viewHome)(r.id) + (['admin', 'score'].includes(r.name) ? '' : orgFooter());
    bindView(r);
  }

  // ------------------------------------------------------------------ views
  function viewHome() {
    const T = S.tournament;
    const live = S.matches.filter(isLive).sort(byKick);
    const upcoming = homeLists().upcoming, results = homeLists().results;
    const totalGoals = S.matches.filter(m => isLive(m) || played(m)).reduce((n, m) => n + goals(m, 'home') + goals(m, 'away'), 0);
    return `${otherLink()}${championBanner()}
      <div class="poster">
        <img src="/poster-800.jpg" srcset="/poster-800.jpg 800w, /poster-1400.jpg 1400w, /poster-2400.jpg 2400w" sizes="(min-width: 1080px) 1040px, 100vw" width="2400" height="1600" alt="${esc(T.name)} poster: 7-a-side turf football tournament, Under 16 and 16 & above categories, Friday 18 December 2026, Wembley Football Courts" fetchpriority="high">
      </div>
      <section class="hero hero-slim">
        <div class="eyebrow"><i></i>${live.length ? 'Live now' : 'Tournament'}</div>
        <h1>${esc(T.subtitle || T.name)}</h1>
        ${T.subtitle ? `<div class="sub">${esc(T.name)}</div>` : ''}
        <div class="meta">
          ${T.location ? `<span class="chip">${ic('pin')}${esc(T.location)}</span>` : ''}
          ${T.dates ? `<span class="chip">${ic('calendar')}${esc(T.dates)}</span>` : ''}
          <span class="chip">${ic('users')}${formatLabel(T.playersPerSide || 7)}</span>
          ${matchLengths() ? `<span class="chip">${ic('clock')}${matchLengths()}</span>` : ''}
        </div>
        <div class="stats-row">
          <div class="stat"><b>${S.teams.length}</b><span>Teams</span></div>
          <div class="stat"><b>${S.matches.filter(played).length}/${S.matches.length}</b><span>Played</span></div>
          <div class="stat"><b>${totalGoals}</b><span>Goals</span></div>
        </div>
      </section>
      ${T.announcement ? `<div class="announce">${ic('megaphone')}<div>${esc(T.announcement)}</div></div>` : ''}
      ${live.length ? `<section class="section" id="live"><div class="section-head"><h2><span class="live-badge">LIVE</span> Now playing</h2></div>
        <div class="live-grid">${live.map(liveCard).join('')}</div></section>` : ''}
      <section class="section duo">
        ${homeList('Up next', upcoming, 'upcoming', 'No upcoming matches')}
        ${homeList('Latest results', results, 'results', 'No results yet')}
      </section>
      ${groups().length ? `<section class="section"><div class="section-head"><h2>Standings</h2><a href="#/standings">Full tables${ic('arrow')}</a></div>
        <div class="std-duo">${groups().map(g => standingsTable(g, groups().length > 1 ? 'mini' : true)).join('')}</div></section>` : ''}
      ${photoReel()}
      <div class="share-card"><div><h3>${ic('share')}Share this tournament</h3><p>Send the link to players and fans. It opens straight to live scores, fixtures and the table.</p></div>
        <div class="btn-row"><button class="btn wa" data-share="wa-page">${ic('chat')}WhatsApp</button><button class="btn sec" data-share="page">${ic('link')}Copy & share</button></div></div>`;
  }

  // When the final is over: a "Champions" banner at the top of the home page and the bracket.
  function championBanner() {
    const fin = S.matches.filter(m => m.stage === 'knockout' && /^final$/i.test((m.round || '').trim())).sort(byKick).pop();
    const w = fin && winner(fin);
    if (!w) return '';
    const champ = team(fin[w]), lose = other(w), ru = team(fin[lose]);
    if (!champ) return '';
    const pens = fin.penalties && +fin.penalties.home !== +fin.penalties.away ? ` · pens ${+fin.penalties[w]}-${+fin.penalties[lose]}` : '';
    return `<a class="champ" href="#/match/${fin.id}"><span class="champ-cup">${ic('trophy')}</span>
      <span class="champ-txt"><small>CHAMPIONS</small><b>${dot(champ, 'lg')}${esc(champ.name)}</b>
      <span>Beat ${esc(ru?.name || 'the runners-up')} ${goals(fin, w)}-${goals(fin, lose)} in the final${pens}</span></span></a>`;
  }
  // "Tap here for the other tournament" link, with a live count so people know when to switch.
  let otherSum = null, otherAt = 0;
  async function loadOther() {
    if (Date.now() - otherAt < 25000) return;
    otherAt = Date.now();
    try {
      const r = await rawFetch('/api/summary?t=' + OTHER[TID].id, { cache: 'no-store' });
      if (r.ok) { const j = await r.json(); const changed = JSON.stringify(j) !== JSON.stringify(otherSum); otherSum = j; if (changed && route().name === 'home') scheduleRender(); }
    } catch {}
  }
  setInterval(() => { if (document.visibilityState === 'visible' && route().name === 'home') loadOther(); }, 30000);
  function otherLink() {
    const o = OTHER[TID]; const sm = otherSum;
    loadOther();
    const status = sm ? (sm.live ? `<span class="ol-live"><i></i>${sm.live} live now</span>` : sm.total && sm.played === sm.total ? 'Finished · see results' : sm.next ? `Next match ${fmtTime(sm.next)}` : 'Fixtures, table & results') : 'Live scores, fixtures & table';
    return `<a class="other-link hot" href="${o.path}#/"><span class="ol-tag">${o.label.toUpperCase()}</span><span class="ol-txt"><b>${o.label === 'U16' ? 'UNDER 16' : o.label.toUpperCase()} · TAP HERE</b><small>${status}</small></span><span class="ol-go">${ic('arrow')}</span></a>`;
  }
  // Home page: "Up next" and "Latest results" side by side, the same number of rows each;
  // the rest open in a pop-up list.
  const HOME_ROWS = 4;
  const homeLists = () => ({
    upcoming: S.matches.filter(m => m.status === 'scheduled').sort(byKick),
    results: S.matches.filter(played).sort(byKick).reverse(),
  });
  function homeList(title, list, key, none) {
    const shown = list.slice(0, HOME_ROWS);
    return `<div class="duo-col"><div class="section-head"><h2>${title}</h2>${list.length > HOME_ROWS ? `<button class="linkbtn" data-more="${key}">All ${list.length}${ic('arrow')}</button>` : ''}</div>
      <div class="card duo-card">${shown.map(matchRow).join('')}${list.length ? '' : `<div class="empty">${none}</div>`}</div></div>`;
  }
  function openMoreList(key) {
    const list = homeLists()[key] || [];
    openModal(`<div class="more-head"><h3>${key === 'upcoming' ? 'Up next' : 'Latest results'} <small>${list.length}</small></h3><button class="icon-btn" data-close aria-label="Close">${ic('x')}</button></div>
      <div class="card more-list">${list.map(matchRow).join('')}</div>`);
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
  const dotFor = (m, s) => dot(team(m[s]), 'lg', '#dfe5ee');
  const nameFor = (m, s) => team(m[s]) ? esc(team(m[s]).name) : `<span class="placeholder">${esc(m[s + 'Label'] || 'TBD')}</span>`;

  function viewMatches() {
    const gs = groups();
    const hasKO = S.matches.some(m => m.stage === 'knockout');
    const filters = [['all', 'All'], ['live', 'Live'], ...gs.map(g => ['g:' + g, groupName(g)]), ...(hasKO ? [['ko', 'Knockout']] : []), ['done', 'Results']];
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
    return `<div class="section-head"><h2>${isLeague() ? 'League table' : 'Group standings'}</h2></div>
      ${gs.map(g => `<div class="section">${standingsTable(g)}</div>`).join('') || '<div class="card"><div class="empty">No groups yet</div></div>'}
      ${gs.length ? '<div class="legend" style="border:0">Top 2 (green) qualify · Sorted by points, goal difference, goals scored</div>' : ''}`;
  }

  function viewBracket() {
    const rounds = koRounds();
    if (!rounds.length) return '<div class="card"><div class="empty">The knockout bracket will appear here</div></div>';
    const ko = S.matches.filter(m => m.stage === 'knockout').sort(byKick);
    return `${championBanner()}<div class="section-head"><h2>Knockout stage</h2></div><div class="bracket">${rounds.map(r => `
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
    const ast = all.filter(r => r.assists).sort((a, b) => b.assists - a.assists || a.player.localeCompare(b.player));
    const row = (r, i, val) => `<div class="rank-row ${i === 0 ? 'top1' : ''}"><div class="n">${i === 0 ? ic('crown') : i + 1}</div>
      <div class="who"><b>${esc(r.player)}</b><span>${dot(team(r.team))}${esc(team(r.team)?.name || '')}</span></div>
      <div class="v">${val}</div></div>`;
    const teamGoals = S.teams.map(t => ({ t, g: S.matches.filter(m => isLive(m) || played(m)).reduce((n, m) => n + (m.home === t.id ? goals(m, 'home') : 0) + (m.away === t.id ? goals(m, 'away') : 0), 0) })).filter(x => x.g).sort((a, b) => b.g - a.g).slice(0, 8);
    return `<div class="section"><div class="section-head"><h2>${ic('flame')}Highest scoring teams</h2></div><div class="card">${teamGoals.map((x, i) => `<div class="rank-row ${i === 0 ? 'top1' : ''}"><div class="n">${i === 0 ? ic('crown') : i + 1}</div><div class="who"><a href="#/team/${x.t.id}" style="display:flex;gap:8px;align-items:center;font-weight:700">${dot(x.t)}${esc(x.t.name)}</a></div><div class="v">${x.g}</div></div>`).join('') || '<div class="empty">No goals yet</div>'}</div></div>
      <div class="section"><div class="section-head"><h2>${ic('ball')}Top scorers</h2></div><div class="card">${top.map((r, i) => row(r, i, r.goals)).join('') || '<div class="empty">No goals recorded yet</div>'}</div></div>
      <div class="section"><div class="section-head"><h2>${ic('arrow')}Top assists</h2></div><div class="card">${ast.map((r, i) => row(r, i, r.assists)).join('') || '<div class="empty">No assists recorded yet</div>'}</div></div>`;
  }

  function viewTeams() {
    return `<div class="section-head"><h2>Teams</h2></div><div class="card">${S.teams.slice().sort((a, b) => (a.group + a.name).localeCompare(b.group + b.name)).map(t => `
      <a class="list-row" href="#/team/${t.id}">${dot(t, 'lg')}<div class="grow"><b>${esc(t.name)}</b><div class="sm">${[t.group ? esc(groupName(t.group)) : '', esc(t.org || '')].filter(Boolean).join(' · ')}</div></div>›</a>`).join('') || '<div class="empty">No teams yet</div>'}</div>`;
  }

  function viewTeam(id) {
    const t = team(id);
    if (!t) return '<div class="card"><div class="empty">Team not found</div></div>';
    const ms = S.matches.filter(m => m.home === id || m.away === id).sort(byKick);
    const st = t.group ? standings(t.group) : [];
    const pos = st.findIndex(r => r.t.id === id);
    const r = st[pos];
    const sc = scorers().filter(x => x.team === id && x.goals).sort((a, b) => b.goals - a.goals);
    return `<section class="hero"><div style="display:flex;gap:12px;align-items:center">${dot(t, 'xl')}
      <div><h1>${esc(t.name)}</h1><div class="sub">${[t.group ? `${esc(groupName(t.group))}${pos >= 0 ? ` · ${ordinal(pos + 1)} place` : ''}` : '', esc(t.org || '')].filter(Boolean).join(' · ')}</div></div></div>
      ${r ? `<div class="stats-row"><div class="stat"><b>${r.pts}</b><span>Points</span></div><div class="stat"><b>${r.w}-${r.d}-${r.l}</b><span>W-D-L</span></div><div class="stat"><b>${r.gf}:${r.ga}</b><span>Goals</span></div></div>` : ''}
      </section>
      <div class="section"><div class="section-head"><h2>Matches</h2></div><div class="card">${ms.map(matchRow).join('') || '<div class="empty">No matches</div>'}</div></div>
      ${sc.length ? `<div class="section"><div class="section-head"><h2>Scorers</h2></div><div class="card">${sc.map((x, i) => `<div class="rank-row"><div class="n">${i + 1}</div><div class="who"><b>${esc(x.player)}</b></div><div class="v">${x.goals}</div></div>`).join('')}</div></div>` : ''}
      ${(t.players || []).length ? `<div class="section"><div class="section-head"><h2>Squad</h2>${t.formation ? `<span class="chip dark">${esc(t.formation)}</span>` : ''}</div>
        ${t.formation && (t.starters || []).some(Boolean) ? `<div class="card pad" style="margin-bottom:12px">${pitchHtml([{ tid: t.id, lineup: { formation: t.formation, starters: t.starters }, half: 'full' }])}</div>` : ''}
        <div class="card">${['GK', 'DF', 'MF', 'FW', ''].map(pos => t.players.filter(p => (p.pos || '') === pos || (pos === '' && !['GK', 'DF', 'MF', 'FW'].includes(p.pos)))).map(list => list.sort((a, b) => (+a.number || 99) - (+b.number || 99)).map(p => `<div class="list-row"><span class="shirt sm" style="${badgeStyle(t.color)}">${esc(numOr(p))}</span><div class="grow"><b>${esc(p.name)}${p.captain ? ' <span class="cap-chip">Captain</span>' : ''}</b></div><span class="sm">${esc(posName(p.pos))}</span></div>`).join('')).join('')}</div></div>` : ''}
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
    // One line per scorer, minutes grouped: "Mehta 11', 14'"
    const scorerList = side => {
      const by = new Map();
      evs.filter(e => (e.type === 'goal' || e.type === 'og') && e.side === side).forEach(e => {
        const og = e.type === 'og';
        // own goal: the player is from the other team
        const label = e.player ? shortName(e.player, og ? m[other(side)] : m[side]) : og ? 'Own goal' : 'Goal';
        const k = label + (og && e.player ? '|og' : '');
        if (!by.has(k)) by.set(k, { label, og: og && !!e.player, mins: [] });
        if (e.minute != null) by.get(k).mins.push(e.minute + "'");
      });
      return [...by.values()].map(x => `<div><b>${esc(x.label)}${x.og ? ' <small>OG</small>' : ''}</b>${x.mins.length ? ' ' + x.mins.join(', ') : ''}</div>`).join('');
    };
    const hasScorers = evs.some(e => e.type === 'goal' || e.type === 'og');
    const status = isLive(m) ? statusHtml(m) : played(m) ? 'Full time' : `${fmtDay(m.kickoff)} · ${fmtTime(m.kickoff)}`;
    return `<div class="md-head">
        <div class="crumb">${esc(stageLabel(m))}${m.pitch ? ' · ' + esc(m.pitch) : ''}${lenLabel(m) ? ` · ${lenLabel(m)}` : ''}${m.referee ? `<br>${ic('whistle')}Referee: ${esc(m.referee)}` : ''}</div>
        <div class="row">
          <a class="t" href="${team(m.home) ? '#/team/' + m.home : 'javascript:void 0'}">${dotFor(m, 'home')}${nameFor(m, 'home')}</a>
          <div class="big">${started ? `${goals(m, 'home')} - ${goals(m, 'away')}` : 'vs'}</div>
          <a class="t" href="${team(m.away) ? '#/team/' + m.away : 'javascript:void 0'}">${dotFor(m, 'away')}${nameFor(m, 'away')}</a>
        </div>
        <div class="status">${status}</div>
        ${m.penalties && played(m) ? `<div class="status">Penalties: ${+m.penalties.home} - ${+m.penalties.away}</div>` : ''}
        ${started && hasScorers ? `<div class="sc-list"><div class="scl home">${scorerList('home')}</div><span class="scl-ic">${ic('ball')}</span><div class="scl away">${scorerList('away')}</div></div>` : ''}
      </div>
      <div class="section" style="margin-top:16px"><div class="section-head"><h2>Match events</h2></div>
        <div class="card"><div class="timeline">${evs.filter(e => KEY_EVENTS.includes(e.type)).map(e => {
          const who = `<span class="pn2">${esc(e.player || (e.type === 'og' ? 'Own goal' : e.type === 'goal' ? 'Goal' : ''))}${e.assist ? `<small class="ast">Assist: ${esc(e.assist)}</small>` : ''}</span>`;
          return `<div class="ev">
          <div class="l">${e.side === 'home' ? `${who}<span class="evi">${e.type === 'og' && !e.player ? ic('ball') : evIcon(e)}</span>` : ''}</div>
          <div class="m">${e.minute != null ? e.minute + "'" : ''}</div>
          <div class="r">${e.side === 'away' ? `<span class="evi">${e.type === 'og' && !e.player ? ic('ball') : evIcon(e)}</span>${who}` : ''}</div></div>`; }).join('') || `<div class="empty">${started ? 'No events recorded' : 'Match not started yet'}</div>`}</div></div></div>
      ${statsSection(m)}${lineupSection(m)}
      <div class="btn-row"><button class="btn wa" data-share="wa-match">${ic('chat')}WhatsApp</button><button class="btn sec" data-share="match">${ic('share')}Share match</button></div>`;
  }

  // ------------------------------------------------------------------ gallery
  // Home page photo reel: every photo glides past on a loop, driven from script (not CSS animation,
  // which iPhones stop under Reduce Motion or leave paused after a tap). People can also swipe it;
  // it carries on by itself a moment after they let go. The position lives here, so a live-score
  // redraw continues from the same place.
  let reelPos = 0, reelHold = 0, reelLast = 0;
  const REEL_SPEED = 0.04; // px per ms, about one photo every 8 s
  (function reelTick(t) {
    const el = document.querySelector('.reel.moving');
    if (el && document.visibilityState === 'visible') {
      const half = el.scrollWidth / 2, dt = Math.min(50, t - (reelLast || t));
      if (half > el.clientWidth / 2) {
        if (Date.now() > reelHold) { reelPos = (reelPos + dt * REEL_SPEED) % half; if (Math.abs(el.scrollLeft - reelPos) >= 0.5) el.scrollLeft = reelPos; }
        else { reelPos = el.scrollLeft; if (reelPos >= half) { reelPos -= half; el.scrollLeft = reelPos; } }
      }
    }
    reelLast = t; requestAnimationFrame(reelTick);
  })(0);
  function bindReel() {
    const el = $app.querySelector('.reel.moving'); if (!el) return;
    el.scrollLeft = reelPos;
    const hold = ms => () => { reelHold = ms === Infinity ? Infinity : Date.now() + ms; };
    el.addEventListener('touchstart', hold(Infinity), { passive: true });
    el.addEventListener('touchend', hold(1800), { passive: true });
    el.addEventListener('touchcancel', hold(1800), { passive: true });
    el.addEventListener('scroll', () => { if (reelHold !== Infinity && Date.now() < reelHold) reelHold = Date.now() + 1200; }, { passive: true }); // momentum after a swipe
    el.addEventListener('wheel', hold(1500), { passive: true });
    if (matchMedia('(hover: hover)').matches) { el.addEventListener('mouseenter', hold(Infinity)); el.addEventListener('mouseleave', hold(300)); }
  }
  function photoReel() {
    const all = (S.gallery || []).slice(0, 30);
    if (!all.length) return '';
    const card = (ph, dup) => `<a href="#/gallery/${ph.id}" class="reel-card"${dup ? ' aria-hidden="true" tabindex="-1"' : ''}><img loading="${dup ? 'lazy' : 'eager'}" src="${imgUrl(ph, true)}" alt="${dup ? '' : esc(ph.caption || 'Photo')}">${ph.caption || ph.tag ? `<span class="reel-cap">${ph.tag ? `<em>${esc(ph.tag)}</em>` : ''}${esc(ph.caption || '')}</span>` : ''}</a>`;
    const moving = all.length > 1;
    return `<section class="section"><div class="section-head"><h2>Photos</h2><a href="#/gallery">See all ${S.gallery.length}${ic('arrow')}</a></div>
      <div class="reel${moving ? ' moving' : ''}"><div class="reel-track">${all.map(ph => card(ph)).join('')}${moving ? all.map(ph => card(ph, true)).join('') : ''}</div></div></section>`;
  }
  const imgUrl = (ph, thumb) => `/api/gallery/img/${ph.id}${thumb ? '_t' : ''}${ph.sample && TID !== 'main' ? '?t=' + TID : ''}`;
  let galFilter = '';
  function viewGallery(openId) {
    const all = S.gallery || [];
    const tags = [...new Set(all.map(p => p.tag).filter(Boolean))];
    const list = galFilter ? all.filter(p => p.tag === galFilter) : all;
    if (openId) setTimeout(() => openLightbox(openId), 0);
    return `<div class="section-head"><h2>${ic('image')}Photos</h2><span class="hint">${all.length} photo${all.length === 1 ? '' : 's'}</span></div>
      ${tags.length > 1 ? `<div class="filters">${['', ...tags].map(t => `<button data-galf="${esc(t)}" class="${galFilter === t ? 'active' : ''}">${t ? esc(t) : 'All'}</button>`).join('')}</div>` : ''}
      ${list.length ? `<div class="gal-grid">${list.map(ph => `<button class="gal-item" data-photo="${ph.id}" aria-label="${esc(ph.caption || 'Photo')}">
          <img loading="lazy" src="${imgUrl(ph, true)}" alt="${esc(ph.caption)}">${ph.caption ? `<span class="gal-cap">${esc(ph.caption)}</span>` : ''}</button>`).join('')}</div>`
        : '<div class="card"><div class="empty">No photos yet. Check back during the tournament.</div></div>'}`;
  }
  let lbIndex = -1, lbList = [];
  function openLightbox(id) {
    const all = S.gallery || [];
    lbList = galFilter && route().name === 'gallery' ? all.filter(p => p.tag === galFilter) : all;
    lbIndex = lbList.findIndex(p => p.id === id);
    if (lbIndex < 0) { lbList = all; lbIndex = all.findIndex(p => p.id === id); }
    if (lbIndex < 0) return;
    let el = document.getElementById('lightbox');
    if (!el) {
      el = document.createElement('div'); el.id = 'lightbox'; el.className = 'lightbox'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
      document.body.appendChild(el);
      let x0 = null;
      el.addEventListener('pointerdown', e => { x0 = e.clientX; });
      el.addEventListener('pointerup', e => { if (x0 !== null && Math.abs(e.clientX - x0) > 50) lbGo(e.clientX < x0 ? 1 : -1); x0 = null; });
    }
    drawLightbox(); el.classList.add('open'); document.body.classList.add('modal-open');
  }
  function drawLightbox() {
    const el = document.getElementById('lightbox'), ph = lbList[lbIndex]; if (!el || !ph) return;
    el.innerHTML = `<div class="lb-top"><span>${lbIndex + 1} / ${lbList.length}</span><div class="lb-acts">
        <button data-lb="share" aria-label="Share">${ic('share')}</button>
        <a href="${imgUrl(ph)}" download="${esc((ph.caption || 'photo').replace(/[^a-z0-9 -]/gi, '').trim() || 'photo')}" aria-label="Download">${ic('download')}</a>
        <button data-lb="close" aria-label="Close">${ic('x')}</button></div></div>
      <div class="lb-stage">${lbList.length > 1 ? `<button class="lb-nav prev" data-lb="prev" aria-label="Previous">${ic('chevL')}</button>` : ''}
        <img src="${imgUrl(ph)}" alt="${esc(ph.caption)}">
        ${lbList.length > 1 ? `<button class="lb-nav next" data-lb="next" aria-label="Next">${ic('chevR')}</button>` : ''}</div>
      <div class="lb-cap">${ph.caption ? `<b>${esc(ph.caption)}</b>` : ''}${ph.tag ? `<span>${esc(ph.tag)}</span>` : ''}</div>`;
    el.querySelectorAll('[data-lb]').forEach(b => b.onclick = e => {
      e.stopPropagation();
      const a = b.dataset.lb;
      if (a === 'close') closeLightbox(); else if (a === 'prev') lbGo(-1); else if (a === 'next') lbGo(1);
      else if (a === 'share') { const url = `${location.origin}${location.pathname}#/gallery/${ph.id}`; if (navigator.share) navigator.share({ title: S.tournament.name, text: ph.caption || 'Photo', url }).catch(() => {}); else { navigator.clipboard?.writeText(url); toast('Photo link copied'); } }
    });
    [lbIndex - 1, lbIndex + 1].forEach(i => { const n = lbList[i]; if (n) new Image().src = imgUrl(n); }); // quick swiping
  }
  function lbGo(d) { if (!lbList.length) return; lbIndex = (lbIndex + d + lbList.length) % lbList.length; drawLightbox(); }
  function closeLightbox() {
    const el = document.getElementById('lightbox'); if (!el || !el.classList.contains('open')) return;
    el.classList.remove('open'); document.body.classList.remove('modal-open');
    if (route().name === 'gallery' && route().id) history.replaceState(null, '', '#/gallery');
  }
  document.addEventListener('keydown', e => {
    if (!document.getElementById('lightbox')?.classList.contains('open')) return;
    if (e.key === 'Escape') closeLightbox(); else if (e.key === 'ArrowRight') lbGo(1); else if (e.key === 'ArrowLeft') lbGo(-1);
  });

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
  // Tapping a number box selects what's in it, so typing replaces the 0 instead of making "20"
  document.addEventListener('focusin', e => { const t = e.target; if (t.matches && t.matches('input[type=number]')) setTimeout(() => { try { if (document.activeElement === t) t.select(); } catch {} }, 0); });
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
    const tabs = [['live', 'radio', 'Live'], ['matches', 'calendar', 'Fixtures'], ['teams', 'users', 'Teams'], ['scorers', 'pad', 'Scorers'], ['gallery', 'image', 'Photos'], ['settings', 'sliders', 'Settings']];
    if (adminScorers === null) loadScorers();
    const body = { live: adminLive, matches: adminMatches, teams: () => adminTeams() + adminPlayerStats(), scorers: adminScorersTab, gallery: adminGallery, settings: adminSettings }[adminTab]();
    return `${defaultPw ? '<div class="warn">' + ic('alert') + '<div>Using the default password "admin". Set the ADMIN_PASSWORD environment variable on your server before sharing the site.</div></div>' : ''}
      <div class="editing-bar"><span>Editing <b>${HERE}</b>${S.tournament.name ? ' · ' + esc(S.tournament.name) : ''}</span><a href="${OTHER[TID].path}#/admin">${OTHER[TID].label} admin${ic('arrow')}</a></div>
      <div class="admin-head"><h2>Organiser</h2>
      <div style="display:flex;gap:6px"><a class="btn sec sm" href="#/" aria-label="View site">${ic('eye')}<span class="lbl">View site</span></a><button class="btn ghost sm" data-share="page" aria-label="Share">${ic('share')}<span class="lbl">Share</span></button><button class="btn ghost sm" id="logout" aria-label="Log out">${ic('logout')}<span class="lbl">Log out</span></button></div></div>
      <form id="tname" class="card pad" style="margin-bottom:14px;display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap">
        <label class="f" style="flex:1 1 220px">Tournament name<input class="in" name="name" value="${esc(S.tournament.name)}" required placeholder="e.g. Champions Cup 2026"></label>
        <button class="btn green">Save name</button></form>
      <div class="admin-tabs">${tabs.map(([k, i, l]) => `<button data-atab="${k}" class="${adminTab === k ? 'active' : ''}">${ic(i)}${l}${k === 'scorers' && needsAttention() ? `<i class="tab-badge">${needsAttention()}</i>` : ''}</button>`).join('')}</div>${body}`;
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
        <button class="btn green goal-btn" data-goal="${m.id}|${side}" ${m.status === 'scheduled' ? 'disabled title="Kick off first"' : ''}>${ic('plus')}Goal</button>
        <button class="btn sec card-btn" data-card="${m.id}|${side}" aria-label="Card" ${m.status === 'scheduled' ? 'disabled title="Kick off first"' : ''}>${ic('cardIcon')}</button>
      </div>`;
    const tool = (attr, icon, label, extra = '') => `<button class="btn sm ghost" ${attr}>${ic(icon)}<span>${label}</span>${extra}</button>`;
    return `<div class="ctl ${isLive(m) ? 'live' : ''}">
      <div class="hdr"><div class="meta"><span>${esc(stageLabel(m))}</span><span>${ic('clock')}${fmtTime(m.kickoff)}${m.pitch ? ' · ' + esc(m.pitch) : ''}</span><span>${ic('whistle')}${m.referee ? esc(m.referee) : '<span class="no-ref">No referee</span>'}</span><span class="mode-tag ${modeOf(m)}">${modeName(modeOf(m))}</span><span>${ic('pad')}${scorerName(m.scorerId) ? esc(scorerName(m.scorerId)) : 'No scorer'}</span></div>${statusHtml(m) || '<span class="sched">Scheduled</span>'}</div>
      ${row('home')}${row('away')}
      ${m.status === 'scheduled' ? `<div class="hint kick-hint">${ic('play', 'sm')}Kick off to start recording goals and cards</div>` : ''}
      ${evs ? `<div class="evs">${evs}</div>` : ''}
      ${next ? `<button class="btn ${next[3]} status-main" data-status="${m.id}|${next[0]}">${ic(next[1])}${next[2]}</button>` : ''}
      <div class="tools">
        <a class="btn sm sec pad-link" href="#/score/${m.id}">${ic('pad')}<span>Score pad</span></a>
        ${tool(`data-quick="${m.id}"`, 'edit', 'Score')}
        ${tool(`data-assign="${m.id}"`, 'user', 'Scorer')}
        ${tool(`data-showstats="${m.id}" data-on="${m.showStats === false ? '' : '1'}"`, m.showStats === false ? 'lock' : 'eye', m.showStats === false ? 'Stats hidden' : 'Stats public')}
        ${tool(`data-events="${m.id}"`, 'list', 'Events', m.events.length ? `<i class="cnt">${m.events.length}</i>` : '')}
        ${tool(`data-ref="${m.id}"`, 'whistle', 'Referee')}
        ${tool(`data-lineup="${m.id}"`, 'shirt', 'Lineups', m.lineups && (m.lineups.home || m.lineups.away) ? ic('check', 'ok') : '')}
        ${tool(`data-stats="${m.id}"`, 'chart', 'Stats', m.stats ? ic('check', 'ok') : '')}
        ${m.stage === 'knockout' ? tool(`data-pens="${m.id}"`, 'ball', 'Penalties') : ''}
        ${canUndoStatus(m) ? tool(`data-undostat="${m.id}|${m.status}"`, 'reset', UNDO_LABEL[m.status]) : ''}
        ${m.status === 'ft' ? tool(`data-lock="${m.id}" data-on="${lockedForScorers(m) ? '1' : ''}"`, 'lock', lockedForScorers(m) ? 'Locked · unlock' : lockLeft(m) ? `Lock now (auto in ${Math.ceil(lockLeft(m) / 60000)} min)` : 'Unlocked · lock') : ''}
        ${m.status !== 'scheduled' ? tool(`data-undo="${m.id}"`, 'x', 'Reset match') : ''}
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
            <label class="f span-all"><span>First kickoff <span class="opt">· optional</span></span><input class="in" type="datetime-local" name="start" value=""></label>
            <label class="f">Slot (min)<input class="in" type="number" min="1" name="interval" value="${(S.tournament.halfMinutes || 10) * 2 + 5}"></label>
          </div>
          <div class="hint">Leave <b>First kickoff</b> blank to set each match time yourself in the list below.</div><div>
          </div>
          <button class="btn green">Generate fixtures</button></form></div>
      <div class="section" style="margin-top:16px"><div class="section-head"><h2>All matches (${S.matches.length})</h2><button class="btn sm green" id="add-match">+ Add match</button></div>
        <div class="card">${S.matches.slice().sort(byKick).map(m => `<div class="list-row fx-row"><div class="grow">
          <b>${nameFor(m, 'home')} vs ${nameFor(m, 'away')}</b>
          <div class="sm">${esc(stageLabel(m))} · ${lenLabel(m)} · ${played(m) ? `FT ${goals(m, 'home')}-${goals(m, 'away')}` : isLive(m) ? 'LIVE' : 'Scheduled'}</div>
          <div class="fx-edit"><input class="in" type="datetime-local" data-fxkick="${m.id}" value="${toLocalInput(m.kickoff)}" aria-label="Kickoff">
            <input class="in" data-fxpitch="${m.id}" value="${esc(m.pitch || '')}" placeholder="Pitch" aria-label="Pitch"></div></div>
          <button class="btn sm sec" data-edit="${m.id}">Edit</button></div>`).join('') || '<div class="empty">No matches</div>'}</div></div>`;
  }

  function matchForm(m) {
    const isNew = !m; m = m || { stage: 'knockout', round: '', group: '', home: '', away: '', homeLabel: '', awayLabel: '', kickoff: '', pitch: '', referee: '', halfMinutes: null };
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
      <div class="grid2"><label class="f">Referee<input class="in" name="referee" value="${esc(m.referee || '')}" list="reflist" placeholder="Referee name"></label>
      <label class="f">Match format<select class="in" name="periods"><option value="" ${!m.periods ? 'selected' : ''}>Default (${(((m.stage === 'knockout' && S.tournament.koPeriods) || S.tournament.periods || 2) === 1) ? 'one period' : 'two halves'})</option><option value="2" ${m.periods === 2 ? 'selected' : ''}>Two halves</option><option value="1" ${m.periods === 1 ? 'selected' : ''}>One period</option></select></label>
      <label class="f">Half / period length (min)<input class="in" type="number" min="1" max="90" name="halfMinutes" value="${m.halfMinutes || ''}" placeholder="Default: ${m.stage === 'knockout' && S.tournament.koHalfMinutes ? S.tournament.koHalfMinutes : S.tournament.halfMinutes || 10}"></label></div>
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

  // Organiser only: shots, shots on target and saves per player. Only matches scored in
  // Professional mode record these, so only those matches are counted (goals count as shots on target).
  let pSort = 'shots';
  // Who is a goalkeeper: listed as GK in the team's squad, or has made a save.
  function playerStatsData() {
    const started = S.matches.filter(m => isLive(m) || played(m));
    const pro = started.filter(m => modeOf(m) === 'pro');
    const map = new Map();
    const rowFor = (name, tid) => { const k = name.trim().toLowerCase() + '|' + tid; if (!map.has(k)) map.set(k, { player: name, team: tid, shots: 0, on: 0, saves: 0 }); return map.get(k); };
    pro.forEach(m => m.events.forEach(e => {
      if (!e.player || !['goal', 'shot_on', 'shot_off', 'save'].includes(e.type)) return;
      const r = rowFor(e.player, m[e.side]);
      if (e.type === 'save') r.saves++;
      else { r.shots++; if (e.type !== 'shot_off') r.on++; }
    }));
    const isGK = r => r.saves > 0 || (team(r.team)?.players || []).some(pl => pl.pos === 'GK' && (pl.name || '').trim().toLowerCase() === r.player.trim().toLowerCase());
    const games = tid => pro.filter(m => m.home === tid || m.away === tid).length;
    const all = [...map.values()].map(r => ({ ...r, gk: isGK(r), m: games(r.team), teamName: team(r.team)?.name || '' }));
    const byName = (a, b) => a.player.localeCompare(b.player);
    return {
      started, pro, lite: started.length - pro.length,
      outfield: all.filter(r => !r.gk && r.shots).sort((a, b) => b[pSort] - a[pSort] || b.shots - a.shots || byName(a, b)),
      keepers: all.filter(r => r.gk).sort((a, b) => b.saves - a.saves || byName(a, b)),
    };
  }
  function adminPlayerStats() {
    const d = playerStatsData();
    const th = (k, l) => `<th><button type="button" class="ps-sort ${pSort === k ? 'on' : ''}" data-psort="${k}">${l}</button></th>`;
    const who = r => `<td class="team"><span class="ps-who"><b>${esc(r.player)}</b><small>${dot(team(r.team))}${esc(r.teamName)}</small></span></td><td class="ps-m">${r.m}</td>`;
    const mHead = '<th title="Professional-scored matches this team played">M</th>';
    const empty = what => `<div class="empty">${d.pro.length ? `No ${what} with a player picked yet` : 'No Professional-scored matches played yet'}</div>`;
    return `<div class="section" style="margin-top:22px"><div class="section-head"><h2>${ic('chart')}Player stats</h2><span class="ps-lock">${ic('lock')}Only you</span></div>
      <div class="ps-note">${ic('info')}<span>From <b>${d.pro.length} of ${d.started.length}</b> match${d.started.length === 1 ? '' : 'es'} played${d.lite ? ` · ${d.lite} Lite match${d.lite === 1 ? '' : 'es'} left out (Lite doesn't record shots or saves)` : ''}. Goals count as shots on target. M = Professional matches the team played.</span></div>
      <h3 class="ps-sub">Outfield players</h3>
      <div class="card">${d.outfield.length ? `<div class="table-wrap"><table class="std ps-table"><thead><tr><th class="team">Player</th>${mHead}${th('shots', 'Shots')}${th('on', 'On target')}</tr></thead><tbody>
        ${d.outfield.map(r => `<tr>${who(r)}${['shots', 'on'].map(k => `<td${pSort === k ? ' class="pts"' : ''}>${r[k]}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : empty('shots')}</div>
      <h3 class="ps-sub">Goalkeepers</h3>
      <div class="card">${d.keepers.length ? `<div class="table-wrap"><table class="std ps-table"><thead><tr><th class="team">Goalkeeper</th>${mHead}<th>Saves</th><th>Per match</th></tr></thead><tbody>
        ${d.keepers.map(r => `<tr>${who(r)}<td class="pts">${r.saves}</td><td>${r.m ? (r.saves / r.m).toFixed(1) : '–'}</td></tr>`).join('')}</tbody></table></div>` : empty('saves')}</div>
      <div class="ps-dl"><button type="button" class="btn sec" id="ps-download"${d.outfield.length || d.keepers.length ? '' : ' disabled'}>${ic('download')}Download (Excel / CSV)</button><span>Goalkeepers = listed as GK in the squad, or made a save.</span></div></div>`;
  }
  function downloadPlayerStats() {
    const d = playerStatsData();
    const q = v => { const t = String(v ?? ''); return /[",\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
    const line = a => a.map(q).join(',');
    const out = [
      line([`${S.tournament.name || 'Tournament'} – player stats`]),
      line([`From ${d.pro.length} of ${d.started.length} matches played (Professional scoring only${d.lite ? `; ${d.lite} Lite left out` : ''}). Goals count as shots on target. Downloaded ${new Date().toLocaleString()}`]),
      '',
      line(['OUTFIELD PLAYERS']), line(['Player', 'Team', 'Pro matches', 'Shots', 'On target', 'Accuracy %']),
      ...d.outfield.map(r => line([r.player, r.teamName, r.m, r.shots, r.on, r.shots ? Math.round(r.on / r.shots * 100) : ''])),
      '',
      line(['GOALKEEPERS']), line(['Goalkeeper', 'Team', 'Pro matches', 'Saves', 'Saves per match']),
      ...d.keepers.map(r => line([r.player, r.teamName, r.m, r.saves, r.m ? (r.saves / r.m).toFixed(1) : ''])),
    ].join('\r\n');
    const blob = new Blob(['\ufeff' + out], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `player-stats-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  function adminTeams() {
    const palette = ['#e53935', '#1e88e5', '#43a047', '#f9a825', '#8e24aa', '#fb8c00', '#00897b', '#37474f', '#d81b60', '#3949ab'];
    return `<div class="card pad stack"><b>Add team</b><form id="addteam" style="display:flex;gap:8px;flex-wrap:wrap">
        <input class="color-in" type="color" name="color" value="${palette[S.teams.length % palette.length]}">
        <input class="in" name="name" placeholder="Team name" required style="flex:2 1 160px">
        <input class="in" name="org" placeholder="Church (optional)" style="flex:2 1 160px">
        <input class="in" name="group" placeholder="Group (A)" style="flex:1 1 80px" value="${esc(groups()[0] || 'A')}">
        <button class="btn green">Add</button></form>
        <div style="font-size:13px;color:var(--muted)">Tip: paste many names at once — one per line — using “Bulk add”. <button class="btn sm ghost" id="bulk">Bulk add</button></div></div>
      <div class="section" style="margin-top:16px"><div class="section-head"><h2>Teams (${S.teams.length})</h2></div><div class="card">
      ${S.teams.slice().sort((a, b) => (a.group + a.name).localeCompare(b.group + b.name)).map(t => `<form class="list-row" data-team="${t.id}">
        <input class="color-in" type="color" name="color" value="${esc(t.color)}" title="Team colour (used when there is no logo)">
        <label class="logo-pick ${t.logo ? 'has' : ''}" title="${t.logo ? 'Change logo' : 'Add logo'}">${t.logo ? dot(t, 'lg') : ic('image')}<input type="file" accept="image/*" data-logo="${t.id}" hidden></label>
        <input class="in" name="name" value="${esc(t.name)}" aria-label="Team name">
        <input class="in" name="org" value="${esc(t.org || '')}" placeholder="Church / parish" aria-label="Church or parish">
        <input class="in" name="group" value="${esc(t.group)}" placeholder="Grp" aria-label="Group">
        <button class="btn sm sec">${ic('check')}Save</button>
        <button type="button" class="btn sm ghost" data-squad="${t.id}">${ic('users')}${(t.players || []).length}</button>
        <button type="button" class="btn sm ghost" data-deflu="${t.id}">${ic('shirt')}${t.formation ? esc(t.formation) : 'Lineup'}</button>
        ${t.logo ? `<button type="button" class="btn sm ghost" data-logodel="${t.id}" title="Remove logo (use colour)">${ic('image')}${ic('x', 'sm')}</button>` : ''}
        <button type="button" class="btn sm ghost" data-delteam="${t.id}" title="Delete team">${ic('x')}</button></form>`).join('') || '<div class="empty">No teams yet</div>'}</div></div>`;
  }

  function scorerSettingsCard() {
    const on = new Set(controlsOn());
    const preset = Object.entries(PRESETS).find(([, l]) => l.length === on.size && l.every(k => on.has(k)))?.[0];
    return `<form id="scorerctl" class="card pad stack" style="margin-top:16px">
      <div><b>Scorer settings</b><div class="hint" style="margin-top:4px">The default for every match. You can change it for any single match when you give it to a scorer. You (organiser) always have everything.</div></div>
      <div><div class="sm-label">Default scoring mode</div>
        <div class="mode-pick">${['pro', 'lite'].map(md => `<button type="button" class="mode-opt ${(S.tournament.scoringMode || 'pro') === md ? 'on' : ''}" data-defmode="${md}">
          <b>${modeName(md)}</b><span>${md === 'lite' ? 'Match clock, goals, who scored, who assisted' : 'Everything you switch on below: shots, saves, possession, cards…'}</span></button>`).join('')}</div></div>
      <div class="sm-label" style="margin-top:6px">Professional includes</div>
      <div class="preset-row">${Object.keys(PRESETS).map(n => `<button type="button" class="chip-btn ${preset === n ? 'on' : ''}" data-preset="${esc(n)}">${esc(n)}</button>`).join('')}</div>
      ${CONTROL_GROUPS.map(([g, list]) => `<div class="ctl-group"><div class="sm-label">${g}</div><div class="ctl-grid">${list.map(([k, l, d]) => `
        <label class="toggle ${k === 'offside' && S.tournament.offsides === false ? 'ruled-off' : ''}"><input type="checkbox" name="${k}" ${on.has(k) ? 'checked' : ''} ${k === 'offside' && S.tournament.offsides === false ? 'disabled' : ''}><span class="sw"></span><span class="tl">${l}${k === 'offside' && S.tournament.offsides === false ? '<small>Off for this tournament (Settings → Format & rules)</small>' : d ? `<small>${d}</small>` : ''}</span></label>`).join('')}</div></div>`).join('')}
      <div class="hint" id="ctl-count">${on.size} of ${ALL_CONTROLS.length} controls on${preset ? ` · ${esc(preset)}` : ' · Custom'}</div>
      <button class="btn green">${ic('check')}Save scorer settings</button></form>`;
  }

  // Format presets: build every fixture in one go; knockout teams fill in by themselves.
  const FORMAT_OPTS = [
    ['league_final', 'League + Final', 'Everyone plays everyone once. 1st and 2nd play the final.', 2],
    ['league_semis', 'League + Semi-finals + Final', 'Everyone plays everyone once. Semis: 1st v 4th and 2nd v 3rd. Winners play the final.', 4],
    ['groups_semis', '2 groups + Semi-finals + Final', 'Groups A and B. Semis: 1st A v 2nd B and 1st B v 2nd A. Winners play the final.', 4],
    ['league_only', 'League only', 'Everyone plays everyone once. The table decides. No knockouts.', 2],
  ];
  function formatCard() {
    const T = S.tournament, started = S.matches.some(m => m.status !== 'scheduled');
    const cur = FORMAT_OPTS.find(f => f[0] === T.format);
    const nA = S.teams.filter(t => t.group === 'A').length, nB = S.teams.filter(t => t.group === 'B').length;
    return `<form id="fmt" class="card pad stack fmt-card"><b>${ic('trophy', 'sm')}Format</b>
      <div class="hint">${cur ? `Now: <b>${cur[1]}</b> · ${S.matches.length} matches.` : 'Pick how this tournament is played, then build the fixtures.'} You have <b>${S.teams.length} team${S.teams.length === 1 ? '' : 's'}</b>${nB ? ` (Group A: ${nA}, Group B: ${nB})` : ''}.</div>
      <div class="fmt-opts">${FORMAT_OPTS.map(([k, name, desc, min]) => `<label class="fmt-opt ${T.format === k ? 'on' : ''}"><input type="radio" name="format" value="${k}" ${T.format === k ? 'checked' : ''}><span><b>${name}</b><small>${desc}${S.teams.length < min ? ` <em>Needs at least ${min} teams.</em>` : ''}</small></span></label>`).join('')}</div>
      <div class="grid3">
        <label class="f">Legs<select class="in" name="legs"><option value="1">Play once</option><option value="2">Home & away</option></select></label>
        <label class="f">Pitches<input class="in" type="number" min="1" max="8" name="pitches" value="${Math.max(1, new Set(S.matches.map(m => m.pitch).filter(Boolean)).size || 1)}"></label>
        <label class="f">Slot (min)<input class="in" type="number" min="5" name="interval" value="${(T.halfMinutes || 10) * 2 + 5}"></label>
        <label class="f span-all"><span>First kick-off <span class="opt">· optional</span></span><input class="in" type="datetime-local" name="start" value="${toLocalInput(S.matches.filter(m => m.kickoff).sort(byKick)[0]?.kickoff || '')}"></label>
      </div>
      <div class="hint">${ic('info', 'sm')} Building <b>replaces all fixtures</b> of this tournament. For "2 groups", set each team's group (A or B) in Teams first. Semi-final and final teams fill in by themselves when the league or groups finish; you can still pick them by hand in Fixtures.</div>
      ${started ? `<div class="warn">${ic('lock')}<div>Matches have already kicked off, so the format can't be rebuilt. Edit fixtures by hand in Fixtures.</div></div>` : ''}
      <button class="btn green" ${started ? 'disabled' : ''}>${ic('calendar')}Build fixtures</button></form>`;
  }
  function adminSettings() {
    const T = S.tournament;
    return `${formatCard()}<form id="settings" class="card pad stack"><b>Tournament details</b>
        <label class="f">Name<input class="in" name="name" value="${esc(T.name)}" required></label>
        <label class="f">Subtitle<input class="in" name="subtitle" value="${esc(T.subtitle)}" placeholder="5-a-side Football Tournament"></label>
        <div class="grid2"><label class="f">Location<input class="in" name="location" value="${esc(T.location)}"></label>
        <label class="f">Dates<input class="in" name="dates" value="${esc(T.dates)}"></label></div>
        <div class="grid2"><label class="f">Group stage: half / period length (min)<input class="in" type="number" min="1" name="halfMinutes" value="${T.halfMinutes}"></label>
        <label class="f">Knockouts: half / period length (min)<input class="in" type="number" min="0" name="koHalfMinutes" value="${T.koHalfMinutes || ''}" placeholder="Same as groups"></label></div>
        <div class="grid2"><label class="f">Group stage: match format<select class="in" name="periods"><option value="2" ${(T.periods || 2) === 2 ? 'selected' : ''}>Two halves</option><option value="1" ${T.periods === 1 ? 'selected' : ''}>One period (no half time)</option></select></label>
        <label class="f">Knockouts: match format<select class="in" name="koPeriods"><option value="0" ${!T.koPeriods ? 'selected' : ''}>Same as groups</option><option value="2" ${T.koPeriods === 2 ? 'selected' : ''}>Two halves</option><option value="1" ${T.koPeriods === 1 ? 'selected' : ''}>One period</option></select></label></div>
        <div class="hint" style="margin-top:-4px">With one period, the length above is the whole match. Need something different for one match (e.g. the final)? Set it in Fixtures → Edit.</div>
        <div class="grid2"><label class="f">Points for win<input class="in" type="number" min="0" name="pointsWin" value="${T.pointsWin}"></label>
        <label class="f">Points for draw<input class="in" type="number" min="0" name="pointsDraw" value="${T.pointsDraw}"></label></div>
        <label class="f">Announcement (shown on home page)<textarea class="in" name="announcement" rows="3">${esc(T.announcement)}</textarea></label>
        <b style="margin-top:8px">Format & rules</b>
        <div class="grid3">
          <label class="f">Format<select class="in" name="playersPerSide">${[5, 6, 7, 8, 9, 10, 11].map(n => `<option value="${n}" ${pps() === n ? 'selected' : ''}>${n}s (${formatLabel(n)})</option>`).join('')}</select></label>
          <label class="f">Max squad size<input class="in" type="number" min="0" name="squadMax" value="${T.squadMax || 0}" title="0 = no limit"></label>
          <label class="f">Offsides<select class="in" name="offsides"><option value="true" ${S.tournament.offsides !== false ? 'selected' : ''}>On</option><option value="false" ${S.tournament.offsides === false ? 'selected' : ''}>Off (no offsides)</option></select></label>
          <label class="f">Substitutions<select class="in" name="rollingSubs"><option value="true" ${T.rollingSubs !== false ? 'selected' : ''}>Rolling (unlimited)</option><option value="false" ${T.rollingSubs === false ? 'selected' : ''}>Limited</option></select></label>
        </div>
        <b style="margin-top:8px">Referees</b>
        <label class="f">One referee per line. Used when generating fixtures (rotated across matches) and in each match's referee picker.<textarea class="in" name="referees" rows="4" placeholder="John Mathew&#10;Ahmed Khan">${esc(refList().join('\n'))}</textarea></label>
        <button class="btn green">Save settings</button></form>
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
      <div class="warn">${ic('alert')}<div>This clears the current teams, matches and scores of <b>${HERE}</b> only. Photos and the scorer lobby are kept. Download a backup first if you need the old data.</div></div>
      <form id="wiz" class="stack">
        <label class="f">Tournament name <input class="in" name="name" placeholder="e.g. Champions Cup 2027" autofocus></label>
        <div><label class="f" style="margin-bottom:6px">Players per side</label>
        <div class="seg" id="wiz-fmt">${[5, 6, 7, 8, 9, 11].map(n => `<button type="button" data-n="${n}" class="${n === 7 ? 'active' : ''}">${n}s</button>`).join('')}</div></div>
        <details class="more"><summary><span>More details <span class="opt">— all optional, change any time in Settings</span></span>${ic('chevron')}</summary><div class="stack">
          <label class="f">Subtitle <span class="opt">optional</span><input class="in" name="subtitle" placeholder="e.g. Corporate Football League"></label>
          <div class="grid3">
            <label class="f">Group half (min)<input class="in" type="number" min="1" name="halfMinutes" placeholder="10"></label>
            <label class="f">Knockout half (min)<input class="in" type="number" min="0" name="koHalfMinutes" placeholder="Same"></label>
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
        halfMinutes: f.halfMinutes || 10, koHalfMinutes: f.koHalfMinutes || 0, squadMax: f.squadMax || 0, playersPerSide: n,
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
          <button type="button" class="btn sm ${p.captain ? 'green' : 'ghost'} cap-btn" data-cap="${i}" title="${p.captain ? 'Captain' : 'Make captain'}" aria-pressed="${!!p.captain}">C</button>
          <button type="button" class="btn sm ghost" data-rm="${i}">${ic('x')}</button></div>`).join('') || '<div class="empty">No players yet</div>'}</div>
        <div class="btn-row" style="margin:0"><button type="button" class="btn sm sec" id="sq-add">+ Add player</button><button type="button" class="btn sm ghost" id="sq-paste">Paste list</button></div>
        <div class="actions"><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn green">Save squad</button></div></form>`);
      const box = document.getElementById('sqf');
      const collect = () => { box.querySelectorAll('.sq-row').forEach(r => { const p = rows[+r.dataset.i]; p.number = r.querySelector('[name=number]').value; p.name = r.querySelector('[name=name]').value; p.pos = r.querySelector('[name=pos]').value; }); };
      box.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { collect(); rows.splice(+b.dataset.rm, 1); draw(); });
      box.querySelectorAll('[data-cap]').forEach(b => b.onclick = () => { collect(); const i = +b.dataset.cap; rows.forEach((r, j) => { r.captain = j === i ? !r.captain : false; }); draw(); });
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
      ${STATS.filter(([k]) => !(k === 'offsides' && S.tournament.offsides === false)).map(([k, l, u]) => `<tr><td><input class="in" type="number" min="0" ${k === 'possession' ? 'max="100"' : ''} name="h_${k}" value="${st.home[k] ?? ''}" ${ph('home', k)}></td><td>${l}${u ? ' (' + u + ')' : ''}</td><td><input class="in" type="number" min="0" ${k === 'possession' ? 'max="100"' : ''} name="a_${k}" value="${st.away[k] ?? ''}" ${ph('away', k)}></td></tr>`).join('')}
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

  // ------------------------------------------------------------------ gallery (organiser side)
  const GAL_TAGS = () => [...new Set(['Opening', 'Matchday', 'Goals', 'Fans', 'Teams', 'Prize giving', ...S.teams.map(t => t.name), ...(S.gallery || []).map(p => p.tag).filter(Boolean)])];
  let uploading = null; // { done, total }
  function adminGallery() {
    const all = S.gallery || [], samples = all.filter(p => p.sample).length;
    return `<div class="card pad stack"><b>Add photos</b>
        <div class="hint">Pick photos from your phone. They're resized before uploading (quick on mobile data) and appear for everyone straight away.</div>
        <div class="grid2"><label class="f"><span>Caption <span class="opt">· optional</span></span><input class="in" id="gal-cap" maxlength="140" placeholder="e.g. Opening ceremony"></label>
          <label class="f"><span>Tag <span class="opt">· optional</span></span><input class="in" id="gal-tag" list="gal-tags" maxlength="40" placeholder="e.g. Goals"></label></div>
        <datalist id="gal-tags">${GAL_TAGS().map(t => `<option>${esc(t)}</option>`).join('')}</datalist>
        <label class="btn green gal-pick ${uploading ? 'disabled' : ''}">${ic('upload')}${uploading ? `Uploading ${uploading.done} of ${uploading.total}…` : 'Choose photos'}<input type="file" id="gal-files" accept="image/*" multiple hidden ${uploading ? 'disabled' : ''}></label>
      </div>
      ${samples ? `<div class="sample-note">${ic('image', 'sm')}<span>${samples} sample picture${samples === 1 ? ' is' : 's are'} showing until you add your own.</span><button class="btn ghost sm" id="gal-nosamples">Remove samples</button></div>` : ''}
      <div class="section" style="margin-top:16px"><div class="section-head"><h2>Photos (${all.length})</h2></div>
        ${all.length ? `<div class="gal-admin">${all.map(ph => `<div class="ga-item">
          <button class="ga-img" data-photo="${ph.id}" aria-label="View">${ph.sample ? '<i class="ga-sample">Sample</i>' : ''}<img loading="lazy" src="${imgUrl(ph, true)}" alt=""></button>
          <input class="in" data-gcap="${ph.id}" value="${esc(ph.caption)}" placeholder="Caption" maxlength="140" aria-label="Caption">
          <div class="ga-row"><input class="in" data-gtag="${ph.id}" value="${esc(ph.tag)}" placeholder="Tag" list="gal-tags" maxlength="40" aria-label="Tag">
          <button class="btn ghost sm" data-gdel="${ph.id}" aria-label="Delete photo">${ic('x')}</button></div></div>`).join('')}</div>`
        : '<div class="card"><div class="empty">No photos yet.</div></div>'}</div>`;
  }
  // Resize on the phone: long side `max` px, JPEG
  async function shrink(file, max, q) {
    let src, w, h;
    try { src = await createImageBitmap(file); w = src.width; h = src.height; }
    catch { src = await new Promise((ok, bad) => { const im = new Image(); im.onload = () => ok(im); im.onerror = bad; im.src = URL.createObjectURL(file); }); w = src.naturalWidth; h = src.naturalHeight; }
    const sc = Math.min(1, max / Math.max(w, h)), cw = Math.round(w * sc), ch = Math.round(h * sc);
    const c = document.createElement('canvas'); c.width = cw; c.height = ch;
    c.getContext('2d').drawImage(src, 0, 0, cw, ch);
    return { data: c.toDataURL('image/jpeg', q), w: cw, h: ch };
  }
  function bindGallery() {
    const inp = document.getElementById('gal-files');
    if (inp) inp.onchange = async () => {
      const files = [...inp.files].filter(f => /^image\//.test(f.type) || /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name));
      if (!files.length) return;
      const caption = document.getElementById('gal-cap').value, tag = document.getElementById('gal-tag').value;
      uploading = { done: 0, total: files.length }; render();
      let ok = 0, bad = 0;
      for (const f of files) {
        try {
          const full = await shrink(f, 1600, 0.82), thumb = await shrink(f, 520, 0.74);
          const res = await fetch('/api/gallery/upload', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-admin-token': token }, body: JSON.stringify({ full: full.data, thumb: thumb.data, w: full.w, h: full.h, caption, tag }) });
          if (res.ok) ok++; else { bad++; toast((await res.json().catch(() => ({}))).error || 'Upload failed'); }
        } catch { bad++; }
        uploading.done++; render();
      }
      uploading = null; await fresh(); render();
      toast(bad ? `${ok} uploaded, ${bad} failed` : `${ok} photo${ok === 1 ? '' : 's'} added`);
    };
    const ns = document.getElementById('gal-nosamples');
    if (ns) ns.onclick = async () => { if (confirm('Remove all sample pictures?')) { await api('removeSamplePhotos'); toast('Sample pictures removed'); } };
    $app.querySelectorAll('[data-gcap]').forEach(i => i.onchange = () => api('updatePhoto', { id: i.dataset.gcap, caption: i.value }).then(() => toast('Caption saved')));
    $app.querySelectorAll('[data-gtag]').forEach(i => i.onchange = () => api('updatePhoto', { id: i.dataset.gtag, tag: i.value }).then(() => toast('Tag saved')));
    $app.querySelectorAll('[data-gdel]').forEach(b => b.onclick = async () => {
      if (!confirm('Delete this photo for everyone?')) return;
      const res = await fetch('/api/gallery/delete', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-admin-token': token }, body: JSON.stringify({ id: b.dataset.gdel }) });
      if (res.ok) { await fresh(); toast('Photo deleted'); } else toast('Could not delete');
    });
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
  const online = sc => sc.lastSeen && now() - sc.lastSeen < 75000;
  const seenLabel = sc => online(sc) ? 'Online' : sc.lastSeen ? `Seen ${ago(sc.lastSeen)}` : 'Not joined yet';
  const scoreUrl = () => `${location.origin}${location.pathname}#/score`;
  const activeFor = id => S.matches.filter(m => m.scorerId === id && m.status !== 'ft').sort(byKick);
  const needsAttention = () => (adminScorers || []).filter(sc => !sc.blocked && (sc.newDevice || (online(sc) && !activeFor(sc.id).length))).length;
  const lobbyMsg = () => `Hi! You're helping score *${S.tournament.name}*.\n\n1. Open: ${scoreUrl()}\n2. Type your name and phone number\n3. Wait in the lobby. I'll give you a match.${scorerGuide()}`;
  function scorerGuide() {
    const on = k => allowsFor(null, k);
    if (!PLAYER_ACTS.some(on)) return on('possession') ? '\n\nTap the team that has the ball to track possession.' : '';
    const lines = [];
    if (on('goal') || on('og')) lines.push("Goal = hold the team's GOAL button for 2 seconds");
    if (TILE_ACTS.some(on)) lines.push('Player action = hold the player for half a second');
    const d = [on('shot_off') && 'shot', on('save') && 'keeper: save'].filter(Boolean).join(', ');
    if (d) lines.push('Double-tap = ' + d);
    if (on('possession')) lines.push('Tap a team under "Who has the ball?" for possession');
    return '\n\n' + lines.join('\n');
  }
  let scorersTimer = null;
  function loadScorersSoon() { if (!scorersTimer) scorersTimer = setTimeout(() => { scorersTimer = null; loadScorers(); }, 300); }
  // keep online status fresh while the organiser is looking
  setInterval(() => { if (token && route().name === 'admin' && ['scorers', 'live'].includes(adminTab) && document.visibilityState === 'visible') loadScorers(); }, 15000);

  function adminScorersTab() {
    const list = (adminScorers || []).slice();
    const rank = sc => sc.blocked ? 4 : sc.newDevice ? 0 : online(sc) && !activeFor(sc.id).length ? 1 : activeFor(sc.id).length ? 2 : 3;
    list.sort((a, b) => rank(a) - rank(b) || (b.lastSeen || 0) - (a.lastSeen || 0));
    const open = S.matches.filter(m => m.status !== 'ft').sort((a, b) => (isLive(b) - isLive(a)) || byKick(a, b));
    const pitches = [...new Set(open.map(m => m.pitch).filter(Boolean))].sort();
    const giveOpts = sc => `<option value="">Give a match…</option>
      ${open.map(m => `<option value="${m.id}" ${m.scorerId === sc.id ? 'disabled' : ''}>${isLive(m) ? 'LIVE · ' : ''}${m.kickoff ? fmtTime(m.kickoff) + ' · ' : ''}${esc(team(m.home)?.name || m.homeLabel || 'TBD')} v ${esc(team(m.away)?.name || m.awayLabel || 'TBD')}${m.pitch ? ' · ' + esc(m.pitch) : ''}${m.scorerId && m.scorerId !== sc.id ? ` (${esc(scorerName(m.scorerId))})` : ''}</option>`).join('')}
      ${pitches.length ? `<optgroup label="Every unfinished match on…">${pitches.map(p => `<option value="pitch:${esc(p)}">${esc(p)}</option>`).join('')}</optgroup>` : ''}`;
    const badge = sc => sc.blocked ? '<span class="lb-badge dark">Blocked</span>' : sc.newDevice ? '<span class="lb-badge red">New phone</span>'
      : activeFor(sc.id).some(isLive) ? '<span class="lb-badge green">Scoring now</span>' : activeFor(sc.id).length ? '<span class="lb-badge">Has a match</span>'
      : online(sc) ? '<span class="lb-badge amber">Waiting for a match</span>' : '';
    return `<div class="card pad stack"><b>Scorer lobby</b>
        <div class="hint">Volunteers open the scorer link, type their <b>name and phone number</b> and wait here. Give each one a match when it's time — they can only score what you give them, and you can take it back any time.</div>
        <div class="link-box"><span>${esc(scoreUrl().replace(/^https?:\/\//, ''))}</span><button class="btn sec sm" id="copy-sclink">${ic('copy')}Copy</button>
          <a class="btn wa sm" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(lobbyMsg())}">${ic('chat')}Share</a></div>
        <div class="ctl-summary">${ic('sliders', 'sm')}<span>Default scoring: <b>${modeName(S.tournament.scoringMode)}</b>${(S.tournament.scoringMode || 'pro') === 'pro' ? ` · ${controlsOn().length === ALL_CONTROLS.length ? 'everything' : controlsOn().length + ' of ' + ALL_CONTROLS.length + ' controls'}` : ' · clock, goals, assists'}</span><button type="button" class="btn ghost sm" id="to-scset">Change</button></div></div>
      <div class="section" style="margin-top:16px"><div class="section-head"><h2>In the lobby (${list.filter(x => !x.blocked).length})</h2>
        ${list.length ? `<button class="btn ghost sm" id="kick-all">${ic('logout')}Log out all</button>` : ''}</div>
      ${list.map(sc => `<div class="card scorer-card ${sc.blocked ? 'blocked' : ''} ${sc.newDevice && !sc.blocked ? 'attn' : ''}">
        <div class="sc-top"><span class="presence ${online(sc) ? 'on' : ''}"></span><div class="grow"><b>${esc(sc.name)}</b>
            <div class="sm">${esc(sc.phone || '')} · ${seenLabel(sc)}</div></div>${badge(sc)}</div>
        ${sc.phone ? `<div class="sc-actions contact"><a class="btn sec sm" href="tel:${esc(sc.phone)}">${ic('phone')}Call</a><a class="btn wa sm" target="_blank" rel="noopener" href="https://wa.me/${esc(sc.phone.replace(/\D/g, ''))}">${ic('chat')}WhatsApp</a></div>` : ''}
        ${sc.newDevice && !sc.blocked ? `<div class="attn-box">${ic('alert', 'sm')}<span>${esc(sc.name.split(' ')[0])} joined again (new phone, or after being logged out). They can't score until you allow it.</span><button class="btn green sm" data-allow="${sc.id}">${ic('check')}Allow</button></div>` : ''}
        ${activeFor(sc.id).length ? `<div class="sc-matches">${activeFor(sc.id).map(m => `<span class="${isLive(m) ? 'live' : ''}">${isLive(m) ? '<i class="live-badge">LIVE</i>' : ''}${m.kickoff ? fmtTime(m.kickoff) + ' · ' : ''}${nameFor(m, 'home')} v ${nameFor(m, 'away')}${m.pitch ? ' · ' + esc(m.pitch) : ''}<i class="mode-tag ${modeOf(m)}">${modeName(modeOf(m))}</i><button data-unassign="${m.id}" aria-label="Take this match back">${ic('x')}</button></span>`).join('')}</div>` : ''}
        ${!sc.blocked ? `<div class="sc-assign give-row"><select class="in" data-give="${sc.id}">${giveOpts(sc)}</select>
          <select class="in give-mode" data-givemode="${sc.id}" aria-label="Scoring mode"><option value="">${modeName(S.tournament.scoringMode)} (default)</option><option value="pro">Professional</option><option value="lite">Lite</option></select></div>` : ''}
        <div class="sc-actions">
          <button class="btn sec sm" data-rename="${sc.id}">${ic('edit')}Rename</button>
          <button class="btn dark sm" data-kick="${sc.id}" ${sc.blocked ? 'disabled' : ''}>${ic('logout')}Kick out</button>
          <button class="btn ghost sm" data-block="${sc.id}">${ic('lock')}${sc.blocked ? 'Unblock' : 'Block'}</button>
          <button class="btn ghost sm" data-delsc="${sc.id}">${ic('x')}Remove</button>
        </div>
      </div>`).join('') || '<div class="card"><div class="empty">Nobody in the lobby yet. Share the scorer link above. Scoring is optional: you can also score from Live control.</div></div>'}</div>`;
  }

  function bindScorersTab() {
    const act = async (type, payload, msg) => { if (await api(type, payload).catch(() => null)) { await loadScorers(); if (msg) toast(msg); } };
    const ts = document.getElementById('to-scset');
    if (ts) ts.onclick = () => { adminTab = 'settings'; render(); document.getElementById('scorerctl')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
    const cp = document.getElementById('copy-sclink');
    if (cp) cp.onclick = async () => { try { await navigator.clipboard.writeText(scoreUrl()); toast('Scorer link copied'); } catch { toast(scoreUrl()); } };
    const ka = document.getElementById('kick-all');
    if (ka) ka.onclick = () => { if (confirm('Log out ALL scorers now? They can rejoin, but you must tap Allow before they score again.')) act('kickAllScorers', {}, 'All scorers logged out'); };
    const find = id => adminScorers.find(x => x.id === id);
    $app.querySelectorAll('[data-allow]').forEach(b => b.onclick = () => act('allowScorerDevice', { id: b.dataset.allow }, `${find(b.dataset.allow).name} can score now`));
    $app.querySelectorAll('[data-kick]').forEach(b => b.onclick = () => {
      const sc = find(b.dataset.kick);
      if (confirm(`Kick out ${sc.name}? Their next tap logs them out. If they rejoin, you'll need to tap Allow.`)) act('kickScorer', { id: sc.id }, `${sc.name} kicked out`);
    });
    $app.querySelectorAll('[data-block]').forEach(b => b.onclick = () => {
      const sc = find(b.dataset.block), block = !sc.blocked;
      if (!block || confirm(`Block ${sc.name}? They're logged out now and can't rejoin until you unblock.`)) act('blockScorer', { id: sc.id, blocked: block }, block ? `${sc.name} blocked` : `${sc.name} unblocked`);
    });
    $app.querySelectorAll('[data-rename]').forEach(b => b.onclick = () => {
      const sc = find(b.dataset.rename);
      const name = (prompt('Scorer name (required)', sc.name) ?? '').trim();
      if (!name) return toast('Name not changed — a name is required');
      if (name.length < 2) return toast('Name needs at least 2 letters');
      act('renameScorer', { id: sc.id, name }, 'Renamed');
    });
    $app.querySelectorAll('[data-delsc]').forEach(b => b.onclick = () => { if (confirm('Remove this scorer from the lobby? Their matches become unassigned.')) act('deleteScorer', { id: b.dataset.delsc }, 'Scorer removed'); });
    $app.querySelectorAll('[data-unassign]').forEach(b => b.onclick = () => { if (confirm('Take this match back? The scorer stops being able to score it straight away.')) act('assignScorer', { id: b.dataset.unassign, scorerId: '' }, 'Match taken back'); });
    $app.querySelectorAll('[data-give]').forEach(sel => sel.onchange = () => {
      const v = sel.value, sc = find(sel.dataset.give); if (!v) return;
      const mode = $app.querySelector(`[data-givemode="${sc.id}"]`)?.value || null;
      if (v.startsWith('pitch:')) return act('assignScorerPitch', { pitch: v.slice(6), scorerId: sc.id, mode }, `${sc.name} has every match on ${v.slice(6)}`);
      const m = S.matches.find(x => x.id === v);
      if (m.scorerId && m.scorerId !== sc.id && !confirm(`${scorerName(m.scorerId)} has this match. Give it to ${sc.name} instead?`)) { sel.value = ''; return; }
      act('assignScorer', { id: v, scorerId: sc.id, mode }, `Match given to ${sc.name} · ${modeName(mode || S.tournament.scoringMode)} scoring`);
    });
  }

  function assignScorerModal(mid) {
    const m = S.matches.find(x => x.id === mid);
    const list = (adminScorers || []).filter(sc => !sc.blocked).sort((a, b) => online(b) - online(a));
    openModal(`<h3>Sideline scorer</h3><div class="hint" style="margin:-8px 0 12px">${nameFor(m, 'home')} vs ${nameFor(m, 'away')} · ${fmtTime(m.kickoff)}${m.pitch ? ' · ' + esc(m.pitch) : ''}</div>
      ${list.length ? `<form id="asf" class="ref-list">${list.map(sc => `<label><input type="radio" name="sc" value="${sc.id}" ${m.scorerId === sc.id ? 'checked' : ''}><span class="presence ${online(sc) ? 'on' : ''}"></span> ${esc(sc.name)} <span class="opt">${seenLabel(sc)}${activeFor(sc.id).filter(x => x.id !== m.id).length ? ' · has another match' : ''}${sc.newDevice ? ' · needs Allow' : ''}</span></label>`).join('')}
        <label><input type="radio" name="sc" value="" ${!m.scorerId ? 'checked' : ''}> No scorer</label></form>
        <div class="sm-label" style="margin-top:12px">Scoring mode for this match</div>
        <div class="seg" id="as-mode">${[['', `Default (${modeName(S.tournament.scoringMode)})`], ['pro', 'Professional'], ['lite', 'Lite']].map(([v, l]) => `<button type="button" data-m="${v}" class="${(m.scoringMode || '') === v ? 'active' : ''}">${l}</button>`).join('')}</div>`
        : `<div class="hint">Nobody in the scorer lobby yet. Share the scorer link from the Scorers tab.</div>`}
      <div class="actions"><button class="btn ghost" data-close>Cancel</button>${list.length ? `<button class="btn green" id="as-save">Save</button>` : `<button class="btn green" id="as-go">Go to Scorers</button>`}</div>`);
    const sv = document.getElementById('as-save');
    document.querySelectorAll('#as-mode [data-m]').forEach(b => b.onclick = () => document.querySelectorAll('#as-mode [data-m]').forEach(x => x.classList.toggle('active', x === b)));
    if (sv) sv.onclick = async () => {
      const v = document.querySelector('#asf [name=sc]:checked')?.value || '';
      const mode = document.querySelector('#as-mode .active')?.dataset.m || null;
      await api('assignScorer', { id: mid, scorerId: v, mode }); await loadScorers(); closeModal(); toast('Scorer saved');
    };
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
          ${dot(team(m[e.side]))}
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
  // Volunteers join a lobby with name + phone, then score only the matches the organiser gives them.
  // The organiser (admin token) can open the pad for any match.
  let scorer = JSON.parse(localStorage.getItem('tl_scorer') || 'null'); // { token, id, name, newDevice }
  if (scorer && !scorer.token) scorer = null;
  const canScore = m => !!m && ((scorer && m.scorerId === scorer.id) || !!token);
  // ---- Offline scoring ------------------------------------------------------------
  // Every pad action goes through here. If there's no signal it is saved on the phone
  // (localStorage), shown straight away, and sent in order — with the real time it happened —
  // when the signal returns. Event ids are made on the phone, so a resend is never duplicated.
  let outbox = JSON.parse(localStorage.getItem('tl_outbox' + SUFFIX) || '[]');
  let flushing = false;
  const saveOutbox = () => localStorage.setItem('tl_outbox' + SUFFIX, JSON.stringify(outbox));
  const cid = () => (Date.now().toString(36) + Math.random().toString(36).slice(2, 10)).slice(0, 16);
  const withAgo = (type, payload, at) => {
    const ago = Math.max(0, Date.now() - at);
    if (type === 'addEvent') return { ...payload, event: { ...payload.event, ago } };
    if (type === 'setStatus' || type === 'setPossession') return { ...payload, ago };
    return payload;
  };
  async function send(type, payload) {
    const m = S.matches.find(x => x.id === payload.id);
    const useScorer = scorer && m && m.scorerId === scorer.id;
    const ctrl = new AbortController(); const timer = setTimeout(() => ctrl.abort(), 7000);
    try {
      const res = await fetch(useScorer ? '/api/scorer/action' : '/api/action', {
        method: 'POST', signal: ctrl.signal,
        headers: { 'Content-Type': 'application/json', [useScorer ? 'x-scorer-token' : 'x-admin-token']: useScorer ? scorer.token : token },
        body: JSON.stringify({ type, ...payload }),
      });
      const out = await res.json().catch(() => ({}));
      if (res.status >= 500 && !out.error) return { offline: true };
      return { res, out, useScorer };
    } catch { return { offline: true }; } // no signal / timed out
    finally { clearTimeout(timer); }
  }
  function handleFail(res, out, useScorer) {
    if (res.status === 401 && useScorer) { kickedOut(out.error); return; }
    if (res.status === 403 && useScorer && /allow this phone/.test(out.error || '')) { scorer.newDevice = true; saveScorer(); render(); }
    if (res.status !== 401) toast(out.error || 'Could not save');
  }
  // Show a queued action on this phone before the server has it.
  function applyLocal(type, p, at) {
    const m = S && S.matches.find(x => x.id === p.id); if (!m) return;
    if (type === 'addEvent') { if (!m.events.some(e => e.id === p.event.id)) m.events.push({ ...p.event, by: 'offline', at }); }
    else if (type === 'removeEvent') m.events = m.events.filter(e => e.id !== p.eventId);
    else if (type === 'setAssist') { const e = m.events.find(x => x.id === p.eventId); if (e) { e.assist = p.assist; e.assistId = p.assistId; } }
    else if (type === 'undoStatus') {
      if (m.status !== p.from || !(m.statusLog || []).length) return;
      const prev = m.statusLog.pop(); m.status = prev.status; m.clockStart = prev.clockStart; m.clockOffset = prev.clockOffset;
    }
    else if (type === 'setStatus') {
      if (m.status === p.status) return;
      m.statusLog = (m.statusLog || []).concat([{ status: m.status, clockStart: m.clockStart, clockOffset: m.clockOffset }]);
      m.status = p.status;
      if (p.status === '1h') { m.clockStart = at; m.clockOffset = 0; }
      else if (p.status === '2h') { m.clockStart = at; m.clockOffset = halfFor(m); }
      else m.clockStart = null;
      if (m.poss) { m.poss.side = null; m.poss.since = null; m.poss.stoppedAt = at; }
    } else if (type === 'setPossession' && m.poss) {
      if (m.poss.side && m.poss.since) m.poss[m.poss.side] += at - m.poss.since;
      const give = p.side && p.side !== m.poss.side;
      m.poss.side = give ? p.side : null; m.poss.since = give ? at : null; m.poss.stoppedAt = give ? null : at;
    }
  }
  function queue(type, payload) {
    const item = { type, payload, at: Date.now() };
    outbox.push(item); saveOutbox();
    applyLocal(type, payload, item.at);
    render();
    return { ok: true, queued: true, eventId: payload.eventId || payload.event?.id };
  }
  async function flushOutbox() {
    if (flushing || !outbox.length) return;
    flushing = true;
    let sent = 0, rejected = 0, stillOffline = false;
    try {
      while (outbox.length) {
        const it = outbox[0];
        const r = await send(it.type, withAgo(it.type, it.payload, it.at));
        if (r.offline) { stillOffline = true; break; }
        if (r.res.status === 401 && r.useScorer) { outbox = []; saveOutbox(); kickedOut(r.out.error); return; }
        if (!r.res.ok) { rejected++; if (r.res.status === 403 && /allow this phone/.test(r.out.error || '')) { scorer.newDevice = true; saveScorer(); break; } }
        else sent++;
        outbox.shift(); saveOutbox();
      }
    } finally { flushing = false; }
    if (!stillOffline && (sent || rejected)) {
      alertUser([30, 30, 30], 1);
      await fresh(); render(); // update first, so this message is the one that stays on screen
      toast(rejected ? `Back online · ${sent} sent, ${rejected} not accepted (the match changed while you had no signal)` : `Back online · ${sent} saved action${sent === 1 ? '' : 's'} sent`);
    }
  }
  window.addEventListener('online', () => flushOutbox());
  setInterval(() => { if (outbox.length) flushOutbox(); }, 4000);
  async function padApi(type, payload) {
    if (type === 'addEvent' && !payload.event.id) payload = { ...payload, event: { ...payload.event, id: cid() } };
    if (outbox.length || navigator.onLine === false) { flushOutbox(); return queue(type, payload); } // keep the order
    const r = await send(type, payload);
    if (r.offline) return queue(type, payload);
    if (!r.res.ok) { handleFail(r.res, r.out, r.useScorer); return null; } // failures are shown, never thrown
    fresh();
    return { ...r.out, eventId: r.out.eventId || payload.event?.id };
  }
  const saveScorer = () => localStorage.setItem('tl_scorer', JSON.stringify(scorer));
  function kickedOut(msg) {
    scorer = null; localStorage.removeItem('tl_scorer'); myMatches = null;
    buzz([80, 60, 80]);
    location.hash = '#/score';
    render();
    toast(msg || 'You were logged out by the organiser');
  }
  // Check the session (logged out? allowed yet?) and tell the organiser we're still here.
  let lastCheck = 0, checkQueued = null, elsewhere = 0;
  async function checkScorer(force) {
    if (!scorer || (!force && Date.now() - lastCheck < 15000)) return;
    const wait = 1500 - (Date.now() - lastCheck);
    if (wait > 0) { // just checked: run once more right after, so an update is never missed
      if (!checkQueued) checkQueued = setTimeout(() => { checkQueued = null; checkScorer(true); }, wait);
      return;
    }
    lastCheck = Date.now();
    try {
      const res = await fetch('/api/scorer/me', { headers: { 'x-scorer-token': scorer.token } });
      const out = await res.json().catch(() => ({}));
      if (res.status === 401) return kickedOut(out.error);
      // Shared lobby: a match given in the other tournament (Senior / U16)
      if (res.ok && out.matches) {
        const n = +out.matches[OTHER[TID].id] || 0, here = +out.matches[TID] || 0;
        const was = elsewhere; elsewhere = n;
        if (n > (was || 0)) { alertUser([60, 60, 60, 60, 120], 3); toast(`You've got a match in the ${OTHER[TID].label} tournament`); }
        // Nothing to score here but a match there: take them straight to it.
        if (n > 0 && here === 0 && route().name === 'score' && !route().id && !scorer.newDevice) { location.href = OTHER[TID].path + '#/score'; return; }
        if (n !== was) render();
      }
      if (res.ok && !!out.newDevice !== !!scorer.newDevice) {
        scorer.newDevice = !!out.newDevice; saveScorer();
        if (!scorer.newDevice) { alertUser([40, 40, 40], 2); toast('The organiser let you in. You can score now.'); }
        render();
      }
    } catch {}
  }
  setInterval(() => { if (scorer && route().name === 'score' && document.visibilityState === 'visible') checkScorer(true); }, 20000);
  // Tell the scorer when the organiser gives them a new match
  let myMatches = null;
  function noticeAssignments() {
    if (!scorer || !S) return;
    const now = S.matches.filter(m => m.scorerId === scorer.id && m.status !== 'ft').map(m => m.id);
    if (myMatches) {
      const added = now.filter(id => !myMatches.includes(id));
      if (added.length) {
        const m = S.matches.find(x => x.id === added[0]);
        alertUser([60, 60, 60, 60, 120], 3);
        toast(`You've got a match: ${team(m.home)?.name || m.homeLabel || 'TBD'} v ${team(m.away)?.name || m.awayLabel || 'TBD'}`);
      }
      const removed = myMatches.filter(id => !now.includes(id) && S.matches.find(x => x.id === id)?.status !== 'ft');
      if (removed.length) { alertUser([200], 1); toast('The organiser took a match back'); }
    }
    myMatches = now;
  }
  // ---- Feedback ---------------------------------------------------------------------
  // Android: real vibration. iPhone: Safari doesn't let websites vibrate, so taps get a light
  // haptic tick (iOS 18 switch-control trick, only works straight from a tap). Important alerts
  // also beep and flash the screen so they're noticed on every phone.
  const canVibrate = typeof navigator.vibrate === 'function';
  let hapticEl = null;
  function iosHaptic() {
    try {
      if (!hapticEl) {
        hapticEl = document.createElement('label'); hapticEl.setAttribute('aria-hidden', 'true');
        hapticEl.style.cssText = 'position:fixed;left:0;bottom:0;width:1px;height:1px;overflow:hidden;opacity:0.01;pointer-events:none;z-index:-1';
        const i = document.createElement('input'); i.type = 'checkbox'; i.setAttribute('switch', ''); i.tabIndex = -1;
        hapticEl.appendChild(i); document.body.appendChild(hapticEl);
      }
      hapticEl.click();
    } catch {}
  }
  const buzz = ms => { try { if (canVibrate) navigator.vibrate(ms); else iosHaptic(); } catch {} };
  let audioCtx = null;
  const soundOn = () => localStorage.getItem('tl_sound') !== 'off';
  function unlockAudio() { // browsers only allow sound after the first tap
    try {
      if (!audioCtx) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; audioCtx = new AC(); }
      if (audioCtx.state === 'suspended') audioCtx.resume();
    } catch {}
  }
  document.addEventListener('pointerdown', unlockAudio, { passive: true });
  function beep(times = 2) {
    if (!audioCtx || !soundOn()) return;
    try {
      const t0 = audioCtx.currentTime;
      for (let i = 0; i < times; i++) {
        const o = audioCtx.createOscillator(), g = audioCtx.createGain(), t = t0 + i * 0.22;
        o.type = 'sine'; o.frequency.value = 880 + i * 220;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
        o.connect(g).connect(audioCtx.destination); o.start(t); o.stop(t + 0.18);
      }
    } catch {}
  }
  function alertUser(pattern, beeps = 2) {
    buzz(pattern); beep(beeps);
    document.body.classList.remove('alert-flash'); void document.body.offsetWidth; document.body.classList.add('alert-flash');
    setTimeout(() => document.body.classList.remove('alert-flash'), 1300);
  }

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
    if (!scorer && !token) return viewJoin();
    if (!id) return viewLobby();
    const m = S.matches.find(x => x.id === id);
    if (!canScore(m)) return `<div class="card pad stack" style="max-width:420px;margin:30px auto;text-align:center"><b>This match isn't assigned to you</b><div class="hint">Ask the organiser to give you this match.</div><a class="btn sec" href="#/score">Back to the lobby</a></div>`;
    return viewPad(m);
  }

  function viewJoin() {
    const me = JSON.parse(localStorage.getItem('tl_scorer_me') || '{}');
    return `<div class="pin-wrap">
      <div class="logo" style="width:52px;height:52px;border-radius:15px;margin:0 auto">${ic('pad')}</div>
      <h2>Scorer lobby</h2><p class="hint">Helping score <b>${esc(S.tournament.name)}</b>? Enter your name and number. The organiser will give you a match.</p>
      <form id="joinf" class="stack join-form" novalidate>
        <label class="f">Your name<input class="in" name="name" value="${esc(me.name || '')}" autocomplete="name" maxlength="60" placeholder="e.g. Rahul Thomas"></label>
        <label class="f">Phone / WhatsApp<input class="in" name="phone" type="tel" inputmode="tel" value="${esc(me.phone || '')}" autocomplete="tel" placeholder="+973 3xxx xxxx"></label>
        <button class="btn green reg-submit" id="join-btn">${ic('arrow')}Join the lobby</button>
      </form>
      <p class="hint" style="margin-top:12px">Only the organiser sees your number.</p>
      <a href="#/" class="back-link" style="justify-content:center;width:100%">${ic('back', 'sm')}Back to site</a></div>`;
  }

  function offlineBar() {
    if (!outbox.length) return '';
    return `<div class="offline-bar">${ic('upload', 'sm')}<span><b>No signal</b> · ${outbox.length} action${outbox.length === 1 ? '' : 's'} saved on this phone. They send automatically when signal returns. Keep scoring.</span></div>`;
  }
  function lobbyCard(m, mine) {
    const started = isLive(m) || played(m);
    return `<${mine ? `a href="#/score/${m.id}"` : 'div'} class="card sc-match ${mine ? 'mine' : ''} ${isLive(m) ? 'is-live' : ''}">
      <div class="hdr"><span>${esc(stageLabel(m))}${m.pitch ? ' · ' + esc(m.pitch) : ''}</span>${statusHtml(m) || `<span class="sched">${fmtTime(m.kickoff)}</span>`}</div>
      <div class="row"><span class="side">${sideName(m, 'home')}</span><b>${started ? goals(m, 'home') : ''}</b></div>
      <div class="row"><span class="side">${sideName(m, 'away')}</span><b>${started ? goals(m, 'away') : ''}</b></div>
      ${mine && m.status !== 'ft' ? `<div class="mode-line"><span class="mode-tag ${modeOf(m)}">${modeName(modeOf(m))} scoring</span>${modeOf(m) === 'lite' ? 'Clock, goals and assists' : ''}</div>` : ''}
      ${mine ? `<span class="btn green score-go">${ic('pad')}${m.status === 'ft' ? 'Open' : isLive(m) ? 'Score this match' : 'Open score pad'}</span>` : ''}
    </${mine ? 'a' : 'div'}>`;
  }
  function viewLobby() {
    const asScorer = !!scorer;
    const mine = asScorer ? S.matches.filter(m => m.scorerId === scorer.id && m.status !== 'ft').sort((a, b) => (isLive(b) - isLive(a)) || byKick(a, b))
      : S.matches.filter(m => m.status !== 'ft').sort((a, b) => (isLive(b) - isLive(a)) || byKick(a, b)).slice(0, 8);
    const done = asScorer ? S.matches.filter(m => m.scorerId === scorer.id && m.status === 'ft') : [];
    const live = S.matches.filter(m => isLive(m) && !mine.includes(m)).sort(byKick);
    const next = S.matches.filter(m => m.status === 'scheduled' && !mine.includes(m)).sort(byKick).slice(0, 6);
    return `<div class="admin-head"><h2>${asScorer ? 'Hi ' + esc(scorer.name.split(' ')[0]) : 'Score pad'}</h2>
        <div style="display:flex;gap:6px"><button class="btn ghost sm" id="sound-tog" aria-label="Alert sound">${ic(soundOn() ? 'radio' : 'x')}<span>${soundOn() ? 'Sound on' : 'Sound off'}</span></button>
        ${asScorer ? `<button class="btn ghost sm" id="sc-logout">${ic('logout')}<span class="lbl">Leave lobby</span></button>` : `<a class="btn ghost sm" href="#/admin">${ic('back')}<span class="lbl">Organiser</span></a>`}</div></div>
      ${offlineBar()}
      ${asScorer && elsewhere ? `<a class="other-link" href="${OTHER[TID].path}#/score"><span class="ol-tag">${OTHER[TID].label}</span><span class="ol-txt"><b>You have ${elsewhere === 1 ? 'a match' : elsewhere + ' matches'} in the ${OTHER[TID].label} tournament</b><small>Tap to open it</small></span>${ic('arrow')}</a>` : ''}
      ${asScorer && scorer.newDevice ? `<div class="warn">${ic('lock')}<div><b>Waiting for the organiser to allow this phone.</b><br>Ask them to tap <b>Allow</b> next to your name. This screen updates by itself.</div></div>` : ''}
      <div class="section"><div class="section-head"><h2>${asScorer ? 'Your match' : 'Open a match to score'}</h2></div>
        ${mine.map(m => lobbyCard(m, true)).join('') || `<div class="card waiting"><span class="wait-dot"></span><div><b>Waiting for a match</b><div class="hint">Keep this screen open. When the organiser gives you a match it appears here and your phone buzzes.</div></div></div>`}</div>
      ${live.length ? `<div class="section"><div class="section-head"><h2><span class="live-badge">LIVE</span> Happening now</h2></div>${live.map(m => lobbyCard(m, !asScorer)).join('')}</div>` : ''}
      ${asScorer && next.length ? `<div class="section"><div class="section-head"><h2>Up next</h2></div>${next.map(m => lobbyCard(m, false)).join('')}</div>` : ''}
      ${done.length ? `<div class="section"><div class="section-head"><h2>Matches you scored</h2></div>${done.map(m => lobbyCard(m, true)).join('')}</div>` : ''}`;
  }

  // On the pad a scorer gets only the controls the organiser allows; the organiser gets everything.
  const ruleAllows = k => !(k === 'offside' && S.tournament.offsides === false); // tournament rules beat everything
  // The match's scoring mode shapes the pad for everyone on it (organiser included):
  // Lite = clock + GOAL only. In Professional, scorers get what Scorer settings allow; the organiser gets everything.
  const padCan = (m, k) => !(scorer && m.scorerId === scorer.id && !token && lockedForScorers(m)) && ruleAllows(k) && (modeOf(m) === 'lite' ? LITE.includes(k) : ((scorer && m.scorerId === scorer.id) ? orgAllows(k) : true));
  const PLAYER_ACTS = ['goal', 'og', 'shot_off', 'shot_on', 'save', 'interception', 'tackle', 'foul', 'yellow', 'red'];
  const TILE_ACTS = ['shot_off', 'shot_on', 'save', 'interception', 'tackle', 'foul', 'yellow', 'red']; // goals go through the team GOAL button
  // Lock notice on the pad (scorer: locked / time left to fix mistakes; organiser: lock control)
  let lockTimer = null;
  function lockNote(m) {
    if (m.status !== 'ft') return '';
    const left = lockLeft(m), locked = lockedForScorers(m);
    clearTimeout(lockTimer); if (left > 0) lockTimer = setTimeout(scheduleRender, left + 800); // flip to locked on time
    const mmss = ms => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
    if (token) return `<div class="lock-note ${locked ? 'on' : ''}">${ic('lock', 'sm')}<span>${locked ? '<b>Locked for scorers.</b> You can still edit as organiser.' : left ? `<b>Locks for scorers in ${mmss(left)}.</b>` : '<b>Unlocked:</b> the scorer can change this match.'}</span>
      <button class="btn sm ${locked ? 'ghost' : 'dark'}" data-padlock="${locked ? '' : '1'}">${locked ? 'Unlock' : 'Lock now'}</button></div>`;
    if (locked) return `<div class="lock-note on">${ic('lock', 'sm')}<span><b>Match finished and locked.</b> Only the organiser can change it now.</span></div>`;
    return left ? `<div class="lock-note">${ic('clock', 'sm')}<span><b>Full time.</b> You have ${mmss(left)} to fix any mistake, then this match locks.</span></div>` : '';
  }
  function viewPad(m) {
    const can = k => padCan(m, k);
    const anyPlayer = TILE_ACTS.some(can);
    const anyGoal = can('goal') || can('og');
    const next = { scheduled: ['1h', 'play', 'Kick off', 'green'], '1h': periodsFor(m) === 1 ? ['ft', 'flag', 'Full time', 'dark'] : ['ht', 'pause', 'Half time', 'dark'], ht: ['2h', 'play', 'Start 2nd half', 'green'], '2h': ['ft', 'flag', 'Full time', 'dark'], ft: null }[m.status];
    const pp = possPct(m);
    const col = side => {
      const t = team(m[side]); const ps = padPlayers(m, side);
      const tile = p => `<button class="ptile ${p.gk ? 'gk' : ''} ${p.bench ? 'bench' : ''}" data-side="${side}" data-pid="${p.id}" data-name="${esc(p.name)}" data-gk="${p.gk ? 1 : ''}">
          <span class="no" style="${badgeStyle(t?.color || '#888')}">${esc(numOr(p))}</span><span class="pn3">${esc(shortName(p.name, m[side]) || p.name)}${p.gk ? '<i>GK</i>' : ''}${capTag(p)}</span></button>`;
      const starters = ps.filter(p => !p.bench), bench = ps.filter(p => p.bench);
      return `<div class="pcol">
        <div class="pcol-head">${dot(t)}<span>${t ? esc(t.name) : esc(m[side + 'Label'] || side)}</span></div>
        ${can('goal') || can('og') ? `<button class="goal-hold" data-goalhold="${side}" style="${cvars(t?.color || '#0d6142')}" aria-label="Hold 2 seconds for a ${t ? esc(t.name) : ''} goal"><span class="gh-fill"></span><span class="gh-txt">${ic('ball')}<b>GOAL</b><small>hold 2 s</small></span></button>` : ''}
        ${anyPlayer ? `${starters.map(tile).join('')}
        ${bench.length ? `<div class="bench-lbl">Bench</div>${bench.map(tile).join('')}` : ''}
        <button class="ptile anon" data-side="${side}" data-pid="" data-name="" data-gk=""><span class="no">?</span><span class="pn3">${ps.length ? 'Other player' : 'Team (no squad)'}</span></button>` : ''}
        ${can('corner') || can('offside') ? `<div class="team-acts">${can('corner') ? `<button class="btn sec sm" data-tact="corner|${side}">${ic('flag')}Corner</button>` : ''}${can('offside') ? `<button class="btn sec sm" data-tact="offside|${side}">${ic('flag')}Offside</button>` : ''}</div>` : ''}
      </div>`;
    };
    const recent = m.events.slice().sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, 6);
    const live = m.status === '1h' || m.status === '2h';
    return `<div class="pad">
      ${offlineBar()}
      ${lockNote(m)}
      ${scorer && m.scorerId === scorer.id && scorer.newDevice ? `<div class="warn">${ic('lock')}<div><b>Waiting for the organiser to allow this phone.</b> You can't score until they tap Allow.</div></div>` : ''}
      <div class="pad-top">
        <a href="#/score" class="pad-back" aria-label="Back to lobby">${ic('back')}</a>
        <div class="pad-meta"><span class="mode-tag ${modeOf(m)}">${modeName(modeOf(m))}</span>${token && !(scorer && m.scorerId === scorer.id) ? `<button class="pad-switch" data-padmode="${modeOf(m) === 'lite' ? 'pro' : 'lite'}">Switch to ${modeOf(m) === 'lite' ? 'Professional' : 'Lite'}</button>` : ''} ${esc(stageLabel(m))}${m.pitch ? ' · ' + esc(m.pitch) : ''}</div>
        <div class="pad-status">${statusHtml(m) || `<span class="sched">${fmtTime(m.kickoff)}</span>`}</div>
      </div>
      <div class="pad-score"><span class="t">${nameFor(m, 'home')}</span><b>${goals(m, 'home')} – ${goals(m, 'away')}</b><span class="t">${nameFor(m, 'away')}</span></div>
      ${!can('clock') ? (m.status === 'ft' && lockedForScorers(m) ? '' : `<div class="hint pad-note">${ic('clock', 'sm')}${m.status === 'scheduled' ? 'Waiting for the organiser to start the match' : 'The organiser controls the match clock'}</div>`)
        : next ? (['ht', 'ft'].includes(next[0])
            ? `<button class="status-hold ${next[0]}" data-statushold="${next[0]}"><span class="gh-fill"></span><span class="gh-txt">${ic(next[1])}<b>${next[2]}</b><small>hold 3 s</small></span></button>`
            : `<button class="btn ${next[3]} status-main" data-pstatus="${next[0]}">${ic(next[1])}${next[2]}</button>`)
          : `<div class="hint" style="text-align:center;margin:8px 0">Full time. You can still fix events below.</div>`}
      ${can('clock') && canUndoStatus(m) ? `<button class="btn ghost undo-status" data-undostatus="${m.status}">${ic('reset')}${UNDO_LABEL[m.status]}</button>` : ''}
      ${can('possession') ? `<div class="poss ${live ? '' : 'off'}">
        <div class="poss-lbl"><span>Who has the ball?</span><span data-poss>${pp ? `${pp.home}% – ${pp.away}%` : ''}</span></div>
        <div class="poss-btns">${['home', 'away'].map(sd => `<button data-pside="${sd}" class="${m.poss?.side === sd ? 'on' : ''}" style="${cvars(team(m[sd])?.color || '#0d6142')}" ${live ? '' : 'disabled'}>${team(m[sd]) ? esc(team(m[sd]).name) : sd}</button>`).join('')}</div>
      </div>` : ''}
      ${anyPlayer || anyGoal ? `<div class="gesture-help">${gestureHelp(m).map(([g, t]) => `<span><b>${g}</b> ${t}</span>`).join('')}</div>` : ''}
      ${anyPlayer || anyGoal || can('corner') || can('offside') ? `${m.status === 'scheduled' ? `<div class="prekick">${ic('lock', 'sm')}<span>${can('clock') ? 'Tap <b>Kick off</b> to start recording. Players unlock when the match starts.' : 'Players unlock when the organiser kicks off the match.'}</span></div>` : ''}<div class="pcols ${m.status === 'scheduled' ? 'locked' : ''}" id="pcols">${col('home')}${col('away')}</div>` : '<div id="pcols"></div>'}
      <div class="section" style="margin-top:18px"><div class="section-head"><h2>Recent</h2>${m.events.length > 6 ? `<span class="hint">${m.events.length} total</span>` : ''}</div>
        <div class="card">${recent.map(e => `<div class="ev-item">${dot(team(m[e.side]))}
          <div class="grow"><b>${esc(EV_LABEL[e.type])}</b>${e.player ? ' · ' + esc(e.player) : ''}${e.assist ? ` <span class="opt">(assist ${esc(shortName(e.assist))})</span>` : ''}<div class="sm">${e.minute != null ? e.minute + "'" : ''}</div></div>
          ${can(e.type) ? `<button class="btn ghost sm" data-undo-ev="${e.id}" aria-label="Delete">${ic('x')}</button>` : ''}</div>`).join('') || `<div class="empty">Nothing yet.${anyPlayer ? ' Tap a player to start.' : ''}</div>`}</div></div>
    </div>`;
  }

  const UNDO_LABEL = { ht: 'Undo half time', '2h': 'Undo 2nd half start', ft: 'Undo full time' };
  const canUndoStatus = m => ['ht', '2h', 'ft'].includes(m.status) && (m.statusLog || []).length && m.statusLog[m.statusLog.length - 1].status !== 'scheduled';
  function gestureHelp(m) {
    const can = k => padCan(m, k), out = [];
    if (can('goal') || can('og')) out.push(['Hold GOAL 2 s', 'goal']);
    if (TILE_ACTS.some(can)) out.push(['Hold a player ½ s', 'shot, save, foul, card…']);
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

  // Match minute on this phone right now (so a goal saved offline keeps its real minute)
  function minuteNow(m) {
    if (!m || !m.clockStart) return m && m.status === 'ht' ? halfFor(m) : '';
    return m.clockOffset + Math.floor((now() - m.clockStart) / 60000) + 1;
  }
  async function record(mid, side, type, tile, extra = {}) {
    const name = tile?.dataset.name || '';
    const m = S.matches.find(x => x.id === mid);
    const out = await padApi('addEvent', { id: mid, event: { type, side, player: name, playerId: tile?.dataset.pid || '', minute: minuteNow(m), ...extra } });
    if (!out) return null;
    buzz(type === 'goal' ? [30, 40, 30] : 15);
    undoToast(`${EV_LABEL[type]}${name ? ' · ' + shortName(name) : ''}`, () => padApi('removeEvent', { id: mid, eventId: out.eventId }));
    return out.eventId;
  }

  // GOAL for a team: who scored? (or own goal → which opponent?) → who assisted?
  const who = (name, pid) => ({ dataset: { name: name || '', pid: pid || '' } });
  function playerGrid(m, side, attr, exclude) {
    const ps = padPlayers(m, side).filter(p => p.id !== exclude);
    const col = team(m[side])?.color || '#888';
    return `<div class="assist-grid">${ps.filter(p => !p.bench).concat(ps.filter(p => p.bench)).map(p => `<button class="btn sec" ${attr}="${p.id}" data-pname="${esc(p.name)}"><span class="no sm" style="${badgeStyle(col)}">${esc(numOr(p))}</span>${esc(shortName(p.name, m[side]))}</button>`).join('')}</div>`;
  }
  function goalPicker(mid, side) {
    const m = S.matches.find(x => x.id === mid), opp = other(side);
    const tName = team(m[side])?.name || m[side + 'Label'] || 'Team';
    openModal(`<h3>Goal — ${esc(tName)}</h3>
      ${padCan(m, 'goal') ? `<div class="hint" style="margin:-8px 0 10px">Who scored?</div>${playerGrid(m, side, 'data-scorer')}
        <button class="btn ghost" data-scorer="" data-pname="" style="width:100%;margin-top:8px">Not sure who scored</button>` : ''}
      ${padCan(m, 'og') ? `<button class="btn dark" id="og-btn" style="width:100%;margin-top:10px">Own goal by ${esc(team(m[opp])?.name || 'the other team')}</button>` : ''}
      <div class="actions"><button class="btn ghost" data-close style="flex:1">Cancel — no goal</button></div>`);
    document.querySelectorAll('[data-scorer]').forEach(b => b.onclick = async () => {
      closeModal();
      const eventId = await record(mid, side, 'goal', who(b.dataset.pname, b.dataset.scorer));
      if (eventId) assistPicker(mid, side, eventId, b.dataset.scorer, b.dataset.pname);
    });
    const og = document.getElementById('og-btn');
    if (og) og.onclick = () => {
      openModal(`<h3>Own goal</h3><div class="hint" style="margin:-8px 0 10px">Which ${esc(team(m[opp])?.name || 'opponent')} player put it in their own net? The goal counts for ${esc(tName)}.</div>
        ${playerGrid(m, opp, 'data-ogby')}
        <button class="btn ghost" data-ogby="" data-pname="" style="width:100%;margin-top:8px">Not sure who</button>
        <div class="actions"><button class="btn ghost" data-close style="flex:1">Cancel — no goal</button></div>`);
      document.querySelectorAll('[data-ogby]').forEach(b => b.onclick = () => { closeModal(); record(mid, side, 'og', who(b.dataset.pname, b.dataset.ogby)); });
    };
  }
  function assistPicker(mid, side, eventId, scorerPid, scorerName) {
    const m = S.matches.find(x => x.id === mid);
    if (!padCan(m, 'assist') || !padPlayers(m, side).filter(p => p.id !== scorerPid).length) return;
    openModal(`<h3>Goal${scorerName ? ' — ' + esc(shortName(scorerName, m[side])) : ''}</h3><div class="hint" style="margin:-8px 0 12px">Who assisted?</div>
      ${playerGrid(m, side, 'data-ast', scorerPid)}
      <div class="actions"><button class="btn dark" data-close style="flex:1">No assist</button></div>`);
    document.querySelectorAll('[data-ast]').forEach(b => b.onclick = async () => {
      closeModal();
      if (await padApi('setAssist', { id: mid, eventId, assist: b.dataset.pname, assistId: b.dataset.ast })) toast('Assist · ' + shortName(b.dataset.pname, m[side]));
    });
  }

  function actionSheet(mid, tile) {
    const gk = !!tile.dataset.gk, side = tile.dataset.side;
    const m = S.matches.find(x => x.id === mid);
    const acts = [
      ['shot_off', 'miss', 'Shot (missed)'], ['shot_on', 'target', 'Shot on target'],
      ['save', 'shield', 'Save', gk ? 'hl' : ''], ['interception', 'swap', 'Interception'], ['tackle', 'boot', 'Tackle'],
      ['foul', 'whistle', 'Foul'], ['yellow', null, 'Yellow card'], ['red', null, 'Red card'],
    ];
    if (gk) acts.unshift(acts.splice(2, 1)[0]);
    const shown = acts.filter(([t]) => padCan(m, t));
    if (!shown.length) { if (padCan(m, 'goal')) toast('To record a goal, hold the GOAL button for 2 seconds'); return; }
    openModal(`<div class="sheet-head"><span class="no" style="${badgeStyle(team(m[side])?.color || '#888')}">${esc(tile.querySelector('.no')?.textContent || '')}</span>
        <div><h3 style="margin:0">${esc(tile.dataset.name || 'Other player')}</h3><div class="hint">${esc(team(m[side])?.name || '')}</div></div></div>
      <div class="act-grid">${shown.map(([t, i, l, c = '']) => `<button class="act ${c}" data-act="${t}">${i ? ic(i) : `<span class="card-${t === 'yellow' ? 'y' : 'r'} big"></span>`}<span>${l}</span></button>`).join('')}</div>
      <div class="actions"><button class="btn ghost" data-close style="flex:1">Cancel</button></div>`);
    document.querySelectorAll('[data-act]').forEach(b => b.onclick = async () => {
      const t = b.dataset.act;
      closeModal();
      record(mid, side, t, tile);
    });
  }

  function bindScore(id) {
    checkScorer();
    const jf = document.getElementById('joinf');
    if (jf) jf.onsubmit = async e => {
      e.preventDefault();
      const name = jf.elements.namedItem('name').value.trim(), phone = jf.elements.namedItem('phone').value.trim();
      jf.querySelectorAll('.err').forEach(x => x.classList.remove('err'));
      if (name.length < 2) { jf.elements.namedItem('name').classList.add('err'); jf.elements.namedItem('name').focus(); return toast('Enter your name'); }
      if (phone.replace(/\D/g, '').length < 7) { jf.elements.namedItem('phone').classList.add('err'); jf.elements.namedItem('phone').focus(); return toast('Enter your phone number'); }
      const btn = document.getElementById('join-btn'); btn.disabled = true; btn.textContent = 'Joining…';
      try {
        const res = await fetch('/api/scorer/join', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, phone }) });
        const out = await res.json().catch(() => ({}));
        if (!res.ok) { toast(out.error || 'Could not join'); btn.disabled = false; btn.innerHTML = ic('arrow') + 'Join the lobby'; return; }
        localStorage.setItem('tl_scorer_me', JSON.stringify({ name, phone }));
        scorer = { token: out.token, ...out.scorer, newDevice: false }; saveScorer();
        myMatches = null; lastCheck = 0; await checkScorer(true); noticeAssignments();
        toast('You\'re in the lobby, ' + scorer.name.split(' ')[0]);
        render();
      } catch { toast('No connection. Try again.'); btn.disabled = false; btn.innerHTML = ic('arrow') + 'Join the lobby'; }
    };
    const stg = document.getElementById('sound-tog');
    if (stg) stg.onclick = () => { localStorage.setItem('tl_sound', soundOn() ? 'off' : 'on'); unlockAudio(); if (soundOn()) { beep(1); buzz(30); } render(); };
    const lo = document.getElementById('sc-logout');
    if (lo) lo.onclick = () => { if (!confirm('Leave the scorer lobby? You can rejoin, but the organiser may need to allow you again.')) return; scorer = null; myMatches = null; localStorage.removeItem('tl_scorer'); render(); };
    if (!id) return;
    const m = S.matches.find(x => x.id === id);
    if (!canScore(m)) return;
    const st = document.querySelector('[data-pstatus]');
    if (st) st.onclick = () => { buzz(20); padApi('setStatus', { id, status: st.dataset.pstatus }); };
    // Half time / Full time: hold 3 s (no accidental whistle), then Undo is offered
    const sh = document.querySelector('[data-statushold]');
    if (sh) {
      let timer = null, started = 0, done = false;
      const label = { ht: 'Half time', ft: 'Full time' }[sh.dataset.statushold];
      const stop = hint => { if (!timer) return; clearTimeout(timer); timer = null; sh.classList.remove('holding'); holdEnd(); if (hint && Date.now() - started > 120) toast(`Keep holding for 3 seconds to set ${label}`); };
      sh.addEventListener('contextmenu', e => e.preventDefault());
      sh.addEventListener('pointerdown', e => {
        e.preventDefault(); done = false; started = Date.now(); sh.classList.add('holding'); buzz(10); holdStart();
        timer = setTimeout(async () => {
          timer = null; done = true; sh.classList.remove('holding'); buzz([40, 30, 40]); holdEnd();
          const to = sh.dataset.statushold;
          if (await padApi('setStatus', { id, status: to })) undoToast(label, () => padApi('undoStatus', { id, from: to }));
        }, 3000);
      });
      sh.addEventListener('pointerup', () => { if (done) buzz(20); stop(true); }); // iPhone: haptic only works on a touch
      sh.addEventListener('pointerleave', () => stop(false));
      sh.addEventListener('pointercancel', () => stop(false));
    }
    const us = document.querySelector('[data-undostatus]');
    if (us) us.onclick = () => { buzz(20); padApi('undoStatus', { id, from: us.dataset.undostatus }).then(o => o && toast(`${UNDO_LABEL[us.dataset.undostatus].replace('Undo ', '')} undone`)); };
    const pl = document.querySelector('[data-padlock]');
    if (pl) pl.onclick = async () => { const lock = !!pl.dataset.padlock; if (!lock && !confirm('Unlock this match? Its scorer can change it again until you lock it.')) return; await api('setMatchLock', { id, locked: lock }); toast(lock ? 'Locked for scorers' : 'Unlocked for scorers'); };
    const pm = document.querySelector('[data-padmode]');
    if (pm) pm.onclick = async () => { await api('setMatchMode', { id, mode: pm.dataset.padmode }); toast(`This match: ${modeName(pm.dataset.padmode)} scoring`); };
    document.querySelectorAll('[data-pside]').forEach(b => b.onclick = () => { padApi('setPossession', { id, side: b.dataset.pside }); buzz(10); });
    const notStarted = () => { if (S.matches.find(x => x.id === id)?.status !== 'scheduled') return false; buzz([60, 40, 60]); toast('Kick off the match first'); return true; };
    document.querySelectorAll('[data-tact]').forEach(b => b.onclick = () => { if (notStarted()) return; const [t, sd] = b.dataset.tact.split('|'); record(id, sd, t, null); });
    document.querySelectorAll('[data-undo-ev]').forEach(b => b.onclick = () => padApi('removeEvent', { id, eventId: b.dataset.undoEv }).then(o => o && toast('Deleted')));

    // GOAL: hold the team's GOAL button for 2 seconds (a quick tap does nothing, so no accidental goals)
    document.querySelectorAll('[data-goalhold]').forEach(btn => {
      let timer = null, started = 0;
      const stop = (showHint) => {
        if (!timer) return;
        clearTimeout(timer); timer = null; btn.classList.remove('holding'); holdEnd();
        if (showHint && Date.now() - started > 120) toast('Keep holding GOAL for 2 seconds');
      };
      btn.addEventListener('contextmenu', e => e.preventDefault());
      btn.addEventListener('pointerdown', e => {
        e.preventDefault();
        if (notStarted()) return;
        started = Date.now(); btn.classList.add('holding'); buzz(10); holdStart();
        timer = setTimeout(() => { timer = null; btn.classList.remove('holding'); buzz([40, 30, 40]); goalPicker(id, btn.dataset.goalhold); holdEnd(); }, 2000);
      });
      btn.addEventListener('pointerup', () => { if (!timer && Date.now() - started >= 2000) buzz(20); stop(true); }); // iPhone: haptic on the touch
      btn.addEventListener('pointerleave', () => stop(false));
      btn.addEventListener('pointercancel', () => stop(false));
    });

    // Player actions: press and hold a player for half a second (a quick tap does nothing → no accidents)
    const pad = document.getElementById('pcols');
    if (!pad) return;
    let press = null;
    const clear = () => { if (press) { clearTimeout(press.timer); press.tile.classList.remove('holding'); } press = null; holdEnd(); };
    pad.addEventListener('contextmenu', e => { if (e.target.closest('.ptile')) e.preventDefault(); });
    pad.addEventListener('pointerdown', e => {
      const tile = e.target.closest('.ptile'); if (!tile) return;
      if (notStarted()) return;
      clear();
      tile.classList.add('holding'); holdStart();
      press = { tile, x: e.clientX, y: e.clientY, fired: false, at: Date.now(), timer: setTimeout(() => {
        if (!press) return;
        press.fired = true; tile.classList.remove('holding'); tile.classList.add('fired'); setTimeout(() => tile.classList.remove('fired'), 400);
        buzz(15); actionSheet(id, tile); holdEnd();
      }, 500) };
    });
    pad.addEventListener('pointermove', e => { if (press && !press.fired && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 12) clear(); }); // scrolling, not pressing
    pad.addEventListener('pointercancel', clear);
    pad.addEventListener('pointerup', () => {
      if (!press) return;
      const quick = !press.fired && Date.now() - press.at < 500;
      clear();
      if (quick) toast('Hold the player for half a second');
    });
  }

  // Possession reminder: ball in play but nobody has it for 20 s → buzz + note.
  // "Game hasn't restarted yet" snoozes it for 10 s, then it comes back if still unassigned.
  const possSnooze = {};
  let possAlertFor = null;
  const possAlertEl = () => {
    let el = document.getElementById('poss-alert');
    if (!el) { el = document.createElement('div'); el.id = 'poss-alert'; el.className = 'poss-alert hidden'; el.setAttribute('role', 'alertdialog'); document.body.appendChild(el); }
    return el;
  };
  const hidePossAlert = () => { possAlertEl().classList.add('hidden'); possAlertFor = null; };
  setInterval(() => {
    const r = route();
    const m = S && r.name === 'score' && r.id ? S.matches.find(x => x.id === r.id) : null;
    const live = m && (m.status === '1h' || m.status === '2h');
    const blocked = m && scorer && m.scorerId === scorer.id && scorer.newDevice;
    if (!m || !live || blocked || !canScore(m) || !padCan(m, 'possession') || m.poss?.side) { if (possAlertFor) hidePossAlert(); return; }
    const idle = now() - (m.poss?.stoppedAt || m.clockStart || now());
    const modalOpen = !document.getElementById('modal').classList.contains('hidden');
    if (modalOpen) { if (possAlertFor) hidePossAlert(); return; } // don't cover a menu the scorer is using
    if (idle < 20000 || Date.now() < (possSnooze[m.id] || 0) || possAlertFor === m.id) return;
    possAlertFor = m.id;
    const el = possAlertEl();
    const btn = sd => `<button class="pa-team" data-pa-side="${sd}" style="${cvars(team(m[sd])?.color || '#0d6142')}">${esc(team(m[sd])?.name || sd)}</button>`;
    el.innerHTML = `<div class="pa-box"><div class="pa-head">${ic('alert')}<div><b>Possession to be assigned</b><span>Nobody has had the ball for ${Math.round(idle / 1000)} s. Who has it now?</span></div></div>
      <div class="pa-btns">${btn('home')}${btn('away')}</div>
      <button class="btn ghost" id="pa-dismiss">Game hasn't restarted yet</button></div>`;
    el.classList.remove('hidden');
    alertUser([200, 100, 200], 3);
    el.querySelectorAll('[data-pa-side]').forEach(b => b.onclick = () => { hidePossAlert(); padApi('setPossession', { id: m.id, side: b.dataset.paSide }); });
    el.querySelector('#pa-dismiss').onclick = () => { possSnooze[m.id] = Date.now() + 10000; hidePossAlert(); };
  }, 1000);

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
    $app.querySelectorAll('[data-photo]').forEach(b => b.onclick = () => openLightbox(b.dataset.photo));
    $app.querySelectorAll('[data-galf]').forEach(b => b.onclick = () => { galFilter = b.dataset.galf; render(); });
    bindReel();
    $app.querySelectorAll('[data-more]').forEach(b => b.onclick = () => openMoreList(b.dataset.more));
    if (r.name !== 'admin') return;
    $app.querySelectorAll('[data-psort]').forEach(b => b.onclick = () => { pSort = b.dataset.psort; render(); });
    const psd = document.getElementById('ps-download'); if (psd) psd.onclick = downloadPlayerStats;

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
    document.getElementById('logout').onclick = () => { token = ''; adminScorers = null; localStorage.removeItem('tl_admin'); render(); };
    on('[data-atab]', el => { adminTab = el.dataset.atab; render(); if (adminTab === 'scorers') loadScorers(); });
    on('[data-goal]', el => { const [id, s] = el.dataset.goal.split('|'); eventForm(id, s, 'goal'); });
    on('[data-card]', el => { const [id, s] = el.dataset.card.split('|'); eventForm(id, s, 'card'); });
    on('[data-rmev]', el => { const [id, eventId] = el.dataset.rmev.split('|'); api('removeEvent', { id, eventId }); });
    on('[data-status]', el => { const [id, status] = el.dataset.status.split('|'); api('setStatus', { id, status }).then(() => toast(status === 'ft' ? 'Full time' : 'Updated')); });
    on('[data-undo]', el => { if (confirm('Reset this match to "not started"? All its goals, cards and stats are deleted everywhere (tables, top scorers, stats).')) api('setStatus', { id: el.dataset.undo, status: 'scheduled' }); });
    on('[data-quick]', el => {
      const m = S.matches.find(x => x.id === el.dataset.quick);
      openModal(`<h3>Set score</h3><form id="qs" class="stack"><div class="grid2">
        <label class="f">${nameFor(m, 'home')}<input class="in" type="number" min="0" name="home" value="${goals(m, 'home')}"></label>
        <label class="f">${nameFor(m, 'away')}<input class="in" type="number" min="0" name="away" value="${goals(m, 'away')}"></label></div>
        ${m.status === 'scheduled' ? '<div class="hint">This match hasn\'t kicked off. To enter a final result directly, keep <b>Mark as full time</b> ticked.</div>' : ''}
        <label style="display:flex;gap:8px;align-items:center;font-size:14px"><input type="checkbox" name="ft" ${m.status === 'ft' || m.status === 'scheduled' ? 'checked' : ''}> Mark as full time</label>
        <div class="actions"><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn green">Save</button></div></form>`);
      document.getElementById('qs').onsubmit = async e => {
        e.preventDefault();
        const f = new FormData(e.target);
        if (m.status === 'scheduled' && !f.get('ft')) return toast('Kick off the match first, or tick Full time');
        if (f.get('ft') && m.status !== 'ft') await api('setStatus', { id: m.id, status: 'ft' }); // full time first, so the score is accepted
        await api('setScore', { id: m.id, home: f.get('home'), away: f.get('away') });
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
    on('[data-undostat]', el => { const [id, from] = el.dataset.undostat.split('|'); api('undoStatus', { id, from }).then(() => toast('Undone')); });
    on('[data-lock]', async el => {
      const lock = !el.dataset.on;
      if (!lock && !confirm('Unlock this match? Its scorer can change it again until you lock it.')) return;
      await api('setMatchLock', { id: el.dataset.lock, locked: lock }); toast(lock ? 'Match locked for scorers' : 'Match unlocked for scorers');
    });
    on('[data-showstats]', async el => {
      const show = !el.dataset.on;
      await api('setShowStats', { id: el.dataset.showstats, show });
      toast(show ? 'Match stats are visible to the public' : 'Match stats hidden from the public (goals and assists still show)');
    });
    on('[data-events]', el => eventsModal(el.dataset.events));
    bindScorersTab();
    bindGallery();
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
    $app.querySelectorAll('[data-fxkick]').forEach(inp => inp.onchange = async () => {
      await api('updateMatch', { match: { id: inp.dataset.fxkick, kickoff: inp.value ? new Date(inp.value).toISOString() : '' } }); toast('Time saved');
    });
    $app.querySelectorAll('[data-fxpitch]').forEach(inp => inp.onchange = async () => { await api('updateMatch', { match: { id: inp.dataset.fxpitch, pitch: inp.value.trim() } }); toast('Pitch saved'); });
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
    // Team logos: shrunk on the phone (max 256 px, PNG keeps transparent backgrounds), then uploaded.
    $app.querySelectorAll('[data-logo]').forEach(inp => inp.onchange = async () => {
      const f = inp.files[0]; if (!f) return;
      toast('Uploading logo…');
      try {
        let src; try { src = await createImageBitmap(f); } catch { src = await new Promise((ok, bad) => { const im = new Image(); im.onload = () => ok(im); im.onerror = bad; im.src = URL.createObjectURL(f); }); }
        const w = src.width || src.naturalWidth, h = src.height || src.naturalHeight, sc = Math.min(1, 256 / Math.max(w, h));
        const c = document.createElement('canvas'); c.width = Math.round(w * sc); c.height = Math.round(h * sc);
        c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
        let data = c.toDataURL('image/png');
        if (data.length > 700000) { const c2 = document.createElement('canvas'); c2.width = c.width; c2.height = c.height; const x = c2.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c2.width, c2.height); x.drawImage(c, 0, 0); data = c2.toDataURL('image/jpeg', 0.9); }
        const res = await fetch('/api/team/logo', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-admin-token': token }, body: JSON.stringify({ id: inp.dataset.logo, data }) });
        const out = await res.json().catch(() => ({}));
        if (!res.ok) return toast(out.error || 'Logo upload failed');
        await fresh(); toast('Logo saved');
      } catch { toast('Could not read that image. Try a PNG or JPG.'); }
    });
    on('[data-logodel]', async el => {
      if (!confirm('Remove this logo? The team colour is used instead.')) return;
      const res = await fetch('/api/team/logo', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-admin-token': token }, body: JSON.stringify({ id: el.dataset.logodel, remove: true }) });
      if (res.ok) { await fresh(); toast('Logo removed'); } else toast('Could not remove logo');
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

    $app.querySelectorAll('[data-defmode]').forEach(b => b.onclick = async () => { await api('setScoringMode', { mode: b.dataset.defmode }); toast(`Default scoring mode: ${modeName(b.dataset.defmode)}`); });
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
    const fm = document.getElementById('fmt');
    if (fm) {
      fm.querySelectorAll('input[name=format]').forEach(r => r.onchange = () => fm.querySelectorAll('.fmt-opt').forEach(l => l.classList.toggle('on', l.contains(r) && r.checked)));
      fm.onsubmit = async e => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(fm));
        const opt = FORMAT_OPTS.find(o => o[0] === f.format);
        if (!opt) return toast('Pick a format first');
        if (!confirm(`Build "${opt[1]}" for ${HERE}?\n\nThis replaces all ${S.matches.length} existing fixtures of this tournament.`)) return;
        try { const out = await api('buildFormat', { format: f.format, legs: +f.legs, pitches: +f.pitches, interval: +f.interval, start: f.start ? new Date(f.start).toISOString() : '' }); toast(`${out.matches} fixtures built · ${opt[1]}`); } catch {}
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

  // first load: show this phone's newest saved copy straight away (works with no signal),
  // then anything older that arrives is ignored
  try { const saved = JSON.parse(localStorage.getItem('tl_last_state' + SUFFIX) || 'null'); if (saved && saved.tournament) applyState({ ...saved, __local: true }); } catch {}
  fetchState('?fresh=' + Date.now());
  // offline support: the app opens even with no signal (see sw.js)
  if ('serviceWorker' in navigator && location.protocol === 'https:' || location.hostname === 'localhost') navigator.serviceWorker?.register('/sw.js').catch(() => {});
})();

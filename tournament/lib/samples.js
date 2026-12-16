/**
 * Sample gallery pictures, drawn as SVG on the server in the tournament's own team colours.
 * They stand in until the organiser uploads real photos (Admin › Gallery › Remove sample photos).
 */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SKIN = ['#8d5524', '#c68642', '#e0ac69', '#f1c27d', '#6b4226', '#a0673c'];

// A footballer: head, shirt (team colour + number), shorts, legs. pose: stand | run | jump | dive
function player(x, y, s, color, num, pose = 'stand', skin = 0, flip = false) {
  const sk = SKIN[skin % SKIN.length];
  const dark = '#1b1b1b';
  const legs = {
    stand: `<path d="M-9 40 L-11 78 M9 40 L11 78" stroke="${sk}" stroke-width="9" stroke-linecap="round"/>`,
    run: `<path d="M-8 40 L-26 74 M8 40 L20 60 L34 76" stroke="${sk}" stroke-width="9" stroke-linecap="round" fill="none"/>`,
    jump: `<path d="M-8 40 L-20 66 L-10 82 M8 40 L22 64 L14 82" stroke="${sk}" stroke-width="9" stroke-linecap="round" fill="none"/>`,
    dive: `<path d="M-8 40 L-30 52 M8 40 L-24 66" stroke="${sk}" stroke-width="9" stroke-linecap="round" fill="none"/>`,
  }[pose];
  const arms = {
    stand: `<path d="M-20 -2 L-26 32 M20 -2 L26 32" stroke="${sk}" stroke-width="8" stroke-linecap="round"/>`,
    run: `<path d="M-20 0 L-34 22 M20 0 L32 -16" stroke="${sk}" stroke-width="8" stroke-linecap="round"/>`,
    jump: `<path d="M-20 -4 L-34 -40 M20 -4 L34 -40" stroke="${sk}" stroke-width="8" stroke-linecap="round"/>`,
    dive: `<path d="M-18 -4 L-6 -46 M18 -4 L40 -36" stroke="${sk}" stroke-width="8" stroke-linecap="round"/>`,
  }[pose];
  const rot = pose === 'dive' ? ' rotate(-58)' : '';
  return `<g transform="translate(${x} ${y}) scale(${flip ? -s : s} ${s})${rot}">
    ${arms}${legs}
    <path d="M-22 -6 Q-22 -14 -12 -16 L12 -16 Q22 -14 22 -6 L19 34 L-19 34 Z" fill="${color}"/>
    <rect x="-19" y="26" width="38" height="16" rx="4" fill="${dark}"/>
    <text x="0" y="16" font-family="Arial, sans-serif" font-size="20" font-weight="800" text-anchor="middle" fill="#fff" ${flip ? 'transform="scale(-1 1)"' : ''}>${esc(num)}</text>
    <circle cx="0" cy="-30" r="13" fill="${sk}"/>
    <path d="M-13 -34 Q0 -48 13 -34 Q4 -40 -13 -34 Z" fill="#111"/>
  </g>`;
}
const ball = (x, y, r = 12) => `<g transform="translate(${x} ${y})"><circle r="${r}" fill="#fff" stroke="#222" stroke-width="1.5"/><path d="M0 ${-r * 0.45} L${r * 0.43} ${-r * 0.14} L${r * 0.27} ${r * 0.37} L${-r * 0.27} ${r * 0.37} L${-r * 0.43} ${-r * 0.14} Z" fill="#222"/></g>`;
function pitch(W, H, top, c1 = '#2f8f4e', c2 = '#2a8247') {
  let stripes = '';
  for (let i = 0; i < 10; i++) {
    const y0 = top + (H - top) * (i / 10), y1 = top + (H - top) * ((i + 1) / 10);
    stripes += `<rect x="0" y="${y0}" width="${W}" height="${y1 - y0 + 1}" fill="${i % 2 ? c1 : c2}"/>`;
  }
  return stripes;
}
const label = (W, H) => `<g opacity=".85"><rect x="${W - 196}" y="${H - 50}" width="176" height="32" rx="16" fill="rgba(0,0,0,.45)"/><text x="${W - 108}" y="${H - 28}" font-family="Arial, sans-serif" font-size="15" font-weight="700" text-anchor="middle" fill="#fff" letter-spacing="1.5">SAMPLE PHOTO</text></g>`;
function crowd(W, y0, rows, seed = 1) {
  let out = '', k = seed;
  const cols = ['#e53935', '#1e88e5', '#fdd835', '#ffffff', '#43a047', '#fb8c00', '#8e24aa', '#263238'];
  for (let r = 0; r < rows; r++) for (let x = (r % 2) * 14; x < W; x += 28) {
    k = (k * 9301 + 49297) % 233280;
    const c = cols[k % cols.length], y = y0 + r * 26 + (k % 7);
    out += `<circle cx="${x}" cy="${y}" r="10" fill="${SKIN[k % SKIN.length]}" opacity=".95"/><rect x="${x - 12}" y="${y + 9}" width="24" height="18" rx="6" fill="${c}"/>`;
  }
  return out;
}

function sampleSvg(n, state) {
  const teams = (state && state.teams && state.teams.length ? state.teams : [{ name: 'Red Lions', color: '#e53935' }, { name: 'Golden Bulls', color: '#f9a825' }]);
  const A = teams[0], B = teams[1] || teams[0];
  const ca = A.color || '#e53935', cb = B.color || '#1e88e5';
  const tname = esc(state?.tournament?.name || 'Tournament');
  const W = 1200, H = (n === 3 || n === 6) ? 1500 : 800;
  let body = '';
  switch (n) {
    case 1: // Opening kick-off under the lights
      body = `<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#050b1a"/><stop offset="1" stop-color="#0f2a3d"/></linearGradient>
        <radialGradient id="lt" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fffbe6" stop-opacity=".95"/><stop offset="1" stop-color="#fffbe6" stop-opacity="0"/></radialGradient></defs>
        <rect width="${W}" height="${H}" fill="url(#sky)"/>
        ${[150, 1050].map(x => `<rect x="${x - 6}" y="70" width="12" height="260" fill="#555"/><circle cx="${x}" cy="70" r="150" fill="url(#lt)"/><rect x="${x - 40}" y="56" width="80" height="26" rx="4" fill="#fffde7"/>`).join('')}
        ${crowd(W, 290, 3, 7)}
        ${pitch(W, H, 380)}
        <ellipse cx="600" cy="560" rx="200" ry="60" fill="none" stroke="#fff" stroke-width="5" opacity=".8"/><line x1="0" y1="560" x2="${W}" y2="560" stroke="#fff" stroke-width="5" opacity=".8"/>
        ${player(520, 500, 1.6, ca, '9', 'run', 1)}${player(690, 495, 1.6, cb, '10', 'stand', 3, true)}${ball(600, 640, 16)}
        <ellipse cx="600" cy="660" rx="300" ry="30" fill="#000" opacity=".15"/>`;
      break;
    case 2: // Goal celebration
      body = `<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7cc4ff"/><stop offset="1" stop-color="#d9f0ff"/></linearGradient></defs>
        <rect width="${W}" height="${H}" fill="url(#sky)"/>${crowd(W, 170, 4, 3)}${pitch(W, H, 300)}
        <g stroke="#fff" stroke-width="3" opacity=".9"><rect x="760" y="250" width="380" height="230" fill="rgba(255,255,255,.08)"/>
        ${Array.from({ length: 14 }, (_, i) => `<line x1="${760 + i * 28}" y1="250" x2="${760 + i * 28}" y2="480"/>`).join('')}${Array.from({ length: 9 }, (_, i) => `<line x1="760" y1="${250 + i * 28}" x2="1140" y2="${250 + i * 28}"/>`).join('')}</g>
        <rect x="752" y="242" width="396" height="12" fill="#fff"/><rect x="752" y="242" width="12" height="250" fill="#fff"/>${ball(1040, 440, 18)}
        ${player(420, 470, 2.1, ca, '7', 'jump', 0)}${player(250, 520, 1.7, ca, '11', 'run', 2)}${player(580, 540, 1.6, ca, '4', 'run', 4, true)}
        ${Array.from({ length: 40 }, (_, i) => `<rect x="${(i * 97) % W}" y="${(i * 53) % 300}" width="10" height="16" fill="${[ca, '#fff', cb, '#ffd54f'][i % 4]}" transform="rotate(${i * 37} ${(i * 97) % W} ${(i * 53) % 300})"/>`).join('')}`;
      break;
    case 3: // Team line-up (portrait)
      body = `<defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bfe3ff"/><stop offset=".45" stop-color="#e8f6ff"/></linearGradient></defs>
        <rect width="${W}" height="${H}" fill="url(#bg)"/>${pitch(W, H, 640)}
        <rect x="150" y="120" width="900" height="150" rx="20" fill="${ca}"/><text x="600" y="215" font-family="Arial, sans-serif" font-size="70" font-weight="900" text-anchor="middle" fill="#fff">${esc(A.name)}</text>
        ${[0, 1, 2, 3].map(i => player(270 + i * 220, 620, 2.2, ca, String(i + 2), 'stand', i)).join('')}
        ${[0, 1, 2].map(i => player(380 + i * 220, 900, 2.5, ca, String(i * 3 + 7), 'stand', i + 3)).join('')}
        <text x="600" y="1320" font-family="Arial, sans-serif" font-size="40" font-weight="700" text-anchor="middle" fill="#fff" opacity=".9">${tname}</text>`;
      break;
    case 4: // Trophy
      body = `<defs><radialGradient id="spot" cx=".5" cy=".35" r=".7"><stop offset="0" stop-color="#1f6b49"/><stop offset="1" stop-color="#04241a"/></radialGradient>
        <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff3b0"/><stop offset=".45" stop-color="#e0b84a"/><stop offset="1" stop-color="#8a6417"/></linearGradient></defs>
        <rect width="${W}" height="${H}" fill="url(#spot)"/>
        <ellipse cx="600" cy="690" rx="260" ry="40" fill="#000" opacity=".35"/>
        <path d="M470 160 L730 160 Q735 330 640 390 L640 470 L700 520 L700 560 L500 560 L500 520 L560 470 L560 390 Q465 330 470 160 Z" fill="url(#gold)"/>
        <path d="M470 190 Q380 200 400 280 Q420 340 500 340" fill="none" stroke="url(#gold)" stroke-width="22"/><path d="M730 190 Q820 200 800 280 Q780 340 700 340" fill="none" stroke="url(#gold)" stroke-width="22"/>
        <rect x="450" y="560" width="300" height="110" rx="10" fill="#3b2a12"/><rect x="480" y="590" width="240" height="40" rx="6" fill="url(#gold)"/>
        <text x="600" y="760" font-family="Arial, sans-serif" font-size="52" font-weight="900" text-anchor="middle" fill="#ffe082" letter-spacing="8">CHAMPIONS</text>
        ${Array.from({ length: 24 }, (_, i) => `<circle cx="${100 + (i * 173) % 1000}" cy="${60 + (i * 89) % 380}" r="${2 + i % 3}" fill="#fff8e1" opacity=".7"/>`).join('')}`;
      break;
    case 5: // Fans
      body = `<rect width="${W}" height="${H}" fill="#1d2b3a"/>${crowd(W, 40, 26, 11)}
        <path d="M80 640 L380 560 L380 640 Z" fill="${ca}"/><path d="M820 560 L1120 640 L820 640 Z" fill="${cb}"/>
        <rect x="0" y="640" width="${W}" height="160" fill="#2f8f4e"/><rect x="0" y="640" width="${W}" height="14" fill="#fff" opacity=".85"/>
        <rect x="380" y="560" width="440" height="80" rx="10" fill="#fff"/><text x="600" y="615" font-family="Arial, sans-serif" font-size="44" font-weight="900" text-anchor="middle" fill="${ca}">COME ON!</text>`;
      break;
    case 6: // Coin toss (portrait)
      body = `<defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9ad0f5"/><stop offset=".4" stop-color="#d7eefc"/></linearGradient></defs>
        <rect width="${W}" height="${H}" fill="url(#bg)"/>${pitch(W, H, 560)}
        <ellipse cx="600" cy="1200" rx="330" ry="90" fill="none" stroke="#fff" stroke-width="8" opacity=".8"/>
        ${player(330, 900, 3, ca, 'C', 'stand', 0)}${player(870, 900, 3, cb, 'C', 'stand', 3, true)}${player(600, 860, 3, '#111', '', 'stand', 5)}
        <circle cx="600" cy="560" r="46" fill="#ffd54f" stroke="#b8860b" stroke-width="8"/><path d="M570 520 L630 600" stroke="#fff" stroke-width="6" opacity=".7"/>`;
      break;
    case 7: // Golden hour
      body = `<defs><linearGradient id="sun" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3b1d5e"/><stop offset=".5" stop-color="#f2784b"/><stop offset="1" stop-color="#ffcf6b"/></linearGradient></defs>
        <rect width="${W}" height="${H}" fill="url(#sun)"/><circle cx="600" cy="470" r="120" fill="#ffe8a3" opacity=".95"/>
        <rect x="0" y="500" width="${W}" height="300" fill="#2b3a1e"/>
        ${[[200, 'run'], [430, 'stand'], [760, 'run'], [990, 'jump']].map(([x, p], i) => player(x, 470, 1.6, '#111', '', p, 4, i % 2 === 1).replace(/fill="#[0-9a-f]{6}"/gi, 'fill="#120d08"').replace(/stroke="#[0-9a-f]{6}"/gi, 'stroke="#120d08"')).join('')}
        ${ball(640, 555, 13).replace(/#fff/g, '#120d08')}`;
      break;
    default: // 8: Penalty
      body = `<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b1a2e"/><stop offset="1" stop-color="#1d3b5a"/></linearGradient></defs>
        <rect width="${W}" height="${H}" fill="url(#sky)"/>${crowd(W, 120, 5, 5)}${pitch(W, H, 330)}
        <g stroke="#fff" stroke-width="3" opacity=".9">${Array.from({ length: 22 }, (_, i) => `<line x1="${200 + i * 38}" y1="200" x2="${200 + i * 38}" y2="480"/>`).join('')}${Array.from({ length: 9 }, (_, i) => `<line x1="200" y1="${200 + i * 35}" x2="1000" y2="${200 + i * 35}"/>`).join('')}</g>
        <rect x="190" y="190" width="820" height="16" fill="#fff"/><rect x="190" y="190" width="16" height="300" fill="#fff"/><rect x="994" y="190" width="16" height="300" fill="#fff"/>
        ${player(720, 360, 2, cb, '1', 'dive', 2)}${ball(360, 300, 20)}
        <path d="M600 720 Q480 520 360 300" fill="none" stroke="#fff" stroke-width="4" stroke-dasharray="10 14" opacity=".6"/>
        <ellipse cx="600" cy="720" rx="20" ry="8" fill="#fff"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${body}${label(W, H)}</svg>`;
}

module.exports = { sampleSvg };

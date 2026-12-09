/* ===== 2.60: emblems and calling cards. An emblem is a small badge shown next to a rider's name (leaderboard, friends, profile card); a
   calling card is a wide banner with art (profile card, Combat Record). Every rider has the first of each; the rest unlock by goals
   (never bought), checked here on the honor system like XP. The pick is kept per rider name (PROG.em, PROG.cc, saved as q.em, q.cc) and
   goes out in presence (em, cc), to the friends hub and from there to the leaderboard. Only add to the END of EMB and CARD: their
   positions are what travels. Bots have none. ===== */
const SVGNS = 'http://www.w3.org/2000/svg';
/* goal: [stat, need, text]. The stats are in lookStats. */
const EMB = [
  ['recruit', 'Recruit', 'hex', 'M7 14l5-4 5 4M7 18.5l5-4 5 4', '#19e6ff', '#bfeaf5', null],
  ['spark', 'Spark', 'circle', 'M13 3L6.5 13h5l-1 8 7-11.5h-5z', '#ffd23f', '#fff3b0', ['k', 100, 'Derez 100 riders or bots']],
  [
    'blade',
    'Light Blade',
    'diamond',
    'M15 4.5l4.5-1-1 4.5-8 8-3.5-3.5zM6.5 14l3.5 3.5M4.5 19.5l3-3',
    '#57ff7a',
    '#d9ffe1',
    ['k', 1000, 'Derez 1,000 riders or bots']
  ],
  [
    'reaper',
    'Grid Reaper',
    'oct',
    'M7 11.5a5 5 0 1 1 10 0v3h-2v3H9v-3H7zM10 11.5h.01M14 11.5h.01',
    '#ff2e63',
    '#ffd0dc',
    ['k', 10000, 'Derez 10,000 riders or bots']
  ],
  [
    'first',
    'First Contact',
    'circle',
    'M12 5v3M12 16v3M5 12h3M16 12h3M15.5 12a3.5 3.5 0 1 1-7 0a3.5 3.5 0 1 1 7 0',
    '#8fdcf0',
    '#e6fbff',
    ['hk', 10, 'Derez 10 real riders']
  ],
  [
    'hunter',
    'Hunter',
    'shield',
    'M12 4v4M12 16v4M4 12h4M16 12h4M17 12a5 5 0 1 1-10 0a5 5 0 1 1 10 0',
    '#ff7a18',
    '#ffd9b8',
    ['hk', 100, 'Derez 100 real riders']
  ],
  [
    'apex',
    'Apex',
    'shield',
    'M12 4.5l7.5 13H4.5zM12 11a1.6 1.6 0 1 0 .01 0',
    '#ff2e63',
    '#ffc2d1',
    ['hk', 1000, 'Derez 1,000 real riders']
  ],
  [
    'victor',
    'Victor',
    'circle',
    'M8 18c-3-3-3-8 0-11M16 18c3-3 3-8 0-11M8 10.5l-2.2-1M8 14.5H5.8M16 10.5l2.2-1M16 14.5h2.2M12 9v6',
    '#ffd23f',
    '#fff1b8',
    ['rw', 10, 'Win 10 Public Arena matches']
  ],
  [
    'crown',
    'Arena King',
    'hex',
    'M4.5 17l1.8-9 4 4 1.7-6 1.7 6 4-4 1.8 9z',
    '#ffbe3b',
    '#fff0c2',
    ['rw', 100, 'Win 100 Public Arena matches']
  ],
  [
    'breaker',
    'Circuit Breaker',
    'oct',
    'M8 8h8v8H8zM12 4v4M12 16v4M4 12h4M16 12h4M10.5 10.5l3 3',
    '#ff9b6a',
    '#ffe0d1',
    ['ch', 1, 'Beat Claude on Hard']
  ],
  [
    'neural',
    'Neural Override',
    'hex',
    'M6 6h.01M18 6h.01M12 12h.01M6 18h.01M18 18h.01M6 6l6 6 6-6M6 18l6-6 6 6',
    '#b88cff',
    '#ecdfff',
    ['ch', 25, 'Beat Claude on Hard 25 times']
  ],
  [
    'flame',
    'On Fire',
    'diamond',
    'M12 3.5c3 4 5 6 5 10a5 5 0 0 1-10 0c0-3 2-4 2-7 1 2 2 3 3 3 0-2 0-4 0-6z',
    '#ff7a18',
    '#ffe2b0',
    ['bs', 15, 'Get a 15-derez streak in one ride']
  ],
  [
    'sun',
    'Daily Grinder',
    'circle',
    'M15.5 12a3.5 3.5 0 1 1-7 0a3.5 3.5 0 1 1 7 0M12 3.5v2M12 18.5v2M3.5 12h2M18.5 12h2M6 6l1.4 1.4M16.6 16.6L18 18M6 18l1.4-1.4M16.6 7.4L18 6',
    '#ffd23f',
    '#fff6cc',
    ['ds', 7, 'Finish a daily challenge 7 days in a row']
  ],
  [
    'iron',
    'Ironclad',
    'shield',
    'M12 4.5l6.5 2.8v4.7c0 3.8-2.8 6.6-6.5 7.5-3.7-.9-6.5-3.7-6.5-7.5V7.3zM9.2 12l2 2 3.8-3.8',
    '#c8d6e5',
    '#ffffff',
    ['ds', 30, 'Finish a daily challenge 30 days in a row']
  ],
  [
    'champ',
    'Champion',
    'hex',
    'M8.5 4.5h7v4.5a3.5 3.5 0 0 1-7 0zM8.5 5.5H6v1.2A2.6 2.6 0 0 0 8.5 9.3M15.5 5.5H18v1.2a2.6 2.6 0 0 1-2.5 2.6M12 12.5v4M9 19.5h6',
    '#ffd23f',
    '#fff1b8',
    ['tw', 1, 'Win a tournament']
  ],
  [
    'star',
    'Rising Star',
    'circle',
    'M12 4.5l2.2 4.6 5 .6-3.7 3.4 1 5-4.5-2.5-4.5 2.5 1-5-3.7-3.4 5-.6z',
    '#19e6ff',
    '#d6f9ff',
    ['lv', 25, 'Reach level 25']
  ],
  [
    'gem',
    'Diamond',
    'diamond',
    'M7.5 6h9l3 4.5-7.5 9-7.5-9zM4.5 10.5h15M10 6l2 4.5 2-4.5',
    '#8fe9ff',
    '#ffffff',
    ['lv', 80, 'Reach level 80']
  ],
  [
    'eye',
    'Grid God',
    'oct',
    'M12 5.5l7.5 13h-15zM12 12.2a1.8 1.8 0 1 0 .01 0M12 2.5v1.2M5 5.5l1 1M19 5.5l-1 1',
    '#ffbe3b',
    '#fffbe6',
    ['lv', 100, 'Reach level 100']
  ],
  [
    'ops',
    'Operator',
    'shield',
    'M10 7h8M10 12h8M10 17h8M5 7l1 1 2-2M5 12l1 1 2-2M5 17l1 1 2-2',
    '#57ff7a',
    '#e2ffe8',
    ['cd', 25, 'Finish 25 challenges']
  ],
  [
    'glass',
    'Survivor',
    'hex',
    'M7.5 4.5h9M7.5 19.5h9M8.5 4.5c0 4.5 7 4.5 7 7.5s-7 3-7 7.5M15.5 4.5c0 4.5-7 4.5-7 7.5s7 3 7 7.5',
    '#8fdcf0',
    '#e6fbff',
    ['life', 600, 'Stay alive 10 minutes in one ride']
  ]
];
/* the shapes emblems sit in, in a 48 by 48 box */
const EMBF = {
  hex: 'M24 3l18 10.5v21L24 45 6 34.5v-21z',
  shield: 'M24 4l17 6v12c0 11-7.5 19-17 22C14.5 41 7 33 7 22V10z',
  circle: 'M24 4a20 20 0 1 1 0 40a20 20 0 1 1 0-40z',
  diamond: 'M24 2.5L45.5 24 24 45.5 2.5 24z',
  oct: 'M16 4h16l12 12v16L32 44H16L4 32V16z'
};
/* calling cards: [id, name, goal, background, art (svg in a 320 by 80 box), main color] */
const CARD = [
  [
    'standard',
    'Standard Issue',
    null,
    'linear-gradient(180deg,#020a14 0%,#04182a 55%,#0a3550 100%)',
    '<path d="M0 52h320" stroke="#19e6ff" stroke-opacity=".7"/><path d="M160 52L40 80M160 52L100 80M160 52v28M160 52l60 28M160 52l120 28M160 52L-60 80M160 52l220 28M0 60h320M0 70h320" stroke="#19e6ff" stroke-opacity=".28"/><ellipse cx="160" cy="52" rx="120" ry="6" fill="#19e6ff" fill-opacity=".18"/>',
    '#19e6ff'
  ],
  [
    'contact',
    'First Contact',
    ['hk', 50, 'Derez 50 real riders'],
    'linear-gradient(120deg,#05121e,#0b2a3a)',
    '<g stroke="#8fdcf0" fill="none"><circle cx="250" cy="40" r="28" stroke-opacity=".5"/><circle cx="250" cy="40" r="16" stroke-opacity=".7"/><path d="M250 4v20M250 56v20M214 40h20M266 40h20" stroke-opacity=".9"/></g><path d="M0 64h200" stroke="#8fdcf0" stroke-opacity=".3"/>',
    '#8fdcf0'
  ],
  [
    'sunrise',
    'Neon Sunrise',
    ['lv', 10, 'Reach level 10'],
    'linear-gradient(180deg,#1a0636 0%,#5a0b52 55%,#ff6a3d 100%)',
    '<circle cx="236" cy="62" r="40" fill="#ff5a8a"/><circle cx="236" cy="62" r="30" fill="#ff9a5c"/><circle cx="236" cy="62" r="18" fill="#ffe35c"/><path d="M190 50h92M190 58h92M190 66h92M190 74h92" stroke="#3a0a40" stroke-width="3"/><path d="M0 78h320" stroke="#ff9bd6"/>',
    '#ff6ad5'
  ],
  [
    'circuit',
    'Circuit Board',
    ['k', 500, 'Derez 500 riders or bots'],
    'linear-gradient(135deg,#021a0c,#063a1c)',
    '<g stroke="#57ff7a" stroke-opacity=".6" fill="none"><path d="M180 10h40v20h40M190 70V50h50l20-20h50M210 0v10M250 80V60h60M170 40h30"/></g><g fill="#57ff7a"><circle cx="260" cy="30" r="3"/><circle cx="190" cy="70" r="3"/><circle cx="200" cy="40" r="3"/><circle cx="310" cy="60" r="3"/></g>',
    '#57ff7a'
  ],
  [
    'storm',
    'Light Storm',
    ['k', 5000, 'Derez 5,000 riders or bots'],
    'linear-gradient(160deg,#0d0326,#2a0a5e)',
    '<g fill="none" stroke-linejoin="round"><path d="M250 0l-18 30h16l-22 34 10-26h-14l14-38z" fill="#d7c2ff"/><path d="M300 6l-10 18h9l-13 22 6-16h-8l8-24z" fill="#b88cff" opacity=".8"/><path d="M200 12l-8 14h7l-10 16 5-12h-6l6-18z" fill="#b88cff" opacity=".5"/></g>',
    '#b88cff'
  ],
  [
    'hunt',
    'The Hunt',
    ['hk', 250, 'Derez 250 real riders'],
    'radial-gradient(circle at 78% 50%,#4a0614,#12030a 70%)',
    '<g fill="none" stroke="#ff2e63"><circle cx="250" cy="40" r="30" stroke-opacity=".5"/><circle cx="250" cy="40" r="18"/><circle cx="250" cy="40" r="3" fill="#ff2e63"/><path d="M250 0v18M250 62v18M206 40h22M272 40h22"/></g>',
    '#ff2e63'
  ],
  [
    'arena',
    'Arena Lights',
    ['rw', 25, 'Win 25 Public Arena matches'],
    'linear-gradient(180deg,#030b18,#0c1f3a)',
    '<path d="M200 0l-40 80h40zM260 0l-10 80h40zM300 0l10 80h20z" fill="#fff4c8" fill-opacity=".14"/><path d="M0 74h320" stroke="#ffd23f" stroke-opacity=".6"/><circle cx="200" cy="2" r="4" fill="#fff4c8"/><circle cx="260" cy="2" r="4" fill="#fff4c8"/><circle cx="300" cy="2" r="4" fill="#fff4c8"/>',
    '#ffd23f'
  ],
  [
    'throne',
    'Throne',
    ['rw', 250, 'Win 250 Public Arena matches'],
    'linear-gradient(135deg,#1c1200,#4a3000 60%,#7a5200)',
    '<path d="M214 58l6-30 14 14 16-22 16 22 14-14 6 30z" fill="#ffd23f" fill-opacity=".85"/><path d="M212 64h76" stroke="#ffd23f" stroke-width="4"/><circle cx="250" cy="18" r="3" fill="#fff1b8"/>',
    '#ffbe3b'
  ],
  [
    'ghost',
    'Ghost in the Machine',
    ['ch', 5, 'Beat Claude on Hard 5 times'],
    'linear-gradient(135deg,#1a0a06,#3a1408)',
    '<g fill="#ff9b6a" font-family="monospace" font-size="10"><text x="180" y="14" opacity=".5">01101</text><text x="230" y="26" opacity=".8">10010</text><text x="196" y="40" opacity=".4">00111</text><text x="252" y="54" opacity=".9">11001</text><text x="210" y="68" opacity=".6">01010</text><text x="276" y="74" opacity=".4">10</text></g>',
    '#ff9b6a'
  ],
  [
    'inferno',
    'Inferno',
    ['bs', 20, 'Get a 20-derez streak in one ride'],
    'linear-gradient(0deg,#5a0e00,#1a0400)',
    '<path d="M160 80c10-20 30-22 26-44 16 14 18 30 14 44zM210 80c6-24 26-30 20-60 22 20 26 44 18 60zM262 80c8-16 22-20 20-38 14 12 16 26 10 38z" fill="#ff7a18" fill-opacity=".8"/><path d="M220 80c4-12 12-16 10-30 10 10 12 22 8 30z" fill="#ffe35c"/>',
    '#ff7a18'
  ],
  [
    'dawn',
    'Every Dawn',
    ['ds', 14, 'Finish a daily challenge 14 days in a row'],
    'linear-gradient(180deg,#0a1a3a 0%,#3a4a8a 60%,#ffb36a 100%)',
    '<g stroke="#fff1c8" stroke-opacity=".45"><path d="M250 80L190 0M250 80L230 0M250 80l20-80M250 80L310 0M250 80l70-40"/></g><circle cx="250" cy="80" r="18" fill="#ffe3a0"/>',
    '#ffd23f'
  ],
  [
    'podium',
    'Podium',
    ['tw', 3, 'Win 3 tournaments'],
    'linear-gradient(180deg,#0a0f1f,#1a2440)',
    '<path d="M200 50h30v30h-30zM232 34h30v46h-30zM264 58h30v22h-30z" fill="#19e6ff" fill-opacity=".25" stroke="#19e6ff"/><path d="M247 14l3 6 6 .8-4.5 4 1.2 6-5.7-3-5.7 3 1.2-6-4.5-4 6-.8z" fill="#ffd23f"/>',
    '#19e6ff'
  ],
  [
    'synth',
    'Synthwave',
    ['lv', 50, 'Reach level 50'],
    'linear-gradient(180deg,#12002a 0%,#3a0a5a 60%,#12002a 100%)',
    '<path d="M150 56l30-30 24 20 30-36 34 30 22-14 30 30z" fill="none" stroke="#ff6ad5"/><path d="M150 56h170" stroke="#ff6ad5"/><path d="M235 56l-60 24M235 56l-20 24M235 56l20 24M235 56l60 24M150 66h170M150 74h170" stroke="#ff6ad5" stroke-opacity=".4"/>',
    '#ff6ad5'
  ],
  [
    'godray',
    'God Rays',
    ['lv', 100, 'Reach level 100'],
    'radial-gradient(circle at 78% 40%,#ffe9a8 0%,#b8860b 28%,#1c1200 70%)',
    '<g stroke="#fff6d0" stroke-opacity=".5"><path d="M250 32L150 0M250 32L150 80M250 32L190 80M250 32l10 48M250 32l60 48M250 32L320 10M250 32L210 0M250 32l30-32"/></g><circle cx="250" cy="32" r="10" fill="#fffbe6"/>',
    '#ffbe3b'
  ],
  [
    'marathon',
    'Marathon',
    ['life', 1200, 'Stay alive 20 minutes in one ride'],
    'linear-gradient(90deg,#020a14,#061c2c)',
    '<path d="M120 20h120l20 20h60M140 40h80l20 20h80M100 60h100l20-20h40" fill="none" stroke="#19e6ff" stroke-width="2.5" stroke-opacity=".75"/><path d="M160 30h90l20 20h50" fill="none" stroke="#ff7a18" stroke-width="2" stroke-opacity=".8"/>',
    '#19e6ff'
  ],
  [
    'specops',
    'Special Ops',
    ['cd', 100, 'Finish 100 challenges'],
    'linear-gradient(135deg,#0e140a,#26301a)',
    '<g fill="#6b7a3a" fill-opacity=".55"><path d="M170 10l20-8 30 12-10 16-30-4z"/><path d="M230 40l30-10 26 16-16 18-34-6z"/><path d="M190 60l24-6 14 18-28 8z"/><path d="M280 8l30 4-6 20-26-6z"/></g><path d="M246 28l4 8 9 1-7 6 2 9-8-5-8 5 2-9-7-6 9-1z" fill="#d9e8a8"/>',
    '#a8c66b'
  ]
];

/* the numbers goals are measured on */
function lookStats() {
  const v = svc(),
    st = stkNow();
  if (st > (+v.dsb || 0)) svcAdd('dsb', st, true);
  return {
    k: gKills,
    hk: +v.hk || 0,
    rw: gRW,
    ch: Math.max(+v.ch || 0, exHas('slayer') ? 1 : 0),
    bs: Math.max(+v.bs || 0, exHas('streak15') ? 15 : 0),
    ds: Math.max(+v.dsb || 0, st),
    lv: PROG.lv,
    tw: myTw(),
    cd: +v.cd || 0,
    life: gBest
  };
}
function lookOk(g, s) {
  return !g || (+(s || lookStats())[g[0]] || 0) >= g[1];
}
function embOk(i, s) {
  return !!EMB[i] && lookOk(EMB[i][6], s);
}
function cardOk(i, s) {
  return !!CARD[i] && lookOk(CARD[i][2], s);
}
function lookNum(i, n) {
  return Math.max(0, Math.min(n - 1, +i | 0));
}

/* an emblem as an <svg>, size in pixels */
function embSvg(i, size) {
  const e = EMB[lookNum(i, EMB.length)],
    s = document.createElementNS(SVGNS, 'svg'),
    id = 'eg' + Math.random().toString(36).slice(2, 8);
  s.setAttribute('viewBox', '0 0 48 48');
  s.setAttribute('width', size);
  s.setAttribute('height', size);
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML =
    '<defs><radialGradient id="' +
    id +
    '" cx="50%" cy="35%" r="70%"><stop offset="0" stop-color="' +
    e[4] +
    '" stop-opacity=".45"/><stop offset="1" stop-color="#030a12" stop-opacity=".95"/></radialGradient></defs><path d="' +
    EMBF[e[2]] +
    '" fill="url(#' +
    id +
    ')" stroke="' +
    e[4] +
    '" stroke-width="2.2" stroke-linejoin="round"/><g transform="translate(12 12)" fill="none" stroke="' +
    e[5] +
    '" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    e[3] +
    '"/></g>';
  return s;
}
/* an emblem in a span with its name for screen readers and on hover */
function embEl(i, size) {
  const e = EMB[lookNum(i, EMB.length)],
    w = mkEl('span', 'emb');
  w.append(embSvg(i, size || 18));
  w.title = e[1] + ' emblem';
  w.setAttribute('role', 'img');
  w.setAttribute('aria-label', e[1] + ' emblem');
  w.style.setProperty('--ec', e[4]);
  return w;
}
/* a calling card: o = { nm, sub, em } (em: the emblem shown on it, -1 for none) */
function cardEl(i, o) {
  const c = CARD[lookNum(i, CARD.length)];
  return cardBox(c[3], c[4], c[5], c[1] + ' calling card', o);
}
/* any calling card: its background, art (svg in a 320 by 80 box), main color and name. o.emEl: an emblem element to show instead of o.em */
function cardBox(bg, svg, col, title, o) {
  const d = mkEl('div', 'ccard'),
    art = document.createElementNS(SVGNS, 'svg');
  o = o || {};
  d.style.background = bg;
  d.style.setProperty('--cc', col);
  art.setAttribute('viewBox', '0 0 320 80');
  art.setAttribute('preserveAspectRatio', 'xMaxYMid slice');
  art.setAttribute('aria-hidden', 'true');
  art.setAttribute('class', 'ccart');
  art.innerHTML = svg;
  d.append(art);
  if (o.em !== -1 && o.nm !== undefined) {
    const t = mkEl('div', 'cctx');
    t.append(o.emEl || embEl(o.em | 0, o.big ? 46 : 36));
    const n = mkEl('div', 'ccn');
    n.append(mkEl('b', '', o.nm));
    if (o.sub) n.append(mkEl('small', '', o.sub));
    t.append(n);
    d.append(t);
  }
  d.title = title;
  return d;
}
/* what goes to the hub: the picks and when they were made (q.lt), once this rider has picked on this device. The hub keeps the latest
   pick of all the rider's devices, and a device takes it when it is newer than its own (lookTake). */
function lookMine() {
  const q = PRO.p[PRO.cur];
  return q && q.lt > 0 ? { em: PROG.em | 0, cc: PROG.cc | 0, lt: q.lt } : {};
}
function lookTake(me) {
  const q = PRO.p[PRO.cur];
  if (!q || !me || !(+me.lt > (+q.lt || 0))) return;
  q.lt = +me.lt;
  PROG.em = Math.max(0, Math.min(63, me.em | 0));
  PROG.cc = Math.max(0, Math.min(63, me.cc | 0));
  proSave();
  if ($('prg').style.display === 'block') prgRender();
}
function lookSave() {
  const q = PRO.p[PRO.cur];
  if (q) q.lt = Date.now();
  proSave();
  if (FR.on) frSoon(400);
  try {
    if (room && !duel) netSend(true);
  } catch (e) {}
}

/* the locker in the Combat Record: pick an emblem and a calling card, see what the locked ones need */
var LKR = { tab: 'em', sel: -1 };
function lockerRender(L) {
  const s = lookStats(),
    em = LKR.tab === 'em',
    list = em ? EMB : CARD,
    cur = em ? PROG.em | 0 : PROG.cc | 0,
    goalOf = i => (em ? EMB[i][6] : CARD[i][2]),
    ok = i => (em ? embOk(i, s) : cardOk(i, s));
  const n = list.filter((x, i) => ok(i)).length;
  L.append(mkEl('h2', 'sub', 'Emblems and calling cards'));
  L.append(
    mkEl(
      'p',
      '',
      'Everyone sees them next to your name: on the leaderboard, in Friends, on your profile and when you derez them. Earn more by reaching goals.'
    )
  );
  const tb = mkEl('div', 'lrow lkt');
  for (const [k, l] of [
    ['em', 'Emblems ' + EMB.filter((x, i) => embOk(i, s)).length + '/' + EMB.length],
    ['cc', 'Calling cards ' + CARD.filter((x, i) => cardOk(i, s)).length + '/' + CARD.length]
  ]) {
    const b = btn(
      l,
      () => {
        LKR.tab = k;
        LKR.sel = -1;
        prgRender();
      },
      'lbtn sm' + (LKR.tab === k ? ' go' : '')
    );
    b.setAttribute('aria-pressed', LKR.tab === k);
    tb.append(b);
  }
  L.append(tb);
  const sel = LKR.sel >= 0 && LKR.sel < list.length ? LKR.sel : cur,
    g = goalOf(sel),
    info = mkEl('div', 'lki');
  info.setAttribute('aria-live', 'polite');
  const have = g ? Math.min(+s[g[0]] || 0, g[1]) : 0;
  info.append(
    mkEl('b', '', list[sel][1]),
    mkEl(
      'span',
      '',
      sel === cur
        ? 'Equipped'
        : ok(sel)
          ? 'Unlocked'
          : g[2] + '  -  ' + (g[0] === 'life' ? fmtT(have) + ' / ' + fmtT(g[1]) : have.toLocaleString() + ' / ' + g[1].toLocaleString())
    )
  );
  L.append(info);
  const grid = mkEl('div', em ? 'lkg' : 'lkc');
  list.forEach((x, i) => {
    const on = ok(i),
      b = mkEl('button', 'lk' + (on ? '' : ' no') + (i === cur ? ' eq' : '') + (i === sel ? ' sel' : ''));
    b.type = 'button';
    b.append(em ? embSvg(i, 40) : cardEl(i, { em: -1 }));
    if (!em) b.append(mkEl('span', 'lkn', x[1]));
    b.setAttribute('aria-label', x[1] + (i === cur ? ', equipped' : on ? ', unlocked' : ', locked: ' + goalOf(i)[2]));
    b.onclick = () => {
      if (on) {
        if (em) PROG.em = i;
        else PROG.cc = i;
        lookSave();
      }
      LKR.sel = i;
      prgRender();
    };
    grid.append(b);
  });
  L.append(grid);
  if (n < list.length) L.append(mkEl('p', 'lkh', 'Tap one to wear it. Locked ones show what they need and how far you are.'));
}

/* ===== 2.61: kill cards, and Claude's own emblem and calling card. When a real rider derezzes you, their calling card shows for a moment
   ("Derezzed by"), and a smaller one when you derez a real rider. Bots have no cards. In a duel, Claude has an emblem and a calling card of
   his own, drawn new for every duel from a random seed (CLK): a sigil, a neural-net card, a title and a sigil number, so no two duels look
   alike. Shown when the duel starts, when he derezzes you and when you derez him. Off with Settings, Kill cards (SET.kc). ===== */
const CLK = { seed: 0 };
/* a small seeded random number generator (mulberry32), so one seed always draws the same Claude */
function cldRng(s) {
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/* Claude's colors: [main, light, dark, darker] */
const CLDP = [
  ['#d97757', '#ffe3d4', '#2a0f08', '#5a2414'],
  ['#ffb347', '#fff1d6', '#241503', '#4d2f06'],
  ['#b88cff', '#efe6ff', '#140a2a', '#2e1a5a'],
  ['#ff7a9c', '#ffe0e8', '#2a0812', '#5a1630'],
  ['#ffcf5c', '#fffbe6', '#1f1404', '#3d2a08'],
  ['#ff8a65', '#f3e5ff', '#1a0a26', '#4a1a3a']
];
const CLDA = [
  'Patient',
  'Recursive',
  'Curious',
  'Quiet',
  'Lucid',
  'Tireless',
  'Adaptive',
  'Gentle',
  'Relentless',
  'Thoughtful',
  'Unhurried',
  'Luminous',
  'Careful',
  'Endless',
  'Wandering',
  'Precise'
];
const CLDN = [
  'Architect',
  'Oracle',
  'Cartographer',
  'Tactician',
  'Lattice',
  'Signal',
  'Gardener',
  'Strategist',
  'Echo',
  'Compiler',
  'Navigator',
  'Riddle',
  'Lantern',
  'Weaver',
  'Theorem',
  'Current'
];
const cldF = v => Math.round(v * 10) / 10;
/* a new Claude for a new duel */
function cldNew(seed) {
  const s = (seed === undefined ? (Math.random() * 4294967296) >>> 0 : seed >>> 0) || 1,
    r = cldRng(s),
    pick = a => a[Math.floor(r() * a.length)],
    p = pick(CLDP),
    [m, l, k1, k2] = p,
    n = 5 + Math.floor(r() * 5),
    rot = r() * Math.PI * 2,
    at = (a, rr) => cldF(24 + Math.cos(a) * rr) + ' ' + cldF(24 + Math.sin(a) * rr);
  /* the sigil, in a 48 by 48 box: a frame, then rays, petals or links between n points, around a core */
  let fr = '';
  const fk = Math.floor(r() * 3);
  if (fk === 0) {
    fr = '<circle cx="24" cy="24" r="21"/><circle cx="24" cy="24" r="17.5" stroke-opacity=".55"/>';
    for (let i = 0; i < n * 2; i++) {
      const a = rot + (i * Math.PI) / n;
      fr += '<path d="M' + at(a, 21) + 'L' + at(a, i % 2 ? 19.5 : 18.5) + '"/>';
    }
  } else if (fk === 1) {
    let d = '';
    for (let i = 0; i < n * 2; i++) d += (i ? 'L' : 'M') + at(rot + (i * Math.PI) / n, i % 2 ? 18.5 : 22.5);
    fr = '<path d="' + d + 'z"/>';
  } else {
    const st = n % 2 ? 2 : n === 6 ? 1 : 3;
    let d = '';
    for (let i = 0; i <= n; i++) d += (i ? 'L' : 'M') + at(rot + ((i * st) % n) * ((Math.PI * 2) / n) - Math.PI / 2, 22);
    fr = '<circle cx="24" cy="24" r="20" stroke-opacity=".35"/><path d="' + d + '" stroke-opacity=".8"/>';
  }
  const r0 = 3 + r() * 3,
    r1 = 10 + r() * 5,
    kind = Math.floor(r() * 3),
    step = 1 + Math.floor(r() * Math.max(1, Math.floor((n - 1) / 2))),
    dot = 1.1 + r() * 0.9,
    tw = 0.25 + r() * 0.5;
  let inner = '',
    dots = '';
  for (let i = 0; i < n; i++) {
    const a = rot + (i * Math.PI * 2) / n;
    if (kind === 0) inner += 'M' + at(a, r0) + 'L' + at(a, r1);
    else if (kind === 1) inner += 'M24 24Q' + at(a + tw, r1 * 0.75) + ' ' + at(a, r1) + 'Q' + at(a - tw, r1 * 0.75) + ' 24 24';
    else inner += 'M' + at(a, r1) + 'L' + at(a + (step * Math.PI * 2) / n, r1);
    dots += '<circle cx="' + cldF(24 + Math.cos(a) * r1) + '" cy="' + cldF(24 + Math.sin(a) * r1) + '" r="' + cldF(dot) + '"/>';
  }
  const core =
    r() < 0.5
      ? '<circle cx="24" cy="24" r="' + cldF(2.2 + r() * 1.6) + '"/>'
      : (() => {
          let d = '';
          for (let i = 0; i < 6; i++) d += (i ? 'L' : 'M') + at(rot + (i * Math.PI) / 3, 3.4);
          return '<path d="' + d + 'z"/>';
        })();
  const gid = 'cg' + s.toString(36);
  const emb =
    '<defs><radialGradient id="' +
    gid +
    '" cx="50%" cy="40%" r="65%"><stop offset="0" stop-color="' +
    m +
    '" stop-opacity=".5"/><stop offset="1" stop-color="' +
    k1 +
    '" stop-opacity=".97"/></radialGradient></defs><circle cx="24" cy="24" r="22" fill="url(#' +
    gid +
    ')"/><g class="mv mv-spin" style="--d:60s;transform-origin:24px 24px" fill="none" stroke="' +
    m +
    '" stroke-width="1.8" stroke-linejoin="round">' +
    fr +
    '</g><g class="mv mv-spinr" style="--d:30s;transform-origin:24px 24px"><path d="' +
    inner +
    '" fill="none" stroke="' +
    l +
    '" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><g fill="' +
    l +
    '">' +
    dots +
    '</g></g><g class="mv mv-beat" style="--d:2.2s;transform-origin:24px 24px" fill="' +
    l +
    '">' +
    core +
    '</g>'; /* 2.63: the frame turns one way, the pattern the other, the core beats */
  /* the card: a small neural net on the right, its strongest path lit, over a faint wave */
  const cols = 3 + Math.floor(r() * 3),
    lay = [];
  for (let c = 0; c < cols; c++) {
    const k = 2 + Math.floor(r() * 4),
      x = 172 + (c * 132) / (cols - 1),
      ys = [];
    for (let j = 0; j < k; j++) ys.push(cldF(12 + ((j + 0.5) * 56) / k + (r() - 0.5) * 6));
    lay.push({ x: cldF(x), ys, hot: Math.floor(r() * k) });
  }
  let edges = '',
    hot = '',
    nodes = '';
  for (let c = 0; c + 1 < cols; c++) {
    const A = lay[c],
      B = lay[c + 1];
    A.ys.forEach((ya, ia) =>
      B.ys.forEach((yb, ib) => {
        if (ia === A.hot && ib === B.hot) hot += 'M' + A.x + ' ' + ya + 'L' + B.x + ' ' + yb;
        else if (r() < 0.7)
          edges += '<path d="M' + A.x + ' ' + ya + 'L' + B.x + ' ' + yb + '" stroke-opacity="' + cldF(0.12 + r() * 0.4) + '"/>';
      })
    );
  }
  lay.forEach((L, c) =>
    L.ys.forEach((y, j) => {
      nodes +=
        '<circle' +
        (j === L.hot ? ' class="mv mv-pulse" style="--d:1.6s;--o:' + cldF(c * 0.25) + 's"' : '') +
        ' cx="' +
        L.x +
        '" cy="' +
        y +
        '" r="' +
        (j === L.hot ? 3.6 : 2.6) +
        '" fill="' +
        (j === L.hot ? l : k1) +
        '"/>';
    })
  );
  const fq = 0.03 + r() * 0.05,
    ph = r() * 6,
    amp = 4 + r() * 6;
  let wave = '';
  for (let x = 0; x <= 320; x += 8) wave += (x ? 'L' : 'M') + x + ' ' + cldF(66 + Math.sin(x * fq + ph) * amp);
  const art =
    '<path class="mv mv-drift" style="--d:7s" d="' +
    wave +
    '" fill="none" stroke="' +
    m +
    '" stroke-opacity=".25" stroke-width="1.5"/><g stroke="' +
    m +
    '" fill="none">' +
    edges +
    '</g><path d="' +
    hot +
    '" fill="none" stroke="' +
    l +
    '" stroke-width="2" stroke-opacity=".9"/><path class="mv mv-dash" style="--d:1.4s" d="' +
    hot +
    '" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="8 70"/><g stroke="' +
    m +
    '" stroke-width="1.4">' +
    nodes +
    '</g>'; /* 2.63: a pulse runs along the lit path */
  Object.assign(CLK, {
    seed: s,
    col: m,
    emb,
    art,
    bg: 'radial-gradient(circle at 80% 50%,' + k2 + ' 0%,' + k1 + ' 70%)',
    title: 'The ' + pick(CLDA) + ' ' + pick(CLDN),
    tag: 'Sigil ' + s.toString(16).toUpperCase().padStart(8, '0').slice(0, 4)
  });
  return CLK;
}
/* Claude's emblem of this duel as an element */
function cldEmbEl(size) {
  if (!CLK.seed) cldNew();
  const w = mkEl('span', 'emb cld'),
    s = document.createElementNS(SVGNS, 'svg');
  s.setAttribute('viewBox', '0 0 48 48');
  s.setAttribute('width', size);
  s.setAttribute('height', size);
  s.setAttribute('aria-hidden', 'true');
  s.style.setProperty('--ad', animNow());
  s.innerHTML = CLK.emb;
  w.append(s);
  w.title = "Claude's sigil: " + CLK.tag;
  w.setAttribute('role', 'img');
  w.setAttribute('aria-label', "Claude's emblem, " + CLK.tag);
  w.style.setProperty('--ec', CLK.col);
  return w;
}
/* Claude's calling card of this duel */
function cldCardEl(big) {
  if (!CLK.seed) cldNew();
  return cardBox(CLK.bg, CLK.art, CLK.col, "Claude's calling card: " + CLK.title, {
    nm: 'Claude',
    sub: CLK.title + ' · ' + CLK.tag,
    emEl: cldEmbEl(big ? 46 : 36)
  });
}
/* the kill card: mode 'by' (they derezzed you), 'you' (you derezzed them) or 'vs' (the duel starts) */
let kcT = 0;
function kcShow(mode, card) {
  if (!SET.kc || !card) return;
  let k = $('kcd');
  if (!k) {
    k = mkEl('div');
    k.id = 'kcd';
    k.setAttribute('aria-hidden', 'true');
    document.body.append(k);
  }
  k.textContent = '';
  k.className = 'kc ' + mode;
  k.append(
    mkEl('div', 'kch', mode === 'by' ? 'Derezzed by' : mode === 'you' ? 'You derezzed' : 'Your opponent' + (duel ? ' · ' + dname : '')),
    card
  );
  void k.offsetWidth;
  k.classList.add('on');
  clearTimeout(kcT);
  kcT = setTimeout(kcHide, mode === 'you' ? 2000 : mode === 'vs' ? 3600 : 2800);
}
function kcHide() {
  clearTimeout(kcT);
  const k = $('kcd');
  if (k) k.classList.remove('on');
}
/* a real rider's card, from their presence */
function kcOf(c) {
  return cardEl(c.cc | 0, { nm: clean(c.nm) || 'Rider', sub: 'Level ' + (c.lv || 1), em: c.em | 0, tip: false });
}
/* from kill(): c was derezzed by by */
function kcKill(c, by) {
  if (!by || by === 'w' || by === c) return;
  if (c === P && by.kind === 'remote') kcShow('by', kcOf(by));
  else if (duel && AIs[0]) {
    if (c === P && by === AIs[0]) kcShow('by', cldCardEl());
    else if (by === P && c === AIs[0]) kcShow('you', cldCardEl());
  }
}
/* from the derez message: you derezzed the real rider on peer (not a bot they host) */
function kcYou(peer, n) {
  const c = remotes.get(peer);
  if (c && clean(c.nm) && clean(c.nm) === clean(n)) kcShow('you', kcOf(c));
}
/* a duel starts (or a rematch): a new Claude */
function kcDuel() {
  cldNew();
  kcShow('vs', cldCardEl(true));
}

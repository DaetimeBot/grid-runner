/* AI: decides one 90-degree turn at a time (1 = left, -1 = right, 0 = straight) */
function aiTurn(c) {
  if (now - (c.dT || 0) < Math.max(0.05, D.react)) return 0;
  c.dT = now + Math.random() * 0.015;
  const k = D.look * (duel ? 1.2 : 1),
    mx = 100 * k,
    H2 = Math.PI / 2,
    f = clearDist(c, 0, mx),
    l = clearDist(c, H2, mx),
    r = clearDist(c, -H2, mx),
    danger = 8 + c.v * 0.33 * k;
  let t = 0;
  if (f < danger) {
    t = l >= r ? 1 : -1;
    if (Math.random() < D.err && f > 10) t = 0;
    return t;
  }
  /* 2.66.4: keep clear of new riders: a bot heading toward one close by turns away instead of cutting across their path
     (at most every 1.2 seconds, so it does not turn back into its own wall) */
  if (!duel && now > (c.av || 0))
    for (const o of C) {
      if (o.kind === 'ai' || !o.alive || !rkOf(o)) continue;
      const dx = o.p.x - c.p.x,
        dz = o.p.z - c.p.z;
      if (dx * dx + dz * dz > 4900) continue;
      const fv = dx * Math.sin(c.a) + dz * Math.cos(c.a),
        lt = dx * Math.cos(c.a) - dz * Math.sin(c.a);
      if (fv > -5 && Math.abs(lt) < 45) {
        const w = lt > 0 ? -1 : 1;
        if ((w > 0 ? l : r) > 30) {
          c.av = now + 1.2;
          return w;
        }
      }
    }
  const tg = target(c);
  if (tg.alive && now > (c.pt || 0)) {
    const dx = tg.p.x - c.p.x,
      dz = tg.p.z - c.p.z;
    if (Math.hypot(dx, dz) < 140 * D.chase) {
      const px = tg.p.x + Math.sin(tg.a) * tg.v * 0.7 - c.p.x,
        pz = tg.p.z + Math.cos(tg.a) * tg.v * 0.7 - c.p.z,
        fv = px * Math.sin(c.a) + pz * Math.cos(c.a),
        lt = px * Math.cos(c.a) - pz * Math.sin(c.a);
      if (Math.abs(lt) > 20 && fv > -10) {
        const w = lt > 0 ? 1 : -1;
        if ((w > 0 ? l : r) > 40 + 30 * k) t = w;
        c.pt = now + (0.5 + Math.random() * 0.8) / D.chase;
      }
    }
  }
  /* 2.70: a bot with no item goes for a box: once level with one off to the side it turns toward it (so it rides straight through), and
     while one is straight ahead it holds its line */
  if (!t && !duel && !c.itm && now >= (c.itmT || 0) && !tnOn() && !admNoItems()) {
    const sa = Math.sin(c.a),
      ca = Math.cos(c.a);
    for (const b of BX) {
      if (b.gone) continue;
      const dx = b.x - c.p.x,
        dz = b.z - c.p.z,
        fv = dx * sa + dz * ca,
        lt = dx * ca - dz * sa;
      if (Math.abs(lt) > 130 || fv > 130 || fv < -4) continue;
      if (Math.abs(lt) < 3) {
        if (fv > 0 && f > fv + 5) c.wn = Math.max(c.wn || 0, now + 0.5);
        continue;
      }
      if (Math.abs(fv) < 3.5) {
        const w = lt > 0 ? 1 : -1;
        if ((w > 0 ? l : r) > Math.abs(lt) + 15) return w;
      }
    }
  }
  if (!t && now > (c.wn || 0)) {
    c.wn = now + 1.5 + Math.random() * 3;
    if (Math.random() < 0.5) {
      const w = Math.random() < 0.5 ? 1 : -1;
      if ((w > 0 ? l : r) > 60) t = w;
    }
  }
  return t;
}
let now = 0;
/* 2.66.4: new riders (below level RKLV) get an easier public arena: the bots do not hunt them or boost at them, and they have 3 seconds
   of spawn protection instead of 1.1. The game that runs the bots reads every rider's level from their presence (lv). Private matches,
   tournaments and duels are unchanged. */
const RKLV = 3,
  TG0 = { alive: false, p: { x: 0, z: 0 }, a: 0, v: 0 }; /* nobody to chase */
function rkOf(o) {
  if (duel || (lob.started && lob.r && room === lob.r)) return false;
  return (o === P ? PROG.lv : o.lv | 0 || 1) < RKLV;
}
function target(c) {
  let b = TG0,
    bd = 1e9;
  for (const o of C) {
    if (o.kind === 'ai' || !o.alive || rkOf(o)) continue;
    const d = Math.hypot(o.p.x - c.p.x, o.p.z - c.p.z);
    if (d < bd) {
      bd = d;
      b = o;
    }
  }
  return b;
}
function ai(c) {
  const f = (o, d) => hit(c.p.x + Math.sin(c.a + o) * d, c.p.z + Math.cos(c.a + o) * d, c, 14);
  const k = D.look,
    fw = f(0, 18 * k) || f(0, 38 * k),
    L = f(0.7, 18 * k) || f(0.7, 34 * k),
    Rr = f(-0.7, 18 * k) || f(-0.7, 34 * k);
  if (fw) {
    if (!L && Rr) return 1;
    if (!Rr && L) return -1;
    return c.dir || (c.dir = Math.random() < 0.5 ? 1 : -1);
  }
  c.dir = 0;
  if (L && !Rr) return -0.7;
  if (Rr && !L) return 0.7;
  const tg = target(c),
    dx = tg.p.x - c.p.x,
    dz = tg.p.z - c.p.z,
    d = Math.hypot(dx, dz);
  if (tg.alive && d < 140 * D.chase) {
    const tx = tg.p.x + Math.sin(tg.a) * d * 0.5,
      tz = tg.p.z + Math.cos(tg.a) * d * 0.5;
    let df = Math.atan2(tx - c.p.x, tz - c.p.z) - c.a;
    df = Math.atan2(Math.sin(df), Math.cos(df));
    return Math.max(-1, Math.min(1, df * 2)) * 0.7;
  }
  return Math.sin(now * 0.5 + c.k * 7) * 0.5;
}
/* minimap: heading-up, 170-unit radius */
const mc = $('mm').getContext('2d'),
  hx = c => '#' + c.toString(16).padStart(6, '0');
let RNG = 170,
  MK = 150 / RNG,
  mmK = 1 /* RNG: how far the map sees (Settings, PC only); mmK: canvas pixels per drawing unit, so a bigger map stays sharp */,
  mmM = 1; /* 2.71: how much bigger the markers are drawn on a small map (mmFit) */
const MP = new Float64Array(
  2
); /* 2.71.6: the minimap point w2m just worked out (x, y); a typed array holds plain numbers in every browser */
function drawMM() {
  const ca = Math.cos(P.va),
    sa = Math.sin(P.va);
  mc.setTransform(mmK, 0, 0, mmK, 0, 0);
  /* 2.71.6: the point goes into MP instead of a new array: a map redraw made one for every trail point of every rider, about a megabyte
     a second of throwaway memory, and clearing that up can cost a frame */
  const px0 = P.p.x,
    pz0 = P.p.z,
    w2m = (wx, wz) => {
      const dx = wx - px0,
        dz = wz - pz0;
      MP[0] = 150 + (-dx * ca + dz * sa) * MK;
      MP[1] = 150 - (dx * sa + dz * ca) * MK;
    };
  mc.clearRect(0, 0, 300, 300);
  mc.save();
  mc.beginPath();
  mc.rect(0, 0, 300, 300);
  mc.clip();
  if (SET.mm !== 2) {
    mc.fillStyle = 'rgba(2,6,13,.78)';
    mc.fillRect(0, 0, 300, 300);
  }
  mc.strokeStyle = 'rgba(15,111,138,.5)';
  mc.lineWidth = 1;
  mc.strokeRect(75, 75, 150, 150);
  mc.strokeStyle = '#ff7a18';
  mc.lineWidth = 3;
  mc.beginPath();
  for (let n = 0; n < 4; n++) {
    w2m(n === 1 || n === 2 ? HALF : -HALF, n < 2 ? -HALF : HALF);
    n ? mc.lineTo(MP[0], MP[1]) : mc.moveTo(MP[0], MP[1]);
  }
  mc.closePath();
  mc.stroke();
  const px = Math.round(P.p.x / CH),
    pz = Math.round(P.p.z / CH);
  const RM = Math.min(9, Math.ceil((RNG * 1.42) / CH));
  for (let i = -RM; i <= RM; i++)
    for (let j = -RM; j <= RM; j++) {
      const t = tw(px + i, pz + j);
      if (!t) continue;
      const h = t.s / 2;
      mc.fillStyle = t.o ? 'rgba(255,122,24,.8)' : 'rgba(25,230,255,.65)';
      mc.beginPath();
      for (let n = 0; n < 4; n++) {
        w2m(t.x + (n === 1 || n === 2 ? h : -h), t.z + (n < 2 ? -h : h));
        n ? mc.lineTo(MP[0], MP[1]) : mc.moveTo(MP[0], MP[1]);
      }
      mc.fill();
    }
  /* 2.70: item boxes near you, as small hollow white squares (2.71: one kind of box again), so they are not taken for riders */
  if (run && !duel && !tnOn() && !admNoItems())
    for (const b of BX) {
      if (b.gone || Math.abs(b.x - P.p.x) > RNG * 1.5 || Math.abs(b.z - P.p.z) > RNG * 1.5) continue;
      w2m(b.x, b.z);
      const h = 4 * mmM; /* 4 px on the screen at 150 px: the canvas is drawn at twice its size */
      mc.strokeStyle = 'rgba(255,255,255,.85)';
      mc.lineWidth = 2;
      mc.strokeRect(MP[0] - h, MP[1] - h, 2 * h, 2 * h);
    }
  mc.lineWidth = 2.5;
  for (const c of C) {
    mc.strokeStyle = hx(c.col);
    mc.beginPath();
    let pen = 0;
    /* 2.71.7: counted through rather than for...of, which left a small object behind for every trail point */
    for (let i = 0, a = c.pts, n = a.length; i < n; i++) {
      const q = a[i];
      if (q.cutUntil > now || Math.abs(q.x - P.p.x) > RNG * 1.5 || Math.abs(q.z - P.p.z) > RNG * 1.5) {
        pen = 0;
        continue;
      }
      w2m(q.x, q.z);
      pen ? mc.lineTo(MP[0], MP[1]) : mc.moveTo(MP[0], MP[1]);
      pen = 1;
    }
    mc.stroke();
  }
  for (const c of C) {
    if (c === P || !c.alive) continue;
    w2m(c.p.x, c.p.z);
    let sx = MP[0] - 150,
      sy = MP[1] - 150;
    const d = Math.max(Math.abs(sx), Math.abs(sy)),
      far = d > 140;
    if (far) {
      sx *= 140 / d;
      sy *= 140 / d;
    }
    mc.fillStyle = hx(c.col);
    mc.globalAlpha = far ? 0.55 : 1;
    mc.beginPath();
    mc.arc(150 + sx, 150 + sy, (far ? 5 : 7) * mmM, 0, 6.283);
    mc.fill();
    mc.globalAlpha = 1;
    if (c === streakLeader()) {
      mc.strokeStyle = '#ffd23f';
      mc.lineWidth = 2.5;
      mc.beginPath();
      mc.arc(150 + sx, 150 + sy, (far ? 9 : 12) * mmM, 0, 6.283);
      mc.stroke();
    }
  }
  mc.restore();
  mc.fillStyle = '#fff';
  mc.strokeStyle = '#19e6ff';
  mc.lineWidth = 2;
  mc.beginPath();
  const m = mmM;
  mc.moveTo(150, 150 - 14 * m);
  mc.lineTo(150 + 8 * m, 150 + 10 * m);
  mc.lineTo(150, 150 + 4 * m);
  mc.lineTo(150 - 8 * m, 150 + 10 * m);
  mc.closePath();
  mc.fill();
  mc.stroke();
}
/* input */
const keys = {};
let tl = 0,
  tr = 0;
/* 2.39: the shortest time between two turns (seconds). It was 0.05; 0.035 makes quick double taps (U-turns) snappier. Even at cruise
   speed that leaves about 2.6 units between the two lines, well clear of your own wall (it hits within about 1.1). */
const TURN_GAP = 0.035;
const turnQ = []; /* each queued turn keeps the moment the key was pressed, so the game can place the corner where the bike really was */
function evT(e) {
  const x = e && e.timeStamp,
    n = performance.now();
  return x > 0 && x <= n + 5 && n - x < 500 ? x : n;
}
function qTurn(t, ts) {
  if (specOn && !P.alive) {
    specStep(t > 0 ? -1 : 1);
    return;
  }
  if (!menuOpen && turnQ.length < 2) turnQ.push({ d: t, ts: ts > 0 ? ts : performance.now() });
}
/* ---- keyboard bindings: every action has a few key slots, all changeable in Settings ---- */
const KDEF = {
  L: ['KeyA', 'ArrowLeft'],
  R: ['KeyD', 'ArrowRight'],
  B: ['Space', 'Shift', 'KeyW', 'ArrowUp'],
  LB: ['Tab'],
  CH: ['Enter', 'KeyT'],
  MU: ['KeyM'],
  QC: ['KeyQ'],
  SP: ['KeyE'],
  IT: ['KeyF', 'KeyS', 'ArrowDown'] /* 2.69: S and the down arrow too, so one hand on W A S D or on the arrows does everything */
};
const KNAME = {
  L: 'Turn left',
  R: 'Turn right',
  B: 'Boost',
  LB: 'Leaderboard',
  CH: 'Chat',
  MU: 'Mute',
  QC: 'Quick chat',
  SP: 'Watch a rider',
  IT: 'Use item'
};
if (VC) {
  KDEF.MC = ['KeyV'];
  KNAME.MC = 'Mic';
}
const nk = c =>
  c === 'ShiftLeft' || c === 'ShiftRight'
    ? 'Shift'
    : c === 'ControlLeft' || c === 'ControlRight'
      ? 'Ctrl'
      : c === 'AltLeft' || c === 'AltRight'
        ? 'Alt'
        : c === 'NumpadEnter'
          ? 'Enter'
          : c;
const KOK = c =>
  typeof c === 'string' &&
  /^[A-Za-z0-9]{1,16}$/.test(c) &&
  !/^(Escape|F\d+|Meta.*|OS.*|ContextMenu|Unidentified|CapsLock|NumLock|ScrollLock|PrintScreen|Pause|Insert|Dead|Audio.*|Media.*|Launch.*|Browser.*|Lang.*|Convert|NonConvert|KanaMode)$/.test(
    c
  );
const KSYM = {
  ArrowLeft: '\u2190',
  ArrowRight: '\u2192',
  ArrowUp: '\u2191',
  ArrowDown: '\u2193',
  Backquote: '`',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/',
  Backspace: 'Bksp',
  Delete: 'Del',
  PageUp: 'PgUp',
  PageDown: 'PgDn'
};
const kLabel = c =>
  !c
    ? '\u2014'
    : KSYM[c] ||
      c
        .replace(/^Key/, '')
        .replace(/^Digit/, '')
        .replace(/^Numpad/, 'Num ');
let KB = {},
  KM = {};
function mapKeys() {
  KM = {};
  for (const a in KB) for (const c of KB[a]) if (c && !KM[c]) KM[c] = a;
}
function loadKeys() {
  let o = null;
  try {
    o = JSON.parse(ld('gr-keys'));
  } catch (e) {}
  const r = {},
    ok = a => o && Array.isArray(o[a]) && o[a].length <= KDEF[a].length && o[a].every(c => c === '' || KOK(c)),
    mine = new Set();
  for (const a in KDEF) if (ok(a)) o[a].forEach(c => c && mine.add(c));
  /* 2.69: an action that gained key slots keeps the rider's saved keys and gets the new ones, unless the rider already uses one of
     them for something else (that stays theirs) */
  for (const a in KDEF) r[a] = ok(a) ? o[a].concat(KDEF[a].slice(o[a].length).map(c => (mine.has(c) ? '' : c))) : KDEF[a].slice();
  const seen = new Set();
  for (const a in r)
    r[a] = r[a].map(c => {
      if (!c) return '';
      if (seen.has(c)) return '';
      seen.add(c);
      return c;
    });
  KB = r;
  mapKeys();
}
loadKeys();
/* 2.69: the item key the screen names: an arrow for a rider who last turned with the arrows, else the first one set (F) */
let kArrows = false;
const itKey = () => {
  const l = KB.IT.filter(Boolean);
  return (kArrows && l.find(c => /^Arrow/.test(c))) || l[0] || '';
};
const boostKey = () => {
  if (keys.Boost || (PAD && PAD.boost)) return true;
  for (const c of KB.B) if (c && keys[c]) return true;
  return false;
};
const kTyping = e => {
  const t = e.target,
    g = t && t.tagName;
  return g === 'INPUT' || g === 'TEXTAREA' || g === 'SELECT' || !!(t && t.isContentEditable);
};
const kPanel = e =>
  !!(e.target && e.target.closest && e.target.closest('#adp,#itg,#stg,#lobby,#glb,#lb,#win,#tnp,#inv,#pz,#prg,#frd,#wn,#dci,#dmn'));
let kCap = null,
  kMsg = '';
/* Non-pausing dialogs still own navigation. The compact riding admin controls
   deliberately leave the bike accessible outside the panel. */
function kDialog() {
  return (
    $('stg').style.display === 'block' ||
    $('glb').style.display === 'block' ||
    $('itg').style.display === 'block' ||
    $('lobby').style.display === 'block'
  );
}
let menuInput = IS_MOBILE ? 'touch' : 'keys';
function menuInputSet(source) {
  if (PAD) PAD.act = source === 'pad';
  if (menuInput === source) return;
  menuInput = source;
  kHow();
}
function kHow() {
  const h = $('how');
  h.textContent = '';
  h.dataset.input = menuInput;
  if (menuInput === 'pad' && PAD?.on) return padHow(h);
  if (menuInput === 'touch') {
    for (const txt of ['Tap sides to turn', 'Hold Boost', 'Tap item to use']) h.append(mkEl('span', 'kg', txt));
    return;
  }
  const cap = c => mkEl('kbd', '', kLabel(c)),
    f = a => KB[a].filter(Boolean),
    l = f('L'),
    r = f('R'),
    b = f('B');
  const g1 = mkEl('span', 'kg');
  if (l[0]) g1.append(cap(l[0]));
  if (r[0]) g1.append(cap(r[0]));
  const alt = [l[1], r[1]].filter(Boolean).map(kLabel).join(' ');
  g1.append(mkEl('i', '', (alt ? 'or ' + alt + ', ' : '') + 'turn 90\u00b0'));
  const g2 = mkEl('span', 'kg');
  if (b[0]) g2.append(cap(b[0]));
  g2.append(mkEl('i', '', (b[1] ? 'or ' + kLabel(b[1]) + ', ' : '') + 'boost'));
  h.append(g1, g2);
  /* 2.69: the item keys too, now that S and the down arrow use it */
  const it = f('IT');
  if (it[0]) {
    const g3 = mkEl('span', 'kg');
    g3.append(cap(it[0]));
    g3.append(mkEl('i', '', (it.length > 1 ? 'or ' + it.slice(1).map(kLabel).join(' ') + ', ' : '') + 'use item'));
    h.append(g3);
  }
}
function kLabels() {
  if (IS_MOBILE) return;
  const lb = KB.LB.find(Boolean),
    ch = KB.CH.find(Boolean);
  $('lbb').textContent = 'Leaderboard' + (lb ? ' (' + kLabel(lb) + ')' : '');
  $('chb').textContent = 'Chat' + (ch ? ' (' + kLabel(ch) + ')' : '');
  const qc = KB.QC.find(Boolean);
  $('qcb').textContent = 'Quick chat' + (qc ? ' (' + kLabel(qc) + ')' : '');
}
/* 2.71.9: a held Esc acts once. In fullscreen with Esc kept for the game (Chrome, Edge) riders hold Esc to leave fullscreen, and each
   repeat would close one more panel. First of the page's key listeners, so it stops the repeats before all the others */
addEventListener(
  'keydown',
  e => {
    if (e.code === 'Escape' && e.repeat) e.stopImmediatePropagation();
  },
  true
);
addEventListener('keydown', e => {
  if (kCap || e.metaKey || kTyping(e) || menuOpen || kDialog()) return;
  const c = nk(e.code);
  keys[c] = 1;
  const a = KM[c];
  if (a && PAD) menuInputSet('keys');
  if (!e.repeat && run) {
    if (a === 'L' || a === 'R') kArrows = /^Arrow/.test(c);
    if (a === 'L') qTurn(1, evT(e));
    else if (a === 'R') qTurn(-1, evT(e));
    else if (a === 'IT') itemUse();
    else if (!P.alive && !duel) {
      if (a === 'SP') specOn ? specStep(1) : specStart();
      else if (a === 'B' && specOn) specStop();
    }
  }
  if (/^(Space|Arrow)/.test(e.code) || (a && run && a !== 'LB' && a !== 'CH' && !kPanel(e))) e.preventDefault();
});
addEventListener('keyup', e => {
  if (kCap) return;
  keys[nk(e.code)] = 0;
});
addEventListener('keydown', e => {
  if (kCap || e.repeat || e.metaKey || e.ctrlKey || e.altKey || KM[nk(e.code)] !== 'MU' || kTyping(e)) return;
  e.preventDefault();
  toggleMute();
});
addEventListener('blur', () => {
  for (const k in keys) if (k !== 'Boost') keys[k] = 0;
});
function tch(e) {
  tl = tr = 0;
  menuInputSet('touch');
  if (kDialog() || menuOpen) return;
  for (const t of e.touches) {
    if (/^bst/.test(t.target.id) || (t.target.closest && t.target.closest('.ui'))) continue;
    t.clientX < innerWidth / 2 ? (tl = 1) : (tr = 1);
  }
}
['touchstart', 'touchmove', 'touchend', 'touchcancel'].forEach(n => addEventListener(n, tch, { passive: true }));
/* phones: the six HUD buttons live behind one Menu button, so they stop covering the view and every target is big enough to hit */
function hbOpen(o) {
  const h = $('hb'),
    t = $('hbt');
  h.classList.toggle('open', !!o);
  t.setAttribute('aria-expanded', o ? 'true' : 'false');
  t.textContent = o ? 'Close' : 'Menu';
}
$('hbt').onclick = () => hbOpen(!$('hb').classList.contains('open'));
/* 2.66.3: on PC the menu buttons at top left (Leaderboard, Global leaderboard, Settings, Tournament, Chat) fade out of the view while
   you ride (body.hbq). They come back as soon as the mouse moves, while it is over them, and whenever you are derezzed, watching or
   paused. Their keys work as always; the Tournament button stays while you are queued (it shows the queue). Phones keep their Menu button. */
let hbMv = -1e9;
addEventListener(
  'mousemove',
  e => {
    if (e.movementX || e.movementY) hbMv = performance.now();
  },
  { passive: true }
);
setInterval(() => {
  const q = !IS_MOBILE && run && P.alive && !paused && performance.now() - hbMv > 2500 && !$('hb').matches(':hover, :focus-within');
  if (document.body.classList.contains('hbq') !== q) document.body.classList.toggle('hbq', q);
}, 200);
$('hb').addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('button');
  if (b && b.id !== 'hbt' && b.id !== 'mutb') hbOpen(false);
});
addEventListener(
  'touchstart',
  e => {
    if ($('hb').classList.contains('open') && !(e.target.closest && e.target.closest('#hb'))) hbOpen(false);
  },
  { passive: true }
);
{
  const ov = $('ov'),
    mo = () => {
      document.body.classList.toggle('inmenu', ov.style.display !== 'none');
      if (typeof mnFit === 'function' && ov.style.display !== 'none')
        mnFit(); /* 2.71.3: the window may have changed size during the ride */
    };
  mo();
  new MutationObserver(mo).observe(ov, { attributes: true, attributeFilter: ['style'] });
}
addEventListener(
  'touchstart',
  e => {
    if (!run || kDialog() || menuOpen) return;
    for (const t of e.changedTouches) {
      if (/^bst/.test(t.target.id) || (t.target.closest && t.target.closest('.ui,#itm'))) continue;
      qTurn(t.clientX < innerWidth / 2 ? 1 : -1, evT(e));
    }
  },
  { passive: true }
);
const bps = new Set(); /* either boost button holds boost; it stays on until every finger on a boost button has lifted */
['bst', 'bst2'].forEach(i =>
  $(i).addEventListener('pointerdown', e => {
    if (kDialog() || menuOpen) return;
    if (specOn && !P.alive) {
      specStop(); /* 2.64.4: BOOST rides again while you watch a rider, like the boost key on a computer (it did nothing on phones) */
      return;
    }
    bps.add(e.pointerId);
    keys.Boost = 1;
  })
);
['pointerup', 'pointercancel'].forEach(n =>
  addEventListener(n, e => {
    if (bps.delete(e.pointerId)) keys.Boost = bps.size ? 1 : 0;
  })
);
/* a finger lifted while the page was in the background never reports; without this the boost would stay on for good */
function bpsReset() {
  if (bps.size) {
    bps.clear();
    keys.Boost = 0;
  }
}
['touchend', 'touchcancel'].forEach(n =>
  addEventListener(
    n,
    e => {
      if (!e.touches.length) bpsReset();
    },
    { passive: true }
  )
);
addEventListener('blur', bpsReset);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) bpsReset();
});
addEventListener(
  'click',
  e => {
    const b = e.target && e.target.closest && e.target.closest('button');
    if (b && !/^bst/.test(b.id) && !b.classList.contains('kcap')) SND.play('tick');
  },
  true
);
addEventListener('contextmenu', e => {
  if (!(e.target && e.target.tagName === 'INPUT')) e.preventDefault();
});
function lockScreen() {
  try {
    if (navigator.wakeLock) navigator.wakeLock.request('screen').catch(() => {});
  } catch (e) {}
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && run) lockScreen();
});
kHow();
if (IS_MOBILE) {
  $('lbb').textContent = 'Leaderboard';
}
/* loop */
let specOn = false,
  specId = '',
  specKey = '',
  specNone = 0; /* spectating, see specStart() */
let run = false,
  paused = false,
  menuOpen = false,
  pzMode = '',
  winT = 0,
  duelWT = 0,
  last = performance.now(),
  boPrev = false,
  bkPrev = false,
  boSnd = -9;
$('go').onclick = () => {
  if (ADM?.open) admShow(false);
  sesBegin();
  rwdShow(null);
  lockScreen();
  $('ov').style.display = 'none';
  if (!lob.started) $('lobby').style.display = 'none';
  run = true;
  if (!duel) arenaLayout(!lob.started && room === mainRoom ? mainRoom?.layout || 0 : 0);
  itemReset();
  if (!duel && !tnOn()) {
    if (room?.peers) ingest({ peers: room.peers() });
    room?.tx?.({ t: 'boxes' });
  }
  admRuleTick();
  applyMm();
  $('hb').style.display = 'flex';
  prgShow(false);
  frShow(false);
  wnShow(false);
  itgShow(false);
  frSoon(1500);
  showHint();
  chatBtn();
  C.forEach(c => {
    if (c.kind !== 'remote' && !c.off) spawn(c, c.isP);
  });
  last = performance.now();
  elect();
  if (rkOf(P) && !rkSaid) {
    rkSaid = 1; /* 2.66.4 */
    setTimeout(() => {
      if (run && rkOf(P)) say('New rider: the bots go easy on you until level ' + RKLV, 4000);
    }, 7600);
  }
};
/* multiplayer: room presence carries each rider; the lowest rider id also drives the AI bikes */
let rkSaid = 0,
  room = null,
  myPeer = null,
  isHost = true,
  lastSend = 0,
  lastPs = [],
  duel = false;
/* who is on the grid: join banners, and which AI riders are in play (a 4-bit mask the host controls) */
let hostId = null,
  aiM = 15,
  aiSeen = false,
  annGrace = 0,
  pzKey = '';
const annT = new Map();

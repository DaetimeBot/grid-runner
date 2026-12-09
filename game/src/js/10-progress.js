/* ===== progress: levels, XP, rewards, friends, version box and ping =====
   On the live site every rider name is its own account: its level, XP, unlocks, friends and leaderboard row are saved per name. */
function lvRank(l) {
  let r = RANK[0][1];
  for (const x of RANK) if (l >= x[0]) r = x[1];
  return r;
}
function tierOf(l) {
  let t = null;
  for (const x of TIER) if (l >= x[0]) t = x;
  return t;
}
function colOK(c) {
  return BASEPAL.includes(c) || XCOL.some(x => x[1] === c && okL(x[0], x[3]));
}
function colList() {
  return BASEPAL.concat(XCOL.filter(x => okL(x[0], x[3])).map(x => x[1]));
}
/* exclusive rewards (2.20): a bit per EXR entry, saved per rider name on this device */
var EXS = 0,
  CWN = 0; /* var: colors are checked during start-up, before this line runs */
function exKey() {
  return LIVE && PRO.cur ? PRO.cur : '_';
}
function exLoad() {
  try {
    const o = JSON.parse(ld('gr-ex') || '{}');
    EXS = (o && o[exKey()]) | 0;
  } catch (e) {
    EXS = 0;
  }
  cwLoad();
}
/* wins against Claude on Normal or Hard (2.27), per rider name on this device */
function cwLoad() {
  try {
    const o = JSON.parse(ld('gr-cw') || '{}');
    CWN = (o && o[exKey()]) | 0;
  } catch (e) {
    CWN = 0;
  }
}
function cwSave() {
  let o = {};
  try {
    o = JSON.parse(ld('gr-cw') || '{}') || {};
  } catch (e) {}
  o[exKey()] = CWN;
  sv('gr-cw', JSON.stringify(o));
  exNudge();
}
function cwWin(g) {
  CWN++;
  cwSave();
  for (const [n, k] of CLD) if (CWN >= n) g(k);
  return CWN;
}
function cwNext() {
  for (const [n] of CLD) if (CWN < n) return n;
  return 0;
}
function exSave() {
  let o = {};
  try {
    o = JSON.parse(ld('gr-ex') || '{}') || {};
  } catch (e) {}
  o[exKey()] = EXS;
  sv('gr-ex', JSON.stringify(o));
  exNudge();
}
/* exclusives and the Claude win count follow the account (2.28): the friends hub keeps them and hands them back on any device that signs in.
   Merging only adds: bits are OR-ed and the count takes the larger one, so nothing is ever lost, and a restore is quiet (no banner, no NEW tag). */
function exNudge() {
  try {
    frSoon(1500);
  } catch (e) {}
}
function exMerge(ex, cw) {
  let ch = 0;
  ex &= (1 << EXR.length) - 1;
  try {
    const o = JSON.parse(ld('gr-ex') || '{}');
    EXS |= (o && o[exKey()]) | 0;
  } catch (e) {}
  if (ex & ~EXS) {
    EXS |= ex;
    try {
      const o = JSON.parse(ld('gr-ex') || '{}') || {};
      o[exKey()] = EXS;
      sv('gr-ex', JSON.stringify(o));
    } catch (e) {}
    ch = 1;
  }
  if (cw > CWN) {
    CWN = Math.min(cw, 1e6);
    let o = {};
    try {
      o = JSON.parse(ld('gr-cw') || '{}') || {};
    } catch (e) {}
    o[exKey()] = CWN;
    sv('gr-cw', JSON.stringify(o));
    ch = 1;
  }
  if (ch)
    try {
      refreshSw();
      prgRender();
    } catch (e) {}
  return ch;
}
function exHas(k) {
  try {
    const i = EXR.findIndex(e => e[0] === k);
    return i >= 0 && !!(EXS & (1 << i));
  } catch (e) {
    return false;
  }
}
/* unlocked: by level; by an exclusive reward (ex = its key); bought in the Garage shop (ex = '$' and a shop id, 2.54); or either reaching
   the level or buying it sooner (ex = '~' and a shop id, 2.55) */
function okL(l, ex) {
  if (!ex) return PROG.lv >= l;
  if (ex[0] === '$') return shOwn(ex.slice(1));
  if (ex[0] === '~') return PROG.lv >= l || shOwn(ex.slice(1));
  return exHas(ex);
}
function exRewards(k) {
  const r = [];
  XCOL.forEach(x => {
    if (x[3] === k) r.push(x[2] + ' color');
  });
  STY.forEach(x => {
    if (x[2] === k) r.push(x[0] + ' trail');
  });
  GLOW.forEach(x => {
    if (x[3] === k) r.push(x[0] + ' glow');
  });
  DBR.forEach(x => {
    if (x[3] === k) r.push(x[0] + ' derez burst');
  });
  return r;
}
function exGrant(k, quiet) {
  const i = EXR.findIndex(e => e[0] === k);
  try {
    const o = JSON.parse(ld('gr-ex') || '{}');
    EXS |= (o && o[exKey()]) | 0;
  } catch (e) {}
  if (i < 0 || EXS & (1 << i)) return false;
  EXS |= 1 << i;
  exSave();
  nwAdd(exRewards(k));
  if (!quiet)
    try {
      banner('Exclusive unlocked: ' + EXR[i][1] + '  -  ' + exRewards(k).join(', '));
      SND.play('perk');
      if (run && P.alive) lvCelebrate(P, 0xffd23f, true);
    } catch (e) {}
  refreshSw();
  return true;
}
/* beating Claude on Hard: the Neural glow, and the Claude Slayer role in Discord when the rider is linked */
async function slayerWin(quiet) {
  exGrant('slayer', quiet);
  if (!quiet)
    banner(
      'CLAUDE SLAYER. You beat Claude on Hard. Neural glow unlocked' +
        (DL.linked ? ' and the Claude Slayer role is yours in Discord' : '; link Discord for the Claude Slayer role'),
      6000
    );
  const q = PRO.p[PRO.cur];
  if (!LIVE || !q || !q.key) return;
  try {
    await fetch('/dlink', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ a: 'slayer', k: q.key })
    });
  } catch (e) {}
}
function exCheck() {
  try {
    if (Date.now() < DXP_END) exGrant('founder');
    if (WNG.l.some(e => e.k === 'w')) exGrant('champ');
    if (DL.linked) exGrant('discord');
  } catch (e) {}
}
/* 2.38.3: the first check waits for the hub's answer (at most 10 s), so a rider signing in on a new device gets their exclusives back
   quietly instead of being handed Founder again as if it were new */
let exWait = 0;
function exFirst() {
  if (FR.on && !FR.snap && (exWait += 500) < 10000) return setTimeout(exFirst, 500);
  exCheck();
}
setTimeout(exFirst, 1500);
setInterval(exCheck, 15000);
function lvBadge(l) {
  const b = mkEl('span', 'lvb' + (tix(l) >= 0 ? ' t' + tix(l) : ''), String(l)),
    t = tierOf(l);
  b.style.color = t ? t[2] : '#bfeaf5';
  b.title = 'Level ' + l + ', ' + lvRank(l) + (t ? ', ' + t[1] + ' tier' : '');
  return b;
}
/* trail styles: every wall point gets its own bottom and top color, so the wall can fade, pulse, cycle or shimmer along its length.
   Pulse, Rainbow and God move with time; fxTick refreshes those walls a few times a second. */
function hsl2(h, o) {
  _tc.setHSL((((h % 360) + 360) % 360) / 360, 1, 0.58);
  o[0] = _tc.r;
  o[1] = _tc.g;
  o[2] = _tc.b;
}
function styFill(c, i, cl, o) {
  _tc.setHex(c.col);
  const r = _tc.r,
    g = _tc.g,
    b = _tc.b;
  let R = r,
    G = g,
    B = b,
    r2 = r,
    g2 = g,
    b2 = b;
  switch (c.sty) {
    case 1:
      r2 = r + (1 - r) * 0.85;
      g2 = g + (1 - g) * 0.85;
      b2 = b + (1 - b) * 0.85;
      break;
    case 2: {
      const s = (((i + Math.floor(fxT * 18)) / 8) | 0) % 2 ? 0.4 : 1;
      R = r * s;
      G = g * s;
      B = b * s;
      r2 = (r + (1 - r) * 0.55) * s;
      g2 = (g + (1 - g) * 0.55) * s;
      b2 = (b + (1 - b) * 0.55) * s;
      break;
    }
    case 3: {
      const h = i * 1.4 + fxT * 70;
      hsl2(h, _a);
      hsl2(h + 50, _z);
      R = _a[0];
      G = _a[1];
      B = _a[2];
      r2 = _z[0];
      g2 = _z[1];
      b2 = _z[2];
      break;
    }
    case 5: {
      const ph = (((i - fxT * 45) % 28) + 28) % 28;
      if (ph < 2.5) {
        R = G = B = r2 = g2 = b2 = 1;
      } else {
        R = r * 0.42;
        G = g * 0.42;
        B = b * 0.42;
        r2 = r + (1 - r) * 0.25;
        g2 = g + (1 - g) * 0.25;
        b2 = b + (1 - b) * 0.25;
      }
      break;
    }
    case 6: {
      const q = (i + Math.floor(fxT * 14)) % 16;
      if (q < 1) {
        R = G = B = r2 = g2 = b2 = 1;
      } else if ((i >> 2) % 2) {
        R = r * 0.22;
        G = g * 0.22;
        B = b * 0.22;
        r2 = r * 0.75;
        g2 = g * 0.75;
        b2 = b * 0.75;
      } else {
        r2 = r + (1 - r) * 0.45;
        g2 = g + (1 - g) * 0.45;
        b2 = b + (1 - b) * 0.45;
      }
      break;
    }
    case 7: {
      const h = i * 7 + fxT * 110,
        f = 0.6 + 0.4 * Math.sin(i * 0.8 + fxT * 8);
      hsl2(h, _a);
      hsl2(h + 140, _z);
      R = ((_a[0] + 0.6) / 1.6) * f;
      G = ((_a[1] + 0.6) / 1.6) * f;
      B = ((_a[2] + 0.6) / 1.6) * f;
      r2 = (_z[0] + 1.4) / 2.4;
      g2 = (_z[1] + 1.4) / 2.4;
      b2 = (_z[2] + 1.4) / 2.4;
      break;
    }
    case 8: {
      const q = (((i - Math.floor(fxT * 34)) % 16) + 16) % 16,
        h = q < 5 ? 1 - q / 5 : 0,
        k = (i >> 3) & 1 ? 0.5 : 0.32;
      R = r * k + (1 - r * k) * h * 0.9;
      G = g * k + (1 - g * k) * h * 0.9;
      B = b * k + (1 - b * k) * h * 0.9;
      r2 = r + (1 - r) * (0.2 + 0.7 * h);
      g2 = g + (1 - g) * (0.2 + 0.7 * h);
      b2 = b + (1 - b) * (0.2 + 0.7 * h);
      break;
    }
    case 9: {
      /* Duotone (2.54): your color below, the opposite color along the top */
      _tc.getHSL(_hs);
      _tc.setHSL((_hs.h + 0.5) % 1, 1, 0.62);
      r2 = _tc.r;
      g2 = _tc.g;
      b2 = _tc.b;
      break;
    }
    case 10: {
      /* Magma (2.54): molten bands flow back along the wall under a darker crust */
      const u = Math.sin(i * 0.35 - fxT * 2.2) * 0.5 + 0.5,
        v = Math.sin(i * 0.13 + fxT * 0.9) * 0.5 + 0.5,
        h = Math.min(1, u * 0.75 + v * 0.45);
      R = 1;
      G = 0.18 + 0.62 * h;
      B = 0.04 + 0.3 * h * h;
      r2 = 0.35 + 0.5 * h;
      g2 = 0.05 + 0.22 * h;
      b2 = 0.02;
      break;
    }
    case 11: {
      /* Nebula (2.54): violet, pink and blue clouds drift along the wall, with stars that twinkle */
      const h = 255 + 55 * Math.sin(i * 0.09 + fxT * 0.7) + 30 * Math.sin(i * 0.23 - fxT * 1.3),
        k = (Math.imul(i, 2654435761) >>> 0) % 97,
        st = k < 7 ? Math.max(0, Math.sin(fxT * 5 + k)) : 0;
      hsl2(h, _a);
      hsl2(h + 45, _z);
      R = Math.min(1, _a[0] * 0.5 + st);
      G = Math.min(1, _a[1] * 0.5 + st);
      B = Math.min(1, _a[2] * 0.5 + st);
      r2 = Math.min(1, _z[0] * 0.9 + st);
      g2 = Math.min(1, _z[1] * 0.9 + st);
      b2 = Math.min(1, _z[2] * 0.9 + st);
      break;
    }
    case 12: {
      /* Sunset (2.55): warm orange along the bottom fading to purple at the top; it does not move */
      R = 1;
      G = 0.42;
      B = 0.12;
      r2 = 0.62;
      g2 = 0.2;
      b2 = 0.85;
      break;
    }
    case 13: {
      /* Candy (2.55): pink and white stripes below, blue and white above; it does not move */
      const st = ((i / 3) | 0) % 2;
      R = st ? 1 : 0.62;
      G = st ? 0.2 : 0.62;
      B = st ? 0.62 : 0.66;
      r2 = st ? 0.62 : 0.3;
      g2 = st ? 0.62 : 0.62;
      b2 = st ? 0.66 : 1;
      break;
    }
    case 14: {
      /* Arctic (2.55): ice blue that shimmers, with glints that flash white */
      const s2 = Math.sin(i * 0.21 + fxT * 1.4) * 0.5 + 0.5,
        k = (Math.imul(i, 2654435761) >>> 0) % 89,
        sp = k < 6 ? Math.max(0, Math.sin(fxT * 6 + k * 1.7)) : 0;
      R = Math.min(1, 0.08 + 0.2 * s2 + sp);
      G = Math.min(1, 0.45 + 0.25 * s2 + sp);
      B = Math.min(1, 0.85 + 0.15 * s2);
      r2 = Math.min(1, 0.5 + sp);
      g2 = Math.min(1, 0.85 + sp);
      b2 = 1;
      break;
    }
    case 15: {
      /* Ocean (2.55): deep blue water, with white foam where the waves crest along the top */
      const wv = Math.sin(i * 0.32 - fxT * 3) * 0.5 + 0.5,
        f = wv * wv * wv * wv,
        d = Math.sin(i * 0.11 + fxT * 0.8) * 0.5 + 0.5;
      R = 0.02;
      G = 0.2 + 0.2 * d;
      B = 0.6 + 0.3 * d;
      r2 = 0.1 + 0.9 * f;
      g2 = 0.55 + 0.45 * f;
      b2 = 1;
      break;
    }
    case 16: {
      /* Venom (2.55): dark purple below, acid green above that bubbles, with bright blips */
      const n = Math.sin(i * 0.5 + fxT * 4) * Math.sin(i * 0.17 - fxT * 2.3),
        k = (Math.imul(i + Math.floor(fxT * 8), 2654435761) >>> 0) % 61,
        bl = k < 3 ? 1 : 0;
      R = 0.4 + 0.15 * n;
      G = 0.05;
      B = 0.55 + 0.2 * n;
      r2 = Math.min(1, 0.45 + 0.2 * n + 0.55 * bl);
      g2 = 1;
      b2 = Math.min(1, 0.1 + 0.85 * bl);
      break;
    }
    case 17: {
      /* Borealis (2.55): green curtains of the northern lights fold and drift, purple along the top */
      const h = 140 + 25 * Math.sin(i * 0.05 + fxT * 0.6) + 15 * Math.sin(i * 0.13 - fxT * 0.9),
        f = 0.6 + 0.4 * Math.sin(i * 0.4 + Math.sin(fxT * 0.8 + i * 0.07) * 3);
      hsl2(h, _a);
      hsl2(285 + 25 * Math.sin(i * 0.08 - fxT * 0.7), _z);
      R = _a[0] * f;
      G = _a[1] * f;
      B = _a[2] * f;
      r2 = _z[0] * 0.75;
      g2 = _z[1] * 0.75;
      b2 = _z[2] * 0.75;
      break;
    }
    case 4: {
      if ((i + Math.floor(fxT * 34)) % 26 < 3) {
        R = G = B = r2 = g2 = b2 = 1;
      } else {
        R = 1;
        G = 0.74 + 0.12 * Math.sin(i * 0.2 + fxT * 3);
        B = 0.12;
        hsl2(fxT * 80 + i * 3, _z);
        r2 = (1 + _z[0]) / 2;
        g2 = (0.95 + _z[1]) / 2;
        b2 = (0.62 + _z[2]) / 2;
      }
      break;
    }
  }
  cl[o] = R;
  cl[o + 1] = G;
  cl[o + 2] = B;
  cl[o + 3] = r2;
  cl[o + 4] = g2;
  cl[o + 5] = b2;
}
function setSty(c, s) {
  s = s | 0;
  if (s < 0 || s >= STY.length) s = 0;
  if (c.sty === s) return;
  c.sty = s;
  const m = c.tm.material;
  m.vertexColors = !!s;
  m.color.setHex(s ? 0xffffff : c.col);
  m.needsUpdate = true;
  trailFill(c);
}
function restyle(c) {
  trailFill(c);
}
/* tier effects: from level 10 a rider gets stronger visuals with every tier, and level 100 is God Tier. Everyone in the match sees them. */
function tix(l) {
  let k = -1;
  for (let i = 0; i < TIER.length; i++) if (l >= TIER[i][0]) k = i;
  return k;
}
function auraSet(c, k) {
  if (!SET.fx) k = -1;
  if (c.fxk === k) return;
  c.fxk = k;
  if (c.aura) {
    c.g.remove(c.aura);
    disp(c.aura);
    c.aura = null;
  }
  if (k < 0) return;
  const A = new T.Group(),
    u = A.userData,
    col = AURA_COL[k];
  const add = (geo, color, op, y, par) => {
    const m = new T.Mesh(
      geo,
      new T.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: op,
        blending: T.AdditiveBlending,
        depthWrite: false,
        side: T.DoubleSide
      })
    );
    m.userData.fx = 1;
    m.position.y = y;
    m.frustumCulled = false;
    (par || A).add(m);
    return m;
  };
  const sz = 1 + k * 0.08;
  u.r1 = add(new T.RingGeometry(1.05 * sz, 1.5 * sz, 40), col, 0.5, 0.07);
  u.r1.rotation.x = -Math.PI / 2;
  if (k >= 1) {
    u.r2 = add(new T.RingGeometry(1.7, 1.82, 40), col, 0.4, 0.08);
    u.r2.rotation.x = -Math.PI / 2;
  }
  const n = [0, 0, 2, 4, 4, 6][k];
  if (n) {
    u.orb = new T.Group();
    u.orb.position.y = 1.2;
    A.add(u.orb);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2,
        m = add(new T.OctahedronGeometry(0.17 + k * 0.015), k === 5 ? 0xffffff : col, 0.95, Math.sin(i * 1.7) * 0.3, u.orb);
      m.position.x = Math.cos(a) * 1.75;
      m.position.z = Math.sin(a) * 1.75;
    }
  }
  if (k >= 4) {
    const R = 0.7 + (k - 4) * 0.12;
    u.halo = add(new T.TorusGeometry(R, 0.05, 6, 36), k === 5 ? 0xffd23f : col, 0.9, 3.05);
    u.halo.rotation.x = Math.PI / 2;
    for (let i = 0; i < (k === 5 ? 4 : 3); i++) {
      const a = (i / (k === 5 ? 4 : 3)) * Math.PI * 2,
        m = add(new T.OctahedronGeometry(0.11), 0xffffff, 1, 0, u.halo);
      m.position.set(Math.cos(a) * R, Math.sin(a) * R, 0);
    }
  }
  if (k === 5) {
    u.halo2 = add(new T.TorusGeometry(1.05, 0.035, 6, 36), 0xffffff, 0.7, 3.05);
    u.halo2.rotation.x = Math.PI / 2 + 0.5;
    u.beam = add(new T.CylinderGeometry(0.1, 0.3, 70, 10, 1, true), 0xffd23f, 0.2, 35);
  }
  c.g.add(A);
  c.aura = A;
}
function auraTick(c, t) {
  const A = c.aura,
    u = A.userData,
    k = c.fxk;
  u.r1.material.opacity = 0.34 + 0.2 * Math.sin(t * 3 + c.k);
  if (u.r2) {
    const f = (t * 0.8 + c.k) % 1;
    u.r2.scale.setScalar(1 + f * 0.45);
    u.r2.material.opacity = 0.5 * (1 - f);
  }
  if (u.orb) u.orb.rotation.y = t * (1.5 + k * 0.3);
  if (u.halo) {
    u.halo.rotation.z = t * 1.6;
    if (k === 5) {
      u.halo.material.color.setHSL(0.1 + 0.05 * Math.sin(t * 2), 1, 0.6);
      u.halo2.rotation.y = -t * 1.9;
    }
  }
  if (u.beam) u.beam.material.opacity = 0.14 + 0.08 * Math.sin(t * 4);
}
function fxAll() {
  for (const c of C) {
    const l = c === P ? PROG.lv : c.kind === 'remote' ? c.lv | 0 : 0;
    c.fxk = undefined;
    auraSet(c, l ? tix(l) : -1);
  }
}

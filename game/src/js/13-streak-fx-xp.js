/* killstreak effects (your own screen): the screen edge heats up with your streak and pulses on every derez, embers fly off you from a streak of 5,
   every derez sends out a shockwave, and a ready shield shows as a bubble. All of it follows the Rider effects setting. */
const STK_COL = [0x19e6ff, 0x19e6ff, 0xfff3c4, 0xff7a1a, 0x8c6bff],
  HVO = [0, 0.28, 0.36, 0.46, 0.56];
let hvK = -1,
  emT = 0,
  shB = null;
const stkK = s => (s >= 12 ? 4 : s >= 8 ? 3 : s >= 5 ? 2 : s >= 3 ? 1 : 0);
function hvSet() {
  const e = $('hv');
  if (!e) return;
  const st = run && P.alive && SET.fx ? P.streak | 0 : 0,
    k = st >= 3 ? stkK(st) : -1;
  if (k === hvK) return;
  hvK = k;
  if (k < 0) {
    e.style.opacity = 0;
    return;
  }
  e.style.setProperty('--hc', '#' + STK_COL[k].toString(16).padStart(6, '0'));
  e.style.opacity = HVO[k];
}
function hvPulse() {
  const e = $('hv');
  if (!e || hvK < 0 || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
  e.style.transition = 'none';
  e.style.opacity = 0.95;
  void e.offsetWidth;
  e.style.transition = 'opacity .7s';
  e.style.opacity = HVO[hvK];
}
function shock(p, col, sc) {
  if (!SET.fx || !p) return;
  const m = new T.Mesh(
    SHG,
    new T.MeshBasicMaterial({
      color: col,
      transparent: true,
      opacity: 0.9,
      blending: T.AdditiveBlending,
      depthWrite: false,
      side: T.DoubleSide
    })
  );
  m.position.set(p.x, 0.5, p.z);
  m.rotation.x = -Math.PI / 2;
  m.userData = { v: new T.Vector3(), l: 0.8, sh: sc || 18, o: 0.85 };
  S.add(m);
  PR.push(m);
}
function mkShield(col) {
  col = col || 0x7ff0ff;
  const mk = (g, o, w) => {
    const m = new T.Mesh(
      g,
      new T.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: o,
        blending: T.AdditiveBlending,
        depthWrite: false,
        side: T.DoubleSide,
        wireframe: !!w
      })
    );
    m.userData.fx = 1;
    m.frustumCulled = false;
    return m;
  };
  const G = new T.Group();
  G.userData.fx = 1;
  G.userData.f = mk(new T.SphereGeometry(1, 18, 12), 0.12);
  G.userData.w = mk(new T.IcosahedronGeometry(1.02, 2), 0.5, true);
  G.add(G.userData.f, G.userData.w);
  G.scale.setScalar(2.7);
  G.position.y = 1.2;
  return G;
}
function shieldAnim(G, t, on) {
  G.visible = !!on;
  if (on) {
    G.userData.f.material.opacity = 0.1 + 0.05 * Math.sin(t * 5);
    G.userData.w.material.opacity = 0.4 + 0.15 * Math.sin(t * 3);
    G.rotation.y = t * 0.8;
  }
}
function ember(p, h, k) {
  const m = new T.Mesh(PG, new T.MeshBasicMaterial({ color: STK_COL[k], transparent: true })),
    a = h + Math.PI;
  m.position.set(
    p.x + Math.sin(a) * 1.6 + (Math.random() - 0.5) * 1.4,
    0.6 + Math.random() * 1.2,
    p.z + Math.cos(a) * 1.6 + (Math.random() - 0.5) * 1.4
  );
  m.userData = { v: new T.Vector3((Math.random() - 0.5) * 8, 6 + Math.random() * 10, (Math.random() - 0.5) * 8), l: 0.6 };
  S.add(m);
  PR.push(m);
}
/* the same effects on the other riders you can see: a pulsing streak ring, embers from a streak of 5, a shield bubble, and a pulse when their streak grows */
function rstk(c, t) {
  const on = SET.fx && run && c.alive && c.g.visible && !c.off,
    st = c.streak | 0,
    k = on && st >= 3 ? stkK(st) : 0,
    near = on && Math.hypot(c.p.x - P.p.x, c.p.z - P.p.z) < 260;
  if (k && near) {
    let m = c.skr;
    if (!m) {
      m = c.skr = new T.Mesh(
        new T.RingGeometry(2.1, 2.45, 40),
        new T.MeshBasicMaterial({
          color: STK_COL[k],
          transparent: true,
          opacity: 0.6,
          blending: T.AdditiveBlending,
          depthWrite: false,
          side: T.DoubleSide
        })
      );
      m.userData.fx = 1;
      m.userData.k = k;
      m.rotation.x = -Math.PI / 2;
      m.position.y = 0.09;
      m.frustumCulled = false;
      c.g.add(m);
    }
    m.visible = true;
    if (m.userData.k !== k) {
      m.userData.k = k;
      m.material.color.setHex(STK_COL[k]);
    }
    m.material.opacity = 0.4 + 0.25 * Math.sin(t * 4);
    m.scale.setScalar(1 + 0.06 * k + 0.05 * Math.sin(t * 6));
  } else if (c.skr) c.skr.visible = false;
  const sb = near && !!c.sd;
  if (sb && !c.shb) {
    c.shb = mkShield();
    c.g.add(c.shb);
  }
  if (c.shb) shieldAnim(c.shb, t, sb);
  if (near && st >= 5 && t - (c.emT || 0) > (st >= 12 ? 0.05 : st >= 8 ? 0.07 : 0.1)) {
    c.emT = t;
    ember(c.p, c.a, k);
  }
}
/* 2.70: a bot's shield (the Shield item, or its 12-kill streak shield) shows as a bubble on every screen (c.sd: set by the host, and
   sent to the others in ax) */
function aiShb(c, t) {
  const sb = SET.fx && run && c.alive && c.g.visible && !c.off && !!c.sd && Math.hypot(c.p.x - P.p.x, c.p.z - P.p.z) < 260;
  if (sb && !c.shb) {
    c.shb = mkShield();
    c.g.add(c.shb);
  }
  if (c.shb) shieldAnim(c.shb, t, sb);
}
function rkp(c) {
  if (Math.hypot(c.p.x - P.p.x, c.p.z - P.p.z) < 300)
    shock(c.p, STK_COL[Math.max(1, stkK(c.streak | 0))], 12 + Math.min(c.streak | 0, 12) * 1.5);
}
function streakFx(t) {
  const on = run && !paused && P.alive && SET.fx,
    sb = on && shield && !(shieldT && shieldT - now < 2 && ((now * 8) | 0) % 2 === 1); /* an item Shield blinks in its last two seconds */
  if (sb && !shB) {
    shB = mkShield();
    P.g.add(shB);
  }
  if (shB) shieldAnim(shB, t, sb);
  const st = P.streak | 0;
  if (on && st >= 5 && t - emT > (st >= 12 ? 0.03 : st >= 8 ? 0.04 : 0.06)) {
    emT = t;
    ember(P.p, P.a, stkK(st));
  }
  for (const c of C)
    if (c.kind === 'remote') rstk(c, t);
    else if (c.kind === 'ai') aiShb(c, t);
}
function fxTick(ts) {
  const t = ts / 1000,
    dt = Math.min(0.1, Math.max(0, t - (fxPrev || t)));
  fxPrev = t;
  fxT = t;
  streakFx(t);
  const upd = t - fxLast > 0.08;
  if (upd) fxLast = t;
  for (const c of C) {
    if (c.aura && c.g.visible) auraTick(c, t);
    if (upd && !STY_STILL.has(c.sty) && c.pts.length > 1) trailFill(c);
    arcTick(c, t);
    glowTick(c, t, dt);
    whTick(c, t, dt);
    paintTick(c, t);
    phTick(c, t);
    mineSync(c, t);
    zoneSync(c, t);
  }
  bxTick(t);
  lzTick();
  if (fxPts && fxAct > 0) {
    fxAct -= dt;
    /* 2.71.6: the screen's height in pixels, not the canvas's (a phone's is lower with the glow on), so sparks keep their size */
    fxPts.material.uniforms.sc.value = Math.floor(rsH * rsPB) / (2 * Math.tan((cam.fov * Math.PI) / 360));
    fxStep(dt);
    if (fxAct <= 0) fxPts.visible = false;
  }
}
/* colors: a rider color you have not unlocked yet cannot be picked */
function setCol(c, quiet) {
  myCol = c;
  sv('gr-col', c);
  recolor(P, c);
  syncProf();
  if (!quiet) gDirty = true;
  if (LIVE) {
    const q = PRO.p[PRO.cur];
    if (q) q.c = c;
  }
  try {
    if (lob.r) lob.r.presence({ col: myCol }).catch(() => {});
  } catch (e) {}
}
function refreshSw() {
  if ($('prg') && $('prg').style.display === 'block') prgRender();
}
/* the progress of the rider name in use: kept in that name's profile on the live site, and in this browser (plus the leaderboard doc) in Claude */
function progBind(q) {
  if (!q.d) {
    q.d = 1;
    q.x = Math.min(SEEDMAX, Math.floor((q.k | 0) * SEEDK));
    PROG.seedAmt = q.x;
  } else PROG.seedAmt = 0; /* career derezzes from before levels existed count as XP, once */
  PROG.xp = Math.max(0, Math.min(MAXXP, q.x | 0));
  PROG.lv = lvOf(PROG.xp);
  exLoad();
  PROG.sty = q.s | 0;
  if (!STY[PROG.sty] || !okL(STY[PROG.sty][1], STY[PROG.sty][2])) PROG.sty = 0;
  PROG.gfx = q.gf | 0;
  PROG.bfx = q.bf | 0;
  fxClamp();
  PROG.em = Math.max(0, Math.min(63, q.em | 0)); /* 2.60: emblem and calling card (checked against the lists when drawn) */
  PROG.cc = Math.max(0, Math.min(63, q.cc | 0));
  PROG.hide = q.h ? 1 : 0;
  progAcc = 0;
  q.x = PROG.xp;
  setSty(P, PROG.sty);
  const c = colMig(q.c);
  if (c && PAL.includes(c) && colOK(c)) {
    if (c !== myCol) setCol(c, true);
  } else if (!colOK(myCol)) setCol(BASEPAL[0], true);
  refreshSw();
  FR.snap = null;
  FR.code = '';
  FR.seen = null;
  progUI();
  /* 2.78: nothing of the last rider stays on screen: this rider's shop items, wheels and body (shCur loads them when the rider changed), no
     coins until their own wallet answers, and their own challenges and link state, asked for again */
  shCur();
  mcoinShow();
  if (typeof CHL !== 'undefined' && CHL) {
    CHL.srv = null;
    CHL.fail = false;
  }
  if (typeof DL !== 'undefined' && DL) {
    DL.linked = null;
    DL.name = '';
    DL.code = '';
    setTimeout(() => {
      dlBadge();
      dlState();
      chLoad();
    }, 300);
  }
  frBadge();
  if (FR.on) frSoon(300);
}
function progLocalInit() {
  let o = null;
  try {
    o = JSON.parse(ld('gr-xp') || 'null');
  } catch (e) {}
  o = o && typeof o === 'object' ? o : {};
  PROG.xp = Math.max(0, Math.min(MAXXP, Math.floor(+o.x || 0)));
  PROG.lv = lvOf(PROG.xp);
  exLoad();
  PROG.sty = o.s | 0;
  if (!STY[PROG.sty] || !okL(STY[PROG.sty][1], STY[PROG.sty][2])) PROG.sty = 0;
  PROG.gfx = o.g | 0;
  PROG.bfx = o.e | 0;
  fxClamp();
  PROGL.d = o.d ? 1 : 0;
  setSty(P, PROG.sty);
  if (!colOK(myCol)) setCol(BASEPAL[0], true);
  refreshSw();
  progUI();
  const save = () => sv('gr-xp', JSON.stringify({ x: PROG.xp, s: PROG.sty, g: PROG.gfx, e: PROG.bfx, d: PROGL.d }));
  setInterval(save, 5000);
  addEventListener('pagehide', save);
  addEventListener('visibilitychange', () => {
    if (document.hidden) save();
  });
}
/* Claude version: the leaderboard document carries the XP too, and the career derezzes seed it once */
function progDoc(v) {
  if (LIVE) return;
  const dx = Math.max(0, Math.floor(+v.xp || 0));
  if (!PROGL.d && dx === 0 && PROG.xp === 0) {
    PROG.xp = Math.min(SEEDMAX, Math.floor(gKills * SEEDK));
    PROG.seedAmt = PROG.xp;
  }
  PROGL.d = 1;
  if (dx > PROG.xp) PROG.xp = Math.min(MAXXP, dx);
  PROG.lv = lvOf(PROG.xp);
  refreshSw();
  progUI();
  gDirty = true;
}
/* XP: derezzes, surviving and wins */
function xpAdd(n, why) {
  if (why === 'derez') {
    chAdd('kill', 1);
    chAdd('human', 1);
  } else if (why === 'bot') chAdd('kill', 1);
  else if (why === 'match win') chAdd('round', 1);
  else if (why === 'duel win') chAdd('duel', 1);
  n = Math.round(n * xpMul());
  if (!(n > 0)) return;
  const o = PROG.lv;
  PROG.xp = Math.min(MAXXP, PROG.xp + n);
  PROG.lv = lvOf(PROG.xp);
  if (!LIVE) gDirty = true;
  if (why) xpFlash(n, why);
  progUI();
  if (PROG.lv > o) levelUp(o, PROG.lv);
  if (o < RKLV && PROG.lv >= RKLV && run && !duel)
    setTimeout(() => say('Level ' + RKLV + ': the bots now ride at full strength', 4000), 2600); /* 2.66.4 */
}
/* double XP week (2.14.1): every XP gain is doubled until DXP_END (the end of December 21 in Alaska), and the main menu says so */
const DXP_END = Date.UTC(2026, 11, 22, 9, 0, 0),
  dxpOn = () => Date.now() < DXP_END && !window.GR_NODXP;

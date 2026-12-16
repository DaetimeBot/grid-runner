/* ===== lag compensation =====
   A rider's new wall reaches your screen one trip across the network after it was laid, so you can drive through the spot before the wall is
   even drawn for you. Whenever a wall point of another rider appears, this looks back over the last moments of your own ride: if you were on
   that spot at a time when the wall already existed, you ran into it. The look-back is the one-way network time from both riders' pings plus 0.03 s. A remote wall really shows up about 0.07 s later than the
   network alone (the sending delay of about 0.035 s plus the other rider's glide of about 0.033 s on your screen; 2.11.1 cut the glide from 0.07 s), so this is roughly 0.04 s too short on purpose: a rider who passed first never
   dies, and the one who was later by more than about 0.04 s does. */
const PH = [];
let LAGC = true;
function phPush(t, x, z) {
  PH.push({ t, x, z });
  while (PH.length > 1 && PH[0].t < t - 0.8) PH.shift();
}
function lagOf(c) {
  const me = pingMs();
  if (!(me > 0)) return 0;
  const o = c.pg > 0 ? c.pg : me;
  return Math.min(0.4, (me + o) / 2000 + 0.03);
}
function segD2(px, pz, ax, az, bx, bz) {
  const dx = bx - ax,
    dz = bz - az,
    l = dx * dx + dz * dz;
  let u = l > 1e-9 ? ((px - ax) * dx + (pz - az) * dz) / l : 0;
  u = u < 0 ? 0 : u > 1 ? 1 : u;
  const x = ax + dx * u - px,
    z = az + dz * u - pz;
  return x * x + z * z;
}
function retro(c, q) {
  if (!LAGC || !run || paused || duel || !P.alive || PH.length < 2) return;
  const W = lagOf(c);
  if (W <= 0) return;
  const t0 = now - W;
  let got = false;
  for (let i = PH.length - 1; i > 0; i--) {
    const a = PH[i];
    if (a.t < t0) break;
    if (segD2(q.x, q.z, a.x, a.z, PH[i - 1].x, PH[i - 1].z) < 1.3) {
      got = true;
      break;
    }
  }
  if (!got || now < invT) return;
  if (shield) {
    shield = false;
    invT = now + 0.8;
    say('Shield blocked a hit');
    SND.play('shield');
    shock(P.p, 0x9fe9ff, 26);
    return;
  }
  kill(P, c);
}
function spawn(c, first) {
  /* pick a free spot AND a heading with lots of open road ahead and room to turn, so nobody spawns facing a wall */
  let bx = null,
    bs = -1e9;
  for (let k = 0; k < 70 && bs < 175; k++) {
    const a = Math.random() * 6.283,
      d = c.isP ? (first ? Math.random() * 220 : 30 + Math.random() * 60) : 90 + Math.random() * 110,
      b = c.isP ? (first ? { x: 0, z: 0 } : c.p) : P.p,
      x = b.x + Math.cos(a) * d,
      z = b.z + Math.sin(a) * d;
    if (Math.abs(x) > HALF - 40 || Math.abs(z) > HALF - 40 || !free(x, z) || (k < 50 && !apart(c, x, z))) continue;
    for (let q = 0; q < 4; q++) {
      const h = (q * Math.PI) / 2,
        f = clr(x, z, h, 170),
        sd = Math.max(clr(x, z, h + Math.PI / 2, 60), clr(x, z, h - Math.PI / 2, 60)),
        sc = f + 0.5 * sd + Math.random() * 8;
      if (sc > bs) {
        bs = sc;
        bx = { x, z, h };
      }
    }
  }
  if (!bx) {
    const m = HALF - 40,
      x = Math.max(-m, Math.min(m, c.isP ? c.p.x : P.p.x + 100)),
      z = Math.max(-m, Math.min(m, c.isP ? c.p.z : P.p.z + 100));
    bx = { x, z, h: Math.abs(x) > Math.abs(z) ? (x > 0 ? -Math.PI / 2 : Math.PI / 2) : z > 0 ? Math.PI : 0 };
  }
  c.p.set(bx.x, 0, bx.z);
  c.a = bx.h;
  c.v = 52;
  c.slip = 0;
  c.slipT = 0;
  c.alive = true;
  c.g.visible = true;
  clearPts(c);
  c.geo.setDrawRange(0, 0);
  c.g.position.copy(c.p);
  c.g.rotation.y = c.a;
  c.va = c.a;
  c.lean = 0;
  if (c.isP) {
    PH.length = 0;
    specOn = false;
    invT = Math.max(invT, now + (rkOf(P) ? 3 : 1.1)); /* 2.66.4: 3 seconds for a new rider */
    SND.play('spawn');
  } else c.inv = now + 1.1;
}
/* particles */
const PR = [];
const PG = new T.BoxGeometry(0.35, 0.35, 0.35);
function burst(p, col, k, bs) {
  k = k === undefined || k === null ? -1 : k;
  const fx = SET.fx && k >= 0,
    st = SET.fx && bs > 0 && bs < DBR.length ? bs : 0,
    n = st ? 0 : 28 + (fx ? (k + 1) * 12 : 0),
    sp = fx ? 1 + k * 0.15 : 1;
  if (st) burstFx(st, p, col); /* a chosen burst replaces the plain cubes; tier rings below still play */
  if (LKREADY) {
    /* 2.68: a white flash and a ring of light across the floor */
    const f = new T.Mesh(
      SPG,
      new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, blending: T.AdditiveBlending, depthWrite: false })
    );
    f.position.set(p.x, 0.9, p.z);
    f.scale.setScalar(0.6);
    f.userData = { v: new T.Vector3(), l: 1, sh: 1.8, o: 0.6, kd: 6 };
    S.add(f);
    PR.push(f);
    lkPulse(p.x, p.z, col, 0.8);
  }
  for (let i = 0; i < n; i++) {
    let c = col;
    if (fx && k >= 1 && i % 2) c = k === 5 ? [0xffd23f, 0xffffff, 0xff6bd6, 0x7ff0ff][i % 4] : AURA_COL[k];
    /* 2.68: glowing shards of every size from the whole bike, white-hot for a moment, tumbling as they fly */
    const m = new T.Mesh(
      PG,
      new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: T.AdditiveBlending, depthWrite: false })
    );
    m.position.set(p.x + (Math.random() - 0.5) * 1.4, 0.35 + Math.random() * 1.1, p.z + (Math.random() - 0.5) * 1.4);
    m.scale.setScalar(0.4 + Math.random() * 0.9);
    m.rotation.set(Math.random() * 3, Math.random() * 3, 0);
    m.userData = {
      v: new T.Vector3((Math.random() - 0.5) * 30 * sp, Math.random() * 18 * sp + (fx && k === 5 ? 8 : 0), (Math.random() - 0.5) * 30 * sp),
      l: 1,
      rv: new T.Vector3((Math.random() - 0.5) * 16, (Math.random() - 0.5) * 16, (Math.random() - 0.5) * 16),
      wc: c
    };
    S.add(m);
    PR.push(m);
  }
  if (fx && k >= 1) {
    const w = (g, c, sc, y, o) => {
      const m = new T.Mesh(
        g,
        new T.MeshBasicMaterial({
          color: c,
          transparent: true,
          opacity: 0.9,
          blending: T.AdditiveBlending,
          depthWrite: false,
          side: T.DoubleSide
        })
      );
      m.position.set(p.x, y, p.z);
      if (g === SHG) m.rotation.x = -Math.PI / 2;
      m.userData = { v: new T.Vector3(), l: 1, sh: sc, o: o || 0.85 };
      S.add(m);
      PR.push(m);
    };
    w(SHG, AURA_COL[k], 10 + k * 5, 0.4);
    if (k >= 4) w(SHG, 0xffffff, 22 + k * 4, 0.5);
    if (k === 5) {
      w(SHG, 0xffd23f, 60, 0.6);
      w(SPG, 0xffe28a, 9, 0.8, 0.35);
    }
  }
}
const $ = id => document.getElementById(id);
let mt;
let hintT = 0;
function showHint() {
  const h = $('hint');
  /* 2.66.5: not under a banner that is already showing (a banner hides the tip; the other way round they lay on top of each other) */
  if (!SET.tips || $('chl').childElementCount || $('pk').style.opacity === '1') {
    h.style.opacity = 0;
    return;
  }
  h.innerHTML =
    /* 2.77: until the first box, how to get an item */
    (!duel && !tnOn() && !admNoItems() && ld('gr-itb') !== '1' ? 'Ride through a ? box to get an item<br>' : '') +
    (duel
      ? LIVE
        ? 'Menu: use the button at top right'
        : 'Global leaderboard: move the mouse for the button at top left'
      : IS_MOBILE
        ? 'Leaderboards, chat and settings: tap Menu at top left'
        : KB.LB.find(Boolean)
          ? LBW + ': hold <kbd>' + kLabel(KB.LB.find(Boolean)) + '</kbd>'
          : LBW + ': move the mouse for the ' + BW + ' at top left') +
    (IS_MOBILE
      ? ''
      : (KB.CH.some(Boolean)
          ? '<br>Chat: press ' +
            KB.CH.filter(Boolean)
              .map(c => '<kbd>' + kLabel(c) + '</kbd>')
              .join(' or ')
          : '<br>Chat: use the Chat button') +
        (!IS_MOBILE && KB.QC.some(Boolean) ? '<br>Quick chat: press <kbd>' + kLabel(KB.QC.find(Boolean)) + '</kbd>' : '') +
        /* 2.66.3: the menu buttons fade while you ride and come back with the mouse */
        (!duel && KB.LB.find(Boolean) ? '<br>Menu buttons: move the mouse' : ''));
  h.style.opacity = 1;
  clearTimeout(hintT);
  hintT = setTimeout(() => {
    h.style.opacity = 0;
  }, 7000);
}
function say(t, ms, pickup = false) {
  const m = $('msg');
  /* Only the current pickup owns the opt-out. A newer game message always takes its place. */
  m.toggleAttribute('data-pickup', pickup);
  m.textContent = t;
  /* 2.65.2: this line is part of the riding screen, which is hidden while the main menu is open, so messages there ("Welcome", a reward,
     "Friend request sent") were never seen. On the menu the message is a banner on its own box instead, up longer for long ones. */
  if (document.body.classList.contains('inmenu')) {
    m.style.opacity = 0;
    return banner(t, ms || Math.max(2600, t.length * 60));
  }
  m.style.opacity = 1;
  clearTimeout(mt);
  mt = setTimeout(() => {
    m.style.opacity = 0;
    m.removeAttribute('data-pickup');
  }, ms || 2200);
}

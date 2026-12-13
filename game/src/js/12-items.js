/* ===== item boxes (2.8). 24 boxes sit at fixed spots, the same on every screen (the spots come from a small integer hash of the arena size, nothing is random).
   Drive through one and an item rolls; riders who are behind get the better ones. A box someone takes is gone for everybody for 10 seconds: the taker's presence carries
   ib=[counter, box] and every screen hides it. Mines (mn) and the Pulse (pu) travel the same way. Like walls, every hit is decided on the screen of the rider it hits.
   2.70: the bots pick up and use items too (aiItems, run by the game that hosts them, which sends their item events in ax and their
   mines in am). Item counts go to /items (IST, itStatSend). 2.71: the box types of 2.70.0 (red Attack, blue Defense, green Movement)
   are gone again: every box is a rainbow mystery box that can give any of the seven items. ===== */
const BXN = 24,
  BXR = 10,
  MINEL = 30,
  MINER = 5.5,
  MINED = 26; /* 2.77: how far ahead a Mine lands (mineSpot; the Item guide and the landing ring use it too) */
const bh = n => {
  n = Math.imul(n ^ (n >>> 15), n | 1);
  n ^= n + Math.imul(n ^ (n >>> 7), n | 61);
  return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
};
const ITI = [
  null,
  '<path d="M4 6l7 6-7 6M12 6l7 6-7 6"/>',
  '<path d="M12 3l7 3v5c0 5-3.2 8.2-7 10-3.8-1.8-7-5-7-10V6z"/>',
  '<circle cx="12" cy="12" r="8" stroke-dasharray="3.2 3"/><circle cx="12" cy="12" r="2.6"/>',
  '<circle cx="12" cy="12" r="4.5"/><path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4M5.3 5.3l2.8 2.8M15.9 15.9l2.8 2.8M18.7 5.3l-2.8 2.8M8.1 15.9l-2.8 2.8"/>',
  '<circle cx="12" cy="12" r="2"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="10"/>',
  '<path d="M2.5 12h15M14.5 7.5l5.5 4.5-5.5 4.5"/>',
  '<path d="M4 20h16M7.5 16.5L16 8l3 3-8.5 8.5H7.5z"/>'
];
const BX = [],
  BXG = new T.BoxGeometry(4.4, 4.4, 4.4),
  BXE = new T.EdgesGeometry(BXG),
  BXB = new T.CylinderGeometry(0.7, 0.7, 36, 10, 1, true);
let bxHalf = 0,
  BXQ = null;
/* the box's picture (white, tinted by its material): a frame and a question mark */
function bxTex() {
  if (BXQ) return BXQ;
  const c = document.createElement('canvas');
  c.width = c.height = 96;
  const x = c.getContext('2d');
  x.fillStyle = 'rgba(255,255,255,.22)';
  x.fillRect(0, 0, 96, 96);
  x.strokeStyle = '#fff';
  x.lineWidth = 7;
  x.strokeRect(5, 5, 86, 86);
  x.fillStyle = '#fff';
  x.font = '800 70px Orbitron,Arial,sans-serif';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText('?', 48, 52);
  return (BXQ = new T.CanvasTexture(c));
}
function bxTowerAt(x, z) {
  const cx = Math.round(x / CH),
    cz = Math.round(z / CH);
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++) {
      const t = twk(cx + i, cz + j);
      if (t && Math.abs(x - t.x) < t.s / 2 + 4 && Math.abs(z - t.z) < t.s / 2 + 4) return true;
    }
  return false;
}
function bxFree(b) {
  if (!b.g) return;
  S.remove(b.g);
  b.g.traverse(n => {
    if (n.material) n.material.dispose();
  });
  b.g = null;
}
function bxLayout() {
  for (const b of BX) bxFree(b);
  BX.length = 0;
  const m = HALF - 90;
  let id = 0;
  for (let gx = 0; gx < 3; gx++)
    for (let gz = 0; gz < 3; gz++) {
      if (gx === 1 && gz === 1) continue; /* the middle is where riders start */
      const s = gx * 3 + gz + 1,
        fx = (gx - 1) * 0.62 + (bh(s * 7 + 1) - 0.5) * 0.3,
        fz = (gz - 1) * 0.62 + (bh(s * 7 + 2) - 0.5) * 0.3,
        a = bh(s * 7 + 3) * Math.PI;
      for (let k = -1; k <= 1; k++) {
        let x = fx * m + Math.sin(a) * k * 8,
          z = fz * m + Math.cos(a) * k * 8;
        for (let q = 0; q < 12 && bxTowerAt(x, z); q++) {
          const d = (q % 2 ? -1 : 1) * (1 + (q >> 1)) * 10;
          x += Math.cos(a) * d;
          z -= Math.sin(a) * d;
        } /* a tower in the way: slide along the row */
        BX.push({ x, z, id: id++, until: 0, gone: false, g: null, t0: -9 });
      }
    }
  bxHalf = HALF;
}
function bxMk(b) {
  const G = new T.Group(),
    CG = new T.Group(),
    am = (o, map) =>
      new T.MeshBasicMaterial({
        map: map || null /* 2.68: undefined made three.js warn in the console for every box */,
        color: 0xffffff,
        transparent: true,
        opacity: o,
        blending: T.AdditiveBlending,
        depthWrite: false,
        side: T.DoubleSide
      });
  const cube = new T.Mesh(BXG, am(0.9, bxTex())),
    edge = new T.LineSegments(BXE, new T.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95 })),
    disc = new T.Mesh(GLG, am(0.85, glTex())),
    beam = new T.Mesh(BXB, am(0.16));
  CG.add(cube, edge);
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.3;
  disc.scale.setScalar(13);
  beam.position.y = 18;
  G.add(CG, disc, beam);
  G.position.set(b.x, 0, b.z);
  G.frustumCulled = false;
  G.userData = { c: CG, m: [cube.material, edge.material, disc.material, beam.material] };
  b.g = G;
  S.add(G);
}
function bxPop(b) {
  const R_ = Math.random;
  if (!SET.fx) return;
  for (let i = 0; i < 26; i++) {
    const a = R_() * 6.283,
      s = 4 + R_() * 10,
      h = R_() * 360;
    fxp(b.x, 2.6, b.z, Math.cos(a) * s, 4 + R_() * 9, Math.sin(a) * s, 0.8, 1, 0.2, hsx(h, 1, 0.6), hsx(h + 60, 1, 0.4), 14, 1);
  }
  shock({ x: b.x, z: b.z }, 0xffffff, 11);
}
function bxRemote(id) {
  const b = BX[id];
  if (!b || b.gone) return;
  b.gone = true;
  b.until = now + BXR - 0.15;
  bxPop(b);
}
function bxTake(b) {
  chAdd('box', 1);
  if (ld('gr-itb') !== '1') sv('gr-itb', '1'); /* 2.77: the ride-start tip "Ride through a ? box" has done its job */
  b.gone = true;
  b.until = now + BXR;
  bxPop(b);
  bxSeq = (bxSeq + 1) % 1000;
  bxId = b.id;
  itmPend = itemPick();
  itmRoll = now + 0.9;
  IST.bx++;
  IST.p[itmPend]++;
  SND.play('box');
}
function bxTick(t) {
  const on = run && !duel && !tnOn() && !admNoItems(); /* 2.74: the owner can switch items off in the public arena */
  if (bxHalf !== HALF) bxLayout();
  for (const b of BX) {
    if (b.gone && now >= b.until - (admStorm() ? BXR * 0.75 : 0)) {
      /* 2.76: the owner's item storm: boxes come back 4 times as fast */
      b.gone = false;
      b.t0 = now;
    }
    const vis = on && !b.gone && Math.hypot(b.x - cam.position.x, b.z - cam.position.z) < 340;
    if (!vis) {
      if (b.g) b.g.visible = false;
      continue;
    }
    if (!b.g) bxMk(b);
    const G = b.g,
      u = G.userData,
      s = Math.min(1, (now - b.t0) / 0.45);
    G.visible = true;
    u.c.rotation.y = t * 1.3 + b.id;
    u.c.position.y = 3.4 + Math.sin(t * 2 + b.id) * 0.5;
    u.c.scale.setScalar(Math.max(0.01, s));
    _tc.setHSL((t * 0.12 + b.id * 0.04) % 1, 1, 0.6);
    for (const m of u.m) m.color.copy(_tc);
  }
}
/* what an item roll gives: leaders get weaker items, riders behind get the strong ones. back: how far behind (0 leader, 1 last);
   without it, from the standings. */
const ITW = [null, [26, 24], [22, 12], [14, 22], [28, 10], [4, 22], [10, 20], [18, 12]];
function itemPick(back) {
  const rs = rows(),
    n = rs.length,
    rk = Math.max(
      0,
      rs.findIndex(r => r.me)
    ),
    bk = back !== undefined ? back : n > 1 ? rk / (n - 1) : 0.5,
    L = ITM.map((x, i) => i).filter(Boolean);
  let tot = 0;
  const w = [];
  for (const i of L) {
    const v = ITW[i][0] + (ITW[i][1] - ITW[i][0]) * bk;
    w.push(v);
    tot += v;
  }
  let r = Math.random() * tot;
  for (let j = 0; j < L.length; j++) {
    r -= w[j];
    if (r <= 0) return L[j];
  }
  return L[0];
}
function itemUse() {
  if (!run || paused || !P.alive || duel || tnOn() || admNoItems() || itm <= 0 || now < itmRoll) return;
  const id = itm;
  itm = 0;
  IST.u[id]++;
  if (id === 1) {
    P.e = 1;
    turboT = now + 2.5;
    SND.play('boost');
    say('Turbo! 2.5 seconds of free boost');
    if (SET.fx) shock(P.p, 0xffb347, 22);
  } else if (id === 2) {
    /* 2.77: a killstreak shield (shieldT 0) already lasts until it blocks a hit, so this one adds nothing: say so instead of a timer that
       never shows */
    const had = shield && !shieldT;
    if (!shield || shieldT) shieldT = now + SHIELD_S;
    shield = true;
    SND.play('shield');
    say(had ? 'You already had a shield, so this one adds nothing' : 'Shield: blocks one hit for ' + SHIELD_S + ' seconds');
  } else if (id === 3) {
    phaseT = now + 3;
    invT = Math.max(invT, phaseT + 0.05);
    SND.play('spawn');
    say('Phase: 3 seconds through light walls, safe from Mines and Lasers');
  } else if (id === 4) {
    P.mines.push([...mineSpot(P.p.x, P.p.z, P.a), now]);
    while (P.mines.length > 3) P.mines.shift();
    mnSeq = (mnSeq + 1) % 1000;
    SND.play('mine');
    say("Mine dropped ahead. It can't hurt you");
  } else if (id === 5) {
    puSeq = (puSeq + 1) % 1000;
    pux = P.p.x;
    puz = P.p.z;
    pulseHit(pux, puz, P);
    /* 2.70: the Pulse leaves a slowing field where it went off (it was the Slow Zone item); it travels as sz, as the zone did */
    szx = pux;
    szz = puz;
    szT = now + PZT;
  } else if (id === 6) {
    lzSeq = (lzSeq + 1) % 1000;
    lzx = P.p.x;
    lzz = P.p.z;
    lza = P.a;
    laserFire(lzx, lzz, lza, P);
  } else if (id === 7) {
    wiSeq = (wiSeq + 1) % 1000;
    clearTrail(P);
    wipeFx(P.p, 0x9dff7a);
    SND.play('wipe');
    say('Trail wiped');
  }
  hudI = '';
}
function pulseHit(x, z, from) {
  shock({ x, z }, 0x5cf2ff, PULR * 0.95);
  shock({ x, z }, 0xffffff, PULR * 0.6);
  shock({ x, z }, 0xff4d6d, PULK);
  if (Math.hypot(P.p.x - x, P.p.z - z) < 260) SND.play('pulse', { v: from === P ? 1 : 0.7 });
  if (from !== P && run && !duel && P.alive && Math.hypot(P.p.x - x, P.p.z - z) < PULR) {
    if (shield) {
      itSave();
      shield = false;
      invT = Math.max(invT, now + 0.8);
      say('Shield blocked a Pulse');
      SND.play('shield');
      shock(P.p, 0x9fe9ff, 26);
    } else if (Math.hypot(P.p.x - x, P.p.z - z) < PULK && now >= invT) {
      itDz(5, from);
      kill(P, from);
    } else {
      P.stun = now + 2;
      P.e = Math.max(0, P.e - 0.5);
      say('Pulse! You are slowed' + (from && from.nm ? ' by ' + from.nm : ''));
      const f = $('flash');
      if (f) {
        f.style.setProperty('--fc', '#5cf2ff');
        f.className = '';
        void f.offsetWidth;
        f.className = 'show';
      }
    }
  }
  if (isHost && !duel)
    for (const a of AIs)
      if (!a.off && a.alive && a !== from) {
        const d = Math.hypot(a.p.x - x, a.p.z - z);
        if (d < PULK && now >= (a.inv || 0)) {
          if (a.sh) {
            a.sh = false;
            a.inv = now + 0.8;
          } else {
            itDz(5, from);
            kill(a, from);
            continue;
          }
        }
        if (d < PULR) a.stun = now + 2;
      }
}
function mineBoom(x, z) {
  const R_ = Math.random;
  if (SET.fx)
    for (let i = 0; i < 34; i++) {
      const a = R_() * 6.283,
        s = 5 + R_() * 14;
      fxp(x, 1, z, Math.cos(a) * s, 5 + R_() * 10, Math.sin(a) * s, 0.7, 1.1, 0.2, 0xffe27a, 0xff2a2a, 18, 0.8);
    }
  shock({ x, z }, 0xff4d6d, 16);
  if (Math.hypot(P.p.x - x, P.p.z - z) < 200) SND.play('derez', { v: 0.4 });
}
function mineMk(c) {
  /* 2.77: your own Mines are white and pale on your screen, with no red spike: they cannot hurt you. Everyone else's stay red (and
     yours are red on their screens, where they are dangerous) */
  if (c === P) return mineMkOwn();
  const G = new T.Group(),
    am = (col, op) =>
      new T.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: op,
        blending: T.AdditiveBlending,
        depthWrite: false,
        side: T.DoubleSide
      });
  const sp = new T.Mesh(new T.OctahedronGeometry(2), am(0xff4d6d, 0.95)),
    core = new T.Mesh(new T.OctahedronGeometry(1.1), am(0xffffff, 0.9)),
    ring = new T.Mesh(new T.RingGeometry(MINER - 0.8, MINER, 40), am(0xff4d6d, 0.7)),
    disc = new T.Mesh(GLG, am(0xff2a3a, 0.55)),
    spike = new T.Mesh(new T.CylinderGeometry(0.35, 0.9, 22, 8, 1, true), am(0xff4d6d, 0.28));
  sp.position.y = core.position.y = 2.6;
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.1;
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.15;
  disc.scale.setScalar(MINER * 2.6);
  spike.position.y = 11;
  G.add(sp, core, ring, disc, spike);
  G.userData = { s: sp, c: core, r: ring, d: disc, k: 1 };
  return G;
}
function mineMkOwn() {
  const G = new T.Group(),
    am = (col, op) =>
      new T.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: op,
        blending: T.AdditiveBlending,
        depthWrite: false,
        side: T.DoubleSide
      });
  const sp = new T.Mesh(new T.OctahedronGeometry(2), am(0xdfeaf2, 0.32)),
    core = new T.Mesh(new T.OctahedronGeometry(1.1), am(0xffffff, 0.55)),
    ring = new T.Mesh(new T.RingGeometry(MINER - 0.8, MINER, 40), am(0xffffff, 0.6)),
    disc = new T.Mesh(GLG, am(0xbfe6ff, 0.5));
  disc.material.map = glTex(); /* a soft round glow, not a square */
  sp.position.y = core.position.y = 2.6;
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.1;
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.15;
  disc.scale.setScalar(MINER * 2.6);
  G.add(sp, core, ring, disc);
  G.userData = { s: sp, c: core, r: ring, d: disc, k: 0.8, own: 1 };
  return G;
}
function mineDispose(m) {
  S.remove(m);
  m.traverse(n => {
    if (n.geometry) n.geometry.dispose();
    if (n.material) n.material.dispose();
  });
}
function mineFree(c) {
  if (c.mm) {
    c.mm.forEach(mineDispose);
    c.mm.length = 0;
  }
}
function mineSync(c, t) {
  const L = c.mines;
  if (!L || !L.length) {
    if (c.mm && c.mm.length) mineFree(c);
    return;
  }
  if (!c.mm) c.mm = [];
  while (c.mm.length < L.length) {
    const m = mineMk(c);
    S.add(m);
    c.mm.push(m);
  }
  while (c.mm.length > L.length) mineDispose(c.mm.pop());
  for (let i = 0; i < L.length; i++) {
    const m = c.mm[i],
      u = m.userData;
    m.position.set(L[i][0], 0, L[i][1]);
    m.visible = run && !duel && Math.hypot(L[i][0] - cam.position.x, L[i][1] - cam.position.z) < 300;
    if (m.visible) {
      u.s.rotation.y = t * 2.2;
      u.s.rotation.x = t * 1.1;
      u.s.scale.setScalar(1 + 0.15 * Math.sin(t * 6 + i));
      u.r.material.opacity = 0.5 + 0.3 * Math.sin(t * 5 + i);
      u.d.material.opacity = (0.4 + 0.2 * Math.sin(t * 5 + i)) * u.k;
    }
  }
}
function phTick(c, t) {
  const on = SET.fx && run && c.alive && c.g.visible && !c.off && (c === P ? now < phaseT : !!c.ph);
  if (on && !c.phb) {
    c.phb = mkShield(0xb18cff);
    c.g.add(c.phb);
  }
  if (c.phb) shieldAnim(c.phb, t, on);
}
/* every frame while riding: pick up boxes, finish a roll, trip mines, expire my mines; the host also runs the bots' items */
function itemStep(dt) {
  if (duel || !run || tnOn() || admNoItems()) return;
  const px = P.p.x,
    pz = P.p.z;
  IST.sec += dt;
  if (P.alive) {
    if (!itm && !itmPend && now >= itmRoll) {
      const jump = (px - bxPx) ** 2 + (pz - bxPz) ** 2 > 900;
      for (const b of BX) {
        if (b.gone) continue;
        if (jump ? (b.x - px) ** 2 + (b.z - pz) ** 2 < 20 : segD2(b.x, b.z, bxPx, bxPz, px, pz) < 20) {
          bxTake(b);
          break;
        }
      }
    }
    if (itmPend && now >= itmRoll) {
      itm = itmPend;
      itmPend = 0;
      hudI = '';
      itgLast = itm;
      /* 2.77: the first 3 times each item comes up, a note beside the slot says what it does (itcStart); after that the short message */
      if (!itcStart(itm)) {
        const k = itLbl();
        say(
          ITM[itm][0] + (PAD && PAD.act ? ': press ' + itPadBtn() : IS_MOBILE && k === 'TAP' ? ': tap the item' : k ? ': press ' + k : '')
        );
      }
    }
    /* other riders' mines, and the bots' (2.70) */
    const jmp = (px - bxPx) ** 2 + (pz - bxPz) ** 2 > 900;
    for (const c of C) {
      if (c === P || c.off || !c.mines || !c.mines.length || now < invT) continue;
      for (let i = 0; i < c.mines.length; i++) {
        const m = c.mines[i];
        if ((jmp ? (m[0] - px) ** 2 + (m[1] - pz) ** 2 : segD2(m[0], m[1], bxPx, bxPz, px, pz)) < MINER * MINER) {
          if (shield) {
            itSave();
            shield = false;
            invT = Math.max(invT, now + 0.8);
            say('Shield blocked a mine');
            SND.play('shield');
            shock(P.p, 0x9fe9ff, 26);
          } else {
            itDz(4, c);
            kill(P, c);
          }
          /* a bot's mine on the bots' own screen goes off here (another rider's goes off on its owner's screen when it sees us) */
          if (c.kind === 'ai' && isHost) {
            mineBoom(m[0], m[1]);
            c.mines.splice(i, 1);
          }
          break;
        }
      }
      if (!P.alive) break;
    }
  }
  /* slowing fields: a Pulse's, from any rider or bot but our own */
  if (P.alive) {
    let zin = 0;
    for (const c of C) {
      const Z = c === P ? null : zoneOf(c);
      if (Z && (px - Z[0]) ** 2 + (pz - Z[1]) ** 2 < SZR * SZR) {
        zin = 1;
        break;
      }
    }
    if (zin) {
      P.stun = Math.max(P.stun || 0, now + 0.25);
      if (!inZ) {
        inZ = 1;
        say('Slowed by a Pulse field');
      }
    } else inZ = 0;
  }
  if (isHost) {
    const zs = [];
    for (const c of C) {
      const Z = c.off ? null : zoneOf(c);
      if (Z) zs.push([Z, c]);
    }
    if (zs.length)
      for (const a of AIs)
        if (!a.off && a.alive)
          for (const [Z, o] of zs)
            if (o !== a && (a.p.x - Z[0]) ** 2 + (a.p.z - Z[1]) ** 2 < SZR * SZR) {
              a.stun = Math.max(a.stun || 0, now + 0.25);
              break;
            }
  }
  bxPx = px;
  bxPz = pz;
  for (let i = P.mines.length - 1; i >= 0; i--) {
    const m = P.mines[i];
    let boom = now - m[2] > MINEL ? -1 : 0;
    if (!boom) boom = mineNear(m, null);
    if (!boom && isHost)
      for (const a of AIs)
        if (!a.off && a.alive && (a.p.x - m[0]) ** 2 + (a.p.z - m[1]) ** 2 < MINER * MINER) {
          boom = 1;
          if (now >= (a.inv || 0)) {
            if (a.sh) {
              a.sh = false;
              a.inv = now + 0.8;
            } else {
              itDz(4, P);
              kill(a, P);
            }
          }
          break;
        }
    if (boom) {
      if (boom > 0) mineBoom(m[0], m[1]);
      P.mines.splice(i, 1);
      mnSeq = (mnSeq + 1) % 1000;
    }
  }
  if (isHost) aiItems();
}
/* a mine of ours (or of a bot we host) goes off when another rider's bike reaches it, or one that was just derezzed there; the rider's own
   screen decides the derez */
function mineNear(m) {
  for (const c of remotes.values()) {
    const n = c.net;
    if (!n) continue;
    const d = (n.x - m[0]) ** 2 + (n.z - m[1]) ** 2;
    if (c.alive ? d < (MINER + 0.5) ** 2 : now - (c.dT || -9) < 1.5 && d < (MINER + 4) ** 2) return 1;
  }
  return 0;
}
/* where a lobbed mine lands: 26 units ahead, inside the arena, off any tower */
function mineSpot(x0, z0, a) {
  const fx = Math.sin(a),
    fz = Math.cos(a),
    m = HALF - 8;
  let x = Math.max(-m, Math.min(m, x0 + fx * MINED)),
    z = Math.max(-m, Math.min(m, z0 + fz * MINED));
  for (let q = 0; q < 6 && bxTowerAt(x, z); q++) {
    x -= fx * 6;
    z -= fz * 6;
  }
  return [x, z];
}
/* ===== the bots' items (2.70). The game that hosts the bots runs them: a bot takes a box it rides through (aiTurn steers toward one
   when it has no item), waits out the roll, then uses the item when it fits: a Shield at once, Turbo soon, Phase or Trail Wipe when it is
   boxed in, a Mine or a Pulse with a rider close by, a Laser with a rider in line, or anyway after a while. Bots do not attack while a
   new rider (below level RKLV) is close. Each bot's last event (a box taken or an item used) goes out in ax with its shield and phase
   state; its mines go out in am. The other screens show them and decide their own hits, as for riders. ===== */
const AI_MINES = 2;
function aiItemClear(c) {
  c.itm = 0;
  c.itmT = 0;
  c.mines = [];
  c.tb = 0;
  c.phT = 0;
  c.zT = 0;
  c.shT = 0;
  c.bxp = null;
  c.sd = c.ph = 0;
}
function aiEv(c, k, x, z, a) {
  c.axs = ((c.axs | 0) + 1) % 1000;
  c.ix = [c.axs, k, Math.round(x * 10) / 10, Math.round(z * 10) / 10, Math.round(Math.atan2(Math.sin(a), Math.cos(a)) * 1000) / 1000];
}
function aiItems() {
  for (const c of AIs) {
    if (c.axh !== 0) {
      /* we just became the bots' host: start them clean */
      aiItemClear(c);
      c.axh = 0;
    }
    if (c.off) continue;
    if (c.shT && now >= c.shT) {
      c.sh = false;
      c.shT = 0;
    }
    if (c.mines.length) aiMines(c);
    if (!c.alive) {
      c.itm = 0;
      c.bxp = null;
      c.sd = c.ph = 0;
      continue;
    }
    const x = c.p.x,
      z = c.p.z,
      q = c.bxp;
    c.bxp = [x, z];
    if (!c.itm && now >= c.itmT && q) {
      const jump = (x - q[0]) ** 2 + (z - q[1]) ** 2 > 900;
      for (const b of BX)
        if (!b.gone && (jump ? (b.x - x) ** 2 + (b.z - z) ** 2 < 20 : segD2(b.x, b.z, q[0], q[1], x, z) < 20)) {
          b.gone = true;
          b.until = now + BXR;
          bxPop(b);
          c.itm = itemPick(0.5);
          c.itmH = now;
          c.itmT = now + 1.3 + Math.random(); /* the roll, and a moment to think */
          aiEv(c, -(b.id + 1), b.x, b.z, 0);
          break;
        }
    }
    if (c.itm && now >= c.itmT && now >= (c.itD || 0)) {
      c.itD = now + 0.2;
      if (aiWants(c)) aiFire(c, c.itm);
    }
    c.sd = c.sh ? 1 : 0;
    c.ph = now < (c.phT || 0) ? 1 : 0;
  }
}
/* should bot c use its item now? */
function aiWants(c) {
  const id = c.itm,
    held = now - c.itmH,
    H2 = Math.PI / 2;
  if (id === 2) return true;
  if (id === 1) return held > 1.8 + (c.k % 3);
  if (id === 3 || id === 7) {
    const f = clearDist(c, 0, 60),
      l = clearDist(c, H2, 60),
      r = clearDist(c, -H2, 60);
    return (f < 18 && l < 18 && r < 18) || (held > 15 && f < 25);
  }
  for (const o of C) if (o !== c && o.alive && !o.off && rkOf(o) && Math.hypot(o.p.x - c.p.x, o.p.z - c.p.z) < 130) return false;
  const tg = target(c),
    d = tg.alive ? Math.hypot(tg.p.x - c.p.x, tg.p.z - c.p.z) : 1e9;
  if (id === 4) return d < 110 || held > 10;
  if (id === 5) return d < PULK + 12 || held > 14;
  if (id === 6) {
    const fx = Math.sin(c.a),
      fz = Math.cos(c.a);
    for (const o of C) {
      if (o === c || !o.alive || o.off || o.kind === 'ai') continue;
      const dx = o.p.x - c.p.x,
        dz = o.p.z - c.p.z,
        t = dx * fx + dz * fz;
      if (t > 5 && t < LZL * 0.9 && Math.abs(dx * fz - dz * fx) < LZW) return true;
    }
    return held > 18;
  }
  return false;
}
function aiFire(c, id) {
  c.itm = 0;
  IST.bu[id]++;
  const x = c.p.x,
    z = c.p.z,
    a = c.a;
  if (id === 1) {
    c.tb = now + 2.5;
    c.e = 1;
  } else if (id === 2) {
    if (!c.sh || c.shT) c.shT = now + SHIELD_S;
    c.sh = true;
  } else if (id === 3) {
    c.phT = now + 3;
    c.inv = Math.max(c.inv || 0, c.phT + 0.05);
  } else if (id === 4) {
    c.mines.push([...mineSpot(x, z, a), now]);
    while (c.mines.length > AI_MINES) c.mines.shift();
  } else if (id === 5) {
    pulseHit(x, z, c);
    c.zone = [x, z];
    c.zT = now + PZT;
  } else if (id === 6) laserFire(x, z, a, c);
  else if (id === 7) {
    clearTrail(c);
    wipeFx(c.p, 0x9dff7a);
  }
  aiEv(c, id, x, z, a);
}
/* a bot's mines on the host: they run out, and go off under another rider or bot (never its own) */
function aiMines(c) {
  for (let i = c.mines.length - 1; i >= 0; i--) {
    const m = c.mines[i];
    let boom = now - m[2] > MINEL ? -1 : mineNear(m);
    if (!boom)
      for (const a of AIs)
        if (a !== c && !a.off && a.alive && (a.p.x - m[0]) ** 2 + (a.p.z - m[1]) ** 2 < MINER * MINER) {
          boom = 1;
          if (now >= (a.inv || 0)) {
            if (a.sh) {
              a.sh = false;
              a.inv = now + 0.8;
            } else {
              itDz(4, c);
              kill(a, c);
            }
          }
          break;
        }
    if (boom) {
      if (boom > 0) mineBoom(m[0], m[1]);
      c.mines.splice(i, 1);
    }
  }
}
/* what the host sends about its bots: per bot [event counter, event, x, z, angle, flags (1 shield, 2 phase)], where the event is an item
   number (1 to 7) or -(box + 1) for a box taken; and their mines as [bot, x, z, ...] */
function aiItemOut() {
  const ax = [],
    am = [];
  AIs.forEach((c, i) => {
    const e = c.ix || [c.axs | 0, 0, 0, 0, 0];
    ax.push(e[0], e[1], e[2], e[3], e[4], (c.sd ? 1 : 0) | (c.ph ? 2 : 0));
    for (const m of c.mines || []) am.push(i, Math.round(m[0] * 10) / 10, Math.round(m[1] * 10) / 10);
  });
  return { ax, am };
}
/* the other screens: the host's bot items */
function aiItemNet(pp, host) {
  const ax = pp.ax,
    am = pp.am;
  AIs.forEach((c, i) => {
    if (c.axh !== host) {
      /* a new host counts its own events: take its counters as they are */
      aiItemClear(c);
      c.axh = host;
      c.axs = undefined;
    }
    const o = i * 6;
    if (Array.isArray(ax) && ax.length >= o + 6) {
      const sq = +ax[o] | 0,
        fl = +ax[o + 5] | 0;
      c.sd = fl & 1 ? 1 : 0;
      c.ph = fl & 2 ? 1 : 0;
      if (c.axs === undefined) c.axs = sq;
      else if (sq !== c.axs) {
        c.axs = sq;
        aiItemFx(c, +ax[o + 1] | 0, +ax[o + 2] || 0, +ax[o + 3] || 0, +ax[o + 4] || 0);
      }
    } else c.sd = c.ph = 0;
    c.mines = [];
  });
  if (Array.isArray(am))
    for (let j = 0; j + 2 < am.length; j += 3) {
      const c = AIs[+am[j] | 0],
        x = +am[j + 1],
        z = +am[j + 2];
      if (c && Number.isFinite(x) && Number.isFinite(z) && c.mines.length < AI_MINES) c.mines.push([x, z]);
    }
}
function aiItemFx(c, k, x, z, a) {
  if (k < 0) bxRemote(-k - 1);
  else if (k === 5) {
    pulseHit(x, z, c);
    c.zone = [x, z];
    c.zT = now + PZT;
  } else if (k === 6) laserFire(x, z, a, c);
  else if (k === 7) {
    clearTrail(c);
    if (c.wp) c.wp.length = 0;
    wipeFx(c.p, 0x9dff7a);
  }
}
/* ===== item counts for /items (2.70): boxes taken by type, items rolled and used, derezzes each item caused (by riders' items and by
   bots'), bots' uses, and hits an item Shield blocked. Each thing is counted on the screen that decides it: your own boxes and items, a
   derez where the derezzed rider is (a bot's on the host's screen), the bots' uses on the host's. No names, no ids. Sent with the /perf
   summary (after 2 minutes of riding, or when the page closes with at least 30 seconds), live site only. ===== */
const IST = {
  bx: 0,
  p: [],
  u: [],
  x: [],
  y: [],
  bu: [],
  s: 0,
  sec: 0,
  sent: 0
}; /* bx: boxes taken (2.71; 2.70.0 counted them by color, b) */
function istReset() {
  IST.bx = 0;
  for (const k of ['p', 'u', 'x', 'y', 'bu']) IST[k] = Array(ITM.length).fill(0);
  IST.s = 0;
  IST.sec = 0;
}
istReset();
function itDz(id, from) {
  dzIt = id; /* 2.77: kill(), always called right after this, names the item ("Derezzed by Ember's Mine") */
  if (from && from.kind === 'ai') IST.y[id]++;
  else IST.x[id]++;
}
function itSave() {
  if (shieldT > now) IST.s++;
}
function itStatSend() {
  if (!LIVE || IST.sec < 30 || IST.sent >= 15) {
    if (!LIVE || IST.sent >= 15) istReset();
    return;
  }
  const o = k => IST[k].slice(1);
  const rec = {
    v: VER,
    d: IS_MOBILE ? 'phone' : 'computer',
    k: perfKind(),
    sec: Math.round(IST.sec),
    bx: IST.bx,
    p: o('p'),
    u: o('u'),
    x: o('x'),
    y: o('y'),
    bu: o('bu'),
    s: IST.s
  };
  istReset();
  IST.sent++;
  try {
    const body = JSON.stringify(rec);
    if (!(navigator.sendBeacon && navigator.sendBeacon('/items', body)))
      fetch('/items', { method: 'POST', body, keepalive: true, headers: { 'Content-Type': 'text/plain' } }).catch(() => {});
  } catch (e) {}
}
/* ===== 2.12 items: Laser and Trail Wipe, and the Pulse's slowing field (the Slow Zone item until 2.70). Like the others they travel in
   the owner's presence (lz, wi, sz) and every rider decides for itself whether it was hit. ===== */
const LZG = new T.BoxGeometry(1, 1, 1),
  LZB = [];
function lzFx(x, z, a, len) {
  const fx = Math.sin(a),
    fz = Math.cos(a),
    bm = (c, o) => new T.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: T.AdditiveBlending, depthWrite: false }),
    m = new T.Mesh(LZG, bm(0xff3df2, 0.9)),
    m2 = new T.Mesh(LZG, bm(0xffffff, 0.95));
  m.scale.set(LZW * 0.8, 1.6, len);
  m2.scale.set(0.5, 0.5, len);
  for (const q of [m, m2]) {
    q.rotation.y = a;
    q.position.set(x + (fx * len) / 2, 1.3, z + (fz * len) / 2);
    q.frustumCulled = false;
    S.add(q);
  }
  LZB.push({ m, m2, t0: now });
}
function lzTick() {
  for (let i = LZB.length - 1; i >= 0; i--) {
    const b = LZB[i],
      age = now - b.t0;
    if (age > 0.45 || age < 0) {
      S.remove(b.m, b.m2);
      b.m.material.dispose();
      b.m2.material.dispose();
      LZB.splice(i, 1);
      continue;
    }
    const k = 1 - age / 0.45;
    b.m.material.opacity = 0.9 * k;
    b.m2.material.opacity = 0.95 * k;
    b.m.scale.x = LZW * 0.8 * (0.4 + 0.6 * k);
  }
}
/* the beam hits the first rider on the line, as seen on this screen; only the rider (or the host, for a bot) acts on it */
function laserFire(x, z, a, from) {
  const fx = Math.sin(a),
    fz = Math.cos(a);
  let best = null;
  if (!duel && !tnOn())
    for (const c of C) {
      if (c === from || !c.alive || c.off || !c.g.visible) continue;
      const dx = c.p.x - x,
        dz = c.p.z - z,
        t = dx * fx + dz * fz,
        l = Math.abs(dx * fz - dz * fx);
      if (t > 1 && t < LZL && l < LZW && (!best || t < best.t)) best = { c, t };
    }
  lzFx(x, z, a, best ? best.t : LZL);
  if (Math.hypot(P.p.x - x, P.p.z - z) < 300) SND.play('laser', { v: from === P ? 1 : 0.7 });
  if (!best || !run) return;
  const c = best.c;
  if (c === P) {
    if (from !== P && P.alive && now >= invT) {
      if (shield) {
        itSave();
        shield = false;
        invT = Math.max(invT, now + 0.8);
        say('Shield blocked a Laser');
        SND.play('shield');
        shock(P.p, 0x9fe9ff, 26);
      } else {
        itDz(6, from);
        kill(P, from);
      }
    }
  } else if (c.kind === 'ai' && isHost && now >= (c.inv || 0)) {
    if (c.sh) {
      c.sh = false;
      c.inv = now + 0.8;
    } else {
      itDz(6, from);
      kill(c, from);
    }
  }
}
function wipeFx(p, col) {
  shock({ x: p.x, z: p.z }, col, 20);
  shock({ x: p.x, z: p.z }, 0xffffff, 11);
}
/* the Pulse's slowing field: a patch on the grid. The owner's own bike is not slowed by it. */
function zoneMk() {
  const G = new T.Group(),
    am = (col, op, map) =>
      new T.MeshBasicMaterial({
        color: col,
        map: map || null,
        transparent: true,
        opacity: op,
        blending: T.AdditiveBlending,
        depthWrite: false,
        side: T.DoubleSide
      });
  const d = new T.Mesh(GLG, am(0x4da3ff, 0.3, glTex())),
    r = new T.Mesh(new T.RingGeometry(SZR - 1.2, SZR, 56), am(0x7fc2ff, 0.8)),
    r2 = new T.Mesh(new T.RingGeometry(SZR * 0.55 - 0.7, SZR * 0.55, 48), am(0x4da3ff, 0.5));
  for (const m of [d, r, r2]) m.rotation.x = -Math.PI / 2;
  d.position.y = 0.2;
  d.scale.setScalar(SZR * 2.2);
  r.position.y = 0.25;
  r2.position.y = 0.25;
  G.add(d, r, r2);
  G.userData = { d, r, r2 };
  G.frustumCulled = false;
  return G;
}
function zoneFree(c) {
  if (c.zg) {
    S.remove(c.zg);
    c.zg.traverse(n => {
      if (n.geometry && n.geometry !== GLG) n.geometry.dispose();
      if (n.material) n.material.dispose();
    });
    c.zg = null;
  }
}
function zoneOf(c) {
  return c === P ? (now < szT ? [szx, szz] : null) : c.kind === 'remote' ? c.zone : c.kind === 'ai' && now < (c.zT || 0) ? c.zone : null;
}
function zoneSync(c, t) {
  const Z = zoneOf(c);
  if (!Z || !run || duel || tnOn()) {
    if (c.zg) c.zg.visible = false;
    return;
  }
  if (!c.zg) {
    c.zg = zoneMk();
    S.add(c.zg);
  }
  const G = c.zg,
    u = G.userData;
  G.position.set(Z[0], 0, Z[1]);
  G.visible = Math.hypot(Z[0] - cam.position.x, Z[1] - cam.position.z) < 420;
  if (G.visible) {
    u.r2.rotation.z = t * 0.9;
    u.d.material.opacity = 0.26 + 0.1 * Math.sin(t * 3);
    u.r.material.opacity = 0.65 + 0.2 * Math.sin(t * 4);
  }
}
function itemReset() {
  szT = 0;
  for (const c of AIs) aiItemClear(c);
  itm = 0;
  itmPend = 0;
  itmRoll = 0;
  turboT = 0;
  phaseT = 0;
  P.stun = 0;
  if (P.mines.length) {
    P.mines.length = 0;
    mnSeq = (mnSeq + 1) % 1000;
  }
  for (const b of BX) {
    b.gone = false;
    b.t0 = -9;
  }
  hudI = '';
}
function itemOut() {
  const mn = [mnSeq];
  for (const m of P.mines) mn.push(Math.round(m[0] * 10) / 10, Math.round(m[1] * 10) / 10);
  return {
    ib: [bxSeq, bxId],
    mn,
    pu: [puSeq, Math.round(pux), Math.round(puz)],
    ph: now < phaseT ? 1 : 0,
    lz: [lzSeq, Math.round(lzx * 10) / 10, Math.round(lzz * 10) / 10, Math.round(lza * 1000) / 1000],
    wi: wiSeq,
    sz: now < szT ? [Math.round(szx), Math.round(szz)] : 0,
    ...(isHost ? aiItemOut() : { ax: null, am: null })
  };
}
function itemNet(c, pp) {
  const ib = pp.ib;
  if (Array.isArray(ib) && ib.length >= 2) {
    const sq = +ib[0] | 0;
    if (c.ibs === undefined) c.ibs = sq;
    else if (sq !== c.ibs) {
      c.ibs = sq;
      bxRemote(+ib[1] | 0);
    }
  }
  const mn = pp.mn;
  if (Array.isArray(mn) && mn.length % 2 === 1 && mn.length <= 7) {
    const L = [];
    for (let i = 1; i + 1 < mn.length; i += 2) {
      const x = +mn[i],
        z = +mn[i + 1];
      if (Number.isFinite(x) && Number.isFinite(z)) L.push([x, z]);
    }
    c.mines = L;
  } else c.mines = [];
  const pu = pp.pu;
  if (Array.isArray(pu) && pu.length >= 3) {
    const sq = +pu[0] | 0;
    if (c.pus === undefined) c.pus = sq;
    else if (sq !== c.pus) {
      c.pus = sq;
      pulseHit(+pu[1] || 0, +pu[2] || 0, c);
    }
  }
  c.ph = pp.ph ? 1 : 0;
  const lz = pp.lz;
  if (Array.isArray(lz) && lz.length >= 4) {
    const sq = +lz[0] | 0;
    if (c.lzs === undefined) c.lzs = sq;
    else if (sq !== c.lzs) {
      c.lzs = sq;
      laserFire(+lz[1] || 0, +lz[2] || 0, +lz[3] || 0, c);
    }
  }
  if (pp.wi !== undefined) {
    const sq = +pp.wi | 0;
    if (c.wis === undefined) c.wis = sq;
    else if (sq !== c.wis) {
      c.wis = sq;
      clearTrail(c);
      c.wp.length = 0;
      wipeFx(c.p, 0x9dff7a);
    }
  }
  const sz = pp.sz;
  c.zone = Array.isArray(sz) && sz.length >= 2 && Number.isFinite(+sz[0]) && Number.isFinite(+sz[1]) ? [+sz[0], +sz[1]] : null;
}
/* the item slot on the screen */
/* 2.77: after the slot is drawn (so the note can be placed beside it), the note and the white ring where a held Mine will land
   (44-item-guide.js) */
function itmUi() {
  const show = itmSlot();
  itcTick(show);
  mnpTick(show);
}
function itmSlot() {
  const e = $('itm');
  if (!e) return false;
  const rolling = now < itmRoll,
    show = run && P.alive && !duel && !paused && !tnOn() && !admNoItems() && (itm > 0 || itmPend > 0 || rolling);
  if (!show) {
    if (e.style.display !== 'none') {
      e.style.display = 'none';
      hudI = '';
    }
    return false;
  }
  const lb = itLbl(),
    id = rolling || itmPend ? 1 + (((now * 12) | 0) % (ITM.length - 1)) : itm,
    key = (rolling ? 'r' : 'h') + id + lb;
  if (key === hudI && e.style.display === 'flex') return true;
  hudI = key;
  e.style.display = 'flex';
  e.classList.toggle('roll', rolling || !!itmPend);
  e.style.setProperty('--ic', '#' + ITM[id][1].toString(16).padStart(6, '0'));
  $('itmi').innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    ITI[id] +
    '</svg>';
  $('itmn').textContent = rolling || itmPend ? '...' : ITM[id][0].toUpperCase();
  $('itmk').textContent = rolling || itmPend ? '' : lb;
  e.setAttribute('aria-label', rolling || itmPend ? 'Rolling an item' : 'Use item: ' + ITM[id][0]);
  return true;
}
$('itm').addEventListener('pointerdown', e => {
  e.preventDefault();
  e.stopPropagation();
  itemUse();
});
$('itm').addEventListener('click', e => e.preventDefault());

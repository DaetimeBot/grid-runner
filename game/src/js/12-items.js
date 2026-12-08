/* ===== item boxes (2.8). 24 boxes sit at fixed spots, the same on every screen (the spots come from a small integer hash of the arena size, nothing is random).
   Drive through one and an item rolls; riders who are behind get the better ones. A box someone takes is gone for everybody for 10 seconds: the taker's presence carries
   ib=[counter, box] and every screen hides it. Mines (mn) and the Pulse (pu) travel the same way. Like walls, every hit is decided on the screen of the rider it hits. ===== */
const BXN = 24,
  BXR = 10,
  MINEL = 30,
  MINER = 5.5;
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
  '<path d="M4 20h16M7.5 16.5L16 8l3 3-8.5 8.5H7.5z"/>',
  '<circle cx="12" cy="12" r="9.5"/><path d="M12 6.5V12l3.5 2.2"/>',
  '<path d="M5 18l2.6-9h8.8L19 18z"/><path d="M8.5 13h7" stroke-dasharray="2 2"/>'
];
const BX = [],
  BXG = new T.BoxGeometry(4.4, 4.4, 4.4),
  BXE = new T.EdgesGeometry(BXG),
  BXB = new T.CylinderGeometry(0.7, 0.7, 36, 10, 1, true);
let bxHalf = 0,
  BXQ = null;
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
        map,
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
  b.gone = true;
  b.until = now + BXR;
  bxPop(b);
  bxSeq = (bxSeq + 1) % 1000;
  bxId = b.id;
  itmPend = itemPick();
  itmRoll = now + 0.9;
  SND.play('box');
}
function bxTick(t) {
  const on = run && !duel && !tnOn();
  if (bxHalf !== HALF) bxLayout();
  for (const b of BX) {
    if (b.gone && now >= b.until) {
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
/* what an item roll gives: leaders get weaker items, riders behind get the strong ones */
const ITW = [null, [26, 24], [22, 12], [14, 22], [28, 10], [4, 22], [10, 20], [18, 12], [14, 16], [12, 14]];
function itemPick() {
  const rs = rows(),
    n = rs.length,
    rk = Math.max(
      0,
      rs.findIndex(r => r.me)
    ),
    back = n > 1 ? rk / (n - 1) : 0.5;
  let tot = 0;
  const w = [0];
  for (let i = 1; i < ITW.length; i++) {
    const v = ITW[i][0] + (ITW[i][1] - ITW[i][0]) * back;
    w.push(v);
    tot += v;
  }
  let r = Math.random() * tot;
  for (let i = 1; i < w.length; i++) {
    r -= w[i];
    if (r <= 0) return i;
  }
  return 1;
}
function itemUse() {
  if (!run || paused || !P.alive || duel || tnOn() || itm <= 0 || now < itmRoll) return;
  const id = itm;
  itm = 0;
  if (id === 1) {
    P.e = 1;
    turboT = now + 2.5;
    SND.play('boost');
    say('Turbo!');
    if (SET.fx) shock(P.p, 0xffb347, 22);
  } else if (id === 2) {
    if (!shield || shieldT) shieldT = now + SHIELD_S;
    shield = true;
    SND.play('shield');
    say('Shield ready for ' + SHIELD_S + ' seconds');
  } else if (id === 3) {
    phaseT = now + 3;
    invT = Math.max(invT, phaseT + 0.05);
    SND.play('spawn');
    say('Phase: light walls cannot touch you');
  } else if (id === 4) {
    const fx = Math.sin(P.a),
      fz = Math.cos(P.a);
    let x = P.p.x + fx * 26,
      z = P.p.z + fz * 26;
    const m = HALF - 8;
    x = Math.max(-m, Math.min(m, x));
    z = Math.max(-m, Math.min(m, z));
    for (let q = 0; q < 6 && bxTowerAt(x, z); q++) {
      x -= fx * 6;
      z -= fz * 6;
    }
    P.mines.push([x, z, now]);
    while (P.mines.length > 3) P.mines.shift();
    mnSeq = (mnSeq + 1) % 1000;
    SND.play('mine');
    say('Mine lobbed');
  } else if (id === 5) {
    puSeq = (puSeq + 1) % 1000;
    pux = P.p.x;
    puz = P.p.z;
    pulseHit(pux, puz, P);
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
  } else if (id === 8) {
    szx = P.p.x;
    szz = P.p.z;
    szT = now + SZT;
    SND.play('zone');
    say('Slow Zone down for ' + SZT + ' seconds');
  } else if (id === 9) {
    dcSeq = (dcSeq + 1) % 1000;
    dcx = P.p.x;
    dcz = P.p.z;
    dca = P.a + ((Math.random() < 0.5 ? 1 : -1) * Math.PI) / 2;
    dcv = P.v;
    decoyStart('me', P.col, dcx, dcz, dca, dcv);
    SND.play('decoy');
    say('Decoy sent');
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
      shield = false;
      invT = Math.max(invT, now + 0.8);
      say('Shield blocked a Pulse');
      SND.play('shield');
      shock(P.p, 0x9fe9ff, 26);
    } else if (Math.hypot(P.p.x - x, P.p.z - z) < PULK && now >= invT) kill(P, from);
    else {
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
  G.userData = { s: sp, c: core, r: ring, d: disc };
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
      u.d.material.opacity = 0.4 + 0.2 * Math.sin(t * 5 + i);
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
/* every frame while riding: pick up boxes, finish a roll, trip mines, expire my mines */
function itemStep(dt) {
  if (duel || !run || tnOn()) return;
  const px = P.p.x,
    pz = P.p.z;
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
      const k = KB.IT.find(Boolean);
      say(ITM[itm][0] + (IS_MOBILE ? ': tap the item' : k ? ': press ' + kLabel(k) : ''));
    }
    const jmp = (px - bxPx) ** 2 + (pz - bxPz) ** 2 > 900;
    for (const c of remotes.values()) {
      if (!c.mines || !c.mines.length || now < invT) continue;
      for (const m of c.mines)
        if ((jmp ? (m[0] - px) ** 2 + (m[1] - pz) ** 2 : segD2(m[0], m[1], bxPx, bxPz, px, pz)) < MINER * MINER) {
          if (shield) {
            shield = false;
            invT = Math.max(invT, now + 0.8);
            say('Shield blocked a mine');
            SND.play('shield');
            shock(P.p, 0x9fe9ff, 26);
          } else kill(P, c);
          break;
        }
      if (!P.alive) break;
    }
  }
  if (P.alive) {
    let zin = 0;
    for (const c of remotes.values()) {
      const Z = c.zone;
      if (Z && (px - Z[0]) ** 2 + (pz - Z[1]) ** 2 < SZR * SZR) {
        zin = 1;
        break;
      }
    }
    if (zin) {
      P.stun = Math.max(P.stun || 0, now + 0.25);
      if (!inZ) {
        inZ = 1;
        say('Slow Zone!');
      }
    } else inZ = 0;
  }
  if (isHost) {
    const zs = [];
    if (now < szT) zs.push([szx, szz]);
    for (const c of remotes.values()) if (c.zone) zs.push(c.zone);
    if (zs.length)
      for (const a of AIs)
        if (!a.off && a.alive)
          for (const Z of zs)
            if ((a.p.x - Z[0]) ** 2 + (a.p.z - Z[1]) ** 2 < SZR * SZR) {
              a.stun = Math.max(a.stun || 0, now + 0.25);
              break;
            }
  }
  bxPx = px;
  bxPz = pz;
  for (let i = P.mines.length - 1; i >= 0; i--) {
    const m = P.mines[i];
    let boom = now - m[2] > MINEL ? -1 : 0;
    if (!boom)
      for (const c of remotes.values()) {
        const n = c.net;
        if (!n) continue;
        const d = (n.x - m[0]) ** 2 + (n.z - m[1]) ** 2;
        if (c.alive ? d < (MINER + 0.5) ** 2 : now - (c.dT || -9) < 1.5 && d < (MINER + 4) ** 2) {
          boom = 1;
          break;
        }
      }
    if (!boom && isHost)
      for (const a of AIs)
        if (!a.off && a.alive && (a.p.x - m[0]) ** 2 + (a.p.z - m[1]) ** 2 < MINER * MINER) {
          boom = 1;
          if (now >= (a.inv || 0)) {
            if (a.sh) {
              a.sh = false;
              a.inv = now + 0.8;
            } else kill(a, P);
          }
          break;
        }
    if (boom) {
      if (boom > 0) mineBoom(m[0], m[1]);
      P.mines.splice(i, 1);
      mnSeq = (mnSeq + 1) % 1000;
    }
  }
}
/* ===== 2.12 items: Laser, Trail Wipe, Slow Zone, Decoy. Like the others they travel in the owner's presence (lz, wi, sz, dc) and every rider decides for itself whether it was hit. ===== */
const LZG = new T.BoxGeometry(1, 1, 1),
  LZB = [],
  DCY = new Map();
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
        shield = false;
        invT = Math.max(invT, now + 0.8);
        say('Shield blocked a Laser');
        SND.play('shield');
        shock(P.p, 0x9fe9ff, 26);
      } else kill(P, from);
    }
  } else if (c.kind === 'ai' && isHost && now >= (c.inv || 0)) {
    if (c.sh) {
      c.sh = false;
      c.inv = now + 0.8;
    } else kill(c, from);
  }
}
function wipeFx(p, col) {
  shock({ x: p.x, z: p.z }, col, 20);
  shock({ x: p.x, z: p.z }, 0xffffff, 11);
}
/* Slow Zone: a patch on the grid. The owner's own bike is not slowed by it. */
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
  return c === P ? (now < szT ? [szx, szz] : null) : c.kind === 'remote' ? c.zone : null;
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
/* Decoy: a copy of the owner's bike that rides straight off at the owner's speed and pops after a few seconds. Every screen works out its place from the start, and it is harmless. */
function decoyMk(col) {
  const g = new T.Group(),
    inner = new T.Group();
  g.add(inner);
  const m = new T.MeshBasicMaterial({ color: 0x050b12 }),
    l = new T.MeshBasicMaterial({ color: col });
  const body = new T.Mesh(new T.BoxGeometry(0.5, 0.45, 2.4), m);
  body.position.y = 0.8;
  inner.add(body);
  const e = new T.LineSegments(new T.EdgesGeometry(body.geometry), new T.LineBasicMaterial({ color: col }));
  e.position.copy(body.position);
  inner.add(e);
  for (const z of [-0.9, 0.9]) {
    const w = new T.Mesh(new T.TorusGeometry(0.6, 0.1, 8, 24), l);
    w.rotation.y = Math.PI / 2;
    w.position.set(0, 0.7, z);
    inner.add(w);
  }
  return g;
}
function decoyDrop(key, pop) {
  const d = DCY.get(key);
  if (!d) return;
  if (pop) shock({ x: d.g.position.x, z: d.g.position.z }, d.col, 14);
  S.remove(d.g, d.tr);
  d.g.traverse(n => {
    if (n.geometry) n.geometry.dispose();
    if (n.material) n.material.dispose();
  });
  d.tr.material.dispose();
  DCY.delete(key);
}
function decoyStart(key, col, x, z, a, v) {
  decoyDrop(key);
  const g = decoyMk(col),
    tr = new T.Mesh(
      LZG,
      new T.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: 0.6,
        side: T.DoubleSide,
        blending: T.AdditiveBlending,
        depthWrite: false
      })
    );
  g.frustumCulled = false;
  tr.frustumCulled = false;
  g.position.set(x, 0, z);
  g.rotation.y = a;
  tr.scale.set(0.3, 2.2, 0.01);
  tr.rotation.y = a;
  tr.position.set(x, 1.1, z);
  S.add(g, tr);
  DCY.set(key, { g, tr, x0: x, z0: z, a, v: Math.max(30, Math.min(130, +v || 74)), t0: now, col });
}
function decoyTick() {
  for (const [k, d] of DCY) {
    const age = now - d.t0,
      fx = Math.sin(d.a),
      fz = Math.cos(d.a),
      m = HALF - 6,
      L = d.v * Math.max(0, age),
      x = d.x0 + fx * L,
      z = d.z0 + fz * L;
    if (age >= DCT || Math.abs(x) > m || Math.abs(z) > m || !run || duel) {
      decoyDrop(k, run && !duel);
      continue;
    }
    d.g.position.set(x, 0, z);
    d.tr.scale.z = Math.max(0.01, L);
    d.tr.position.set(d.x0 + (fx * L) / 2, 1.1, d.z0 + (fz * L) / 2);
  }
}
function itemReset() {
  szT = 0;
  for (const k of [...DCY.keys()]) decoyDrop(k);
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
    dc: [dcSeq, Math.round(dcx * 10) / 10, Math.round(dcz * 10) / 10, Math.round(dca * 1000) / 1000, Math.round(dcv)]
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
  const dc = pp.dc;
  if (Array.isArray(dc) && dc.length >= 5) {
    const sq = +dc[0] | 0;
    if (c.dcs === undefined) c.dcs = sq;
    else if (sq !== c.dcs) {
      c.dcs = sq;
      decoyStart(c.peer, c.col, +dc[1] || 0, +dc[2] || 0, +dc[3] || 0, +dc[4] || 74);
    }
  }
}
/* the item slot on the screen */
function itmUi() {
  const e = $('itm');
  if (!e) return;
  const rolling = now < itmRoll,
    show = run && P.alive && !duel && !paused && !tnOn() && (itm > 0 || itmPend > 0 || rolling);
  if (!show) {
    if (e.style.display !== 'none') {
      e.style.display = 'none';
      hudI = '';
    }
    return;
  }
  const id = rolling || itmPend ? 1 + (((now * 12) | 0) % (ITM.length - 1)) : itm,
    key = (rolling ? 'r' : 'h') + id;
  if (key === hudI && e.style.display === 'flex') return;
  hudI = key;
  e.style.display = 'flex';
  e.classList.toggle('roll', rolling || !!itmPend);
  e.style.setProperty('--ic', '#' + ITM[id][1].toString(16).padStart(6, '0'));
  $('itmi').innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    ITI[id] +
    '</svg>';
  $('itmn').textContent = rolling || itmPend ? '...' : ITM[id][0].toUpperCase();
  const k = KB.IT.find(Boolean);
  $('itmk').textContent = rolling || itmPend ? '' : IS_MOBILE ? 'TAP' : k ? kLabel(k) : '';
  e.setAttribute('aria-label', rolling || itmPend ? 'Rolling an item' : 'Use item: ' + ITM[id][0]);
}
$('itm').addEventListener('pointerdown', e => {
  e.preventDefault();
  e.stopPropagation();
  itemUse();
});
$('itm').addEventListener('click', e => e.preventDefault());

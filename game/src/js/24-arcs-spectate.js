/* ===== lightning arcs: from a streak of 5 a rider's wall crackles with electricity; everyone sees it on everyone (bots too). Follows Rider effects. ===== */
const ARC_COL = [0, 0, 0x7fe9ff, 0xffb347, 0xb18cff],
  ARC_N = [0, 0, 2, 3, 5],
  ARC_V = 9;
function arcMk() {
  const g = new T.Group();
  g.userData.fx = 1;
  g.frustumCulled = false;
  g.userData.b = [];
  const idx = [];
  for (let k = 0; k < ARC_V - 1; k++) {
    const o = k * 4;
    idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
  }
  const mkm = op => {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(new Float32Array((ARC_V - 1) * 12), 3));
    geo.setIndex(idx);
    const m = new T.Mesh(
      geo,
      new T.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: op,
        blending: T.AdditiveBlending,
        depthWrite: false,
        side: T.DoubleSide
      })
    );
    m.frustumCulled = false;
    m.visible = false;
    g.add(m);
    return m;
  };
  for (let i = 0; i < 5; i++) g.userData.b.push({ halo: mkm(0.45), core: mkm(1) });
  return g;
}
/* a jagged bolt drawn as a ribbon that always faces the camera, so it keeps its thickness seen from any side */
function arcRibbon(m, P_, w) {
  const pos = m.geometry.attributes.position.array,
    cx = cam.position.x,
    cy = cam.position.y,
    cz = cam.position.z;
  for (let k = 0; k < ARC_V - 1; k++) {
    const ax = P_[k * 3],
      ay = P_[k * 3 + 1],
      az = P_[k * 3 + 2],
      bx = P_[k * 3 + 3],
      by = P_[k * 3 + 4],
      bz = P_[k * 3 + 5],
      dx = bx - ax,
      dy = by - ay,
      dz = bz - az,
      tx = cx - (ax + bx) / 2,
      ty = cy - (ay + by) / 2,
      tz = cz - (az + bz) / 2;
    let sx = dy * tz - dz * ty,
      sy = dz * tx - dx * tz,
      sz = dx * ty - dy * tx;
    const l = Math.hypot(sx, sy, sz) || 1,
      f = w / 2 / l;
    sx *= f;
    sy *= f;
    sz *= f;
    const o = k * 12;
    pos[o] = ax - sx;
    pos[o + 1] = ay - sy;
    pos[o + 2] = az - sz;
    pos[o + 3] = ax + sx;
    pos[o + 4] = ay + sy;
    pos[o + 5] = az + sz;
    pos[o + 6] = bx - sx;
    pos[o + 7] = by - sy;
    pos[o + 8] = bz - sz;
    pos[o + 9] = bx + sx;
    pos[o + 10] = by + sy;
    pos[o + 11] = bz + sz;
  }
  m.geometry.attributes.position.needsUpdate = true;
}
const _ap = new Float32Array(ARC_V * 3);
function arcBolt(b, c, col) {
  const q = c.pts,
    n = q.length;
  if (n < 8) return false;
  const i = Math.max(1, n - 2 - Math.floor(Math.random() * Math.random() * Math.min(n - 3, 70))),
    a = q[i],
    a0 = q[i - 1],
    a1 = q[Math.min(n - 1, i + 1)];
  let dx = a1.x - a0.x,
    dz = a1.z - a0.z;
  const dl = Math.hypot(dx, dz) || 1;
  dx /= dl;
  dz /= dl;
  const sy = 1.2 + Math.random() * 0.5;
  let ex, ey, ez;
  if (Math.random() < 0.5) {
    const j = Math.max(0, Math.min(n - 1, i + (Math.random() < 0.5 ? -1 : 1) * (4 + Math.floor(Math.random() * 9))));
    ex = q[j].x;
    ez = q[j].z;
    ey = sy + (Math.random() - 0.5) * 0.4;
  } /* crackles along the top of the wall */
  else {
    const s = (Math.random() < 0.5 ? -1 : 1) * (1.8 + Math.random() * 3.2);
    ex = a.x - dz * s + dx * (Math.random() - 0.5) * 4;
    ez = a.z + dx * s + dz * (Math.random() - 0.5) * 4;
    ey = 0.1 + Math.random() * 1.1;
  } /* leaps off the wall */
  const amp = 0.35 + Math.random() * 0.35,
    len = Math.hypot(ex - a.x, ez - a.z) || 1,
    ux = (ex - a.x) / len,
    uz = (ez - a.z) / len;
  for (let k = 0; k < ARC_V; k++) {
    const f = k / (ARC_V - 1),
      w = Math.sin(Math.PI * f),
      j1 = (Math.random() - 0.5) * 2 * amp * w,
      j2 = (Math.random() - 0.5) * 2 * amp * w;
    _ap[k * 3] = a.x + (ex - a.x) * f - uz * j1;
    _ap[k * 3 + 1] = sy + (ey - sy) * f + j2 * 1.2;
    _ap[k * 3 + 2] = a.z + (ez - a.z) * f + ux * j1;
  }
  const sc = 1 + Math.hypot(a.x - cam.position.x, a.z - cam.position.z) / 45;
  arcRibbon(b.core, _ap, 0.16 * sc);
  arcRibbon(b.halo, _ap, 0.7 * sc);
  b.halo.material.color.setHex(col);
  b.halo.material.opacity = 0.3 + Math.random() * 0.25;
  b.core.material.opacity = 0.75 + Math.random() * 0.25;
  return true;
}
function arcTick(c, t) {
  const st = c.streak | 0,
    k = stkK(st),
    on =
      SET.fx &&
      run &&
      !duel &&
      c.alive &&
      c.g.visible &&
      !c.off &&
      st >= 5 &&
      (c === P || Math.hypot(c.p.x - cam.position.x, c.p.z - cam.position.z) < 260);
  let g = c.arc;
  if (!on) {
    if (g && g.visible) g.visible = false;
    return;
  }
  if (!g) {
    g = c.arc = arcMk();
    S.add(g);
  }
  g.visible = true;
  if (t - (c.arcT || 0) < 0.07) return;
  c.arcT = t + Math.random() * 0.03;
  const n = ARC_N[k],
    col = ARC_COL[k];
  g.userData.b.forEach((b, i) => {
    const show = i < n && Math.random() < 0.85 && arcBolt(b, c, col);
    b.core.visible = b.halo.visible = !!show;
  });
}
function arcFree(c) {
  if (!c.arc) return;
  S.remove(c.arc);
  c.arc.traverse(n => {
    if (n.geometry) n.geometry.dispose();
    if (n.material) n.material.dispose();
  });
  c.arc = null;
}
/* ===== spectating: after you derez, Watch (the E key or the button) follows another rider with the chase camera. Friends come first, then everyone else;
   left and right (or a tap on the left or right half of the screen) switch rider, boost or Respawn goes back in. Bots are only offered when no real rider is alive. ===== */
const specIdOf = c => (c.kind === 'remote' ? c.peer : 'ai:' + c.name),
  specNm = c => String(c.kind === 'remote' ? c.nm || 'Rider' : c.name);
function specList() {
  const fr = new Set(FR.snap && FR.snap.friends ? FR.snap.friends.map(f => f.code) : []),
    L = [];
  for (const c of C) if (c.kind === 'remote' && c.alive && c.g.visible && !c.off) L.push(c);
  if (!L.length) for (const c of AIs) if (!c.off && c.alive && c.g.visible) L.push(c);
  const isF = c => (c.kind === 'remote' && c.fc && fr.has(c.fc) ? 1 : 0);
  L.sort((a, b) => isF(b) - isF(a) || specNm(a).localeCompare(specNm(b)));
  return L;
}
function specTarget() {
  const L = specList();
  return L.find(c => specIdOf(c) === specId) || L[0] || null;
}
function specStep(d) {
  const L = specList();
  if (!L.length) return;
  let i = L.findIndex(c => specIdOf(c) === specId);
  i = i < 0 ? 0 : (i + d + L.length) % L.length;
  specId = specIdOf(L[i]);
  specKey = '';
  SND.play('tick');
}
function specStart() {
  if (!run || duel || P.alive || menuOpen || specOn) return;
  const L = specList();
  if (!L.length) {
    say('Nobody else is riding right now');
    return;
  }
  specOn = true;
  specId = specIdOf(L[0]);
  P.t = 1e9;
  specKey = '';
  SND.play('tick');
}
function specStop() {
  if (!specOn) return;
  specOn = false;
  specKey = '';
  if (tnSpec() || tnHold) return;
  P.t = 0;
}
function specUi(dt) {
  const el = $('spb'),
    dead = run && !P.alive && !duel && !menuOpen && !tnHold;
  if (!dead) {
    if (specOn && !(run && !duel)) specOn = false;
    if (el.style.display !== 'none') {
      el.style.display = 'none';
      specKey = '';
    }
    return;
  }
  let tg = null;
  if (specOn) {
    tg = specTarget();
    if (tg) {
      specId = specIdOf(tg);
      specNone = 0;
    } else {
      specNone += dt;
      if (specNone > 1.5) {
        specStop();
        return;
      }
    }
  }
  const L = specOn ? null : specList(),
    chip =
      P.t > 0 &&
      P.t < 1.5 &&
      L.length /* 2.64.4: not in the first half second after a crash, when a thumb still taps to turn and landed on it */,
    key = specOn ? 'o' + (tg ? specIdOf(tg) + ':' + (tg.streak | 0) : '-') : 'c' + (chip ? 1 : 0);
  if (key === specKey) return;
  specKey = key;
  if (!specOn && !chip) {
    el.style.display = 'none';
    return;
  }
  el.textContent = '';
  el.className = specOn ? '' : 'chip';
  el.style.display = 'flex';
  const mkb = (txt, fn, cls, label) => {
    const b = mkEl('button', cls || '', txt);
    b.tabIndex = -1;
    if (label) b.setAttribute('aria-label', label);
    b.addEventListener('mousedown', e => e.preventDefault());
    b.addEventListener('click', fn);
    return b;
  };
  if (!specOn) {
    const k = KB.SP && KB.SP.find(Boolean);
    el.append(mkb('Watch a rider' + (!IS_MOBILE && k ? ' (' + kLabel(k) + ')' : ''), specStart));
    return;
  }
  const fr = !!(tg && tg.kind === 'remote' && tg.fc && FR.snap && FR.snap.friends && FR.snap.friends.some(f => f.code === tg.fc));
  const n = mkEl('span', 'spn'),
    nm = mkEl('b', '', tg ? specNm(tg) : '');
  nm.style.color = tg && KFC.includes(tg.col) ? hx(tg.col) : '#fff';
  n.append(mkEl('span', 'spw', 'Watching '), nm);
  if (tg) {
    const bits = [];
    if (fr) bits.push('friend');
    if (tg.kind === 'ai') bits.push('bot');
    if ((tg.streak | 0) >= 3) bits.push('streak ' + (tg.streak | 0));
    if (bits.length) n.append(mkEl('small', '', bits.join(' \u00b7 ')));
  }
  el.append(
    mkb('\u2039', () => specStep(-1), '', 'Previous rider'),
    n,
    mkb('\u203a', () => specStep(1), '', 'Next rider'),
    ...(tnSpec()
      ? []
      : [
          mkb(
            IS_MOBILE ? 'Respawn (or BOOST)' : 'Respawn' + (KB.B && KB.B.find(Boolean) ? ' (' + kLabel(KB.B.find(Boolean)) + ')' : ''),
            specStop,
            'go'
          )
        ])
  );
}

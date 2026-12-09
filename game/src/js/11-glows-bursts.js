/* ===== glows and derez bursts (2.7). Soft glowing dots come from one pool that is drawn in a single call, so a full arena of glowing riders stays cheap.
   Level rewards pick a glow (GLOW) and a derez burst (DBR); both are sent in the rider's presence (gf, bf) so everyone sees them. All of it follows the Rider effects setting. ===== */
const FXN = 1100,
  fxPos = new Float32Array(FXN * 3),
  fxCol = new Float32Array(FXN * 4),
  fxSz = new Float32Array(FXN),
  fxV = new Float32Array(FXN * 3),
  fxL = new Float32Array(FXN),
  fxM = new Float32Array(FXN).fill(1),
  fxS0 = new Float32Array(FXN),
  fxS1 = new Float32Array(FXN),
  fxC0 = new Float32Array(FXN * 3),
  fxC1 = new Float32Array(FXN * 3),
  fxG = new Float32Array(FXN),
  fxD = new Float32Array(FXN),
  STARC = [0xffb52e, 0xff6fbf, 0x6fdcff, 0xffe08a],
  GLG = new T.PlaneGeometry(1, 1);
let fxPts = null,
  fxI = 0,
  fxAct = 0,
  fxPrev = 0,
  GLT = null;
function fxInit() {
  const g = new T.BufferGeometry(),
    dyn = (a, n) => new T.BufferAttribute(a, n).setUsage(T.DynamicDrawUsage);
  g.setAttribute('position', dyn(fxPos, 3));
  g.setAttribute('col', dyn(fxCol, 4));
  g.setAttribute('size', dyn(fxSz, 1));
  const m = new T.ShaderMaterial({
    uniforms: { sc: { value: 300 } },
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader:
      'attribute vec4 col;attribute float size;uniform float sc;varying vec4 vC;void main(){vC=vec4(col.rgb*1.45,col.a);vec4 mv=modelViewMatrix*vec4(position,1.0);gl_PointSize=min(size*sc/max(-mv.z,0.5),80.0);gl_Position=projectionMatrix*mv;}',
    fragmentShader:
      'varying vec4 vC;void main(){float d=length(gl_PointCoord-vec2(0.5));gl_FragColor=vec4(vC.rgb,vC.a*smoothstep(0.5,0.0,d));}'
  });
  fxPts = new T.Points(g, m);
  fxPts.frustumCulled = false;
  fxPts.visible = false;
  fxPts.renderOrder = 3;
  S.add(fxPts);
}
/* one dot: position, velocity, life, size at start and end, color at start and end, gravity (negative rises), drag */
function fxp(x, y, z, vx, vy, vz, life, s0, s1, c0, c1, g, dr) {
  if (!fxPts) fxInit();
  const i = fxI,
    j = i * 3;
  fxI = (fxI + 1) % FXN;
  fxPos[j] = x;
  fxPos[j + 1] = y;
  fxPos[j + 2] = z;
  fxV[j] = vx;
  fxV[j + 1] = vy;
  fxV[j + 2] = vz;
  fxL[i] = fxM[i] = life;
  fxS0[i] = s0;
  fxS1[i] = s1;
  _tc.setHex(c0);
  fxC0[j] = _tc.r;
  fxC0[j + 1] = _tc.g;
  fxC0[j + 2] = _tc.b;
  _tc.setHex(c1 === undefined ? c0 : c1);
  fxC1[j] = _tc.r;
  fxC1[j + 1] = _tc.g;
  fxC1[j + 2] = _tc.b;
  fxG[i] = g || 0;
  fxD[i] = dr || 0;
  if (life + 0.05 > fxAct) fxAct = life + 0.05;
  fxPts.visible = true;
}
function fxStep(dt) {
  const A = fxPts.geometry.attributes;
  for (let i = 0; i < FXN; i++) {
    let L = fxL[i];
    if (L <= 0) continue;
    L -= dt;
    fxL[i] = L;
    if (L <= 0) {
      fxSz[i] = 0;
      continue;
    }
    const j = i * 3,
      k = i * 4,
      u = 1 - L / fxM[i],
      dr = Math.exp(-fxD[i] * dt);
    fxV[j] *= dr;
    fxV[j + 1] = fxV[j + 1] * dr - fxG[i] * dt;
    fxV[j + 2] *= dr;
    fxPos[j] += fxV[j] * dt;
    fxPos[j + 1] += fxV[j + 1] * dt;
    fxPos[j + 2] += fxV[j + 2] * dt;
    if (fxPos[j + 1] < 0.05) {
      fxPos[j + 1] = 0.05;
      fxV[j + 1] *= -0.35;
    }
    fxCol[k] = fxC0[j] + (fxC1[j] - fxC0[j]) * u;
    fxCol[k + 1] = fxC0[j + 1] + (fxC1[j + 1] - fxC0[j + 1]) * u;
    fxCol[k + 2] = fxC0[j + 2] + (fxC1[j + 2] - fxC0[j + 2]) * u;
    fxCol[k + 3] = Math.min(1, u * 12) * Math.min(1, (1 - u) * 2.2);
    fxSz[i] = fxS0[i] + (fxS1[i] - fxS0[i]) * u;
  }
  A.position.needsUpdate = A.col.needsUpdate = A.size.needsUpdate = true;
}
const hsx = (h, s, l) => {
  _tc.setHSL((((h % 360) + 360) % 360) / 360, s, l);
  return _tc.getHex();
};
function fxClamp() {
  if (!GLOW[PROG.gfx] || !okL(GLOW[PROG.gfx][1], GLOW[PROG.gfx][3])) PROG.gfx = 0;
  if (!DBR[PROG.bfx] || !okL(DBR[PROG.bfx][1], DBR[PROG.bfx][3])) PROG.bfx = 0;
}
function bfxOf(c) {
  return c === P ? PROG.bfx : c.bfx | 0;
}
function glTex() {
  if (GLT) return GLT;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d'),
    g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.45, 'rgba(255,255,255,.45)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  return (GLT = new T.CanvasTexture(c));
}
/* the pool of light under a glowing rider */
function glMk(c) {
  const g = new T.Group(),
    m = new T.Mesh(
      GLG,
      new T.MeshBasicMaterial({
        map: glTex(),
        color: 0xffffff,
        transparent: true,
        opacity: 0.55,
        blending: T.AdditiveBlending,
        depthWrite: false,
        side: T.DoubleSide
      })
    );
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.07;
  m.scale.setScalar(7.4);
  m.userData.fx = 1;
  m.frustumCulled = false;
  g.userData.d = m;
  g.add(m);
  return g;
}
function glFree(c) {
  if (c.gl) {
    c.g.remove(c.gl);
    c.gl.userData.d.material.dispose();
    c.gl = null;
  }
  if (c.glz) {
    S.remove(c.glz);
    c.glz.traverse(n => {
      if (n.geometry) n.geometry.dispose();
      if (n.material) n.material.dispose();
    });
    c.glz = null;
  }
  c.gid = 0;
}
/* a short bolt that jumps from the rider's body to a point around it (same camera-facing ribbon as the streak lightning) */
function zapBolt(b, c) {
  const R_ = Math.random,
    x0 = c.p.x + (R_() - 0.5) * 0.8,
    y0 = 0.5 + R_() * 0.9,
    z0 = c.p.z + (R_() - 0.5) * 0.8,
    a = R_() * 6.283,
    r = 2 + R_() * 1.8,
    ex = c.p.x + Math.cos(a) * r,
    ey = 0.1 + R_() * 1.8,
    ez = c.p.z + Math.sin(a) * r,
    amp = 0.3 + R_() * 0.3,
    len = Math.hypot(ex - x0, ez - z0) || 1,
    ux = (ex - x0) / len,
    uz = (ez - z0) / len;
  for (let k = 0; k < ARC_V; k++) {
    const f = k / (ARC_V - 1),
      w = Math.sin(Math.PI * f),
      j1 = (R_() - 0.5) * 2 * amp * w,
      j2 = (R_() - 0.5) * 2 * amp * w;
    _ap[k * 3] = x0 + (ex - x0) * f - uz * j1;
    _ap[k * 3 + 1] = y0 + (ey - y0) * f + j2;
    _ap[k * 3 + 2] = z0 + (ez - z0) * f + ux * j1;
  }
  const sc = 1 + Math.hypot(c.p.x - cam.position.x, c.p.z - cam.position.z) / 45;
  arcRibbon(b.core, _ap, 0.13 * sc);
  arcRibbon(b.halo, _ap, 0.55 * sc);
  b.halo.material.color.setHex(R_() < 0.5 ? 0x4fd8ff : 0xb4f0ff);
  b.halo.material.opacity = 0.3 + R_() * 0.25;
  b.core.material.opacity = 0.7 + R_() * 0.3;
  return true;
}
const gOf = c => (c === P ? (GAR.on ? GAR.pv.gfx : PROG.gfx) : c.gfx | 0);
function glowTick(c, t, dt) {
  const R_ = Math.random,
    want = gOf(c);
  if (want !== (c.gid | 0)) {
    glFree(c);
    c.gid = want;
  }
  const on =
    want > 0 &&
    SET.fx &&
    (run ? c.alive : c === P && GAR.on) /* 2.50: the bike parked in the Garage glows too */ &&
    c.g.visible &&
    !c.off &&
    (c === P || Math.hypot(c.p.x - cam.position.x, c.p.z - cam.position.z) < 230);
  if (!on) {
    if (c.gl) c.gl.visible = false;
    if (c.glz) c.glz.visible = false;
    return;
  }
  if (!c.gl) {
    c.gl = glMk(c);
    c.g.add(c.gl);
  }
  c.gl.visible = true;
  const m = c.gl.userData.d,
    mat = m.material,
    px = c.p.x,
    pz = c.p.z,
    sx = Math.sin(c.a),
    sz = Math.cos(c.a),
    q = (c === P ? 1 : 0.7) * (IS_MOBILE ? 0.6 : 1),
    iv = Math.min(110, c.v || 0) * 0.7,
    ix = sx * iv,
    iz = sz * iv; /* dots start with most of the rider's speed, so they hang around the bike and then fall back into a tail */
  const em = rate => {
    c.fxa = (c.fxa || 0) + rate * q * dt;
    let n = 0;
    while (c.fxa >= 1 && n < 8) {
      c.fxa--;
      n++;
    }
    if (c.fxa > 8) c.fxa = 0;
    return n;
  };
  if (want === 1) {
    mat.color.setHex(c.col);
    mat.opacity = 0.75 + 0.15 * Math.sin(t * 2 + c.k);
    m.scale.setScalar(7.6 + 0.5 * Math.sin(t * 2 + c.k));
    for (let n = em(12); n > 0; n--)
      fxp(px + (R_() - 0.5) * 3, 0.2, pz + (R_() - 0.5) * 3, ix, 1.4 + R_() * 1.6, iz, 1.4, 0.55, 0.15, c.col, 0xffffff, 0, 0.5);
  } else if (want === 2) {
    mat.color.setHex(0xff6a1a);
    mat.opacity = 0.65 + 0.2 * R_();
    for (let n = em(62); n > 0; n--) {
      const lat = (R_() - 0.5) * 0.7,
        bk = 1.2 + R_() * 0.6,
        sp = 1.5 + R_() * 3;
      fxp(
        px - sx * bk + sz * lat,
        0.3 + R_() * 0.5,
        pz - sz * bk - sx * lat,
        ix * 0.9 - sx * sp + (R_() - 0.5) * 1.2,
        3.5 + R_() * 3.5,
        iz * 0.9 - sz * sp + (R_() - 0.5) * 1.2,
        0.5 + R_() * 0.4,
        1.6,
        0.35,
        0xffe27a,
        0xff2200,
        -4,
        1.4
      );
    }
    if (R_() < dt * 7)
      fxp(
        px - sx * 1.5,
        0.8,
        pz - sz * 1.5,
        ix * 0.8 + (R_() - 0.5) * 4,
        6 + R_() * 4,
        iz * 0.8 + (R_() - 0.5) * 4,
        0.9,
        0.4,
        0.12,
        0xffd27a,
        0xff3300,
        14,
        0.3
      );
  } else if (want === 3) {
    mat.color.setHex(0x4fd8ff);
    mat.opacity = 0.55 + 0.25 * R_();
    for (let n = em(24); n > 0; n--) {
      const a = R_() * 6.283,
        r = 1.3 + R_() * 1.2,
        s = 6 + R_() * 8;
      fxp(
        px + Math.cos(a) * r,
        0.3 + R_() * 1.4,
        pz + Math.sin(a) * r,
        ix * 0.8 + Math.cos(a) * s,
        4 + R_() * 7,
        iz * 0.8 + Math.sin(a) * s,
        0.3 + R_() * 0.25,
        0.7,
        0.12,
        0xffffff,
        0x2ab8ff,
        28,
        0.6
      );
    }
    if (!c.glz) {
      c.glz = arcMk();
      S.add(c.glz);
    }
    const g = c.glz;
    g.visible = true;
    if (t - (c.glT || 0) >= 0.07) {
      c.glT = t + R_() * 0.04;
      g.userData.b.forEach((b, i) => {
        const show = i < 3 && R_() < 0.75 && zapBolt(b, c);
        b.core.visible = b.halo.visible = !!show;
      });
    }
  } else if (want === 4) {
    mat.color.setHex(0xbfeaff);
    mat.opacity = 0.7 + 0.1 * Math.sin(t * 1.7 + c.k);
    for (let n = em(34); n > 0; n--) {
      const a = R_() * 6.283,
        r = R_() * 2.6,
        bk = R_() * 1.5;
      fxp(
        px + Math.cos(a) * r - sx * bk,
        0.4 + R_() * 2.2,
        pz + Math.sin(a) * r - sz * bk,
        ix * 0.85 + (R_() - 0.5) * 1.4,
        -0.2 - R_() * 0.6,
        iz * 0.85 + (R_() - 0.5) * 1.4,
        1.5 + R_() * 0.8,
        R_() < 0.25 ? 1.2 : 0.7,
        0.3,
        0xffffff,
        0x6fc8ff,
        0,
        0.7
      );
    }
  } else if (want === 5) {
    mat.color.setHex(0xffd86b);
    mat.opacity = 0.65 + 0.12 * Math.sin(t * 2.3 + c.k);
    for (let n = em(46); n > 0; n--) {
      const bk = 1 + R_() * 1.6,
        lat = (R_() - 0.5) * 1.1;
      fxp(
        px - sx * bk + sz * lat,
        0.5 + R_() * 1.9,
        pz - sz * bk - sx * lat,
        ix * 0.8 + (R_() - 0.5) * 0.9,
        0.6 + R_() * 1.4,
        iz * 0.8 + (R_() - 0.5) * 0.9,
        1.3 + R_() * 0.8,
        0.7,
        R_() < 0.2 ? 1.9 : 1.3,
        STARC[(R_() * 4) | 0],
        0xff7ad9,
        -0.5,
        0.5
      );
    }
  } else if (want === 6) {
    mat.color.setHex(hsx(t * 70, 1, 0.55));
    mat.opacity = 0.7;
    for (let n = em(60); n > 0; n--) {
      const tt = t - n / (60 * q);
      for (let i = 0; i < 3; i++) {
        const a = tt * 3.4 + i * 2.0944,
          rr = 1.9 + 0.2 * Math.sin(tt * 2 + i),
          x = px + Math.cos(a) * rr,
          y = 1.1 + 0.35 * Math.sin(tt * 2.6 + i),
          z = pz + Math.sin(a) * rr,
          h = tt * 80 + i * 120,
          col = hsx(h, 1, 0.6);
        fxp(x, y, z, ix, 0, iz, 0.09, 2.2, 1.7, col, col, 0, 0);
        fxp(
          x,
          y,
          z,
          ix * 0.35 + (R_() - 0.5) * 0.6,
          (R_() - 0.5) * 0.6,
          iz * 0.35 + (R_() - 0.5) * 0.6,
          0.5,
          1.3,
          0.15,
          col,
          hsx(h + 60, 1, 0.3),
          0,
          0.8
        );
      }
    }
  } else if (want === 7) {
    const h0 = 110 + (Math.sin(t * 0.7) + 1) * 95;
    mat.color.setHex(hsx(h0, 1, 0.5));
    mat.opacity = 0.8;
    for (let n = em(44); n > 0; n--) {
      const a = R_() * 6.283,
        r = 1.1 + R_() * 1.5,
        h = 110 + R_() * 190,
        s = Math.sin(a),
        co = Math.cos(a);
      fxp(
        px + co * r,
        0.15,
        pz + s * r,
        ix * 0.85 - s * 1.6,
        2.4 + R_() * 2.6,
        iz * 0.85 + co * 1.6,
        1.2 + R_() * 0.6,
        1.6,
        2.8,
        hsx(h, 1, 0.42),
        hsx(h + 40, 1, 0.34),
        0,
        0.6
      );
    }
  } else if (want === 8) {
    mat.color.setHex(hsx(250 + 40 * Math.sin(t), 1, 0.55));
    mat.opacity = 0.75;
    for (let n = em(72); n > 0; n--) {
      const a = t * 6 + R_() * 6.283,
        r = 0.7 + R_() * 0.6,
        h = 190 + R_() * 110,
        ca = Math.cos(a),
        sa = Math.sin(a);
      fxp(
        px + ca * r,
        0.2 + R_() * 0.3,
        pz + sa * r,
        ix * 0.92 - sa * 6 + ca * 2.4,
        5 + R_() * 3.5,
        iz * 0.92 + ca * 6 + sa * 2.4,
        0.9,
        1,
        0.25,
        hsx(h, 1, 0.68),
        hsx(h + 70, 1, 0.45),
        0,
        0.35
      );
    }
  } else if (want === 9) {
    mat.color.setHex(0xffc94a);
    mat.opacity = 0.7;
    for (let n = em(56); n > 0; n--) {
      const k = (R_() * 10) | 0,
        a = t * 2.2 + k * 0.6283,
        r = 1.2,
        y = 3.15 + (k % 2 ? 0.6 : 0) + R_() * 0.08;
      fxp(px + Math.cos(a) * r, y, pz + Math.sin(a) * r, ix, 0, iz, 0.12, 1.2, 1, 0xfff0b0, 0xffb300, 0, 0);
      if (R_() < 0.35)
        fxp(
          px + Math.cos(a) * r,
          y,
          pz + Math.sin(a) * r,
          ix * 0.9 + (R_() - 0.5),
          -0.4 - R_(),
          iz * 0.9 + (R_() - 0.5),
          0.9,
          0.55,
          0.1,
          0xfff3c4,
          0xff9d00,
          3,
          0.5
        );
    }
  } else if (want === 10) {
    mat.color.setHex(0xd97757);
    mat.opacity = 0.6 + 0.15 * Math.sin(t * 3 + c.k);
    const N = 6,
      nd = i => {
        const a = t * 1.3 + (i * 6.283) / N,
          y = 0.9 + 0.6 * Math.sin(t * 2 + i * 1.7);
        return [px + Math.cos(a) * 2.1, y, pz + Math.sin(a) * 2.1];
      };
    for (let n = em(70); n > 0; n--) {
      const i = (R_() * N) | 0,
        A = nd(i),
        B = nd((i + 1 + ((R_() * 2) | 0)) % N),
        f = R_();
      fxp(
        A[0] + (B[0] - A[0]) * f,
        A[1] + (B[1] - A[1]) * f,
        A[2] + (B[2] - A[2]) * f,
        ix,
        0,
        iz,
        0.12,
        0.55,
        0.3,
        f < 0.5 ? 0xffd9c4 : 0xd97757,
        0xd97757,
        0,
        0
      );
    }
    for (let i = 0; i < N; i++) {
      if (R_() < dt * 8) {
        const A = nd(i);
        fxp(A[0], A[1], A[2], ix, 0, iz, 0.35, 1.5, 0.3, 0xffffff, 0xff9466, 0, 0);
      }
    }
  } else if (want === 11) {
    mat.color.setHex(0xffb084);
    mat.opacity = 0.55 + 0.1 * Math.sin(t * 2 + c.k);
    for (let n = em(64); n > 0; n--) {
      const a = R_() * 6.283,
        r = 1.2 + R_() * 1.3,
        g = R_(),
        col = g < 0.3 ? 0xffffff : g < 0.65 ? 0xd97757 : 0xffd9c4,
        sq = R_() < 0.25;
      fxp(
        px + Math.cos(a) * r,
        0.2,
        pz + Math.sin(a) * r,
        ix * 0.9,
        7 + R_() * 7,
        iz * 0.9,
        0.9 + R_() * 0.5,
        sq ? 1.5 : 0.9,
        sq ? 0.3 : 0.15,
        col,
        0xd97757,
        0,
        0
      );
    }
  } else if (want === 12) {
    /* Sonar (2.54): a ring of light ripples out along the ground every 0.7 seconds */
    mat.color.setHex(c.col);
    mat.opacity = 0.45 + 0.2 * Math.sin(t * 4 + c.k);
    if (t - (c.gsT || 0) >= 0.7) {
      c.gsT = t;
      const N = Math.max(16, Math.round(40 * q));
      for (let i = 0; i < N; i++) {
        const a = (i / N) * 6.283;
        fxp(
          px + Math.cos(a) * 0.8,
          0.15,
          pz + Math.sin(a) * 0.8,
          ix + Math.cos(a) * 9,
          0,
          iz + Math.sin(a) * 9,
          0.9,
          0.75,
          0.25,
          0xffffff,
          c.col,
          0,
          0.6
        );
      }
    }
  } else if (want === 13) {
    /* Prism Wake (2.54): rainbow sparks stream out behind */
    mat.color.setHSL((t * 0.2) % 1, 1, 0.55);
    mat.opacity = 0.6;
    for (let n = em(44); n > 0; n--) {
      const lat = (R_() - 0.5) * 0.9,
        bk = 1.3 + R_() * 0.5;
      _tc.setHSL((t * 0.5 + R_() * 0.3) % 1, 1, 0.6);
      fxp(
        px - sx * bk + sz * lat,
        0.5 + R_() * 0.9,
        pz - sz * bk - sx * lat,
        ix * 0.85 - sx * 2,
        0.5 + R_(),
        iz * 0.85 - sz * 2,
        0.9 + R_() * 0.4,
        0.65,
        0.15,
        _tc.getHex(),
        0xffffff,
        0,
        0.9
      );
    }
  } else if (want === 14) {
    /* Galaxy (2.54): three spiral arms of stars turn slowly under the bike, around a bright core */
    mat.color.setHex(0x8a5cff);
    mat.opacity = 0.55 + 0.1 * Math.sin(t * 1.5 + c.k);
    for (let n = em(170); n > 0; n--) {
      const arm = (R_() * 3) | 0,
        r = 0.4 + R_() * 2.8,
        a = t * 0.9 + (arm * 6.283) / 3 + r * 1.15 + (R_() - 0.5) * 0.35,
        hot = r < 1,
        cc = hot ? 0xfff2d8 : R_() < 0.5 ? 0x9fb4ff : 0xff8fe0;
      fxp(
        px + Math.cos(a) * r,
        0.12 + R_() * 0.1,
        pz + Math.sin(a) * r,
        ix,
        0.2,
        iz,
        0.6 + R_() * 0.4,
        hot ? 0.6 : 0.45,
        0.1,
        cc,
        0x5a2bff,
        0,
        0
      );
    }
    if (R_() < dt * 6) fxp(px, 0.2, pz, ix, 0.4, iz, 0.6, 1.6, 0.4, 0xffffff, 0xb18cff, 0, 0);
  }
}
/* level up and exclusive unlock (2.20): a pillar of light and two rings at the rider */
function lvCelebrate(c, col, big) {
  if (!SET.fx || !c || !c.p) return;
  const R_ = Math.random,
    x = c.p.x,
    z = c.p.z,
    iv = Math.min(110, c.v || 0) * 0.85,
    ix = Math.sin(c.a) * iv,
    iz = Math.cos(c.a) * iv;
  shock(c.p, col, big ? 42 : 30);
  shock(c.p, 0xffffff, 18);
  for (let i = 0; i < (big ? 150 : 90); i++) {
    const a = R_() * 6.283,
      r = R_() * 1.6;
    fxp(
      x + Math.cos(a) * r,
      0.3 + R_() * 0.5,
      z + Math.sin(a) * r,
      ix + Math.cos(a) * 1.5,
      16 + R_() * 26,
      iz + Math.sin(a) * 1.5,
      1 + R_() * 0.7,
      1.6,
      0.3,
      0xffffff,
      col,
      -1,
      0.6
    );
  }
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * 6.283;
    fxp(x, 0.6, z, ix + Math.cos(a) * 22, 3, iz + Math.sin(a) * 22, 0.7, 1.3, 0.2, col, 0xffffff, 0, 1.2);
  }
}
/* derez bursts */
var BEAMG = null; /* the Upload burst's beam, made once and shared (2.54) */
function burstFx(st, p, col) {
  const R_ = Math.random,
    x = p.x,
    z = p.z;
  if (st === 1) {
    const C = [0xff4d4d, 0xffd23f, 0x57ff7a, 0x19e6ff, 0xe040fb, 0xff9ad5, 0xffffff, 0xff8a65];
    for (let i = 0; i < 80; i++) {
      const a = R_() * 6.283,
        sp = 4 + R_() * 15,
        cc = C[(R_() * C.length) | 0];
      fxp(x, 0.8, z, Math.cos(a) * sp, 9 + R_() * 16, Math.sin(a) * sp, 1.4 + R_() * 0.8, 1, 0.9, cc, cc, 24, 0.5);
    }
  } else if (st === 2) {
    for (let i = 0; i < 36; i++) {
      const m = new T.Mesh(PG, new T.MeshBasicMaterial({ color: i % 3 ? col : 0xffffff, transparent: true })),
        a = R_() * 6.283,
        sp = 14 + R_() * 28;
      m.position.set(x, 0.8, z);
      m.scale.set(1.2 + R_() * 2.4, 0.3 + R_() * 0.9, 1.2 + R_() * 2.4);
      m.rotation.set(R_() * 3, R_() * 3, R_() * 3);
      m.userData = { v: new T.Vector3(Math.cos(a) * sp, 6 + R_() * 20, Math.sin(a) * sp), l: 1.2 };
      S.add(m);
      PR.push(m);
    }
    for (let i = 0; i < 24; i++) {
      const a = R_() * 6.283,
        sp = 10 + R_() * 24;
      fxp(x, 0.8, z, Math.cos(a) * sp, 4 + R_() * 14, Math.sin(a) * sp, 0.5 + R_() * 0.4, 0.9, 0.2, 0xffffff, col, 22, 0.8);
    }
  } else if (st === 3) {
    const GC = [0x19e6ff, 0xff2bd6, 0xffffff, 0x19e6ff],
      sn = v => Math.round(v / 0.6) * 0.6;
    for (let i = 0; i < 90; i++) {
      const a = R_() * 6.283,
        r = R_() * 5,
        cc = GC[(R_() * 4) | 0],
        s = 0.9 + R_() * 0.9;
      fxp(sn(x + Math.cos(a) * r), sn(0.3 + R_() * 4.2), sn(z + Math.sin(a) * r), 0, 0, 0, 0.1 + R_() * 0.6, s, s, cc, cc, 0, 0);
    }
    for (let i = 0; i < 22; i++) {
      const sg = R_() < 0.5 ? -1 : 1,
        cc = GC[(R_() * 3) | 0];
      fxp(x + (R_() - 0.5) * 3, 0.4 + R_() * 3, z + (R_() - 0.5) * 3, sg * (40 + R_() * 40), 0, 0, 0.3, 0.6, 0.2, cc, cc, 0, 0);
    }
    shock(p, 0xff2bd6, 22);
  } else if (st === 4) {
    shock(p, 0xffffff, 60);
    shock(p, col, 36);
    const f = new T.Mesh(
      SPG,
      new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, blending: T.AdditiveBlending, depthWrite: false })
    );
    f.position.set(x, 1, z);
    f.userData = { v: new T.Vector3(), l: 1, sh: 11, o: 0.55 };
    S.add(f);
    PR.push(f);
    for (let i = 0; i < 100; i++) {
      const a = R_() * 6.283,
        sp = 22 + R_() * 28;
      fxp(x, 0.9, z, Math.cos(a) * sp, (R_() - 0.3) * 6, Math.sin(a) * sp, 0.7 + R_() * 0.5, 2.2, 0.4, 0xffffff, col, 0, 1.6);
    }
    for (let i = 0; i < 46; i++)
      fxp(
        x + (R_() - 0.5) * 1.4,
        0.5,
        z + (R_() - 0.5) * 1.4,
        (R_() - 0.5) * 3,
        18 + R_() * 30,
        (R_() - 0.5) * 3,
        0.8 + R_() * 0.6,
        1.8,
        0.5,
        0xfff6d0,
        col,
        -2,
        0.8
      );
  } else if (st === 5) {
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * 6.283 + R_() * 0.2,
        hc = hsx(i * 26, 1, 0.6);
      for (let j = 0; j < 9; j++) {
        const sp = 10 + j * 3.4;
        fxp(x, 1, z, Math.cos(a) * sp, 7 + j * 1.6, Math.sin(a) * sp, 1 + R_() * 0.4, 1.3, 0.5, 0xffffff, hc, 20, 0.4);
      }
    }
    shock(p, 0xffffff, 34);
  } else if (st === 6) {
    for (let i = 0; i < 110; i++) {
      const a = R_() * 6.283,
        r = 10 + R_() * 7,
        y = 0.4 + R_() * 4;
      fxp(
        x + Math.cos(a) * r,
        y,
        z + Math.sin(a) * r,
        -Math.cos(a) * r * 1.9,
        (1.1 - y) * 1.9,
        -Math.sin(a) * r * 1.9,
        0.5,
        1.2,
        0.2,
        0xb18cff,
        0x2a0b5c,
        0,
        0
      );
    }
    shock(p, 0x7c4dff, 14);
    setTimeout(() => {
      if (!SET.fx) return;
      shock(p, 0xffffff, 58);
      shock(p, 0x9b5cff, 34);
      for (let i = 0; i < 90; i++) {
        const a = R_() * 6.283,
          sp = 20 + R_() * 30;
        fxp(x, 1, z, Math.cos(a) * sp, (R_() - 0.2) * 10, Math.sin(a) * sp, 0.6 + R_() * 0.5, 2, 0.3, 0xffffff, 0x9b5cff, 0, 1.5);
      }
    }, 480);
  } else if (st === 7) {
    shock(p, 0xff5a1a, 40);
    for (let i = 0; i < 130; i++) {
      const a = R_() * 6.283,
        r = R_() * 1.8;
      fxp(
        x + Math.cos(a) * r,
        0.3,
        z + Math.sin(a) * r,
        Math.cos(a) * 2,
        12 + R_() * 20,
        Math.sin(a) * 2,
        0.9 + R_() * 0.7,
        2.2,
        0.4,
        0xffe27a,
        0xff2200,
        -5,
        1.1
      );
    }
    for (let i = 0; i < 70; i++) {
      const a = (i / 70) * 6.283;
      fxp(x, 0.3, z, Math.cos(a) * 26, 1.5, Math.sin(a) * 26, 0.6, 1.5, 0.3, 0xffb347, 0xff3300, 0, 1.4);
    }
  } else if (st === 8) {
    const GC = [0xd97757, 0xffffff, 0xffb084],
      sn = v => Math.round(v / 0.8) * 0.8;
    for (let i = 0; i < 64; i++) {
      const a = R_() * 6.283,
        r = R_() * 5,
        cc = GC[(R_() * 3) | 0],
        q = 1 + R_() * 1.3;
      fxp(sn(x + Math.cos(a) * r), sn(0.3 + R_() * 4), sn(z + Math.sin(a) * r), 0, 0, 0, 0.5 + R_() * 0.2, q, q, cc, cc, 0, 0);
    }
    shock(p, 0xd97757, 18);
    setTimeout(() => {
      if (!SET.fx) return;
      shock(p, 0xffffff, 40);
      for (let i = 0; i < 70; i++) {
        const a = R_() * 6.283,
          sp = 14 + R_() * 26;
        fxp(x, 0.9, z, Math.cos(a) * sp, 2 + R_() * 12, Math.sin(a) * sp, 0.6 + R_() * 0.5, 1.6, 0.3, 0xffffff, 0xd97757, 16, 0.5);
      }
    }, 420);
  } else if (st === 10) {
    /* Fireworks (2.54): rockets streak up, then pop into stars of every color */
    const FC = [0xff4d6d, 0xffd23f, 0x57ff7a, 0x19e6ff, 0xe040fb, 0xffffff];
    for (let k = 0; k < 5; k++) {
      const a = k * 1.2566 + R_() * 0.8 /* spread around the rider, so the stars do not land on each other */,
        d = 3 + R_() * 5,
        hx2 = x + Math.cos(a) * d,
        hz = z + Math.sin(a) * d,
        hy = 6 + R_() * 4,
        cc = k ? FC[(k + ((R_() * 2) | 0)) % FC.length] : col,
        dl = 0.35 + k * 0.16;
      fxp(x, 0.8, z, (hx2 - x) / dl, (hy - 0.8) / dl, (hz - z) / dl, dl, 0.7, 0.5, 0xffffff, cc, 0, 0);
      for (let i = 1; i <= 8; i++) {
        const f = i / 9;
        fxp(x + (hx2 - x) * f, 0.8 + (hy - 0.8) * f, z + (hz - z) * f, 0, -0.5, 0, 0.1 + f * dl, 0.35, 0.1, 0xfff2c4, cc, 0, 0);
      }
      setTimeout(() => {
        for (let i = 0; i < 46; i++) {
          const u = R_() * 2 - 1,
            th = R_() * 6.283,
            s2 = Math.sqrt(1 - u * u),
            sp = 7 + R_() * 3;
          fxp(
            hx2,
            hy,
            hz,
            Math.cos(th) * s2 * sp,
            u * sp,
            Math.sin(th) * s2 * sp,
            1.1 + R_() * 0.5,
            0.8,
            0.2,
            i % 6 ? cc : 0xffffff,
            cc,
            7,
            1.2
          );
        }
      }, dl * 1000);
    }
    shock(p, col, 18);
  } else if (st === 11) {
    /* Upload (2.54): the rider rises into the sky as a column of pixels, inside a beam of light */
    const sn = v => Math.round(v / 0.35) * 0.35;
    for (let i = 0; i < 140; i++) {
      const cc = R_() < 0.3 ? 0xffffff : col;
      fxp(
        sn(x + (R_() - 0.5) * 0.9),
        sn(0.3 + R_() * 1.2),
        sn(z + (R_() - 0.5) * 3),
        0,
        6 + R_() * 16,
        0,
        1.2 + R_() * 0.9,
        0.55,
        0.35,
        cc,
        cc,
        -6,
        0.4
      );
    }
    if (!BEAMG) BEAMG = new T.CylinderGeometry(0.7, 1, 40, 16, 1, true);
    const b = new T.Mesh(
      BEAMG,
      new T.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: 0.45,
        blending: T.AdditiveBlending,
        depthWrite: false,
        side: T.DoubleSide
      })
    );
    b.position.set(x, 20, z);
    b.userData = { v: new T.Vector3(), l: 1.3, sh: 0.25, o: 0.45 };
    S.add(b);
    PR.push(b);
    shock(p, col, 16);
  } else if (st === 12) {
    /* Warp (2.54): streaks of light shoot out flat in every direction, then a flash and rings of light */
    const at = { x, z };
    for (let r = 0; r < 44; r++) {
      const a = R_() * 6.283,
        sp = 70 + R_() * 80,
        y = 0.4 + R_() * 2.2,
        cc = R_() < 0.5 ? 0xffffff : col;
      for (let i = 0; i < 4; i++)
        fxp(
          x,
          y,
          z,
          Math.cos(a) * sp * (0.6 + i * 0.13),
          0,
          Math.sin(a) * sp * (0.6 + i * 0.13),
          0.4 + R_() * 0.2,
          0.55,
          0.05,
          cc,
          col,
          0,
          0
        );
    }
    setTimeout(() => {
      shock(at, 0xffffff, 50);
      shock(at, col, 30);
      const f = new T.Mesh(
        SPG,
        new T.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.5, blending: T.AdditiveBlending, depthWrite: false })
      );
      f.position.set(x, 1, z);
      f.userData = { v: new T.Vector3(), l: 0.6, sh: 7, o: 0.5 };
      S.add(f);
      PR.push(f);
      for (let i = 0; i < 70; i++) {
        const a = R_() * 6.283,
          sp = 18 + R_() * 14;
        fxp(x, 0.9, z, Math.cos(a) * sp, 2 + R_() * 4, Math.sin(a) * sp, 0.8 + R_() * 0.4, 1.2, 0.2, 0xffffff, col, 6, 1.4);
      }
    }, 260);
  } else if (st === 9) {
    for (let i = 0; i < 120; i++) {
      const a = R_() * 6.283,
        r = 12 + R_() * 10,
        y = 0.4 + R_() * 5;
      fxp(
        x + Math.cos(a) * r,
        y,
        z + Math.sin(a) * r,
        -Math.cos(a) * r * 2.2,
        (1.2 - y) * 2.2,
        -Math.sin(a) * r * 2.2,
        0.45,
        1.3,
        0.2,
        0xffb084,
        0xd97757,
        0,
        0
      );
    }
    shock(p, 0xd97757, 16);
    setTimeout(() => {
      if (!SET.fx) return;
      shock(p, 0xffffff, 70);
      shock(p, 0xd97757, 46);
      shock(p, 0xffb084, 28);
      for (let i = 0; i < 130; i++) {
        const a = R_() * 6.283,
          sp = 24 + R_() * 38;
        fxp(x, 1, z, Math.cos(a) * sp, (R_() - 0.2) * 12, Math.sin(a) * sp, 0.7 + R_() * 0.6, 2.2, 0.3, 0xffffff, 0xd97757, 0, 1.5);
      }
      for (let i = 0; i < 50; i++)
        fxp(
          x + (R_() - 0.5) * 1.2,
          0.4,
          z + (R_() - 0.5) * 1.2,
          (R_() - 0.5) * 3,
          22 + R_() * 34,
          (R_() - 0.5) * 3,
          0.9 + R_() * 0.6,
          1.8,
          0.4,
          0xfff0e0,
          0xd97757,
          -3,
          0.8
        );
    }, 460);
  }
}

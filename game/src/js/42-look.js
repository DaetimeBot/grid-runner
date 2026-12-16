/* ===== The new look (2.68): a sky with a glowing horizon, stars and a distant neon skyline; a glossy floor that reflects the light walls,
   bikes and towers, with a grid that stays sharp to the horizon and pulses out from boosts and derezzes; light walls with a white-hot core,
   a fading top edge and a flowing shimmer; a glowing arena barrier that brightens as you get close; lit towers; a white flash and glowing
   shards when a bike derezzes (02-lagcomp.js burst); light streaks while you boost; and on every bike a tail light, a headlight and an
   underglow (the Classic body and Light Rings wheels were redrawn too, 35-wheels.js and 36-bodies.js).
   Settings, Graphics: Floor reflections (GFX.rf) and Speed streaks (GFX.st). Everything here is drawn with plain three.js r128 materials,
   and the shaders keep the scene's fog. lkPre runs before every frame is drawn (frame, 01-setup.js); LKREADY says this file has run, so
   bikes and towers made before it (mk, chunks) get their parts here and later ones as they are made. Things that must not show in the
   floor's reflection (the floor, the sky, name tags, streaks, underglow) are on layer LKL, which only the main camera sees. ===== */
const LK = {
  t: { value: 0 } /* seconds, shared by every shader here */,
  pp: { value: new T.Vector2() } /* where you are (x, z) */,
  pu: { value: [0, 1, 2, 3].map(() => new T.Vector4(0, 0, -99, 0)) } /* floor pulses: x, z, start time, strength */,
  pc: { value: [0, 1, 2, 3].map(() => new T.Color()) },
  pn: 0,
  tm: { value: new T.Matrix4() } /* the reflection camera's view, for the floor */,
  rk: { value: 0 } /* how strong the reflection is (0 when off) */,
  rs: { value: new T.Vector2() } /* one texel of the reflection picture, for its blur */,
  rt: null,
  mc: new T.PerspectiveCamera(),
  fail: false,
  last: 0
};
/* ---------- the floor: a sharp grid at any distance, the reflection, and pulses ---------- */
const LK_FLOOR = new T.ShaderMaterial({
  uniforms: Object.assign(T.UniformsUtils.clone(T.UniformsLib.fog), {
    uT: LK.t,
    uPP: LK.pp,
    uPu: LK.pu,
    uPc: LK.pc,
    uTM: LK.tm,
    uRK: LK.rk,
    uRS: LK.rs,
    uR: { value: null }
  }),
  vertexShader: `uniform mat4 uTM;
varying vec2 vW;
varying vec4 vR;
#include <fog_pars_vertex>
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xz;
  vR = uTM * w;
  vec4 mvPosition = viewMatrix * w;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`,
  fragmentShader: `uniform float uT;
uniform vec2 uPP;
uniform vec4 uPu[4];
uniform vec3 uPc[4];
uniform float uRK;
uniform vec2 uRS;
uniform sampler2D uR;
varying vec2 vW;
varying vec4 vR;
#include <fog_pars_fragment>
float gridL(vec2 uv, float lw) {
  vec2 d = fwidth(uv);
  vec2 dw = max(vec2(lw), d);
  vec2 aa = d * 1.5;
  vec2 g = abs(fract(uv) * 2.0 - 1.0);
  vec2 l = smoothstep(dw + aa, dw - aa, 1.0 - g);
  l *= clamp(lw / dw, 0.0, 1.0);
  l = mix(l, vec2(lw), clamp(d * 2.0 - 1.0, 0.0, 1.0));
  return mix(l.x, 1.0, l.y);
}
void main() {
  float maj = gridL(vW / 10.0, 0.03);
  /* the fine lines only up close: far off they blur into their average brightness anyway, and this saves work on most of the floor */
  vec2 mw = fwidth(vW / 2.5);
  float mnr = (max(mw.x, mw.y) < 0.6 ? gridL(vW / 2.5, 0.045) : 0.045) * 0.14;
  float near = exp(-length(vW - uPP) * 0.018);
  vec3 lc = vec3(0.06, 0.44, 0.54) * (1.0 + 0.25 * near);
  vec3 col = vec3(0.012, 0.035, 0.07) + lc * (maj + mnr);
  vec3 pul = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    float age = uT - uPu[i].z;
    if (age > 0.0 && age < 1.6) {
      float dd = abs(length(vW - uPu[i].xy) - age * 75.0);
      pul += uPc[i] * uPu[i].w * (1.0 - age / 1.6) * exp(-dd * 0.45);
    }
  }
  col += pul * (0.06 + maj * 1.3 + mnr * 2.0);
  if (uRK > 0.0) {
    vec2 r = vR.xy / vR.w;
    vec3 rf = texture2D(uR, r).rgb * 0.4
      + (texture2D(uR, r + vec2(uRS.x * 1.5, 0.0)).rgb + texture2D(uR, r - vec2(uRS.x * 1.5, 0.0)).rgb
      + texture2D(uR, r + vec2(0.0, uRS.y * 2.5)).rgb + texture2D(uR, r - vec2(0.0, uRS.y * 2.5)).rgb) * 0.15;
    col += rf * uRK;
  }
  gl_FragColor = vec4(col, 1.0);
  #include <fog_fragment>
}`,
  fog: true,
  extensions: { derivatives: true }
});
floor.material.dispose();
floor.material = LK_FLOOR;
floor.layers.set(LKL);
/* ---------- the sky: a dark dome with a glowing horizon, stars, and a neon skyline far away (it moves with you, so it never gets closer) ---------- */
const LK_SKY = new T.Group();
LK_SKY.add(
  new T.Mesh(
    new T.SphereGeometry(850, 32, 16),
    new T.ShaderMaterial({
      vertexShader: `varying vec3 vD;
void main() { vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `varying vec3 vD;
void main() {
  float e = vD.y, h = max(e, 0.0);
  vec3 c = mix(vec3(0.008, 0.024, 0.051), vec3(0.003, 0.008, 0.024), smoothstep(0.0, 0.5, h));
  float up = smoothstep(-0.012, 0.004, e);
  c += vec3(0.03, 0.17, 0.25) * exp(-h * 20.0) * up;
  c += vec3(0.16, 0.03, 0.16) * exp(-abs(h - 0.07) * 16.0) * up;
  gl_FragColor = vec4(c, 1.0);
}`,
      side: T.BackSide,
      depthWrite: false,
      fog: false
    })
  )
);
{
  /* stars, only well above the horizon; each twinkles at its own pace */
  const n = 520,
    p = new Float32Array(n * 3),
    s = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = H(i, 1.7) * Math.PI * 2,
      e = 0.1 + Math.pow(H(i, 7.3), 0.7) * 1.3;
    p[i * 3] = Math.cos(a) * Math.cos(e) * 820;
    p[i * 3 + 1] = Math.sin(e) * 820;
    p[i * 3 + 2] = Math.sin(a) * Math.cos(e) * 820;
    s[i] = 0.6 + H(i, 3.1) * 1.6;
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(p, 3));
  g.setAttribute('aS', new T.BufferAttribute(s, 1));
  LK_SKY.add(
    new T.Points(
      g,
      new T.ShaderMaterial({
        uniforms: { uT: LK.t, uPR: { value: 1 } },
        vertexShader: `attribute float aS;
uniform float uT, uPR;
varying float vA;
void main() {
  vA = 0.55 + 0.45 * sin(uT * (0.7 + aS) + position.x * 0.37);
  gl_PointSize = aS * uPR;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
        fragmentShader: `varying float vA;
void main() { vec2 q = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.1, length(q)) * vA; gl_FragColor = vec4(vec3(0.75, 0.92, 1.0) * a, 1.0); }`,
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
        fog: false
      })
    )
  );
  /* mountains: a dark ridge with a glowing outline all the way round, and three clusters of towers with lit tops */
  const N = 256,
    R0 = 780,
    fill = [],
    ridge = [];
  const ht = a =>
    20 +
    34 * (0.5 + 0.5 * Math.sin(a * 3 + 1.3)) * (0.6 + 0.4 * Math.sin(a * 7.1 + 0.4)) +
    22 * Math.abs(Math.sin(a * 11.3 + 2.1)) +
    8 * Math.sin(a * 31.7);
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2,
      x = Math.cos(a) * R0,
      z = Math.sin(a) * R0,
      h = ht(a);
    ridge.push(x, h, z);
    if (i) {
      const [px, ph, pz] = ridge.slice(-6, -3);
      fill.push(px, -40, pz, x, -40, z, x, h, z, px, -40, pz, x, h, z, px, ph, pz);
    }
  }
  const fg = new T.BufferGeometry();
  fg.setAttribute('position', new T.Float32BufferAttribute(fill, 3));
  LK_SKY.add(new T.Mesh(fg, new T.MeshBasicMaterial({ color: 0x03070f, side: T.DoubleSide, fog: false, depthWrite: false })));
  const rg = new T.BufferGeometry();
  rg.setAttribute('position', new T.Float32BufferAttribute(ridge, 3));
  LK_SKY.add(new T.Line(rg, new T.LineBasicMaterial({ color: 0xb8237a, fog: false, depthWrite: false })));
  const cf = [],
    ce = [];
  for (const a0 of [0.6, 2.7, 4.6])
    for (let j = 0; j < 16; j++) {
      const a = a0 + (j - 8) * 0.012 + (H(j, a0) - 0.5) * 0.01,
        r = 700 + H(a0, j) * 30,
        w = 5 + H(j, a0 + 1) * 7,
        h = 30 + Math.pow(H(j + 3, a0), 1.5) * 90,
        x = Math.cos(a) * r,
        z = Math.sin(a) * r,
        tx = -Math.sin(a) * w,
        tz = Math.cos(a) * w;
      cf.push(x - tx, -40, z - tz, x + tx, -40, z + tz, x + tx, h, z + tz, x - tx, -40, z - tz, x + tx, h, z + tz, x - tx, h, z - tz);
      ce.push(x - tx, h, z - tz, x + tx, h, z + tz, x - tx, h, z - tz, x - tx, h - 14, z - tz, x + tx, h, z + tz, x + tx, h - 14, z + tz);
    }
  const cg = new T.BufferGeometry();
  cg.setAttribute('position', new T.Float32BufferAttribute(cf, 3));
  LK_SKY.add(new T.Mesh(cg, new T.MeshBasicMaterial({ color: 0x040a14, side: T.DoubleSide, fog: false, depthWrite: false })));
  const eg = new T.BufferGeometry();
  eg.setAttribute('position', new T.Float32BufferAttribute(ce, 3));
  LK_SKY.add(new T.LineSegments(eg, new T.LineBasicMaterial({ color: 0x1aa8c0, fog: false, depthWrite: false })));
}
/* drawn after the floor and the bikes, in the order added (dome, stars, mountains, towns), so the graphics chip skips every pixel the floor already covers */
LK_SKY.children.forEach((o, i) => {
  o.layers.set(LKL);
  o.renderOrder = 20 + i;
  o.frustumCulled = false;
});
S.add(LK_SKY);
/* ---------- light walls: a solid band of light the full height of the wall, a bright top edge, a glow where it meets the floor and a
   slow shimmer that flows along it. 2.71.10: the band is solid again, as before 2.68. 2.68's wall faded out above half way and had a thin
   white-hot line a third of the way up, so with the glow a wall read as a thin line across the floor. ---------- */
const LK_WALL = function (sh) {
  sh.uniforms.uLT = LK.t;
  sh.vertexShader =
    'varying vec3 vLW;\n' +
    sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
  sh.fragmentShader =
    'uniform float uLT;\nvarying vec3 vLW;\n' +
    sh.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
  float lkH = clamp((vLW.y - 0.05) / 1.65, 0.0, 1.0);
  float lkTop = smoothstep(0.84, 1.0, lkH);
  float lkFlow = 0.5 + 0.5 * sin((vLW.x + vLW.z) * 0.33 - uLT * 5.0);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), lkTop * 0.4);
  diffuseColor.a *= 0.9 + 0.25 * lkFlow + lkTop * 0.8 + smoothstep(0.12, 0.0, lkH) * 0.4;`
    );
};
/* ---------- the arena barrier: a lattice of light, brightest at the floor, that wakes up as you get close ---------- */
const LK_BAR = function (sh) {
  sh.uniforms.uLT = LK.t;
  sh.uniforms.uLP = LK.pp;
  sh.vertexShader =
    'varying vec3 vLW;\nvarying float vLY;\n' +
    sh.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvLW = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvLY = uv.y;'
    );
  sh.fragmentShader =
    'uniform float uLT;\nuniform vec2 uLP;\nvarying vec3 vLW;\nvarying float vLY;\n' +
    sh.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
  float lkS = vLW.x + vLW.z;
  float lkN = smoothstep(150.0, 10.0, length(vLW.xz - uLP));
  vec2 lkQ = abs(fract(vec2(lkS + vLW.y * 1.2, lkS - vLW.y * 1.2) / 7.0) - 0.5);
  float lkL = smoothstep(0.05, 0.0, min(lkQ.x, lkQ.y));
  float lkScan = smoothstep(0.06, 0.0, abs(fract(vLY - uLT * 0.12) - 0.5) - 0.02);
  float lkB = smoothstep(0.08, 0.0, vLY) * 1.6 + (1.0 - vLY) * 0.35;
  diffuseColor.a *= (lkB + (lkL * 1.6 + lkScan * 0.8) * (0.2 + lkN * 1.2) * (1.0 - vLY * 0.6)) * (0.6 + lkN * 1.4);`
    );
};
/* its top and bottom edge lines fade out far away too, so they no longer cut across the sky */
const LK_BARL = function (sh) {
  sh.uniforms.uLP = LK.pp;
  sh.vertexShader =
    'varying vec3 vLW;\n' +
    sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
  sh.fragmentShader =
    'uniform vec2 uLP;\nvarying vec3 vLW;\n' +
    sh.fragmentShader.replace(
      '#include <color_fragment>',
      '#include <color_fragment>\n  diffuseColor.a *= 0.1 + 0.9 * smoothstep(170.0, 15.0, length(vLW.xz - uLP));'
    );
};
arenaG.children.forEach(o => {
  const m = o.material;
  if (o.isMesh) m.onBeforeCompile = LK_BAR;
  else if (o.isLine) {
    m.onBeforeCompile = LK_BARL;
    m.transparent = true;
    m.blending = T.AdditiveBlending;
    m.depthWrite = false;
  }
  m.needsUpdate = true;
});
/* ---------- towers: glowing bands every few floors, scattered lit windows, and light where they meet the floor ---------- */
const LK_TOWER = function (sh) {
  sh.uniforms.uLC = { value: this.userData.lc };
  sh.uniforms.uHalfSide = { value: this.userData.halfSide };
  sh.uniforms.uTowerT = IS_MOBILE || GFX.q === 0 || matchMedia('(prefers-reduced-motion: reduce)').matches ? { value: 0 } : LK.t;
  sh.vertexShader =
    'varying vec3 vLW;\nvarying vec2 vSide;\n' +
    sh.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvSide = position.xz; vLW = (modelMatrix * vec4(transformed, 1.0)).xyz;'
    );
  sh.fragmentShader =
    'uniform vec3 uLC;\nuniform float uHalfSide, uTowerT;\nvarying vec3 vLW;\nvarying vec2 vSide;\n' +
    sh.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
  float lkA = (vLW.x + vLW.z) / 1.4;
  vec2 lkC = floor(vec2(lkA, vLW.y / 1.8));
  vec2 lkF = fract(vec2(lkA, vLW.y / 1.8));
  float lkW = step(0.78, fract(sin(dot(lkC, vec2(12.9898, 78.233))) * 43758.5453)) * step(0.22, lkF.x) * step(lkF.x, 0.78) * step(0.3, lkF.y) * step(lkF.y, 0.7);
  float lkBand = smoothstep(0.09, 0.0, abs(fract(vLW.y / 9.0) - 0.5) - 0.01);
  // Keep corner rails and the ground line readable without bloom or extra meshes.
  float edge = uHalfSide - min(abs(vSide.x), abs(vSide.y));
  float rail = 1.0 - smoothstep(0.12, 0.66, edge);
  float sweep = 1.0 - smoothstep(0.0, 0.15, abs(fract(vLW.y / 16.0 - uTowerT * 0.45) - 0.5));
  float foot = 1.0 - smoothstep(0.22, 0.48, abs(vLW.y - 0.32));
  diffuseColor.rgb += uLC * (lkW * 0.28 + lkBand * 0.45 + foot * 0.8 + rail * (0.82 + sweep * 0.4));
  diffuseColor.rgb += rail * (0.10 + sweep * 0.22);`
    );
};
function lkTw(b, col) {
  b.material.userData.lc = new T.Color(col);
  b.material.userData.halfSide = b.geometry.parameters.width / 2;
  b.material.onBeforeCompile = LK_TOWER;
  b.material.needsUpdate = true;
}
/* ---------- bikes: tail light, headlight, underglow; they move to fit each body (lkFit, called by bdSet) ---------- */
const LKG = {
  tail: new T.BoxGeometry(1, 0.075, 0.05),
  core: new T.BoxGeometry(1, 0.03, 0.04),
  head: new T.BoxGeometry(0.22, 0.06, 0.04),
  ug: new T.PlaneGeometry(1.9, 3.8),
  tex: null
};
function lkGlowTex() {
  if (LKG.tex) return LKG.tex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d'),
    r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.45, 'rgba(255,255,255,0.45)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return (LKG.tex = new T.CanvasTexture(c));
}
function lkMk(c) {
  if (c.lk) return;
  /* the redrawn Classic body and Light Rings, on bikes made before their tables existed (mk builds plain ones) */
  if (c.bdi === 0) c.bl = bdPut(c.inner, 0, c.col, c.bl);
  if (c.whi === 0) c.wl = whPut(c.inner, 0, c.wmat, c.wl);
  const col = c.col,
    tail = new T.Mesh(LKG.tail, new T.MeshBasicMaterial({ color: col })),
    core = new T.Mesh(LKG.core, new T.MeshBasicMaterial({ color: 0xffffff })),
    head = new T.Mesh(LKG.head, new T.MeshBasicMaterial({ color: 0xeaffff })),
    ug = new T.Mesh(
      LKG.ug,
      new T.MeshBasicMaterial({
        color: col,
        map: lkGlowTex(),
        transparent: true,
        opacity: 0.55,
        blending: T.AdditiveBlending,
        depthWrite: false
      })
    );
  core.userData.fx = head.userData.fx = true; /* white: paints and recolor leave them alone */
  ug.rotation.x = -Math.PI / 2;
  ug.position.y = 0.04;
  ug.layers.set(LKL);
  c.inner.add(tail, core, head, ug);
  c.lk = { tail, core, head, ug };
  lkFit(c);
  c.tm.material.onBeforeCompile = LK_WALL;
  c.tm.material.needsUpdate = true;
}
const _lkB = new T.Box3(),
  _lkB2 = new T.Box3();
function lkFit(c) {
  if (!c.lk) return;
  _lkB.makeEmpty();
  for (const o of c.bl || []) {
    if (!o.geometry) continue;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    _lkB2.copy(o.geometry.boundingBox);
    _lkB2.min.add(o.position);
    _lkB2.max.add(o.position);
    _lkB.union(_lkB2);
  }
  if (_lkB.isEmpty()) _lkB.set(new T.Vector3(-0.25, 0.575, -1.2), new T.Vector3(0.25, 1.025, 1.2));
  const mn = _lkB.min,
    mx = _lkB.max,
    w = Math.min(0.9, mx.x - mn.x + 0.26),
    y = mn.y + 0.24,
    L = c.lk;
  L.tail.scale.x = w;
  L.tail.position.set(0, y, mn.z - 0.03);
  L.core.scale.x = w * 0.55;
  L.core.position.set(0, y, mn.z - 0.06);
  L.head.position.set(0, mn.y + 0.13, mx.z + 0.03);
}
/* ---------- floor pulses: a ring of light runs out across the grid from a boost or a derez ---------- */
function lkPulse(x, z, col, k) {
  const i = LK.pn++ % 4;
  LK.pu.value[i].set(x, z, LK.t.value, k);
  LK.pc.value[i].setHex(col);
}
/* ---------- speed streaks: strips of light rush past while you boost (strips, not lines: a line is one pixel thin on a sharp screen) ---------- */
const LKS = { n: 56, a: 0, d: [] };
{
  const g = new T.BufferGeometry(),
    n = LKS.n,
    idx = [];
  LKS.pos = new Float32Array(n * 12);
  const cl = new Float32Array(n * 12);
  for (let i = 0; i < n; i++) {
    const v = i * 4;
    idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
    /* bright at the end nearest you, fading to nothing at the far end */
    for (let k = 0; k < 4; k++) cl.set(k < 2 ? [0.8, 0.97, 1] : [0, 0, 0], (v + k) * 3);
    LKS.d.push({ a: H(i, 9.1) * Math.PI * 2, r: 3.2 + H(i, 4.4) * 7, z: -4 - H(i, 2.2) * 56, l: 5 + H(i, 5.5) * 10 });
  }
  g.setAttribute('position', new T.BufferAttribute(LKS.pos, 3));
  g.setAttribute('color', new T.BufferAttribute(cl, 3));
  g.setIndex(idx);
  LKS.o = new T.Mesh(
    g,
    new T.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0,
      blending: T.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
      side: T.DoubleSide,
      fog: false
    })
  );
  LKS.o.frustumCulled = false;
  LKS.o.visible = false;
  LKS.o.layers.set(LKL);
  LKS.o.renderOrder = 30;
  S.add(LKS.o);
}
function lkStreaks(dt) {
  const want = GFX.st && run && P.alive && !GAR.on && !menuOpen && P.v > 95 ? 1 : 0;
  LKS.a += (want - LKS.a) * Math.min(1, dt * (want ? 5 : 3));
  const o = LKS.o;
  o.visible = LKS.a > 0.01;
  if (!o.visible) return;
  o.material.opacity = LKS.a * 0.55;
  o.position.copy(cam.position);
  o.quaternion.copy(cam.quaternion);
  const p = LKS.pos,
    sp = Math.max(60, P.v) * 1.4 * dt;
  LKS.d.forEach((s, i) => {
    s.z += sp;
    if (s.z > 2) s.z -= 62;
    const ca = Math.cos(s.a),
      sa = Math.sin(s.a) * 0.62,
      tx = -Math.sin(s.a) * 0.62,
      ty = Math.cos(s.a),
      o12 = i * 12;
    /* a strip running straight ahead, a fixed distance from the middle of the view, so it seems to rush out from the point you ride towards */
    [s.z, s.z - s.l].forEach((z, e) => {
      const x = ca * s.r,
        y = sa * s.r,
        w = 0.035,
        o = o12 + e * 6;
      p[o] = x - tx * w;
      p[o + 1] = y - ty * w;
      p[o + 2] = z;
      p[o + 3] = x + tx * w;
      p[o + 4] = y + ty * w;
      p[o + 5] = z;
    });
  });
  o.geometry.attributes.position.needsUpdate = true;
}
/* ---------- every frame, before drawing ---------- */
const _lkV = new T.Vector3(),
  _lkT = new T.Vector3(),
  _lkS = new T.Vector2(),
  _lkCC = new T.Color();
function lkPre() {
  if (LK.fail) return;
  try {
    const t = performance.now() / 1000,
      dt = Math.min(0.1, Math.max(0, t - (LK.last || t)));
    LK.last = t;
    LK.t.value = t % 3600;
    LK.pp.value.set(P.p.x, P.p.z);
    LK_SKY.position.set(cam.position.x, 0, cam.position.z);
    LK_SKY.children[1].material.uniforms.uPR.value =
      rsPB; /* 2.71.6: not the canvas's (a phone's is lower with the glow on), so stars keep their size */
    lkStreaks(dt);
    /* the floor's reflection: the scene seen from under the floor, drawn small into a picture the floor shader samples */
    /* off when switched off, when automatic quality has had to lower the resolution (the glow goes then too), and on a phone that kept
       running slowly (rfDrop, 2.71.8) */
    if (!GFX.rf || rfDrop || (GFX.q === 4 && autoK < 0.7)) {
      LK.rk.value = 0;
      return;
    }
    _lkS.set(
      Math.floor(rsW * rsPB),
      Math.floor(rsH * rsPB)
    ); /* 2.71.6: the screen's size, not the canvas's, so the reflection keeps its detail */
    const k = IS_MOBILE ? 0.25 : 0.45,
      w = Math.max(64, Math.round(_lkS.x * k)),
      h = Math.max(64, Math.round(_lkS.y * k));
    if (!LK.rt) {
      LK.rt = new T.WebGLRenderTarget(w, h, { minFilter: T.LinearFilter, magFilter: T.LinearFilter, format: T.RGBAFormat });
      LK_FLOOR.uniforms.uR.value = LK.rt.texture;
    } else if (LK.rt.width !== w || LK.rt.height !== h) LK.rt.setSize(w, h);
    LK.rs.value.set(1 / w, 1 / h);
    const mc = LK.mc;
    cam.updateMatrixWorld();
    mc.position.set(cam.position.x, -cam.position.y, cam.position.z);
    _lkV.set(0, 0, -1).applyQuaternion(cam.quaternion);
    _lkT.copy(cam.position).add(_lkV);
    _lkT.y = -_lkT.y;
    _lkV.set(0, 1, 0).applyQuaternion(cam.quaternion);
    mc.up.set(_lkV.x, -_lkV.y, _lkV.z);
    mc.lookAt(_lkT);
    mc.near = cam.near;
    mc.far = cam.far;
    mc.projectionMatrix.copy(cam.projectionMatrix);
    mc.projectionMatrixInverse.copy(cam.projectionMatrixInverse);
    mc.updateMatrixWorld();
    LK.tm.value
      .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(mc.projectionMatrix)
      .multiply(mc.matrixWorldInverse);
    const bg = S.background,
      ca = R.getClearAlpha();
    R.getClearColor(_lkCC);
    S.background = null;
    R.setClearColor(0x000000, 1);
    R.setRenderTarget(LK.rt);
    R.render(S, mc);
    R.setRenderTarget(null);
    R.setClearColor(_lkCC, ca);
    S.background = bg;
    LK.rk.value = 0.55;
    return true; /* 2.71.7: the scene's positions are worked out for this frame (frame() uses this) */
  } catch (e) {
    LK.fail = true;
    LK.rk.value = 0;
    try {
      R.setRenderTarget(null);
    } catch (e2) {}
  }
}
cam.layers.enable(LKL);
LKREADY = true;
C.forEach(lkMk);
for (const m of TM.values()) {
  S.remove(m);
  disp(m);
}
TM.clear();
ckey = '';
chunks();

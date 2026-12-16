const LIVE = !!window.GR_LIVE; /* true only in the standalone web build, where the page talks to its own relay server */
if (LIVE) document.body.classList.add('live');
const LBW = 'Leaderboards',
  BW = 'buttons';
const VCX = LIVE && window.GR_VOICE ? window.GR_VOICE : null,
  VC = VCX && VCX.supported ? VCX : null; /* proximity voice chat: standalone build only */
const vcDir = VC ? new THREE.Vector3() : null;
const T = THREE,
  cv = document.getElementById('c');
/* graphics settings (saved in this browser): FPS limit, render quality, FPS counter. Phones start on 60 fps + Auto quality */
const IS_MOBILE = (() => {
  try {
    return matchMedia('(pointer:coarse)').matches || /Android|iPhone|iPad|iPod|Mobi/i.test(navigator.userAgent);
  } catch (e) {
    return false;
  }
})();
/* platform icons: a monitor for PC riders, a phone for mobile riders */
const PF = IS_MOBILE ? 'm' : 'd',
  PFN = { d: 'PC', m: 'Mobile' },
  PFS = {
    d: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="2.5" y="4" width="19" height="12.5" rx="2"/><path d="M8.5 21h7M12 16.5V21"/></svg>',
    m: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="6.5" y="2" width="11" height="20" rx="2.8"/><path d="M10.5 18.6h3"/></svg>'
  };
const pfOk = v => (v === 'm' || v === 'd' ? v : '');
function pfIcon(p, withName) {
  p = pfOk(p);
  if (!p) return null;
  const e = document.createElement('span');
  e.className = 'pf pf-' + p;
  if (withName) {
    e.innerHTML = PFS[p] + '<b>' + PFN[p] + '</b>';
  } else {
    e.title = PFN[p];
    e.setAttribute('role', 'img');
    e.setAttribute('aria-label', PFN[p] + ' player');
    e.innerHTML = PFS[p];
  }
  return e;
}
function pfLegend() {
  const d = document.createElement('div');
  d.className = 'pfl';
  d.append(pfIcon('d', 1), pfIcon('m', 1));
  return d;
}
const GFX = (() => {
  let o = {},
    has = false;
  try {
    const r = localStorage.getItem('gr-gfx');
    if (r) {
      o = JSON.parse(r) || {};
      has = true;
    }
  } catch (e) {}
  /* 2.41: everyone rides on the top settings, on phones too: Ultra graphics, full glow, no frame-rate limit. A rider who had other
     settings saved is switched to these once (v: 2 marks it done); after that, what they pick in Settings is kept. */
  const d = { cap: 0, q: 3, fps: false, ll: false, bl: 2, rf: 1, st: 1 },
    top = !(has && +o.v >= 2);
  const g = {
    v: 2,
    bl: !top && [0, 1, 2].includes(+o.bl) ? +o.bl : d.bl,
    cap: !top && [0, 30, 60, 120, 144].includes(o.cap) ? o.cap : d.cap,
    q: !top && [0, 1, 2, 3, 4].includes(+o.q) ? +o.q : d.q,
    fps: has ? !!o.fps : d.fps,
    ll: has && o.ll !== undefined ? !!o.ll : d.ll,
    rf: has && o.rf !== undefined ? (o.rf ? 1 : 0) : d.rf /* 2.68: floor reflections */,
    st: has && o.st !== undefined ? (o.st ? 1 : 0) : d.st /* 2.68: speed streaks */
  };
  if (top)
    try {
      localStorage.setItem('gr-gfx', JSON.stringify(g));
    } catch (e) {}
  return g;
})();
const SET = (() => {
    let o = {};
    try {
      o = JSON.parse(localStorage.getItem('gr-set')) || {};
    } catch (e) {}
    return {
      cam: [0, 1, 2].includes(o.cam) ? o.cam : 1,
      fov: Number.isFinite(o.fov) ? Math.max(80, Math.min(120, Math.round(o.fov / 5) * 5)) : 100,
      mm: [0, 1, 2].includes(o.mm) ? o.mm : o.mm === false ? 0 : 1,
      tips: o.tips !== false,
      pickups: o.pickups !== false,
      nt: o.nt !== false,
      vib: o.vib !== false,
      kc: o.kc !== false /* 2.61: kill cards */,
      lb: o.lb !== false,
      png: o.png !== false,
      fx: o.fx !== false,
      /* 2.71: 4 = Auto, a PC map that follows the window's size, now the default. Settings saved on Small (0) before then move to
         Auto once; mmv marks settings saved from 2.71 on, so a Small picked after that stays */
      mms: [0, 1, 2, 3, 4].includes(o.mms) ? (o.mms === 0 && o.mmv !== 1 ? 4 : o.mms) : 4,
      mmv: 1,
      mmz: [0, 1, 2, 3].includes(o.mmz) ? o.mmz : 1,
      mmp: o.mmp === 1 ? 1 : 0
    };
  })(),
  CAMM = [
    [0.72, 0.8],
    [1, 1],
    [1.4, 1.3]
  ];
/* saved settings: notice when this browser will not keep them, and ask it to keep this site's data instead of clearing it when space runs low */
const STO = { ok: true };
try {
  const k = 'gr-probe',
    v = String(Math.random());
  localStorage.setItem(k, v);
  STO.ok = localStorage.getItem(k) === v;
  localStorage.removeItem(k);
} catch (e) {
  STO.ok = false;
}
try {
  if (STO.ok && navigator.storage && navigator.storage.persist && !/Firefox/i.test(navigator.userAgent))
    navigator.storage
      .persisted()
      .then(p => {
        if (!p) navigator.storage.persist().catch(() => {});
      })
      .catch(() => {});
} catch (e) {}
const fpsEl = document.getElementById('fps');
let autoK = IS_MOBILE ? 0.8 : 1;
/* the glow's state (see blLoad below); here so the pixel ratio can ask whether the glow draws the picture */
const BL = { c: null, p: null, busy: false, fail: false, aa: 0, str: [0, 0.6, 1.05] };
const QM = [0.6, 0.8, 1, 1.5],
  /* 2.67: never more than a 4K screen's worth of pixels a frame. Ultra on a 4K monitor set to 200% asked for 3 times the window each way,
     18.7 million pixels, while the glow drew the scene at only three quarters of the screen and stretched it */
  PXMAX = 3840 * 2160,
  /* 2.41: on phones never draw sharper than the screen itself (Ultra's 1.5x would be 2.25 times the pixels for no visible gain) */
  prBase = () => {
    const d = window.devicePixelRatio || 1,
      v = Math.min(d, 2) * (GFX.q === 4 ? autoK : QM[GFX.q]),
      px = Math.max(1, (cv.clientWidth || innerWidth) * (cv.clientHeight || innerHeight));
    return Math.max(0.5, Math.min(3, Math.sqrt(PXMAX / px), IS_MOBILE ? Math.min(v, d) : v));
  },
  /* 2.71.6: on a phone with the glow on, the canvas is as sharp as the glow's picture (1.5 times), not the screen (3 times on an
     iPhone). The glow draws the scene at 1.5 and stretched it onto a canvas of 3: four times the pixels to fill and hand to the screen
     every frame for a picture that looked the same. The stars and the floor's reflection keep their size and detail (rsPB). */
  prFor = () => {
    const v = prBase();
    return IS_MOBILE && GFX.bl && !BL.fail ? Math.min(v, 1.5) : v;
  };
/* Low latency display: ask the browser to draw the canvas without waiting for the screen sync (Chrome and Edge; others ignore it). The renderer takes this context. */
const LLX = { want: GFX.ll, on: false };
const GLX = (() => {
  if (!GFX.ll) return null;
  try {
    const at = {
      alpha: false,
      depth: true,
      stencil: false,
      antialias: !IS_MOBILE,
      premultipliedAlpha: true,
      preserveDrawingBuffer: false,
      powerPreference: 'high-performance',
      desynchronized: true
    };
    const g = cv.getContext('webgl2', at) || cv.getContext('webgl', at);
    if (g) {
      const a = g.getContextAttributes && g.getContextAttributes();
      LLX.on = !!(a && a.desynchronized);
    }
    return g;
  } catch (e) {
    return null;
  }
})();
const R = new T.WebGLRenderer(
  GLX
    ? { canvas: cv, context: GLX, antialias: !IS_MOBILE, stencil: false, powerPreference: 'high-performance' }
    : { canvas: cv, antialias: !IS_MOBILE, stencil: false, powerPreference: 'high-performance' }
);
R.setPixelRatio(prFor());
const S = new T.Scene();
S.background = new T.Color(0x02060d);
S.fog = new T.Fog(0x02060d, 70, 430);
const cam = new T.PerspectiveCamera(70, 1, 0.1, 900);
/* 2.68: the new look (42-look.js). LKL is the layer of things the floor does not reflect (only this camera sees it); LKREADY turns on
   the look's parts for bikes and towers made after that file has run (the ones made before get them there). */
const LKL = 2;
let LKREADY = false;
/* The page (CSS) decides how big the canvas is; this only matches the drawing buffer to it. Sizing from innerWidth/innerHeight once left phones with a stale, shorter canvas when the browser toolbar moved. */
let rsW = 0,
  rsH = 0,
  rsPR = 0,
  rsPB = 1 /* 2.71.6: the pixel ratio before the phone glow's limit, for things sized in screen pixels */,
  rsChk = -1;
function rs() {
  rsPB = prBase();
  const el = R.domElement,
    w = Math.max(1, Math.round(el.clientWidth || innerWidth)),
    h = Math.max(1, Math.round(el.clientHeight || innerHeight));
  if ((w !== rsW || h !== rsH) && R.getPixelRatio() !== prFor())
    R.setPixelRatio(prFor()); /* 2.67: the 4K limit depends on the window size */
  const pr = R.getPixelRatio();
  if (w === rsW && h === rsH && pr === rsPR) return;
  rsW = w;
  rsH = h;
  rsPR = pr;
  R.setSize(w, h, false);
  cam.aspect = w / h;
  cam.updateProjectionMatrix();
  blSize();
}
/* glow (bloom, 2.20): a soft halo around everything bright, the full neon look. Settings, Graphics, Glow: Off, Soft or Strong.
   Loaded only when it is on (public/vendor/bloom.js, three.js r128 examples). If it cannot load, the game simply draws without it.
   2.67: the glow draws the scene into a picture of its own before adding the halo, and that picture had no anti-aliasing, so every edge
   was jagged whatever the browser offered. On WebGL2 it now takes 4 samples a pixel (blRT; BL.aa is how many, 0 without). On computers
   it is also drawn as sharp as the screen (it stopped at 1.5 times the window, three quarters of a 4K screen at 200%); phones keep 1.5. */
function blRT() {
  try {
    const n = R.capabilities.isWebGL2 && T.WebGLMultisampleRenderTarget ? Math.min(4, R.capabilities.maxSamples | 0) : 0;
    if (n < 2) return undefined;
    const rt = new T.WebGLMultisampleRenderTarget(1, 1, { minFilter: T.LinearFilter, magFilter: T.LinearFilter, format: T.RGBAFormat });
    rt.samples = n;
    return rt;
  } catch (e) {
    return undefined;
  }
}
function blLoad() {
  if (BL.c || BL.busy || BL.fail || !GFX.bl) return;
  BL.busy = true;
  const sc = document.createElement('script');
  sc.src = '/vendor/bloom.js';
  sc.onload = () => {
    BL.busy = false;
    try {
      const rt = blRT(),
        c = new T.EffectComposer(R, rt);
      BL.aa = rt ? rt.samples : 0;
      c.addPass(new T.RenderPass(S, cam));
      const b = new T.UnrealBloomPass(new T.Vector2(256, 256), 1, 0.45, 0.5);
      c.addPass(b);
      BL.c = c;
      BL.p = b;
      rsW = 0;
      rs();
      blApply();
    } catch (e) {
      blFail();
    }
  };
  sc.onerror = () => {
    BL.busy = false;
    blFail();
  };
  document.head.append(sc);
}
/* 2.71.6: without the glow a phone draws as sharp as before */
function blFail() {
  BL.fail = true;
  try {
    R.setPixelRatio(prFor());
    rs();
  } catch (e) {}
}
function blSize() {
  if (!BL.c) return;
  BL.c.setPixelRatio(IS_MOBILE ? Math.min(R.getPixelRatio(), 1.5) : R.getPixelRatio());
  BL.c.setSize(rsW, rsH);
}
function blApply() {
  if (GFX.bl) blLoad();
  if (BL.p) BL.p.strength = BL.str[GFX.bl] || 0;
}
function frame() {
  /* 2.71.7: drawing the floor's reflection (lkPre) has already worked out where every object in the scene is this frame, so the
     picture itself does not do it all again (S.autoUpdate off for that one drawing): a few hundred objects, a noticeable part of a
     slower phone's frame */
  const once = LKREADY && lkPre() === true;
  if (once) S.autoUpdate = false;
  try {
    if (BL.c && GFX.bl && !BL.fail && !(GFX.q === 4 && autoK < 0.7)) {
      /* Auto quality that has had to drop far also drops the glow */ try {
        BL.c.render();
        return;
      } catch (e) {
        blFail();
      }
    }
    R.render(S, cam);
  } finally {
    S.autoUpdate = true;
  }
}
addEventListener('resize', rs);
addEventListener('orientationchange', () => {
  rs();
  setTimeout(rs, 250);
  setTimeout(rs, 700);
});
try {
  if (window.visualViewport) {
    visualViewport.addEventListener('resize', rs);
    visualViewport.addEventListener('scroll', rs);
  }
} catch (e) {}
rs();
/* floor */
const gc = document.createElement('canvas');
gc.width = gc.height = 128;
const g = gc.getContext('2d');
g.fillStyle = '#030a14';
g.fillRect(0, 0, 128, 128);
g.strokeStyle = '#0f6f8a';
g.lineWidth = 3;
g.strokeRect(0, 0, 128, 128);
const tex = new T.CanvasTexture(gc);
tex.wrapS = tex.wrapT = T.RepeatWrapping;
tex.repeat.set(90, 90);
tex.anisotropy = 8;
const floor = new T.Mesh(new T.PlaneGeometry(900, 900), new T.MeshBasicMaterial({ map: tex }));
floor.rotation.x = -Math.PI / 2;
S.add(floor);
/* closed arena: 900 x 900 */
let HALF = 450;
const arenaG = new T.Group();
S.add(arenaG);
{
  const wm = new T.MeshBasicMaterial({
      color: 0xff7a18,
      transparent: true,
      opacity: 0.16,
      side: T.DoubleSide,
      blending: T.AdditiveBlending,
      depthWrite: false
    }),
    lm = new T.LineBasicMaterial({ color: 0xff7a18 }),
    WH = 26;
  [
    [0, HALF, 0],
    [0, -HALF, 0],
    [HALF, 0, 1],
    [-HALF, 0, 1]
  ].forEach(([x, z, r]) => {
    const p = new T.Mesh(new T.PlaneGeometry(HALF * 2, WH), wm);
    p.position.set(x, WH / 2, z);
    if (r) p.rotation.y = Math.PI / 2;
    arenaG.add(p);
  });
  [0, WH].forEach(y => {
    const pts = [
      [-HALF, -HALF],
      [HALF, -HALF],
      [HALF, HALF],
      [-HALF, HALF],
      [-HALF, -HALF]
    ].map(q => new T.Vector3(q[0], y + 0.1, q[1]));
    arenaG.add(new T.Line(new T.BufferGeometry().setFromPoints(pts), lm));
  });
}
/* towers: one possible tower per 70-unit chunk */
const H = (x, z) => {
    const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
    return n - Math.floor(n);
  },
  CH = 70;
function tw(cx, cz) {
  if (!cx && !cz) return null;
  if (Math.abs(cx * CH) > HALF - 45 || Math.abs(cz * CH) > HALF - 45) return null;
  if (H(cx, cz) > 0.2) return null;
  const s = 6 + H(cz, cx) * 14;
  return {
    x: cx * CH + (H(cx + 9, cz) - 0.5) * (CH - s - 4),
    z: cz * CH + (H(cx, cz + 9) - 0.5) * (CH - s - 4),
    s,
    h: 12 + H(cx + 3, cz + 5) * 50,
    o: H(cx + 5, cz + 1) > 0.6
  };
}
const TM = new Map();
let ckey = '';
const disp = o =>
  o.traverse(n => {
    if (n.geometry) n.geometry.dispose();
    if (n.material) n.material.dispose();
  });
function chunks() {
  const px = Math.round(P.p.x / CH),
    pz = Math.round(P.p.z / CH),
    k0 = px + ',' + pz;
  if (k0 === ckey) return;
  ckey = k0;
  for (let i = -5; i <= 5; i++)
    for (let j = -5; j <= 5; j++) {
      const cx = px + i,
        cz = pz + j,
        k = cx + ',' + cz;
      if (TM.has(k)) continue;
      const t = tw(cx, cz),
        m = new T.Group();
      if (t) {
        const col = t.o ? 0xff7a18 : 0x19e6ff;
        const b = new T.Mesh(new T.BoxGeometry(t.s, t.h, t.s), new T.MeshBasicMaterial({ color: 0x04101c }));
        if (LKREADY) lkTw(b, col);
        b.position.set(t.x, t.h / 2, t.z);
        m.add(b);
        const e = new T.LineSegments(new T.EdgesGeometry(b.geometry), new T.LineBasicMaterial({ color: col }));
        e.position.copy(b.position);
        m.add(e);
        const cap = new T.Mesh(new T.BoxGeometry(t.s * 0.6, 0.6, t.s * 0.6), new T.MeshBasicMaterial({ color: col }));
        cap.position.set(t.x, t.h + 0.3, t.z);
        m.add(cap);
        S.add(m);
      }
      TM.set(k, m);
    }
  for (const [k, m] of TM) {
    const [cx, cz] = k.split(',');
    if (Math.abs(cx - px) > 7 || Math.abs(cz - pz) > 7) {
      S.remove(m);
      disp(m);
      TM.delete(k);
    }
  }
}
/* cycles */
const MAX = 700,
  C = []; /* light-wall length: points, about one per unit */
function mk(col, isP, name) {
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
  inner.add(e); /* the Classic body: bdSet (36-bodies.js) swaps in others */
  const wl = []; /* the wheels: Light Rings to start with; whSet (35-wheels.js) swaps in other styles */
  for (const z of [-0.9, 0.9]) {
    const w = new T.Mesh(new T.TorusGeometry(0.6, 0.1, 8, 24), l);
    w.rotation.y = Math.PI / 2;
    w.position.set(0, 0.7, z);
    inner.add(w);
    wl.push(w);
  }
  S.add(g);
  const pos = new Float32Array(MAX * 6),
    idx = [];
  for (let i = 0; i < MAX - 1; i++) {
    const a = i * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const geo = new T.BufferGeometry();
  const cols = new Float32Array(MAX * 6);
  geo.setAttribute('position', new T.BufferAttribute(pos, 3));
  geo.setAttribute('color', new T.BufferAttribute(cols, 3));
  geo.setIndex(idx);
  geo.setDrawRange(0, 0);
  const tm = new T.Mesh(
    geo,
    new T.MeshBasicMaterial({
      color: col,
      transparent: true,
      opacity: 0.6,
      side: T.DoubleSide,
      blending: T.AdditiveBlending,
      depthWrite: false
    })
  );
  tm.frustumCulled = false;
  S.add(tm);
  const c = {
    g,
    inner,
    wl,
    whi: 0,
    wmat: l,
    bl: [body, e],
    bdi: 0,
    col,
    geo,
    tm,
    pos,
    cols,
    sty: 0,
    pts: [],
    nid: 0,
    cells: new Map(),
    p: new T.Vector3(),
    a: 0,
    v: 52,
    alive: false,
    t: 0,
    isP,
    name,
    score: 0,
    e: 1,
    k: Math.random() * 9,
    wp: [],
    hx: 0,
    hz: 0,
    tc: 0,
    tcp: [],
    tcs: undefined
  };
  C.push(c);
  if (LKREADY) lkMk(c);
  return c;
}
const P = mk(0x19e6ff, true, 'You');
[
  [0xff7a18, 'Ember'],
  [0xff2d95, 'Pulse'],
  [0xffd23f, 'Volt'],
  [0xa56bff, 'Haze']
].forEach(([c, n]) => mk(c, false, n));
C.forEach(c => (c.kind = c.isP ? 'me' : 'ai'));
const AIs = C.filter(c => c.kind === 'ai');
C.forEach(c => {
  c.va = 0;
  c.lean = 0;
});
/* every light-wall point is also filed in a 4-unit grid cell, so a collision test only looks at the few cells around it */
const GS = 4,
  gk = (ix, iz) => (ix + 300) * 1024 + (iz + 300);
function clearPts(c) {
  c.pts.length = 0;
  c.cells.clear();
}
function addPt(c, x = c.p.x, z = c.p.z) {
  const q = { x, z, i: c.nid++ };
  c.pts.push(q);
  const k = gk(Math.floor(x / GS), Math.floor(z / GS));
  let a = c.cells.get(k);
  if (!a) c.cells.set(k, (a = []));
  a.push(q);
  if (c.pts.length > MAX) {
    const o = c.pts.shift(),
      ok = gk(Math.floor(o.x / GS), Math.floor(o.z / GS)),
      oa = c.cells.get(ok);
    if (oa) {
      const j = oa.indexOf(o);
      if (j >= 0) oa.splice(j, 1);
      if (!oa.length) c.cells.delete(ok);
    }
  }
  trailFill(c);
  if (c.kind === 'remote') retro(c, q);
}
/* fills the wall's vertex buffers; a styled wall (Gradient, Pulse, Rainbow, Legend) also gets a color for every point */
function trailFill(c) {
  const n = c.pts.length,
    p = c.pos,
    s = c.sty,
    cl = c.cols;
  for (let i = 0; i < n; i++) {
    const q = c.pts[i],
      o = i * 6;
    p[o] = q.x;
    p[o + 1] = 0.05;
    p[o + 2] = q.z;
    p[o + 3] = q.x;
    p[o + 4] = 1.7;
    p[o + 5] = q.z;
    if (s) styFill(c, q.i, cl, o);
  }
  c.geo.attributes.position.needsUpdate = true;
  if (s) c.geo.attributes.color.needsUpdate = true;
  c.geo.setDrawRange(0, Math.max(0, n - 1) * 6);
}
/* take back the newest light-wall point (used when a rider's real corner turns out to lie behind where we drew it) */
function popPt(c) {
  const o = c.pts.pop();
  if (!o) return;
  const k = gk(Math.floor(o.x / GS), Math.floor(o.z / GS)),
    a = c.cells.get(k);
  if (a) {
    const j = a.indexOf(o);
    if (j >= 0) a.splice(j, 1);
    if (!a.length) c.cells.delete(k);
  }
  c.nid--;
  c.geo.setDrawRange(0, Math.max(0, c.pts.length - 1) * 6);
}
const TWC = new Map();
function twk(cx, cz) {
  const k = (cx + 64) * 256 + (cz + 64);
  let t = TWC.get(k);
  if (t === undefined) {
    t = tw(cx, cz);
    TWC.set(k, t);
  }
  return t;
}
function hit(x, z, self, skip) {
  if (Math.abs(x) > HALF - 1 || Math.abs(z) > HALF - 1) return 'w';
  const cx = Math.round(x / CH),
    cz = Math.round(z / CH);
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++) {
      const t = twk(cx + i, cz + j);
      if (t && Math.abs(x - t.x) < t.s / 2 + 0.7 && Math.abs(z - t.z) < t.s / 2 + 0.7) return 'w';
    }
  const x0 = Math.floor((x - 1.15) / GS),
    x1 = Math.floor((x + 1.15) / GS),
    z0 = Math.floor((z - 1.15) / GS),
    z1 = Math.floor((z + 1.15) / GS);
  for (const c of C) {
    if (!c.cells.size) continue;
    const lim = c === self ? c.nid - skip : Infinity;
    for (let ix = x0; ix <= x1; ix++)
      for (let iz = z0; iz <= z1; iz++) {
        const a = c.cells.get(gk(ix, iz));
        if (!a) continue;
        for (let j = 0; j < a.length; j++) {
          const q = a[j];
          if (q.i < lim && (q.x - x) ** 2 + (q.z - z) ** 2 < 1.3) return c;
        }
      }
  }
  return null;
}
const free = (x, z) =>
  [
    [0, 0],
    [9, 0],
    [-9, 0],
    [0, 9],
    [0, -9]
  ].every(o => !hit(x + o[0], z + o[1], null, 0));
const apart = (c, x, z) => C.every(o => o === c || !o.alive || Math.hypot(o.p.x - x, o.p.z - z) > (c.isP ? 45 : 80));
const clr = (x, z, a, m) => {
  for (let d = 6; d <= m; d += 6) if (hit(x + Math.sin(a) * d, z + Math.cos(a) * d, null, 0)) return d;
  return m;
};

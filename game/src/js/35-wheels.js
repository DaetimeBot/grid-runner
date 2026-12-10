/* ===== Wheels (2.53): the first bike parts, in the Garage's Wheels tab. The Light Rings are free; the others are bought with casino coins
   (37-shop.js; prices in SHOPP). WHL: id, name, a line about it, and how to build one wheel.
   A wheel is built flat around its middle, facing along its axle (z); whSet puts two on a bike in place of the old ones, and whTick turns
   them as the bike moves. Other riders see your wheels through presence (wh = the index in WHL). ===== */
const whTor = (r, t, a, b) => new T.TorusGeometry(r, t, a, b);
const whAt = (m, z) => {
  m.position.z = z;
  return m;
};
/* the bike's body is 0.5 wide and the wheels sit in its middle, so hubs, spokes and faces reach out to both sides (WH_FACE) where they show */
const WH_FACE = 0.29;
const whHub = (M, r, seg) => {
  const h = new T.Mesh(new T.CylinderGeometry(r, r, WH_FACE * 2 + 0.04, seg || 14), M.l);
  h.rotation.x = Math.PI / 2;
  return h;
};
const WHL = [
  [
    'ring',
    'Light Rings',
    'The classic: a ring of light on each side, glowing all the way in.',
    (g, M) =>
      g.add(
        new T.Mesh(whTor(0.6, 0.1, 8, 24), M.l),
        new T.Mesh(whTor(0.4, 0.025, 6, 24), M.l) /* 2.68: an inner ring and a faint glowing disc */,
        new T.Mesh(new T.CircleGeometry(0.56, 24), M.a(0.12))
      )
  ],
  ['hex', 'Hex Rims', 'Six-sided rims with sharp edges.', (g, M) => g.add(new T.Mesh(whTor(0.62, 0.1, 4, 6), M.l), whHub(M, 0.15, 6))],
  [
    'spoke',
    'Spokes',
    'Rims with six spokes that spin as you ride.',
    (g, M) => {
      g.add(new T.Mesh(whTor(0.6, 0.08, 8, 24), M.l), whHub(M, 0.12));
      for (let k = 0; k < 3; k++) {
        const s = new T.Mesh(new T.BoxGeometry(0.05, 1.12, WH_FACE * 2), M.l);
        s.rotation.z = (k * Math.PI) / 3;
        g.add(s);
      }
    }
  ],
  [
    'disc',
    'Solid Discs',
    'Solid wheels with a glowing edge and hub.',
    (g, M) => {
      const f = new T.Mesh(new T.CylinderGeometry(0.57, 0.57, WH_FACE * 2, 28), M.d());
      f.rotation.x = Math.PI / 2;
      g.add(f);
      for (const z of [-WH_FACE, WH_FACE])
        g.add(
          whAt(new T.Mesh(whTor(0.58, 0.06, 6, 28), M.l), z * 0.9),
          whAt(new T.Mesh(whTor(0.34, 0.025, 4, 28), M.l), z + Math.sign(z) * 0.01),
          whAt(new T.Mesh(whTor(0.13, 0.045, 6, 16), M.l), z + Math.sign(z) * 0.01)
        );
    }
  ],
  [
    'twin',
    'Twin Rings',
    'Two thin rings side by side on each wheel.',
    (g, M) => {
      for (const z of [-0.2, 0.2]) g.add(whAt(new T.Mesh(whTor(0.6, 0.05, 6, 28), M.l), z));
      g.add(whHub(M, 0.11));
    }
  ],
  [
    'blade',
    'Turbines',
    'Curved blades that whirl like a jet engine.',
    (g, M) => {
      g.add(new T.Mesh(whTor(0.6, 0.06, 6, 28), M.l), whHub(M, 0.13, 16));
      for (let k = 0; k < 6; k++) {
        const a = new T.Group(),
          b = new T.Mesh(new T.BoxGeometry(0.07, 0.4, WH_FACE * 2), M.l);
        b.position.y = 0.33;
        b.rotation.z = 0.5;
        a.rotation.z = (k * Math.PI) / 3;
        a.add(b);
        g.add(a);
      }
    }
  ],
  [
    'gyro',
    'Gyro',
    'A second ring turns across the first, like a gyroscope.',
    (g, M) => {
      const x = new T.Group(),
        r = new T.Mesh(whTor(0.42, 0.04, 6, 24), M.l);
      r.rotation.y = Math.PI / 2;
      x.add(r);
      g.add(new T.Mesh(whTor(0.6, 0.08, 8, 24), M.l), whHub(M, 0.08), x);
      g.userData.ex = [x, 'y', 3];
    }
  ],
  [
    'atom',
    'Atom',
    'Three orbits whirl around a glowing core.',
    (g, M) => {
      const x = new T.Group(),
        core = M.a(0.9);
      for (let k = 0; k < 3; k++) {
        const o = new T.Group(),
          t = new T.Mesh(whTor(0.38, 0.025, 4, 28), M.l);
        t.rotation.x = 1.25;
        o.rotation.z = (k * Math.PI * 2) / 3;
        o.add(t);
        x.add(o);
      }
      g.add(new T.Mesh(whTor(0.6, 0.05, 6, 32), M.l), x);
      for (const z of [-WH_FACE, WH_FACE]) g.add(whAt(new T.Mesh(new T.SphereGeometry(0.12, 12, 8), core), z));
      g.userData.ex = [x, 'z', 4];
    }
  ],
  [
    'star',
    'Star Rims',
    'Five-point stars spinning inside the rims.',
    (g, M) => {
      const star = (R, r) => {
        const s = new T.Shape();
        for (let k = 0; k < 10; k++) {
          const a = (k * Math.PI) / 5,
            d = k % 2 ? r : R;
          if (k) s.lineTo(Math.sin(a) * d, Math.cos(a) * d);
          else s.moveTo(Math.sin(a) * d, Math.cos(a) * d);
        }
        return s;
      };
      g.add(new T.Mesh(whTor(0.6, 0.05, 6, 32), M.l), whHub(M, 0.06));
      for (const z of [-WH_FACE, WH_FACE]) {
        const s = star(0.54, 0.24);
        s.holes.push(star(0.4, 0.17));
        const geo = new T.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false });
        geo.translate(0, 0, z - 0.025);
        g.add(new T.Mesh(geo, M.l));
      }
    }
  ],
  [
    'plasma',
    'Plasma',
    'Wheels filled with pulsing light.',
    (g, M) => {
      const m = M.a(0.35);
      g.add(new T.Mesh(whTor(0.6, 0.07, 8, 28), M.l), whHub(M, 0.1));
      for (const z of [-WH_FACE, WH_FACE]) g.add(whAt(new T.Mesh(new T.CircleGeometry(0.55, 32), m), z));
      g.userData.pl = m;
    }
  ]
];
const whIdx = id =>
  Math.max(
    0,
    WHL.findIndex(w => w[0] === id)
  );
/* one wheel (a group turned to face sideways, with the turning part inside), in the colored material l */
function whMake(i, l) {
  const w = new T.Group(),
    sp = new T.Group(),
    M = {
      l,
      d: () => new T.MeshBasicMaterial({ color: 0x050b12 }),
      a: o =>
        new T.MeshBasicMaterial({
          color: l.color.getHex(),
          transparent: true,
          opacity: o,
          side: T.DoubleSide,
          blending: T.AdditiveBlending,
          depthWrite: false
        })
    };
  w.rotation.y = Math.PI / 2;
  w.add(sp);
  w.userData.sp = sp;
  (WHL[i] || WHL[0])[3](sp, M);
  return w;
}
/* put wheel style i on a bike (or a Decoy copy: put them on inner, in its colored material l) */
function whPut(inner, i, l, old) {
  for (const w of old || []) {
    inner.remove(w);
    w.traverse(n => {
      if (n.geometry) n.geometry.dispose();
      if (n.material && n.material !== l) n.material.dispose();
    });
  }
  return [-0.9, 0.9].map(z => {
    const w = whMake(i, l);
    w.position.set(0, 0.7, z);
    inner.add(w);
    return w;
  });
}
function whSet(c, i) {
  i = Math.max(0, Math.min(WHL.length - 1, i | 0));
  if (c.whi === i && c.wl) return;
  c.whi = i;
  c.wl = whPut(c.inner, i, c.wmat, c.wl);
}
/* the wheels turn with the bike's speed (slowly, so spokes stay readable), and slowly while parked in the Garage */
function whTick(c, t, dt) {
  if (!c.wl || !c.g.visible) return;
  const r = c === P && GAR.on ? 1.4 : Math.max(0, +c.v || 0) * 0.13;
  for (const w of c.wl) {
    const sp = w.userData.sp;
    if (!sp) continue;
    sp.rotation.z = (sp.rotation.z + r * dt) % (Math.PI * 2);
    const u = sp.userData;
    if (u.ex) u.ex[0].rotation[u.ex[1]] += u.ex[2] * dt;
    if (u.pl) u.pl.opacity = 0.28 + 0.18 * Math.sin(t * 5 + c.k);
  }
}
/* the wheels this rider has on (free Light Rings if the ones saved are not owned), and the index sent to other riders */
const whEq = () => (shOwn(shCur().e) ? SH.m.e : 'ring');
const whNet = () => (GAR.on && GAR.pv ? whIdx(GAR.pv.wh) : whIdx(whEq()));

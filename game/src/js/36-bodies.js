/* ===== Bike bodies (2.54): bought with casino coins in the Garage's Body tab, like wheels (prices in SHOPP, buying in 37-shop.js).
   BODY: id, name, a line about it, and how to build it with add(geometry, kind, x, y, z, tilt): kind d = a dark panel with glowing edges,
   g = a see-through dark panel with glowing edges, c = a faint see-through panel in the rider's color with glowing edges, l = a solid
   part in the rider's color, a = a glowing part. Dark panels use the color
   recolor leaves alone (0x050b12), so the rest takes the rider's paint. Bodies are looks only: hits come from the light wall and the
   bike's position, never its shape. Bodies stay between the wheels' hub faces (WH_FACE), so hubs and spokes still show.
   bdSet swaps the body on a bike; other riders see it through presence (bd = the index in BODY). ===== */
const BD_DARK = 0x050b12;
function bdShape(f) {
  const s = new T.Shape();
  f(s);
  return s;
}
const bdPoly = pts => bdShape(s => pts.forEach(([a, b], i) => (i ? s.lineTo(a, b) : s.moveTo(a, b))));
/* a side outline (shape x = forward, shape y = height) made into a slab w wide, centered on the bike */
function bdSide(shape, w) {
  const g = new T.ExtrudeGeometry(shape, { depth: w, bevelEnabled: false, curveSegments: 10 });
  g.translate(0, 0, -w / 2);
  g.rotateY(-Math.PI / 2);
  return g;
}
/* an outline seen from above (shape x = sideways, shape y = forward) made into a slab h tall, standing on height y0 */
function bdTop(shape, h, y0) {
  const g = new T.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false, curveSegments: 8 });
  g.rotateX(-Math.PI / 2);
  g.rotateY(Math.PI);
  g.translate(0, y0, 0);
  return g;
}
const BODY = [
  [
    'classic',
    'Classic',
    'The standard light cycle: a sleek shell, a canopy and a line of light down each side.',
    add => {
      /* 2.68: redrawn (it was a plain box) */
      add(
        bdSide(
          bdPoly([
            [-1.32, 0.6],
            [1.3, 0.56],
            [1.5, 0.66],
            [1.12, 0.86],
            [0.4, 1.02],
            [-0.3, 1.08],
            [-0.98, 1.0],
            [-1.32, 0.88]
          ]),
          0.5
        ),
        'd'
      );
      add(
        bdSide(
          bdPoly([
            [0.18, 1.0],
            [0.8, 0.95],
            [0.42, 1.2],
            [-0.12, 1.22],
            [-0.3, 1.07]
          ]),
          0.34
        ),
        'g'
      );
      add(new T.BoxGeometry(0.52, 0.03, 1.9), 'l', 0, 0.72, 0.05);
    }
  ],
  [
    'b_wedge',
    'Wedge',
    'A low, sharp wedge with a tall tail.',
    add => {
      add(
        bdSide(
          bdPoly([
            [-1.3, 0.56],
            [1.42, 0.6],
            [1.42, 0.7],
            [0.2, 0.96],
            [-0.9, 1.2],
            [-1.3, 1.2]
          ]),
          0.46
        ),
        'd'
      );
      add(new T.BoxGeometry(0.5, 0.03, 0.03), 'l', 0, 1.2, -1.28);
    }
  ],
  [
    'b_arrow',
    'Arrow',
    'A pointed arrow with fins at the back.',
    add => {
      add(
        bdTop(
          bdPoly([
            [0, 1.6],
            [0.24, 0.95],
            [0.24, -1.05],
            [0.38, -1.72],
            [0.12, -1.42],
            [-0.12, -1.42],
            [-0.38, -1.72],
            [-0.24, -1.05],
            [-0.24, 0.95]
          ]),
          0.34,
          0.62
        ),
        'd'
      );
      add(
        bdSide(
          bdPoly([
            [-0.5, 0.96],
            [0.55, 0.96],
            [0.2, 1.2],
            [-0.3, 1.2]
          ]),
          0.3
        ),
        'd'
      );
    }
  ],
  [
    'b_chopper',
    'Chopper',
    'Long and low, with a raised back and tall forks.',
    add => {
      add(
        bdSide(
          bdPoly([
            [-1.4, 0.55],
            [0.85, 0.55],
            [1.1, 0.7],
            [0.85, 0.84],
            [-0.55, 0.84],
            [-0.95, 1.3],
            [-1.4, 1.3]
          ]),
          0.4
        ),
        'd'
      );
      for (const x of [-0.17, 0.17]) add(new T.BoxGeometry(0.05, 0.85, 0.05), 'l', x, 1.08, 0.74, -0.45);
      add(new T.BoxGeometry(0.72, 0.05, 0.05), 'l', 0, 1.46, 0.56);
      add(new T.SphereGeometry(0.1, 10, 8), 'a', 0, 1.0, 1.05);
    }
  ],
  [
    'b_tank',
    'Tank',
    'Wide and armored, with plates along the sides.',
    add => {
      add(
        bdSide(
          bdPoly([
            [-1.32, 0.56],
            [1.12, 0.56],
            [1.38, 0.76],
            [1.12, 1.1],
            [-1.15, 1.1],
            [-1.32, 0.96]
          ]),
          0.5
        ),
        'd'
      );
      for (const x of [-0.29, 0.29]) add(new T.BoxGeometry(0.06, 0.36, 1.1), 'd', x, 0.83, 0);
      add(new T.BoxGeometry(0.3, 0.14, 0.7), 'd', 0, 1.17, -0.25);
      add(new T.BoxGeometry(0.34, 0.03, 0.03), 'l', 0, 1.0, 1.25);
    }
  ],
  [
    'b_phantom',
    'Phantom',
    'A light-cycle shell that sweeps over both wheels.',
    add => {
      add(
        bdSide(
          bdShape(s => {
            s.moveTo(-1.62, 0.64);
            s.quadraticCurveTo(-1.6, 1.42, -0.92, 1.44);
            s.lineTo(-0.45, 1.24);
            s.quadraticCurveTo(0.05, 1.56, 0.55, 1.36);
            s.quadraticCurveTo(1.55, 1.48, 1.68, 0.66);
            s.lineTo(1.25, 0.55);
            s.lineTo(-1.25, 0.55);
            s.lineTo(-1.62, 0.64);
          }),
          0.42
        ),
        'd'
      );
      for (const x of [-0.215, 0.215]) add(new T.BoxGeometry(0.02, 0.03, 2.7), 'l', x, 0.98, 0.02);
    }
  ],
  [
    'b_crystal',
    'Crystal',
    'A cut crystal with a glowing core, and a shard riding on top.',
    add => {
      const sh = new T.IcosahedronGeometry(1, 0),
        fin = new T.OctahedronGeometry(1, 0),
        core = new T.OctahedronGeometry(1, 0);
      sh.scale(0.32, 0.52, 1.72);
      fin.scale(0.08, 0.34, 0.7);
      core.scale(0.12, 0.2, 1);
      add(sh, 'c', 0, 0.9, 0);
      add(fin, 'c', 0, 1.42, -0.4, -0.12);
      add(core, 'a', 0, 0.9, 0);
    }
  ]
];
const bdIdx = id =>
  Math.max(
    0,
    BODY.findIndex(b => b[0] === id)
  );
/* the parts of body i in color col: meshes, and glowing edges around the dark panels */
function bodyMake(i, col) {
  const out = [],
    add = (geo, k, x, y, z, rx) => {
      const glow = o =>
          new T.MeshBasicMaterial({
            color: col,
            transparent: true,
            opacity: o,
            blending: T.AdditiveBlending,
            depthWrite: false,
            side: T.DoubleSide
          }),
        mat =
          k === 'l'
            ? new T.MeshBasicMaterial({ color: col })
            : k === 'a'
              ? glow(0.85)
              : k === 'c'
                ? glow(0.16)
                : new T.MeshBasicMaterial(
                    k === 'g' ? { color: BD_DARK, transparent: true, opacity: 0.6, depthWrite: false } : { color: BD_DARK }
                  );
      const m = new T.Mesh(geo, mat);
      m.position.set(x || 0, y || 0, z || 0);
      if (rx) m.rotation.x = rx;
      out.push(m);
      if (k !== 'l' && k !== 'a') {
        const e = new T.LineSegments(new T.EdgesGeometry(geo, 25), new T.LineBasicMaterial({ color: col }));
        e.position.copy(m.position);
        e.rotation.copy(m.rotation);
        out.push(e);
      }
      return m;
    };
  (BODY[i] || BODY[0])[3](add);
  return out;
}
/* put body i on inner (a bike, or a Decoy copy) in place of the old parts */
function bdPut(inner, i, col, old) {
  for (const o of old || []) {
    inner.remove(o);
    if (o.geometry) o.geometry.dispose();
    if (o.material) o.material.dispose();
  }
  const L = bodyMake(i, col);
  L.forEach(o => inner.add(o));
  return L;
}
function bdSet(c, i) {
  i = Math.max(0, Math.min(BODY.length - 1, i | 0));
  if (c.bdi === i && c.bl) return;
  c.bdi = i;
  c.bl = bdPut(c.inner, i, c.col, c.bl);
  if (LKREADY) lkFit(c); /* 2.68: the tail light and headlight move to fit the body */
}
/* the body this rider has on (the Classic if the one saved is not owned), and the index sent to other riders */
const bdEq = () => (shOwn(shCur().b) ? SH.m.b : 'classic');
const bdNet = () => (GAR.on && GAR.pv ? bdIdx(GAR.pv.bd) : bdIdx(bdEq()));

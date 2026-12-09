/* ===== Wheels (2.53): the first bike parts, in the Garage's Wheels tab. The Light Rings are free; the others are bought with casino coins
   in the Discord server (src/shop.js takes the coins, cash first and then bank, and remembers what each Discord member owns, so a rider
   has to be linked). WHL: id, name, price in casino coins, a line about it, and how to build one wheel. The ids and prices must match
   WHEELS in src/shop.js (test/shop.mjs checks).
   A wheel is built flat around its middle, facing along its axle (z); whSet puts two on a bike in place of the old ones, and whTick turns
   them as the bike moves. Other riders see your wheels through presence (wh = the index in WHL). WH.m is what this rider uses and owns,
   kept on this device per rider (gr-whl) and refreshed from the server whenever the Garage asks for the wallet. ===== */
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
  ['ring', 'Light Rings', 0, 'The classic: a ring of light on each side.', (g, M) => g.add(new T.Mesh(whTor(0.6, 0.1, 8, 24), M.l))],
  [
    'hex',
    'Hex Rims',
    2500,
    'Six-sided rims with sharp edges.',
    (g, M) => g.add(new T.Mesh(whTor(0.62, 0.1, 4, 6), M.l), whHub(M, 0.15, 6))
  ],
  [
    'spoke',
    'Spokes',
    2500,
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
    2500,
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
    7500,
    'Two thin rings side by side on each wheel.',
    (g, M) => {
      for (const z of [-0.2, 0.2]) g.add(whAt(new T.Mesh(whTor(0.6, 0.05, 6, 28), M.l), z));
      g.add(whHub(M, 0.11));
    }
  ],
  [
    'blade',
    'Turbines',
    7500,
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
    7500,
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
    20000,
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
    20000,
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
    20000,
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
  (WHL[i] || WHL[0])[4](sp, M);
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
/* what this rider uses (e) and owns (o), per rider on this device */
var WH = { k: null, m: { e: 'ring', o: [] }, srv: null, busy: false, at: 0, msg: '', buy: '', ask: '' };
function whCur() {
  const k = exKey();
  if (WH.k !== k) {
    WH.k = k;
    let q = {};
    try {
      q = (JSON.parse(ld('gr-whl') || '{}') || {})[k] || {};
    } catch (e) {}
    WH.m = {
      e: typeof q.e === 'string' && WHL.some(w => w[0] === q.e) ? q.e : 'ring',
      o: Array.isArray(q.o) ? q.o.filter(x => typeof x === 'string' && WHL.some(w => w[0] === x)) : []
    };
    WH.srv = null;
    whSet(P, GAR.on && GAR.pv ? whIdx(GAR.pv.wh) : whIdx(whEq()));
  }
  return WH.m;
}
function whSave() {
  let o = {};
  try {
    o = JSON.parse(ld('gr-whl') || '{}') || {};
  } catch (e) {}
  o[WH.k] = WH.m;
  sv('gr-whl', JSON.stringify(o));
}
const whOwn = id => id === 'ring' || whCur().o.includes(id);
const whEq = () => (whOwn(whCur().e) ? WH.m.e : 'ring');
/* for presence: the index of the wheels this rider rides on */
const whNet = () => (GAR.on && GAR.pv ? whIdx(GAR.pv.wh) : whIdx(whEq()));
async function whCall(o) {
  const q = PRO.p[PRO.cur];
  if (!q || !q.key) return { e: 'nokey' };
  try {
    const r = await fetch('/shop', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...o, k: q.key })
    });
    return await r.json();
  } catch (e) {
    return { e: 'down' };
  }
}
/* the rider's casino coins and the wheels their Discord member owns (the server's list wins when linked) */
async function whWallet(force) {
  if (!LIVE || WH.busy || !PRO.p[PRO.cur]) return;
  if (!force && WH.at && performance.now() - WH.at < 8000) return;
  WH.busy = true;
  WH.at = performance.now();
  const j = await whCall({ a: 'wallet' });
  WH.busy = false;
  if (!j || j.e || typeof j.linked !== 'boolean') return;
  WH.srv = j;
  if (j.linked && Array.isArray(j.own)) {
    whCur().o = j.own.filter(x => WHL.some(w => w[0] === x));
    whSave();
  }
  if (GAR.on) garRender();
}
const WHERR = {
  link: 'Link your Discord first: the coins come from your casino balance.',
  poor: '',
  done: 'You already own these.',
  off: 'The shop is closed right now. Try again later.',
  pay: 'The casino bot did not answer. Try again in a moment.',
  slow: 'One moment, then try again.',
  down: 'Could not reach the server. Try again in a moment.',
  nokey: 'Buying needs a rider profile. Ride once, then try again.'
};
async function whBuy(id) {
  const w = WHL[whIdx(id)];
  if (!w || !w[2] || whOwn(id) || WH.buy) return;
  WH.buy = id;
  WH.msg = '';
  garRender();
  const j = await whCall({ a: 'buy', id });
  WH.buy = '';
  WH.ask = '';
  if (j && Array.isArray(j.own)) {
    whCur().o = j.own.filter(x => WHL.some(v => v[0] === x));
    whSave();
  }
  if (j && WH.srv && j.cash !== undefined && j.cash !== null) Object.assign(WH.srv, { cash: j.cash, bank: j.bank, own: j.own });
  if (j && j.ok) {
    WH.m.e = id;
    whSave();
    if (GAR.on) {
      GAR.pv.wh = id;
      garApply();
    }
    banner(w[1] + ' are yours: ' + w[2].toLocaleString() + ' casino coins spent. Equipped!', 4200);
    try {
      SND.play('perk');
    } catch (e) {}
  } else {
    const e = (j && j.e) || 'down';
    WH.msg =
      e === 'poor'
        ? 'Not enough casino coins: you have ' +
          Math.max(0, (+j.cash || 0) + (+j.bank || 0)).toLocaleString() +
          ', these cost ' +
          w[2].toLocaleString() +
          '.'
        : WHERR[e] || WHERR.down;
    if (e === 'done') WH.msg = '';
    try {
      SND.play('empty');
    } catch (x) {}
  }
  garRender();
}
whCur();

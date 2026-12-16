/* The room chooses one layout per match. A quarter turn preserves both lanes
   and pickup opportunities. The 70-unit grid also indexes the minimap and bots.
   In each quadrant the first two towers frame a 46.6-unit shortcut. Cross-grid
   lanes halfway between tower rows and the open center cross always stay clear. */
let arenaLayoutId = 0;
const arenaPlans = [
  [
    [3, 3],
    [4, 3],
    [2, 1],
    [1, 4],
    [5, 1],
    [4, 5]
  ],
  [
    [2, 4],
    [3, 4],
    [3, 1],
    [5, 2],
    [1, 2],
    [5, 5]
  ],
  [
    [4, 2],
    [4, 3],
    [1, 3],
    [2, 5],
    [5, 5],
    [2, 1]
  ]
].map(plan => {
  const towers = new Map();
  plan.forEach(([x, z], i) => {
    const s = [22, 22, 14, 18, 16, 20][i],
      h = [36, 36, 18, 46, 28, 59][i];
    for (let n = 0; n < 4; n++) {
      towers.set((x + 64) * 256 + z + 64, { x: x * CH, z: z * CH, s, h, o: i < 2 || i === 4 });
      [x, z] = [-z, x];
    }
  });
  return towers;
});
let arenaCache = null;
function arenaTowers() {
  if (!arenaCache || arenaCache.half !== HALF || arenaCache.index !== arenaLayoutId) {
    const towers = [];
    for (let x = -7; x <= 7; x++)
      for (let z = -7; z <= 7; z++) {
        const t = tw(x, z);
        if (t) towers.push(t);
      }
    arenaCache = { half: HALF, index: arenaLayoutId, towers };
  }
  return arenaCache.towers;
}
function arenaLayout(index) {
  const id = Number.isInteger(index) && index >= 0 && index < arenaPlans.length ? index : 0;
  if (id !== arenaLayoutId) {
    arenaLayoutId = id;
    for (const m of TM.values()) {
      S.remove(m);
      disp(m);
    }
    TM.clear();
    TWC.clear();
    ckey = '';
    bxLayout();
  } else if (bxHalf !== HALF) bxLayout();
}
/* Three diagonally spaced boxes per stop. Even a glancing pickup, 4.47
   units off center, has an unobstructed lane through every stop in either
   axis and at least 192 units to the boundary in the standard arena. */
function bxLayout() {
  for (const b of BX) bxFree(b);
  BX.length = 0;
  const stops = [
    [
      [35, 105],
      [245, 105]
    ],
    [
      [35, 245],
      [175, 175]
    ],
    [
      [35, 105],
      [175, 245]
    ]
  ];
  // Smaller brackets don't play with items. Keep their hidden boxes in bounds.
  const scale = Math.min(1, (HALF - 64) / 257);
  for (let [x, z] of stops[arenaLayoutId]) {
    for (let n = 0; n < 4; n++) {
      for (const k of [-12, 0, 12]) {
        BX.push({ x: (x + k) * scale, z: (z + (n % 2 ? -k : k)) * scale, id: BX.length, until: 0, gone: false, g: null, t0: -9 });
      }
      [x, z] = [-z, x];
    }
  }
  bxHalf = HALF;
}
/* Test a whole corridor, not a few sample points. Keep the widest portrait
   camera behind it, a turn to either side anywhere in the first 60 units
   (including the 26 and 52 marks), and two full seconds of boost clear. */
const arenaDirs = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0]
];
function arenaLane(x, z, q, runway) {
  const [dx, dz] = arenaDirs[q];
  if (Math.abs(x) > HALF - 64 || Math.abs(z) > HALF - 64 || x * dx + z * dz + runway > HALF - 4) return false;
  for (const t of arenaTowers()) {
    const u = t.x - x,
      v = t.z - z,
      a = u * dx + v * dz,
      b = Math.abs(u * dz - v * dx),
      r = t.s / 2 + 3;
    if (a < -26 - r || a > runway + r) continue;
    if (b < r || (a >= -r && a <= 60 + r && b < 58 + r)) return false;
  }
  return true;
}
/* Build a conservative occupancy map only when spawning. Marks whole
   four-unit cells for every point (including temporary cuts that may close).
   Ignore one's own old trail, which is cleared at the same instant. */
const arenaWalls = new Uint8Array(256 * 256);
function arenaBlock(x, z, ex, ez) {
  const l = Math.floor((Math.min(x, ex) - 2) / 4) + 128,
    r = Math.floor((Math.max(x, ex) + 2) / 4) + 128;
  const b = Math.floor((Math.min(z, ez) - 2) / 4) + 128,
    t = Math.floor((Math.max(z, ez) + 2) / 4) + 128;
  for (let iz = b; iz <= t; iz++) for (let ix = l; ix <= r; ix++) if (arenaWalls[iz * 256 + ix]) return true;
  return false;
}
function arenaTraffic(c) {
  const bikes = [],
    mines = [];
  arenaWalls.fill(0);
  for (const o of C) {
    if (o === c) continue;
    if (!o.off) {
      if (o.alive) bikes.push(o.p);
      // A late join can have authoritative positions before the first netStep.
      if (o.net?.al && now - o.net.t < 1) bikes.push(o.net);
      if (o.mines) for (const m of o.mines) mines.push(m);
    }
    for (const p of o.pts) arenaWalls[(128 + Math.floor(p.z / 4)) * 256 + 128 + Math.floor(p.x / 4)] = 1;
  }
  return { bikes, mines };
}
function arenaRisk(c, x, z, q, runway, traffic) {
  const [dx, dz] = arenaDirs[q];
  let risk = 0;
  for (const p of traffic.bikes) {
    const a = p.x - x,
      b = p.z - z,
      d = a * dx + b * dz;
    if (a * a + b * b < (c.isP ? 45 * 45 : 80 * 80)) risk += 40;
    // Avoid launching into another rider's line.
    if (d > 0 && d < runway && Math.abs(a * dz - b * dx) < 26) risk += 8;
  }
  for (const m of traffic.mines) {
    const a = m[0] - x,
      b = m[1] - z,
      d = a * dx + b * dz,
      w = Math.abs(a * dz - b * dx);
    if (d >= -8 && ((d < 68 && w < 66) || (d < runway + 8 && w < 8))) risk += 10;
  }
  // Prefer an entirely clear lane. If congestion makes that impossible,
  // prioritize the unprotected part after ordinary 1.1s grace expires.
  if (arenaBlock(x, z, x, z)) risk += 80;
  if (arenaBlock(x - 4 * dx, z - 4 * dz, x + 58 * dx, z + 58 * dz)) risk += 4;
  if (arenaBlock(x + 58 * dx, z + 58 * dz, x + runway * dx, z + runway * dz)) risk += 24;
  for (const k of [0, 26, 52]) {
    const u = x + k * dx,
      v = z + k * dz;
    if (arenaBlock(u - 58 * dz, v - 58 * dx, u + 58 * dz, v + 58 * dx)) risk += 3;
  }
  return risk;
}
/* A second, independent search covers the whole grid even with a stuck RNG.
   Build the valid list once per board and speed. No unchecked clamp fallback. */
function arenaReserves(runway) {
  arenaTowers();
  if (arenaCache.runway !== runway) {
    const lanes = [];
    for (let x = 64 - HALF; x <= HALF - 64; x += 32)
      for (let z = 64 - HALF; z <= HALF - 64; z += 32) for (let q = 0; q < 4; q++) if (arenaLane(x, z, q, runway)) lanes.push({ x, z, q });
    arenaCache.runway = runway;
    arenaCache.lanes = lanes;
  }
  return arenaCache.lanes;
}
function arenaStart(c, first) {
  // Even an immediate held boost with slipstream, high streak and Speed Round.
  const runway = Math.ceil(2 * BST * (1 + SLBB) * 1.06 * admSpd());
  const traffic = arenaTraffic(c);
  let best = null,
    minRisk = Infinity;
  function consider(x, z, q) {
    const risk = arenaRisk(c, x, z, q, runway, traffic);
    if (risk < minRisk) {
      minRisk = risk;
      best = { x, z, h: (q * Math.PI) / 2, crowded: risk > 0 };
    }
    return risk === 0;
  }
  for (let k = 0; k < 32; k++) {
    const a = Math.random() * Math.PI * 2;
    const d = c.isP ? (first ? Math.random() * Math.min(220, HALF - 64) : 30 + Math.random() * 80) : 90 + Math.random() * 110;
    const base = c.isP ? c.p : P.p;
    const x = (first ? 0 : base.x) + Math.cos(a) * d,
      z = (first ? 0 : base.z) + Math.sin(a) * d;
    const start = Math.floor(Math.random() * 4);
    for (let j = 0; j < 4; j++) {
      const q = (start + j) % 4;
      if (arenaLane(x, z, q, runway) && consider(x, z, q)) return best;
    }
  }
  const lanes = arenaReserves(runway),
    start = Math.floor(Math.random() * lanes.length);
  const n = Math.min(128, lanes.length);
  for (let i = 0; i < n; i++) {
    const { x, z, q } = lanes[(start + Math.floor((i * lanes.length) / n)) % lanes.length];
    if (consider(x, z, q)) break;
  }
  return best;
}
/* Match the main chase camera exactly before its next eased update. */
function arenaSnapCam() {
  const pa = cam.aspect < 1 ? Math.min(0.6, 1 - cam.aspect) : 0,
    cm = CAMM[SET.cam],
    d = (10 + pa * 9) * cm[0],
    x = Math.sin(P.a),
    z = Math.cos(P.a);
  cam.position.set(P.p.x - x * d, (4.4 + pa * 3.5) * cm[1], P.p.z - z * d);
  cam.lookAt(P.p.x + x * (12 + pa * 8), 1.5, P.p.z + z * (12 + pa * 8));
}

/* 2.81: Claude's duel brain for Hard (DUELD.hard.v2; duelTurn picks it). It is the 2.27 brain (duelBrain: compare right, straight
   and left by how much floor each leaves Claude against you, plus the learned cut-off duelAim and the race boost duelBoost) with
   the weak spots fixed that let good riders beat it in about 2 rounds of 3:
   - it sees walls up close (1.5-unit steps; clearDist steps 6 units, so a wall 2-5 units ahead was invisible) and its own fresh wall
     (only its 2 newest points are skipped, not 14), and its flood starts before a near wall instead of jumping over it;
   - with a wall ahead it weighs going straight on as well as turning, by floor (the old brain always turned);
   - it turns into gaps of 12 units (was 22) and waits 0.06-0.16 s between turns (was 0.14-0.24);
   - it will not ride into a crossing you reach first (your new wall would be across its way), and when it is the faster rider it
     races you for open floor and boosts to close in.
   How hard it plays is set in DUELD.hard: react (how often it looks again) is the main dial. Every cb* setting can be put in D. */
var cbG = { cs: 0, n: 0, hf: 0, st: null, blk: null, dA: null, dB: null, q: null, inf: 30000 };
const cbV = (k, d) => (D[k] === undefined ? d : D[k]);
/* clear way along a direction: fine steps near the bike, so a wall between two probes can't hide. ofs: look from this far ahead
   (when it drives your bike in the tests, its turn lands at the end of the frame) */
function cbClear(c, ang, max, ofs) {
  const sx = Math.sin(c.a + ang),
    sz = Math.cos(c.a + ang),
    x = c.p.x + Math.sin(c.a) * ofs,
    z = c.p.z + Math.cos(c.a) * ofs,
    sk = cbV('cbSkip', 2);
  let d = 1.5;
  for (; d <= 24 && d <= max; d += 1.5) if (hit(x + sx * d, z + sz * d, c, sk)) return d;
  for (; d <= max; d += 3) if (hit(x + sx * d, z + sz * d, c, sk)) return d;
  return max;
}
/* the grid: borders and towers are fixed, light walls are added each look */
function cbInit() {
  const cs = cbG.cs,
    n = Math.ceil((2 * HALF) / cs),
    N = n * n;
  cbG.n = n;
  cbG.hf = HALF;
  cbG.st = new Uint8Array(N);
  cbG.blk = new Uint8Array(N);
  cbG.dA = new Int16Array(N);
  cbG.dB = new Int16Array(N);
  cbG.q = new Int32Array(N);
  for (let i = 0; i < n; i++) cbG.st[i] = cbG.st[N - 1 - i] = cbG.st[i * n] = cbG.st[i * n + n - 1] = 1;
  const m = Math.ceil(HALF / CH) + 1;
  for (let cx = -m; cx <= m; cx++)
    for (let cz = -m; cz <= m; cz++) {
      const t = tw(cx, cz);
      if (!t) continue;
      const h = t.s / 2 + 1,
        i0 = Math.max(0, Math.floor((t.x - h + HALF) / cs)),
        i1 = Math.min(n - 1, Math.floor((t.x + h + HALF) / cs)),
        j0 = Math.max(0, Math.floor((t.z - h + HALF) / cs)),
        j1 = Math.min(n - 1, Math.floor((t.z + h + HALF) / cs));
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) cbG.st[i * n + j] = 1;
    }
}
function cbCell(x, z) {
  const n = cbG.n,
    i = Math.floor((x + cbG.hf) / cbG.cs),
    j = Math.floor((z + cbG.hf) / cbG.cs);
  return i < 0 || j < 0 || i >= n || j >= n ? -1 : i * n + j;
}
function cbBuild() {
  const want = cbV('cbCs', 10);
  if (cbG.hf !== HALF || !cbG.st || cbG.cs !== want) {
    cbG.cs = want;
    cbInit();
  }
  const n = cbG.n,
    b = cbG.blk,
    cs = cbG.cs,
    hf = cbG.hf;
  b.set(cbG.st);
  for (const c of C) {
    if (c.off) continue;
    for (const q of c.pts) {
      const i = Math.floor((q.x + hf) / cs),
        j = Math.floor((q.z + hf) / cs);
      if (i >= 0 && j >= 0 && i < n && j < n) b[i * n + j] = 1;
    }
  }
}
/* breadth-first flood from the start cells: d[cell] = steps to reach it (inf: can't) */
function cbFlood(d, s) {
  const n = cbG.n,
    q = cbG.q,
    b = cbG.blk,
    inf = cbG.inf;
  d.fill(inf);
  let h = 0,
    t = 0;
  for (const u of s)
    if (u >= 0 && !b[u] && d[u] === inf) {
      d[u] = 1;
      q[t++] = u;
    }
  while (h < t) {
    const u = q[h++],
      du = d[u] + 1,
      i = (u / n) | 0,
      j = u - i * n;
    let v;
    if (i > 0 && !b[(v = u - n)] && d[v] === inf) {
      d[v] = du;
      q[t++] = v;
    }
    if (i < n - 1 && !b[(v = u + n)] && d[v] === inf) {
      d[v] = du;
      q[t++] = v;
    }
    if (j > 0 && !b[(v = u - 1)] && d[v] === inf) {
      d[v] = du;
      q[t++] = v;
    }
    if (j < n - 1 && !b[(v = u + 1)] && d[v] === inf) {
      d[v] = du;
      q[t++] = v;
    }
  }
  return t;
}
/* S[0..2] = right, straight, left: floor c reaches first minus floor o reaches first (in 6-unit cells, so the margins keep their
   meaning whatever the grid), -2000 if c is left under 30 cells. cl = clear way each side; a way shut within 3 units is no option.
   race: when c has energy and plays for it, a cell o reaches first still counts as c's if c gets there within race times o's steps */
function cbEval(c, o, cl) {
  cbBuild();
  const cs = cbG.cs,
    H2 = Math.PI / 2,
    S = [-1e9, -1e9, -1e9],
    inf = cbG.inf,
    N = cbG.n * cbG.n,
    dA = cbG.dA,
    dB = cbG.dB,
    af = (cs * cs) / 36,
    race = c.e > 0.3 ? 1 + (cbV('cbRace', 1.25) - 1) * cbAgg(c, o) : 1,
    os = [];
  let sep = 1;
  for (const t of [0, 1, -1]) {
    const a = o.a + t * H2;
    os.push(cbCell(o.p.x + Math.sin(a) * cs, o.p.z + Math.cos(a) * cs));
  }
  cbFlood(dB, os);
  for (let t = -1; t <= 1; t++) {
    if (cl[t + 1] < 3) continue;
    const a = c.a + t * H2,
      sd = Math.min(cs, cl[t + 1] - 1.5),
      s = cbCell(c.p.x + Math.sin(a) * sd, c.p.z + Math.cos(a) * sd);
    if (s < 0 || cbG.blk[s]) continue;
    cbFlood(dA, [s]);
    let mine = 0,
      theirs = 0,
      both = 0;
    for (let u = 0; u < N; u++) {
      const x = dA[u],
        y = dB[u];
      if (x === inf) {
        if (y !== inf) theirs++;
        continue;
      }
      if (y === inf) {
        mine++;
        continue;
      }
      both++;
      if (x < y || x < y * race) mine++;
      else theirs++;
    }
    S[t + 1] = (mine - theirs) * af - (mine * af < 30 ? 2000 : 0);
    if (both) sep = 0;
  }
  return { S, sep };
}
/* heading a, would c reach the crossing with o's line second (or within 0.1 s of o)? Then o's new wall is across c's way */
function cbCross(c, o, a) {
  if (!o.alive) return false;
  const sa = Math.sin(a),
    ca = Math.cos(a),
    so = Math.sin(o.a),
    co = Math.cos(o.a),
    dx = o.p.x - c.p.x,
    dz = o.p.z - c.p.z,
    det = ca * so - sa * co;
  if (Math.abs(det) < 0.3) return false;
  const s = (so * dz - co * dx) / det,
    u = (sa * dz - ca * dx) / det;
  if (s <= 0 || u < 0) return false;
  return s < cbV('cbXs', 45) + c.v * 0.3 && u / Math.max(40, o.v) < s / Math.max(40, c.v) + 0.1;
}
function cbGuard(c, o, S) {
  const w = cbV('cbXw', 800);
  if (w) for (let t = -1; t <= 1; t++) if (S[t + 1] > -1e8 && cbCross(c, o, c.a + (t * Math.PI) / 2)) S[t + 1] -= w;
}
/* how much o boosts: a slow average of "o is boosting now" (seen from its speed; cruise stays under ~100 even in a slipstream) */
function cbWatch(c, o) {
  const dt = Math.min(0.1, Math.max(0, now - (c.cbLN === undefined ? now : c.cbLN)));
  c.cbLN = now;
  if (!o.alive || !dt) return;
  c.cbOB = (c.cbOB || 0) + ((o.v > 105 ? 1 : 0) - (c.cbOB || 0)) * Math.min(1, dt / cbV('cbObT', 20));
}
/* 1 = race for contested floor and boost to close in; 0 = play safe. Only worth it with a speed edge (Hard is 4% faster than you),
   and less so when o boosts often */
function cbAgg(c, o) {
  if (D.cbAgg !== undefined) return D.cbAgg;
  const ed = (c.kind === 'ai' ? D.sp : 1) / (o.kind === 'ai' ? D.sp : 1),
    ae = Math.max(0, Math.min(1, (ed - 0.98) / 0.05));
  return Math.max(0, Math.min(1, 1 - (c.cbOB || 0) / cbV('cbObF', 0.06))) * ae;
}
/* boost to close in: a long clear road, shared floor, o ahead of us, and no crossing o reaches first */
function cbChase(c, o, fw, sep, t) {
  if (sep || c.e < cbV('cbBe', 0.35) || now < (c.stun || 0)) return false;
  const a = c.a + (t * Math.PI) / 2,
    dx = o.p.x - c.p.x,
    dz = o.p.z - c.p.z,
    d = Math.hypot(dx, dz);
  if (d < cbV('cbBn', 25) || d > cbV('cbBd', 220) || fw < cbV('cbBf', 80)) return false;
  return dx * Math.sin(a) + dz * Math.cos(a) > d * 0.3 && !cbCross(c, o, a);
}
/* side by side: o rides our way, at most cbFw units to one side and not clearly ahead (it is the old stalemate: two riders lapping the
   arena together, neither able to cut in). After cbFt seconds of that it returns the side o is on (1 left, -1 right) and our lead */
function cbFlank(c, o) {
  const sa = Math.sin(c.a),
    ca = Math.cos(c.a),
    dx = o.p.x - c.p.x,
    dz = o.p.z - c.p.z,
    lead = -(dx * sa + dz * ca),
    lat = dx * ca - dz * sa;
  if (Math.cos(o.a - c.a) < 0.9 || Math.abs(lat) < 3 || Math.abs(lat) > cbV('cbFw', 40) || lead < -30 || lead > 60) {
    c.cbFs = 0;
    return null;
  }
  if (!c.cbFs) c.cbFs = now;
  return now - c.cbFs < cbV('cbFt', 0.8) ? null : { side: lat > 0 ? 1 : -1, lead };
}
/* best of S; when no way has floor, the longest clear way */
function cbPick(S, cl) {
  let b = 0,
    bs = -Infinity;
  for (let t = -1; t <= 1; t++)
    if (S[t + 1] > bs) {
      bs = S[t + 1];
      b = t;
    }
  if (bs > -1e8) return b;
  return cl[2] >= cl[0] ? (cl[2] >= cl[1] ? 1 : 0) : cl[0] >= cl[1] ? -1 : 0;
}
function cbBrain(c, o) {
  /* a new round (its wall started over): forget the timers */
  if ((c.cbPL || 0) > c.pts.length) {
    c.cbpt = 0;
    c.cbvt = 0;
    c.cbdT = 0;
    c.cbFs = 0;
    c.cbPA = undefined;
  }
  c.cbPL = c.pts.length;
  cbWatch(c, o);
  /* a turn asked for that has not happened yet (your turns wait in a queue): wait for it, never stack a second one */
  if (c.cbPA === c.a && now - c.cbPT < 0.12) return 0;
  if (now - (c.cbdT || 0) < Math.max(0.02, D.react)) return 0;
  c.cbdT = now + Math.random() * 0.01;
  const vor = D.vor || 0,
    k = D.look * 1.2,
    mx = 110 * k,
    H2 = Math.PI / 2,
    ofs = c.isP ? c.v / 60 : 0,
    f = cbClear(c, 0, mx, ofs),
    l = cbClear(c, H2, mx, ofs),
    r = cbClear(c, -H2, mx, ofs),
    cl = [r, f, l],
    danger = (8 + c.v * 0.33 * k * (1 - 0.6 * vor)) * cbV('cbDz', 1);
  const turn = t => {
    if (t) {
      c.cbPA = c.a;
      c.cbPT = now;
    }
    return t;
  };
  if (f < danger) {
    /* a wall ahead: weigh both turns and, while there is still room, keeping straight */
    const S = cbEval(c, o, cl).S;
    cbGuard(c, o, S);
    if (f < c.v * cbV('cbFm', 0.06) + 4) S[1] = -1e9;
    c.bw = false;
    return turn(cbPick(S, cl));
  }
  if (!o.alive) return 0;
  if (now < (c.cbpt || 0) || now < (c.cbvt || 0)) return 0;
  c.cbvt = now + D.think * (0.8 + Math.random() * 0.4);
  const aim = duelAim(c, o, l, r, k),
    e = cbEval(c, o, cl),
    S = e.S,
    hunt = c.isP ? 1 : (CM[c.mood | 0] || CM[0]).hunt,
    gate = cbV('cbGate', 12);
  if (aim) S[aim + 1] += 14 * D.chase * hunt;
  /* side by side for a while: once we lead by enough that o can't reach the crossing first, favour cutting in across its way;
     until then, boost to pull ahead (flb) */
  const fk = e.sep ? null : cbFlank(c, o);
  let flb = false;
  if (fk) {
    if (fk.lead > cbV('cbFa', 8) && !cbCross(c, o, c.a + (fk.side * Math.PI) / 2)) S[fk.side + 1] += cbV('cbFc', 40);
    else flb = fk.lead < 60 && c.e > cbV('cbFe', 0.3) && f > cbV('cbFf', 90) && !(now < (c.stun || 0));
  }
  cbGuard(c, o, S);
  let best = 0,
    bs = S[1] + D.mg * (e.sep ? 0.5 : 1);
  if (l >= gate && S[2] > bs) {
    best = 1;
    bs = S[2];
  }
  if (r >= gate && S[0] > bs) {
    best = -1;
    bs = S[0];
  }
  c.bw =
    duelBoost(c, o) ||
    (D.cbBst !== 0 && cbAgg(c, o) > cbV('cbBa', 0.3) ? cbChase(c, o, best ? (best > 0 ? l : r) : f, e.sep, best) : false) ||
    (flb && !best);
  if (best) c.cbpt = now + cbV('cbCool', 0.06) + Math.random() * cbV('cbCoolR', 0.1);
  return turn(best);
}

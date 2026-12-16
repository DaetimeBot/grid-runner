/* A human-style test rider for test/claude-duel.cjs (2.81): Claude's strength is measured against it. It is not part of the game.
   It reacts like a skilled player (decides every 0.10-0.14 s, its turns land 0.15-0.21 s later) and sees only what is on screen.
   Written for the 2.81 Claude tuning, where the new Hard was set so this rider wins about 35% of rounds. Its brain is xpSurvivorBrain(c, o). */
/* ===== shared core for the human-style test riders (template: xpSv is replaced by the bot's own prefix) =====
   Human limits (xpSvhuman): a decision is taken at most every 0.10-0.14 s, and a turn it decides lands only after a reaction
   delay of 0.15-0.21 s (3% of the time 0.04-0.10 s later still: a late finger). So it plans from where it will be when the
   finger lands. It sees only what is on screen: positions, headings, speeds, energy and walls. It never reads Claude's brain,
   its state or the input queue; it judges Claude only by where Claude is and where Claude is heading. */
var xpSvG = null;
function xpSvgrid() {
  if (!VG.st || VG.hf !== HALF) vgInit();
  const n = VG.n,
    N = n * n;
  if (!xpSvG || xpSvG.N !== N)
    xpSvG = { n, N, bt: new Float32Array(N), bf: new Float32Array(N).fill(1e9), dA: new Int16Array(N), dB: new Int16Array(N), q: new Int32Array(N * 4), mark: [] };
  const g = xpSvG,
    bt = g.bt,
    st = VG.st,
    cs = VG.cs,
    hf = HALF;
  g.bud = { n: 700 }; /* survival-search steps for this whole decision: keeps the worst decision cheap */
  for (let u = 0; u < N; u++) bt[u] = st[u] ? 1e9 : 0;
  /* bt: when the wall in a cell fades (a wall's tail fades as its rider moves on: ~60 points a second at cruise) */
  for (const r of C) {
    if (r.off || !r.pts.length) continue;
    const p = r.pts,
      m = p.length,
      pps = r.alive ? (r.v > 100 ? r.v / 1.03 : 60) : 1e-3,
      base = MAX - m;
    for (let k = 0; k < m; k++) {
      const q = p[k],
        i = Math.floor((q.x + hf) / cs),
        j = Math.floor((q.z + hf) / cs);
      if (i < 0 || j < 0 || i >= n || j >= n) continue;
      const u = i * n + j,
        tv = r.alive ? (base + k + 1) / pps : 1e9;
      if (tv > bt[u]) bt[u] = tv;
    }
  }
  return g;
}
function xpSvcell(x, z) {
  const n = VG.n,
    i = Math.floor((x + HALF) / VG.cs),
    j = Math.floor((z + HALF) / VG.cs);
  return i < 0 || j < 0 || i >= n || j >= n ? -1 : i * n + j;
}
/* time-aware flood from seeds: a cell is open at time tm if its old wall has faded (bt <= tm) and my planned new wall is not there yet
   (bf > tm). t0 = start time, spc = seconds per cell. wide: skip cells squeezed between walls on both sides (too tight for a human). */
function xpSvflood(d, seeds, t0, spc, cap, wide) {
  const g = xpSvG,
    n = g.n,
    q = g.q,
    bt = g.bt,
    bf = g.bf,
    inf = 30000;
  d.fill(inf);
  let h = 0,
    t = 0;
  for (const u of seeds) {
    if (u >= 0 && bt[u] <= t0 + spc && bf[u] > t0 + spc && d[u] === inf) {
      d[u] = 1;
      q[t++] = u;
    }
  }
  while (h < t) {
    const u = q[h++],
      du = d[u] + 1;
    if (du > cap) continue;
    const i = (u / n) | 0,
      j = u - i * n,
      tm = t0 + du * spc;
    for (let k = 0; k < 4; k++) {
      const v = k === 0 ? (i > 0 ? u - n : -1) : k === 1 ? (i < n - 1 ? u + n : -1) : k === 2 ? (j > 0 ? u - 1 : -1) : j < n - 1 ? u + 1 : -1;
      if (v < 0 || d[v] !== inf || bt[v] > tm || bf[v] <= tm) continue;
      if (wide) {
        const vi = (v / n) | 0,
          vj = v - vi * n;
        if (vi > 0 && vi < n - 1 && (bt[v - n] > tm || bf[v - n] <= tm) && (bt[v + n] > tm || bf[v + n] <= tm)) continue;
        if (vj > 0 && vj < n - 1 && (bt[v - 1] > tm || bf[v - 1] <= tm) && (bt[v + 1] > tm || bf[v + 1] <= tm)) continue;
      }
      d[v] = du;
      q[t++] = v;
    }
  }
  return t;
}
/* a wall test like the game's hit(), with a safety margin R: nobody threads a gap to the last unit at 74 units a second */
function xpSvhitR(x, z, self, skip, R) {
  if (Math.abs(x) > HALF - 1 - R * 0.5 || Math.abs(z) > HALF - 1 - R * 0.5) return 1;
  const cx = Math.round(x / CH),
    cz = Math.round(z / CH);
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++) {
      const t = twk(cx + i, cz + j);
      if (t && Math.abs(x - t.x) < t.s / 2 + 0.7 + R * 0.5 && Math.abs(z - t.z) < t.s / 2 + 0.7 + R * 0.5) return 1;
    }
  const R2 = R * R,
    x0 = Math.floor((x - R) / GS),
    x1 = Math.floor((x + R) / GS),
    z0 = Math.floor((z - R) / GS),
    z1 = Math.floor((z + R) / GS);
  for (const c of C) {
    if (!c.cells.size) continue;
    const lim = c === self ? c.nid - skip : Infinity;
    for (let ix = x0; ix <= x1; ix++)
      for (let iz = z0; iz <= z1; iz++) {
        const a = c.cells.get(gk(ix, iz));
        if (!a) continue;
        for (let j = 0; j < a.length; j++) {
          const q = a[j];
          if (q.i < lim && (q.x - x) ** 2 + (q.z - z) ** 2 < R2) return 1;
        }
      }
  }
  return 0;
}
/* open distance along heading a from (x, z), with that margin */
function xpSvray(c, x, z, a, max) {
  const sx = Math.sin(a),
    sz = Math.cos(a);
  for (let d = 1.5; d <= max; d += d < 30 ? 1.5 : 3) if (xpSvhitR(x + sx * d, z + sz * d, c, 16, 2.3)) return d;
  return max;
}
function xpSvstate(c) {
  let s = c.xpSvs;
  if (!s || Math.hypot(c.p.x - s.lx, c.p.z - s.lz) > 15) {
    s = c.xpSvs = { pend: null, next: now + 0.12 + Math.random() * 0.1, lt: now, lx: c.p.x, lz: c.p.z, t0: now, mode: 0, mt: 0, bw: false, n: 0 };
    c.bw = false;
  }
  s.lx = c.p.x;
  s.lz = c.p.z;
  return s;
}
/* the human timing layer: decide(c, o, s, L) runs at most every 0.10-0.14 s; the turn it returns lands L seconds later */
function xpSvhuman(c, o, decide) {
  const s = xpSvstate(c);
  if (s.pend) {
    if (now >= s.pend.t) {
      const d = s.pend.d;
      s.pend = null;
      s.lt = now;
      return d;
    }
    return 0;
  }
  if (now < s.next) return 0;
  s.next = now + 0.1 + Math.random() * 0.04;
  let L = 0.15 + Math.random() * 0.06;
  if (Math.random() < 0.03) L += 0.04 + Math.random() * 0.06; /* a late finger now and then */
  const r = decide(c, o, s, L);
  if (window.xpDbg) {
    (s.log || (s.log = [])).push(
      now.toFixed(2) +
        ' L' + L.toFixed(2) + ' p' + c.p.x.toFixed(0) + ',' + c.p.z.toFixed(0) + ' a' + (Math.round(c.a * 57.3) % 360) + ' m' + (s.mode || 0) + ' -> ' + r.t + (r.b ? 'B ' : ' ') +
        (r.ev || []).map(q => '[' + q.t + ' f' + q.f.toFixed(0) + ' sv' + q.sv + ' w' + q.lane.toFixed(0) + ' r' + q.reach + ' rc' + q.reachC + ' m' + q.mine + ' th' + q.theirs + ' cut' + q.cut + ' sc' + Math.round(q.sc) + ']').join('')
    );
    if (s.log.length > 8) s.log.shift();
    window.xpDbgLog = s.log;
  }
  c.bw = !!r.b;
  /* a planned turn (r.at > L: the rider saw the spot coming and times the press for it) lands within ~0.02 s of the aim */
  if (r.t) s.pend = { t: now + Math.max(L, (r.at || 0) + (Math.random() - 0.5) * 0.04), d: r.t };
  return 0;
}
/* when the line ahead is closing: the earliest spot in the next ~0.3 s where a turn leads somewhere safe, timed for that spot */
function xpSvplan(c, L) {
  const H2 = Math.PI / 2,
    S = Math.max(8, c.v * 0.13),
    S1 = c.v * 0.25,
    fw = xpSvray(c, c.p.x, c.p.z, c.a, c.v * (L + 0.4) + 4);
  let best = null;
  for (let k = 1; k <= 7; k++) {
    const tau = L + 0.04 * k,
      dd = c.v * (tau + 0.025);
    if (dd > fw - 3) break;
    const x = c.p.x + Math.sin(c.a) * dd,
      z = c.p.z + Math.cos(c.a) * dd;
    for (const t of [1, -1]) {
      const a1 = c.a + t * H2,
        f = xpSvray(c, x, z, a1, 160);
      if (f < S1 + 4) continue;
      const sv = f >= S1 + S * 5 + 14 ? 6 : 1 + xpSvsurv(c, x + Math.sin(a1) * S1, z + Math.cos(a1) * S1, a1, 5, S, xpSvG.bud);
      if (sv >= 6 && (!best || f > best.f)) best = { t, at: tau, f };
    }
    if (best) return best;
  }
  return null;
}
/* where a rider will be after riding straight on for t seconds */
function xpSvahead(r, t) {
  return { x: r.p.x + Math.sin(r.a) * r.v * t, z: r.p.z + Math.cos(r.a) * r.v * t };
}
/* where o is seen from rider c: fwd = ahead of c (+) or behind (-), lat = to c's left (+) or right (-) */
function xpSvrel(c, o) {
  const dx = o.p.x - c.p.x,
    dz = o.p.z - c.p.z;
  return { fwd: dx * Math.sin(c.a) + dz * Math.cos(c.a), lat: dx * Math.cos(c.a) - dz * Math.sin(c.a), d: Math.hypot(dx, dz) };
}
/* survival search: can I keep riding for depth more decision steps (S units each, a turn allowed at any step) from (x, z) heading a?
   Returns how many steps the best line lasts. Straight is tried first, so open floor costs only a few rays. */
function xpSvsurv(c, x, z, a, depth, S, budget, since) {
  if (depth <= 0) return 0;
  let best = 0;
  const S2 = c.v * 0.2;
  for (const t of [0, 1, -1]) {
    if (t && (since === undefined ? 999 : since) < S2) continue; /* two turns need ~0.2 s between them */
    if (budget.n-- <= 0) return best;
    const b = a + (t * Math.PI) / 2,
      need = S + (depth === 1 ? 14 : 0),
      f = xpSvray(c, x, z, b, need);
    if (f < need) continue;
    const r = 1 + xpSvsurv(c, x + Math.sin(b) * S, z + Math.cos(b) * S, b, depth - 1, S, budget, t ? S : (since === undefined ? 999 : since) + S);
    if (r > best) best = r;
    if (best >= depth) return best;
  }
  return best;
}
/* my three options (right, straight, left) from where I will be when the finger lands. For each:
   f = open run ahead, sv = survival steps (6 = safe), lane = narrowest lane width on the first stretch,
   then with my next stretch of wall drawn in (it appears as I ride it, so Claude can still beat me to a spot):
   mine / theirs = cells each reaches first, reach / reachC = cells each can reach at all, cut = how far along my line Claude can get first */
function xpSveval(c, o, L) {
  const g = xpSvgrid(),
    cs = VG.cs,
    H2 = Math.PI / 2,
    Lp = L + 0.025,
    me = xpSvahead(c, Lp),
    vA = Math.max(60, c.v),
    vB = Math.max(60, o.v || 74),
    spcA = cs / vA,
    spcB = cs / vB,
    res = [],
    os = [],
    t0B = 0.1;
  if (o.alive) {
    const ob = xpSvahead(o, t0B);
    for (const t of [0, 1, -1]) {
      const a = o.a + t * H2;
      if (xpSvray(o, ob.x, ob.z, a, 7) >= 6) os.push(xpSvcell(ob.x + Math.sin(a) * cs, ob.z + Math.cos(a) * cs));
    }
    if (!os.length) os.push(xpSvcell(ob.x, ob.z));
  }
  const pre = xpSvray(c, c.p.x, c.p.z, c.a, c.v * Lp + 2);
  for (let t = -1; t <= 1; t++) {
    const a1 = c.a + t * H2,
      f = pre < c.v * Lp ? 0 : xpSvray(c, me.x, me.z, a1, 160),
      S = Math.max(8, c.v * 0.13),
      S1 = c.v * (t ? 0.25 : 0.18),
      r = { t, f, sv: 0, lane: 0, mine: 0, theirs: 0, reach: 0, reachC: 0, sep: 1, cut: 999, sc: -1e9 };
    res.push(r);
    if (f < 3) continue;
    /* the first turn after this one lands no sooner than ~0.17-0.25 s later; after that one every ~0.13 s */
    r.sv = f < S1 + 2 ? 0 : f >= S1 + S * 5 + 14 ? 6 : 1 + xpSvsurv(c, me.x + Math.sin(a1) * S1, me.z + Math.cos(a1) * S1, a1, 5, S, g.bud);
    r.lane = 999;
    for (const d of [S1 * 0.5, S1, S1 + 12]) {
      if (d > f - 2) break;
      const px = me.x + Math.sin(a1) * d,
        pz = me.z + Math.cos(a1) * d,
        w = xpSvray(c, px, pz, a1 + H2, 40) + xpSvray(c, px, pz, a1 - H2, 40);
      if (w < r.lane) r.lane = w;
    }
    /* draw my coming wall: the latency stretch, then this line for Dp units; each cell is closed from the moment I get there */
    const Dp = Math.max(2, Math.min(f - 8, Math.max(24, c.v * 0.7))),
      mk = g.mark;
    mk.length = 0;
    const put = (x, z, tm) => {
      const u = xpSvcell(x, z);
      if (u >= 0 && tm < g.bf[u]) {
        if (g.bf[u] >= 1e9) mk.push(u);
        g.bf[u] = tm;
      }
    };
    for (let d = 0; d <= c.v * Lp; d += 3) put(c.p.x + Math.sin(c.a) * d, c.p.z + Math.cos(c.a) * d, d / vA);
    for (let d = 0; d <= Dp; d += 3) put(me.x + Math.sin(a1) * d, me.z + Math.cos(a1) * d, Lp + d / vA);
    const endU = xpSvcell(me.x + Math.sin(a1) * Dp, me.z + Math.cos(a1) * Dp),
      t0A = Lp + Dp / vA;
    if (os.length) xpSvflood(g.dB, os, t0B, spcB, 400, false);
    else g.dB.fill(30000);
    if (endU >= 0) {
      const kb = g.bt[endU],
        kf = g.bf[endU];
      g.bt[endU] = 0;
      g.bf[endU] = 1e9;
      xpSvflood(g.dA, [endU], t0A, spcA, 400, true);
      g.bt[endU] = kb;
      g.bf[endU] = kf;
    } else g.dA.fill(30000);
    /* how soon Claude could be on my line before me */
    const sx = Math.sin(a1),
      sz = Math.cos(a1);
    for (let d = 3; d <= Math.min(64, f); d += 4) {
      const u = xpSvcell(me.x + sx * d, me.z + sz * d);
      if (u < 0) break;
      if (g.dB[u] < 30000 && t0B + g.dB[u] * spcB < Lp + d / vA + 0.04) {
        r.cut = d;
        break;
      }
    }
    for (const u of mk) g.bf[u] = 1e9;
    const dA = g.dA,
      dB = g.dB,
      N = g.N;
    let mine = 0,
      theirs = 0,
      reach = 0,
      reachC = 0,
      both = 0;
    for (let u = 0; u < N; u++) {
      const x = dA[u],
        y = dB[u];
      if (x < 30000) reach++;
      if (y < 30000) reachC++;
      if (x === 30000) {
        if (y !== 30000) theirs++;
        continue;
      }
      if (y === 30000) {
        mine++;
        continue;
      }
      both++;
      const ta = t0A + x * spcA,
        tb = t0B + y * spcB;
      if (ta < tb) mine++;
      else if (tb < ta) theirs++;
    }
    r.mine = mine;
    r.theirs = theirs;
    r.reach = reach;
    r.reachC = o.alive ? reachC : 9999;
    r.sep = both ? 0 : 1;
  }
  return res;
}
/* the shared judgement: a dead line is the worst thing; then space, with penalties for short runs, narrow lanes and lines Claude
   can close before I react; and (if the tactic wants it, D.xtrap) a bonus for lines that shut Claude into a small pocket */
function xpSvbase(r, v, W) {
  if (r.f < 3) return -1e9;
  const need = v * 0.33 + 3;
  let sc = r.mine - r.theirs * W.th;
  if (r.sv < 6) sc -= (6 - r.sv) * 2500;
  if (r.reach < 150) sc -= (150 - r.reach) * 25;
  if (r.f < need + 8) sc -= (need + 8 - r.f) * 30;
  if (r.lane < W.lane) sc -= (W.lane - r.lane) * W.lanek;
  if (r.cut < 64) sc -= r.cut < need ? W.cut : (W.cut * (64 - r.cut)) / (64 - need);
  if (W.trap && r.reachC < W.trap && r.reach >= 150 && r.sv >= 6) sc += (W.trap - r.reachC) * W.trapk;
  return sc;
}
function xpSvW(def) {
  const W = Object.assign({ th: 0.7, lane: 22, lanek: 25, cut: 1500, trap: 0, trapk: 0, keep: 12, turn2: 20 }, def);
  for (const k in W) if (D['x' + k] !== undefined) W[k] = D['x' + k];
  return W;
}
/* pick the best option, preferring to keep the line (humans do not twitch) */
function xpSvpick(ev, s, W, extra) {
  let best = 0,
    bs = -Infinity;
  for (const r of ev) {
    r.sc += (r.t === 0 ? W.keep : 0) - (r.t && now - s.lt < 0.3 ? W.turn2 : 0) + (extra ? extra(r) : 0);
    if (r.sc > bs) {
      bs = r.sc;
      best = r.t;
    }
  }
  return best;
}

/* Tactic: the patient survivor. Never race, never risk: keep the most floor, keep out of any lane Claude can close before I react,
   and let Claude run out of room. */
function xpSvdecide(c, o, s, L) {
  const W = xpSvW({}),
    ev = xpSveval(c, o, L);
  for (const r of ev) r.sc = xpSvbase(r, c.v, W);
  const t = xpSvpick(ev, s, W),
    ch = ev[t + 1];
  if (ch.sv < 6) {
    const p = xpSvplan(c, L);
    if (p) return { t: p.t, at: p.at, b: false, ev };
  }
  return { t, b: false, ev };
}
function xpSurvivorBrain(c, o) {
  return xpSvhuman(c, o, xpSvdecide);
}

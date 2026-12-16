/* ===== Claude's duel brain (2.24): Claude learns how humans ride. It starts from turns pooled from every rider's games (src/brain.js) and,
   as the duel goes on, from yours: which way you turn and how close to a wall you wait. It uses that to guess where you will be and cut you off.
   The higher the difficulty, the more it trusts what it learned and the sooner it reacts. ===== */
var BR = { g: { L: 0, R: 0, ns: 0, nn: 0 }, s: { L: 0, R: 0, ns: 0, nn: 0 }, up: { L: 0, R: 0, ns: 0, nn: 0 }, rounds: 0, upT: 0 };
function brainRec(tn) {
  if (!P.alive) return;
  const f = clearDist(P, 0, 140);
  for (const o of [BR.s, BR.up]) {
    if (tn > 0) o.L++;
    else o.R++;
    if (f < 60) {
      o.nn++;
      o.ns += f;
    }
  }
}
function brainPL() {
  const g = BR.g,
    s = BR.s;
  return (g.L + s.L * 4 + 2) / (g.L + g.R + (s.L + s.R) * 4 + 4);
}
function brainTD() {
  const g = BR.g,
    s = BR.s;
  return (g.ns + s.ns * 4 + 150) / (g.nn + s.nn * 4 + 5);
}
function brainLoad() {
  if (!LIVE) return;
  fetch('/ai', { cache: 'no-store' })
    .then(r => r.json())
    .then(j => {
      if (j && typeof j.L === 'number') BR.g = j;
    })
    .catch(() => {});
}
function brainSend() {
  const u = BR.up;
  if (!LIVE || u.L + u.R < 4 || Date.now() - BR.upT < 25000) return;
  BR.upT = Date.now();
  const b = JSON.stringify(u);
  BR.up = { L: 0, R: 0, ns: 0, nn: 0 };
  try {
    fetch('/ai', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: b, keepalive: true }).catch(() => {});
  } catch (e) {}
}
setInterval(brainSend, 300000);
addEventListener('pagehide', brainSend);
function brainSay() {
  const s = BR.s,
    n = s.L + s.R;
  if (n < 4) return;
  const pl = Math.round((100 * s.L) / n),
    td = s.nn ? Math.round(s.ns / s.nn) : 0,
    R_ = Math.random();
  const lines = [];
  if (Math.abs(pl - 50) >= 12)
    lines.push('Claude: you turn ' + (pl > 50 ? 'left ' + pl : 'right ' + (100 - pl)) + '% of the time. Adjusting.');
  if (td) lines.push('Claude: you wait until about ' + td + ' m from a wall to turn. Noted.');
  lines.push('Claude has studied ' + (n + BR.g.L + BR.g.R).toLocaleString() + ' turns, ' + n + ' of them yours.');
  say(lines[Math.floor(R_ * lines.length)]);
}
/* ===== Claude's duel brain, part two (2.27): it reads space. It lays a coarse grid over the arena (walls and towers blocked), floods outward from both bikes,
   and counts the cells each rider would reach first. Every few hundredths of a second it asks: straight, left or right, which leaves me the most floor and you the least?
   That makes it cut across in front of you, shut you into a corner and keep out of dead ends. D.vor says how much it trusts the grid (Easy: not at all, it rides the 2.24 brain),
   D.think how often it re-checks and D.mg how much better a turn has to be (in cells) before it leaves its line. The learned cut-off from 2.24 still adds a nudge toward your predicted path. ===== */
const VG = { cs: 6, n: 0, hf: 0, st: null, blk: null, dA: null, dB: null, q: null, inf: 30000 };
function vgInit() {
  const cs = VG.cs,
    n = Math.ceil((2 * HALF) / cs),
    N = n * n;
  VG.n = n;
  VG.hf = HALF;
  VG.st = new Uint8Array(N);
  VG.blk = new Uint8Array(N);
  VG.dA = new Int16Array(N);
  VG.dB = new Int16Array(N);
  VG.q = new Int32Array(N);
  for (let i = 0; i < n; i++) {
    VG.st[i] = VG.st[N - 1 - i] = VG.st[i * n] = VG.st[i * n + n - 1] = 1;
  }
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
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) VG.st[i * n + j] = 1;
    }
}
function vgCell(x, z) {
  const n = VG.n,
    i = Math.floor((x + VG.hf) / VG.cs),
    j = Math.floor((z + VG.hf) / VG.cs);
  return i < 0 || j < 0 || i >= n || j >= n ? -1 : i * n + j;
}
function vgBuild() {
  if (VG.hf !== HALF) vgInit();
  const n = VG.n,
    b = VG.blk,
    cs = VG.cs,
    hf = VG.hf;
  b.set(VG.st);
  for (const c of C) {
    if (c.off) continue;
    const p = c.pts;
    for (let k = 0; k < p.length; k++) {
      const q = p[k],
        i = Math.floor((q.x + hf) / cs),
        j = Math.floor((q.z + hf) / cs);
      if (i >= 0 && j >= 0 && i < n && j < n) b[i * n + j] = 1;
    }
  }
}
function vgFlood(d, s) {
  /* distance in cells from the cells in s (each counts 1), walking around blocked cells */
  const n = VG.n,
    q = VG.q,
    b = VG.blk,
    inf = VG.inf;
  d.fill(inf);
  let h = 0,
    t = 0;
  for (let k = 0; k < s.length; k++) {
    const u = s[k];
    if (u >= 0 && !b[u] && d[u] === inf) {
      d[u] = 1;
      q[t++] = u;
    }
  }
  while (h < t) {
    const u = q[h++],
      du = d[u] + 1,
      i = (u / n) | 0,
      j = u - i * n;
    let v;
    if (i > 0) {
      v = u - n;
      if (!b[v] && d[v] === inf) {
        d[v] = du;
        q[t++] = v;
      }
    }
    if (i < n - 1) {
      v = u + n;
      if (!b[v] && d[v] === inf) {
        d[v] = du;
        q[t++] = v;
      }
    }
    if (j > 0) {
      v = u - 1;
      if (!b[v] && d[v] === inf) {
        d[v] = du;
        q[t++] = v;
      }
    }
    if (j < n - 1) {
      v = u + 1;
      if (!b[v] && d[v] === inf) {
        d[v] = du;
        q[t++] = v;
      }
    }
  }
  return t;
}
/* S[0], S[1], S[2] = right, straight, left: cells c reaches first minus cells o reaches first (-1e9: blocked). sep: the two riders can no longer reach the same floor. */
function vgEval(c, o) {
  vgBuild();
  const cs = VG.cs,
    H2 = Math.PI / 2,
    S = [-1e9, -1e9, -1e9],
    inf = VG.inf,
    N = VG.n * VG.n,
    dA = VG.dA,
    dB = VG.dB;
  let sep = 1;
  const os = [];
  for (const t of [0, 1, -1]) {
    const a = o.a + t * H2;
    os.push(vgCell(o.p.x + Math.sin(a) * cs, o.p.z + Math.cos(a) * cs));
  }
  vgFlood(dB, os);
  for (let t = -1; t <= 1; t++) {
    const a = c.a + t * H2,
      s = vgCell(c.p.x + Math.sin(a) * cs, c.p.z + Math.cos(a) * cs);
    if (s < 0 || VG.blk[s]) continue;
    vgFlood(dA, [s]);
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
      if (x < y) mine++;
      else theirs++;
    }
    S[t + 1] = mine - theirs - (mine < 30 ? 2000 : 0);
    if (both) sep = 0;
  }
  return { S, sep };
}
/* moods: Claude picks a style each round. Behind, it hunts; ahead, it builds boxes. */
const CM = [
  { n: 'Balanced', hunt: 1, line: 'Claude: Balanced. I will play what the board gives me.' },
  { n: 'Hunter', hunt: 2.4, line: 'Claude: Hunter. I am going for your line.' },
  { n: 'Architect', hunt: 0.4, line: 'Claude: Architect. I am building you a box.' }
];
function duelMood() {
  if (!D.vor) return 0;
  const R_ = Math.random();
  if (dw.bot < dw.me) return R_ < 0.55 ? 1 : R_ < 0.8 ? 0 : 2;
  if (dw.bot > dw.me) return R_ < 0.5 ? 2 : R_ < 0.8 ? 0 : 1;
  return R_ < 0.4 ? 0 : R_ < 0.7 ? 1 : 2;
}
/* which way the learned cut-off (2.24) wants to turn: 1 left, -1 right, 0 none */
function duelAim(c, o, l, r, k) {
  const H2 = Math.PI / 2,
    learn = D.learn * Math.min(1, 0.4 + BR.rounds * 0.2),
    lead = o.v * D.lead,
    fP = clearDist(o, 0, 140),
    td = brainTD();
  let tx, tz;
  if (fP < td * 1.5 && Math.random() < 0.35 + learn * 0.65) {
    const lP = clearDist(o, H2, 100),
      rP = clearDist(o, -H2, 100);
    let sd;
    if (lP < 20 && rP >= 20) sd = -1;
    else if (rP < 20 && lP >= 20) sd = 1;
    else sd = Math.random() < learn ? (brainPL() >= 0.5 ? 1 : -1) : lP >= rP ? 1 : -1;
    const ap = o.a + sd * H2,
      ah = Math.min(fP, td);
    tx = o.p.x + Math.sin(o.a) * ah + Math.sin(ap) * lead;
    tz = o.p.z + Math.cos(o.a) * ah + Math.cos(ap) * lead;
  } else {
    tx = o.p.x + Math.sin(o.a) * lead;
    tz = o.p.z + Math.cos(o.a) * lead;
  }
  const px = tx - c.p.x,
    pz = tz - c.p.z,
    fv = px * Math.sin(c.a) + pz * Math.cos(c.a),
    lt = px * Math.cos(c.a) - pz * Math.sin(c.a);
  if (Math.abs(lt) > 12 && fv > -15) {
    const w = lt > 0 ? 1 : -1;
    if ((w > 0 ? l : r) > 30 + 20 * k) return w;
  }
  return 0;
}
/* boost when it would win the race to the spot where the two rides cross: it gets there first and lays a wall across your path */
function duelBoost(c, o) {
  if (c.e < 0.15 || now < (c.stun || 0)) return false;
  const dx = o.p.x - c.p.x,
    dz = o.p.z - c.p.z,
    d = Math.hypot(dx, dz);
  if (d > 120 * D.boostR || d < 10) return false;
  const sa = Math.sin(c.a),
    ca = Math.cos(c.a),
    so = Math.sin(o.a),
    co = Math.cos(o.a),
    det = ca * so - sa * co;
  if (Math.abs(det) < 0.3) return false;
  const s = (so * dz - co * dx) / det,
    u = (sa * dz - ca * dx) / det;
  if (s <= 0 || u <= 0 || s > 130) return false;
  return s / Math.max(40, c.v) < u / Math.max(40, o.v) - 0.12;
}
function duelBrain(c, o) {
  if (now - (c.dT || 0) < Math.max(0.02, D.react)) return 0;
  c.dT = now + Math.random() * 0.01;
  const vor = D.vor || 0,
    k = D.look * 1.2,
    mx = 110 * k,
    H2 = Math.PI / 2,
    f = clearDist(c, 0, mx),
    l = clearDist(c, H2, mx),
    r = clearDist(c, -H2, mx),
    danger = 8 + c.v * 0.33 * k * (1 - 0.6 * vor);
  if (f < danger) {
    let t = l >= r ? 1 : -1;
    if (vor && Math.random() < vor && l >= 12 && r >= 12) {
      const S = vgEval(c, o).S;
      t = S[2] >= S[0] ? 1 : -1;
    }
    if (Math.random() < D.err && f > 10) t = 0;
    return t;
  }
  if (!o.alive) return 0;
  if (!vor) {
    /* Easy: the 2.24 brain as it was */
    if (now < (c.pt || 0)) return 0;
    const w = duelAim(c, o, l, r, k);
    if (w) {
      c.pt = now + (0.25 + Math.random() * 0.4) / D.chase;
      return w;
    }
    return 0;
  }
  if (now < (c.pt || 0) || now < (c.vt || 0)) return 0;
  c.vt = now + D.think * (0.8 + Math.random() * 0.4);
  const aim = duelAim(c, o, l, r, k);
  if (Math.random() > vor) {
    /* not every look reads the grid: lower difficulties often fall back on the 2.24 chase */
    if (aim) {
      c.pt = now + (0.25 + Math.random() * 0.4) / D.chase;
      return aim;
    }
    return 0;
  }
  const e = vgEval(c, o),
    S = e.S,
    mo = CM[c.mood | 0] || CM[0];
  if (aim) S[aim + 1] += 14 * D.chase * mo.hunt;
  let best = 0,
    bs = S[1] + D.mg * (e.sep ? 0.5 : 1);
  if (l >= 22 && S[2] > bs) {
    best = 1;
    bs = S[2];
  }
  if (r >= 22 && S[0] > bs) {
    best = -1;
    bs = S[0];
  }
  c.bw = duelBoost(c, o);
  if (best) c.pt = now + 0.14 + Math.random() * 0.1;
  return best;
}
function duelTurn(c) {
  return D.v2 ? cbBrain(c, P) : duelBrain(c, P);
}
/* 1v1 duel vs Claude: smaller arena, one smarter bot, first to 5 round wins */
let dw = { me: 0, bot: 0 },
  dser = { me: 0, bot: 0 },
  duelT = 0,
  duelRound = null,
  duelOver = false;
function setArena(h) {
  HALF = h;
  const f = h / 450;
  arenaG.scale.set(f, f, f);
  floor.scale.set(f, f, 1);
  tex.repeat.set(90 * f, 90 * f);
  for (const m of TM.values()) {
    S.remove(m);
    disp(m);
  }
  TM.clear();
  TWC.clear();
  ckey = '';
}
function clearDist(c, o, max) {
  for (let d = 6; d <= max; d += 6) if (hit(c.p.x + Math.sin(c.a + o) * d, c.p.z + Math.cos(c.a + o) * d, c, 14)) return d;
  return max;
}
function duelReset() {
  const b = AIs[0],
    s = HALF * 0.6,
    z = (Math.random() - 0.5) * 60;
  b.bw = false;
  b.vt = 0;
  b.pt = 0;
  b.dT = 0;
  b.mood = duelMood();
  if (D.vor) document.querySelector('#kills small').firstChild.textContent = 'You vs Claude (' + CM[b.mood].n + '), first to 5';
  [
    [P, -s, z, Math.PI / 2],
    [b, s, -z, -Math.PI / 2]
  ].forEach(([c, x, zz, a]) => {
    clearTrail(c);
    c.p.set(x, 0, zz);
    c.a = a;
    c.v = 52;
    c.slip = 0;
    c.slipT = 0;
    c.alive = true;
    c.g.visible = true;
    c.g.position.copy(c.p);
    c.g.rotation.y = a;
    c.va = a;
    c.e = 1;
    c.dv = 0;
  });
  arenaSnapCam();
}
function duelKill(c) {
  if (duelOver) return;
  c.t = 1e9;
  const l = c === P ? 'me' : 'bot';
  if (!duelRound) {
    duelRound = { l };
    duelT = now + 2.2;
  } else if (duelRound.l !== l) duelRound.draw = true;
}
function duelResolve() {
  const r = duelRound;
  duelRound = null;
  BR.rounds++;
  if (r.draw) say('Draw, no point');
  else {
    const w = r.l === 'me' ? 'bot' : 'me';
    dw[w]++;
    say(w === 'me' ? 'Round to you' : 'Round to Claude');
    if (w === 'me') {
      xpAdd(XPV.duelRd, 'round');
    }
    setTimeout(() => claudeSay(w), 1300);
  }
  $('k').textContent = dw.me + ' - ' + dw.bot;
  if (dw.me >= 5 || dw.bot >= 5) {
    duelOver = true;
    for (const c of [P, AIs[0]]) {
      if (c.alive) {
        c.alive = false;
        burst(c.p, c.col, c.fxk, bfxOf(c));
        c.g.visible = false;
        clearTrail(c);
      }
      c.t = 1e9;
    }
    SND.play(dw.me >= 5 ? 'win' : 'lose');
    let cwT = '';
    if (dw.me >= 5) {
      xpAdd(XPV.duel, 'duel win');
      cwT = duelWinRewards();
    }
    brainSend();
    $('wt').textContent = dw.me >= 5 ? 'You win the match' : 'Claude wins the match';
    fillRows(
      $('wr'),
      [
        { n: 'You', k: dw.me, me: 1 },
        { n: 'Claude', k: dw.bot, ai: 1 }
      ].sort((a, b) => b.k - a.k),
      5
    );
    $('win').style.display = 'block';
    if (dw.me >= 5) dser.me++;
    else dser.bot++;
    $('win').querySelector('p').textContent =
      'Series: you ' +
      dser.me +
      ' - ' +
      dser.bot +
      ' Claude. ' +
      cwT +
      (cwT ? ' ' : '') +
      'Press Rematch for the next match, or it starts by itself in a few seconds.';
    const wb = $('wb');
    wb.textContent = '';
    wb.append(btn('Rematch' + (IS_MOBILE ? '' : ' (R)'), duelNew, 'lbtn go'));
    fbAsk(); /* 2.40 */
    duelWT = setTimeout(duelNew, 9000);
    return;
  }
  duelReset();
}
/* Claude's voice (2.27) and look: in a duel it is orange, with the Neural glow, the Synapse trail and the Segfault burst */
const CL_WIN = [
    'Claude: Noted. Your wall was a gift.',
    'Claude: Recalculating you.',
    'Claude: That was close. For me.',
    'Claude: Your habits are showing.'
  ],
  CL_LOSE = [
    'Claude: Good cut. Updating my model.',
    'Claude: I did not predict that. Interesting.',
    'Claude: Fine. Round over. I am still learning.',
    'Claude: Nicely done. I will remember that.'
  ];
function claudeSay(w) {
  if (!duel || duelOver || !run) return;
  const mo = CM[AIs[0].mood | 0] || CM[0],
    R_ = Math.random(),
    pick = a => a[Math.floor(Math.random() * a.length)];
  if (dw.bot === 4) return say('Claude: Match point.', 2800);
  if (dw.me === 4 && R_ < 0.6) return say('Claude: One round from losing. Recalculating.', 2800);
  if (D.vor && R_ < 0.4) return say(mo.line, 2800);
  if (R_ < 0.7) return say(pick(w === 'me' ? CL_LOSE : CL_WIN), 2800);
  brainSay();
}
function claudeIntro() {
  say(
    dname === 'easy'
      ? 'Claude: Warming up. Take your time.'
      : dname === 'hard'
        ? 'Claude: Hard mode. I learn as we go. So do you.'
        : 'Claude: I read space now. Show me how you ride.',
    3600
  );
}
function duelLook(on) {
  const b = AIs[0];
  if (on) {
    if (!b.col0) b.col0 = b.col;
    recolor(b, myCol === 0xd97757 ? 0xff7a18 : 0xd97757);
    setSty(b, 8);
    b.gfx = 10;
    b.bfx = 8;
  } else
    for (const c of AIs)
      if (c.col0) {
        recolor(c, c.col0);
        c.col0 = 0;
        setSty(c, 0);
        c.gfx = 0;
        c.bfx = 0;
      }
}
/* a match won: the exclusives it unlocks. Duelist at any difficulty, Claude Slayer on Hard, and the Claude ladder (5, 10, 25, 50, 100 wins) on Normal and Hard. */
function duelWinRewards() {
  const got = [],
    g = k => {
      if (exGrant(k, true)) got.push(k);
    };
  g('duelist');
  if (dname === 'hard') g('slayer');
  if (dname !== 'easy') cwWin(g);
  if (dname === 'hard') slayerWin(true);
  if (dname === 'hard') svcAdd('ch', 1);
  if (got.length) {
    const nm = k => {
      const e = EXR.find(x => x[0] === k);
      return e[1] + ' (' + exRewards(k).join(', ') + ')';
    };
    banner('Exclusive' + (got.length > 1 ? 's' : '') + ' unlocked: ' + got.map(nm).join('  -  '), 7000);
    try {
      SND.play('perk');
      lvCelebrate(P, 0xffd23f, true);
    } catch (e) {}
    refreshSw();
  }
  if (dname === 'easy') return 'Wins on Easy do not count toward the Claude rewards. Try Normal or Hard.';
  const nx = cwNext();
  return 'Claude defeats: ' + CWN + (nx ? ' (next reward at ' + nx + ').' : '. Every Claude reward is yours.');
}
function duelNew() {
  if (!duel || !duelOver) return;
  BR.rounds = 0;
  clearTimeout(duelWT);
  duelOver = false;
  dw.me = dw.bot = 0;
  $('k').textContent = '0 - 0';
  $('win').style.display = 'none';
  $('wb').textContent = '';
  duelReset();
  say('Rematch. First to 5');
  kcDuel();
}
addEventListener('keydown', e => {
  if (e.code !== 'KeyR' || e.repeat || !duel || !duelOver || e.ctrlKey || e.metaKey || e.altKey || kCap || kTyping(e) || KM[nk(e.code)])
    return;
  e.preventDefault();
  duelNew();
});
function startDuel() {
  duel = true;
  /* The public watch feed must not supply riders, old paths or a bot host here. */
  for (const id of [...remotes.keys()]) dropRemote(id);
  AIs[0].off = false;
  AIs[0].net = null;
  D = diffD(dname);
  dser.me = dser.bot = 0;
  BR.s = { L: 0, R: 0, ns: 0, nn: 0 };
  BR.rounds = 0;
  brainLoad();
  setArena(225);
  vgInit();
  AIs.forEach((c, i) => {
    if (i) {
      c.off = true;
      c.alive = false;
      c.g.visible = false;
      clearTrail(c);
    } else c.name = 'Claude';
  });
  $('lbb').style.display = 'none';
  $('k').textContent = '0 - 0';
  $('stk').textContent = '';
  document.querySelector('#kills small').firstChild.textContent = 'You vs Claude, first to 5';
  $('win').querySelector('p').textContent = 'Final score. A new match starts in a few seconds.';
  duelLook(true);
  claudeIntro();
  kcDuel(); /* 2.61: a new emblem and calling card for Claude, every duel */
}
/* AI difficulty: speed, look-ahead, chasing, boost use, reaction time. 2.71.5: Normal is a bit harder: it reads the board on about 2 moves
   in 3 (vor .65; it was 1 in 4), checks again twice as often (think .22; was .5) and leaves its line for a smaller gain (mg 32; was 60).
   Only the duel uses those three, so the arena's bots are unchanged. Against the test's scripted rider it wins about 77% of rounds
   (68% before; Hard 94%). */
const DIFFS = {
  easy: { sp: 0.85, look: 0.6, chase: 0.5, boostR: 0.6, react: 0.2, err: 0.1, lead: 0.45, learn: 0.3, vor: 0, think: 0.3, mg: 30 },
  normal: { sp: 1, look: 1, chase: 1, boostR: 1, react: 0.05, err: 0.02, lead: 0.75, learn: 0.7, vor: 0.65, think: 0.22, mg: 32 },
  hard: { sp: 1.04, look: 1.5, chase: 1.7, boostR: 1.6, react: 0.025, err: 0, lead: 1.05, learn: 1, vor: 1, think: 0.08, mg: 10 }
}; /* 2.64.4: Hard reads the board on every move (vor 1; it was 0.6, so 4 moves in 10 fell back on the simple chase and a rider could lead it into a dead end). In the strength harness it wins 90 to 95% of rounds against the scripted rider (78% before) and about 80% against the old Hard. */
/* 2.81: the duel's own settings, laid over DIFFS while you duel Claude (the arena's AI riders keep DIFFS). Normal Claude is the old
   Hard. Hard is the new brain (v2: cbBrain in js/45-claude-brain.js), set so a skilled human-style test rider wins about 35% of rounds
   (it won about 69% against the old Hard): it looks again every 0.08 s (react) but decides open-floor moves only about 4 times a
   second (think 0.25), races less hard for contested floor (cbRace 1.4; higher is weaker) and keeps racing riders who boost often
   (cbObF 0.25). A slower react made it crash into walls rather than play weaker. */
const DUELD = {
  normal: { sp: 1.04, look: 1.5, chase: 1.7, boostR: 1.6, react: 0.025, err: 0, lead: 1.05, learn: 1, vor: 1, think: 0.08, mg: 10 },
  hard: {
    sp: 1.04,
    look: 1.5,
    chase: 1.7,
    boostR: 1.6,
    react: 0.08,
    err: 0,
    lead: 1.05,
    learn: 1,
    vor: 1,
    think: 0.25,
    mg: 10,
    v2: 1,
    cbRace: 1.4,
    cbObF: 0.25
  }
};
const diffD = k => (duel && DUELD[k] ? Object.assign({}, DIFFS[k], DUELD[k]) : DIFFS[k]);
let dname = ld('gr-diff');
if (!DIFFS[dname]) dname = 'normal';
let D = DIFFS[dname];
/* 2.47: what each difficulty means (2.81: Normal is the old Hard, Hard the new brain), shown under the buttons for the one picked (and on each button as a hover title). Keep in step with DIFFS. */
const DINFO = {
  easy: 'Slower, reacts late and makes mistakes. Good for learning. Wins do not count toward the Claude rewards.',
  normal: 'A little faster than you, reads the whole arena and learns your habits. Wins count toward the Claude rewards.',
  hard: 'Plays like a skilled rider: sees tight gaps, cuts across your path, races you for open floor. Win for Claude Slayer and the Neural glow.'
};
function syncDiff() {
  document.querySelectorAll('.diff button').forEach(b => {
    const on = b.dataset.k === dname;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', on);
  });
  document.querySelectorAll('.dfi').forEach(e => {
    e.textContent = '';
    e.append(mkEl('b', '', dname[0].toUpperCase() + dname.slice(1) + ': '), document.createTextNode(DINFO[dname] || ''));
  });
}
function diffUI() {
  const w = document.createElement('div');
  w.className = 'diff ui';
  w.setAttribute('role', 'group');
  w.setAttribute('aria-label', 'AI difficulty');
  const l = document.createElement('span');
  l.textContent = 'AI difficulty';
  w.append(l);
  for (const k of Object.keys(DIFFS)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = k[0].toUpperCase() + k.slice(1);
    b.dataset.k = k;
    b.title = DINFO[k] || '';
    b.onclick = () => {
      dname = k;
      D = diffD(k);
      sv('gr-diff', k);
      syncDiff();
    };
    w.append(b);
  }
  return w;
}
$('duel').before(diffUI());
{
  const i = mkEl('p', 'dfi');
  i.id = 'duelCopy';
  i.setAttribute('aria-live', 'polite');
  $('duel').before(i);
  const info = $('duelInfo');
  info.onclick = () => info.setAttribute('aria-expanded', String(info.getAttribute('aria-expanded') !== 'true'));
}
syncDiff();
$('duel').onclick = () => {
  startDuel();
  $('go').onclick();
  duelReset();
};

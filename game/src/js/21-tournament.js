/* ===== tournament (2.9): three matches, the last-place rider is out after each of the first two, the host starts every match.
   The host's screen runs it and publishes the state in its presence (tn, tr, te, tz, tw, tp), so every screen shows the same thing and a rider who comes back picks it up again.
   The host's screen also counts the kills; like the leaderboard, each rider's own game reports them. ===== */
let TCDV = 10; /* seconds between the host pressing Start and the move, so a rider in the main arena gets a warning */
/* brackets, by the number of riders. Each match is [arena half-size, derezzes to win (0 = the final's target, which the host can change), riders who play the next match (0 = this is the final)].
   2 riders play one match, 3 play two, 4 play three (last place out each time), 5 play three with the bottom two out after match 2, so the final is head to head.
   6 to 8: last place is out after matches 1 and 2, and the rest play the final.
   9 or more (2.38, no rider limit any more): match 1 halves the field (at least 8 go through), match 2 leaves 6, and those 6 play the final,
   so even a very big tournament is three matches. TN_CAP is only a safety ceiling, the same as the server's PRIVATE_CAP. */
const TN_CAP = 64;
function tnBr(n) {
  if (n <= 2) return [[225, 0, 0]];
  if (n === 3)
    return [
      [320, 15, 2],
      [225, 0, 0]
    ];
  if (n === 4)
    return [
      [450, 30, 3],
      [320, 15, 2],
      [225, 0, 0]
    ];
  if (n === 5)
    return [
      [450, 30, 4],
      [320, 15, 2],
      [225, 0, 0]
    ];
  if (n <= 8)
    return [
      [450, 30, n - 1],
      [320, 15, n - 2],
      [225, 0, 0]
    ];
  return [
    [450, 30, Math.max(8, Math.ceil(n / 2))],
    [320, 15, 6],
    [225, 0, 0]
  ];
}
const tnOut = (b, left) =>
  b[2]
    ? Math.max(1, Math.min(left - b[2], left - 2))
    : 0; /* riders out at the end of a match that starts with `left` riders (a removed rider can change the numbers) */
const tnArena = h => (h >= 450 ? 'full arena' : h >= 320 ? 'smaller arena' : 'smallest arena');
function tnInfo(n, mi, k3) {
  const br = tnBr(n),
    M = br.length,
    i = Math.max(1, Math.min(M, mi)),
    b = br[i - 1];
  return { M, i, half: b[0], k: b[1] || k3, fin: !b[2], b };
}
function tnLines(n, k3) {
  let left = Math.max(2, n);
  return tnBr(left).map((b, i) => {
    const o = tnOut(b, left),
      s =
        i +
        1 +
        '. ' +
        left +
        ' riders, ' +
        tnArena(b[0]) +
        ', first to ' +
        (b[1] || k3) +
        '. ' +
        (o
          ? o === 1
            ? 'Last place is out.'
            : 'The bottom ' + o + ' are out.'
          : left === 2
            ? 'Head to head, winner takes all.'
            : 'Winner takes all.');
    left -= o;
    return s;
  });
}
let tnPK = '';
function myUid() {
  const me = lob.members.find(p => p.isMe && p.sameTab) || lob.members.find(p => p.isMe);
  return me ? me.by || me.peer || '' : '';
}
const tnUid = c => (c === P ? myUid() : c.by || c.peer || '');
/* 2.66: a guest (no account) in a tournament lobby watches: they are never in the bracket. 2.66.2: so does a rider without Discord linked (nd). */
const tnWatcher = p => !!(p && p.presence && (p.presence.gu || p.presence.nd));
/* 2.66.2: may I ride in a tournament (host one)? A guest gets the account screen, a rider without Discord is told to link it */
function tnMay() {
  if (acNeed('tour')) return false;
  if (dlMissing()) {
    lobMsg('Link your Discord to ride in tournaments: Friends, Link Discord. You can still watch.');
    return false;
  }
  return true;
}
function tnRoster() {
  return [...new Set(lob.members.filter(p => !tnWatcher(p)).map(p => p.by || p.peer))].filter(u => u && !(TS && TS.bench.has(u)));
}
const tnIn = u => !!TN && TN.r.includes(u) && !TN.e.includes(u);
const tnSpec = () => tnOn() && TN.st >= 1 && !tnIn(myUid());
const tnTxt = s => chatClean(typeof s === 'string' ? s : '').slice(0, 40);
const tnNm = (t, u) => {
  const z = t.z.find(x => x[0] === u);
  return z ? z[2] : 'a rider';
};
/* the host who typed the prize: me when I run the tournament, otherwise the lobby host */
let tnLastHost = null;
function tnHost() {
  if (TS) return { uid: myUid(), nm: clean(myName) || 'the host' };
  const m = lob.members.find(p => p.peer === lobHost());
  if (!m) return null;
  return (tnLastHost = { uid: m.by || m.peer || '', nm: clean(m.presence && m.presence.nm) || names.get(m.by) || '' || 'the host' });
}
const tnWid = t => (lob.code || '') + ':' + t.seq + ':' + t.w;
function tnRep(t) {
  if (!LIVE || !window.GR_LB || !GR_LB.win || !t || t.st !== 3 || !t.w || t.w !== myUid()) return;
  chAdd('tour', 1);
  GR_LB.win({ i: tnWid(t), p: t.p || '', q: t.q | 0, n: t.r.length });
}
function tnWin(t) {
  if (!t.p || !t.w) return;
  const me = myUid(),
    h = t.oh
      ? { uid: t.oh[0], nm: t.oh[1] }
      : tnHost(); /* 2.42: the rider who set the prize owes it, even if someone else finished hosting */
  if (!h || !h.uid || h.uid === t.w) return;
  const id = tnWid(t);
  if (t.w === me) {
    if (wngAdd(id, 'w', t.p, h.nm, t.v)) say('Added to your winnings: ' + t.p + (t.v > 0 ? ' (worth ' + t.v + ' credits)' : ''));
  } else if (h.uid === me) {
    const n = tnNm(t, t.w);
    if (wngAdd(id, 'o', t.p, n, t.v)) say('You owe ' + n + ': ' + t.p);
  }
}
function tnRead() {
  if (TS)
    return {
      st: TS.st,
      m: TS.m,
      seq: TS.seq,
      k3: TS.k3,
      r: TS.r,
      e: TS.e,
      z: TS.z,
      w: TS.w,
      p: TS.p,
      v: TS.v | 0,
      tk: TS.tk | 0,
      q: TS.q | 0,
      j: TS.j || [],
      l: TS.gl || [],
      ep: TS.ep | 0,
      oh: TS.oh || [myUid(), clean(myName) || 'the host']
    };
  const o = lob.r ? lob.members.find(p => p.peer === lobHost()) : null,
    pr = o && o.presence;
  if (!pr || !Array.isArray(pr.tn) || pr.tn.length < 4) return null;
  const a = pr.tn,
    ids = x => (Array.isArray(x) ? x.filter(s => typeof s === 'string' && s).slice(0, TN_CAP) : []),
    z = [],
    tz = Array.isArray(pr.tz) ? pr.tz : [];
  for (let i = 0; i + 2 < tz.length && z.length < TN_CAP; i += 3)
    z.push([String(tz[i]), Math.max(0, tz[i + 1] | 0), clean(tz[i + 2]) || 'Rider']);
  const tj = Array.isArray(pr.tj) ? pr.tj : [],
    j = [];
  for (let i = 0; i + 1 < tj.length && j.length < TN_CAP; i += 2)
    if (typeof tj[i] === 'string' && tj[i] && (tj[i + 1] | 0) > 0) j.push([tj[i], Math.min(1e6, tj[i + 1] | 0)]);
  return {
    st: Math.max(0, Math.min(3, a[0] | 0)),
    m: Math.max(0, Math.min(3, a[1] | 0)),
    seq: a[2] | 0,
    k3: Math.max(1, Math.min(30, a[3] | 0 || 10)),
    r: ids(pr.tr),
    e: ids(pr.te),
    z,
    w: typeof pr.tw === 'string' ? pr.tw : '',
    p: tnTxt(pr.tp),
    v: Math.max(0, Math.min(1000, pr.tv | 0)),
    tk: tkOk(pr.tt),
    q: Math.max(0, Math.min(12e6, pr.tq | 0)),
    j,
    l: ids(pr.tl),
    ep: a[4] | 0,
    oh: Array.isArray(pr.th) && typeof pr.th[0] === 'string' && pr.th[0] ? [pr.th[0], clean(pr.th[1]) || 'the host'] : null
  };
}
function tnPush() {
  if (!TS || !lob.r) return;
  const z = [];
  for (const x of TS.z) z.push(x[0], x[1], x[2]);
  const tj = [];
  for (const x of TS.j || []) tj.push(x[0], x[1]);
  lob.r
    .presence({
      tn: [TS.st, TS.m, TS.seq, TS.k3, TS.ep | 0],
      th: TS.oh || [myUid(), clean(myName) || 'the host'],
      tr: TS.r,
      te: TS.e,
      tz: z,
      tw: TS.w,
      tp: TS.p,
      tv: TS.v | 0,
      tt: TS.tk | 0,
      tq: TS.q | 0,
      tj,
      tl: TS.gl || [],
      ta: TS.ta | 0,
      cfg: [0, 1]
    })
    .catch(() => {});
}
function tnNew() {
  const k = +ld('gr-tk3');
  TS = {
    st: 0,
    ta: 0,
    m: 0,
    seq: 0,
    k3: [5, 10, 15, 20].includes(k) ? k : 10,
    r: [],
    e: [],
    z: [],
    w: '',
    p: tnTxt(ld('gr-tprize') || ''),
    v: Math.max(0, Math.min(1000, +ld('gr-tval') | 0)),
    tk: tkOk(+ld('gr-ttk')),
    q: 0,
    j: [],
    bench: new Set(),
    kills: {},
    reach: {},
    names: {},
    gl: [] /* 2.42: riders who left during this match (gone longer than tnGoneMs); published as tl */,
    gt: {} /* when each missing rider was first missed (performance.now), host only */,
    grace: 0
  };
  TN = tnRead();
  tnPush();
}
function tnReset() {
  TN = null;
  TS = null;
  tnSeq = -1;
  tnHold = false;
  tnMiss = 0;
  tnPK = '';
  WIN = 30;
  const p = $('tnp');
  if (p) p.style.display = 'none';
  if (LB0 !== null) {
    $('lb').querySelector('p').textContent = LB0;
    LB0 = null;
  }
}
/* the host presses Start: the roster is whoever is in the queue and not benched */
function tnStart() {
  if (!TS || TS.st !== 0 || !lob.r || lob.started) return;
  const ids = tnRoster();
  if (ids.length < 2) {
    lobMsg(
      lob.members.some(tnWatcher)
        ? 'You need at least 2 riders with an account and Discord linked to start. The others watch.'
        : 'You need at least 2 riders to start.'
    );
    return;
  }
  TS.r = ids.slice(0, TN_CAP); /* 2.41.2: was 12, so a 13th rider in the lobby only got to watch */
  const cs = crSnap(TS.r);
  TS.j = cs.j;
  TS.q = cs.q;
  TS.e = [];
  TS.z = [];
  TS.w = '';
  TS.m = 1;
  TS.st = 1;
  TS.seq = (TS.seq + 1) % 1000;
  TS.grace = 0;
  TS.kills = {};
  TS.reach = {};
  TS.gl = [];
  TS.gt = {};
  TN = tnRead();
  tnPush();
  startMatch(TCDV);
}
/* the host presses Announce in Discord: only now does the relay post the lobby (prize and join code) to the Discord channel */
function tnAnnounce() {
  if (!TS || TS.st !== 0 || TS.ta || !lob.r) return;
  TS.ta = 1;
  tnPush();
  renderLobby();
  say('Announced in Discord');
}
function tnNext() {
  if (!TS || TS.st !== 2) return;
  TS.m++;
  TS.st = 1;
  TS.seq = (TS.seq + 1) % 1000;
  TS.grace = now + 4;
  TS.kills = {};
  TS.reach = {};
  TS.gl = [];
  TS.gt = {};
  tnPush();
  tourSync();
}
function tnDQ(u) {
  if (!TS || TS.st !== 2 || !TS.r.includes(u) || TS.e.includes(u) || u === myUid()) return;
  const left = TS.r.filter(x => !TS.e.includes(x)).length,
    nx = tnInfo(TS.r.length, TS.m + 1, TS.k3);
  if (left <= (nx.fin ? 2 : 3)) return;
  TS.e.push(u);
  tnPush();
  tourSync();
}
/* every frame on the host's screen: count the kills and end the match when somebody reaches the target */
function tnTable() {
  const out = [],
    me = myUid();
  for (const u of TS.r) {
    if (TS.e.includes(u)) continue;
    let k = TS.kills[u] || 0,
      n = TS.names[u] || 'Rider';
    if (u === me) {
      k = P.score;
      n = myName || 'Rider';
    } else {
      const c = [...remotes.values()].find(x => tnUid(x) === u);
      if (c) {
        k = c.kills | 0;
        n = c.nm || n;
      }
    }
    TS.names[u] = n;
    out.push({ u, k, n });
  }
  return out;
}
/* 2.42: riders who left. A rider in this match who has been missing from the room for tnGoneMs is marked as left (TS.gl): at the end of the
   match they rank below everyone, so they are the ones who go out. If one rider or none is still there, the tournament ends: a walkover.
   Returns true when it ended the tournament. Host only, every frame of a match. */
const tnGoneMs = () => +window.GR_TN_GONE || 30000;
function tnGone() {
  const t = performance.now(),
    me = myUid(),
    here = new Set(lob.members.map(p => p.by || p.peer));
  let ch = false;
  for (const u of TS.r) {
    if (TS.e.includes(u) || TS.gl.includes(u) || u === me) continue;
    if (here.has(u)) delete TS.gt[u];
    else if (!TS.gt[u]) TS.gt[u] = t;
    else if (t - TS.gt[u] > tnGoneMs()) {
      TS.gl.push(u);
      ch = true;
    }
  }
  if (!ch) return false;
  const still = TS.r.filter(u => !TS.e.includes(u) && !TS.gl.includes(u));
  if (still.length <= 1) {
    const T = tnTable();
    T.sort((a, b) => (still.includes(b.u) ? 1 : 0) - (still.includes(a.u) ? 1 : 0) || b.k - a.k);
    TS.z = T.map(x => [x.u, x.k, x.n]);
    TS.w = T.length ? T[0].u : '';
    TS.st = 3;
    TS.seq = (TS.seq + 1) % 1000;
    tnPush();
    tourSync();
    return true;
  }
  tnPush();
  return false;
}
function tnFinish(T) {
  const gl = TS.gl || [],
    lf = u => (gl.includes(u) ? 1 : 0);
  T.sort(
    (a, b) => lf(a.u) - lf(b.u) || b.k - a.k || (TS.reach[a.u] || 0) - (TS.reach[b.u] || 0) || (a.u < b.u ? -1 : 1)
  ); /* riders who left last (2.42), then more kills first; on a tie, whoever got there first */
  TS.z = T.map(x => [x.u, x.k, x.n]);
  const inf = tnInfo(TS.r.length, TS.m, TS.k3);
  if (!inf.fin) {
    const out = Math.max(
      tnOut(inf.b, T.length),
      T.filter(x => lf(x.u)).length
    ); /* everyone who left goes out, even past the usual number */
    for (const x of T.slice(T.length - out)) TS.e.push(x.u);
    TS.st = 2;
  } else {
    TS.w = T[0].u;
    TS.st = 3;
  }
  TS.seq = (TS.seq + 1) % 1000;
  tnPush();
  tourSync();
}
function tnStep() {
  if (!TS || !run || !lob.r || !lob.started) return;
  if (performance.now() - tnHb > 2000) {
    tnHb = performance.now();
    tnPush();
  }
  if (TS.st !== 1) return;
  if (tnGone()) return;
  if (now < TS.grace) return;
  const T = tnTable();
  for (const x of T)
    if (TS.kills[x.u] !== x.k) {
      TS.kills[x.u] = x.k;
      TS.reach[x.u] = now;
    }
  if (T.length && T.some(x => x.k >= WIN)) tnFinish(T);
}
/* every frame on every screen: riders who are out, and everybody between matches, only watch */
function tnTick() {
  tqUi();
  if (!tnOn() || TN.st < 1 || !run) return;
  const sp = tnSpec();
  if (tnHold || sp) {
    P.t = 1e9;
    if (P.alive) {
      P.alive = false;
      P.g.visible = false;
    }
  }
  if (sp && TN.st === 1 && !specOn && !tnHold && !menuOpen && specList().length) specStart();
}
/* the state the host published reaches this screen */
/* while the host waits in the lobby, the roster it publishes is the queue without the benched riders, so every screen can show who is in */
function tnPlan() {
  if (!TS || TS.st !== 0) return;
  const r = [...new Set(lob.members.map(p => p.by || p.peer).filter(u => u && !TS.bench.has(u)))].slice(0, TN_CAP);
  if (r.join() !== TS.r.join()) {
    TS.r = r;
    tnPush();
  }
}
function tourSync() {
  tnPlan();
  tqUi();
  const t = tnRead(),
    had = TN;
  if (!t) {
    if (had && had.st >= 1 && run && lob.started) {
      if (had.st === 3) return;
      if (!tnMiss) tnMiss = performance.now();
      else {
        const gone = performance.now() - tnMiss;
        if (gone > tnTakeMs() && tnHeir(had) === myUid()) {
          tnMiss = 0;
          tnTakeover(had);
        } else if (gone > tnTakeMs() + 20000) {
          tnMiss = 0;
          tnAbort('The host left, so the tournament is over.');
        }
      }
    } else {
      tnMiss = 0;
      TN = null;
    }
    return;
  }
  tnMiss = 0;
  if (TS && tnYield()) return tourSync();
  TN = t;
  if (t.st >= 1) crSeen(t);
  if (!run || !lob.started) return;
  if (t.seq !== tnSeq) {
    tnSeq = t.seq;
    if (t.st === 1) tnMatchStart(t);
    else if (t.st === 2 || t.st === 3) tnEnd(t);
  } else if (tnHold && t.st >= 2) tnPanel(false);
}
/* 2.42: the host left in the middle of a tournament. Every screen holds the last state the host published (TN), so after tnTakeMs one rider takes
   over from it: the first rider of the roster still in the room (every screen picks the same one). The generation (tn[4]) goes up, so if the
   old host comes back it sees a newer host and steps down (tnYield). The rider who set the prize is still the one who owes it (oh). */
const tnTakeMs = () => +window.GR_TN_TAKE || 6000;
function tnHeir(had) {
  const here = new Set(lob.members.map(p => p.by || p.peer));
  return had.r.filter(u => here.has(u) && !(had.l || []).includes(u)).sort()[0] || '';
}
function tnTakeover(had) {
  const names = {};
  for (const x of had.z) names[x[0]] = x[2];
  TS = {
    st: had.st,
    ta: 1,
    m: had.m,
    seq: had.seq,
    k3: had.k3,
    r: had.r.slice(),
    e: had.e.slice(),
    z: had.z.map(x => x.slice()),
    w: had.w,
    p: had.p,
    v: had.v | 0,
    tk: had.tk | 0,
    q: had.q | 0,
    j: (had.j || []).map(x => x.slice()),
    bench: new Set(),
    kills: {},
    reach: {},
    names,
    gl: (had.l || []).slice(),
    gt: {},
    grace: 0,
    ep: (had.ep | 0) + 1,
    oh: had.oh || (tnLastHost ? [tnLastHost.uid, tnLastHost.nm] : null)
  };
  if (lob.r) lob.r.presence({ hs: 1 }).catch(() => {});
  tnPush();
  TN = tnRead();
  say('The host left. You are running the tournament now.');
  if (TN.st === 2) tnPanel(true);
}
/* a host that sees a newer host (a higher generation, or the same one and a lower peer id) steps down and rides on as a normal rider */
function tnYield() {
  if (!TS || !lob.r || TS.st < 1) return false;
  const mine = (lob.members.find(p => p.isMe) || {}).peer || myPeer;
  for (const p of lob.members) {
    if (p.peer === mine || !p.presence || !p.presence.hs) continue;
    const e = lobEp(p);
    if (e > (TS.ep | 0) || (e === (TS.ep | 0) && p.peer < mine)) {
      TS = null;
      lob.r.presence({ hs: 0 }).catch(() => {});
      say('Another rider is running the tournament now.');
      return true;
    }
  }
  return false;
}
function tnAbort(msg) {
  crRefund();
  toMenu();
  setTimeout(() => say(msg), 400);
}
function tnMatchStart(t) {
  const inf = tnInfo(t.r.length, t.m, t.k3),
    mi = inf.i,
    M = inf.M,
    o = tnOut(inf.b, t.r.filter(x => !t.e.includes(x)).length),
    tip = o ? (o === 1 ? 'Last place is out at the end' : 'The bottom ' + o + ' are out at the end') : 'Winner takes all';
  WIN = inf.k;
  clearTimeout(winT);
  over = false;
  tnHold = false;
  tnPK = '';
  $('tnp').style.display = 'none';
  $('win').style.display = 'none';
  showLB(false);
  if (HALF !== inf.half) setArena(inf.half);
  itemReset();
  if (TS) {
    TS.grace = now + 4;
    TS.kills = {};
    TS.reach = {};
  }
  P.score = 0;
  P.streak = 0;
  shield = false;
  P.e = 1;
  $('k').textContent = 0;
  hudS = '';
  pkKey = '';
  rdKey = '';
  specOn = false;
  specKey = '';
  document.querySelector('#kills small').firstChild.textContent = 'Match ' + mi + ' of ' + M + ', first to ' + WIN;
  const lp = $('lb').querySelector('p');
  if (LB0 === null) LB0 = lp.textContent;
  lp.textContent =
    'Tournament, match ' +
    mi +
    ' of ' +
    M +
    '. First to ' +
    WIN +
    ' derezzes. ' +
    (o
      ? o === 1
        ? 'The rider in last place at the end is out.'
        : 'The bottom ' + o + ' riders at the end are out.'
      : 'Winner takes all.');
  if (tnIn(myUid())) {
    spawn(P, true);
    invT = Math.max(invT, now + 3);
    banner('Match ' + mi + ' of ' + M + ', first to ' + WIN);
    say(tip);
  } else {
    clearTrail(P);
    P.alive = false;
    P.g.visible = false;
    P.t = 1e9;
    say('You are watching match ' + mi + ' of ' + M);
  }
}
/* tournament XP (2.14.1): a win is worth 3x a round win with 2 riders, 4x with 3 or 4, 5x with 5 or more; every rider who survives a cut gets 2x (3x with 5 or more). Paid once per result, even after a reload. */
const tnWinXp = n => XPV.round * (n >= 5 ? 5 : n >= 3 ? 4 : 3),
  tnAdvXp = n => XPV.round * (n >= 5 ? 3 : 2);
function tnXp(t, kind, n, why) {
  const key = (lob.code || '') + ':' + t.seq + ':' + kind;
  if (ld('gr-txp') === key) return;
  sv('gr-txp', key);
  xpAdd(n, why);
}
function tnEnd(t) {
  tnHold = true;
  itemReset();
  specOn = false;
  specKey = '';
  P.alive = false;
  P.g.visible = false;
  P.t = 1e9;
  clearTrail(P);
  showLB(false);
  hudS = '';
  const u = myUid(),
    fin = t.st === 3,
    top = t.z[0] && t.z[0][0],
    last = t.z.length ? t.z[t.z.length - 1][0] : '';
  SND.play(fin ? (t.w === u ? 'win' : 'lose') : u === top ? 'win' : t.e.includes(u) ? 'lose' : 'ding');
  if (fin && t.w === u) tnXp(t, 'w', tnWinXp(t.r.length), 'tournament win');
  else if (!fin && t.r.includes(u) && !t.e.includes(u)) tnXp(t, 'a', tnAdvXp(t.r.length), 'advanced');
  if (fin) {
    tnWin(t);
    crFinal(t);
    tnRep(t);
    champSoon(); /* the crown moves to this winner once the site has the win */
    dlyFinal(t); /* 2.72: the Daily Tournament's casino coins */
  }
  if (fin) {
    const f = $('flash');
    if (f) {
      f.style.setProperty('--fc', '#ffd23f');
      f.className = '';
      void f.offsetWidth;
      f.className = 'show god';
    }
  }
  tnPanel(true);
}
function tnPanel(force) {
  const E = $('tnp'),
    t = TN;
  if (!t || !tnHold || t.st < 2) return;
  const key = JSON.stringify([t.st, t.m, t.seq, t.e, t.r, t.w, t.z, t.p, t.q, CR.b]);
  if (!force && key === tnPK && E.style.display === 'block') return;
  tnPK = key;
  E.textContent = '';
  E.style.display = 'block';
  const inf = tnInfo(t.r.length, t.m, t.k3),
    fin = t.st === 3,
    mi = t.m,
    M = inf.M,
    me = myUid(),
    den = inf.k,
    left = t.r.filter(x => !t.e.includes(x)),
    outs = t.z.filter(x => t.e.includes(x[0]));
  E.append(
    mkEl(
      'h2',
      '',
      fin ? (t.w === me ? 'You win the tournament' : tnNm(t, t.w) + ' wins the tournament') : 'Match ' + mi + ' of ' + M + ' is over'
    )
  );
  if (fin && t.q > 0)
    E.append(
      mkEl(
        'p',
        'prz',
        'Prize pool: ' + t.q + ' credits' + (t.w === me ? '. It is yours, added to your balance.' : ', won by ' + tnNm(t, t.w))
      )
    );
  if (fin && t.tk > 0)
    E.append(
      mkEl(
        'p',
        'prz tkp',
        'Token prize: ' + tkFmt(t.tk) + ' tokens' + (t.w === me ? '. Added to your balance.' : ', won by ' + tnNm(t, t.w))
      )
    );
  if (fin && t.p) {
    E.append(mkEl('p', 'prz', 'Prize: ' + t.p + (t.v > 0 ? ' (worth ' + t.v + ' credits)' : '')));
    const wi = WNG.l.find(x => x.i === tnWid(t));
    if (wi)
      E.append(mkEl('p', 'nx', wi.k === 'w' ? 'Added to your Winnings (Progress menu).' : 'Added to your Winnings as something you owe.'));
  }
  if (fin && DLY.msg[lob.code]) E.append(mkEl('p', 'prz', DLY.msg[lob.code]));
  E.append(mkEl('p', '', fin ? 'Final match standings' : 'Standings'));
  const rs = t.z.map(x => ({
      n: x[2] + (x[0] === me ? ' (you)' : '') + ((t.l || []).includes(x[0]) ? ' - left' : t.e.includes(x[0]) ? ' - out' : ''),
      k: x[1],
      me: x[0] === me ? 1 : 0,
      s: 0
    })),
    box = mkEl('div');
  fillRows(box, rs, den);
  E.append(box);
  if (!fin) {
    const nx = mi + 1,
      ni = tnInfo(t.r.length, nx, t.k3),
      no = tnOut(ni.b, left.length);
    E.append(
      mkEl(
        'p',
        '',
        outs.map(x => x[2]).join(' and ') + (outs.length === 1 ? ' is out. ' : ' are out. ') + left.length + ' riders are left.'
      )
    );
    E.append(
      mkEl(
        'p',
        '',
        'Next: match ' +
          nx +
          ' of ' +
          M +
          ', ' +
          tnArena(ni.half) +
          ', first to ' +
          ni.k +
          (ni.fin ? '. Winner takes all.' : no === 1 ? '. Last place is out.' : '. The bottom ' + no + ' are out.')
      )
    );
    if (!left.includes(me)) E.append(mkEl('p', '', 'You are out. You can keep watching.'));
  }
  const act = mkEl('div', 'lrow');
  if (TS && !fin) act.append(btn('Start match ' + (mi + 1), tnNext, 'lbtn go'));
  else if (!fin) act.append(mkEl('span', '', 'Waiting for the host to start match ' + (mi + 1)));
  if (fin) act.append(btn('Back to menu', toMenu, 'lbtn go'));
  if (fin || !left.includes(me)) act.append(btn('Back to the main arena', toMain, 'lbtn'));
  E.append(act);
  if (TS && !fin && left.length > (tnInfo(t.r.length, mi + 1, t.k3).fin ? 2 : 3)) {
    E.append(mkEl('p', '', 'Remove a rider, for example one who left or cheated'));
    const w = mkEl('div', 'lrow');
    for (const u of left) if (u !== me) w.append(btn(tnNm(t, u), () => tnDQ(u), 'lbtn sm'));
    E.append(w);
  }
}
/* the lobby, in tournament form */
const crNm = u => {
  const m = lob.members.find(p => (p.by || p.peer) === u);
  return clean(m && m.presence && m.presence.nm) || ((TN && TN.z.find(x => x[0] === u)) || [])[2] || nmOf(u) || 'Rider';
};
function tnStat(p) {
  const u = p.by || p.peer;
  if (tnWatcher(p) && !(TN && TN.r.includes(u)))
    return TN && TN.st >= 1 ? 'watching' : p.presence.gu ? 'guest, watches' : 'no Discord, watches';
  if (TN && TN.st >= 1) return TN.e.includes(u) ? 'out' : TN.r.includes(u) ? 'in' : 'watching';
  return TN && TN.r.includes(u) ? 'queued' : 'benched';
}
/* 2.49: a token prize the host adds, 1.0 to 28.0 tokens (in tenths, 10 to 280; 0 = none). The winner gets it on top of the pool. */
const tkOk = v => {
  v = Math.round(+v || 0);
  return v >= 10 ? Math.min(280, v) : 0;
};
function tnLobbyBox(L, imHost, riding) {
  const t = TN,
    n = tnRoster().length;
  if (acGuestNow() && (!t || t.st === 0)) {
    /* 2.66 */
    const w = mkEl('div', 'chlk');
    w.append(
      mkEl('b', '', 'You will watch this one'),
      mkEl('span', '', 'Tournaments are for riders with an account, and you are riding as a guest. Save your rider to be in the bracket.'),
      btn('Save your rider', () => acNeed('tour'), 'lbtn sm go')
    );
    L.append(w);
  } else if (dlMissing() && (!t || t.st === 0)) {
    /* 2.66.2 */
    const w = mkEl('div', 'chlk');
    w.append(
      mkEl('b', '', 'You will watch this one'),
      mkEl('span', '', 'Riding in a tournament needs your Discord linked. Link it to be in the bracket.'),
      btn('Link Discord', () => acctGo(true), 'lbtn sm go')
    );
    L.append(w);
  }
  L.append(mkEl('h2', 'sub', 'Prize'));
  if (imHost && TS && TS.st === 0) {
    const inp = mkEl('input');
    inp.maxLength = 40;
    inp.placeholder = 'Prize for the winner';
    inp.value = TS.p;
    inp.setAttribute('aria-label', 'Prize');
    inp.addEventListener('keydown', e => e.stopPropagation());
    inp.addEventListener('keyup', e => e.stopPropagation());
    inp.oninput = () => {
      TS.p = tnTxt(inp.value);
      sv('gr-tprize', TS.p);
      clearTimeout(tnPT);
      tnPT = setTimeout(tnPush, 300);
    };
    L.append(inp);
    L.append(mkEl('p', 'nx', 'The winner gets it added to their Winnings. You get a reminder that you owe it.'));
  } else L.append(mkEl('p', '', t && t.p ? t.p : 'No prize set'));
  L.append(mkEl('h2', 'sub', 'Prize pool'));
  if (imHost && TS && TS.st === 0) {
    const vi = mkEl('input');
    vi.type = 'number';
    vi.min = '0';
    vi.max = '1000';
    vi.step = '1';
    vi.value = TS.v || '';
    vi.placeholder = '0';
    vi.setAttribute('aria-label', 'What the prize is worth in credits');
    vi.addEventListener('keydown', e => e.stopPropagation());
    vi.addEventListener('keyup', e => e.stopPropagation());
    vi.oninput = () => {
      TS.v = Math.max(0, Math.min(1000, Math.floor(+vi.value) || 0));
      sv('gr-tval', String(TS.v));
      clearTimeout(tnPT);
      tnPT = setTimeout(tnPush, 300);
    };
    const vr = mkEl('div', 'pool');
    vr.append(mkEl('span', '', 'Prize is worth'), vi, mkEl('span', '', 'credits'));
    L.append(vr, mkEl('p', 'nx', 'The winner can cash the prize in for this many credits. At 0 it cannot be cashed in.'));
  } else if (t && t.v > 0) L.append(mkEl('p', '', 'The winner can cash the prize in for ' + t.v + ' credits.'));
  if (imHost && TS && TS.st === 0) {
    const ti = mkEl('input');
    ti.type = 'number';
    ti.min = '0';
    ti.max = '28';
    ti.step = '0.1';
    ti.value = TS.tk ? tkFmt(TS.tk) : '';
    ti.placeholder = '0.0';
    ti.setAttribute('aria-label', 'Token prize, 1.0 to 28.0');
    ti.addEventListener('keydown', e => e.stopPropagation());
    ti.addEventListener('keyup', e => e.stopPropagation());
    ti.oninput = () => {
      TS.tk = tkOk((+ti.value || 0) * 10);
      sv('gr-ttk', String(TS.tk));
      clearTimeout(tnPT);
      tnPT = setTimeout(tnPush, 300);
    };
    ti.onchange = () => (ti.value = TS.tk ? tkFmt(TS.tk) : '');
    const tr = mkEl('div', 'pool');
    tr.append(mkEl('span', '', 'Token prize'), ti, mkEl('span', '', 'tokens'));
    L.append(tr, mkEl('p', 'nx', 'Optional: 1.0 to 28.0 tokens for the winner, on top of the prize pool. Leave it empty for none.'));
  } else if (t && t.tk > 0) L.append(mkEl('p', 'prz tkp', 'The winner also gets ' + tkFmt(t.tk) + ' tokens'));
  const pl = crList(),
    pt = t && t.st >= 1 ? t.q : pl.reduce((s, x) => s + x[1], 0);
  L.append(mkEl('p', 'prz', pt + ' credits in the pool' + (pl.length ? '' : '. Nobody has added any yet.')));
  pl.forEach(x => L.append(mkEl('p', '', crNm(x[0]) + ': ' + x[1])));
  if (crOpen()) {
    const mi = crMine(),
      row = mkEl('div', 'pool');
    if (CR.b > 0) {
      const pi = mkEl('input');
      pi.type = 'number';
      pi.min = '1';
      pi.max = String(CR.b);
      pi.step = '1';
      pi.placeholder = 'Credits';
      pi.setAttribute('aria-label', 'Credits to add to the pool');
      pi.addEventListener('keydown', e => {
        e.stopPropagation();
        if (e.key === 'Enter') go();
      });
      pi.addEventListener('keyup', e => e.stopPropagation());
      const go = () => {
        const n = Math.floor(+pi.value);
        if (!(n >= 1) || n > CR.b) {
          say('Enter 1 to ' + CR.b + ' credits');
          return;
        }
        crPledge(n);
      };
      row.append(mkEl('span', '', 'You have ' + CR.b), pi, btn('Add to the pool', go, 'lbtn sm'));
    } else row.append(mkEl('span', '', 'You have no credits. Win a tournament or cash in a prize to earn some.'));
    if (mi > 0) row.append(btn('Take back ' + mi, crTake, 'lbtn sm'));
    L.append(
      row,
      mkEl(
        'p',
        'nx',
        'Everyone in the tournament can add credits, the host too. The winner takes the whole pool. You can take yours back until the host presses Start; after that, leaving keeps your credits in the pool.'
      )
    );
  } else if (t && t.st >= 1) L.append(mkEl('p', 'nx', 'The pool is locked. The winner takes it all.'));
  const k3 = t ? t.k3 : 10;
  L.append(mkEl('h2', 'sub', 'Bracket for ' + Math.max(2, n) + ' riders'));
  tnLines(n, k3).forEach(x => L.append(mkEl('p', '', x)));
  if (imHost && TS && TS.st === 0)
    L.append(
      mkEl('p', '', 'Derezzes to win the final'),
      seg(
        'Derezzes to win the final',
        [
          ['5', 5],
          ['10', 10],
          ['15', 15],
          ['20', 20]
        ],
        TS.k3,
        v => {
          TS.k3 = v;
          sv('gr-tk3', String(v));
          tnPush();
          tourSync();
          renderLobby();
        }
      )
    );
  L.append(
    mkEl('p', '', 'Item boxes and bots are off. You need at least 2 riders to start, and the bracket changes with the number of riders.')
  );
  if (LIVE && imHost && TS && TS.st === 0)
    L.append(
      mkEl(
        'p',
        'nx',
        TS.ta
          ? 'Announced in Discord with the prize and your join code.'
          : 'Nothing is posted to Discord while you set this up. Set the prize, then press Announce in Discord so riders can join, or Start tournament to post that it is underway.'
      )
    );
  const act = mkEl('div', 'lrow'),
    cd = tcdAt > performance.now();
  if (cd) act.append(mkEl('span', '', 'Starting in ' + Math.max(1, Math.ceil((tcdAt - performance.now()) / 1000)) + ' seconds'));
  else if (TS && TS.st === 0) {
    if (LIVE) {
      const an = btn(TS.ta ? 'Announced in Discord' : 'Announce in Discord', tnAnnounce, 'lbtn');
      an.id = 'tnann';
      an.disabled = !!TS.ta;
      act.append(an);
    }
    const go = btn('Start tournament (' + n + (n === 1 ? ' rider)' : ' riders)'), tnStart, 'lbtn go');
    go.disabled = n < 2;
    act.append(go);
    if (n < 2) act.append(mkEl('span', '', 'Needs ' + (2 - n) + ' more'));
  } else if (riding || (t && t.st >= 1))
    act.append(btn(t && tnIn(myUid()) ? 'Rejoin the tournament' : 'Watch the tournament', beginLobbyGame, 'lbtn go'));
  else act.append(mkEl('span', '', 'Waiting for the host to start the tournament'));
  if (!cd && !run && !lob.started && (!t || t.st === 0))
    act.append(
      btn(
        'Ride the main arena while you wait',
        () => {
          $('lobby').style.display = 'none';
          $('go').onclick();
        },
        'lbtn'
      )
    );
  L.append(act);
}
setInterval(() => {
  if (TS && lob.r && !lob.started) tnPush();
}, 4000); /* while the host waits in the lobby, so a rider who joins or a relay that restarted gets the state again */
function tqOpen() {
  if (!lob.r && acNeed('tour', tqOpen))
    return; /* 2.66: guests make an account first (a guest already in a lobby can still go back to it) */
  if (!lob.r) lobTour = true;
  showSet(false);
  $('lobby').style.display = 'block';
  renderLobby();
  if (typeof tsLoad === 'function') tsLoad();
}
$('tnm').onclick = $('tqb').onclick = tqOpen;

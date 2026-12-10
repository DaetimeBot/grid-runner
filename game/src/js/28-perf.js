/* ===== how the game runs for players (2.39): frame times and ping while riding, sent to /perf now and then =====
   While a ride is on (and the tab is visible) every frame's length goes into a small histogram, and the ping is sampled once a second.
   After 2 minutes of riding (or when the page closes with at least 30 s) one short summary is sent: average frames per second, the
   slow-frame share, the 99th-percentile frame, ping and how much it varies, phone or computer, the graphics setting and the room kind.
   No name, no id. At most 15 summaries per page load. Live site only. The /perf page (src/perf.js) shows the totals. */
const PERF_MS = +window.GR_PERF_MS || 120000 /* tests set it short */,
  PERF_MIN = +window.GR_PERF_MIN || 30000,
  PERF_MAX = 15;
const PERF = {
  h: new Uint16Array(251),
  n: 0,
  ms: 0,
  slow: 0,
  pg: [],
  jit: 0,
  pgT: 0,
  sent: 0,
  k: {},
  total: 0
}; /* total: ms ridden on this page */
function perfReset() {
  PERF.h.fill(0);
  PERF.n = 0;
  PERF.ms = 0;
  PERF.slow = 0;
  PERF.pg.length = 0;
  PERF.jit = 0;
  PERF.k = {};
}
/* the room this frame belongs to: arena, private match, tournament, duel against Claude, or offline practice */
function perfKind() {
  if (duel) return 'duel';
  try {
    if (tnOn()) return 'tour';
  } catch (e) {}
  const r = curRoom();
  return r.startsWith('main') ? 'arena' : r.startsWith('lb-') ? 'private' : 'solo';
}
/* one frame of a ride: fms is the time since the last drawn frame, in ms */
function perfFrame(fms, t) {
  if (!LIVE || document.hidden || !(fms > 0) || fms > 250) return; /* a frame over 250 ms is a hidden tab or a pause, not play */
  PERF.h[Math.round(fms)]++;
  PERF.n++;
  PERF.ms += fms;
  PERF.total += fms;
  if (fms > 33.4) PERF.slow++; /* slower than 30 frames a second: a visible hitch */
  const k = perfKind();
  PERF.k[k] = (PERF.k[k] || 0) + fms;
  /* 2.40: the same counts for this ride alone, for the after-round question and bug reports (a gap of 3 s starts a new ride) */
  if (t - RIDE.lastT > 3000) Object.assign(RIDE, { n: 0, ms: 0, slow: 0, pg: [], jit: 0 });
  RIDE.lastT = t;
  RIDE.n++;
  RIDE.ms += fms;
  if (fms > 33.4) RIDE.slow++;
  if (t - PERF.pgT >= 1000) {
    PERF.pgT = t;
    if (room && room.rtt > 0 && PERF.pg.length < 600) {
      PERF.pg.push(Math.round(room.rtt));
      PERF.jit += room.jit || 0;
    }
    if (room && room.rtt > 0 && RIDE.pg.length < 600) {
      RIDE.pg.push(Math.round(room.rtt));
      RIDE.jit += room.jit || 0;
    }
  }
  if (PERF.ms >= PERF_MS) perfSend();
}
const RIDE = { n: 0, ms: 0, slow: 0, pg: [], jit: 0, lastT: -1e9 };
/* how this ride (or the last one) ran: frames per second, slow-frame share (%), ping and how much it varies, seconds */
function perfRide() {
  const pg = RIDE.pg.slice().sort((x, y) => x - y);
  return {
    f: RIDE.ms ? Math.round((RIDE.n * 1000) / RIDE.ms) : 0,
    s: RIDE.n ? Math.round((RIDE.slow * 1000) / RIDE.n) / 10 : 0,
    p: pg.length ? pg[Math.floor(pg.length / 2)] : 0,
    j: pg.length ? Math.round(RIDE.jit / pg.length) : 0,
    sec: Math.round(RIDE.ms / 1000)
  };
}
function perfSend() {
  itStatSend(); /* 2.70: the item counts go with it (js/12-items.js) */
  if (!LIVE || PERF.ms < PERF_MIN || PERF.sent >= PERF_MAX) return perfReset();
  let a = 0,
    p99 = 250;
  const cut = PERF.n * 0.99;
  for (let i = 0; i <= 250; i++) {
    a += PERF.h[i];
    if (a >= cut) {
      p99 = i;
      break;
    }
  }
  const pg = PERF.pg.slice().sort((x, y) => x - y),
    kinds = Object.entries(PERF.k).sort((x, y) => y[1] - x[1]);
  const rec = {
    v: VER,
    d: perfDev(),
    q: GFX.q,
    pr: Math.round(prFor() * 10) / 10,
    cap: GFX.cap | 0,
    rd: rfDrop && !rfChk ? 1 : 0 /* 2.71.8: the floor reflection was switched off for a slow phone (not just being tried) */,
    f: Math.round((PERF.n * 1000) / PERF.ms),
    s: Math.round((PERF.slow * 1000) / PERF.n) / 10,
    w: p99,
    p: pg.length ? pg[Math.floor(pg.length / 2)] : 0,
    j: pg.length ? Math.round(PERF.jit / pg.length) : 0,
    n: remotes.size + 1,
    k: kinds.length ? kinds[0][0] : 'solo',
    sec: Math.round(PERF.ms / 1000)
  };
  perfReset();
  PERF.sent++;
  try {
    const body = JSON.stringify(rec);
    if (!(navigator.sendBeacon && navigator.sendBeacon('/perf', body)))
      fetch('/perf', { method: 'POST', body, keepalive: true, headers: { 'Content-Type': 'text/plain' } }).catch(() => {});
  } catch (e) {}
}
/* 2.71.7: which kind of device, so the /perf page shows iPhones (and iPads) and Android phones apart; before, both were 'phone' */
function perfDev() {
  if (!IS_MOBILE) return 'computer';
  const u = navigator.userAgent || '';
  if (/iPhone|iPad|iPod/i.test(u) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'ios';
  return /Android/i.test(u) ? 'android' : 'phone';
}
/* closing or leaving the page: send what there is, if it is at least 30 s of riding */
addEventListener('pagehide', () => perfSend());
document.addEventListener('visibilitychange', () => {
  if (document.hidden) perfSend();
});

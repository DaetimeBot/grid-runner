/* How the game runs for players (2.39). While riding, the page (game/src/js/28-perf.js) sends a short summary every 2 minutes:
   frames per second, the share of slow frames (over 33 ms), the 99th-percentile frame, ping and how much it varies, the kind of device
   (computer, or since 2.71.7 ios or android; phone for other phones and every phone before 2.71.7),
   the graphics setting, the room kind and how many riders were in it. No names, no ids, no addresses are kept. The Worker adds the
   country and the Cloudflare data center the rider came through (a three-letter airport code such as IAD or LHR), so ping can be told
   apart by region. Rows are kept in the Status Durable Object (table perf) for 14 days, 30,000 at most.

   POST /perf  { v, d, q, pr, cap, f, s, w, p, j, n, k, sec, rd }  ->  204   (rd, 2.71.8: 1 when a slow phone's floor reflection was
                                                                                switched off)
   GET  /perf[?days=1|7|14]                                      ->  a page with the totals (?f=json for JSON)

   Limits: 1 KB per report, 6 reports a minute per address. */
const HDR = { 'Cache-Control': 'no-store' };
const store = (env) => env.STATUS.get(env.STATUS.idFromName('global'));
const IP_PER_MIN = 6;
const KINDS = ['arena', 'private', 'tour', 'duel', 'solo'];
const DEVS = ['ios', 'android', 'phone', 'computer'];
const DEVN = { ios: 'iPhone or iPad', android: 'Android', phone: 'phone (other, or before 2.71.7)', computer: 'computer' };
const ipN = new Map();
let ipT = 0;
const num = (v, lo, hi) => { const n = +v; return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : lo; };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/* check and tidy one report; null if it is not a real one */
export function perfClean(d, cf, minSec = 30) {
  if (!d || typeof d !== 'object') return null;
  const v = String(d.v || '').replace(/[^\d.]/g, '').slice(0, 16);
  const sec = Math.round(num(d.sec, 0, 3600)), f = Math.round(num(d.f, 0, 1000));
  if (!v || sec < minSec || !f) return null;
  const up = (s, n) => String(s || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, n);
  return {
    v, d: DEVS.includes(d.d) ? d.d : 'computer', q: Math.round(num(d.q, 0, 4)), pr: Math.round(num(d.pr, 0, 4) * 10) / 10,
    cap: Math.round(num(d.cap, 0, 1000)), f, s: Math.round(num(d.s, 0, 100) * 10) / 10, w: Math.round(num(d.w, 0, 250)),
    p: Math.round(num(d.p, 0, 5000)), j: Math.round(num(d.j, 0, 5000)), n: Math.round(num(d.n, 1, 200)),
    k: KINDS.includes(d.k) ? d.k : 'solo', sec, rd: d.rd === 1 ? 1 : 0, cc: up(cf && cf.country, 2) || '??', co: up(cf && cf.colo, 3) || '???',
  };
}

const med = (a) => { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const pct = (a, q) => { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * q))]; };
function group(rows, key) {
  const m = new Map();
  for (const r of rows) { const k = key(r); if (!m.has(k)) m.set(k, []); m.get(k).push(r); }
  return [...m.entries()].sort((a, b) => b[1].length - a[1].length);
}
const QN = ['Low', 'Medium', 'High', 'Ultra', 'Auto'];
/* 2.71.8: the share of reports whose floor reflection was switched off for a slow phone, out of those from versions that can say so
   (null when there are none yet) */
const rdOk = (v) => { const [a, b, c] = String(v).split('.').map(Number); return a > 2 || (a === 2 && (b > 71 || (b === 71 && (c || 0) >= 8))); };
const rdShare = (L) => { const R = L.filter((r) => rdOk(r.v)); return R.length ? Math.round((R.filter((r) => r.rd).length * 100) / R.length) : null; };

/* the totals the page shows, from the stored rows */
export function perfSummary(rows) {
  const fpsRow = (k, L) => ({
    k, n: L.length, min: Math.round(L.reduce((s, r) => s + r.sec, 0) / 60), fps: med(L.map((r) => r.f)), low: pct(L.map((r) => r.f), 0.1),
    under50: Math.round((L.filter((r) => r.f < 50).length * 100) / L.length), slow: med(L.map((r) => r.s)), p99: med(L.map((r) => r.w)),
    rd: rdShare(L),
  });
  const net = rows.filter((r) => r.p > 0 && r.k !== 'solo' && r.k !== 'duel');
  const pingRow = (k, L) => ({ k, n: L.length, ping: med(L.map((r) => r.p)), p90: pct(L.map((r) => r.p), 0.9), jit: med(L.map((r) => r.j)) });
  return {
    n: rows.length,
    devices: group(rows, (r) => DEVN[r.d] || r.d).map(([k, L]) => fpsRow(k, L)),
    gfx: group(rows, (r) => (DEVN[r.d] || r.d) + ', ' + (QN[r.q] || r.q)).map(([k, L]) => fpsRow(k, L)),
    kinds: group(rows, (r) => r.k).map(([k, L]) => ({ ...fpsRow(k, L), ping: med(L.filter((r) => r.p > 0).map((r) => r.p)), riders: med(L.map((r) => r.n)) })),
    versions: group(rows, (r) => r.v).slice(0, 8).map(([k, L]) => ({ ...fpsRow(k, L), ping: med(L.filter((r) => r.p > 0).map((r) => r.p)) })),
    countries: group(net, (r) => r.cc).slice(0, 20).map(([k, L]) => pingRow(k, L)),
    places: group(net, (r) => r.cc + ' ' + r.co).slice(0, 25).map(([k, L]) => pingRow(k, L)),
  };
}

export async function perfRoute(request, env, url) {
  if (!env.STATUS) return new Response(null, { status: 204 });
  if (request.method === 'POST') {
    const ip = request.headers.get('CF-Connecting-IP') || 'x', t = Date.now();
    if (t - ipT > 60000) { ipN.clear(); ipT = t; }
    const n = (ipN.get(ip) || 0) + 1; ipN.set(ip, n);
    if (n > IP_PER_MIN) return new Response(null, { status: 429 });
    const text = await request.text();
    if (text.length > 1024) return new Response(null, { status: 413 });
    let d; try { d = JSON.parse(text); } catch (e) { return new Response(null, { status: 400 }); }
    const ms = parseInt(env.PERF_MIN_SEC, 10); /* tests set it short */
    const rec = perfClean(d, request.cf, Number.isFinite(ms) && ms >= 0 ? ms : 30);
    if (!rec) return new Response(null, { status: 400 });
    await store(env).perfAdd(rec);
    return new Response(null, { status: 204 });
  }
  if (request.method !== 'GET') return new Response('Method not allowed', { status: 405 });
  const days = [1, 7, 14].includes(+url.searchParams.get('days')) ? +url.searchParams.get('days') : 7;
  const S = await store(env).perfReport(days);
  if (url.searchParams.get('f') === 'json') return new Response(JSON.stringify({ days, ...S }), { headers: { ...HDR, 'Content-Type': 'application/json' } });
  const table = (title, note, cols, rows) => rows.length
    ? `<h2>${title}</h2><p class="n">${note}</p><table><tr>${cols.map((c) => `<th>${c[0]}</th>`).join('')}</tr>${rows.map((r) => `<tr>${cols.map((c) => `<td>${esc(c[1](r))}</td>`).join('')}</tr>`).join('')}</table>`
    : '';
  const fpsCols = [['Samples', (r) => r.n], ['Minutes', (r) => r.min], ['Typical FPS', (r) => r.fps], ['Worst 10% FPS', (r) => r.low], ['Under 50 FPS', (r) => r.under50 + '%'], ['Slow frames', (r) => r.slow + '%'], ['Long frame (99th)', (r) => r.p99 + ' ms']];
  const pingCols = [['Samples', (r) => r.n], ['Typical ping', (r) => r.ping + ' ms'], ['Worst 10% ping', (r) => r.p90 + ' ms'], ['Varies by', (r) => r.jit + ' ms']];
  const body = !S.n ? '<p>No reports yet. They arrive after a rider has ridden for 2 minutes (or at least 30 seconds before closing the page).</p>'
    : table('Frames by device', 'How smoothly the game draws. 60 FPS is smooth; "slow frames" are ones over 33 ms, which riders feel as a hitch. "Reflections off" is the share of reports (from 2.71.8 on) from riders whose floor reflection the game switched off because the phone kept running below 45 FPS (or 75% of a lower FPS limit) and was clearly smoother without it.', [['Device', (r) => r.k], ...fpsCols, ['Reflections off', (r) => (r.rd == null ? '-' : r.rd + '%')]], S.devices)
    + table('Frames by graphics setting', 'Since 2.41 everyone starts on Ultra; riders can pick another setting in Settings.', [['Device and setting', (r) => r.k], ...fpsCols], S.gfx)
    + table('Ping by country', 'Round trip to the arena server (western North America) in public arenas, private matches and tournaments.', [['Country', (r) => r.k], ...pingCols], S.countries)
    + table('Ping by place', 'The country and the Cloudflare data center the rider came through (an airport code: IAD Washington, LAX Los Angeles, LHR London, FRA Frankfurt, SIN Singapore...).', [['Place', (r) => r.k], ...pingCols], S.places)
    + table('By room', 'Where the riding happened, with the typical number of riders.', [['Room', (r) => r.k], ...fpsCols, ['Typical ping', (r) => r.ping + ' ms'], ['Riders', (r) => r.riders]], S.kinds)
    + table('By version', 'To compare before and after an update.', [['Version', (r) => r.k], ...fpsCols, ['Typical ping', (r) => r.ping + ' ms']], S.versions);
  const nav = [1, 7, 14].map((d) => d === days ? `<b>${d === 1 ? 'Last day' : 'Last ' + d + ' days'}</b>` : `<a href="?days=${d}">${d === 1 ? 'Last day' : 'Last ' + d + ' days'}</a>`).join(' · ');
  return new Response(`<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Grid Runner: how it runs</title>
<style>body{font:14px system-ui,sans-serif;margin:20px;background:#02060d;color:#dff6fc}h1{font-size:18px}h2{font-size:15px;margin:22px 0 4px}p.n{margin:0 0 8px;color:#8fb}table{border-collapse:collapse;width:100%}th,td{border:1px solid #234;padding:6px;text-align:left}th{background:#0a1a26}a{color:#7ff0ff}</style></head>
<body><h1>Grid Runner: how the game runs for players</h1><p>${nav} · ${S.n} reports, each about 2 minutes of riding</p>${body}</body></html>`, { headers: { ...HDR, 'Content-Type': 'text/html; charset=utf-8' } });
}

/* How the items are used (2.70). With each /perf summary (after 2 minutes of riding, or when the page closes) the page
   (game/src/js/12-items.js, itStatSend) sends what happened with items in that time: boxes taken by type, items rolled and used,
   derezzes each item caused (by riders' items and by bots'), the bots' uses, and hits an item Shield blocked. Each thing is counted
   on the screen that decides it, so nothing is counted twice. No names, no ids, no addresses are kept. Rows are kept in the Status
   Durable Object (table items) for 30 days, 30,000 at most.

   POST /items  { v, d, k, sec, b[3], p[7], u[7], x[7], y[7], bu[7], s }  ->  204
   GET  /items[?days=1|7|30][&v=2.70.0]                                     ->  a page with the totals (?f=json for JSON)

   Limits: 1 KB per report, 6 reports a minute per address. */
const HDR = { 'Cache-Control': 'no-store' };
const store = (env) => env.STATUS.get(env.STATUS.idFromName('global'));
const IP_PER_MIN = 6;
const KINDS = ['arena', 'private', 'solo'];
/* the game's item list (ITM in game/src/js/05-reward-tables.js) and box types (ITK), in order */
export const ITEM_NAMES = ['Turbo', 'Shield', 'Phase', 'Mine', 'Pulse', 'Laser', 'Trail Wipe'];
export const ITEM_TYPE = [2, 1, 2, 0, 0, 0, 1];
export const TYPE_NAMES = ['Attack', 'Defense', 'Movement'];
const NI = ITEM_NAMES.length;
const ipN = new Map();
let ipT = 0;
const num = (v, lo, hi) => { const n = +v; return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : lo; };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const list = (a, n) => Array.from({ length: n }, (_, i) => Math.round(num(Array.isArray(a) ? a[i] : 0, 0, 999)));

/* check and tidy one report; null if it is not a real one */
export function itemsClean(d, minSec = 30) {
  if (!d || typeof d !== 'object') return null;
  const v = String(d.v || '').replace(/[^\d.]/g, '').slice(0, 16);
  const sec = Math.round(num(d.sec, 0, 3600));
  if (!v || sec < minSec) return null;
  for (const k of ['b', 'p', 'u', 'x', 'y', 'bu']) if (d[k] !== undefined && !Array.isArray(d[k])) return null;
  return {
    v, d: d.d === 'phone' ? 'phone' : 'computer', k: KINDS.includes(d.k) ? d.k : 'solo', sec,
    b: list(d.b, 3), p: list(d.p, NI), u: list(d.u, NI), x: list(d.x, NI), y: list(d.y, NI), bu: list(d.bu, NI), s: Math.round(num(d.s, 0, 999)),
  };
}

/* the totals the page shows, from the stored rows (each row: v, d, k, sec, j = the counts as JSON) */
export function itemsSummary(rows) {
  const z = () => Array(NI).fill(0);
  const T = { n: rows.length, min: 0, b: [0, 0, 0], p: z(), u: z(), x: z(), y: z(), bu: z(), s: 0 };
  const vs = new Map();
  for (const r of rows) {
    let c;
    try { c = JSON.parse(r.j); } catch (e) { continue; }
    T.min += r.sec / 60;
    vs.set(r.v, (vs.get(r.v) || 0) + 1);
    for (let i = 0; i < 3; i++) T.b[i] += c.b[i] | 0;
    for (const k of ['p', 'u', 'x', 'y', 'bu']) for (let i = 0; i < NI; i++) T[k][i] += c[k][i] | 0;
    T.s += c.s | 0;
  }
  T.min = Math.round(T.min);
  const bt = T.b.reduce((a, b) => a + b, 0);
  return {
    n: T.n, min: T.min, saves: T.s,
    versions: [...vs.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, n]) => ({ k, n })),
    boxes: TYPE_NAMES.map((k, i) => ({ k, n: T.b[i], pct: bt ? Math.round((T.b[i] * 100) / bt) : 0 })),
    items: ITEM_NAMES.map((k, i) => ({
      k, type: TYPE_NAMES[ITEM_TYPE[i]], got: T.p[i], used: T.u[i], usedPct: T.p[i] ? Math.round((Math.min(T.u[i], T.p[i]) * 100) / T.p[i]) : 0,
      dz: T.x[i], botUsed: T.bu[i], botDz: T.y[i], per100: T.u[i] ? Math.round((T.x[i] * 100) / T.u[i]) : 0,
    })),
  };
}

export async function itemsRoute(request, env, url) {
  if (!env.STATUS) return new Response(null, { status: 204 });
  if (request.method === 'POST') {
    const ip = request.headers.get('CF-Connecting-IP') || 'x', t = Date.now();
    if (t - ipT > 60000) { ipN.clear(); ipT = t; }
    const n = (ipN.get(ip) || 0) + 1; ipN.set(ip, n);
    if (n > IP_PER_MIN) return new Response(null, { status: 429 });
    const text = await request.text();
    if (text.length > 1024) return new Response(null, { status: 413 });
    let d; try { d = JSON.parse(text); } catch (e) { return new Response(null, { status: 400 }); }
    const ms = parseInt(env.PERF_MIN_SEC, 10); /* tests set it short (shared with /perf) */
    const rec = itemsClean(d, Number.isFinite(ms) && ms >= 0 ? ms : 30);
    if (!rec) return new Response(null, { status: 400 });
    await store(env).itemsAdd(rec);
    return new Response(null, { status: 204 });
  }
  if (request.method !== 'GET') return new Response('Method not allowed', { status: 405 });
  const days = [1, 7, 30].includes(+url.searchParams.get('days')) ? +url.searchParams.get('days') : 7;
  const ver = String(url.searchParams.get('v') || '').replace(/[^\d.]/g, '').slice(0, 16);
  const S = await store(env).itemsReport(days, ver);
  if (url.searchParams.get('f') === 'json') return new Response(JSON.stringify({ days, v: ver, ...S }), { headers: { ...HDR, 'Content-Type': 'application/json' } });
  const table = (title, note, cols, rows) => `<h2>${title}</h2><p class="n">${note}</p><table><tr>${cols.map((c) => `<th>${c[0]}</th>`).join('')}</tr>${rows.map((r) => `<tr>${cols.map((c) => `<td>${esc(c[1](r))}</td>`).join('')}</tr>`).join('')}</table>`;
  const body = !S.n ? '<p>No reports yet. They arrive with the frame-rate summaries, after a rider has ridden for 2 minutes (or at least 30 seconds before closing the page).</p>'
    : table('Boxes taken', 'Which color riders go for. Each row of three boxes has one of each.', [['Type', (r) => r.k], ['Boxes', (r) => r.n], ['Share', (r) => r.pct + '%']], S.boxes)
    + table('Items', '"Got" is how often a box rolled it, "used" how often riders used it before being derezzed. A derez is counted once, where it was decided. "Per 100 uses" is derezzes by riders\' items for every 100 uses.',
      [['Item', (r) => r.k], ['Type', (r) => r.type], ['Got', (r) => r.got], ['Used', (r) => r.used], ['Used of got', (r) => r.usedPct + '%'], ['Derezzes', (r) => r.dz], ['Per 100 uses', (r) => r.per100], ['Bots used', (r) => r.botUsed], ['Derezzes by bots', (r) => r.botDz]], S.items)
    + `<p>Hits blocked by a Shield item: ${S.saves}.</p>`
    + table('Versions', 'The reports these totals come from.', [['Version', (r) => r.k], ['Reports', (r) => r.n]], S.versions);
  const q = (d) => '?days=' + d + (ver ? '&v=' + ver : '');
  const nav = [1, 7, 30].map((d) => d === days ? `<b>${d === 1 ? 'Last day' : 'Last ' + d + ' days'}</b>` : `<a href="${q(d)}">${d === 1 ? 'Last day' : 'Last ' + d + ' days'}</a>`).join(' · ');
  return new Response(`<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Grid Runner: items</title>
<style>body{font:14px system-ui,sans-serif;margin:20px;background:#02060d;color:#dff6fc}h1{font-size:18px}h2{font-size:15px;margin:22px 0 4px}p.n{margin:0 0 8px;color:#8fb}table{border-collapse:collapse;width:100%}th,td{border:1px solid #234;padding:6px;text-align:left}th{background:#0a1a26}a{color:#7ff0ff}</style></head>
<body><h1>Grid Runner: how the items are used</h1><p>${nav}${ver ? ' · version ' + esc(ver) + ' (<a href="?days=' + days + '">all</a>)' : ''} · ${S.n} reports, ${S.min} minutes of riding</p>${body}</body></html>`, { headers: { ...HDR, 'Content-Type': 'text/html; charset=utf-8' } });
}

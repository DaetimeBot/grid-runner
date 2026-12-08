/* Crash reports from players' browsers (2.36). The page (client/errs.js) sends each distinct JavaScript error once per page load:
   the game version, the message, where in the code, phone or computer, browser and system, and whether a ride was on. No names, no ids.
   They are counted in the Status Durable Object (table cerr, one row per version + message + place), so the same error from many
   players is one row with a count.

   POST /err  { v, m, s, d, b, r }  ->  204
   GET  /err                        ->  a page listing the errors of the last 14 days, the most common first (?f=json for JSON)

   Limits: 1 KB per report, 20 reports a minute per address, 400 rows kept (the oldest drop off), rows older than 14 days are removed. */
const HDR = { 'Cache-Control': 'no-store' };
const store = (env) => env.STATUS.get(env.STATUS.idFromName('global'));
const IP_PER_MIN = 20;
const ipN = new Map();
let ipT = 0;
const str = (v, n) => (typeof v === 'string' ? v : '').replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, n);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export async function errRoute(request, env, url) {
  if (!env.STATUS) return new Response(null, { status: 204 });
  if (request.method === 'POST') {
    const ip = request.headers.get('CF-Connecting-IP') || 'x', t = Date.now();
    if (t - ipT > 60000) { ipN.clear(); ipT = t; }
    const n = (ipN.get(ip) || 0) + 1; ipN.set(ip, n);
    if (n > IP_PER_MIN) return new Response(null, { status: 429 });
    const text = await request.text();
    if (text.length > 1024) return new Response(null, { status: 413 });
    let d; try { d = JSON.parse(text); } catch (e) { return new Response(null, { status: 400 }); }
    if (!d || typeof d !== 'object') return new Response(null, { status: 400 });
    const rec = {
      v: str(d.v, 16).replace(/[^\d.]/g, ''), m: str(d.m, 200), s: str(d.s, 300),
      d: d.d === 'phone' ? 'phone' : 'computer', b: str(d.b, 40).replace(/[^\w .\/-]/g, ''), r: d.r ? 1 : 0,
    };
    if (!rec.v || !rec.m) return new Response(null, { status: 400 });
    await store(env).errAdd(rec);
    return new Response(null, { status: 204 });
  }
  if (request.method !== 'GET') return new Response('Method not allowed', { status: 405 });
  const rows = await store(env).errList();
  if (url.searchParams.get('f') === 'json') return new Response(JSON.stringify(rows), { headers: { ...HDR, 'Content-Type': 'application/json' } });
  const when = (t) => new Date(t).toISOString().slice(0, 16).replace('T', ' ');
  const body = rows.length
    ? `<table><tr><th>Count</th><th>Version</th><th>Error</th><th>Where</th><th>Devices</th><th>First seen (UTC)</th><th>Last seen</th></tr>${rows.map((r) =>
      `<tr><td>${r.n}</td><td>${esc(r.v)}</td><td>${esc(r.m)}</td><td><code>${esc(r.s)}</code></td><td>${r.ph ? r.ph + ' phone' : ''}${r.ph && r.pc ? ', ' : ''}${r.pc ? r.pc + ' computer' : ''}<br><small>${esc(r.b)}${r.rd ? ', during a ride' : ''}</small></td><td>${when(r.t0)}</td><td>${when(r.t1)}</td></tr>`).join('')}</table>`
    : '<p>No errors reported in the last 14 days.</p>';
  return new Response(`<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Grid Runner: errors</title>
<style>body{font:14px system-ui,sans-serif;margin:20px;background:#02060d;color:#dff6fc}h1{font-size:18px}table{border-collapse:collapse;width:100%}th,td{border:1px solid #234;padding:6px;text-align:left;vertical-align:top}th{background:#0a1a26}code{font-size:12px;word-break:break-all}small{color:#8fb}</style></head>
<body><h1>Grid Runner: errors from players' browsers (last 14 days)</h1>${body}</body></html>`, { headers: { ...HDR, 'Content-Type': 'text/html; charset=utf-8' } });
}

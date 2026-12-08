/* What riders tell us (2.40): the after-round question ("How did that ride feel?" Smooth / Laggy / Buggy) and the Report a bug form
   (game/src/js/29-feedback.js). Each report comes with what the game knows: version, phone or computer, browser, graphics setting,
   what was being played, how many riders, how that ride ran (frames per second, slow frames, ping and how much it varies) and any
   recent error on the page. Never a name, friend code or account; the address is used for the rate limit only and is not kept. The
   Worker adds the country and the Cloudflare data center, like /perf. Words the chat filter blocks are masked.
   Rows are kept in the Status Durable Object (table bugs) for 90 days, 5,000 at most.

   POST /bugs  { t: 'r' | 'b', r, c, m, v, d, b, q, k, n, f, s, p, j, sec, e }  ->  204
   GET  /bugs[?days=7|30|90]                                                  ->  the answers and reports (?f=json for JSON)

   Limits: 4 KB per report, 8 reports per 10 minutes per address, 500 characters of text. */
import { mask } from './filter.js';

const HDR = { 'Cache-Control': 'no-store' };
const store = (env) => env.STATUS.get(env.STATUS.idFromName('global'));
const IP_PER_10MIN = 8;
const RATES = ['smooth', 'laggy', 'buggy'];
const TYPES = { game: 'Gameplay', lag: 'Lag or slow', look: 'Looks wrong', acct: 'Account or progress', other: 'Other' };
const KINDS = ['arena', 'private', 'tour', 'duel', 'solo'];
const ipN = new Map();
let ipT = 0;
const num = (v, lo, hi) => { const n = +v; return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : lo; };
const str = (v, n) => (typeof v === 'string' ? v : '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]+/g, ' ').trim().slice(0, n);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/* check and tidy one report; null if it is not a real one */
export function bugClean(d, cf) {
  if (!d || typeof d !== 'object') return null;
  const t = d.t === 'r' ? 'r' : d.t === 'b' ? 'b' : '';
  const v = str(d.v, 16).replace(/[^\d.]/g, '');
  if (!t || !v) return null;
  const r = RATES.includes(d.r) ? d.r : '';
  const m = t === 'b' ? mask(str(d.m, 500)) : '';
  if (t === 'r' && !r) return null;
  if (t === 'b' && m.length < 3) return null;
  const up = (s, n) => String(s || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, n);
  const e = (Array.isArray(d.e) ? d.e : []).slice(-3).map((x) => str(x, 120)).filter(Boolean);
  return {
    t, r, c: t === 'b' && TYPES[d.c] ? d.c : '', m, v, d: d.d === 'phone' ? 'phone' : 'computer',
    b: str(d.b, 40).replace(/[^\w .\/-]/g, ''), q: Math.round(num(d.q, 0, 4)), k: KINDS.includes(d.k) ? d.k : 'solo',
    n: Math.round(num(d.n, 1, 200)), f: Math.round(num(d.f, 0, 1000)), s: Math.round(num(d.s, 0, 100) * 10) / 10,
    p: Math.round(num(d.p, 0, 5000)), j: Math.round(num(d.j, 0, 5000)), sec: Math.round(num(d.sec, 0, 86400)),
    e: JSON.stringify(e), cc: up(cf && cf.country, 2) || '??', co: up(cf && cf.colo, 3) || '???',
  };
}

const med = (a) => { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
/* the totals: answers to the question by version and by device, with how those rides ran */
export function bugSummary(rows) {
  const ans = rows.filter((x) => x.t === 'r');
  const by = (key) => {
    const m = new Map();
    for (const x of ans) { const k = key(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); }
    return [...m.entries()].sort((a, b) => b[1].length - a[1].length).map(([k, L]) => {
      const o = { k, n: L.length };
      for (const r of RATES) { const R = L.filter((x) => x.r === r); o[r] = R.length; o[r + 'F'] = med(R.map((x) => x.f)); o[r + 'P'] = med(R.filter((x) => x.p > 0).map((x) => x.p)); }
      return o;
    });
  };
  return { answers: ans.length, versions: by((x) => x.v).slice(0, 8), devices: by((x) => x.d), reports: rows.filter((x) => x.t === 'b' || (x.t === 'r' && x.r !== 'smooth')).slice(0, 200) };
}

export async function bugsRoute(request, env, url) {
  if (!env.STATUS) return new Response(null, { status: 204 });
  if (request.method === 'POST') {
    const ip = request.headers.get('CF-Connecting-IP') || 'x', t = Date.now();
    if (t - ipT > 600000) { ipN.clear(); ipT = t; }
    const n = (ipN.get(ip) || 0) + 1; ipN.set(ip, n);
    if (n > IP_PER_10MIN) return new Response(null, { status: 429 });
    const text = await request.text();
    if (text.length > 4096) return new Response(null, { status: 413 });
    let d; try { d = JSON.parse(text); } catch (e) { return new Response(null, { status: 400 }); }
    const rec = bugClean(d, request.cf);
    if (!rec) return new Response(null, { status: 400 });
    await store(env).bugAdd(rec);
    return new Response(null, { status: 204 });
  }
  if (request.method !== 'GET') return new Response('Method not allowed', { status: 405 });
  const days = [7, 30, 90].includes(+url.searchParams.get('days')) ? +url.searchParams.get('days') : 30;
  const S = await store(env).bugReport(days);
  if (url.searchParams.get('f') === 'json') return new Response(JSON.stringify({ days, ...S }), { headers: { ...HDR, 'Content-Type': 'application/json' } });
  const pc = (o, r) => (o.n ? Math.round((o[r] * 100) / o.n) : 0) + '% (' + o[r] + ')';
  const ansTable = (title, L) => L.length
    ? `<h2>${title}</h2><table><tr><th></th><th>Answers</th><th>Smooth</th><th>Laggy</th><th>Buggy</th><th>Typical FPS: smooth / laggy</th><th>Typical ping: smooth / laggy</th></tr>${L.map((o) =>
      `<tr><td>${esc(o.k)}</td><td>${o.n}</td><td>${pc(o, 'smooth')}</td><td>${pc(o, 'laggy')}</td><td>${pc(o, 'buggy')}</td><td>${o.smoothF || '-'} / ${o.laggyF || '-'}</td><td>${o.smoothP ? o.smoothP + ' ms' : '-'} / ${o.laggyP ? o.laggyP + ' ms' : '-'}</td></tr>`).join('')}</table>`
    : '';
  const when = (t) => new Date(t).toISOString().slice(0, 16).replace('T', ' ');
  const KN = { arena: 'Public Arena', private: 'private match', tour: 'tournament', duel: 'duel vs Claude', solo: 'offline' };
  const QN = ['Low', 'Medium', 'High', 'Ultra', 'Auto'];
  const rep = S.reports.length
    ? `<h2>Reports, newest first</h2><table><tr><th>When (UTC)</th><th>What</th><th>Said</th><th>Device</th><th>That ride</th></tr>${S.reports.map((x) => {
      let errs = []; try { errs = JSON.parse(x.e || '[]'); } catch (e) {}
      const what = x.t === 'b' ? 'Bug: ' + (TYPES[x.c] || 'Other') + (x.r ? ' (after "' + x.r + '")' : '') : 'Answered "' + x.r + '"';
      return `<tr><td>${when(x.ts)}</td><td>${esc(what)}<br><small>v${esc(x.v)}</small></td><td>${x.m ? esc(x.m) : '<small>(no text)</small>'}${errs.length ? '<br><small>Errors on the page: ' + errs.map(esc).join('; ') + '</small>' : ''}</td>`
        + `<td>${esc(x.d)}, ${esc(x.b || '?')}<br><small>Graphics ${esc(QN[x.q] || x.q)}, ${esc(x.cc)} ${esc(x.co)}</small></td>`
        + `<td>${esc(KN[x.k] || x.k)}, ${x.n} rider${x.n === 1 ? '' : 's'}<br><small>${x.f ? x.f + ' FPS, ' + x.s + '% slow frames' : 'no frames counted'}${x.p ? ', ping ' + x.p + ' ms (varies ' + x.j + ')' : ''}${x.sec ? ', ' + Math.round(x.sec / 60) + ' min ridden' : ''}</small></td></tr>`;
    }).join('')}</table>`
    : '<p>No bug reports or Laggy/Buggy answers yet.</p>';
  const nav = [7, 30, 90].map((d) => d === days ? `<b>Last ${d} days</b>` : `<a href="?days=${d}">Last ${d} days</a>`).join(' · ');
  return new Response(`<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Grid Runner: what riders tell us</title>
<style>body{font:14px system-ui,sans-serif;margin:20px;background:#02060d;color:#dff6fc}h1{font-size:18px}h2{font-size:15px;margin:22px 0 6px}table{border-collapse:collapse;width:100%}th,td{border:1px solid #234;padding:6px;text-align:left;vertical-align:top}th{background:#0a1a26}small{color:#8fb}a{color:#7ff0ff}</style></head>
<body><h1>Grid Runner: what riders tell us</h1><p>${nav} · ${S.answers} answers to "How did that ride feel?"</p>${ansTable('Answers by version', S.versions)}${ansTable('Answers by device', S.devices)}${rep}</body></html>`, { headers: { ...HDR, 'Content-Type': 'text/html; charset=utf-8' } });
}

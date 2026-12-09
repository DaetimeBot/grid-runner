/* GET /ev: the Level Rush report (src/event.js): how many riders joined, and who redeemed which reward when. ?f=json for JSON.
   Names only (they are public on the leaderboard too): no ids, keys or codes. */
import { PIN_JOB } from './event.js';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const HDR = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' };

export async function evRoute(request, env, url) {
  if (request.method !== 'GET') return new Response('Method not allowed', { status: 405 });
  if (!env.HUB) return new Response('Not found', { status: 404 });
  let S;
  try { S = await env.HUB.get(env.HUB.idFromName('global')).evReport(); } catch (e) { return new Response('Unavailable', { status: 503 }); }
  /* 2.50.2: how the pinned post in #gr-updates went (src/event.js evPin) */
  try {
    const j = env.BOARD ? await env.BOARD.get(env.BOARD.idFromName('global')).jobGet(PIN_JOB) : null;
    S.pin = j ? { posted: !!j.ok, pinned: !!j.pin, tries: j.n | 0, pinTries: j.pn | 0, error: j.err || j.perr || '' } : null;
  } catch (e) { S.pin = null; }
  if (url.searchParams.get('f') === 'json') return new Response(JSON.stringify(S), { headers: { ...HDR, 'Content-Type': 'application/json' } });
  const ak = (t) => new Date(t).toLocaleString('en-US', { timeZone: 'America/Anchorage', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' Alaska';
  const t = Date.now(), state = t < S.s ? 'starts ' + ak(S.s) : t < S.e ? 'live now, ends ' + ak(S.e) : t < S.r ? 'over; rewards can be redeemed until ' + ak(S.r) : 'over';
  const tk = (n) => (n * 2).toFixed(1);
  const riders = S.riders.length
    ? `<h2>Riders who earned a reward</h2><table><tr><th>Rider</th><th>Level</th><th>Rewards earned</th><th>Redeemed</th><th>Took tokens</th><th>Took credits</th></tr>${S.riders.map((r) =>
      `<tr><td>${esc(r.nm)}</td><td>${r.from} → ${r.to} (+${r.to - r.from})</td><td>${r.earned}</td><td>${r.redeemed}${r.redeemed < r.earned ? ` <small>(${r.earned - r.redeemed} waiting)</small>` : ''}</td><td>${r.tk ? tk(r.tk) : '-'}</td><td>${r.cr ? r.cr * 80 : '-'}</td></tr>`).join('')}</table>`
    : '<p>Nobody has gained ' + S.step + ' levels yet.</p>';
  const log = S.log.length
    ? `<h2>Every redemption, newest first</h2><table><tr><th>When</th><th>Rider</th><th>Took</th><th>At level</th></tr>${S.log.map((x) =>
      `<tr><td>${ak(x.t)}</td><td>${esc(x.nm)}</td><td>${x.c === 'tk' ? '2.0 tokens' : '80 credits'}</td><td>${x.lv}</td></tr>`).join('')}</table>`
    : '<p>No rewards redeemed yet.</p>';
  return new Response(`<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Grid Runner: ${esc(S.name)}</title>
<style>body{font:14px system-ui,sans-serif;margin:20px;background:#02060d;color:#dff6fc}h1{font-size:18px}h2{font-size:15px;margin:22px 0 6px}table{border-collapse:collapse;width:100%}th,td{border:1px solid #234;padding:6px 8px;text-align:left}th{background:#0b1a26}small{color:#8fb8c6}b{color:#ffd23f}</style></head>
<body><h1>Grid Runner: ${esc(S.name)}</h1><p>The event is ${esc(state)}. One reward per ${S.step} levels gained: 2.0 tokens or 80 credits.</p>
<p><b>${S.joined}</b> riders have ridden during the event · <b>${S.redeemed.tk + S.redeemed.cr}</b> rewards redeemed (${S.redeemed.tk} for tokens = ${tk(S.redeemed.tk)} tokens, ${S.redeemed.cr} for credits = ${S.redeemed.cr * 80} credits)</p>
${S.pin ? `<p>Discord: the announcement ${S.pin.posted ? 'is posted in #gr-updates' : 'is not posted in #gr-updates yet'}${S.pin.posted ? (S.pin.pinned ? ' and pinned' : ', not pinned') : ''}${S.pin.error ? ' (Discord said ' + esc(S.pin.error) + ')' : ''}.</p>` : ''}
${riders}${log}</body></html>`, { headers: { ...HDR, 'Content-Type': 'text/html; charset=utf-8' } });
}

/* Claude's duel brain (2.24): what human riders do, pooled from everybody's games, so Claude starts a duel already knowing how people ride.

   The game counts, for the human it is watching, every 90-degree turn: left or right, and how far ahead the next wall was when the rider
   turned near one. GET /ai gives the pooled totals; POST /ai { L, R, ns, nn } adds one session's counts (capped, one post per 20 s per
   address). Old data fades: when the pool passes 20,000 turns it is halved, so it follows how people ride now. */
const HDR = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
const store = (env) => env.STATUS.get(env.STATUS.idFromName('global'));
const num = (v, hi) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(hi, Math.round(v))) : 0);
const ipT = new Map();

export async function brainRoute(request, env) {
  if (!env.STATUS) return new Response('{}', { headers: HDR });
  const st = store(env);
  let m = { L: 0, R: 0, ns: 0, nn: 0 };
  try { m = { ...m, ...JSON.parse((await st.get('aimodel')) || '{}') }; } catch (e) {}
  if (request.method === 'GET') return new Response(JSON.stringify(m), { headers: HDR });
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  try {
    const ip = request.headers.get('CF-Connecting-IP') || 'x', t = Date.now();
    if (t - (ipT.get(ip) || 0) < 20000) return new Response(null, { status: 429 });
    ipT.set(ip, t);
    if (ipT.size > 2000) ipT.clear();
    const text = await request.text();
    if (text.length > 200) return new Response(null, { status: 413 });
    const d = JSON.parse(text);
    const L = num(d.L, 300), R = num(d.R, 300), nn = num(d.nn, 300), ns = Math.min(num(d.ns, 60000), nn * 140);
    if (L + R < 4) return new Response(null, { status: 204 });
    m.L += L; m.R += R; m.nn += nn; m.ns += ns;
    if (m.L + m.R > 20000) for (const k of ['L', 'R', 'nn', 'ns']) m[k] = Math.round(m[k] / 2);
    await st.set('aimodel', JSON.stringify(m));
    return new Response(null, { status: 204 });
  } catch (e) { return new Response(null, { status: 400 }); }
}

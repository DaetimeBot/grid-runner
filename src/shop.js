/* The Garage shop (2.53): wheels for your bike, bought with casino coins (UnbelievaBoat) in the Discord server.

   The rider has to be linked to Discord (src/link.js), since the coins belong to a Discord member. A purchase takes the price from the
   member's cash first and the rest from their bank. What a member owns is kept here by Discord member, so it follows them to any rider
   they link. The game has the same wheels with the same prices (WHL in game/src/js/35-wheels.js); test/shop.mjs checks that they agree.

   POST /shop { a: 'wallet', k }   -> { on, linked, own: [ids], cash, bank }  (cash and bank are null when not linked or the casino did not answer)
   POST /shop { a: 'buy', k, id }  -> { ok: 1, own, cash, bank, price } or { e: 'link' | 'poor' | 'done' | 'item' | 'pay' | 'off' | 'slow' }

   A buy is marked as owned in one step before any coins move, so a double tap cannot pay twice; if the casino then refuses, the mark is
   taken back. If the casino never answers the payment at all (we cannot tell whether it went through), the rider keeps the wheel.
   Needs UNB_TOKEN (the same token the challenges and Live Degen use). SHOP=0 turns buying off. */
import { idOf } from './board.js';

const GUILD = '1376703290284179476';
const KEY_RE = /^[a-z0-9]{24,32}$/;
const HDR = { 'Cache-Control': 'no-store', 'Content-Type': 'application/json' };
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: HDR });

/* wheel id -> [name, price in casino coins]. The free Light Rings are not sold. */
export const WHEELS = {
  hex: ['Hex Rims', 2500],
  spoke: ['Spokes', 2500],
  disc: ['Solid Discs', 2500],
  twin: ['Twin Rings', 7500],
  blade: ['Turbines', 7500],
  gyro: ['Gyro', 7500],
  atom: ['Atom', 20000],
  star: ['Star Rims', 20000],
  plasma: ['Plasma', 20000],
};

const store = (env) => env.STATUS.get(env.STATUS.idFromName('global'));
const shopOn = (env) => String(env.SHOP ?? '1') !== '0' && !!env.UNB_TOKEN;
async function linkOf(st, id) { try { const L = JSON.parse((await st.get('dlinks')) || '{}'); return L[id] ? L[id].d : ''; } catch (e) { return ''; } }
async function owned(st, member) { try { const l = JSON.parse((await st.get('own:' + member)) || '[]'); return Array.isArray(l) ? l.filter((x) => WHEELS[x]) : []; } catch (e) { return []; } }
/* UnbelievaBoat sends numbers, or the text "Infinity" */
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? Math.floor(n) : n === Infinity ? 1e15 : n === -Infinity ? -1e15 : 0; };

/* a member's balance (no init), or a change to it (init = PATCH). sent = false when no answer came back at all. */
async function unb(env, member, init) {
  const test = String(env.DISCORD_API_TEST || '');
  const base = /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(test) ? `${test}/unb` : 'https://unbelievaboat.com/api/v1';
  let r;
  try {
    r = await fetch(`${base}/guilds/${env.DEGEN_GUILD || GUILD}/users/${member}`, {
      ...init, headers: { Authorization: String(env.UNB_TOKEN), 'Content-Type': 'application/json', Accept: 'application/json' },
    });
  } catch (e) { return { ok: false, status: 0, sent: false }; }
  let j = null;
  try { j = await r.json(); } catch (e) {}
  if (!r.ok) console.log('shop: UnbelievaBoat said', r.status);
  return { ok: r.ok, status: r.status, sent: true, cash: num(j && j.cash), bank: num(j && j.bank) };
}

export async function shopRoute(request, env, originOk, url) {
  if (!env.STATUS) return json({ off: 1 });
  const origin = request.headers.get('Origin');
  if (origin && !originOk(origin, url, env)) return new Response('Forbidden', { status: 403 });
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  try {
    const text = await request.text();
    if (text.length > 300) return json({ e: 'big' }, 413);
    let d = null; try { d = JSON.parse(text); } catch (e) {}
    if (!d || typeof d.k !== 'string' || !KEY_RE.test(d.k)) return json({ e: 'bad' }, 400);
    const id = await idOf(d.k), st = store(env), on = shopOn(env);
    const member = await linkOf(st, id);
    if (d.a === 'wallet') {
      if (!member) return json({ on, linked: false, own: [], cash: null, bank: null });
      const own = await owned(st, member);
      const b = on ? await unb(env, member) : { ok: false };
      return json({ on, linked: true, own, cash: b.ok ? b.cash : null, bank: b.ok ? b.bank : null });
    }
    if (d.a !== 'buy') return json({ e: 'bad' }, 400);
    if (!on) return json({ e: 'off' }, 503);
    const w = typeof d.id === 'string' && Object.hasOwn(WHEELS, d.id) ? WHEELS[d.id] : null;
    if (!w) return json({ e: 'item' }, 400);
    if (!member) return json({ e: 'link' }, 403);
    const last = parseInt(await st.get('shop-t:' + member), 10) || 0;
    if (Date.now() - last < 2000) return json({ e: 'slow' }, 429);
    await st.set('shop-t:' + member, String(Date.now()));
    const key = 'own:' + member, price = w[1];
    if (!(await st.listAdd(key, d.id))) return json({ e: 'done', own: await owned(st, member) }, 409);
    const undo = () => st.listDel(key, d.id);
    const b = await unb(env, member);
    if (!b.ok) { await undo(); return json({ e: 'pay', s: b.status }, 502); }
    if (b.cash + b.bank < price) { await undo(); return json({ e: 'poor', cash: b.cash, bank: b.bank, price }, 402); }
    const fromCash = Math.max(0, Math.min(b.cash, price)), fromBank = price - fromCash;
    const r = await unb(env, member, { method: 'PATCH', body: JSON.stringify({ cash: -fromCash, bank: -fromBank, reason: `Grid Runner Garage: ${w[0]} wheels` }) });
    if (r.sent && !r.ok) { await undo(); return json({ e: 'pay', s: r.status }, 502); }
    const own = await owned(st, member);
    return json({ ok: 1, own, price, cash: r.ok ? r.cash : null, bank: r.ok ? r.bank : null });
  } catch (e) { return json({ e: 'down' }, 503); }
}

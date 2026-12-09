/* The Garage shop (2.53, 2.54): wheels, bodies, paint, trails, glows and derez bursts for your bike, bought with casino coins
   (UnbelievaBoat) in the Discord server.

   The rider has to be linked to Discord (src/link.js), since the coins belong to a Discord member. A purchase takes the price from the
   member's cash first and the rest from their bank. What a member owns is kept here by Discord member, so it follows them to any rider
   they link. The game has the same ids with the same prices (SHOPP in game/src/js/05-reward-tables.js); test/shop.mjs checks that they agree.

   POST /shop { a: 'wallet', k }   -> { on, linked, own: [ids], cash, bank }  (cash and bank are null when not linked or the casino did not answer)
   POST /shop { a: 'buy', k, id }  -> { ok: 1, own, cash, bank, price } or { e: 'link' | 'poor' | 'done' | 'item' | 'pay' | 'off' | 'slow' }

   A buy is marked as owned in one step before any coins move, so a double tap cannot pay twice; if the casino then refuses, the mark is
   taken back. If the casino never answers the payment at all (we cannot tell whether it went through), the rider keeps the item.
   Needs UNB_TOKEN (the same token the challenges and Live Degen use). SHOP=0 turns buying off. */
import { idOf } from './board.js';

const GUILD = '1376703290284179476';
const KEY_RE = /^[a-z0-9]{24,32}$/;
const HDR = { 'Cache-Control': 'no-store', 'Content-Type': 'application/json' };
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: HDR });

/* shop id -> [name, price in casino coins, what it is (for the casino's log)]. The free Light Rings, Classic body and starting looks are not sold, nor are exclusives (earned only).
   Wheels keep the bare ids they had in 2.53, since what members own is stored by id. One item per line: test/shop.mjs reads this list. */
export const ITEMS = {
  hex: ['Hex Rims', 2500, 'wheels'],
  spoke: ['Spokes', 2500, 'wheels'],
  disc: ['Solid Discs', 2500, 'wheels'],
  twin: ['Twin Rings', 7500, 'wheels'],
  blade: ['Turbines', 7500, 'wheels'],
  gyro: ['Gyro', 7500, 'wheels'],
  atom: ['Atom', 20000, 'wheels'],
  star: ['Star Rims', 20000, 'wheels'],
  plasma: ['Plasma', 20000, 'wheels'],
  b_wedge: ['Wedge', 5000, 'body'],
  b_arrow: ['Arrow', 5000, 'body'],
  b_chopper: ['Chopper', 15000, 'body'],
  b_tank: ['Tank', 15000, 'body'],
  b_phantom: ['Phantom', 50000, 'body'],
  b_crystal: ['Crystal', 50000, 'body'],
  c_cobalt: ['Cobalt Sky', 1000, 'paint'],
  c_lemon: ['Lemon Drop', 1000, 'paint'],
  c_orchid: ['Orchid', 1000, 'paint'],
  c_pearl: ['Pearl', 2500, 'paint'],
  c_ember: ['Ember', 2500, 'paint'],
  c_deepsea: ['Deep Sea', 2500, 'paint'],
  c_prism: ['Prism', 5000, 'paint'],
  c_glitch: ['Glitch', 5000, 'paint'],
  c_storm: ['Storm', 5000, 'paint'],
  t_duotone: ['Duotone', 2500, 'trail'],
  t_magma: ['Magma', 7500, 'trail'],
  t_nebula: ['Nebula', 20000, 'trail'],
  g_sonar: ['Sonar', 2500, 'glow'],
  g_wake: ['Prism Wake', 7500, 'glow'],
  g_galaxy: ['Galaxy', 20000, 'glow'],
  d_fireworks: ['Fireworks', 2500, 'derez burst'],
  d_upload: ['Upload', 7500, 'derez burst'],
  d_warp: ['Warp', 20000, 'derez burst'],
  /* 2.55: more coin-only items */
  c_mint: ['Mint', 1000, 'paint'],
  c_peri: ['Periwinkle', 1000, 'paint'],
  c_chrome: ['Chrome', 2500, 'paint'],
  c_gold: ['Gold Rush', 2500, 'paint'],
  c_siren: ['Siren', 5000, 'paint'],
  c_cosmic: ['Cosmic', 5000, 'paint'],
  t_sunset: ['Sunset', 2500, 'trail'],
  t_candy: ['Candy', 2500, 'trail'],
  t_arctic: ['Arctic', 7500, 'trail'],
  t_ocean: ['Ocean', 7500, 'trail'],
  t_venom: ['Venom', 20000, 'trail'],
  t_borealis: ['Borealis', 20000, 'trail'],
  g_fireflies: ['Fireflies', 2500, 'glow'],
  g_bubbles: ['Bubbles', 2500, 'glow'],
  g_snow: ['Snowfall', 7500, 'glow'],
  g_code: ['Code Rain', 7500, 'glow'],
  g_thunder: ['Thundercloud', 20000, 'glow'],
  g_orbit: ['Orbit', 20000, 'glow'],
  d_blossom: ['Blossom', 2500, 'derez burst'],
  d_voxels: ['Voxels', 2500, 'derez burst'],
  d_tornado: ['Tornado', 7500, 'derez burst'],
  d_disco: ['Disco', 7500, 'derez burst'],
  d_lightning: ['Lightning', 20000, 'derez burst'],
  d_meteor: ['Meteor', 20000, 'derez burst'],
  /* 2.55: level rewards, also sold (the game gives them free at their level) */
  lc_electricblue: ['Electric Blue', 1000, 'paint'],
  lc_seafoam: ['Seafoam', 1000, 'paint'],
  lc_bubblegum: ['Bubblegum', 1000, 'paint'],
  lc_toxiclime: ['Toxic Lime', 1000, 'paint'],
  lc_tangerine: ['Tangerine', 1000, 'paint'],
  lc_ghostwhite: ['Ghost White', 1000, 'paint'],
  lc_synthwave: ['Synthwave', 1000, 'paint'],
  lc_plasmaviolet: ['Plasma Violet', 1000, 'paint'],
  lc_solarflare: ['Solar Flare', 1000, 'paint'],
  lc_ultraviolet: ['Ultraviolet', 1000, 'paint'],
  lc_deeplagoon: ['Deep Lagoon', 1000, 'paint'],
  lc_bloodmoon: ['Blood Moon', 1000, 'paint'],
  lc_acidrain: ['Acid Rain', 2500, 'paint'],
  lc_moonstone: ['Moonstone', 2500, 'paint'],
  lc_hotrose: ['Hot Rose', 2500, 'paint'],
  lc_moltengold: ['Molten Gold', 5000, 'paint'],
  lc_glacier: ['Glacier', 1000, 'paint'],
  lc_peachfizz: ['Peach Fizz', 1000, 'paint'],
  lc_radioactive: ['Radioactive', 1000, 'paint'],
  lc_lavenderhaze: ['Lavender Haze', 2500, 'paint'],
  lc_neoncoral: ['Neon Coral', 2500, 'paint'],
  lc_emerald: ['Emerald', 2500, 'paint'],
  lc_royalamethyst: ['Royal Amethyst', 5000, 'paint'],
  lc_sakura: ['Sakura', 5000, 'paint'],
  lt_gradient: ['Gradient', 2500, 'trail'],
  lt_pulse: ['Pulse', 7500, 'trail'],
  lt_rainbow: ['Rainbow', 7500, 'trail'],
  lt_god: ['God', 20000, 'trail'],
  lt_scanline: ['Scanline', 7500, 'trail'],
  lt_circuit: ['Circuit', 20000, 'trail'],
  lg_underglow: ['Underglow', 2500, 'glow'],
  lg_flame: ['Flame', 2500, 'glow'],
  lg_electric: ['Electric', 2500, 'glow'],
  lg_frost: ['Frost', 7500, 'glow'],
  lg_stardust: ['Stardust', 7500, 'glow'],
  lg_plasma: ['Plasma', 7500, 'glow'],
  lg_aurora: ['Aurora', 20000, 'glow'],
  lg_vortex: ['Vortex', 20000, 'glow'],
  ld_confetti: ['Confetti', 2500, 'derez burst'],
  ld_shatter: ['Shatter', 2500, 'derez burst'],
  ld_glitch: ['Glitch', 7500, 'derez burst'],
  ld_supernova: ['Supernova', 20000, 'derez burst'],
  ld_prism: ['Prism', 7500, 'derez burst'],
  ld_blackhole: ['Black Hole', 20000, 'derez burst'],
};

const store = (env) => env.STATUS.get(env.STATUS.idFromName('global'));
const shopOn = (env) => String(env.SHOP ?? '1') !== '0' && !!env.UNB_TOKEN;
async function linkOf(st, id) { try { const L = JSON.parse((await st.get('dlinks')) || '{}'); return L[id] ? L[id].d : ''; } catch (e) { return ''; } }
async function owned(st, member) { try { const l = JSON.parse((await st.get('own:' + member)) || '[]'); return Array.isArray(l) ? l.filter((x) => Object.hasOwn(ITEMS, x)) : []; } catch (e) { return []; } }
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
    const w = typeof d.id === 'string' && Object.hasOwn(ITEMS, d.id) ? ITEMS[d.id] : null;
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
    const r = await unb(env, member, { method: 'PATCH', body: JSON.stringify({ cash: -fromCash, bank: -fromBank, reason: `Grid Runner Garage: ${w[0]} ${w[2]}` }) });
    if (r.sent && !r.ok) { await undo(); return json({ e: 'pay', s: r.status }, 502); }
    const own = await owned(st, member);
    return json({ ok: 1, own, price, cash: r.ok ? r.cash : null, bank: r.ok ? r.bank : null });
  } catch (e) { return json({ e: 'down' }, 503); }
}

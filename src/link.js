/* Discord link: a rider links their game account to Discord, and the bot gives them the Grid Rider role.

   How a rider links: in the game, Settings (Progress before 2.58), "Link Discord" asks POST /dlink { a: 'code', k } for a 6-letter code (good for 15 minutes).
   In the Discord server they type /gridlink CODE (named so it does not clash with Birthday Bot's /link). Discord sends that to POST /discord/interactions (signed; the signature is checked with
   the app's public key), the code is matched to the rider, and the bot gives the Grid Rider role. /gridunlink undoes it.
   Levels come from the friends hub (src/hub.js), which already keeps every rider's level with the same sanity limits as the game (for the +10 level bonus).
   Every 2 hours (the Live Degen cron) the bot checks each linked rider: the bonus, Claude Slayer, and a role it could not give before.

   2.77.1: one role for every linked rider. Until then the role climbed with the rider's level (Grid Rider, then Copper 10, Silver 25, Gold 40,
   Platinum 60, Diamond 80, God 100); those six roles were deleted from the server. TIERS keeps its shape (a list with one entry) so tierOf
   is always 0. Links stored before keep their old tier number in t, so the next 2-hour check gives each of them Grid Rider (they already
   have it) and their t becomes 0; the remembered role ids (dlroles) are read again when their count does not match TIERS.

   Needs DISCORD_BOT_TOKEN (already set), the bot holding Manage Roles above Grid Rider, and a role named Grid Rider in the server (matched by name).
   In the Discord developer portal the app's Interactions Endpoint URL must be https://<site>/discord/interactions.
   DISCORD_LINK=0 turns the whole thing off. */
import { idOf } from './board.js';
import { EX_SLAYER } from './hub.js';

const APP = '1579467892431261746';
const GUILD = '1376703290284179476';
const PUBKEY = '46dd1ce580eb217f6534a4b4cbe4d0f92ae000cde5ac703ffd3c3bce5b99dfe6'; /* the app's public key: not a secret */
export const TIERS = [[1, 'Grid Rider']]; /* [from level, role name]; one role for everyone since 2.77.1 */
const CODE_TTL = 15 * 60000;
const ALPH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const KEY_RE = /^[a-z0-9]{24,32}$/;
const HDR = { 'Cache-Control': 'no-store', 'Content-Type': 'application/json' };
const COMMANDS = [
  { name: 'gridlink', description: 'Link your Grid Runner rider to get the Grid Rider role', options: [{ type: 3, name: 'code', description: 'The 6-letter code from Settings, Link Discord, in the game', required: true, min_length: 6, max_length: 6 }] },
  { name: 'gridunlink', description: 'Unlink your Grid Runner rider and remove the Grid Rider role' },
];

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: HDR });
export const tierOf = (lv) => { let t = 0; for (let i = 0; i < TIERS.length; i++) if (lv >= TIERS[i][0]) t = i; return t; };
const off = (env) => String(env.DISCORD_LINK ?? '1') === '0' || !env.STATUS || !env.HUB;
const store = (env) => env.STATUS.get(env.STATUS.idFromName('global'));
function apiBase(env) {
  const test = String(env.DISCORD_API_TEST || '');
  return /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(test) ? test : 'https://discord.com/api/v10';
}
const bot = (env) => ({ Authorization: `Bot ${env.DISCORD_BOT_TOKEN}`, 'Content-Type': 'application/json' });
async function links(st) { try { return JSON.parse((await st.get('dlinks')) || '{}'); } catch (e) { return {}; } } /* rider id -> { d: discord id, t: tier index } */
async function riderOf(env, id) { try { return await env.HUB.get(env.HUB.idFromName('global')).one('SELECT nm, lv, ex FROM pl WHERE id = ?', id); } catch (e) { return null; } }

/* 2.45: linking Discord gives +10 levels, once per rider (the hub marks it) and once per Discord member (dlb:<member>), so unlinking and
   linking other riders gives nothing more. Riders linked before this get it the next time the game asks for their link state, or at the
   2-hour check. dlbs:<rider> keeps [from, to, xp] until the game has shown it. LINK_BOOST=0 turns it off. Returns the hub's answer or null. */
async function boost(env, st, id, member) {
  if (String(env.LINK_BOOST ?? '1') === '0' || !member) return null;
  if (await st.get('dlb:' + member)) return null;
  let r = null;
  try { r = await env.HUB.get(env.HUB.idFromName('global')).linkBoost(id); } catch (e) { return null; }
  if (!r) return null;
  await st.set('dlb:' + member, id);
  await st.set('dlbs:' + id, JSON.stringify([r.from, r.to, r.xp]));
  return r;
}

/* the server's role ids for TIERS, found by name once and remembered (read again when the list was kept for a different TIERS) */
async function roleIds(env, st, refresh) {
  if (!refresh) { try { const r = JSON.parse((await st.get('dlroles')) || 'null'); if (Array.isArray(r) && r.length === TIERS.length && r.some(Boolean)) return r; } catch (e) {} }
  const rs = await (await fetch(`${apiBase(env)}/guilds/${env.DEGEN_GUILD || GUILD}/roles`, { headers: bot(env) })).json();
  const ids = TIERS.map(([, n]) => { const x = Array.isArray(rs) ? rs.find((q) => String(q.name || '').toLowerCase().includes(n.toLowerCase())) : null; return x ? x.id : ''; });
  await st.set('dlroles', JSON.stringify(ids));
  return ids;
}

/* give the member the role for this tier and take any other TIERS role off. Returns '' or a short reason. */
async function setRole(env, st, member, tier) {
  const ids = await roleIds(env, st);
  if (!ids[tier]) return 'no role';
  const g = env.DEGEN_GUILD || GUILD, H = { ...bot(env), 'X-Audit-Log-Reason': 'Grid Runner: linked rider' };
  const r = await fetch(`${apiBase(env)}/guilds/${g}/members/${member}/roles/${ids[tier]}`, { method: 'PUT', headers: H });
  if (!r.ok) return `add ${r.status}`;
  for (let i = 0; i < ids.length; i++) if (i !== tier && ids[i]) await fetch(`${apiBase(env)}/guilds/${g}/members/${member}/roles/${ids[i]}`, { method: 'DELETE', headers: H });
  return '';
}
async function clearRoles(env, st, member) {
  const ids = await roleIds(env, st), g = env.DEGEN_GUILD || GUILD, H = { ...bot(env), 'X-Audit-Log-Reason': 'Grid Runner unlinked' };
  for (const id of ids) if (id) await fetch(`${apiBase(env)}/guilds/${g}/members/${member}/roles/${id}`, { method: 'DELETE', headers: H });
}

/* the Claude Slayer role (made the first time it is needed) for a Discord member. Returns { ok: 1 } or { e, s? }. */
async function giveSlayer(env, st, member) {
  const g = env.DEGEN_GUILD || GUILD, api = apiBase(env), H = bot(env);
  let rid = await st.get('dlslayer');
  if (!rid) {
    const rs = await (await fetch(`${api}/guilds/${g}/roles`, { headers: H })).json();
    const x = Array.isArray(rs) ? rs.find((q) => /claude slayer/i.test(q.name || '')) : null;
    if (x) rid = x.id;
    else { const m = await fetch(`${api}/guilds/${g}/roles`, { method: 'POST', headers: { ...H, 'X-Audit-Log-Reason': 'Grid Runner: beat Claude on Hard' }, body: JSON.stringify({ name: '🧠 Claude Slayer', color: 0xd97757, hoist: true, permissions: '0' }) }); if (m.ok) rid = (await m.json()).id; }
    if (rid) await st.set('dlslayer', rid);
  }
  if (!rid) return { e: 'role' };
  const r = await fetch(`${api}/guilds/${g}/members/${member}/roles/${rid}`, { method: 'PUT', headers: { ...H, 'X-Audit-Log-Reason': 'Grid Runner: beat Claude on Hard' } });
  return r.ok ? { ok: 1 } : { e: 'add', s: r.status };
}

/* POST /dlink { a: 'code', k }  ->  { code, ttl, linked }   or  { a: 'state', k } -> { linked } */
export async function dlinkRoute(request, env, originOk, url) {
  if (off(env)) return json({ off: 1 });
  const origin = request.headers.get('Origin');
  if (origin && !originOk(origin, url, env)) return new Response('Forbidden', { status: 403 });
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  try {
    const text = await request.text();
    if (text.length > 300) return json({ e: 'big' }, 413);
    let d = null; try { d = JSON.parse(text); } catch (e) {}
    if (!d || typeof d.k !== 'string' || !KEY_RE.test(d.k)) return json({ e: 'bad' }, 400);
    const id = await idOf(d.k), st = store(env), L = await links(st);
    if (d.a === 'state') {
      if (L[id]) await boost(env, st, id, L[id].d);
      let bst = null;
      try { bst = JSON.parse((await st.get('dlbs:' + id)) || 'null'); } catch (e) {}
      if (bst) await st.set('dlbs:' + id, '');
      /* tr (2.66.2): tournaments need a linked Discord here (the same test as mayEnter in tsched.js: linking can be done) */
      return json({ linked: !!L[id], name: L[id] ? L[id].n || '' : '', tr: env.DISCORD_BOT_TOKEN ? 1 : 0, ...(Array.isArray(bst) ? { bst } : {}) });
    }
    if (d.a === 'slayer') { /* beat Claude on Hard (reported by the game, honor system): the Claude Slayer role, made the first time */
      if (!L[id] || !env.DISCORD_BOT_TOKEN) return json({ e: 'link' });
      const r = await giveSlayer(env, st, L[id].d);
      return json(r.ok ? { ok: 1 } : { e: r.e, ...(r.s ? { s: r.s } : {}) });
    }
    if (d.a !== 'code') return json({ e: 'bad' }, 400);
    const rider = await riderOf(env, id);
    if (!rider) return json({ e: 'norider' }, 404); /* the hub has not seen this rider yet: play a round first */
    const last = parseInt(await st.get('dlc-t:' + id), 10) || 0;
    if (Date.now() - last < 5000) return json({ e: 'slow' }, 429);
    let code = '';
    const rnd = crypto.getRandomValues(new Uint8Array(6));
    for (const b of rnd) code += ALPH[b % ALPH.length];
    await st.set('dlc:' + code, JSON.stringify({ id, t: Date.now() }));
    await st.set('dlc-t:' + id, String(Date.now()));
    return json({ code, ttl: CODE_TTL / 1000, linked: !!L[id] });
  } catch (e) { return json({ e: 'down' }, 503); }
}

/* Discord signs every interaction with the app's key; anything that does not verify is refused */
async function verified(request, body) {
  const sig = request.headers.get('X-Signature-Ed25519') || '', ts = request.headers.get('X-Signature-Timestamp') || '';
  if (!/^[a-f0-9]{128}$/.test(sig) || !ts) return false;
  const hexb = (h) => new Uint8Array(h.match(/../g).map((x) => parseInt(x, 16)));
  try {
    const key = await crypto.subtle.importKey('raw', hexb(PUBKEY), { name: 'Ed25519' }, false, ['verify']);
    return await crypto.subtle.verify({ name: 'Ed25519' }, key, hexb(sig), new TextEncoder().encode(ts + body));
  } catch (e) { return false; }
}
const say = (content) => json({ type: 4, data: { content, flags: 64, allowed_mentions: { parse: [] } } }); /* 64: only the person who typed it sees the reply */

/* POST /discord/interactions */
export async function interactions(request, env) {
  const body = await request.text();
  if (!(await verified(request, body)) && !(env.DISCORD_API_TEST && env.DISCORD_INTERACTIONS_TEST === '1')) return new Response('Bad signature', { status: 401 });
  let i = null; try { i = JSON.parse(body); } catch (e) {}
  if (!i) return new Response('Bad request', { status: 400 });
  if (i.type === 1) return json({ type: 1 }); /* Discord checking the endpoint */
  if (i.type !== 2) return say('Unknown action.');
  if (off(env) || !env.DISCORD_BOT_TOKEN) return say('Grid Runner Discord linking is switched off right now.');
  const member = i.member?.user?.id;
  if (!member || (i.guild_id && i.guild_id !== (env.DEGEN_GUILD || GUILD))) return say('Use this in Daetimeboy\'s Club.');
  const st = store(env), L = await links(st), name = i.data?.name;
  try {
    if (name === 'unlink' || name === 'gridunlink') {
      let n = 0;
      for (const [id, v] of Object.entries(L)) if (v.d === member) { delete L[id]; n++; }
      if (!n) return say('You have no Grid Runner rider linked.');
      await st.set('dlinks', JSON.stringify(L));
      await clearRoles(env, st, member);
      return say('Unlinked. Your Grid Rider role is gone. Link again any time with /gridlink.');
    }
    if (name === 'link' || name === 'gridlink') {
      const code = String(i.data?.options?.find((o) => o.name === 'code')?.value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      const raw = /^[A-Z0-9]{6}$/.test(code) ? await st.get('dlc:' + code) : '';
      let c = null; try { c = JSON.parse(raw || 'null'); } catch (e) {}
      if (!c || Date.now() - c.t > CODE_TTL) return say('That code is wrong or expired. In Grid Runner open Settings, press Link Discord, and type /gridlink with the new code within 15 minutes.');
      await st.set('dlc:' + code, '');
      const rider = await riderOf(env, c.id);
      if (!rider) return say('That rider was not found. Play a match in Grid Runner, then get a new code.');
      for (const [id, v] of Object.entries(L)) if (v.d === member && id !== c.id) delete L[id]; /* one rider per Discord member */
      const bo = await boost(env, st, c.id, member);
      if (bo) rider.lv = bo.to;
      const tier = tierOf(rider.lv | 0);
      const why = await setRole(env, st, member, tier);
      const dn = String(i.member?.nick || i.member?.user?.global_name || i.member?.user?.username || '').slice(0, 32);
      L[c.id] = { d: member, t: why ? -1 : tier, n: dn };
      let slayer = false;
      if ((rider.ex | 0) & EX_SLAYER) { /* they beat Claude on Hard before linking: the role is theirs now */
        slayer = !!(await giveSlayer(env, st, member)).ok;
        if (slayer) L[c.id].s = 1;
      }
      await st.set('dlinks', JSON.stringify(L));
      const gift = bo && bo.to > bo.from ? ` 🎁 Linking bonus: **+${bo.to - bo.from} levels** (${bo.from} → ${bo.to}).` : '';
      if (why) return say(`Linked to **${rider.nm}** (level ${rider.lv}).${gift} The bot could not give the role yet (${why}). It will try again within 2 hours.`);
      if (gift) return say(`Linked to **${rider.nm}**.${gift} You now have **${TIERS[tier][1]}**${slayer ? ' and **Claude Slayer**' : ''}.`);
      return say(`Linked to **${rider.nm}**, level ${rider.lv}. You now have **${TIERS[tier][1]}**${slayer ? ' and **Claude Slayer**' : ''}.`);
    }
    return say('Unknown command.');
  } catch (e) { return say('Grid Runner is busy. Try again in a moment.'); }
}

/* every 2 hours: register the commands once, then give each linked rider Grid Rider if they do not have it from the bot yet (a role that
   failed before, or a link stored with an old ladder tier) */
export async function linkTick(env) {
  if (off(env) || !env.DISCORD_BOT_TOKEN) return;
  const st = store(env);
  try {
    const want = JSON.stringify(COMMANDS);
    if ((await st.get('dlcmds')) !== want) {
      const r = await fetch(`${apiBase(env)}/applications/${env.DISCORD_APP_ID || APP}/guilds/${env.DEGEN_GUILD || GUILD}/commands`, { method: 'PUT', headers: bot(env), body: want });
      if (r.ok) await st.set('dlcmds', want); else console.log('link: register commands said', r.status);
    }
    const L = await links(st);
    let changed = false;
    for (const [id, v] of Object.entries(L)) {
      await boost(env, st, id, v.d); /* riders linked before 2.45 */
      const rider = await riderOf(env, id);
      if (!rider) continue;
      if (((rider.ex | 0) & EX_SLAYER) && !v.s && (await giveSlayer(env, st, v.d)).ok) { v.s = 1; changed = true; } /* beat Claude on Hard before linking, or on another device */
      const tier = tierOf(rider.lv | 0);
      if (tier === v.t) continue;
      if (!(await setRole(env, st, v.d, tier))) { v.t = tier; changed = true; }
    }
    if (changed) await st.set('dlinks', JSON.stringify(L));
  } catch (e) { console.log('link tick failed', String(e)); }
}

/* GET /dlink/setup: registers the slash commands, and makes Grid Rider if it is missing (in its color) and places it right under the
   bot's own role (and Live Degen), above Member, so a linked rider's name shows its color. Harmless to call again. */
const TCOL = [0x19e6ff];
export async function setupNow(env) {
  if (off(env) || !env.DISCORD_BOT_TOKEN) return json({ off: 1 });
  const st = store(env), api = apiBase(env), g = env.DEGEN_GUILD || GUILD, H = bot(env), res = {};
  const r = await fetch(`${api}/applications/${env.DISCORD_APP_ID || APP}/guilds/${g}/commands`, { method: 'PUT', headers: H, body: JSON.stringify(COMMANDS) });
  res.commands = r.status;
  if (r.ok) await st.set('dlcmds', JSON.stringify(COMMANDS));
  try {
    let rs = await (await fetch(`${api}/guilds/${g}/roles`, { headers: H })).json();
    if (!Array.isArray(rs)) return json({ ...res, roles: 'list failed' });
    const find = (n) => rs.find((q) => String(q.name || '').toLowerCase().includes(n.toLowerCase()));
    res.made = [];
    for (let i = 0; i < TIERS.length; i++) {
      if (find(TIERS[i][1])) continue;
      const m = await fetch(`${api}/guilds/${g}/roles`, { method: 'POST', headers: { ...H, 'X-Audit-Log-Reason': 'Grid Runner level roles' }, body: JSON.stringify({ name: TIERS[i][1], color: TCOL[i], permissions: '0', hoist: false, mentionable: false }) });
      if (m.ok) res.made.push(TIERS[i][1]);
    }
    rs = await (await fetch(`${api}/guilds/${g}/roles`, { headers: H })).json();
    const me = rs.find((q) => q.tags && q.tags.bot_id === (env.DISCORD_APP_ID || APP)) || rs.find((q) => /grid runner bot/i.test(q.name || ''));
    const botTop = me ? me.position : 0;
    if (botTop > 1) {
      const tiers = TIERS.map(([, n]) => find(n)).filter(Boolean).reverse(); /* the TIERS roles (only Grid Rider since 2.77.1) */
      const below = rs.filter((q) => q.position < botTop && q.position > 0).sort((a, b) => b.position - a.position);
      const live = below.filter((q) => /live degen/i.test(q.name || ''));
      const rest = below.filter((q) => !tiers.includes(q) && !live.includes(q));
      const order = [...live, ...tiers, ...rest];
      const body = order.map((q, i) => ({ id: q.id, position: botTop - 1 - i })).filter((x) => x.position > 0);
      const p = await fetch(`${api}/guilds/${g}/roles`, { method: 'PATCH', headers: { ...H, 'X-Audit-Log-Reason': 'Grid Runner level roles order' }, body: JSON.stringify(body) });
      res.order = p.status;
    }
    await roleIds(env, st, true);
  } catch (e) { res.err = String(e); }
  return json(res);
}

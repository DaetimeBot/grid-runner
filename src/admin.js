/* The owner's Admin panel (2.74). POST /admin { k, a, ... }: k is the rider's private key, and nothing happens unless it hashes to an
   owner's rider id (src/owner.js), so only Cook's own browser can use it.

   What it can do (a):
     cfg                                  the current settings: { boost, mutes, bans, rules } and the last grants
     who                                  every rider in the public arenas right now: { room, id, by, nm, lv }
     ann    { m }                         a message on every rider's screen in every public arena
     boost  { min }                       Double XP for min minutes (15 to 240) on top of everything else; 0 stops it
     mute   { by, nm, on }                stops (on: 1) or allows a device's chat everywhere
     ban    { by, nm, min }               removes a device from every arena and keeps it out for min minutes (0: kick, out for 2 minutes;
                                          -1: until unbanned). Riders are known to the arena by device (gr-uid), not by account
     unban  { by }
     find   { nm }                        riders with that name (accounts): [{ id, nm, lv }]
     xp     { id, lv }                    gives a rider lv levels (1 to 20) of XP; the game takes it at its next sync
     coins  { id, n }                     pays a rider's linked Discord n casino coins (1 to 100,000), logged
     rules  { w, b, i }                   public arena rules: first to w derezzes (10 to 100, 0: normal), bots off (b: 0), items off (i: 0);
                                          rules: null puts everything back
   The settings live in the Status store under 'admcfg' and every public arena gets them at once (Arena.admPush in src/worker.js);
   an arena also reads them when it wakes, and lobbies (tournaments) read them each minute. */
import { idOf, cleanName } from './board.js';
import { ownerIds } from './owner.js';
import { payCoins } from './chal.js';
import { mask } from './filter.js';

const HDR = { 'Cache-Control': 'no-store', 'Content-Type': 'application/json' };
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: HDR });
const store = (env) => env.STATUS.get(env.STATUS.idFromName('global'));
const hub = (env) => env.HUB.get(env.HUB.idFromName('global'));
export const MAIN_ROOMS = ['main-1', 'main-2', 'main-3', 'main-4', 'main-5', 'main-6'];
const BY = /^[a-zA-Z0-9_-]{4,40}$/, RID = /^[a-f0-9]{16}$/;

export async function admCfg(st) {
  let c = {};
  try { c = JSON.parse((await st.get('admcfg')) || '{}') || {}; } catch (e) {}
  return { boost: +c.boost || 0, mutes: c.mutes || {}, bans: c.bans || {}, rules: c.rules || null };
}
/* drop what has run out, so the list does not grow forever */
function prune(c, t) {
  if (c.boost && c.boost < t) c.boost = 0;
  for (const [k, v] of Object.entries(c.bans)) if (v.u > 0 && v.u < t) delete c.bans[k];
  return c;
}
/* the message every arena gets: the public part (Double XP time left, rules) and the private lists */
export const admPublic = (c, t) => ({ bx: c.boost > t ? c.boost - t : 0, ru: c.rules || null });

export async function adminRoute(request, env, originOk, ctx, arenaOf) {
  if (request.method !== 'POST') return json({ e: 'method' }, 405);
  if (!originOk) return json({ e: 'origin' }, 403);
  let d;
  try { const text = await request.text(); if (text.length > 2000) return json({ e: 'big' }, 413); d = JSON.parse(text); } catch (e) { return json({ e: 'bad' }, 400); }
  const k = d && typeof d.k === 'string' ? d.k : '';
  if (!/^[a-z0-9]{24,32}$/.test(k) || !ownerIds(env).includes(await idOf(k))) return json({ e: 'owner' }, 403);
  const st = store(env), t = Date.now(), a = String(d.a || '');
  const c = prune(await admCfg(st), t);
  const save = async (extra) => {
    await st.set('admcfg', JSON.stringify(c));
    const msg = { cfg: c, pub: admPublic(c, t), ...(extra || {}) };
    await Promise.all(MAIN_ROOMS.map((r) => arenaOf(r).admPush(msg).catch(() => {})));
  };
  const log = async (line) => {
    let L = [];
    try { L = JSON.parse((await st.get('admlog')) || '[]'); } catch (e) {}
    L.unshift({ t, line });
    await st.set('admlog', JSON.stringify(L.slice(0, 40)));
  };
  const rider = async (id) => (RID.test(id || '') ? hub(env).one('SELECT id, nm, lv FROM pl WHERE id = ?', id).catch(() => null) : null);

  switch (a) {
    case 'cfg': {
      let L = [];
      try { L = JSON.parse((await st.get('admlog')) || '[]'); } catch (e) {}
      return json({ ok: 1, cfg: c, now: t, log: L });
    }
    case 'who': {
      const out = [];
      await Promise.all(MAIN_ROOMS.map(async (r) => { try { for (const p of await arenaOf(r).admWho()) out.push({ room: r, ...p }); } catch (e) {} }));
      return json({ ok: 1, list: out });
    }
    case 'ann': {
      const m = String(d.m || '').replace(/\s+/g, ' ').trim().slice(0, 160);
      if (!m) return json({ e: 'empty' });
      await save({ ann: mask(m) });
      await log('Announcement: ' + m);
      return json({ ok: 1 });
    }
    case 'boost': {
      const min = Math.round(+d.min || 0);
      if (min !== 0 && (min < 15 || min > 240)) return json({ e: 'bad' }, 400);
      c.boost = min ? t + min * 60000 : 0;
      await save();
      await log(min ? `Double XP for ${min} minutes` : 'Double XP stopped');
      return json({ ok: 1, cfg: c });
    }
    case 'mute': {
      const by = String(d.by || '');
      if (!BY.test(by)) return json({ e: 'bad' }, 400);
      const nm = cleanName(d.nm) || 'Rider';
      if (d.on) c.mutes[by] = { nm, t }; else delete c.mutes[by];
      await save();
      await log((d.on ? 'Muted ' : 'Unmuted ') + nm);
      return json({ ok: 1, cfg: c });
    }
    case 'ban': {
      const by = String(d.by || ''), min = Math.round(+d.min || 0);
      if (!BY.test(by) || min < -1 || min > 525600) return json({ e: 'bad' }, 400);
      const nm = cleanName(d.nm) || 'Rider';
      c.bans[by] = { nm, t, u: min === -1 ? -1 : t + (min || 2) * 60000 };
      await save({ kick: by });
      await log(min === 0 ? 'Kicked ' + nm : min === -1 ? 'Banned ' + nm + ' until unbanned' : `Banned ${nm} for ${min} minutes`);
      return json({ ok: 1, cfg: c });
    }
    case 'unban': {
      const by = String(d.by || '');
      const nm = (c.bans[by] && c.bans[by].nm) || 'Rider';
      delete c.bans[by];
      await save();
      await log('Unbanned ' + nm);
      return json({ ok: 1, cfg: c });
    }
    case 'find': {
      const nm = cleanName(d.nm);
      if (!nm) return json({ ok: 1, list: [] });
      let L = [];
      try { L = await hub(env).all('SELECT id, nm, lv FROM pl WHERE nm = ? COLLATE NOCASE ORDER BY lv DESC LIMIT 8', nm); } catch (e) {}
      return json({ ok: 1, list: L || [] });
    }
    case 'xp': {
      const lv = Math.round(+d.lv || 0), r = await rider(String(d.id || ''));
      if (!r) return json({ e: 'rider' }, 404);
      if (lv < 1 || lv > 20) return json({ e: 'bad' }, 400);
      const g = await hub(env).admXp(r.id, lv);
      if (!g) return json({ e: 'rider' }, 404);
      await log(`Gave ${r.nm} ${lv} level${lv > 1 ? 's' : ''} (level ${g.from} to ${g.to})`);
      return json({ ok: 1, ...g, nm: r.nm });
    }
    case 'coins': {
      const n = Math.round(+d.n || 0), r = await rider(String(d.id || ''));
      if (!r) return json({ e: 'rider' }, 404);
      if (n < 1 || n > 100000) return json({ e: 'bad' }, 400);
      if (!env.UNB_TOKEN) return json({ e: 'off' });
      let L = {};
      try { L = JSON.parse((await st.get('dlinks')) || '{}'); } catch (e) {}
      const member = L[r.id] && L[r.id].d;
      if (!member) return json({ e: 'link', nm: r.nm });
      const p = await payCoins(env, member, n, `Grid Runner: a gift from the owner to ${r.nm}`);
      if (!p.ok) return json({ e: 'pay' }, 502);
      await log(`Gave ${r.nm} ${n.toLocaleString('en-US')} casino coins`);
      return json({ ok: 1, nm: r.nm, n });
    }
    case 'rules': {
      if (d.rules === null) c.rules = null;
      else {
        const w = Math.round(+d.w || 0);
        if (w !== 0 && (w < 10 || w > 100)) return json({ e: 'bad' }, 400);
        const ru = {};
        if (w) ru.w = w;
        if (d.b === 0) ru.b = 0;
        if (d.i === 0) ru.i = 0;
        c.rules = Object.keys(ru).length ? ru : null;
      }
      await save();
      await log(c.rules ? 'Arena rules: ' + [c.rules.w ? 'first to ' + c.rules.w : '', c.rules.b === 0 ? 'no bots' : '', c.rules.i === 0 ? 'no items' : ''].filter(Boolean).join(', ') : 'Arena rules back to normal');
      return json({ ok: 1, cfg: c });
    }
    default:
      return json({ e: 'bad' }, 400);
  }
}
/* for an arena: is this device banned or muted now */
export const admBanned = (c, by, t) => !!(c && by && c.bans && c.bans[by] && (c.bans[by].u === -1 || c.bans[by].u > t));
export const admMuted = (c, by) => !!(c && by && c.mutes && c.mutes[by]);

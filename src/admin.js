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
   2.75:
     warn   { by, nm, m }                 a warning only that device sees (it has to press OK); { n } connections reached, or { e: 'gone' }
     chat   {}                            the last chat lines of every public arena, newest first: [{ room, t, nm, by, id, m, mu }]
     ban    { by?, id?, nm, min }         by bans the device, id (a rider id) the rider on any device; the arena learns a rider's id from
                                          the key every game now sends ({ t: 'o' }), so a banned rider on a new phone is removed too
     unban  { by?, id? }                  lifts both halves of a ban
     name   { id, on }                    resets a rider's name (everyone sees "Rider", src/admhide.js) or puts it back (on: 0)
     stats  {}                            online now, today's peak, riders seen today and this week, new accounts this week, top levels
     card   { id }                        one rider: level, XP, last seen, board numbers, Discord linked, online now, bans, mutes, log
   2.76:
     ann    { m, dc, ev }                 dc: 1 also posts it in Discord (#gr-updates), ev: 1 with @everyone
     sched  { at, min }                   Double XP later: starts at at (5 minutes to 14 days ahead) for min minutes (15 to 240); up to 6.
                                          The minute cron (admTick) tells every arena and posts @everyone in Discord when one starts
     unsched { at }                       drops one
     ev     { kind, min, by?, nm? }          an event in every public arena for min minutes (5 to 30): storm (item boxes come back 4 times as
                                          fast), speed (everyone 25% faster), bounty (by: that device; every derez of them pays bonus XP);
                                          kind: '' stops it
     cup    { min, pw, pr, t? }           an Owner's Cup tournament min minutes from now (5 to 60), pw coins to the champion (1,000 to
                                          100,000), pr to every other rider (0 to 25,000); src/tsched.js cupMake
     gift   { lv?, n? }                   every rider online now (one per rider, the owner left out) gets lv levels (1 to 5) and/or n casino
                                          coins (1 to 10,000; riders with Discord linked)
   2.82:
     health { versions }                  aggregate crash, lag and performance data for up to three releases
     rulesState { room }                  active and pending rules for 'all' or one public room
     queueRules { room, w, b, i }         replace the queue at each selected arena's next finish
     cancelRules { room }                 clear the queue without changing the current match
   The queues and local overrides live in each Arena. Global settings live in Status under 'admcfg' and are pushed to every arena;
   an arena also reads them when it wakes, and lobbies (tournaments) read them each minute. */
import { idOf, cleanName } from './board.js';
import { ownerIds } from './owner.js';
import { payCoins } from './chal.js';
import { mask } from './filter.js';
import { hiddenSet, HIDDEN_NM } from './admhide.js';
import { dayKey } from './daytime.js';
import { post } from './discord.js';
import { cupMake } from './tsched.js';

const HDR = { 'Cache-Control': 'no-store', 'Content-Type': 'application/json' };
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: HDR });
const store = (env) => env.STATUS.get(env.STATUS.idFromName('global'));
const hub = (env) => env.HUB.get(env.HUB.idFromName('global'));
const board = (env) => env.BOARD.get(env.BOARD.idFromName('global'));
const msg160 = (v) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, 160);
export const MAIN_ROOMS = ['main-1', 'main-2', 'main-3', 'main-4', 'main-5', 'main-6'];
const BY = /^[a-zA-Z0-9_-]{4,40}$/, RID = /^[a-f0-9]{16}$/;

export async function admCfg(st) {
  /* Status.get returns '' for a missing key. An outage or damaged JSON must never look like a reset. */
  const raw = await st.get('admcfg');
  const c = raw === '' ? {} : JSON.parse(raw);
  if (!c || typeof c !== 'object' || Array.isArray(c) || ('ruleRev' in c && typeof c.ruleRev !== 'string')) throw new Error('Invalid admin settings');
  return { boost: +c.boost || 0, mutes: c.mutes || {}, bans: c.bans || {}, rbans: c.rbans || {}, names: c.names || {}, rules: c.rules || null, ruleRev: c.ruleRev || '', sched: Array.isArray(c.sched) ? c.sched : [], ev: c.ev || null };
}
/* An empty object queues normal rules. null means there is nothing queued. */
function matchRules(d) {
  const w = d.w ?? 0;
  if (!Number.isInteger(w) || (w !== 0 && (w < 10 || w > 100))) return null;
  if ([d.b, d.i].some((v) => v !== undefined && v !== 0 && v !== 1)) return null;
  return { ...(w && w !== 30 ? { w } : {}), ...(d.b === 0 ? { b: 0 } : {}), ...(d.i === 0 ? { i: 0 } : {}) };
}
/* drop what has run out, so the list does not grow forever */
function prune(c, t) {
  if (c.boost && c.boost < t) c.boost = 0;
  for (const [k, v] of Object.entries(c.bans)) if (v.u > 0 && v.u < t) delete c.bans[k];
  for (const [k, v] of Object.entries(c.rbans)) if (v.u > 0 && v.u < t) delete c.rbans[k];
  c.sched = c.sched.filter((s) => s.a + s.min * 60000 > t);
  if (c.ev && c.ev.u < t) c.ev = null;
  return c;
}
/* the message every arena gets: the public part (Double XP time left, rules) and the private lists */
/* 2.76: Double XP ends at the later of the one on now and any scheduled one running; ev: the arena event, with ms left */
export function admBoostEnd(c, t) {
  let e = c.boost > t ? c.boost : 0;
  for (const s of c.sched || []) if (s.a <= t && s.a + s.min * 60000 > t) e = Math.max(e, s.a + s.min * 60000);
  return e;
}
export const admPublic = (c, t) => {
  const e = admBoostEnd(c, t), v = c.ev && c.ev.u > t ? c.ev : null;
  return { bx: e > t ? e - t : 0, ru: c.rules || null, ev: v ? { k: v.k, ms: v.u - t, ...(v.by ? { by: v.by, nm: v.nm } : {}) } : null };
};
const siteOf = async (st) => { try { return (await st.get('site')) || ''; } catch (e) { return ''; } };
const minTxt = (min) => (min >= 60 ? (min % 60 ? `${(min / 60).toFixed(1)} hours` : `${min / 60} hour${min > 60 ? 's' : ''}`) : `${min} minutes`);
/* 2.76: every minute (the cron in src/worker.js): a scheduled Double XP that has just started is pushed to every arena and posted once */
export async function admTick(env, arenaOf) {
  try {
    if (!env.STATUS) return;
    const st = store(env), t = Date.now(), c = prune(await admCfg(st), t);
    const due = c.sched.filter((s) => s.a <= t && !s.p);
    if (!due.length) return;
    for (const s of due) s.p = 1;
    await st.set('admcfg', JSON.stringify(c));
    const msg = { cfg: c, pub: admPublic(c, t) };
    await Promise.all(MAIN_ROOMS.map((r) => arenaOf(r).admPush(msg).catch(() => {})));
    const site = await siteOf(st);
    for (const s of due) await post(env, `@everyone ⚡ **Double XP is on now** for ${minTxt(s.min)}!${site ? ' Ride: ' + site : ''}`, { ...(site ? { site } : {}), ch: 'updates', everyone: true });
  } catch (e) { console.log('admin tick failed', String(e && e.message || e).slice(0, 200)); }
}

export async function adminRoute(request, env, originOk, ctx, arenaOf) {
  if (request.method !== 'POST') return json({ e: 'method' }, 405);
  if (!originOk) return json({ e: 'origin' }, 403);
  let d;
  try { const text = await request.text(); if (text.length > 2000) return json({ e: 'big' }, 413); d = JSON.parse(text); } catch (e) { return json({ e: 'bad' }, 400); }
  const k = d && typeof d.k === 'string' ? d.k : '';
  if (!/^[a-z0-9]{24,32}$/.test(k) || !ownerIds(env).includes(await idOf(k))) return json({ e: 'owner' }, 403);
  const st = store(env), t = Date.now(), a = String(d.a || '');
  let c;
  try { c = prune(await admCfg(st), t); }
  catch { return json({ e: 'down' }, 503); }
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
  const allWho = async () => {
    const out = [];
    await Promise.all(MAIN_ROOMS.map(async (r) => { try { for (const p of await arenaOf(r).admWho()) out.push({ room: r, ...p }); } catch (e) {} }));
    return out;
  };
  const isOwner = (id) => ownerIds(env).includes(id);

  switch (a) {
    case 'health': {
      const versions = d.versions;
      if (!Array.isArray(versions) || !versions.length || versions.length > 3 ||
          versions.some((v) => typeof v !== 'string' || !/^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(v))) return json({ e: 'bad' }, 400);
      try { return json({ ok: 1, rows: await st.releaseHealth(versions) }); }
      catch { return json({ e: 'down' }, 503); }
    }
    case 'rulesState':
    case 'queueRules':
    case 'cancelRules': {
      if (d.room !== 'all' && !MAIN_ROOMS.includes(d.room)) return json({ e: 'bad' }, 400);
      const rooms = d.room === 'all' ? MAIN_ROOMS : [d.room];
      const rules = a === 'queueRules' ? matchRules(d) : null;
      if (a === 'queueRules' && !rules) return json({ e: 'bad' }, 400);
      const states = await Promise.all(rooms.map(async (room) => {
        try { return { room, ...await arenaOf(room).admRules(a, rules, c.ruleRev) }; }
        catch { return { room, unavailable: true }; }
      }));
      const failed = states.filter((s) => s.unavailable);
      if (a !== 'rulesState' && failed.length !== rooms.length)
        await log((a === 'queueRules' ? 'Queued rules' : 'Cancelled queued rules') + ' for ' + states.filter((s) => !s.unavailable).map((s) => s.room).join(', '));
      return json(failed.length ? { e: 'partial', states } : { ok: 1, states });
    }
    case 'cfg': {
      let L = [];
      try { L = JSON.parse((await st.get('admlog')) || '[]'); } catch (e) {}
      return json({ ok: 1, cfg: c, now: t, log: L });
    }
    case 'who': {
      return json({ ok: 1, list: await allWho() });
    }
    case 'ann': {
      const m = String(d.m || '').replace(/\s+/g, ' ').trim().slice(0, 160);
      if (!m) return json({ e: 'empty' });
      await save({ ann: mask(m) });
      let dc = 0;
      if (d.dc) { const site = await siteOf(st); dc = (await post(env, `${d.ev ? '@everyone ' : ''}📣 **From the owner:** ${mask(m)}${site ? '\n' + site : ''}`, { ...(site ? { site } : {}), ch: 'updates', everyone: !!d.ev })) ? 1 : 0; }
      await log('Announcement' + (d.dc ? (dc ? ' (and Discord' + (d.ev ? ', @everyone' : '') + ')' : ' (Discord did not take it)') : '') + ': ' + m);
      return json({ ok: 1, dc });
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
      const by = String(d.by || ''), id = String(d.id || '');
      if (!BY.test(by)) return json({ e: 'bad' }, 400);
      const nm = cleanName(d.nm) || 'Rider';
      if (d.on) c.mutes[by] = { nm, t, ...(RID.test(id) ? { id } : {}) }; else delete c.mutes[by];
      await save();
      await log((d.on ? 'Muted ' : 'Unmuted ') + nm);
      return json({ ok: 1, cfg: c });
    }
    case 'ban': {
      const by = BY.test(String(d.by || '')) ? String(d.by) : '', id = RID.test(String(d.id || '')) ? String(d.id) : '', min = Math.round(+d.min || 0);
      if ((!by && !id) || min < -1 || min > 525600) return json({ e: 'bad' }, 400);
      if (id && isOwner(id)) return json({ e: 'self' });
      const nm = cleanName(d.nm) || 'Rider', v = { nm, t, u: min === -1 ? -1 : t + (min || 2) * 60000 };
      if (by) c.bans[by] = { ...v, ...(id ? { id } : {}) };
      if (id) c.rbans[id] = { ...v, ...(by ? { by } : {}) };
      await save();
      await log(min === 0 ? 'Kicked ' + nm : min === -1 ? 'Banned ' + nm + ' until unbanned' : `Banned ${nm} for ${min} minutes`);
      return json({ ok: 1, cfg: c });
    }
    case 'unban': {
      let by = String(d.by || ''), id = String(d.id || '');
      const b = c.bans[by], rb = c.rbans[id];
      if (b && b.id) id = id || b.id;
      if (rb && rb.by) by = by || rb.by;
      const nm = (c.bans[by] && c.bans[by].nm) || (c.rbans[id] && c.rbans[id].nm) || 'Rider';
      delete c.bans[by];
      delete c.rbans[id];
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
      const ru = d.rules === null ? {} : matchRules(d);
      if (!ru) return json({ e: 'bad' }, 400);
      c.rules = Object.keys(ru).length ? ru : null;
      /* Only an explicit global reset/apply supersedes the rooms' local rules and queues. */
      c.ruleRev = crypto.randomUUID();
      await save();
      await log(c.rules ? 'Arena rules: ' + [c.rules.w ? 'first to ' + c.rules.w : '', c.rules.b === 0 ? 'no bots' : '', c.rules.i === 0 ? 'no items' : ''].filter(Boolean).join(', ') : 'Arena rules back to normal');
      return json({ ok: 1, cfg: c });
    }
    /* ===== 2.75 ===== */
    case 'warn': {
      const by = String(d.by || ''), m = msg160(d.m);
      if (!BY.test(by)) return json({ e: 'bad' }, 400);
      if (!m) return json({ e: 'empty' });
      const nm = cleanName(d.nm) || 'Rider';
      /* summed after all are back: n += await ... would read n before each wait and lose counts */
      const got = await Promise.all(MAIN_ROOMS.map((r) => arenaOf(r).admTo(by, { w: mask(m) }).catch(() => 0)));
      const n = got.reduce((a, x) => a + (x | 0), 0);
      if (!n) return json({ e: 'gone' });
      await log(`Warned ${nm}: ${m}`);
      return json({ ok: 1, n });
    }
    case 'chat': {
      const out = [];
      await Promise.all(MAIN_ROOMS.map(async (r) => { try { for (const x of await arenaOf(r).admChat()) out.push({ room: r, ...x }); } catch (e) {} }));
      out.sort((a, b) => b.t - a.t);
      return json({ ok: 1, list: out.slice(0, 80) });
    }
    case 'name': {
      if (isOwner(String(d.id || ''))) return json({ e: 'self' });
      const r = await rider(String(d.id || ''));
      if (!r) return json({ e: 'rider' }, 404);
      const was = c.names[r.id];
      if (d.on) c.names[r.id] = { nm: was ? was.nm : r.nm, t };
      else delete c.names[r.id];
      const nm = d.on ? HIDDEN_NM : was ? was.nm : r.nm;
      hiddenSet(c.names);
      await Promise.all([board(env).admNm(r.id, nm).catch(() => {}), hub(env).admNm(r.id, nm).catch(() => {})]);
      await save();
      const real = was ? was.nm : r.nm;
      await log(d.on ? `Reset ${real}'s name (shown as Rider)` : `Gave ${real} their name back`);
      return json({ ok: 1, cfg: c, nm: real });
    }
    case 'stats': {
      const who = await allWho(), wk = t - 7 * 86400000, H = hub(env);
      const seen = new Set(), riding = new Set();
      for (const w of who) { const k = w.rid || w.by || w.id; seen.add(k); if (w.on) riding.add(k); }
      let n = null, top = [], fresh = 0;
      try { n = await H.one('SELECT COUNT(*) AS n, SUM(seen > ?) AS d, SUM(seen > ?) AS w FROM pl', t - 86400000, wk); } catch (e) {}
      try { top = await H.all('SELECT id, nm, lv FROM pl WHERE seen > ? ORDER BY xp DESC LIMIT 5', wk); } catch (e) {}
      try { fresh = await board(env).admNew(wk); } catch (e) {}
      const peak = Math.max(parseInt(await st.get('peak:' + dayKey(t)), 10) || 0, riding.size);
      return json({ ok: 1, on: seen.size, riding: riding.size, peak, today: (n && n.d) | 0, week: (n && n.w) | 0, all: (n && n.n) | 0, fresh, top });
    }
    case 'card': {
      const id = String(d.id || '');
      if (!RID.test(id)) return json({ e: 'bad' }, 400);
      let p = null, b = null, pf = null;
      try { p = await hub(env).one('SELECT id, nm, lv, xp, seen, room, hide FROM pl WHERE id = ?', id); } catch (e) {}
      if (!p) return json({ e: 'rider' }, 404);
      try { b = await board(env).one(id); } catch (e) {}
      try { pf = await board(env).profile(id); } catch (e) {}
      let links = {}, L = [];
      try { links = JSON.parse((await st.get('dlinks')) || '{}'); } catch (e) {}
      try { L = JSON.parse((await st.get('admlog')) || '[]'); } catch (e) {}
      const real = c.names[id] ? c.names[id].nm : p.nm;
      const online = (await allWho()).filter((w) => w.rid === id).map((w) => ({ room: w.room, by: w.by, on: w.on }));
      const devBans = Object.entries(c.bans).filter(([, v]) => v.id === id).map(([by, v]) => ({ by, u: v.u }));
      const mutes = Object.entries(c.mutes).filter(([, v]) => v.id === id).map(([by]) => by);
      return json({
        ok: 1, id, nm: real, shown: p.nm, lv: p.lv, xp: p.xp, seen: p.seen, room: p.room, owner: isOwner(id) ? 1 : 0,
        kills: b ? b.kills | 0 : 0, life: b ? b.life || 0 : 0, rw: b ? b.rw | 0 : 0, tw: b ? b.tw | 0 : 0, acct: pf ? 1 : 0, since: pf ? pf.since : 0,
        discord: links[id] ? 1 : 0, online, ban: c.rbans[id] || null, devBans, mutes, hidden: c.names[id] ? 1 : 0,
        log: L.filter((x) => x.line.includes(real)).slice(0, 8),
      });
    }
    /* ===== 2.76 ===== */
    case 'sched': {
      const at = Math.round(+d.at || 0), min = Math.round(+d.min || 0);
      const ahead = parseInt(env.ADM_AHEAD_MS, 10) > 0 ? parseInt(env.ADM_AHEAD_MS, 10) : 4 * 60000; /* the tests cannot wait minutes */
      if (!(at >= t + ahead && at <= t + 14 * 86400000) || min < 15 || min > 240) return json({ e: 'bad' }, 400);
      if (c.sched.length >= 6) return json({ e: 'many' });
      c.sched.push({ a: at, min, p: 0 });
      c.sched.sort((x, y) => x.a - y.a);
      await save();
      const site = await siteOf(st);
      await post(env, `⚡ **Double XP** is coming <t:${Math.floor(at / 1000)}:F> (<t:${Math.floor(at / 1000)}:R>), for ${minTxt(min)}.`, { ...(site ? { site } : {}), ch: 'updates' });
      await log(`Scheduled Double XP for ${minTxt(min)}, ${new Date(at).toISOString().slice(0, 16).replace('T', ' ')} UTC`);
      return json({ ok: 1, cfg: c });
    }
    case 'unsched': {
      const at = Math.round(+d.at || 0), n = c.sched.length;
      c.sched = c.sched.filter((s) => s.a !== at);
      if (c.sched.length === n) return json({ e: 'bad' }, 400);
      await save();
      await log('Dropped a scheduled Double XP');
      return json({ ok: 1, cfg: c });
    }
    case 'ev': {
      const kind = String(d.kind || ''), min = Math.round(+d.min || 0); /* d.k is the owner's key */
      if (!kind) {
        c.ev = null;
        await save();
        await log('Arena event stopped');
        return json({ ok: 1, cfg: c });
      }
      if (!['storm', 'speed', 'bounty'].includes(kind) || min < 5 || min > 30) return json({ e: 'bad' }, 400);
      const by = String(d.by || ''), nm = cleanName(d.nm) || 'Rider';
      if (kind === 'bounty' && !BY.test(by)) return json({ e: 'bad' }, 400);
      c.ev = { k: kind, u: t + min * 60000, ...(kind === 'bounty' ? { by, nm } : {}) };
      await save();
      await log((kind === 'storm' ? 'Item storm' : kind === 'speed' ? 'Speed round' : 'Bounty on ' + nm) + ` for ${min} minutes`);
      return json({ ok: 1, cfg: c });
    }
    case 'cup': {
      const min = Math.round(+d.min || 0), pw = Math.round(+d.pw || 0), pr = Math.round(+d.pr || 0);
      if (min < 5 || min > 60 || pw < 1000 || pw > 100000 || pr < 0 || pr > 25000) return json({ e: 'bad' }, 400);
      const me = await idOf(k), r = await rider(me);
      const title = String(d.t || '').replace(/[^\w '!&.,:-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40) || "Owner's Cup";
      const x = await cupMake(env, { min, pw, pr, h: me, hn: (r && r.nm) || 'Cook', title: mask(title) });
      if (x.e) return json({ e: x.e });
      await log(`${title}: starts in ${min} minutes, ${pw.toLocaleString('en-US')} coins to the champion, ${pr.toLocaleString('en-US')} to every rider`);
      return json({ ok: 1, id: x.id, at: x.at });
    }
    case 'gift': {
      const lv = Math.round(+d.lv || 0), n = Math.round(+d.n || 0);
      if ((!lv && !n) || lv < 0 || lv > 5 || n < 0 || n > 10000) return json({ e: 'bad' }, 400);
      if (n && !env.UNB_TOKEN) return json({ e: 'off' });
      const ids = [...new Set((await allWho()).map((w) => w.rid).filter((id) => RID.test(id || '') && !isOwner(id)))].slice(0, 60);
      if (!ids.length) return json({ e: 'nobody' });
      let links = {};
      try { links = JSON.parse((await st.get('dlinks')) || '{}'); } catch (e) {}
      let xp = 0, paid = 0, nolink = 0, fail = 0;
      const paidTo = new Set();
      for (const id of ids) {
        if (lv) { try { if (await hub(env).admXp(id, lv)) xp++; } catch (e) {} }
        if (n) {
          const member = links[id] && links[id].d;
          if (!member) { nolink++; continue; }
          if (paidTo.has(member)) continue; /* one Discord member, one gift */
          paidTo.add(member);
          const p = await payCoins(env, member, n, 'Grid Runner: a gift from the owner to everyone online');
          if (p.ok) paid++; else fail++;
        }
      }
      const what = [lv ? `${lv} level${lv > 1 ? 's' : ''}` : '', n ? `${n.toLocaleString('en-US')} casino coins` : ''].filter(Boolean).join(' and ');
      await save({ ann: `The owner gave everyone online ${what}!` });
      await log(`Gift to everyone online: ${what} (${lv ? xp + ' got levels' : ''}${lv && n ? ', ' : ''}${n ? paid + ' got coins, ' + nolink + ' not linked' : ''})`);
      return json({ ok: 1, riders: ids.length, xp, paid, nolink, fail });
    }
    default:
      return json({ e: 'bad' }, 400);
  }
}
/* for an arena: is this device banned or muted now */
export const admBanned = (c, by, t) => !!(c && by && c.bans && c.bans[by] && (c.bans[by].u === -1 || c.bans[by].u > t));
export const admRidBanned = (c, id, t) => !!(c && id && c.rbans && c.rbans[id] && (c.rbans[id].u === -1 || c.rbans[id].u > t));
export const admHidden = (c, id) => !!(c && id && c.names && c.names[id]);
export const admMuted = (c, by) => !!(c && by && c.mutes && c.mutes[by]);

/* Scheduled tournaments (2.26).

   A rider schedules a tournament for later: in 10, 15 or 30 minutes, in an hour, or at a date and time up to 14 days ahead. Other
   riders sign up for it from the main menu, and can sign up for as many as they like. Each one has its own match code (the code of
   the private lobby it will run in). When the start time comes, the host opens the lobby (the game does it for them if they are on
   the menu), and everyone signed up is told and pulled in. If the host has not opened it 3 minutes after the start, any rider who
   signed up can take it over and host it.

   Kept in the Status Durable Object under 'tsch' (one small JSON list). Riders are identified by their rider key, as for the
   leaderboard and challenges (src/board.js idOf), so only the host can cancel and nobody can sign up as someone else.

   POST /tsched { a: 'list', k? }                         -> { now, list: [...] }
   POST /tsched { a: 'make', k, n, t, at, mx }            -> { ok, id }   (n: rider name, t: title, at: start in ms, mx: 2..64 riders, 0 or left out = no limit)
   POST /tsched { a: 'join' | 'leave' | 'cancel' | 'open', k, n, id }
   When the Discord webhook is set, a new tournament is announced there with its start time and a sign-up link (site/?s=ID), again about
   10 minutes before, once more when it starts if the lobby is still closed, and when the host opens the lobby, with a join link
   (site/?m=ID). If nobody but the host has signed up by the start time, it is called off: it leaves the list, the lobby cannot be
   opened, and nothing more is posted (2.38.2). The reminders are driven by a cron that runs every minute (tschedTick), so they come on time with nobody on the menu.
   2.66: signing up ('join') and scheduling ('make', which signs the host up) need an account and a linked Discord: { e: 'acct' } or
   { e: 'discord' } otherwise. Riders already on a list stay on it. Each check is skipped while its feature is off on the server
   (ACCT_OFF; Discord linking off or without its bot token), as nobody could meet it then.

   The Daily Tournament (2.72): the server schedules one itself every day at 6 PM Alaska time (DAILY_H, DAILY_TZ, daylight saving
   included). It goes on the list DAILY_AHEAD before the start (d: 1 marks it), with an @everyone post in #tournaments, and the 10 minute
   reminder pings @everyone too (DAILY_PING = 0 turns the pings off; DAILY = 0 stops the daily). Riders sign up as for any other. It has no
   fixed host: the owner (DAILY_HOST, a rider id, or a list) hosts whenever signed up, otherwise the first rider who signed up does, and the
   host moves on if that rider leaves the list. Nobody can cancel it, and it is called off like any other if fewer than 2 sign up.
   Prize, paid by the server in casino coins (UnbelievaBoat): DAILY_WIN (10,000) to the champion, DAILY_RIDE (2,500) to every other rider
   in the roster. The lobby's own Arena (src/worker.js, dailyWatch) keeps each roster rider's connection secrets and, when the final is
   over, the result. The rider's game then claims:
   POST /tsched { a: 'dclaim', k, n, id, tok }  -> { ok, coins, win } or { e: 'link' | 'notin' | 'wait' | 'notyou' | 'done' | 'late' | 'pay' | 'off' }
   Paid once per rider and once per Discord member a day, only to riders who signed up for it, and the champion's prize only to the rider
   whose name is the champion's in the final results. DAILY_PAY = 0 turns paying off. DAILY_IN_MS (tests) makes the next daily start that
   long after it is made instead of at 6 PM. */
import { idOf, cleanName, cleanPrize } from './board.js';
import { post, on, esc } from './discord.js';
import { payCoins } from './chal.js';
import { nextDaily } from './daytime.js';
import { OWNER_IDS } from './owner.js';

const KEY_RE = /^[a-z0-9]{24,32}$/;
const HDR = { 'Cache-Control': 'no-store', 'Content-Type': 'application/json' };
const CODE_RE = /^[A-HJ-NP-Z2-9]{5}$/;
const ALPH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MIN_AHEAD = 4 * 60000, MAX_AHEAD = 14 * 86400000;
const REMIND = 11 * 60000;          /* the reminder goes out when the start is less than this far away */
const envMs = (v, d) => { const n = parseInt(v, 10); return Number.isFinite(n) && n > 0 ? n : d; }; /* TS_AHEAD_MS and TS_REMIND_MS are for the tests, which cannot wait minutes */
const MAX_ALL = 24, MAX_HOST = 4;
const envOn = (v) => v === '1' || v === 'true' || v === 1 || v === true;
async function mayEnter(env, st, me) {
  if (!envOn(env.ACCT_OFF) && env.BOARD && !(await env.BOARD.get(env.BOARD.idFromName('global')).acctById(me))) return 'acct';
  if (String(env.DISCORD_LINK ?? '1') !== '0' && env.DISCORD_BOT_TOKEN && env.HUB) {
    let L = {};
    try { L = JSON.parse((await st.get('dlinks')) || '{}'); } catch (e) {}
    if (!L[me]) return 'discord';
  }
  return '';
}
const TS_CAP = 64; /* sign-ups per tournament, even with no limit set: the same as a private match's room (PRIVATE_CAP in worker.js) */
const TAKE_MS = 3 * 60000;          /* after this long past the start, a signed-up rider can host it instead */
const OPEN_EARLY = 15 * 60000;      /* the host can open the lobby this early */
const LATE_MS = 60 * 60000;         /* a tournament nobody opened is dropped an hour after its start */
const KEEP_MS = 3 * 3600000;        /* an opened one stays listed (as running) for 3 hours */

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: HDR });
const store = (env) => env.STATUS.get(env.STATUS.idFromName('global'));

async function load(st) { try { const a = JSON.parse((await st.get('tsch')) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
/* 2.38.2: nobody but the host signed up by the start time: the tournament is called off, quietly (no start post, no lobby) */
const alone = (x) => !x.op && x.su.length < 2;
function prune(L, t) { return L.filter((x) => (x.op ? x.op + KEEP_MS > t : x.at + LATE_MS > t && !(alone(x) && t >= x.at))); }
/* load, drop what is over or called off, and save if anything went */
async function loadPruned(st, t) { const L0 = await load(st), L = prune(L0, t); if (L.length !== L0.length) await st.set('tsch', JSON.stringify(L)); return L; }
function code(L) { for (;;) { let s = ''; for (let i = 0; i < 5; i++) s += ALPH[Math.floor(Math.random() * ALPH.length)]; if (!L.some((x) => x.id === s)) return s; } }
const unix = (ms) => Math.floor(ms / 1000);

const link = (site, q, v) => (site ? ` ${site}/?${q}=${v}` : '');

/* ---- the Daily Tournament (2.72) ---- */
export const DAILY_WIN = 10000, DAILY_RIDE = 2500;
export const DAILY_TITLE = 'Daily Tournament: 10k coins';
const DAILY_AHEAD = 8 * 3600000;   /* put on the list (and announced) this long before the start: 10 AM Alaska */
const CLAIM_MS = 2 * 86400000;     /* coins can be claimed this long after the final */
const DAILY_HOST = OWNER_IDS.join(','); /* the owner (src/owner.js) hosts whenever signed up; DAILY_HOST (a Worker variable) overrides it */
const fold = (s) => String(s || '').trim().toLowerCase();
const flag = (env, k) => String(env[k] ?? '1') !== '0';
const owners = (env) => String(env.DAILY_HOST ?? DAILY_HOST).split(',').map((s) => s.trim()).filter((s) => /^[a-f0-9]{16}$/.test(s));
/* who hosts a daily that is not open yet: the owner if signed up, else the first rider who signed up */
function dailyHost(env, x) {
  if (!x.d || x.op) return;
  const O = owners(env), s = x.su.find((y) => O.includes(y[0])) || x.su[0];
  x.h = s ? s[0] : ''; x.hn = s ? s[1] : '';
}
/* who signed up, kept apart from the list (which drops the tournament 3 hours after it opens) so coins can be claimed later */
const saveSu = (st, x) => (x.d ? st.set('dsu:' + x.id, JSON.stringify(x.su.slice(0, TS_CAP))) : null);
/* 2.76: an Owner's Cup (d: 2, made from the Admin panel) has its own prize: pw to the champion, pr to every other rider */
const prizeOf = (x) => (x && x.d === 2 ? { w: x.pw | 0, r: x.pr | 0 } : { w: DAILY_WIN, r: DAILY_RIDE });
const dailyPrize = (x) => { const p = prizeOf(x); return ` Prize: **${p.w.toLocaleString('en-US')}** casino coins to the champion${p.r ? `, **${p.r.toLocaleString('en-US')}** to every rider who plays` : ''}.`; };

/* make today's daily when its time comes (from the minute cron, and from a menu asking for the list) */
async function dailyEnsure(env, st, L, t, site) {
  if (!flag(env, 'DAILY')) return false;
  if (L.some((x) => x.d === 1 && !x.op && x.at > t)) return false; /* the next one is already on the list */
  const test = parseInt(env.DAILY_IN_MS, 10);
  const at = test > 0 ? t + test : nextDaily(t);
  if (!(test > 0) && (at - t > DAILY_AHEAD || at - t < MIN_AHEAD)) return false;
  if (!(test > 0) && !(await st.mark('dly-at', at))) return false; /* made already today (even if it was called off since): one per day, even with two crons at once */
  if (L.length >= MAX_ALL) return false;
  const x = { id: code(L), t: DAILY_TITLE, at, h: '', hn: '', mx: 0, su: [], op: 0, c: t, rm: at - t < envMs(env.TS_REMIND_MS, REMIND) ? 1 : 0, p: '', v: 0, d: 1 };
  L.push(x);
  await st.set('tsch', JSON.stringify(L));
  await st.set('dly:' + x.id, String(at)); /* the lobby's Arena and the claim look for this */
  if (on(env, 'DISCORD_TOURNAMENTS')) {
    const ping = flag(env, 'DAILY_PING');
    await post(env, `${ping ? '@everyone ' : ''}🏆 **Daily Tournament** today at <t:${unix(at)}:t> (<t:${unix(at)}:R>).${dailyPrize()} Sign up:${link(site, 's', x.id) || ' from the main menu'}`,
      { ...(site ? { site } : {}), ch: 'tournaments', everyone: ping });
  }
  return true;
}

/* 2.76: the owner starts a tournament on the spot from the Admin panel (src/admin.js): an Owner's Cup. It runs like the daily (the same
   lobby watch and claims, d: 2), starts min minutes from now, pays pw coins to the champion and pr to every other rider, is hosted by the
   owner (signed up at once), and is posted in #tournaments with @everyone. Returns { id, at } or { e }. */
export async function cupMake(env, o) {
  const st = store(env), t = Date.now(), L = await loadPruned(st, t);
  if (L.length >= MAX_ALL) return { e: 'full' };
  const at = t + o.min * 60000;
  const x = { id: code(L), t: o.title || "Owner's Cup", at, h: o.h, hn: o.hn, mx: 0, su: [[o.h, o.hn]], op: 0, c: t, rm: at - t < envMs(env.TS_REMIND_MS, REMIND) ? 1 : 0, p: '', v: 0, d: 2, pw: o.pw, pr: o.pr };
  L.push(x);
  await st.set('tsch', JSON.stringify(L));
  await st.set('dly:' + x.id, String(at));
  await st.set('dpz:' + x.id, JSON.stringify({ w: o.pw, r: o.pr }));
  await saveSu(st, x);
  if (on(env, 'DISCORD_TOURNAMENTS')) {
    let site = '';
    try { site = (await st.get('site')) || ''; } catch (e) {}
    const ping = flag(env, 'DAILY_PING');
    await post(env, `${ping ? '@everyone ' : ''}🏆 **${esc(x.t)}**, hosted by the owner, starts <t:${unix(at)}:t> (<t:${unix(at)}:R>).${dailyPrize(x)} Sign up:${link(site, 's', x.id) || ' from the main menu'}`,
      { ...(site ? { site } : {}), ch: 'tournaments', everyone: ping });
  }
  return { id: x.id, at };
}

/* claim the coins for a daily that is over (see the top of this file) */
async function dailyClaim(env, st, me, nm, d, arenaOf) {
  if (!flag(env, 'DAILY_PAY') || !env.UNB_TOKEN || !arenaOf) return json({ e: 'off' }, 503);
  const id = String(d.id || '').toUpperCase(), tok = typeof d.tok === 'string' && /^[a-f0-9]{16,64}$/.test(d.tok) ? d.tok : '';
  if (!CODE_RE.test(id) || !tok) return json({ e: 'bad' }, 400);
  if (!(await st.get('dly:' + id))) return json({ e: 'gone' }, 404);
  let su = [];
  try { su = JSON.parse((await st.get('dsu:' + id)) || '[]'); } catch (e) {}
  const mine = su.find((s) => s[0] === me);
  if (!mine) return json({ e: 'notin' }, 403);
  let L = {};
  try { L = JSON.parse((await st.get('dlinks')) || '{}'); } catch (e) {}
  const member = L[me] && L[me].d;
  if (!member) return json({ e: 'link' }, 403);
  let r = null;
  try { r = await arenaOf('lb-' + id.toLowerCase()).dailyResult(); } catch (e) { return json({ e: 'down' }, 503); }
  if (!r) return json({ e: 'wait' }, 409); /* not over yet */
  if (Date.now() - r.t > CLAIM_MS) return json({ e: 'late' }, 409);
  const by = Object.keys(r.k || {}).find((u) => Array.isArray(r.k[u]) && r.k[u].includes(tok));
  if (!by) return json({ e: 'notyou' }, 409);
  /* the champion's prize: only for the rider whose name the final results give the champion (names are one per account) */
  const win = by === r.w && !!r.wn && (fold(r.wn) === fold(mine[1]) || fold(r.wn) === fold(nm));
  let pz = null;
  try { pz = JSON.parse((await st.get('dpz:' + id)) || 'null'); } catch (e) {}
  const cup = !!pz, coins = cup ? (win ? pz.w | 0 : pz.r | 0) : win ? DAILY_WIN : DAILY_RIDE; /* 2.76: an Owner's Cup pays its own prize */
  if (!(coins > 0)) return json({ e: 'none' }, 409);
  const keys = ['dpay:' + id + ':r:' + me, 'dpay:' + id + ':m:' + member].concat(win ? ['dpay:' + id + ':w'] : []);
  const got = [];
  for (const k of keys) { if (!(await st.mark(k, 1))) { for (const g of got) await st.set(g, '0'); return json({ e: 'done' }, 409); } got.push(k); }
  const p = await payCoins(env, member, coins, (win ? 'Grid Runner: won the ' : 'Grid Runner: rode in the ') + (cup ? "Owner's Cup" : 'Daily Tournament'));
  if (!p.ok) { for (const g of got) await st.set(g, '0'); return json({ e: 'pay', s: p.status }, 502); }
  return json({ ok: 1, coins, win: win ? 1 : 0 });
}

/* the reminder and start posts that are due, once each (rm and sn mark them done). Returns the number of posts sent. */
async function remindDue(env, st, L, t, site) {
  const posts = [], win = envMs(env.TS_REMIND_MS, REMIND);
  for (const x of L) {
    if (x.op) continue;
    if (!x.rm && x.at > t && x.at - t < win) {
      x.rm = 1;
      const ping = !!x.d && flag(env, 'DAILY_PING'); /* 2.72: the daily's reminder pings @everyone */
      posts.push([`${ping ? '@everyone ' : ''}⏰ **${esc(x.t)}** starts <t:${unix(x.at)}:R> with **${x.su.length}** signed up${x.mx ? ` (${x.mx} max)` : ''}.${prizeTxt(x)} Sign up:${link(site, 's', x.id) || ' from the main menu'}`, ping]);
    }
    if (!x.sn && t >= x.at && t - x.at < 20 * 60000) {
      x.sn = 1; x.rm = 1;
      if (!(x.d && x.su.length < 2)) posts.push([`🏁 **${esc(x.t)}** is starting now with **${x.su.length}** signed up. ${esc(x.hn)} opens the lobby.${link(site, 's', x.id) || ''}`, false]);
    }
  }
  if (!posts.length) return 0;
  await st.set('tsch', JSON.stringify(L)); /* saved before the posts go out, so two runs at once cannot both post the same one */
  for (const [m, ping] of posts) await post(env, m, { ...(site ? { site } : {}), ch: 'tournaments', everyone: ping });
  return posts.length;
}

/* every minute (the cron in wrangler.jsonc): remind on time, even when nobody has the menu open */
export async function tschedTick(env) {
  try {
    if (!env.STATUS) return;
    const st = store(env), t = Date.now(), L = await loadPruned(st, t);
    const posts = on(env, 'DISCORD_TOURNAMENTS') && L.some((x) => !x.op && (!x.rm || !x.sn));
    /* 2.72: the daily is due to be made when the next 6 PM is close and it is not on the list yet (cheap to check every minute) */
    const dueDaily = flag(env, 'DAILY') && !L.some((x) => x.d === 1 && !x.op && x.at > t) && (parseInt(env.DAILY_IN_MS, 10) > 0 || nextDaily(t) - t <= DAILY_AHEAD);
    if (!posts && !dueDaily) return;
    let site = '';
    try { site = (await st.get('site')) || (await env.BOARD.get(env.BOARD.idFromName('global')).site()) || ''; } catch (e) { /* no site known yet: the posts go without links */ }
    if (dueDaily) await dailyEnsure(env, st, L, t, site);
    if (on(env, 'DISCORD_TOURNAMENTS')) await remindDue(env, st, L, t, site);
  } catch (e) { console.log('tsched tick failed', String(e && e.message || e).slice(0, 200)); }
}

const prizeTxt = (x) => (x.d ? dailyPrize(x) : x.p ? ` Prize: **${esc(x.p)}**${x.v > 0 ? ` (worth ${x.v} credits)` : ''}.` : '');
function view(x, me, t) {
  return {
    id: x.id, t: x.t, at: x.at, hn: x.hn, mx: x.mx, n: x.su.length, op: x.op || 0, p: x.p || '', v: x.v | 0, d: x.d ? 1 : 0,
    ...(x.d === 2 ? { cup: 1, pw: x.pw | 0, pr: x.pr | 0 } : {}),
    host: x.h === me, in: !!me && x.su.some((s) => s[0] === me),
    take: !x.op && t > x.at + TAKE_MS && !!me && x.su.some((s) => s[0] === me) && x.h !== me,
    who: x.su.slice(0, 8).map((s) => s[1]),
  };
}

export async function tschedRoute(request, env, originOk, url, ctx, arenaOf) {
  if (!env.STATUS) return json({ off: 1 });
  const origin = request.headers.get('Origin');
  if (origin && !originOk(origin, url, env)) return new Response('Forbidden', { status: 403 });
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  try {
    const text = await request.text();
    if (text.length > 600) return json({ e: 'big' }, 413);
    let d = null; try { d = JSON.parse(text); } catch (e) {}
    if (!d || typeof d.a !== 'string') return json({ e: 'bad' }, 400);
    const st = store(env), t = Date.now();
    const me = typeof d.k === 'string' && KEY_RE.test(d.k) ? await idOf(d.k) : '';
    let L = await loadPruned(st, t);
    const site = url.origin;
    const save = () => st.set('tsch', JSON.stringify(L));

    if (d.a === 'list') {
      /* the daily and the reminders come from the cron (tschedTick); a menu asking for the list is a fallback for when the cron has not run yet */
      if (flag(env, 'DAILY') && !L.some((x) => x.d === 1 && !x.op && x.at > t) && (parseInt(env.DAILY_IN_MS, 10) > 0 || nextDaily(t) - t <= DAILY_AHEAD)) await dailyEnsure(env, st, L, t, site);
      if (on(env, 'DISCORD_TOURNAMENTS') && L.some((x) => !x.op && (!x.rm || !x.sn))) {
        const p = remindDue(env, st, L, t, site);
        if (ctx) ctx.waitUntil(p); else await p;
      }
      return json({ now: t, list: L.sort((a, b) => a.at - b.at).map((x) => view(x, me, t)) });
    }

    if (!me) return json({ e: 'key' }, 400);
    const nm = cleanName(d.n) || 'Rider';
    const last = parseInt(await st.get('tsch-t:' + me), 10) || 0;
    if (t - last < 1500) return json({ e: 'slow' }, 429);
    await st.set('tsch-t:' + me, String(t));

    if (d.a === 'dclaim') return dailyClaim(env, st, me, nm, d, arenaOf);

    if (d.a === 'make') {
      const at = Math.round(Number(d.at));
      if (!(at >= t + envMs(env.TS_AHEAD_MS, MIN_AHEAD) && at <= t + MAX_AHEAD)) return json({ e: 'when' }, 400);
      const no = await mayEnter(env, st, me);
      if (no) return json({ e: no }, 403);
      if (L.length >= MAX_ALL) return json({ e: 'full' }, 409);
      if (L.filter((x) => x.h === me && !x.op).length >= MAX_HOST) return json({ e: 'many' }, 409);
      const title = cleanPrize(d.t) || `${nm}'s tournament`;
      /* most riders: 0 = no limit (the default since 2.38), else 2 to TS_CAP */
      const mx = (Number(d.mx) | 0) > 0 ? Math.max(2, Math.min(TS_CAP, Number(d.mx) | 0)) : 0;
      /* 2.42.1: the prize and what it is worth in credits (0 to 1000, like the lobby), set when scheduling; the lobby starts with them */
      const pz = cleanPrize(d.p), pv = pz ? Math.max(0, Math.min(1000, Math.floor(Number(d.v) || 0))) : 0;
      const x = { id: code(L), t: title, at, h: me, hn: nm, mx, su: [[me, nm]], op: 0, c: t, rm: at - t < envMs(env.TS_REMIND_MS, REMIND) ? 1 : 0, p: pz, v: pv };
      L.push(x); await save();
      if (on(env, 'DISCORD_TOURNAMENTS')) {
        const p = post(env, `📅 **${esc(nm)}** scheduled a tournament: **${esc(title)}**, <t:${unix(at)}:F> (<t:${unix(at)}:R>), ${mx ? `up to ${mx} riders` : 'open to everyone'}.${prizeTxt(x)} Sign up:${link(site, 's', x.id) || ' from the main menu'}`, { site, ch: 'tournaments' });
        if (ctx) ctx.waitUntil(p); else await p;
      }
      return json({ ok: 1, id: x.id });
    }

    const id = String(d.id || '').toUpperCase();
    if (!CODE_RE.test(id)) return json({ e: 'bad' }, 400);
    const x = L.find((y) => y.id === id);
    if (!x) return json({ e: 'gone' }, 404);
    const i = x.su.findIndex((s) => s[0] === me);

    if (d.a === 'join') {
      if (i >= 0) { x.su[i][1] = nm; if (x.h === me) x.hn = nm; await save(); await saveSu(st, x); return json({ ok: 1 }); }
      const no = await mayEnter(env, st, me);
      if (no) return json({ e: no }, 403);
      if (x.su.length >= (x.mx || TS_CAP)) return json({ e: 'full' }, 409);
      if (x.op && t > x.op + 30 * 60000) return json({ e: 'late' }, 409);
      x.su.push([me, nm]); dailyHost(env, x); await save(); await saveSu(st, x);
      return json({ ok: 1 });
    }
    if (d.a === 'leave') {
      if (x.h === me && !(x.d && !x.op)) return json({ e: 'host' }, 409); /* the host cancels instead (the daily's host just hands it on) */
      if (i >= 0) { x.su.splice(i, 1); dailyHost(env, x); await save(); await saveSu(st, x); }
      return json({ ok: 1 });
    }
    if (d.a === 'cancel') {
      if (x.d) return json({ e: 'daily' }, 403); /* nobody cancels the daily */
      if (x.h !== me) return json({ e: 'nothost' }, 403);
      L = L.filter((y) => y !== x); await save();
      return json({ ok: 1 });
    }
    if (d.a === 'open') {
      if (t < x.at - OPEN_EARLY) return json({ e: 'early' }, 409);
      if (alone(x)) return json({ e: 'alone' }, 409); /* nobody to play against yet */
      if (x.h !== me) {
        /* the host did not show up: a rider who signed up takes it over */
        if (x.op || i < 0 || t < x.at + TAKE_MS) return json({ e: 'nothost' }, 403);
        x.h = me; x.hn = nm;
      }
      const fresh = !x.op;
      if (!x.op) x.op = t;
      await save();
      if (fresh && on(env, 'DISCORD_TOURNAMENTS')) {
        const p = post(env, `🟢 **${esc(x.t)}** is open, hosted by **${esc(x.hn)}**. ${x.su.length} signed up. Join with code **${x.id}**${link(site, 'm', x.id) ? ` or${link(site, 'm', x.id)}` : ''}`, { site, ch: 'tournaments' });
        if (ctx) ctx.waitUntil(p); else await p;
      }
      return json({ ok: 1, id: x.id });
    }
    return json({ e: 'bad' }, 400);
  } catch (e) { return json({ e: 'down' }, 503); }
}

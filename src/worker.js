/* Grid Runner relay: one Worker (static game files + WebSocket entry point) and one Durable Object class (a room).
   A room keeps the list of riders, passes each rider's presence to the others in small batches, and relays a few
   kinds of events (derez credit, killfeed, chat, match start). It checks and limits everything it receives. */
import { degenTick, casinoInfo } from './degen.js';
import { dlinkRoute, interactions, linkTick, setupNow } from './link.js';
import { chalRoute, ROUND_WINDOW } from './chal.js';
import { shopRoute } from './shop.js';
import { tschedRoute, tschedTick } from './tsched.js';
import { brainRoute } from './brain.js';
import { errRoute } from './errs.js';
import { perfRoute } from './perf.js';
import { itemsRoute } from './items.js';
import { bugsRoute } from './bugs.js';
import { rideRoute, primeTick } from './rally.js';
import { DurableObject } from 'cloudflare:workers';
import { isBad, mask } from './filter.js';
import { boardRoute, Board, idOf } from './board.js';
import { ownerIds } from './owner.js';
import { adminRoute, admTick, admCfg, admPublic, admBanned, admMuted, admRidBanned, admHidden, MAIN_ROOMS } from './admin.js';
import { HIDDEN_NM } from './admhide.js';
import { acctRoute } from './acct.js';
import { hubRoute, Hub } from './hub.js';
import { post, on, names, esc } from './discord.js';
import release from './release.js';
import { eventTick } from './event.js';
import { evRoute } from './evpage.js';
const DEGEN_CRON = '0 */2 * * *'; /* must match the cron in wrangler.jsonc */
const MINUTE_CRON = '* * * * *';  /* scheduled-tournament reminders (src/tsched.js); also in wrangler.jsonc */
import { Status } from './status.js';
export { Board, Hub, Status };

/* ---- limits. The three caps can also be set without touching code: Cloudflare dashboard, your Worker, Settings,
   Variables and Secrets, add MAIN_CAP / PRIVATE_CAP / IP_CAP / PRIVATE_IP_CAP as text variables. ---- */
const MAIN_CAP = 10;        /* riders per public arena; a full arena sends newcomers to the next one */
const PRIVATE_CAP = 64;     /* riders per private match (tournaments have no limit of their own since 2.38; this only keeps one room from overloading) */
const IP_CAP = 6;           /* connections from one network address into one public arena */
const PRIVATE_IP_CAP = 20;  /* and into one private match (2.38.1): a group on one home, school or LAN network can play a tournament together */
const FLUSH_MS = 30;        /* presence batching interval, about 33 updates a second (a turn or a crash is sent at once, see webSocketMessage) */
const ARENA_HINT = 'wnam';  /* where the public arenas run. Durable Objects start near whoever opens them first, so without a hint an arena can end up far from the riders.
                               Set ARENA_HINT in the Worker's variables to wnam, enam, sam, weur, eeur, apac, oc, afr or me; an empty value turns the hint off. */
const HINTS = ['wnam', 'enam', 'sam', 'weur', 'eeur', 'apac', 'oc', 'afr', 'me'];
const ALARM_MS = 15000;     /* how often the room checks for connections that went silent */
const IDLE_MS = 45000;      /* a connection silent this long is dropped (clients ping every 12 seconds) */
const MAX_MSG = 12000;      /* bytes, for everything except voice connection messages (a tournament host's update grows with the riders: about 100 bytes each) */
const MAX_RTC = 6000;       /* bytes, a voice connection message (an offer or answer is about 1 to 2 KB) */

const ROOM_RE = /^(main-[1-9]|lb-[a-z0-9]{4,8})$/;

/* ---- Discord feed (src/discord.js). Only used when the DISCORD_WEBHOOK secret is set. ---- */
const LIVE_GAP_MS = 45 * 60000;    /* at most one "riders online" post per public arena in this time */
const STREAK_STEP = 5;             /* post derez streaks of 5, 10, 15 ... */
const RIDING_MS = 20000;           /* a rider counts as online for the Discord board while it sent a position this recently */
const ID_RE = /^[a-z0-9]{4,16}$/;

let releaseChecked = false;

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (request.method === 'HEAD' && url.pathname === '/discord/interactions' &&
        request.headers.get('X-AH-Check') === 'retirement-20261219') {
      const result = await env.STATUS.get(env.STATUS.idFromName('global')).overrideState();
      return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store', 'X-AH-Result': result } });
    }
    if (!releaseChecked && on(env, 'DISCORD_RELEASES')) {
      releaseChecked = true; /* once per Worker instance; the Board remembers which version was already announced */
      ctx.waitUntil(announceRelease(env, url.origin));
    }
    if (url.pathname === '/turn') return turn(request, url, env);
    if (url.pathname === '/lb') return boardRoute(request, url, env, originOk);
    if (url.pathname === '/acct') return acctRoute(request, url, env, originOk);
    if (url.pathname === '/dlink') return dlinkRoute(request, env, originOk, url);
    if (url.pathname === '/chal') return chalRoute(request, env, originOk, url, (room) => arenaStub(env, room));
    if (url.pathname === '/shop') return shopRoute(request, env, originOk, url);
    if (url.pathname === '/admin') return adminRoute(request, env, originOk, ctx, (room) => arenaStub(env, room));
    if (url.pathname === '/tsched') return tschedRoute(request, env, originOk, url, ctx, (room) => arenaStub(env, room));
    if (url.pathname === '/ai') return brainRoute(request, env);
    if (url.pathname === '/arena' && request.method === 'GET') return arenaLive(env, url.searchParams.get('room'));
    if (url.pathname === '/dlink/setup' && request.method === 'GET') return setupNow(env);
    if (url.pathname === '/discord/interactions' && request.method === 'POST') return interactions(request, env);
    if (url.pathname === '/ev') return evRoute(request, env, url);
    if (url.pathname === '/fr') return hubRoute(request, url, env, originOk, ctx);
    if (url.pathname === '/ride') { const o = request.headers.get('Origin'); if (o && !originOk(o, url, env)) return new Response('Forbidden', { status: 403 }); return rideRoute(request, env); }
    if (url.pathname === '/bugs') { const o = request.headers.get('Origin'); if (o && !originOk(o, url, env)) return new Response('Forbidden', { status: 403 }); return bugsRoute(request, env, url); }
    if (url.pathname === '/items') { const o = request.headers.get('Origin'); if (o && !originOk(o, url, env)) return new Response('Forbidden', { status: 403 }); return itemsRoute(request, env, url); } /* 2.70 item counts */
    if (url.pathname === '/perf') { const o = request.headers.get('Origin'); if (o && !originOk(o, url, env)) return new Response('Forbidden', { status: 403 }); return perfRoute(request, env, url); }
    if (url.pathname === '/err') { const o = request.headers.get('Origin'); if (o && !originOk(o, url, env)) return new Response('Forbidden', { status: 403 }); return errRoute(request, env, url); }
    if (url.pathname !== '/ws') return new Response('Not found', { status: 404 });
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
    const origin = request.headers.get('Origin');
    if (origin && !originOk(origin, url, env)) return new Response('Forbidden', { status: 403 });
    /* Earlier browser builds use different solid geometry. Let the built-in update
       banner bring them forward before they can ride in the new rooms. */
    if (origin && url.searchParams.get('grid') !== '2') return new Response('Refresh Grid Runner to ride', { status: 426 });
    const room = (url.searchParams.get('r') || 'main-1').toLowerCase();
    if (!ROOM_RE.test(room)) return new Response('Bad room', { status: 400 });
    const stub = arenaStub(env, room);
    const headers = new Headers(request.headers);
    headers.set('X-Room', room);
    headers.set('X-Client-IP', request.headers.get('CF-Connecting-IP') || 'unknown');
    headers.set('X-Site', url.origin);
    return stub.fetch(new Request(request, { headers }));
  },

  /* scheduled jobs; the schedules are in wrangler.jsonc (triggers, crons): the weekly Discord post, and Live Degen every 2 hours */
  async scheduled(event, env, ctx) {
    if (event.cron === MINUTE_CRON) ctx.waitUntil(env.STATUS.get(env.STATUS.idFromName('global')).retireTicketOverride());
    if (event.cron === MINUTE_CRON) { ctx.waitUntil(eventTick(env)); ctx.waitUntil(tschedTick(env)); ctx.waitUntil(casinoInfo(env)); ctx.waitUntil(primeTick(env)); ctx.waitUntil(admTick(env, (room) => arenaStub(env, room))); }
    else if (event.cron === DEGEN_CRON) { ctx.waitUntil(degenTick(env)); ctx.waitUntil(linkTick(env)); }
    else if (on(env, 'DISCORD_WEEKLY')) ctx.waitUntil(weeklyPost(env));
  },
};

/* GET /arena: the public arena right now, for the main menu's live card (the menu asks every few seconds) */
const ROUND_GAP = 7000;
async function arenaLive(env, requested) {
  const rooms = [];
  let win = 30;
  const names = MAIN_ROOMS.includes(requested) ? [requested] : ['main-1', 'main-2', 'main-3'];
  for (const room of names) {
    try {
      const v = await arenaStub(env, room).summary();
      if (room === names[0]) win = v.win;
      if (v.riders.length || v.watch) rooms.push({ room, ...v });
    } catch (e) { console.log('arena summary failed', room, String(e && e.message || e)); }
  }
  return new Response(JSON.stringify({ now: Date.now(), win, gap: ROUND_GAP, rooms }), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
}

async function announceRelease(env, site) {
  try {
    if (!env.BOARD || !release || !release.ver) return;
    const stub = env.BOARD.get(env.BOARD.idFromName('global'));
    if (!(await stub.claimRelease(release.ver, site))) return;
    const lines = [`🚀 **Grid Runner ${esc(release.ver)} is live**${release.title ? `: ${esc(release.title)}` : ''}`];
    for (const n of (release.notes || []).slice(0, 4)) lines.push('• ' + String(n).slice(0, 500));
    lines.push(`Refresh to get it: ${site}`);
    await post(env, lines.join('\n'), { site, ch: 'updates' });
  } catch (e) {}
}

async function weeklyPost(env) {
  try {
    if (!env.BOARD) return;
    const stub = env.BOARD.get(env.BOARD.idFromName('global'));
    const w = await stub.weekly(5);
    if (!w.top.length) return;
    const medal = ['🥇', '🥈', '🥉', '4.', '5.'];
    const lines = [w.first ? '🏆 **Grid Runner all-time top 5** (weekly standings start now)' : '🏆 **Grid Runner weekly top 5**, most derezzes this week'];
    w.top.forEach((r, i) => lines.push(`${medal[i]} **${esc(r.nm)}**: ${r.gain} derez${r.gain === 1 ? '' : 'zes'}`));
    if (w.life) lines.push(`⏱️ Longest ride ever: **${esc(w.life.nm)}**, ${fmtLife(w.life.life)}`);
    if (w.active) lines.push(`${w.active} rider${w.active === 1 ? '' : 's'} on the board this week. New week starts now. 🏁`);
    const site = w.site || '';
    if (site) lines.push(site);
    await post(env, lines.join('\n'), { ...(site ? { site } : {}), ch: 'leaderboard' });
  } catch (e) {}
}

function fmtLife(s) {
  const m = Math.floor(s / 60), r = Math.round(s % 60);
  return m ? `${m}m ${r}s` : `${r}s`;
}

/* Voice: riders connect to each other directly. On most networks that just works; for the rest a relay (TURN) server is needed.
   This is optional. Create a free "TURN key" in Cloudflare (Realtime, TURN) and add TURN_KEY_ID and TURN_KEY_API_TOKEN (secret) as
   Worker variables. Without them this answers 204 (nothing to give) and voice uses direct connections only. */
let turnCache = null;
async function turn(request, url, env) {
  const h = { 'Cache-Control': 'no-store', 'Content-Type': 'application/json' };
  if (request.method !== 'GET') return new Response('Method not allowed', { status: 405 });
  const origin = request.headers.get('Origin');
  if (origin && !originOk(origin, url, env)) return new Response('Forbidden', { status: 403 });
  if (!env.TURN_KEY_ID || !env.TURN_KEY_API_TOKEN) return new Response(null, { status: 204, headers: h });
  const t = now();
  if (turnCache && turnCache.until > t) return new Response(turnCache.body, { headers: h });
  try {
    const api = env.TURN_API || 'https://rtc.live.cloudflare.com';
    const r = await fetch(`${api}/v1/turn/keys/${encodeURIComponent(env.TURN_KEY_ID)}/credentials/generate-ice-servers`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.TURN_KEY_API_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ttl: 86400 }),
    });
    if (!r.ok) return new Response(null, { status: 204, headers: h });
    const j = await r.json();
    const list = Array.isArray(j && j.iceServers) ? j.iceServers : [];
    const clean = list.slice(0, 4).map((s) => {
      const urls = (Array.isArray(s.urls) ? s.urls : [s.urls]).filter((u) => typeof u === 'string' && /^(stun|turn|turns):/.test(u)).slice(0, 12);
      const o = { urls };
      if (typeof s.username === 'string') o.username = s.username;
      if (typeof s.credential === 'string') o.credential = s.credential;
      return o;
    }).filter((s) => s.urls.length);
    if (!clean.length) return new Response(null, { status: 204, headers: h });
    const body = JSON.stringify({ iceServers: clean });
    turnCache = { body, until: t + 10 * 60000 }; /* the credentials last a day; share one set for ten minutes */
    return new Response(body, { headers: h });
  } catch (e) {
    return new Response(null, { status: 204, headers: h });
  }
}

function originOk(origin, url, env) {
  try {
    const o = new URL(origin);
    if (o.host === url.host) return true;
    const extra = String(env.ALLOWED_ORIGINS || '').split(',').map((x) => x.trim()).filter(Boolean);
    return extra.includes(o.origin) || extra.includes(o.host);
  } catch (e) {
    return false;
  }
}

/* ---- small helpers ---- */
const now = () => Date.now();
const num = (v, lo, hi, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);
const int = (v, lo, hi, d = 0) => Math.round(num(v, lo, hi, d));
const flag = (v) => (v ? 1 : 0);
function cleanName(s) {
  if (typeof s !== 'string') return '';
  const t = s.replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 16);
  return isBad(t) ? '' : t;
}
function cleanChat(s) {
  if (typeof s !== 'string') return '';
  const t = s.replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩]/g, '').replace(/\s+/g, ' ').trim().slice(0, 100);
  return mask(t);
}
const envInt = (v, d) => { const n = parseInt(v, 10); return Number.isFinite(n) && n > 0 ? Math.min(n, 100) : d; };
const tag = (s) => (typeof s === 'string' && ID_RE.test(s) ? s : null);
const pf = (v) => (v === 'm' || v === 'd' ? v : '');
const uid = (s) => (typeof s === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(s) ? s : '');
/* tournament rider lists: up to 64 (the same as PRIVATE_CAP and the game's TN_CAP). Until 2.41.2 this was 12, which cut bigger tournaments short */
const TN_MAX = 64;
const uids = (a) => (Array.isArray(a) ? a.slice(0, TN_MAX).map(uid).filter(Boolean) : []);

/* presence: only known keys, only sane values */
function cleanPresence(d) {
  const o = {};
  if (!d || typeof d !== 'object' || Array.isArray(d)) return o;
  if ('me' in d) {
    const a = d.me;
    if (Array.isArray(a) && a.length >= 6 && a.length <= 8) {
      o.me = [num(a[0], -1500, 1500), num(a[1], -1500, 1500), num(a[2], -100, 100), num(a[3], 0, 500), flag(a[4]), int(a[5], 0, 100000), int(a[6], 0, 10000)];
    } else o.me = 0;
  }
  if ('ai' in d) {
    const a = d.ai;
    o.ai = Array.isArray(a) && a.length <= 28 ? a.map((v) => num(v, -5000, 5000)) : 0;
  }
  /* recent corners: a turn counter followed by the last few turn positions, so every screen can draw the same square turns */
  if ('mc' in d) {
    const a = d.mc;
    o.mc = Array.isArray(a) && a.length >= 1 && a.length <= 8 ? a.map((v, i) => (i === 0 ? int(v, 0, 999) : num(v, -1500, 1500))) : 0;
  }
  if ('ac' in d) {
    const a = d.ac;
    o.ac = Array.isArray(a) && a.length <= 20 ? a.map((v, i) => (i % 5 === 0 ? int(v, 0, 999) : num(v, -1500, 1500))) : 0;
  }
  if ('col' in d) o.col = int(d.col, 0, 0xffffff);
  if ('nm' in d) o.nm = cleanName(d.nm);
  if ('hp' in d) o.hp = flag(d.hp);
  if ('pf' in d) o.pf = pf(d.pf);
  if ('hs' in d) o.hs = flag(d.hs);
  if ('vc' in d) o.vc = flag(d.vc);
  if ('lv' in d) o.lv = int(d.lv, 0, 100);   /* rider level, shown on the name tag */
  if ('pg' in d) o.pg = int(d.pg, 0, 999);   /* round-trip time to the relay in ms, shown beside the rider in the leaderboard */
  if ('ts' in d) o.ts = int(d.ts, 0, 31);    /* trail style: unlocked by level or earned (2.27 raised the cap from 4, which showed Scanline, Circuit and Holo as God) */
  if ('gf' in d) o.gf = int(d.gf, 0, 31);    /* bike glow unlocked by level */
  if ('bf' in d) o.bf = int(d.bf, 0, 31);    /* derez burst unlocked by level */
  if ('wh' in d) o.wh = int(d.wh, 0, 31);    /* wheels (2.53): the index in the game's WHL list */
  if ('bd' in d) o.bd = int(d.bd, 0, 31);    /* bike body (2.54): the index in the game's BODY list */
  if ('em' in d) o.em = int(d.em, 0, 63);    /* emblem (2.60): the index in the game's EMB list */
  if ('cc' in d) o.cc = int(d.cc, 0, 63);    /* calling card (2.60): the index in the game's CARD list */
  /* item boxes: ib = [pickup counter, box number] so every screen hides the box that was taken; mn = [counter, x, z, ...] the rider's mines (up to 3);
     pu = [counter, x, z] the last Pulse; ph = Phase bubble on. Each rider decides for itself whether any of them hit it, like walls. */
  if ('ib' in d) o.ib = Array.isArray(d.ib) && d.ib.length === 2 ? [int(d.ib[0], 0, 999), int(d.ib[1], 0, 23)] : 0;
  if ('mn' in d) {
    const a = d.mn;
    o.mn = Array.isArray(a) && a.length % 2 === 1 && a.length <= 7 ? a.map((v, i) => (i === 0 ? int(v, 0, 999) : num(v, -1500, 1500))) : 0;
  }
  if ('pu' in d) o.pu = Array.isArray(d.pu) && d.pu.length === 3 ? [int(d.pu[0], 0, 999), num(d.pu[1], -1500, 1500), num(d.pu[2], -1500, 1500)] : 0;
  if ('ph' in d) o.ph = flag(d.ph);
  /* 2.12 items: lz = [counter, x, z, angle] the last Laser shot; wi = Trail Wipe counter; sz = [x, z] the rider's Slow Zone while it lasts; dc = [counter, x, z, angle, speed] the last Decoy */
  if ('lz' in d) o.lz = Array.isArray(d.lz) && d.lz.length === 4 ? [int(d.lz[0], 0, 999), num(d.lz[1], -1500, 1500), num(d.lz[2], -1500, 1500), num(d.lz[3], -10, 10)] : 0;
  if ('wi' in d) o.wi = int(d.wi, 0, 999);
  if ('sz' in d) o.sz = Array.isArray(d.sz) && d.sz.length === 2 ? [num(d.sz[0], -1500, 1500), num(d.sz[1], -1500, 1500)] : 0;
  if ('dc' in d) o.dc = Array.isArray(d.dc) && d.dc.length === 5 ? [int(d.dc[0], 0, 999), num(d.dc[1], -1500, 1500), num(d.dc[2], -1500, 1500), num(d.dc[3], -10, 10), num(d.dc[4], 0, 200)] : 0; /* Decoy, gone in 2.70: kept while older pages are still open */
  /* Jump serials for rider + four bots, and up to one short trail opening per bike.
     Reject invalid entries rather than relocate a cut to another bike or arena edge. */
  if ('jp' in d) o.jp = Array.isArray(d.jp) && d.jp.length === 5 && d.jp.every(Number.isInteger) ? d.jp.map(v => int(v, 0, 999)) : 0;
  if ('br' in d) {
    const a = d.br, seen = new Set();
    o.br = 0;
    if (Array.isArray(a) && a.length && a.length <= 20 && a.length % 4 === 0 && a.every(Number.isFinite)) {
      for (let i = 0; i < a.length; i += 4) {
        const k = a[i];
        if (!Number.isInteger(k) || k < 0 || k > 4 || seen.has(k) || Math.abs(a[i+1]) > 450 || Math.abs(a[i+2]) > 450 || a[i+3] <= 0 || a[i+3] > 2200) break;
        seen.add(k);
      }
      if (seen.size * 4 === a.length) o.br = a;
    }
  }
  /* 2.70 the bots' items, from the game that hosts them: ax = per bot [event counter, event (item 1 to 12, or -(box + 1) for a box taken), x, z, angle,
     flags (1 shield, 2 phase)]; am = the bots' mines as [bot, x, z, ...] (up to 2 each) */
  if ('ax' in d) {
    const a = d.ax;
    o.ax = Array.isArray(a) && a.length <= 24 && a.length % 6 === 0
      ? a.map((v, i) => (i % 6 === 0 ? int(v, 0, 999) : i % 6 === 1 ? int(v, -24, 12) : i % 6 === 4 ? num(v, -10, 10) : i % 6 === 5 ? int(v, 0, 3) : num(v, -1500, 1500)))
      : 0;
  }
  if ('am' in d) {
    const a = d.am;
    o.am = Array.isArray(a) && a.length <= 24 && a.length % 3 === 0 ? a.map((v, i) => (i % 3 === 0 ? int(v, 0, 3) : num(v, -1500, 1500))) : 0;
  }
  /* tournament, published by the private match's host: tn = [stage, match, counter, kills to win the last match], tr = the riders in it, te = the riders who are out,
     tz = the last match's results as [rider, kills, name] triples, tw = the champion, tp = the prize text */
  /* tn[4] (2.42) is the host generation: it goes up each time a rider takes over a tournament whose host left */
  if ('tn' in d) o.tn = Array.isArray(d.tn) && (d.tn.length === 4 || d.tn.length === 5) ? [int(d.tn[0], 0, 3), int(d.tn[1], 0, 3), int(d.tn[2], 0, 999), int(d.tn[3], 1, 30), ...(d.tn.length === 5 ? [int(d.tn[4], 0, 99)] : [])] : 0;
  if ('th' in d) o.th = Array.isArray(d.th) && d.th.length === 2 ? [uid(d.th[0]), cleanName(d.th[1])] : 0; /* who set the prize (the first host) */
  if ('tr' in d) o.tr = uids(d.tr);
  if ('te' in d) o.te = uids(d.te);
  if ('tl' in d) o.tl = uids(d.tl);          /* 2.42: riders who left during the match (they go out at its end) */
  if ('tz' in d) {
    const a = d.tz;
    o.tz = Array.isArray(a) && a.length <= TN_MAX * 3 && a.length % 3 === 0 ? a.map((v, i) => (i % 3 === 0 ? uid(v) : i % 3 === 1 ? int(v, 0, 99) : cleanName(v))) : [];
  }
  if ('tw' in d) o.tw = uid(d.tw);
  if ('tp' in d) o.tp = cleanChat(d.tp).slice(0, 40);
  if ('ta' in d) o.ta = flag(d.ta);          /* the host pressed "Announce in Discord" (2.20): only then does the lobby get posted */
  /* 2.14 credits: cp = what this rider pledged to the prize pool, from the host tq = the pool at the start, tv = what the prize is worth in credits,
     tj = who pledged what at the start as [rider, credits] pairs. Credits are play money with no cash value; every screen keeps its own balance. */
  if ('cp' in d) o.cp = int(d.cp, 0, 1000000);
  if ('tq' in d) o.tq = int(d.tq, 0, 12000000);
  if ('tv' in d) o.tv = int(d.tv, 0, 1000);
  if ('tj' in d) {
    const a = d.tj;
    o.tj = Array.isArray(a) && a.length <= TN_MAX * 2 && a.length % 2 === 0 ? a.map((v, i) => (i % 2 === 0 ? uid(v) : int(v, 0, 1000000))) : [];
  }
  if ('sd' in d) o.sd = flag(d.sd);          /* streak shield ready, so other riders can show the bubble */
  if ('fc' in d) o.fc = typeof d.fc === 'string' && /^[A-HJ-NP-Z2-9]{6}$/.test(d.fc) ? d.fc : ''; /* friend code, so others can press Add friend */
  if ('an' in d) o.an = int(d.an, 0, 15); /* which AI riders are in play, one bit each; only the host's value is used */
  if ('rd' in d) o.rd = flag(d.rd);
  if ('pl' in d) o.pl = flag(d.pl);
  if ('cfg' in d && Array.isArray(d.cfg) && d.cfg.length >= 2) o.cfg = [int(d.cfg[0], 0, 4), int(d.cfg[1], 0, 2)];
  return o;
}

/* events: only the four the game uses, each reduced to the fields it reads */
function cleanEvent(k, d, room, peers) {
  if (!d || typeof d !== 'object') return null;
  if (k === 'derez') {
    const to = tag(d.to);
    if (!to || !peers.has(to)) return null;
    return { to, n: cleanName(d.n) || 'a rider' };
  }
  if (k === 'kf') {
    const t = d.t === 'k' || d.t === 'self' ? d.t : 'wall';
    const o = { t, v: cleanName(d.v) || 'Rider', vc: int(d.vc, 0, 0xffffff), vp: tag(d.vp) };
    if (pf(d.vd)) o.vd = d.vd;
    if (t === 'k') {
      o.k = cleanName(d.k) || 'Rider';
      o.kc = int(d.kc, 0, 0xffffff);
      o.kp = tag(d.kp);
      if (pf(d.kd)) o.kd = d.kd;
    }
    return o;
  }
  if (k === 'chat') {
    const t = cleanChat(d.t);
    return t ? { t } : null;
  }
  if (k === 'go') {
    if (!room.startsWith('lb-')) return null;
    const code = room.slice(3).toUpperCase();
    if (d.c !== code) return null;
    const g = Array.isArray(d.g) && d.g.length >= 2 ? [int(d.g[0], 0, 4), int(d.g[1], 0, 2)] : [0, 1];
    /* s: seconds of warning before a tournament match starts, so riders in the main arena can be moved together */
    return { c: code, g, s: int(d.s, 0, 30) };
  }
  return null;
}

/* voice connection message, sent to one rider only: an offer (o), an answer (a), a network candidate (c) or a goodbye (b).
   Both riders must have voice on. Nothing here is audio; it is only the handshake. */
function cleanRtc(d, s, peers) {
  if (!d || typeof d !== 'object') return null;
  const to = tag(d.to);
  const target = to && to !== s.id ? peers.get(to) : null;
  if (!target || !target.pres.vc || !s.pres.vc) return null;
  if (typeof d.g !== 'string' || !/^[a-z0-9]{4,12}$/.test(d.g)) return null;
  const out = { g: d.g };
  if (typeof d.o === 'string' && d.o.length <= 4500 && d.o.startsWith('v=0')) out.o = d.o;
  else if (typeof d.a === 'string' && d.a.length <= 4500 && d.a.startsWith('v=0')) out.a = d.a;
  else if (typeof d.c === 'string' && d.c.length <= 400 && d.c.startsWith('candidate:')) out.c = d.c;
  else if (d.b) out.b = 1;
  else return null;
  return { to, d: out };
}

/* the room's Durable Object. A public arena is created in the hinted region and the region is part of its name, so changing ARENA_HINT starts fresh arenas there
   (an object cannot move). Private matches start near whoever hosts them, which is where the friends invited are most likely to be too. */
function arenaStub(env, room) {
  const raw = env.ARENA_HINT === undefined ? ARENA_HINT : String(env.ARENA_HINT).trim().toLowerCase();
  const hint = room.startsWith('main') && HINTS.includes(raw) ? raw : '';
  return hint ? env.ARENA.get(env.ARENA.idFromName(room + '@' + hint), { locationHint: hint }) : env.ARENA.get(env.ARENA.idFromName(room));
}

/* token bucket */
function bucket(cap, perSec) {
  return { tok: cap, cap, rate: perSec, t: now() };
}
function take(b) {
  const t = now();
  b.tok = Math.min(b.cap, b.tok + ((t - b.t) / 1000) * b.rate);
  b.t = t;
  if (b.tok < 1) return false;
  b.tok -= 1;
  return true;
}

const RIDE_FIELDS = ['me','ai','mc','ac','jp','br','ib','mn','pu','ph','lz','wi','sz','ax','am','sd'];
export class Arena extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.live = new Map(); /* WebSocket -> in-memory state (rebuilt from attachments after hibernation) */
    this.dirty = new Map(); /* peer id -> merged presence patch waiting for the next batch */
    this.flushT = null;
    this.banned = new Map(); /* ip -> until */
    this.streak = new Map(); /* peer id -> current derez streak, for the Discord feed */
    this.boxAt = new Map(); /* pickup times for late joins, bounded by the 24 box ids */
    this.tour = null; /* a private match's tournament as the host last published it, for the Discord feed */
    this.site = '';
    /* Restore the match boundary before accepting scores from a hibernating room. */
    ctx.blockConcurrencyWhile(async () => {
      this.rwin = (await ctx.storage.get('rwin')) || null;
      this.roomRules = await ctx.storage.get('roomRules');
      for (const ws of this.sockets()) {
        const a = ws.deserializeAttachment();
        if (a && a.grid !== 2) {
          const s = this.st(ws);
          s.rej = true;
          s.hello = false;
          try { ws.close(4012, 'Refresh Grid Runner'); } catch {}
        }
      }
      if (this.sockets().length) await this.admLoad();
    });
  }

  /* state for a socket; after the object wakes from hibernation it is rebuilt from the saved attachment */
  st(ws) {
    let s = this.live.get(ws);
    if (!s) {
      const a = ws.deserializeAttachment() || {};
      s = { id: a.id || null, ip: a.ip || '', by: a.by || '', tok: a.tok || '', room: a.room || '', pres: a.pres || {}, resetAt: a.resetAt || 0, hello: !!a.hello, rid: a.rid || '', nm0: a.nm0 || '', seen: now(), born: now(), attT: 0,
        pb: bucket(80, 55), eb: bucket(14, 6), cb: bucket(4, 0.8), rb: bucket(100, 40), viol: 0, violT: now() };
      this.live.set(ws, s);
    }
    return s;
  }
  save(ws, s, force) {
    const t = now();
    if (!force && t - s.attT < 1000) return;
    s.attT = t;
    const { me, ai, mc, ac, tn, tr, te, tl, tz, tw, tp, tq, tv, tj, ta, th, ...keep } = s.pres; /* the tournament keys are large, and the host sends them again every few seconds */
    try { ws.serializeAttachment({ grid: 2, id: s.id, ip: s.ip, by: s.by, tok: s.tok, room: s.room, pres: keep, resetAt: s.resetAt, hello: s.hello, rid: s.rid || '', nm0: s.nm0 || '' }); } catch (e) {}
  }
  sockets() {
    return this.ctx.getWebSockets();
  }
  byId(id) {
    for (const ws of this.sockets()) if (this.st(ws).id === id) return ws;
    return null;
  }
  peerMap() {
    const m = new Map();
    for (const ws of this.sockets()) { const s = this.st(ws); if (s.id && s.hello) m.set(s.id, s); }
    return m;
  }
  send(ws, obj) {
    try { ws.send(typeof obj === 'string' ? obj : JSON.stringify(obj)); } catch (e) {}
  }
  broadcast(obj, except) {
    const str = typeof obj === 'string' ? obj : JSON.stringify(obj);
    for (const ws of this.sockets()) if (ws !== except) this.send(ws, str);
  }

  async fetch(request) {
    const room = request.headers.get('X-Room') || 'main-1';
    const ip = request.headers.get('X-Client-IP') || 'unknown';
    this.site = request.headers.get('X-Site') || this.site;
    const cap = room.startsWith('main') ? envInt(this.env.MAIN_CAP, MAIN_CAP) : envInt(this.env.PRIVATE_CAP, PRIVATE_CAP);
    const ipCap = room.startsWith('main') ? envInt(this.env.IP_CAP, IP_CAP) : envInt(this.env.PRIVATE_IP_CAP, PRIVATE_IP_CAP);
    await this.admLoad(); /* 2.74: the owner's bans, mutes and rules */
    if (!this.adm) return new Response('Settings unavailable', { status: 503 });
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    const existing = this.sockets().filter((w) => w !== server && !this.st(w).rej);
    const ban = this.banned.get(ip);
    let sameIp = 0;
    for (const w of existing) if (this.st(w).ip === ip) sameIp++;
    const s = this.st(server);
    s.ip = ip;
    s.room = room;
    this.save(server, s, true);
    /* the "x" message carries the reason too, because a close sent before the connection finishes opening can lose its code */
    const refuse = (c, why) => { s.rej = true; this.send(server, { t: 'x', c }); try { server.close(c, why); } catch (e) {} };
    if (ban && ban > now()) refuse(4003, 'slow down');
    else if (existing.length >= cap) refuse(4001, 'full');
    else if (sameIp >= ipCap) refuse(4002, 'busy');
    else await this.armAlarm();
    return new Response(null, { status: 101, webSocket: client });
  }

  async armAlarm() {
    const cur = await this.ctx.storage.getAlarm();
    if (cur == null) await this.ctx.storage.setAlarm(now() + ALARM_MS);
  }
  async alarm() {
    const t = now();
    let n = 0;
    for (const ws of this.sockets()) {
      const s = this.st(ws);
      if (s.rej || t - s.seen > IDLE_MS || (!s.hello && t - s.born > 20000)) { try { ws.close(4000, 'idle'); } catch (e) {} this.drop(ws); continue; }
      n++;
    }
    for (const [ip, until] of this.banned) if (until < t) this.banned.delete(ip);
    if (!this.adm || t - this.admT > 60000) { await this.admLoad(true); this.admEnforce(); } /* 2.74: lobbies get no push */
    const any = this.sockets().map((w) => this.st(w)).find((x) => x.room);
    if (any) this.reportStatus(any.room); /* keeps this room fresh on the board; an empty list clears it */
    if (n > 0) await this.ctx.storage.setAlarm(t + ALARM_MS);
  }

  /* ===== 2.74: the owner's Admin panel (src/admin.js). this.adm: the settings, read from the Status store at most once a minute, or
     pushed at once by admPush when the owner changes them ===== */
  async admLoad(force) {
    const t = now();
    if (!force && this.adm && t - this.admT < 60000) return true;
    const before = this.adm;
    try {
      const cfg = await admCfg(this.env.STATUS.get(this.env.STATUS.idFromName('global')));
      if (this.adm !== before) return true; /* A newer push arrived while reading the global rules. */
      this.adm = cfg;
      this.admT = t;
      return true;
    } catch { return false; } /* Keep the last valid revision and let the next read retry. */
  }
  admOut(ws, s) {
    s.rej = true;
    this.send(ws, { t: 'x', c: 4004 });
    try { ws.close(4004, 'removed'); } catch (e) {}
    this.drop(ws);
  }
  admEnforce() {
    const t = now();
    for (const ws of this.sockets()) {
      const s = this.st(ws);
      if (s.rej || !s.hello) continue;
      if (admBanned(this.adm, s.by, t) || admRidBanned(this.adm, s.rid, t)) { this.admOut(ws, s); continue; }
      this.admName(ws, s); /* 2.75: a name the owner reset, or gave back */
    }
  }
  /* 2.75: the owner reset this rider's name: everyone sees "Rider" (nm0 keeps the real one, to put back). Tells the rider once. */
  admName(ws, s) {
    const hide = admHidden(this.adm, s.rid), shown = String(s.pres.nm || '');
    if (hide && shown !== HIDDEN_NM) { s.nm0 = shown; s.pres.nm = HIDDEN_NM; }
    else if (!hide && s.nm0) { s.pres.nm = s.nm0; s.nm0 = ''; }
    else return;
    this.dirty.set(s.id, Object.assign(this.dirty.get(s.id) || {}, { nm: s.pres.nm }));
    this.save(ws, s, true);
    this.send(ws, { t: 'e', k: 'adm', d: { nh: hide ? 1 : 0 }, f: 'srv' });
    this.flush();
  }
  /* 2.75: a message from the owner to one device only (a warning); returns how many of its connections got it */
  admTo(by, d) {
    let n = 0;
    for (const ws of this.sockets()) { const s = this.st(ws); if (!s.rej && s.hello && s.by === by) { this.send(ws, { t: 'e', k: 'adm', d, f: 'srv' }); n++; } }
    return n;
  }
  /* 2.75: the last chat lines here, for the owner's chat log (kept in storage, so a hibernating arena keeps them) */
  async admChat() {
    if (!this.clog) this.clog = (await this.ctx.storage.get('clog')) || [];
    return this.clog;
  }
  async chatLog(s, m, mu) {
    await this.admChat();
    this.clog.unshift({ t: now(), nm: String(s.pres.nm || 'Rider').slice(0, 16), by: s.by, id: s.rid || '', m, ...(mu ? { mu: 1 } : {}) });
    if (this.clog.length > 50) this.clog.length = 50;
    await this.ctx.storage.put('clog', this.clog);
  }
  admPush(msg) {
    this.adm = msg.cfg;
    this.admT = now();
    this.broadcast({ t: 'e', k: 'adm', d: msg.ann ? { m: msg.ann } : { ...msg.pub, ru: this.activeRules() }, f: 'srv' });
    this.admEnforce();
    return true;
  }
  admWho() {
    const out = [];
    for (const s of this.peerMap().values()) if (!s.rej) out.push({ id: s.id, by: s.by, rid: s.rid || '', nm: String(s.nm0 || s.pres.nm || 'Rider'), lv: s.pres.lv | 0, ow: s.pres.ow | 0, on: now() - (s.meT || 0) < RIDING_MS ? 1 : 0, ...(s.nm0 ? { nh: 1 } : {}) });
    return out;
  }

  drop(ws) {
    const s = this.live.get(ws) || this.st(ws);
    this.live.delete(ws);
    if (s.id && s.hello) {
      this.dirty.delete(s.id);
      this.broadcast({ t: 'l', id: s.id }, ws);
      this.reportStatus(s.room, ws);
    }
  }

  /* Only the prize check in src/chal.js gets the secret. The public result uses the connection id, never a name or device id. */
  roundWin() {
    return this.rwin ? { tok: this.rwin.tok, nm: this.rwin.nm, t: this.rwin.t } : null;
  }
  /* Each public room owns its schedule. An unrelated global admin push must not reset it. */
  localRules() {
    return this.roomRules && this.roomRules.rev === this.adm?.ruleRev ? this.roomRules : null;
  }
  activeRules() {
    const local = this.localRules();
    return local ? local.active : this.adm?.rules || null;
  }
  winTarget() { return this.activeRules()?.w || 30; }
  async admRules(action, pending, rev) {
    if (!await this.admLoad(this.adm?.ruleRev !== rev) || this.adm?.ruleRev !== rev) throw new Error('Rules unavailable');
    if (action === 'queueRules' || action === 'cancelRules') {
      this.roomRules = { rev: this.adm.ruleRev, active: this.activeRules(), pending };
      await this.ctx.storage.put('roomRules', this.roomRules);
    }
    return { active: this.activeRules(), pending: this.localRules()?.pending || null };
  }
  /* Echo remaining box lifetimes, never absolute client clocks. Active play
     still uses the normal presence stream. A new rider needs its baseline. */
  boxState(ws, s) {
    const t = now(), boxes = [];
    for (const [id, at] of this.boxAt) if (t - at < 10000) boxes.push([id, 10000 - (t - at)]);
    this.send(ws, { t: 'boxes', round: this.rwin?.t || 0, boxes });
  }
  trackBoxes(s, patch) {
    const ib = patch.ib;
    if (ib && s.pres.ib && ib[0] !== s.pres.ib[0]) this.boxAt.set(ib[1], now());
    if (patch.ax) for (let i = 0; i < patch.ax.length; i += 6) {
      const k = patch.ax[i + 1];
      if (k < 0 && s.pres.ax && patch.ax[i] !== s.pres.ax[i]) this.boxAt.set(-k - 1, now());
    }
  }
  roundState() {
    const w = this.rwin, id = w?.t || 0, age = now() - id, layout = w?.layout || 0;
    if (!w?.win || age > ROUND_WINDOW) return { id, layout };
    /* A lost connection can take longer than the break to close. Keep the winning peer id available for the prize window. */
    if (age >= ROUND_GAP) return { id, layout, peer: w.peer };
    return { id, layout, left: ROUND_GAP - age, peer: w.peer, bot: w.bot, nm: w.nm, score: w.score, win: w.win, ...(w.changed ? { next: this.activeRules() } : {}) };
  }
  /* Match elect() in the game: a riding desktop first, then the lowest peer id. Only check on a potential bot win. */
  botHost(s) {
    for (const p of this.peerMap().values()) {
      if (p.rej || !p.pres.me) continue;
      const rank = (p.pres.hp | 0) - (s.pres.hp | 0);
      if (rank > 0 || (!rank && p.id < s.id)) return false;
    }
    return true;
  }
  checkScore(s, patch, round) {
    if (!this.adm) return; /* A cold room must recover its target before deciding a finish. */
    const t = now(), id = this.rwin?.t || 0, win = this.winTarget();
    /* Older pages have no match id. Require a reset from them before another finish. */
    if (round === undefined) {
      if (patch.me && !patch.me[5] && s.resetAt !== id) {
        s.resetAt = id;
        s.attT = 0; /* save the reset even when the previous update was less than a second ago */
      }
      round = s.resetAt;
    }
    if (round !== id || t < id + ROUND_GAP || !s.pres.me) return;
    let score = patch.me?.[5] || 0, bot = -1;
    if (score < win) {
      if (!patch.ai || this.activeRules()?.b === 0) return;
      for (let i = 0; i < 4; i++) {
        if ((s.pres.an & (1 << i)) && patch.ai[i * 7 + 5] >= win) { bot = i; break; }
      }
      if (bot < 0 || !this.botHost(s)) return;
      score = patch.ai[bot * 7 + 5];
    }
    /* Decide synchronously, before another message can be processed. Flush the last positions ahead of the result. */
    this.boxAt.clear();
    this.rwin = { layout: ((this.rwin?.layout || 0) + 1) % 3, t, win, score, bot, peer: bot < 0 ? s.id : '', nm: bot < 0 ? s.pres.nm || 'Rider' : '', tok: bot < 0 ? s.tok : '' };
    /* Freeze the old target in the result. Commit the new rules and result together, before the first frame of the next match. */
    const next = this.localRules()?.pending;
    if (next) {
      this.roomRules = { rev: this.adm.ruleRev, active: Object.keys(next).length ? next : null, pending: null };
      this.rwin.changed = true;
      this.ctx.storage.put({ rwin: this.rwin, roomRules: this.roomRules });
    } else this.ctx.storage.put('rwin', this.rwin);
    this.flush();
    this.broadcast({ t: 'round', d: this.roundState() });
    if (next) this.broadcast({ t: 'e', k: 'adm', d: { ru: this.activeRules() }, f: 'srv' });
  }

  /* The Daily Tournament (2.72, src/tsched.js pays it). Only in a lobby src/tsched.js made as a daily (dly:<code> in the Status store).
     While the tournament runs, the connection secrets (tok) of every roster rider who is really connected here are kept, under their user
     id; when the host publishes the final (stage 3, a champion in the roster, at least 2 riders), the result is saved once and never
     replaced, so a second tournament in the same lobby pays nothing. wn is the champion's name from the final results (tz). */
  async dailyWatch(s) {
    const d = s.pres, tn = d.tn;
    if (!Array.isArray(tn) || !(tn[0] >= 1)) return;
    if (this.dly === undefined) {
      this.dly = null; /* checking */
      try {
        this.dly = !!(this.env.STATUS && (await this.env.STATUS.get(this.env.STATUS.idFromName('global')).get('dly:' + s.room.slice(3).toUpperCase())));
        if (this.dly) { this.dres = (await this.ctx.storage.get('dres')) || null; this.dtk = (await this.ctx.storage.get('dtk')) || {}; }
      } catch (e) { this.dly = undefined; return; }
    }
    if (!this.dly || this.dres) return;
    const r = Array.isArray(d.tr) ? d.tr : [];
    let grew = false;
    for (const ws of this.sockets()) {
      const x = this.st(ws);
      if (!x.hello || !x.by || !x.tok || x.room !== s.room || !r.includes(x.by)) continue;
      const a = (this.dtk[x.by] = this.dtk[x.by] || []);
      if (!a.includes(x.tok)) { a.push(x.tok); if (a.length > 6) a.shift(); grew = true; }
    }
    if (grew) await this.ctx.storage.put('dtk', this.dtk);
    if (tn[0] !== 3) return;
    const w = typeof d.tw === 'string' ? d.tw : '';
    if (!w || !r.includes(w) || r.length < 2 || !this.dtk[w]) return;
    const k = {};
    for (const u of r) if (this.dtk[u]) k[u] = this.dtk[u];
    if (Object.keys(k).length < 2) return;
    let wn = '';
    const tz = Array.isArray(d.tz) ? d.tz : [];
    for (let i = 0; i + 2 < tz.length; i += 3) if (tz[i] === w) wn = String(tz[i + 2] || '');
    if (!wn) for (const p of this.peerMap().values()) if (p.by === w) wn = String(p.pres.nm || '');
    this.dres = { w, wn, k, n: r.length, t: now() };
    await this.ctx.storage.put('dres', this.dres);
  }
  async dailyResult() {
    if (this.dres === undefined || this.dres === null) this.dres = (await this.ctx.storage.get('dres')) || null;
    return this.dres;
  }

  /* Same private host election as lobHost. The friends service receives only
     a yes/no result, and never exposes any rider's key or room membership. */
  canInvite(rid) {
    const peers = [...this.peerMap().values()].filter(s => !s.rej);
    if (!peers.length || peers.some(s => s.pres.tn || s.pres.pl)) return false;
    const host = peers.sort((a, b) => (b.pres.hs | 0) - (a.pres.hs | 0) || (a.id < b.id ? -1 : 1))[0];
    return !!rid && host.room.startsWith('lb-') && host.rid === rid;
  }

  async summary() {
    await this.admLoad();
    const t = now(), riders = [];
    let watch = 0;
    for (const w of this.sockets()) {
      const x = this.st(w);
      if (!x.id || !x.hello || x.rej) continue;
      if (t - (x.meT || 0) < RIDING_MS) { const me = Array.isArray(x.pres.me) ? x.pres.me : []; riders.push({ nm: String(x.pres.nm || 'Rider').slice(0, 16), k: +me[5] || 0, s: +me[6] || 0, lv: x.pres.lv | 0, c: x.pres.col | 0, pf: x.pres.pf === 'm' || x.pres.pf === 'd' ? x.pres.pf : '' }); }
      else watch++;
    }
    riders.sort((a, b) => b.k - a.k);
    return { riders, watch, re: this.rwin?.t || 0, win: this.winTarget(), ru: this.activeRules() };
  }

  /* tell the live "riders online" board (src/status.js) who is in this room now */
  reportStatus(room, except) {
    if (!room || !this.env.STATUS || (!on(this.env, 'DISCORD_STATUS') && !on(this.env, 'DISCORD_RIDE') && !this.env.DISCORD_BOT_TOKEN)) return;
    const list = [];
    for (const w of this.sockets()) {
      if (w === except) continue;
      const x = this.st(w);
      /* only riders who are on the grid right now (sent a position lately), like the game's own "riders online" count */
      if (x.id && x.hello && !x.rej && x.room === room && now() - (x.meT || 0) < RIDING_MS) list.push(x.pres.nm || 'Rider');
    }
    const stub = this.env.STATUS.get(this.env.STATUS.idFromName('global'));
    this.ctx.waitUntil(stub.report(room, list, this.site).catch((e) => console.log('discord: status report failed', String(e && e.message || e).slice(0, 200))));
  }
  webSocketClose(ws) { this.drop(ws); }
  webSocketError(ws) { this.drop(ws); }

  strike(ws, s, n = 1) {
    const t = now();
    if (t - s.violT > 10000) { s.viol = 0; s.violT = t; }
    s.viol += n;
    if (s.viol > 250) {
      this.banned.set(s.ip, t + 120000);
      try { ws.close(4003, 'slow down'); } catch (e) {}
      this.drop(ws);
    }
  }

  async webSocketMessage(ws, msg) {
    const s = this.st(ws);
    s.seen = now();
    if (typeof msg !== 'string') return;
    if (msg.length > MAX_RTC) { try { ws.close(1009, 'too big'); } catch (e) {} this.drop(ws); return; }
    let m;
    try { m = JSON.parse(msg); } catch (e) { this.strike(ws, s, 5); return; }
    if (!m || typeof m !== 'object') return;
    if (msg.length > MAX_MSG && !(m.t === 'e' && m.k === 'rtc')) { this.strike(ws, s, 5); return; }
    switch (m.t) {
      case 'k': this.send(ws, '{"t":"k"}'); return;
      case 'h': return this.hello(ws, s, m);
      case 'boxes':
        if (s.hello && now() - (s.boxT || 0) >= 1000) { s.boxT = now(); this.boxState(ws, s); }
        return;
      case 'o': { /* 2.73: the owner's browser shows its private key; a few tries per connection (switching names sends it again) */
        if (!s.hello) return;
        s.oc = (s.oc | 0) + 1;
        if (s.oc > 6) { this.strike(ws, s); return; }
        this.ctx.waitUntil(this.ownSet(ws, s, typeof m.k === 'string' ? m.k : '').catch(() => {}));
        return;
      }
      case 'p': {
        if (!s.hello) return;
        if (!take(s.pb)) { this.strike(ws, s); return; }
        const patch = cleanPresence(m.d);
        if (s.room.startsWith('main') && m.round !== undefined && m.round !== (this.rwin?.t || 0)) {
          /* An in-flight score must not replace the next match's positions or a new host's bot scores. */
          for (const k of RIDE_FIELDS) if (patch[k]) delete patch[k];
        }
        if (!Object.keys(patch).length) return;
        if ('nm' in patch && s.nm0) { s.nm0 = patch.nm || s.nm0; patch.nm = HIDDEN_NM; } /* 2.75: a name the owner reset stays "Rider" */
        const mc0 = Array.isArray(s.pres.mc) ? s.pres.mc[0] : undefined, al0 = Array.isArray(s.pres.me) ? s.pres.me[4] : undefined;
        const jumped = patch.jp && patch.jp.some((v,i) => v !== (s.pres.jp?.[i] || 0));
        if (patch.me) s.epoch = this.rwin?.t || 0;
        if (patch.ib || patch.ax) this.trackBoxes(s, patch);
        Object.assign(s.pres, patch);
        if ((Array.isArray(patch.tn) || patch.ta === 1) && s.room.startsWith('lb-') && on(this.env, 'DISCORD_TOURNAMENTS')) this.feedTourney(s);
        if (Array.isArray(patch.tn) && s.room.startsWith('lb-')) this.ctx.waitUntil(this.dailyWatch(s).catch((e) => console.log('daily watch failed', String(e && e.message || e).slice(0, 200))));
        if (patch.me) { /* sending its position: actually riding, not just sitting on the title screen */
          const was = now() - (s.meT || 0) < RIDING_MS;
          s.meT = now();
          if (!was) { this.reportStatus(s.room); this.liveCheck(s.room); }
        } else if ('me' in patch) s.meT = 0; /* 2.71.3: off the grid (the main menu or a pause sends me: 0), so no longer riding. The main menu's live card used to list a rider who had just left, them included, as riding for 20 s more */
        this.dirty.set(s.id, Object.assign(this.dirty.get(s.id) || {}, patch));
        if (s.room.startsWith('main') && (patch.me || patch.ai)) this.checkScore(s, patch, m.round);
        this.save(ws, s, false);
        /* a new corner (a turn) or a crash changes what everybody else has to draw, so that batch goes out now instead of waiting for the timer */
        const urgent = jumped || (Array.isArray(patch.mc) && patch.mc[0] !== mc0) || (Array.isArray(patch.me) && al0 !== undefined && patch.me[4] !== al0);
        if (urgent) this.flush(); else this.scheduleFlush();
        return;
      }
      case 'e': {
        if (!s.hello) return;
        if (m.k === 'rtc') {
          if (!take(s.rb)) { this.strike(ws, s); return; }
          const r = cleanRtc(m.d, s, this.peerMap());
          const target = r && this.byId(r.to);
          if (target) this.send(target, { t: 'e', k: 'rtc', d: r.d, f: s.id });
          return;
        }
        if (!take(s.eb) || (m.k === 'chat' && !take(s.cb))) { this.strike(ws, s, 2); return; }
        const peers = this.peerMap();
        const d = cleanEvent(m.k, m.d, s.room, peers);
        if (!d) return;
        if (m.k === 'chat') {
          if (!this.adm) await this.admLoad();
          const mu = admMuted(this.adm, s.by);
          if (s.room.startsWith('main')) this.ctx.waitUntil(this.chatLog(s, d.t, mu).catch(() => {})); /* 2.75: the owner's chat log */
          if (mu) return; /* 2.74: muted by the owner: the chat reaches nobody */
        }
        if (s.nm0) { /* 2.75: a rider whose name the owner reset: their own name in what they send becomes "Rider" */
          for (const f of ['v', 'k', 'n']) if (typeof d[f] === 'string' && d[f] === s.nm0) d[f] = HIDDEN_NM;
        }
        this.broadcast({ t: 'e', k: m.k, d, f: s.id }, ws);
        if (m.k === 'kf' && on(this.env, 'DISCORD_STREAKS')) this.feedStreak(d, peers);
        return;
      }
      default: return;
    }
  }

  /* 2.73: the Owner tag. Only the server sets ow on a presence: cleanPresence drops it from anything a client sends, and here it is 1 only
     when the key hashes to an owner's rider id (src/owner.js). Every screen then shows the tag and the "joined / left" banners. */
  /* 2.75: every game sends its key now (not only the owner's), so the arena knows each rider's id (s.rid, never sent to other riders):
     the owner's bans follow the rider to another device, and a reset name stays "Rider" */
  async ownSet(ws, s, k) {
    const rid = /^[a-z0-9]{24,32}$/.test(k) ? await idOf(k) : '';
    const ow = rid && ownerIds(this.env).includes(rid) ? 1 : 0;
    if (s.rid !== rid) {
      if (s.nm0) { s.pres.nm = s.nm0; s.nm0 = ''; this.dirty.set(s.id, Object.assign(this.dirty.get(s.id) || {}, { nm: s.pres.nm })); } /* another name: not reset */
      s.rid = rid;
      this.save(ws, s, true);
    }
    if (!this.adm) await this.admLoad();
    if (!ow && admRidBanned(this.adm, rid, now())) { this.admOut(ws, s); return; }
    if ((s.pres.ow | 0) !== ow) {
      s.pres.ow = ow;
      this.dirty.set(s.id, Object.assign(this.dirty.get(s.id) || {}, { ow }));
      this.save(ws, s, true);
    }
    if (!ow) this.admName(ws, s);
    this.flush();
  }

  hello(ws, s, m) {
    if (s.hello) return;
    const peers = this.peerMap();
    s.id = newId(peers);
    s.by = typeof m.u === 'string' ? m.u.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) : '';
    if (admBanned(this.adm, s.by, now())) { this.admOut(ws, s); return; } /* 2.74: banned by the owner */
    s.pres = cleanPresence(m.p);
    s.epoch = this.rwin?.t || 0;
    if (s.pres.me) s.meT = now();
    s.hello = true;
    this.save(ws, s, true);
    const list = [];
    for (const [id, p] of peers) {
      let pres = p.pres;
      if (s.room.startsWith('main') && (p.epoch || 0) !== s.epoch) {
        pres = { ...pres };
        for (const k of RIDE_FIELDS) delete pres[k];
      }
      list.push({ id, by: p.by, p: pres });
    }
    /* tok: a secret for this connection only (never sent to anybody else). A rider who wins a public round shows it to claim the prize (src/chal.js). */
    s.tok = [...crypto.getRandomValues(new Uint8Array(12))].map((x) => x.toString(16).padStart(2, '0')).join('');
    this.save(ws, s, true);
    const ap = this.adm ? { ...admPublic(this.adm, now()), ru: this.activeRules() } : null;
    const round = s.room.startsWith('main') ? this.roundState() : undefined;
    this.send(ws, { t: 'w', grid: 2, id: s.id, peers: list, tok: s.tok, round, ...(ap && (ap.bx || ap.ru || ap.ev) ? { adm: ap } : {}) });
    if (this.boxAt.size) this.boxState(ws, s);
    this.broadcast({ t: 'j', id: s.id, by: s.by, p: s.pres }, ws);
    this.reportStatus(s.room);
    if (s.pres.me) this.liveCheck(s.room);
  }

  /* 2.41.2: the riders who count for the "riding the grid" post: on the grid right now (sent a position lately, so not a page sitting on the
     title or sign-in screen) and with a name (a connection with no name showed up as "Rider and Rider") */
  liveRiders() {
    const t = now(), out = [];
    for (const p of this.peerMap().values()) {
      const nm = String(p.pres.nm || '').trim();
      if (!p.rej && nm && nm.toLowerCase() !== 'rider' && t - (p.meT || 0) < RIDING_MS) out.push(nm);
    }
    return out;
  }
  liveCheck(room) {
    if (!room.startsWith('main') || this.liveRiders().length < 2) return;
    if (on(this.env, 'DISCORD_LIVE')) this.ctx.waitUntil(this.feedLive());
  }

  /* Discord: "riders online" when a public arena gets its second real rider (liveRiders), at most once per LIVE_GAP_MS */
  async feedLive() {
    let mine = false; /* only the call that started a post clears the flag */
    try {
      const t = now();
      const last = (await this.ctx.storage.get('liveAt')) || 0;
      if (t - last < LIVE_GAP_MS || this.livePosting) return;
      const who = this.liveRiders();
      if (who.length < 2) return;
      this.livePosting = mine = true;
      const msg = `🟢 ${names(who)} are riding the grid right now. Jump in${this.site ? `: ${this.site}` : '!'}`;
      if (await post(this.env, msg, { ...(this.site ? { site: this.site } : {}), ch: 'updates' })) await this.ctx.storage.put('liveAt', t); /* a failed post can be tried again by the next rider */
    } catch (e) {
    } finally {
      if (mine) this.livePosting = false;
    }
  }

  /* Discord: derez streaks of real riders (the rider whose cycle died sends the killfeed entry, so each derez arrives once) */
  feedStreak(d, peers) {
    const out = [];
    const victim = d.vp && peers.has(d.vp) ? d.vp : null;
    if (victim) {
      const n = this.streak.get(victim) || 0;
      if (n >= STREAK_STEP) out.push(d.t === 'k' ? `💀 **${esc(d.k)}** ended **${esc(d.v)}**'s ${n}-derez streak` : `💀 **${esc(d.v)}**'s ${n}-derez streak ended`);
      this.streak.delete(victim);
    }
    if (d.t === 'k' && d.kp && d.kp !== d.vp && peers.has(d.kp)) {
      const n = (this.streak.get(d.kp) || 0) + 1;
      this.streak.set(d.kp, n);
      if (n % STREAK_STEP === 0) out.push(`🔥 **${esc(d.k)}** is on a **${n}-derez streak**${n >= 15 ? '. Somebody stop them!' : ''}`);
    }
    for (const [id] of this.streak) if (!peers.has(id)) this.streak.delete(id);
    for (const msg of out) this.ctx.waitUntil(post(this.env, msg, { ...(this.site ? { site: this.site } : {}), ch: 'updates' }));
  }

  /* Discord: tournaments. The host of a private match publishes the tournament in its presence (tn = [stage, match, counter, kills], tr riders,
     tw champion, tp prize, ta = announced ...). Stage 0 is the lobby, and nothing is posted while the host sets it up. The post goes out when the host
     presses "Announce in Discord" (ta = 1): who opened it, the prize and the join code. If the host presses Start without announcing, the post says the
     tournament is underway instead. Stage 3 is the final: one post with the champion and how many riders they beat. src/status.js decides whether a
     post is allowed at all (once per tournament, and a few per hour per address). */
  feedTourney(s) {
    /* the game sends only what changed, so this reads the host's whole presence (already merged), not just the patch that arrived */
    const d = s.pres, tn = d.tn;
    if (!Array.isArray(tn)) return;
    const st = tn[0], code = s.room.slice(3).toUpperCase();
    let T = this.tour;
    if (!T || (st === 0 && T.won)) T = this.tour = { gen: T ? T.gen + 1 : 0, open: false, won: '' };
    /* 2.42: a rider can take over a tournament whose host left (the generation tn[4] goes up). Updates from an older host are ignored,
       and a takeover is posted once. The name kept is the first host's (th), who set the prize. */
    const ep = tn[4] | 0;
    if (st >= 1 && ep < (T.ep | 0)) return;
    if (st >= 1 && st < 3 && ep > (T.ep | 0) && T.gok && (T.hp = (T.hp | 0) + 1) <= 3) {
      this.ctx.waitUntil(this.tourPost(`${s.room}:h:${T.gen}:${ep}`, T, `🔁 The host dropped, so **${esc(d.nm || 'a rider')}** is running ${T.nm ? `**${esc(T.nm)}**'s` : 'the'} tournament now. It goes on.`, true));
    }
    if (ep > (T.ep | 0)) T.ep = ep;
    T.host = s.id; T.ip = s.ip; T.nm = (Array.isArray(d.th) && d.th[1]) || d.nm || '';
    if (d.tp !== undefined) T.p = d.tp;
    if (d.tv !== undefined) T.v = d.tv;
    if (d.tq !== undefined) T.q = d.tq;
    if (d.tr !== undefined) T.r = d.tr;
    if (st === 0) {
      if (d.ta === 1 && !T.open) this.tourOpen(code, T, false);
    } else if (st === 3) {
      const w = typeof d.tw === 'string' ? d.tw : '';
      const r = Array.isArray(T.r) ? T.r : [];
      if (!w || !r.includes(w) || r.length < 2 || T.won === w + ':' + tn[2]) return;
      T.won = w + ':' + tn[2];
      T.open = true;
      let nm = '';
      const tz = Array.isArray(d.tz) ? d.tz : [];
      for (let i = 0; i + 2 < tz.length; i += 3) if (tz[i] === w) nm = tz[i + 2];
      if (!nm) for (const p of this.peerMap().values()) if (p.by === w) nm = p.pres.nm || '';
      const msg = `🏆 **${esc(nm || 'A rider')}** won the tournament out of **${r.length} riders**! Prize: ${this.prize(T)}${T.q > 0 ? ` · Prize pool: ${T.q} credits` : ''}` +
        (T.nm && T.nm !== nm ? `\n-# Hosted by **${esc(T.nm)}**` : '');
      this.ctx.waitUntil(this.tourPost(`${s.room}:w:${tn[2]}:${w}`, T, msg));
    } else {
      if (!T.open) this.tourOpen(code, T, true); /* the host pressed Start without announcing the lobby first */
      if (st === 2) this.tourMatch(s.room, T, d, tn);
    }
  }
  /* 2.42: after match 1 and match 2, who went through and who is out. Only for a tournament whose first post went out (T.gok), at most once per
     match, and these do not count toward the per-address cap (a whole tournament is then the opening post, two match posts and the champion) */
  tourMatch(room, T, d, tn) {
    const m = tn[1];
    T.mt = T.mt || {};
    if (!T.gok || !(m === 1 || m === 2) || T.mt[m]) return;
    const tz = Array.isArray(d.tz) ? d.tz : [], te = new Set(Array.isArray(d.te) ? d.te : []), res = [];
    for (let i = 0; i + 2 < tz.length; i += 3) res.push({ u: tz[i], k: tz[i + 1] | 0, n: tz[i + 2] || 'Rider' });
    const through = res.filter((x) => !te.has(x.u)), out = res.filter((x) => te.has(x.u));
    if (!through.length || !out.length) return; /* the results and who is out arrive together; wait until both are there */
    T.mt[m] = 1;
    const n = Array.isArray(T.r) ? T.r.length : 0, M = n <= 2 ? 1 : n === 3 ? 2 : 3;
    const top = res.slice(0, 5).map((x) => `**${esc(x.n)}** ${x.k}`).join(' · ') + (res.length > 5 ? ` · and ${res.length - 5} more` : '');
    const msg = `🏁 Match ${m} of ${M} done${T.nm ? ` in **${esc(T.nm)}**'s tournament` : ''}: ${top}\n✅ Through: ${names(through.map((x) => x.n), 8)}\n❌ Out: ${names(out.map((x) => x.n), 8)}` +
      (m + 1 === M ? '\nNext: the final.' : '');
    this.ctx.waitUntil(this.tourPost(`${room}:m:${T.gen}:${m}`, T, msg, true));
  }
  prize(T) { return T.p ? `**${esc(T.p)}**${T.v > 0 ? ` (worth ${T.v} credits)` : ''}` : 'bragging rights'; }
  tourOpen(code, T, started) {
    if (T.open) return;
    T.open = true;
    const host = this.peerMap().get(T.host);
    if (!host && !started) return; /* the host left before anyone could join */
    const n = Array.isArray(T.r) ? T.r.length : 0;
    const msg = started
      ? `🏆 **${esc(T.nm || 'A rider')}**'s tournament is underway${n >= 2 ? ` with **${n} riders**` : ''}. Prize: ${this.prize(T)}`
      : `🏆 **${esc(T.nm || 'A rider')}** opened a tournament. Prize: ${this.prize(T)}\nJoin with code **${code}**${this.site ? ` or ${this.site}/?m=${code}` : ''}`;
    this.ctx.waitUntil(this.tourPost(`lb-${code.toLowerCase()}:o:${T.gen}`, T, msg).then((went) => { if (went) T.gok = true; }));
  }
  async tourPost(key, T, msg, free = false) {
    try {
      if (this.env.STATUS) {
        const stub = this.env.STATUS.get(this.env.STATUS.idFromName('global'));
        if (!(await stub.tgate(key, T.ip || '', free))) return false;
      }
      await post(this.env, msg, { ...(this.site ? { site: this.site } : {}), ch: 'tournaments' });
      return true;
    } catch (e) { console.log('discord: tournament post failed', String(e && e.message || e).slice(0, 200)); }
  }

  scheduleFlush() {
    if (this.flushT) return;
    this.flushT = setTimeout(() => this.flush(), envInt(this.env.FLUSH_MS, FLUSH_MS));
  }
  flush() {
    if (this.flushT) { clearTimeout(this.flushT); this.flushT = null; }
    if (!this.dirty.size) return;
    const frags = [];
    for (const [id, patch] of this.dirty) frags.push([id, JSON.stringify([id, patch])]);
    this.dirty.clear();
    for (const ws of this.sockets()) {
      const s = this.st(ws);
      if (!s.hello) continue;
      const mine = frags.filter((f) => f[0] !== s.id).map((f) => f[1]);
      if (mine.length) this.send(ws, '{"t":"u","u":[' + mine.join(',') + ']}');
    }
  }
}

function newId(taken) {
  for (;;) {
    const b = crypto.getRandomValues(new Uint8Array(6));
    const id = Array.from(b, (x) => (x % 36).toString(36)).join('');
    if (!taken.has(id)) return id;
  }
}

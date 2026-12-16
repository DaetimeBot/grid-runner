/* Players and friends: one Durable Object (SQLite) and the /fr route that fronts it.

   Like the leaderboard (a name can also be protected with a password, see acct.js), a browser keeps a private random key; the public id is a hash of it, so nobody
   else can act as you. Each rider also gets a short friend code to share. Friend requests have to be accepted, and only accepted friends
   see whether you are online and which arena or private match you are in (you can switch that off).
   XP and level are self-reported on the honor system, with the same kind of sanity limits as the leaderboard. */
import { DurableObject } from 'cloudflare:workers';
import { idOf, cleanName } from './board.js';
import { isBad } from './filter.js';
import { post, on, esc } from './discord.js';
import { EV, evTimes } from './event.js';
import { mergeList } from './merge.js';
import { hiddenIds, HIDDEN_NM } from './admhide.js';

/* the level curve; the game has the same two lines (a test checks they agree) */
export const MAXLV = 100;
export const need = (l) => 120 + 30 * l;              /* XP from level l to l + 1 */
export function lvOf(xp) { let l = 1, x = Math.max(0, xp | 0); while (l < MAXLV && x >= need(l)) { x -= need(l); l++; } return l; }

const MAX_XP = 2000000;
const SEED_XP = 30000;      /* a first upload may bring the XP credited for career kills saved on the device before levels existed */
export const LINK_LEVELS = 10; /* levels a rider gets for linking Discord (2.45) */
const XPS = 40;             /* most XP a rider can earn per second of real time, plus a burst allowance */
const XP_BURST = 600;
const GAP_MS = 4000;        /* least time between two profile writes for one browser */
const ONLINE_MS = 75000;    /* a rider counts as online this long after the last check-in (the game checks in about every 30 s) */
const IP_PER_MIN = 150;
const MAX_FRIENDS = 100, MAX_OUT = 30, MAX_IN = 50, MAX_PLAYERS = 20000;

/* Progress that follows the account (2.28): the exclusive rewards a rider has unlocked (ex, one bit per entry of the game's EXR list, so it
   only ever gains bits) and how many times they have beaten Claude on Normal or Hard (cw). Honor system like XP: cw can only go up, and only
   about as fast as duels can be won. The first report of a rider that already has wins on their device is taken as it is (up to SEED_CW),
   so old wins are not announced as new ones. The bit numbers are the game's EXR order; test/hub.mjs checks them against the game. */
export const EX_MASK = 0xffff;
export const EX_SLAYER = 1 << 5;     /* 'slayer': beat Claude on Hard */
export const CL_STEPS = [[5, 'Sparring Partner'], [10, 'Debugger'], [25, 'Red Teamer'], [50, 'Grandmaster'], [100, 'Singularity']];
const MAX_CW = 100000, SEED_CW = 150, CW_JUMP = 6, CW_SEC = 15000;
/* Profile badges (2.35). tw: tournaments won (the game reads its own count from the leaderboard). Only goes up, at most one more win per
   TW_SEC (plus one), and a first report is taken up to SEED_TW. ds/dd: the daily challenge streak. The game reports dd, the last challenge
   day (days since 1970, in the challenge clock: UTC minus 9 hours) on which it finished a daily challenge; the server counts the streak itself:
   the next day adds one, a gap starts again at 1. A streak is shown while its last day is today or yesterday.
   2.57: days played offline count too. The game also reports ds, its own streak; on a new day the server takes it, but never longer than the
   streak it had plus the days since (SEED_DS for a first report), so it cannot grow faster than real days. */
const MAX_TW = 10000, SEED_TW = 50, TW_SEC = 300000, SEED_DS = 7;
/* 2.60: the emblem (em) and calling card (cc) a rider shows, as indexes in the game's EMB and CARD lists. The game decides what is unlocked
   (goals, on the honor system like the rest); the hub keeps the choice so friends, profiles and the leaderboard can show it. lt is when it
   was picked: a pick only replaces an older one, so two devices of one rider agree on the latest. */
const MAX_LOOK = 63;
const lookOf = (d, t) => ('em' in d && d.lt > 0 ? [int(d.em, 0, MAX_LOOK), int(d.cc, 0, MAX_LOOK), int(d.lt, 1, t + 60000)] : null);
export const chDay = (t) => Math.floor((t - 9 * 3600000) / 86400000);
const dsLive = (ds, dd, today) => (dd >= today - 1 ? ds : 0);
/* the streak after a check-in that reports a later challenge day ddIn, and (2.57) the game's own streak dsIn */
export const dsNext = (ds, dd, ddIn, dsIn) => Math.max(dd && ddIn === dd + 1 ? ds + 1 : 1, Math.min(dsIn, dd ? ds + (ddIn - dd) : SEED_DS));

const KEY_RE = /^[a-z0-9]{24,32}$/;
const ID_RE = /^[a-f0-9]{16}$/;
const CODE_RE = /^[A-HJ-NP-Z2-9]{6}$/;
const ROOM_RE = /^(main-[1-9]|lb-[a-z0-9]{4,8})$/;
const ALPH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const HDR = { 'Cache-Control': 'no-store', 'Content-Type': 'application/json' };
const ACTIONS = new Set(['hb', 'add', 'addid', 'acc', 'dec', 'rm', 'msg', 'th', 'evc', 'board', 'invite']);
/* direct messages: friends only, kept on the server until read (and a while after) */
const MSG_LEN = 200;           /* characters per message */
const MSG_KEEP = 100;          /* messages kept per pair of friends; older ones drop off */
const MSG_UNREAD_MAX = 50;     /* unread messages one rider can have waiting from one friend; they must read before more can be sent */
const MSG_GAP_MS = 800;        /* least time between two messages from one rider */
const MSG_PER_MIN = 20;        /* messages one rider can send per minute */
const TH_SHOW = 60;            /* messages sent back when a conversation is opened */
const INVITE = '\u001f'; /* stripped from typed messages, added only by the Hub after verifying a host */

const num = (v, lo, hi, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);
const int = (v, lo, hi, d = 0) => Math.round(num(v, lo, hi, d));
const envInt = (v, d) => { const n = parseInt(v, 10); return Number.isFinite(n) && n >= 0 ? n : d; };
const json = (o, code = 200) => new Response(JSON.stringify(o), { status: code, headers: HDR });

/* POST /fr  { k, a, ... }  ->  { ok, err?, me: { code, xp, lv }, friends, reqs, out } */
export async function hubRoute(request, url, env, originOk, ctx) {
  if (!env.HUB) return new Response('Not found', { status: 404 });
  const origin = request.headers.get('Origin');
  if (origin && !originOk(origin, url, env)) return new Response('Forbidden', { status: 403 });
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: HDR });
  try {
    const len = parseInt(request.headers.get('Content-Length') || '0', 10);
    if (len > 1000) return new Response('Too large', { status: 413, headers: HDR });
    const text = await request.text();
    if (text.length > 1000) return new Response('Too large', { status: 413, headers: HDR });
    let d = null;
    try { d = JSON.parse(text); } catch (e) { /* falls through */ }
    if (!d || typeof d !== 'object' || typeof d.k !== 'string' || !KEY_RE.test(d.k) || !ACTIONS.has(d.a)) return new Response('Bad request', { status: 400, headers: HDR });
    const stub = env.HUB.get(env.HUB.idFromName('global'));
    const id = await idOf(d.k);
    if (typeof d.nm === 'string' && (await hiddenIds(env)).has(id)) d.nm = HIDDEN_NM; /* 2.75: the owner reset this rider's name */
    const res = await stub.act(id, d, request.headers.get('CF-Connecting-IP') || 'unknown');
    if (d.a === 'board' && res.body.ok) {
      const group = [id, ...res.body.friends.map(f => f.id)];
      const board = env.BOARD.get(env.BOARD.idFromName('global'));
      res.body.board = await board.circle(group);
      res.body.self = id;
    }
    if (res.hit && ctx && on(env, 'DISCORD_CLAUDE')) ctx.waitUntil(claudePost(env, res.hit, url.origin));
    return json(res.body, res.code);
  } catch (e) {
    return new Response('Unavailable', { status: 503, headers: HDR });
  }
}

/* Discord: a rider passed a step of the Claude ladder (5, 10, 25, 50, 100 wins on Normal or Hard). Each step can only be passed once, since the count only goes up. */
async function claudePost(env, h, site) {
  try {
    const top = h.i === CL_STEPS[CL_STEPS.length - 1][0];
    const msg = top
      ? `🌌 **${esc(h.nm)}** has beaten Claude **${h.i} times** and reached **${h.title}**. The ladder is complete.`
      : `🧠 **${esc(h.nm)}** has beaten Claude **${h.i} times** and unlocked **${h.title}**.`;
    await post(env, msg + (h.i >= 10 && site ? `\n-# Think you can do it? ${site}` : ''), { ...(site ? { site } : {}), ch: 'leaderboard' });
  } catch (e) { /* the post is a bonus */ }
}

export class Hub extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS pl (id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, nm TEXT NOT NULL, xp INTEGER NOT NULL, lv INTEGER NOT NULL, c INTEGER NOT NULL, seen INTEGER NOT NULL, room TEXT NOT NULL, hide INTEGER NOT NULL, t INTEGER NOT NULL)');
    /* progress columns added in 2.28 (ex, cw, cwt = when cw last went up, 0 until the first report) */
    const have = new Set(this.sql.exec('PRAGMA table_info(pl)').toArray().map((r) => r.name));
    for (const c of ['ex', 'cw', 'cwt', 'tw', 'twt', 'ds', 'dd', 'lb', 'ek', 'eb', 'el', 'en', 'em', 'cc', 'lt']) if (!have.has(c)) this.sql.exec(`ALTER TABLE pl ADD COLUMN ${c} INTEGER NOT NULL DEFAULT 0`);
    this.sql.exec('CREATE TABLE IF NOT EXISTS fr (a TEXT NOT NULL, b TEXT NOT NULL, st INTEGER NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (a, b))');
    this.sql.exec('CREATE INDEX IF NOT EXISTS fr_b ON fr (b)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS dm (n INTEGER PRIMARY KEY AUTOINCREMENT, a TEXT NOT NULL, b TEXT NOT NULL, t INTEGER NOT NULL, tx TEXT NOT NULL, rd INTEGER NOT NULL)');
    this.sql.exec('CREATE INDEX IF NOT EXISTS dm_b ON dm (b, rd)');
    this.sql.exec('CREATE INDEX IF NOT EXISTS dm_ab ON dm (a, b, n)');
    /* 2.49 Level Rush: ek = the event the rider is in, eb = their level when it started for them, el = their level since, en = rewards redeemed;
       evr = every redemption (shown at /ev) */
    this.sql.exec('CREATE TABLE IF NOT EXISTS evr (n INTEGER PRIMARY KEY AUTOINCREMENT, k INTEGER NOT NULL, id TEXT NOT NULL, nm TEXT NOT NULL, c TEXT NOT NULL, lv INTEGER NOT NULL, t INTEGER NOT NULL)');
    this.ev = evTimes(env);
    this.n = this.sql.exec('SELECT COUNT(*) AS n FROM pl').toArray()[0].n;
    this.ips = new Map();
    this.sent = new Map();
    this.gap = envInt(env.HUB_GAP_MS, GAP_MS);
    this.onlineMs = envInt(env.HUB_ONLINE_MS, ONLINE_MS);
    /* message limits can be shortened with Worker variables so the tests do not have to send hundreds of messages */
    this.dm = { gap: envInt(env.DM_GAP_MS, MSG_GAP_MS), unread: envInt(env.DM_UNREAD_MAX, MSG_UNREAD_MAX) || MSG_UNREAD_MAX, perMin: envInt(env.DM_PER_MIN, MSG_PER_MIN) || MSG_PER_MIN, keep: envInt(env.DM_KEEP, MSG_KEEP) || MSG_KEEP };
    /* 2.64: riders merged into another account (src/merge.js). id = the rider that went away, dst = the account it went into, bak = a copy of what it had */
    this.sql.exec('CREATE TABLE IF NOT EXISTS mrg (id TEXT PRIMARY KEY, dst TEXT NOT NULL, t INTEGER NOT NULL, bak TEXT NOT NULL)');
    /* a merge that fails is rolled back (it is one transaction) and tried again at the next start; it never stops this from starting */
    for (const m of mergeList(env)) try { this.mergeOne(m.from, m.to); } catch (e) { console.log('merge failed', m.from, String(e)); }
    this.mv = new Set(this.sql.exec('SELECT id FROM mrg').toArray().map((r) => r.id));
  }

  /* 2.64: fold rider a into account b, once (see src/merge.js) */
  mergeOne(a, b) {
    if (this.one('SELECT 1 AS x FROM mrg WHERE id = ?', a)) return;
    this.ctx.storage.transactionSync(() => {
      const A = this.one('SELECT * FROM pl WHERE id = ?', a), B = this.one('SELECT * FROM pl WHERE id = ?', b);
      const bak = { pl: A, fr: this.sql.exec('SELECT * FROM fr WHERE a = ? OR b = ?', a, a).toArray() };
      if (A && !B) this.sql.exec('UPDATE pl SET id = ? WHERE id = ?', b, a);
      else if (A) {
        const xp = Math.min(MAX_XP, A.xp + B.xp);
        const st = A.dd > B.dd || (A.dd === B.dd && A.ds > B.ds) ? A : B; /* the better daily streak */
        const lk = A.lt > B.lt ? A : B; /* the later emblem and card pick */
        this.sql.exec(
          'UPDATE pl SET xp = ?, lv = ?, ex = ?, cw = ?, cwt = ?, tw = ?, twt = ?, ds = ?, dd = ?, lb = ?, em = ?, cc = ?, lt = ? WHERE id = ?',
          xp, lvOf(xp), (A.ex | B.ex) & EX_MASK, Math.min(MAX_CW, A.cw + B.cw), Math.max(A.cwt, B.cwt), Math.min(MAX_TW, A.tw + B.tw), Math.max(A.twt, B.twt),
          st.ds, st.dd, Math.max(A.lb, B.lb), lk.em, lk.cc, lk.lt, b
        );
        this.sql.exec('DELETE FROM pl WHERE id = ?', a);
      }
      /* friends and requests move over; where b already has one with the same rider, b's stays (an accepted one wins over a request) */
      for (const r of bak.fr) {
        const o = r.a === a ? r.b : r.a;
        if (o === b) continue;
        const ex = this.one('SELECT st FROM fr WHERE (a = ? AND b = ?) OR (a = ? AND b = ?)', b, o, o, b);
        if (!ex) this.sql.exec('INSERT INTO fr (a, b, st, t) VALUES (?, ?, ?, ?)', r.a === a ? b : o, r.a === a ? o : b, r.st, r.t);
        else if (ex.st !== 1 && r.st === 1) this.sql.exec('UPDATE fr SET st = 1 WHERE (a = ? AND b = ?) OR (a = ? AND b = ?)', b, o, o, b);
      }
      this.sql.exec('DELETE FROM fr WHERE a = ? OR b = ?', a, a);
      this.sql.exec('UPDATE dm SET a = ? WHERE a = ? AND b <> ?', b, a, b);
      this.sql.exec('UPDATE dm SET b = ? WHERE b = ? AND a <> ?', b, a, b);
      this.sql.exec('DELETE FROM dm WHERE a = ? OR b = ?', a, a);
      this.sql.exec('INSERT INTO mrg (id, dst, t, bak) VALUES (?, ?, ?, ?)', a, b, Date.now(), JSON.stringify(bak));
    });
    this.n = this.one('SELECT COUNT(*) AS n FROM pl').n;
  }

  one(sql, ...a) { return this.sql.exec(sql, ...a).toArray()[0] || null; }
  all(sql, ...a) { return this.sql.exec(sql, ...a).toArray(); }
  /* 2.75: the owner reset a rider's name, or gave it back (src/admin.js, src/admhide.js) */
  admNm(id, nm) { this.sql.exec('UPDATE pl SET nm = ? WHERE id = ?', nm, id); return true; }
  /* 2.74: the owner gives a rider lv levels of XP (src/admin.js); like linkBoost, progress into the current level is kept */
  admXp(id, lv) {
    const r = this.one('SELECT xp FROM pl WHERE id = ?', id);
    if (!r) return null;
    const from = lvOf(r.xp);
    let add = 0;
    for (let l = from; l < Math.min(MAXLV, from + lv); l++) add += need(l);
    const xp = Math.min(MAX_XP, r.xp + add);
    this.sql.exec('UPDATE pl SET xp = ?, lv = ? WHERE id = ?', xp, lvOf(xp), id);
    return { from, to: lvOf(xp), xp };
  }

  /* 2.48: levels for the leaderboard rows (src/board.js), and the public part of a rider's progress for their profile card */
  /* with looks (2.60): { id: [lv, em, cc] } instead of { id: lv } */
  levels(ids, looks) {
    const out = {};
    for (let i = 0; i < ids.length; i += 90) {
      const ch = ids.slice(i, i + 90);
      for (const r of this.sql.exec(`SELECT id, lv, em, cc FROM pl WHERE id IN (${ch.map(() => '?').join(',')})`, ...ch).toArray()) out[r.id] = looks ? [r.lv, r.em | 0, r.cc | 0] : r.lv;
    }
    return out;
  }
  pub(id) {
    const r = this.one('SELECT lv, ex, cw, ds, dd, em, cc FROM pl WHERE id = ?', id);
    if (!r) return null;
    return { lv: r.lv, ex: r.ex | 0, cw: r.cw | 0, ds: dsLive(r.ds, r.dd, chDay(Date.now())), em: r.em | 0, cc: r.cc | 0 };
  }

  /* 2.45: the Discord link bonus, +LINK_LEVELS levels of XP (progress into the current level is kept), once per rider: lb is when it was given.
     Called by src/link.js, which also allows it only once per Discord member. Returns { from, to, xp } or null (given before, or no record). */
  linkBoost(id) {
    const r = this.one('SELECT xp, lb FROM pl WHERE id = ?', id);
    if (!r || r.lb) return null;
    const from = lvOf(r.xp);
    let add = 0;
    for (let l = from; l < Math.min(MAXLV, from + LINK_LEVELS); l++) add += need(l);
    const xp = Math.min(MAX_XP, r.xp + add);
    this.sql.exec('UPDATE pl SET xp = ?, lv = ?, lb = ? WHERE id = ?', xp, lvOf(xp), Date.now(), id);
    return { from, to: lvOf(xp), xp };
  }

  newCode() {
    for (let i = 0; i < 20; i++) {
      let s = '';
      for (let j = 0; j < 6; j++) s += ALPH[Math.floor(Math.random() * ALPH.length)];
      if (!this.one('SELECT 1 AS x FROM pl WHERE code = ?', s)) return s;
    }
    return null;
  }

  /* create or refresh my own record (name, level, color, where I am, whether to show as online, and the progress that follows the account).
     Returns { nm, n, i } when the rider just passed a step of the Claude ladder (the route posts it to Discord), else null. */
  save(id, d) {
    const t = Date.now();
    const old = this.one('SELECT xp, lv, t, ex, cw, cwt, tw, twt, ds, dd, ek FROM pl WHERE id = ?', id);
    const evOn = t >= this.ev.s && t < this.ev.e;
    if (old && t - old.t < this.gap) return null;
    const nm = cleanName(d.nm) || 'Rider';
    const room = typeof d.room === 'string' && ROOM_RE.test(d.room) ? d.room : '';
    const hide = d.hide ? 1 : 0;
    const exIn = int(d.ex, 0, EX_MASK), cwIn = int(d.cw, 0, MAX_CW), twIn = int(d.tw, 0, MAX_TW), today = chDay(t), ddIn = int(d.dd, 0, today);
    const ddOk = ddIn >= today - 1;
    let xp = int(d.xp, 0, MAX_XP);
    if (old) {
      const dt = Math.max(1, (t - old.t) / 1000);
      xp = Math.max(old.xp, Math.min(xp, old.xp + Math.ceil(dt * XPS) + XP_BURST));
      const ex = old.ex | exIn;
      let cw = old.cw, cwt = old.cwt, hit = null;
      if (!old.cwt) { /* the first report: wins from before this existed */
        if (cwIn > 0) { cw = Math.min(cwIn, SEED_CW); cwt = t; }
      } else if (cwIn > old.cw) {
        cw = old.cw + Math.min(cwIn - old.cw, Math.min(CW_JUMP, 2 + Math.floor((t - old.cwt) / CW_SEC)));
        cwt = t;
        for (const [n, title] of CL_STEPS) if (old.cw < n && cw >= n) hit = { nm, n: cw, i: n, title };
      }
      let tw = old.tw, twt = old.twt;
      if (twIn > old.tw) { tw = old.twt ? old.tw + Math.min(twIn - old.tw, 1 + Math.floor((t - old.twt) / TW_SEC)) : Math.min(twIn, SEED_TW); twt = t; }
      let ds = old.ds, dd = old.dd;
      if (ddOk && ddIn > old.dd) {
        ds = dsNext(old.ds, old.dd, ddIn, int(d.ds, 0, 100000));
        dd = ddIn;
      }
      this.sql.exec('UPDATE pl SET nm = ?, xp = ?, lv = ?, c = ?, seen = ?, room = ?, hide = ?, t = ?, ex = ?, cw = ?, cwt = ?, tw = ?, twt = ?, ds = ?, dd = ? WHERE id = ?', nm, xp, lvOf(xp), int(d.c, 0, 0xffffff), t, room, hide, t, ex, cw, cwt, tw, twt, ds, dd, id);
      const lk = lookOf(d, t);
      if (lk) this.sql.exec('UPDATE pl SET em = ?, cc = ?, lt = ? WHERE id = ? AND lt < ?', lk[0], lk[1], lk[2], id, lk[2]);
      if (evOn) {
        /* Level Rush: the first check-in during the event takes the level the rider had before it as their starting point */
        if (old.ek !== EV.key) this.sql.exec('UPDATE pl SET ek = ?, eb = ?, el = ?, en = 0 WHERE id = ?', EV.key, old.lv, lvOf(xp), id);
        else this.sql.exec('UPDATE pl SET el = ? WHERE id = ?', lvOf(xp), id);
      }
      return hit;
    }
    const code = this.newCode();
    if (!code) return null;
    xp = Math.min(xp, SEED_XP);
    const cw = Math.min(cwIn, SEED_CW);
    const tw = Math.min(twIn, SEED_TW);
    this.sql.exec('INSERT INTO pl (id, code, nm, xp, lv, c, seen, room, hide, t, ex, cw, cwt, tw, twt, ds, dd) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', id, code, nm, xp, lvOf(xp), int(d.c, 0, 0xffffff), t, room, hide, t, exIn, cw, cw > 0 ? t : 0, tw, tw > 0 ? t : 0, ddOk && ddIn ? dsNext(0, 0, ddIn, int(d.ds, 0, 100000)) : 0, ddOk ? ddIn : 0);
    if (evOn) this.sql.exec('UPDATE pl SET ek = ?, eb = ?, el = ?, en = 0 WHERE id = ?', EV.key, lvOf(xp), lvOf(xp), id);
    const lk = lookOf(d, t);
    if (lk) this.sql.exec('UPDATE pl SET em = ?, cc = ?, lt = ? WHERE id = ?', lk[0], lk[1], lk[2], id);
    this.n++;
    if (this.n > MAX_PLAYERS) { /* the least recently seen riders drop off, with their friend links */
      this.sql.exec('DELETE FROM pl WHERE id IN (SELECT id FROM pl ORDER BY seen ASC LIMIT 500)');
      this.sql.exec('DELETE FROM fr WHERE a NOT IN (SELECT id FROM pl) OR b NOT IN (SELECT id FROM pl)');
      this.sql.exec('DELETE FROM dm WHERE a NOT IN (SELECT id FROM pl) OR b NOT IN (SELECT id FROM pl)');
      this.n = this.one('SELECT COUNT(*) AS n FROM pl').n;
    }
    return null;
  }

  snap(id) {
    const t = Date.now(), today = chDay(t), me = this.one('SELECT code, xp, lv, ex, cw, tw, ds, dd, em, cc, lt FROM pl WHERE id = ?', id);
    const fr = this.sql.exec('SELECT p.id AS id, p.code AS code, p.nm AS nm, p.lv AS lv, p.c AS c, p.seen AS seen, p.room AS room, p.hide AS hide, p.ex AS ex, p.cw AS cw, p.tw AS tw, p.ds AS ds, p.dd AS dd, p.em AS em, p.cc AS cc FROM fr f JOIN pl p ON p.id = (CASE WHEN f.a = ? THEN f.b ELSE f.a END) WHERE f.st = 1 AND (f.a = ? OR f.b = ?) LIMIT ?', id, id, id, MAX_FRIENDS).toArray()
      .map((r) => { const on = !r.hide && r.seen > t - this.onlineMs; return { id: r.id, code: r.code, nm: r.nm, lv: r.lv, c: r.c, on: on ? 1 : 0, room: on ? r.room : '', ex: r.ex, cw: r.cw, tw: r.tw, ds: dsLive(r.ds, r.dd, today), em: r.em | 0, cc: r.cc | 0 }; });
    /* unread messages waiting for me, per friend: how many, and the newest one as a short preview */
    let unread = 0;
    for (const u of this.sql.exec('SELECT a, COUNT(*) AS n, MAX(n) AS mx FROM dm WHERE b = ? AND rd = 0 GROUP BY a', id).toArray()) {
      const f = fr.find((x) => x.id === u.a);
      if (!f) continue;
      const m = this.one('SELECT tx, t FROM dm WHERE n = ?', u.mx);
      f.un = u.n; f.ux = u.mx; f.lm = m ? m.tx.replace(INVITE, '').slice(0, 80) : ''; f.lt = m ? m.t : 0;
      unread += u.n;
    }
    const reqs = this.sql.exec('SELECT p.id AS id, p.code AS code, p.nm AS nm, p.lv AS lv, p.c AS c FROM fr f JOIN pl p ON p.id = f.a WHERE f.b = ? AND f.st = 0 ORDER BY f.t DESC LIMIT ?', id, MAX_IN).toArray();
    const out = this.sql.exec('SELECT p.id AS id, p.code AS code, p.nm AS nm FROM fr f JOIN pl p ON p.id = f.b WHERE f.a = ? AND f.st IN (0, 2) ORDER BY f.t DESC LIMIT ?', id, MAX_OUT).toArray();
    const ev = this.evMine(id, t);
    return { me: me ? { code: me.code, xp: me.xp, lv: me.lv, ex: me.ex, cw: me.cw, tw: me.tw, ds: dsLive(me.ds, me.dd, today), dd: me.dd, em: me.em | 0, cc: me.cc | 0, lt: me.lt || 0, ...(ev ? { ev } : {}) } : null, friends: fr, reqs, out, unread };
  }

  /* Level Rush for one rider: the event times, and their start level, current level and rewards redeemed (null when no event is on) */
  evMine(id, t) {
    const T = this.ev;
    if (t >= T.r) return null;
    const r = this.one('SELECT ek, eb, el, en FROM pl WHERE id = ?', id);
    const mine = r && r.ek === EV.key;
    return { k: EV.key, s: T.s, e: T.e, r: T.r, st: EV.step, tk: EV.tk, cr: EV.cr, b: mine ? r.eb : 0, l: mine ? r.el : 0, n: mine ? r.en : 0, now: t };
  }

  /* redeem one reward: c = 'tk' (2.0 tokens) or 'cr' (80 credits). Returns the reward, or an error code. */
  evClaim(id, c, t) {
    const T = this.ev;
    if (c !== 'tk' && c !== 'cr') return { err: 'bad' };
    if (t < T.s || t >= T.r) return { err: 'noev' };
    const r = this.one('SELECT nm, ek, eb, el, en FROM pl WHERE id = ?', id);
    if (!r || r.ek !== EV.key || Math.floor((r.el - r.eb) / EV.step) <= r.en) return { err: 'none' };
    this.sql.exec('UPDATE pl SET en = en + 1 WHERE id = ?', id);
    this.sql.exec('INSERT INTO evr (k, id, nm, c, lv, t) VALUES (?, ?, ?, ?, ?, ?)', EV.key, id, r.nm, c, r.el, t);
    return { evg: { c, v: c === 'tk' ? EV.tk : EV.cr } };
  }

  /* GET /ev: who redeemed what, and how the event is going */
  evReport() {
    const T = this.ev, k = EV.key;
    const log = this.sql.exec('SELECT nm, c, lv, t FROM evr WHERE k = ? ORDER BY n DESC LIMIT 1000', k).toArray();
    const riders = this.sql.exec('SELECT id, nm, eb, el, en FROM pl WHERE ek = ? AND (el - eb >= ? OR en > 0) ORDER BY (el - eb) DESC LIMIT 500', k, EV.step).toArray()
      .map((r) => ({ nm: r.nm, from: r.eb, to: r.el, earned: Math.floor((r.el - r.eb) / EV.step), redeemed: r.en, tk: 0, cr: 0, id: r.id }));
    for (const x of this.sql.exec('SELECT id, c, COUNT(*) AS n FROM evr WHERE k = ? GROUP BY id, c', k).toArray()) {
      const r = riders.find((y) => y.id === x.id);
      if (r) r[x.c] = x.n;
    }
    for (const r of riders) delete r.id;
    const joined = this.one('SELECT COUNT(*) AS n FROM pl WHERE ek = ?', k).n;
    const tot = { tk: log.filter((x) => x.c === 'tk').length, cr: log.filter((x) => x.c === 'cr').length };
    return { name: EV.name, s: T.s, e: T.e, r: T.r, step: EV.step, joined, redeemed: tot, riders, log };
  }

  count(sql, ...a) { return this.one(sql, ...a).n; }

  friends(a, b) { return !!this.one('SELECT 1 AS x FROM fr WHERE st = 1 AND ((a = ? AND b = ?) OR (a = ? AND b = ?))', a, b, b, a); }

  /* send a direct message to a friend; returns an error code or '' */
  send(id, d, t) {
    const to = typeof d.to === 'string' && ID_RE.test(d.to) ? d.to : '';
    if (!to || to === id || !this.friends(id, to)) return 'nofriend';
    const tx = typeof d.tx === 'string' ? d.tx.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MSG_LEN) : '';
    if (!tx) return 'empty';
    if (isBad(tx)) return 'bad';
    let q = this.sent.get(id);
    if (!q) this.sent.set(id, q = { last: 0, w: t, n: 0 });
    if (t - q.last < this.dm.gap) return 'slow';
    if (t - q.w > 60000) { q.w = t; q.n = 0; }
    if (q.n >= this.dm.perMin) return 'slow';
    if (this.sent.size > 1000) for (const [k, x] of this.sent) if (t - x.last > 120000) this.sent.delete(k);
    if (this.count('SELECT COUNT(*) AS n FROM dm WHERE a = ? AND b = ? AND rd = 0', id, to) >= this.dm.unread) return 'full';
    q.last = t; q.n++;
    this.sql.exec('INSERT INTO dm (a, b, t, tx, rd) VALUES (?, ?, ?, ?, 0)', id, to, t, d.a === 'invite' ? INVITE + tx : tx);
    this.sql.exec('DELETE FROM dm WHERE n IN (SELECT n FROM dm WHERE (a = ? AND b = ?) OR (a = ? AND b = ?) ORDER BY n DESC LIMIT -1 OFFSET ?)', id, to, to, id, this.dm.keep);
    return '';
  }

  /* open a conversation: the newest messages (or only those after d.since), and everything the friend sent me is now read */
  thread(id, d) {
    const o = typeof d.id === 'string' && ID_RE.test(d.id) ? d.id : '';
    if (!o || !this.friends(id, o)) return null;
    const since = int(d.since, 0, Number.MAX_SAFE_INTEGER);
    const rows = since
      ? this.sql.exec('SELECT n, a, t, tx, rd FROM dm WHERE n > ? AND ((a = ? AND b = ?) OR (a = ? AND b = ?)) ORDER BY n ASC LIMIT ?', since, id, o, o, id, this.dm.keep).toArray()
      : this.sql.exec('SELECT n, a, t, tx, rd FROM (SELECT n, a, t, tx, rd FROM dm WHERE (a = ? AND b = ?) OR (a = ? AND b = ?) ORDER BY n DESC LIMIT ?) ORDER BY n ASC', id, o, o, id, TH_SHOW).toArray();
    this.sql.exec('UPDATE dm SET rd = 1 WHERE a = ? AND b = ? AND rd = 0', o, id);
    /* rd tells the sender's side whether their message has been read */
    return { id: o, msgs: rows.map((r) => ({ n: r.n, me: r.a === id ? 1 : 0, t: r.t, tx: r.tx.replace(INVITE, ''), rd: r.rd, ...(r.tx.startsWith(INVITE) ? { inv: 1 } : {}) })) };
  }

  async act(id, d, ip) {
    const t = Date.now();
    let b = this.ips.get(ip);
    if (!b || t - b.t > 60000) b = { t, n: 0 };
    b.n++;
    this.ips.set(ip, b);
    if (this.ips.size > 500) for (const [k, x] of this.ips) if (t - x.t > 60000) this.ips.delete(k);
    if (b.n > IP_PER_MIN) return { code: 429, body: { ok: false, err: 'slow' } };
    if (this.mv.has(id)) return { code: 410, body: { ok: false, err: 'merged' } }; /* 2.64: this rider was merged into another account */

    const hit = d.a === 'hb' ? this.save(id, d) : null;
    if (!this.one('SELECT 1 AS x FROM pl WHERE id = ?', id)) return { code: 200, body: { ok: false, err: 'nohb', ...this.snap(id) } };

    let err = '';
    if (d.a === 'add' || d.a === 'addid') {
      let to = null;
      if (d.a === 'add') {
        const code = typeof d.to === 'string' ? d.to.toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
        to = CODE_RE.test(code) ? this.one('SELECT id FROM pl WHERE code = ?', code) : null;
      } else {
        /* from the global leaderboard: its rows carry the same public id as the profile */
        to = typeof d.id === 'string' && ID_RE.test(d.id) ? this.one('SELECT id FROM pl WHERE id = ?', d.id) : null;
      }
      if (!to) err = 'notfound';
      else if (to.id === id) err = 'self';
      else {
        const mine = this.one('SELECT st FROM fr WHERE a = ? AND b = ?', id, to.id), theirs = this.one('SELECT st FROM fr WHERE a = ? AND b = ?', to.id, id);
        if ((mine && mine.st === 1) || (theirs && theirs.st === 1)) err = 'already';
        else if (theirs && theirs.st === 0) { /* they already asked me: that is a yes from both sides */
          if (this.count('SELECT COUNT(*) AS n FROM fr WHERE st = 1 AND (a = ? OR b = ?)', id, id) >= MAX_FRIENDS) err = 'full';
          else { this.sql.exec('UPDATE fr SET st = 1, t = ? WHERE a = ? AND b = ?', t, to.id, id); this.sql.exec('DELETE FROM fr WHERE a = ? AND b = ?', id, to.id); }
        } else if (mine) { /* asked before (or was turned down, which stays quiet) */
          if (mine.st === 0) this.sql.exec('UPDATE fr SET t = ? WHERE a = ? AND b = ?', t, id, to.id);
        } else if (this.count('SELECT COUNT(*) AS n FROM fr WHERE a = ? AND st IN (0, 2)', id) >= MAX_OUT) err = 'many';
        else if (this.count('SELECT COUNT(*) AS n FROM fr WHERE b = ? AND st = 0', to.id) >= MAX_IN) err = 'busy';
        else this.sql.exec('INSERT INTO fr (a, b, st, t) VALUES (?, ?, 0, ?)', id, to.id, t);
      }
    } else if (d.a === 'acc' || d.a === 'dec') {
      const from = typeof d.id === 'string' && ID_RE.test(d.id) ? d.id : '';
      const row = from ? this.one('SELECT st FROM fr WHERE a = ? AND b = ?', from, id) : null;
      if (!row || row.st !== 0) err = 'gone';
      else if (d.a === 'dec') this.sql.exec('UPDATE fr SET st = 2, t = ? WHERE a = ? AND b = ?', t, from, id);
      else if (this.count('SELECT COUNT(*) AS n FROM fr WHERE st = 1 AND (a = ? OR b = ?)', id, id) >= MAX_FRIENDS) err = 'full';
      else this.sql.exec('UPDATE fr SET st = 1, t = ? WHERE a = ? AND b = ?', t, from, id);
    } else if (d.a === 'rm') {
      const o = typeof d.id === 'string' && ID_RE.test(d.id) ? d.id : '';
      if (o) {
        this.sql.exec('DELETE FROM fr WHERE (a = ? AND b = ?) OR (a = ? AND b = ?)', id, o, o, id);
        this.sql.exec('DELETE FROM dm WHERE (a = ? AND b = ?) OR (a = ? AND b = ?)', id, o, o, id);
      }
    } else if (d.a === 'invite') {
      /* An invitation is a filtered friend message. Also require a visible online recipient
         and limit invitations to one per pair per minute, even across reloads. */
      const to = typeof d.to === 'string' && ID_RE.test(d.to) ? d.to : '';
      const code = typeof d.code === 'string' && /^[A-HJ-NP-Z2-9]{4,8}$/.test(d.code) ? d.code : '';
      if (!to || !code || !this.friends(id, to)) err = 'nofriend';
      else if (!await this.env.ARENA.get(this.env.ARENA.idFromName('lb-' + code.toLowerCase())).canInvite(id)) err = 'nohost';
      else if (!this.one('SELECT 1 FROM pl WHERE id = ? AND hide = 0 AND seen > ?', to, t - this.onlineMs)) err = 'offline';
      else if (this.one("SELECT 1 FROM dm WHERE a = ? AND b = ? AND t > ? AND substr(tx, 1, 1) = ? LIMIT 1", id, to, t - 60000, INVITE)) err = 'invited';
      else err = this.send(id, { a: 'invite', to, tx: 'Private match invite: ' + code }, Date.now());
    } else if (d.a === 'msg') {
      err = this.send(id, d, t);
    }
    let evg = null;
    if (d.a === 'evc') {
      const r = this.evClaim(id, d.c, t);
      if (r.err) err = r.err; else evg = r.evg;
    }
    const body = { ok: !err, ...(err ? { err } : {}), ...(evg ? { evg } : {}) };
    if (d.a === 'th' && !err) {
      const th = this.thread(id, d);
      if (th) body.th = th; else body.ok = false, body.err = 'nofriend';
    }
    return { code: 200, body: { ...body, ...this.snap(id) }, hit };
  }
}

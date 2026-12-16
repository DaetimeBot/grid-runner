/* Global leaderboard: one Durable Object (SQLite) with one row per browser, and the /lb route that fronts it.

   Scores are on the honor system with sanity limits (a rider name can be protected with a password, see acct.js, but the scores themselves are still reported by the rider's own game):
     - a browser keeps a private random key; the public row id is a hash of it, so nobody else can write your row
     - kills only go up, and only as fast as a person could plausibly derez; the longest life only as fast as time passes
     - names go through the same filter as chat, and writes are limited per browser and per network address
   Somebody determined can still drip-feed numbers. It is a friendly board, not an anti-cheat system. */
import { DurableObject } from 'cloudflare:workers';
import { isBad } from './filter.js';
import { mergeList } from './merge.js';
import { hiddenIds, HIDDEN_NM } from './admhide.js';

const TOP_EACH = 100;       /* rows sent: the top 100 by kills plus the top 100 by longest life (shared rows count once) */
const MAX_ROWS = 1000;      /* the board never holds more than this; the lowest scores drop off */
const MAX_KILLS = 1000000;
const MAX_LIFE = 7200;      /* seconds, the longest single ride that is believable */
const SEED_KILLS = 3000;    /* a first upload may bring this many career kills saved on the device before the board existed */
const SEED_LIFE = 1800;
const KPS = 1.5;            /* most derezzes a rider can add per second of real time, plus a small burst allowance */
const GAP_MS = 8000;        /* least time between two writes for one browser */
const IP_PER_MIN = 30;      /* writes per minute from one network address */
const CACHE_MS = 15000;     /* the Worker keeps the top list this long, so many open boards cost one lookup */

/* Tournament winners (2.16). The winner's own game reports a win once the final is over, so this is the honor system too: a report needs a
   board row with at least WIN_MIN_KILLS kills, one rider key can report WIN_MAX_EACH wins and one per WIN_GAP_MS, and one address
   WIN_IP_DAY a day. The list shows the newest WIN_LIST; the site keeps WIN_KEEP reports (gifts are never dropped). */
const WIN_MIN_KILLS = 10;
const WIN_MAX_EACH = 60;
const WIN_GAP_MS = 60000;
const WIN_IP_DAY = 30;
const WIN_LIST = 40;
const WIN_KEEP = 400;
/* Prizes the host gives by hand: a gift is a row in the winners list that its rider collects once (it lands in their Winnings list, where it
   can be cashed in for GIFT_V credits). id = the rider's public row id (see /lb). To give another rider one, add a line and redeploy. */
const GIFT_W = 'gift-1g-cart';
const GIFT_P = '1G Cart';
const GIFT_V = 300;
/* win: 1 = the gift is the prize of a real tournament win from before wins were recorded, so it also counts as 1 tournament win (2.41.1) */
const GIFTS = [{ id: '07ad96a9a1db2757', nm: 'Est x 99', win: 1 }, { id: 'eaaf4d0f1f489ed9', nm: 'XIM', win: 1 }];

const ID_RE = /^[a-f0-9]{16}$/;
const WID_RE = /^[\w:.-]{3,90}$/; /* a tournament win id: lobby code, match number and the winner's id */
const KEY_RE = /^[a-z0-9]{24,32}$/;
const HDR = { 'Cache-Control': 'no-store', 'Content-Type': 'application/json' };

const num = (v, lo, hi, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);
const int = (v, lo, hi, d = 0) => Math.round(num(v, lo, hi, d));
const envInt = (v, d) => { const n = parseInt(v, 10); return Number.isFinite(n) && n >= 0 ? n : d; };
export function cleanName(s) {
  if (typeof s !== 'string') return '';
  const t = s.replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 16);
  return isBad(t) ? '' : t;
}
/* a prize is a few typed words: letters, digits and a little punctuation, through the same filter as names */
export function cleanPrize(s) {
  if (typeof s !== 'string') return '';
  const t = s.replace(/[^\p{L}\p{N} .,!'&+()\/:$€£¥%#-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 40); /* currency signs since 2.42.1, so a prize can read $300 */
  return isBad(t) ? '' : t;
}

/* A name that looks the same is the same name: case, spaces, dots, dashes and underscores do not count, accents are dropped, and
   the look-alike letters i, l and 1 (and o and 0) are treated as one. "Est x 99", "EST X99" and "est_x_99" are one name. */
export function nameKey(s) {
  const t = String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[\s_.-]+/g, '');
  return t.replace(/[il1]/g, 'l').replace(/[o0]/g, 'o');
}
/* names nobody may claim: they are what the game shows when there is no name, or whose voice the game uses */
const RESERVED = new Set(['rider', 'you', 'guest', 'player', 'admin', 'administrator', 'moderator', 'mod', 'staff', 'host', 'system', 'server', 'bot', 'ai', 'claude', 'anthropic', 'gridrunner', 'grid'].map(nameKey));
export const reserved = (u) => RESERVED.has(u);

/* the public row id: the browser's private key, hashed. The browser computes the same value to find its own row. */
export async function idOf(key) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('gr1:' + key));
  return [...new Uint8Array(b)].slice(0, 8).map((x) => x.toString(16).padStart(2, '0')).join('');
}

let cache = null;
async function top(stub, env) {
  const t = Date.now();
  if (cache && cache.until > t) return cache;
  const v = await stub.view();
  await addLv(env, [v.rows, v.champs || [], v.rws || []]);
  cache = { rows: v.rows, wins: v.wins, champs: v.champs || [], rws: v.rws || [], until: t + envInt(env.LB_CACHE_MS, CACHE_MS) };
  return cache;
}
/* 2.48: every rider's current level (lv) on the board rows, from the friends hub, which keeps it with sanity limits */
const hubOf = (env) => (env.HUB ? env.HUB.get(env.HUB.idFromName('global')) : null);
async function addLv(env, lists) {
  const hub = hubOf(env);
  if (!hub) return;
  const ids = [...new Set(lists.flat().map((r) => r && r.id).filter(Boolean))];
  if (!ids.length) return;
  let m = {};
  try { m = (await hub.levels(ids, 1)) || {}; } catch (e) { return; }
  for (const L of lists)
    for (const r of L) {
      const x = r && m[r.id];
      if (!Array.isArray(x)) continue;
      if (x[0] > 0) r.lv = x[0];
      if (x[1] > 0) r.em = x[1]; /* 2.60: the rider's emblem */
    }
}
const pfCache = new Map(); /* id -> { until, j }: a profile is looked up at most every 30 seconds */

/* GET /lb[?me=<row id>]  ->  { rows, mine }      POST /lb  { k, kills, life, nm, c, pf }  ->  204 */
export async function boardRoute(request, url, env, originOk) {
  if (!env.BOARD) return new Response('Not found', { status: 404 });
  const origin = request.headers.get('Origin');
  if (origin && !originOk(origin, url, env)) return new Response('Forbidden', { status: 403 });
  const stub = env.BOARD.get(env.BOARD.idFromName('global'));
  try {
    if (request.method === 'GET') {
      /* 2.48: GET /lb?p=<row id> -> a rider's public profile, only for riders with an account (404 for anyone else) */
      if (url.searchParams.has('p')) {
        const id = url.searchParams.get('p') || '';
        if (!ID_RE.test(id)) return new Response(JSON.stringify({ e: 'bad' }), { status: 400, headers: HDR });
        const t = Date.now(), hit = pfCache.get(id);
        if (hit && hit.until > t) return new Response(hit.j, { status: hit.s, headers: HDR });
        const b = await stub.profile(id);
        let j, s = 200;
        if (!b) { j = JSON.stringify({ e: 'none' }); s = 404; }
        else {
          let h = null;
          try { const hub = hubOf(env); h = hub ? await hub.pub(id) : null; } catch (e) {}
          j = JSON.stringify({ ...b, lv: (h && h.lv) || 1, ex: (h && h.ex) | 0, cw: (h && h.cw) | 0, ds: (h && h.ds) | 0, em: (h && h.em) | 0, cc: (h && h.cc) | 0 });
        }
        if (pfCache.size > 500) pfCache.clear();
        pfCache.set(id, { until: t + 30000, j, s });
        return new Response(j, { status: s, headers: HDR });
      }
      const me = url.searchParams.get('me') || '';
      const { rows, wins, champs, rws } = await top(stub, env);
      const mine = ID_RE.test(me) ? await stub.one(me) : null; /* always fresh, so a rider sees their own latest score even while the list is cached */
      if (mine) await addLv(env, [[mine]]);
      const gifts = ID_RE.test(me) ? await stub.gifts(me) : []; /* prizes waiting for this rider to collect (private: only their key can claim them) */
      return new Response(JSON.stringify({ rows, mine, wins, champs, rws, gifts }), { headers: HDR });
    }
    if (request.method === 'POST') {
      const len = parseInt(request.headers.get('Content-Length') || '0', 10);
      if (len > 1000) return new Response('Too large', { status: 413, headers: HDR });
      const text = await request.text();
      if (text.length > 1000) return new Response('Too large', { status: 413, headers: HDR });
      let d = null;
      try { d = JSON.parse(text); } catch (e) { /* falls through */ }
      if (!d || typeof d !== 'object' || typeof d.k !== 'string' || !KEY_RE.test(d.k)) return new Response('Bad request', { status: 400, headers: HDR });
      const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
      const reply = (res) => new Response(res.ok ? null : res.code === 429 ? 'Slow down' : 'Rejected', { status: res.ok ? 204 : res.code, headers: HDR });
      if (d.win && typeof d.win === 'object') { /* the winner's game reports a tournament win */
        const w = typeof d.win.i === 'string' && WID_RE.test(d.win.i) ? d.win.i : '';
        if (!w) return new Response('Bad request', { status: 400, headers: HDR });
        const res = await stub.winAdd(await idOf(d.k), w, cleanPrize(d.win.p), int(d.win.q, 0, 1000000), int(d.win.n, 2, 12, 2), ip);
        if (res.ok) cache = null;
        return reply(res);
      }
      if (typeof d.claim === 'string') { /* the rider's game has put a gift in their Winnings list */
        if (!WID_RE.test(d.claim)) return new Response('Bad request', { status: 400, headers: HDR });
        return reply(await stub.claim(await idOf(d.k), d.claim));
      }
      const v = {
        kills: int(d.kills, 0, MAX_KILLS),
        life: Math.round(num(d.life, 0, MAX_LIFE) * 10) / 10,
        nm: cleanName(d.nm) || 'Rider',
        c: int(d.c, 0, 0xffffff),
        pf: d.pf === 'm' || d.pf === 'd' ? d.pf : '',
        rw: int(d.rw, 0, 100000),
      };
      const id = await idOf(d.k);
      if ((await hiddenIds(env)).has(id)) v.nm = HIDDEN_NM; /* 2.75: the owner reset this rider's name */
      return reply(await stub.put(id, v, ip));
    }
    return new Response('Method not allowed', { status: 405, headers: HDR });
  } catch (e) {
    return new Response('Unavailable', { status: 503, headers: HDR });
  }
}

/* a board row, with how many tournaments the rider has won (tw). Gifted prizes are not wins and do not count (2.33.1), except the earlier wins marked in GIFTS (2.41.1) */
/* ac (2.48): the rider has an account with a password, so the game lets people open their profile from the board */
const COLS = "id, kills, life, nm, c, pf, (SELECT n FROM rwn WHERE rwn.id = lb.id) AS rw, (SELECT n FROM wct WHERE wct.id = lb.id) AS tw, (SELECT 1 FROM acct WHERE acct.id = lb.id) AS ac";
const tidy = (r) => { if (!r.rw) delete r.rw; if (!r.tw) delete r.tw; if (!r.ac) delete r.ac; return r; };

export class Board extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS lb (id TEXT PRIMARY KEY, kills INTEGER NOT NULL, life REAL NOT NULL, nm TEXT NOT NULL, c INTEGER NOT NULL, pf TEXT NOT NULL, t INTEGER NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS snap (id TEXT PRIMARY KEY, kills INTEGER NOT NULL)'); /* kills at the last weekly post */
    this.sql.exec('CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)');
    /* accounts: one per name (u is the folded name). k is the private key of the rider's leaderboard row; logging in hands it to a new device.
       ph is the salted password hash. (Level and friends already follow the key through the friends hub.) */
    this.sql.exec('CREATE TABLE IF NOT EXISTS acct (u TEXT PRIMARY KEY, nm TEXT NOT NULL, id TEXT NOT NULL, k TEXT NOT NULL, ph TEXT NOT NULL, t INTEGER NOT NULL)');
    this.sql.exec('CREATE INDEX IF NOT EXISTS acct_id ON acct (id)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS atry (k TEXT PRIMARY KEY, n INTEGER NOT NULL, t INTEGER NOT NULL)'); /* failed attempts, to slow guessing down */
    /* tournament wins: w = the win id, p = what was won (typed by the host), q = prize pool credits, n = riders; s = 0 reported by the winner,
       1 = a gift waiting to be collected, 2 = a gift collected. t is 1 on gifts, which have no known date. */
    this.sql.exec('CREATE TABLE IF NOT EXISTS win (id TEXT NOT NULL, w TEXT NOT NULL, nm TEXT NOT NULL, p TEXT NOT NULL, q INTEGER NOT NULL, n INTEGER NOT NULL, v INTEGER NOT NULL, t INTEGER NOT NULL, s INTEGER NOT NULL, PRIMARY KEY (id, w))');
    /* GIFT_EXTRA="<row id>:<name>,..." (a Worker variable) gives the same prize to more riders without a code change; tests use it */
    const extra = String(env.GIFT_EXTRA || '').split(',').map((x) => x.split(':')).filter((a) => ID_RE.test(a[0] || '') && a[1]).map((a) => ({ id: a[0], nm: cleanName(a[1]) || 'Rider' }));
    for (const g of GIFTS.concat(extra)) this.sql.exec('INSERT OR IGNORE INTO win (id, w, nm, p, q, n, v, t, s) VALUES (?, ?, ?, ?, 0, 0, ?, 1, 1)', g.id, GIFT_W, g.nm, GIFT_P, GIFT_V);
    /* tournament win counts for the Wins board (2.22): kept apart from win, which drops its oldest entries. Filled from win the first time. */
    if (!this.sql.exec("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'wct'").toArray().length) {
      this.sql.exec('CREATE TABLE wct (id TEXT PRIMARY KEY, n INTEGER NOT NULL, t INTEGER NOT NULL)');
      this.sql.exec('INSERT INTO wct (id, n, t) SELECT id, COUNT(*), MAX(t) FROM win WHERE s = 0 GROUP BY id');
    }
    /* earlier wins (2.41.1): each gift marked win adds 1 to that rider's tournament wins, once (wgc remembers who was credited) */
    this.sql.exec('CREATE TABLE IF NOT EXISTS wgc (id TEXT PRIMARY KEY)');
    for (const g of GIFTS) if (g.win && !this.sql.exec('SELECT 1 FROM wgc WHERE id = ?', g.id).toArray().length) {
      this.sql.exec('INSERT INTO wgc (id) VALUES (?)', g.id);
      this.sql.exec('INSERT INTO wct (id, n, t) VALUES (?, 1, 1) ON CONFLICT(id) DO UPDATE SET n = n + 1', g.id);
    }
    /* Public Arena round wins (2.24): one row per rider, counted from when this shipped */
    this.sql.exec('CREATE TABLE IF NOT EXISTS rwn (id TEXT PRIMARY KEY, n INTEGER NOT NULL, t INTEGER NOT NULL)');
    /* monthly seasons (2.31) were taken off in 2.39.1: their tables (ssn, ssw) are left as they are, unused */
    this.env = env;
    this.n = this.sql.exec('SELECT COUNT(*) AS n FROM lb').toArray()[0].n;
    this.ips = new Map();
    this.winGap = envInt(env.WIN_MIN_MS, WIN_GAP_MS);
    this.winIp = envInt(env.WIN_IP_DAY, WIN_IP_DAY);
    this.winMax = envInt(env.WIN_MAX, WIN_MAX_EACH);
    this.gap = envInt(env.LB_MIN_MS, GAP_MS);
    this.ipFails = envInt(env.ACCT_IP_FAILS, 100); /* wrong passwords from one address in ten minutes, across all names (a school shares one address) */
    /* 2.64: riders merged into another account (src/merge.js). id = the rider that went away, dst = the account it went into, bak = a copy of what it had */
    this.sql.exec('CREATE TABLE IF NOT EXISTS mrg (id TEXT PRIMARY KEY, dst TEXT NOT NULL, t INTEGER NOT NULL, bak TEXT NOT NULL)');
    /* a merge that fails is rolled back (it is one transaction) and tried again at the next start; it never stops this from starting */
    for (const m of mergeList(env)) try { this.mergeOne(m.from, m.to); } catch (e) { console.log('merge failed', m.from, String(e)); }
    this.mv = new Map(this.sql.exec('SELECT id, dst FROM mrg').toArray().map((r) => [r.id, r.dst]));
  }

  /* 2.64: fold rider a into account b, once (see src/merge.js) */
  mergeOne(a, b) {
    if (this.sql.exec('SELECT 1 FROM mrg WHERE id = ?', a).toArray().length) return;
    const all = (sql) => this.sql.exec(sql, a).toArray();
    this.ctx.storage.transactionSync(() => {
      const bak = { lb: all('SELECT * FROM lb WHERE id = ?')[0] || null, rwn: all('SELECT * FROM rwn WHERE id = ?')[0] || null, wct: all('SELECT * FROM wct WHERE id = ?')[0] || null, snap: all('SELECT * FROM snap WHERE id = ?')[0] || null, acct: all('SELECT u, nm, id, t FROM acct WHERE id = ?')[0] || null, win: all('SELECT * FROM win WHERE id = ?') };
      const A = bak.lb, B = this.sql.exec('SELECT kills, life FROM lb WHERE id = ?', b).toArray()[0];
      if (A && B) this.sql.exec('UPDATE lb SET kills = ?, life = ? WHERE id = ?', Math.min(MAX_KILLS, A.kills + B.kills), Math.max(A.life, B.life), b);
      else if (A) {
        const ac = this.sql.exec('SELECT nm FROM acct WHERE id = ?', b).toArray()[0];
        this.sql.exec('INSERT INTO lb (id, kills, life, nm, c, pf, t) VALUES (?, ?, ?, ?, ?, ?, ?)', b, A.kills, A.life, ac ? ac.nm : A.nm, A.c, A.pf, A.t);
      }
      if (bak.rwn) this.sql.exec('INSERT INTO rwn (id, n, t) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET n = n + excluded.n, t = MAX(t, excluded.t)', b, bak.rwn.n, bak.rwn.t);
      if (bak.wct) this.sql.exec('INSERT INTO wct (id, n, t) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET n = n + excluded.n, t = MAX(t, excluded.t)', b, bak.wct.n, bak.wct.t);
      /* the weekly post counts what each row gained since the last one: the two together gained what each gained */
      if (bak.snap) this.sql.exec('INSERT INTO snap (id, kills) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET kills = kills + excluded.kills', b, bak.snap.kills);
      this.sql.exec('UPDATE OR IGNORE win SET id = ? WHERE id = ?', b, a);
      for (const t of ['lb', 'rwn', 'wct', 'snap', 'win', 'acct']) this.sql.exec(`DELETE FROM ${t} WHERE id = ?`, a);
      this.sql.exec('INSERT INTO mrg (id, dst, t, bak) VALUES (?, ?, ?, ?)', a, b, Date.now(), JSON.stringify(bak));
    });
    this.n = this.sql.exec('SELECT COUNT(*) AS n FROM lb').toArray()[0].n;
  }

  /* 2.64: the account a merged rider went into: its name and private key (handed to the merged rider's device by /acct chk), or null */
  movedTo(id) {
    const dst = this.mv.get(id);
    if (!dst) return null;
    const a = this.sql.exec('SELECT nm, k FROM acct WHERE id = ?', dst).toArray()[0];
    const r = this.sql.exec('SELECT nm FROM lb WHERE id = ?', dst).toArray()[0];
    return { nm: (a && a.nm) || (r && r.nm) || 'Rider', k: a ? a.k : '' };
  }

  /* the rows people see: top by kills and top by longest life */
  top() {
    const cols = COLS;
    const a = this.sql.exec(`SELECT ${cols} FROM lb WHERE kills > 0 ORDER BY kills DESC, t ASC LIMIT ?`, TOP_EACH).toArray();
    const b = this.sql.exec(`SELECT ${cols} FROM lb WHERE life > 0 ORDER BY life DESC, t ASC LIMIT ?`, TOP_EACH).toArray();
    /* Preserve each SQL ordering, including ties. One rider might be #1 on one board
       and outside the returned top 100 on the other. */
    const rows = new Map();
    a.forEach((r, i) => rows.set(r.id, { ...tidy(r), kr: i + 1, lr: 0 }));
    b.forEach((r, i) => {
      const row = rows.get(r.id) || { ...tidy(r), kr: 0 };
      row.lr = i + 1;
      rows.set(r.id, row);
    });
    return [...rows.values()];
  }

  /* Friends only. The Hub supplies the accepted ids (never a list suggested by the client).
     Left joins keep riders with wins but no current lb row. No global top-list limits here. */
  circle(ids) {
    const rows = [];
    for (let i = 0; i < ids.length; i += 80) {
      const part = ids.slice(i, i + 80);
      rows.push(...this.sql.exec(
        `WITH people(id) AS (VALUES ${part.map(() => '(?)').join(',')})
         SELECT p.id, lb.nm, lb.pf, lb.kills, lb.life, rwn.n AS rw, wct.n AS tw, (SELECT 1 FROM acct WHERE acct.id = p.id) AS ac
         FROM people p LEFT JOIN lb ON p.id = lb.id LEFT JOIN rwn ON p.id = rwn.id LEFT JOIN wct ON p.id = wct.id`, ...part).toArray());
    }
    return rows;
  }

  /* 2.75: the owner reset a rider's name (src/admin.js): their row shows "Rider" now, not at their next score */
  admNm(id, nm) { this.sql.exec('UPDATE lb SET nm = ? WHERE id = ?', nm, id); return true; }
  /* 2.75: accounts made since t (the Admin panel's stats) */
  admNew(t) { return this.sql.exec('SELECT COUNT(*) AS n FROM acct WHERE t > ?', t).toArray()[0].n | 0; }

  one(id) {
    const r = this.sql.exec(`SELECT ${COLS} FROM lb WHERE id = ?`, id).toArray()[0];
    if (!r) return null;
    return tidy(r);
  }

  /* the rows, and the list of previous tournament winners (newest first) */
  view() {
    const wins = this.sql.exec(
      `SELECT win.id AS id, COALESCE(lb.nm, win.nm) AS nm, win.p AS p, win.q AS q, win.n AS n, win.t AS t, win.s AS s
       FROM win LEFT JOIN lb ON lb.id = win.id ORDER BY win.t DESC LIMIT ?`, WIN_LIST).toArray()
      .map((r) => { const o = { id: r.id, nm: r.nm }; if (r.p) o.p = r.p; if (r.q > 0) o.q = r.q; if (r.n > 1) o.n = r.n; if (r.t > 1e12) o.t = r.t; if (r.s > 0) o.g = 1; return o; });
    const champs = this.sql.exec(
      `SELECT wct.id AS id, COALESCE(lb.nm, (SELECT nm FROM win WHERE win.id = wct.id LIMIT 1), 'Rider') AS nm, COALESCE(lb.c, 0) AS c, wct.n AS n, wct.t AS t,
        (SELECT 1 FROM acct WHERE acct.id = wct.id) AS ac,
        (SELECT p FROM win WHERE win.id = wct.id AND win.p <> '' ORDER BY win.t DESC LIMIT 1) AS p
       FROM wct LEFT JOIN lb ON lb.id = wct.id ORDER BY wct.n DESC, wct.t ASC LIMIT 50`).toArray()
      .map((r) => { const o = { id: r.id, nm: r.nm, c: r.c, n: r.n }; if (r.p) o.p = r.p; if (r.ac) o.ac = 1; return o; });
    const rws = this.sql.exec(
      `SELECT rwn.id AS id, COALESCE(lb.nm, 'Rider') AS nm, COALESCE(lb.pf, '') AS pf, rwn.n AS n, (SELECT 1 FROM acct WHERE acct.id = rwn.id) AS ac
       FROM rwn LEFT JOIN lb ON lb.id = rwn.id WHERE rwn.n > 0 ORDER BY rwn.n DESC, rwn.t ASC LIMIT 50`).toArray()
      .map((r) => { if (!r.ac) delete r.ac; return r; });
    return { rows: this.top(), wins, champs, rws };
  }

  /* 2.48: the public profile of a rider with an account (null for anyone without one): the account name and when it was made, and the board
     numbers. src/hub.js adds the level, badges and Claude wins. Nothing private: no keys, codes or login details. */
  profile(id) {
    const a = this.sql.exec('SELECT nm, t FROM acct WHERE id = ?', id).toArray()[0];
    if (!a) return null;
    const r = this.one(id) || {};
    return { id, nm: r.nm || a.nm, since: a.t, c: r.c | 0, pf: r.pf || '', kills: r.kills | 0, life: r.life || 0, rw: r.rw | 0, tw: r.tw | 0 };
  }

  /* gifts this rider has not collected yet */
  gifts(id) { return this.sql.exec('SELECT w, p, v FROM win WHERE id = ? AND s = 1', id).toArray(); }
  claim(id, w) { this.sql.exec('UPDATE win SET s = 2 WHERE id = ? AND w = ? AND s = 1', id, w); return { ok: true }; }

  winAdd(id, w, p, q, n, ip) {
    const t = Date.now();
    id = this.mv.get(id) || id; /* 2.64: a win reported by a rider that was merged goes to the account it went into */
    const row = this.sql.exec('SELECT nm, kills FROM lb WHERE id = ?', id).toArray()[0];
    if (!row || row.kills < WIN_MIN_KILLS) return { ok: false, code: 404 }; /* no row on the board yet: the game asks again later */
    if (this.sql.exec('SELECT 1 FROM win WHERE id = ? AND w = ?', id, w).toArray().length) return { ok: true }; /* already known */
    const st = this.sql.exec('SELECT COUNT(*) AS n, MAX(t) AS t FROM win WHERE id = ? AND s = 0', id).toArray()[0];
    if (st.n >= this.winMax) return { ok: false, code: 403 };
    if (st.t && t - st.t < this.winGap) return { ok: false, code: 429 };
    if (!this.tick('win:' + ip, this.winIp, 86400000)) return { ok: false, code: 429 };
    this.sql.exec('INSERT INTO win (id, w, nm, p, q, n, v, t, s) VALUES (?, ?, ?, ?, ?, ?, 0, ?, 0)', id, w, row.nm, p, q, n, t);
    this.sql.exec('INSERT INTO wct (id, n, t) VALUES (?, 1, ?) ON CONFLICT(id) DO UPDATE SET n = n + 1, t = excluded.t', id, t);
    const c = this.sql.exec('SELECT COUNT(*) AS n FROM win WHERE s = 0').toArray()[0].n;
    if (c > WIN_KEEP) this.sql.exec('DELETE FROM win WHERE s = 0 AND rowid IN (SELECT rowid FROM win WHERE s = 0 ORDER BY t ASC LIMIT ?)', c - WIN_KEEP);
    return { ok: true };
  }

  put(id, v, ip) {
    const t = Date.now();
    let b = this.ips.get(ip);
    if (!b || t - b.t > 60000) b = { t, n: 0 };
    b.n++;
    this.ips.set(ip, b);
    if (this.ips.size > 500) for (const [k, x] of this.ips) if (t - x.t > 60000) this.ips.delete(k);
    if (b.n > IP_PER_MIN) return { ok: false, code: 429 };
    if (this.mv.has(id)) return { ok: false, code: 410 }; /* 2.64: this rider was merged into another account */

    const taken = this.sql.exec('SELECT id FROM acct WHERE u = ?', nameKey(v.nm)).toArray()[0];
    if (taken && taken.id !== id) return { ok: false, code: 409 }; /* the name belongs to somebody else's account */
    const old = this.sql.exec('SELECT kills, life, t FROM lb WHERE id = ?', id).toArray()[0];
    if (old && t - old.t < this.gap) return { ok: false, code: 429 };
    if (v.rw > 0) { /* Public Arena round wins: at most one a minute since the last count, plus one */
      const o = this.sql.exec('SELECT n, t FROM rwn WHERE id = ?', id).toArray()[0];
      const n = o ? Math.max(o.n, Math.min(v.rw, o.n + 1 + Math.floor((t - o.t) / 60000))) : Math.min(v.rw, 3);
      if (!o || n > o.n) this.sql.exec('INSERT INTO rwn (id, n, t) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET n = excluded.n, t = excluded.t', id, n, t);
    }
    let { kills, life } = v;
    if (old) {
      const dt = Math.max(1, (t - old.t) / 1000);
      kills = Math.max(old.kills, Math.min(kills, old.kills + Math.ceil(dt * KPS) + 3));
      life = Math.max(old.life, Math.min(life, Math.round((old.life + dt + 5) * 10) / 10));
    } else {
      kills = Math.min(kills, SEED_KILLS);
      life = Math.min(life, SEED_LIFE);
      if (kills <= 0 && life <= 0) return { ok: true };
    }
    this.sql.exec(
      'INSERT INTO lb (id, kills, life, nm, c, pf, t) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET kills = excluded.kills, life = excluded.life, nm = excluded.nm, c = excluded.c, pf = excluded.pf, t = excluded.t',
      id, kills, life, v.nm, v.c, v.pf, t
    );
    if (!old) {
      this.n++;
      if (this.n > MAX_ROWS) {
        this.sql.exec('DELETE FROM lb WHERE id IN (SELECT id FROM lb ORDER BY kills ASC, life ASC, t ASC LIMIT ?)', this.n - MAX_ROWS);
        this.n = MAX_ROWS;
      }
    }
    return { ok: true };
  }


  /* ---- accounts ---- */
  acctGet(u) { return this.sql.exec('SELECT u, nm, id, k, ph FROM acct WHERE u = ?', u).toArray()[0] || null; }
  acctById(id) { return this.sql.exec('SELECT u, nm, id, k, ph FROM acct WHERE id = ?', id).toArray()[0] || null; }

  /* what a rider with the private row id `id` (or none) can do with a name:
     free = nobody has it, mine = it is already their account, login = another account has it,
     held = a leaderboard row of somebody else already uses it, so it is not free to claim */
  nameState(u, id) {
    if (this.mv.has(id)) return { s: 'merged' }; /* 2.64: acct.js asks movedTo() first; this keeps a merged rider from claiming a name */
    const a = this.acctGet(u);
    if (a) return { s: a.id === id ? 'mine' : 'login', nm: a.nm };
    let mine = false, other = false;
    for (const r of this.sql.exec('SELECT id, nm FROM lb').toArray()) {
      if (nameKey(r.nm) !== u) continue;
      if (r.id === id) mine = true; else other = true;
    }
    return { s: other && !mine ? 'held' : 'free', nm: '' };
  }

  acctCreate(u, nm, id, k, ph) {
    const st = this.nameState(u, id).s;
    if (st !== 'free') return { ok: false, code: 409, s: st };
    if (this.sql.exec('SELECT 1 FROM acct WHERE id = ?', id).toArray().length) return { ok: false, code: 409, s: 'bound' };
    this.sql.exec('INSERT INTO acct (u, nm, id, k, ph, t) VALUES (?, ?, ?, ?, ?, ?)', u, nm, id, k, ph, Date.now());
    return { ok: true };
  }

  acctSetPw(u, ph) { this.sql.exec('UPDATE acct SET ph = ?, t = ? WHERE u = ?', ph, Date.now(), u); return { ok: true }; }

  /* guessing: five wrong tries for one name from one address, 40 for one name in an hour, 100 from one address in ten minutes */
  tryGate(u, ip) {
    const t = Date.now();
    for (const [k, lim, win] of [[u + '|' + ip, 5, 600000], [u, 40, 3600000], ['ip:' + ip, this.ipFails, 600000]]) {
      const r = this.sql.exec('SELECT n, t FROM atry WHERE k = ?', k).toArray()[0];
      if (r && r.n >= lim && t - r.t < win) return Math.ceil((r.t + win - t) / 1000);
    }
    return 0;
  }
  tryFail(u, ip) {
    const t = Date.now();
    for (const [k, win] of [[u + '|' + ip, 600000], [u, 3600000], ['ip:' + ip, 600000]]) {
      const r = this.sql.exec('SELECT n, t FROM atry WHERE k = ?', k).toArray()[0];
      const n = r && t - r.t < win ? r.n + 1 : 1;
      this.sql.exec('INSERT INTO atry (k, n, t) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET n = excluded.n, t = excluded.t', k, n, t);
    }
    if (Math.random() < 0.05) this.sql.exec('DELETE FROM atry WHERE t < ?', t - 86400000);
  }
  tryClear(u, ip) { this.sql.exec('DELETE FROM atry WHERE k = ?', u + '|' + ip); }
  /* a count with a time window, for things that are not failures (new accounts per address per day) */
  tick(k, lim, win) {
    const t = Date.now();
    const r = this.sql.exec('SELECT n, t FROM atry WHERE k = ?', k).toArray()[0];
    const fresh = !r || t - r.t > win;
    const n = fresh ? 1 : r.n + 1;
    if (!fresh && n > lim) return false;
    this.sql.exec('INSERT INTO atry (k, n, t) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET n = excluded.n, t = excluded.t', k, n, fresh ? t : r.t);
    return true;
  }

  /* the site address the Worker was last reached at (set when a version is announced), for posts made from a cron */
  site() { return (this.sql.exec("SELECT v FROM meta WHERE k = 'site'").toArray()[0] || {}).v || ''; }

  /* Discord: true the first time a version is seen, so "new version is live" is posted once per version */
  /* true the first time a key is seen (for one-off Discord posts, src/event.js): returns the site address, or null if it was seen before */
  once(k) {
    if (this.sql.exec('SELECT v FROM meta WHERE k = ?', 'once:' + k).toArray()[0]) return null;
    this.sql.exec('INSERT INTO meta (k, v) VALUES (?, ?)', 'once:' + k, String(Date.now()));
    const s = this.sql.exec("SELECT v FROM meta WHERE k = 'site'").toArray()[0];
    return s ? s.v : '';
  }

  /* small one-off jobs that keep their own state between minutes, such as the pinned Level Rush post (src/event.js, 2.50.2) */
  jobGet(k) {
    const r = this.sql.exec('SELECT v FROM meta WHERE k = ?', 'job:' + k).toArray()[0];
    try { return r ? JSON.parse(r.v) : null; } catch (e) { return null; }
  }
  jobPut(k, v) {
    this.sql.exec('INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v', 'job:' + k, JSON.stringify(v || {}).slice(0, 2000));
    return true;
  }

  claimRelease(ver, site) {
    if (typeof site === 'string' && /^https:\/\/[a-z0-9.-]+$/i.test(site)) this.sql.exec("INSERT INTO meta (k, v) VALUES ('site', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v", site);
    const old = this.sql.exec("SELECT v FROM meta WHERE k = 'release'").toArray()[0];
    if (old && old.v === ver) return false;
    this.sql.exec("INSERT INTO meta (k, v) VALUES ('release', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v", ver);
    return !!old; /* the very first deploy with this feature only records the version, so nothing old is announced */
  }

  /* Discord weekly post: who gained the most derezzes since the last one. Takes a new snapshot afterwards.
     The first run has nothing to compare with, so it reports the all-time top instead. */
  weekly(n = 5) {
    const first = this.sql.exec('SELECT COUNT(*) AS n FROM snap').toArray()[0].n === 0;
    const since = Date.now() - 7 * 86400000;
    const top = this.sql.exec(
      `SELECT lb.nm AS nm, lb.kills - COALESCE(snap.kills, 0) AS gain FROM lb LEFT JOIN snap ON snap.id = lb.id
       WHERE lb.kills - COALESCE(snap.kills, 0) > 0 ORDER BY gain DESC, lb.t ASC LIMIT ?`, n).toArray();
    const active = this.sql.exec('SELECT COUNT(*) AS n FROM lb WHERE t >= ?', since).toArray()[0].n;
    const life = this.sql.exec('SELECT nm, life FROM lb WHERE life > 0 ORDER BY life DESC, t ASC LIMIT 1').toArray()[0] || null;
    this.sql.exec('DELETE FROM snap');
    this.sql.exec('INSERT INTO snap (id, kills) SELECT id, kills FROM lb');
    const site = (this.sql.exec("SELECT v FROM meta WHERE k = 'site'").toArray()[0] || {}).v || '';
    return { first, top, active, life, site };
  }
}

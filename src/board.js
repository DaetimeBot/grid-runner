/* Global leaderboard: one Durable Object (SQLite) with one row per browser, and the /lb route that fronts it.

   There is no sign-in on this site, so scores are on the honor system with sanity limits:
     - a browser keeps a private random key; the public row id is a hash of it, so nobody else can write your row
     - kills only go up, and only as fast as a person could plausibly derez; the longest life only as fast as time passes
     - names go through the same filter as chat, and writes are limited per browser and per network address
   Somebody determined can still drip-feed numbers. It is a friendly board, not an anti-cheat system. */
import { DurableObject } from 'cloudflare:workers';
import { isBad } from './filter.js';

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

const ID_RE = /^[a-f0-9]{16}$/;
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
  if (cache && cache.until > t) return cache.rows;
  const rows = await stub.top();
  cache = { rows, until: t + envInt(env.LB_CACHE_MS, CACHE_MS) };
  return rows;
}

/* GET /lb[?me=<row id>]  ->  { rows, mine }      POST /lb  { k, kills, life, nm, c, pf }  ->  204 */
export async function boardRoute(request, url, env, originOk) {
  if (!env.BOARD) return new Response('Not found', { status: 404 });
  const origin = request.headers.get('Origin');
  if (origin && !originOk(origin, url, env)) return new Response('Forbidden', { status: 403 });
  const stub = env.BOARD.get(env.BOARD.idFromName('global'));
  try {
    if (request.method === 'GET') {
      const me = url.searchParams.get('me') || '';
      const rows = await top(stub, env);
      const mine = ID_RE.test(me) ? await stub.one(me) : null; /* always fresh, so a rider sees their own latest score even while the list is cached */
      return new Response(JSON.stringify({ rows, mine }), { headers: HDR });
    }
    if (request.method === 'POST') {
      const len = parseInt(request.headers.get('Content-Length') || '0', 10);
      if (len > 1000) return new Response('Too large', { status: 413, headers: HDR });
      const text = await request.text();
      if (text.length > 1000) return new Response('Too large', { status: 413, headers: HDR });
      let d = null;
      try { d = JSON.parse(text); } catch (e) { /* falls through */ }
      if (!d || typeof d !== 'object' || typeof d.k !== 'string' || !KEY_RE.test(d.k)) return new Response('Bad request', { status: 400, headers: HDR });
      const v = {
        kills: int(d.kills, 0, MAX_KILLS),
        life: Math.round(num(d.life, 0, MAX_LIFE) * 10) / 10,
        nm: cleanName(d.nm) || 'Rider',
        c: int(d.c, 0, 0xffffff),
        pf: d.pf === 'm' || d.pf === 'd' ? d.pf : '',
      };
      const res = await stub.put(await idOf(d.k), v, request.headers.get('CF-Connecting-IP') || 'unknown');
      return new Response(res.ok ? null : res.code === 429 ? 'Slow down' : 'Rejected', { status: res.ok ? 204 : res.code, headers: HDR });
    }
    return new Response('Method not allowed', { status: 405, headers: HDR });
  } catch (e) {
    return new Response('Unavailable', { status: 503, headers: HDR });
  }
}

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
    this.n = this.sql.exec('SELECT COUNT(*) AS n FROM lb').toArray()[0].n;
    this.ips = new Map();
    this.gap = envInt(env.LB_MIN_MS, GAP_MS);
    this.ipFails = envInt(env.ACCT_IP_FAILS, 100); /* wrong passwords from one address in ten minutes, across all names (a school shares one address) */
  }

  /* the rows people see: top by kills and top by longest life */
  top() {
    const cols = 'id, kills, life, nm, c, pf';
    const a = this.sql.exec(`SELECT ${cols} FROM lb WHERE kills > 0 ORDER BY kills DESC, t ASC LIMIT ?`, TOP_EACH).toArray();
    const b = this.sql.exec(`SELECT ${cols} FROM lb WHERE life > 0 ORDER BY life DESC, t ASC LIMIT ?`, TOP_EACH).toArray();
    const seen = new Set(), out = [];
    for (const r of a.concat(b)) if (!seen.has(r.id)) { seen.add(r.id); out.push(r); }
    return out;
  }

  one(id) {
    const r = this.sql.exec('SELECT id, kills, life, nm, c, pf FROM lb WHERE id = ?', id).toArray()[0];
    return r || null;
  }

  put(id, v, ip) {
    const t = Date.now();
    let b = this.ips.get(ip);
    if (!b || t - b.t > 60000) b = { t, n: 0 };
    b.n++;
    this.ips.set(ip, b);
    if (this.ips.size > 500) for (const [k, x] of this.ips) if (t - x.t > 60000) this.ips.delete(k);
    if (b.n > IP_PER_MIN) return { ok: false, code: 429 };

    const taken = this.sql.exec('SELECT id FROM acct WHERE u = ?', nameKey(v.nm)).toArray()[0];
    if (taken && taken.id !== id) return { ok: false, code: 409 }; /* the name belongs to somebody else's account */
    const old = this.sql.exec('SELECT kills, life, t FROM lb WHERE id = ?', id).toArray()[0];
    if (old && t - old.t < this.gap) return { ok: false, code: 429 };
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

  /* Discord: true the first time a version is seen, so "new version is live" is posted once per version */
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

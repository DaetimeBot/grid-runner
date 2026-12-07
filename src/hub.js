/* Players and friends: one Durable Object (SQLite) and the /fr route that fronts it.

   There is no sign-in on this site. Like the leaderboard, a browser keeps a private random key; the public id is a hash of it, so nobody
   else can act as you. Each rider also gets a short friend code to share. Friend requests have to be accepted, and only accepted friends
   see whether you are online and which arena or private match you are in (you can switch that off).
   XP and level are self-reported on the honor system, with the same kind of sanity limits as the leaderboard. */
import { DurableObject } from 'cloudflare:workers';
import { idOf, cleanName } from './board.js';

/* the level curve; the game has the same two lines (a test checks they agree) */
export const MAXLV = 100;
export const need = (l) => 120 + 30 * l;              /* XP from level l to l + 1 */
export function lvOf(xp) { let l = 1, x = Math.max(0, xp | 0); while (l < MAXLV && x >= need(l)) { x -= need(l); l++; } return l; }

const MAX_XP = 2000000;
const SEED_XP = 30000;      /* a first upload may bring the XP credited for career kills saved on the device before levels existed */
const XPS = 40;             /* most XP a rider can earn per second of real time, plus a burst allowance */
const XP_BURST = 600;
const GAP_MS = 4000;        /* least time between two profile writes for one browser */
const ONLINE_MS = 75000;    /* a rider counts as online this long after the last check-in (the game checks in about every 30 s) */
const IP_PER_MIN = 90;
const MAX_FRIENDS = 100, MAX_OUT = 30, MAX_IN = 50, MAX_PLAYERS = 20000;

const KEY_RE = /^[a-z0-9]{24,32}$/;
const ID_RE = /^[a-f0-9]{16}$/;
const CODE_RE = /^[A-HJ-NP-Z2-9]{6}$/;
const ROOM_RE = /^(main-[1-9]|lb-[a-z0-9]{4,8})$/;
const ALPH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const HDR = { 'Cache-Control': 'no-store', 'Content-Type': 'application/json' };
const ACTIONS = new Set(['hb', 'add', 'acc', 'dec', 'rm']);

const num = (v, lo, hi, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);
const int = (v, lo, hi, d = 0) => Math.round(num(v, lo, hi, d));
const envInt = (v, d) => { const n = parseInt(v, 10); return Number.isFinite(n) && n >= 0 ? n : d; };
const json = (o, code = 200) => new Response(JSON.stringify(o), { status: code, headers: HDR });

/* POST /fr  { k, a, ... }  ->  { ok, err?, me: { code, xp, lv }, friends, reqs, out } */
export async function hubRoute(request, url, env, originOk) {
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
    const res = await stub.act(await idOf(d.k), d, request.headers.get('CF-Connecting-IP') || 'unknown');
    return json(res.body, res.code);
  } catch (e) {
    return new Response('Unavailable', { status: 503, headers: HDR });
  }
}

export class Hub extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS pl (id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, nm TEXT NOT NULL, xp INTEGER NOT NULL, lv INTEGER NOT NULL, c INTEGER NOT NULL, seen INTEGER NOT NULL, room TEXT NOT NULL, hide INTEGER NOT NULL, t INTEGER NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS fr (a TEXT NOT NULL, b TEXT NOT NULL, st INTEGER NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (a, b))');
    this.sql.exec('CREATE INDEX IF NOT EXISTS fr_b ON fr (b)');
    this.n = this.sql.exec('SELECT COUNT(*) AS n FROM pl').toArray()[0].n;
    this.ips = new Map();
    this.gap = envInt(env.HUB_GAP_MS, GAP_MS);
    this.onlineMs = envInt(env.HUB_ONLINE_MS, ONLINE_MS);
  }

  one(sql, ...a) { return this.sql.exec(sql, ...a).toArray()[0] || null; }

  newCode() {
    for (let i = 0; i < 20; i++) {
      let s = '';
      for (let j = 0; j < 6; j++) s += ALPH[Math.floor(Math.random() * ALPH.length)];
      if (!this.one('SELECT 1 AS x FROM pl WHERE code = ?', s)) return s;
    }
    return null;
  }

  /* create or refresh my own record (name, level, color, where I am, whether to show as online) */
  save(id, d) {
    const t = Date.now();
    const old = this.one('SELECT xp, t FROM pl WHERE id = ?', id);
    if (old && t - old.t < this.gap) return;
    const nm = cleanName(d.nm) || 'Rider';
    const room = typeof d.room === 'string' && ROOM_RE.test(d.room) ? d.room : '';
    const hide = d.hide ? 1 : 0;
    let xp = int(d.xp, 0, MAX_XP);
    if (old) {
      const dt = Math.max(1, (t - old.t) / 1000);
      xp = Math.max(old.xp, Math.min(xp, old.xp + Math.ceil(dt * XPS) + XP_BURST));
      this.sql.exec('UPDATE pl SET nm = ?, xp = ?, lv = ?, c = ?, seen = ?, room = ?, hide = ?, t = ? WHERE id = ?', nm, xp, lvOf(xp), int(d.c, 0, 0xffffff), t, room, hide, t, id);
      return;
    }
    const code = this.newCode();
    if (!code) return;
    xp = Math.min(xp, SEED_XP);
    this.sql.exec('INSERT INTO pl (id, code, nm, xp, lv, c, seen, room, hide, t) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', id, code, nm, xp, lvOf(xp), int(d.c, 0, 0xffffff), t, room, hide, t);
    this.n++;
    if (this.n > MAX_PLAYERS) { /* the least recently seen riders drop off, with their friend links */
      this.sql.exec('DELETE FROM pl WHERE id IN (SELECT id FROM pl ORDER BY seen ASC LIMIT 500)');
      this.sql.exec('DELETE FROM fr WHERE a NOT IN (SELECT id FROM pl) OR b NOT IN (SELECT id FROM pl)');
      this.n = this.one('SELECT COUNT(*) AS n FROM pl').n;
    }
  }

  snap(id) {
    const t = Date.now(), me = this.one('SELECT code, xp, lv FROM pl WHERE id = ?', id);
    const fr = this.sql.exec('SELECT p.id AS id, p.code AS code, p.nm AS nm, p.lv AS lv, p.c AS c, p.seen AS seen, p.room AS room, p.hide AS hide FROM fr f JOIN pl p ON p.id = (CASE WHEN f.a = ? THEN f.b ELSE f.a END) WHERE f.st = 1 AND (f.a = ? OR f.b = ?) LIMIT ?', id, id, id, MAX_FRIENDS).toArray()
      .map((r) => { const on = !r.hide && r.seen > t - this.onlineMs; return { id: r.id, code: r.code, nm: r.nm, lv: r.lv, c: r.c, on: on ? 1 : 0, room: on ? r.room : '' }; });
    const reqs = this.sql.exec('SELECT p.id AS id, p.code AS code, p.nm AS nm, p.lv AS lv, p.c AS c FROM fr f JOIN pl p ON p.id = f.a WHERE f.b = ? AND f.st = 0 ORDER BY f.t DESC LIMIT ?', id, MAX_IN).toArray();
    const out = this.sql.exec('SELECT p.id AS id, p.code AS code, p.nm AS nm FROM fr f JOIN pl p ON p.id = f.b WHERE f.a = ? AND f.st IN (0, 2) ORDER BY f.t DESC LIMIT ?', id, MAX_OUT).toArray();
    return { me: me ? { code: me.code, xp: me.xp, lv: me.lv } : null, friends: fr, reqs, out };
  }

  count(sql, ...a) { return this.one(sql, ...a).n; }

  act(id, d, ip) {
    const t = Date.now();
    let b = this.ips.get(ip);
    if (!b || t - b.t > 60000) b = { t, n: 0 };
    b.n++;
    this.ips.set(ip, b);
    if (this.ips.size > 500) for (const [k, x] of this.ips) if (t - x.t > 60000) this.ips.delete(k);
    if (b.n > IP_PER_MIN) return { code: 429, body: { ok: false, err: 'slow' } };

    if (d.a === 'hb') this.save(id, d);
    if (!this.one('SELECT 1 AS x FROM pl WHERE id = ?', id)) return { code: 200, body: { ok: false, err: 'nohb', ...this.snap(id) } };

    let err = '';
    if (d.a === 'add') {
      const code = typeof d.to === 'string' ? d.to.toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
      const to = CODE_RE.test(code) ? this.one('SELECT id FROM pl WHERE code = ?', code) : null;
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
      if (o) this.sql.exec('DELETE FROM fr WHERE (a = ? AND b = ?) OR (a = ? AND b = ?)', id, o, o, id);
    }
    return { code: 200, body: { ok: !err, ...(err ? { err } : {}), ...this.snap(id) } };
  }
}

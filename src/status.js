/* Live "riders online" board for Discord: one Durable Object that every arena tells who is in it,
   and that keeps ONE Discord message up to date with the total (src/discord.js upsert). Pin that message in the channel.
   Since 2.66.1, with the bot set up, the board is in #gr-updates and the bot pins it itself (it needs Pin Messages there).

   - each arena reports its riders' names when someone joins or leaves, and again every 15 seconds while it has riders
   - an arena that has not reported for 90 seconds counts as empty (it was redeployed, or it crashed)
   - the message is edited at most once every EDIT_MS, and only when what it says changed
   - private matches show as a count only, never with their code
   Turn it off with the text variable DISCORD_STATUS = 0.

   Optional counter channel: a locked voice channel at the top of the channel list named "🟢 Grid Runner: 3 online".
   Webhooks cannot rename channels, so this needs a bot: add its token as the secret DISCORD_BOT_TOKEN and give it
   View Channel, Manage Channel and Connect on that channel (Discord refuses to rename a voice channel the bot cannot connect to). It finds the channel by its name. DISCORD_COUNTER = 0 turns it off. */
import { DurableObject } from 'cloudflare:workers';
import { upsert, on, names } from './discord.js';
import { perfSummary } from './perf.js';
import { itemsSummary } from './items.js';
import { bugSummary } from './bugs.js';
import { dayKey } from './daytime.js';

const EDIT_MS = 30000;     /* least time between two edits of the Discord message */
const STALE_MS = 90000;    /* an arena silent this long counts as empty */
const CHECK_MS = 60000;    /* while anyone is listed, look for silent arenas this often */
const RENAME_MS = 5 * 60000; /* the counter channel: Discord allows two renames per 10 minutes, so at most one per 5 */
const TF_MS = 3600000;     /* tournament posts: a key is remembered this long, and the caps below count over this long */
const TF_IP = 10;          /* at most this many tournament posts per hour for one address (a tournament makes two) */
const TF_ALL = 30;         /* and this many in all */
const COUNTER_RE = /Grid Runner: \d+ online$/; /* how the bot finds the counter channel: a voice channel named like this */

export class Status extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS rooms (room TEXT PRIMARY KEY, names TEXT NOT NULL, t INTEGER NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS tfeed (k TEXT PRIMARY KEY, ip TEXT NOT NULL, t INTEGER NOT NULL)');
    /* crash reports from players' browsers (src/errs.js), one row per version + message + place */
    this.sql.exec('CREATE TABLE IF NOT EXISTS cerr (k TEXT PRIMARY KEY, v TEXT NOT NULL, m TEXT NOT NULL, s TEXT NOT NULL, b TEXT NOT NULL, n INTEGER NOT NULL, ph INTEGER NOT NULL, pc INTEGER NOT NULL, rd INTEGER NOT NULL, t0 INTEGER NOT NULL, t1 INTEGER NOT NULL)');
  }

  errAdd(r) {
    const t = Date.now(), k = r.v + '|' + r.m + '|' + r.s, ph = r.d === 'phone' ? 1 : 0;
    this.sql.exec(`INSERT INTO cerr (k, v, m, s, b, n, ph, pc, rd, t0, t1) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?)
      ON CONFLICT(k) DO UPDATE SET n = n + 1, ph = ph + excluded.ph, pc = pc + excluded.pc, rd = rd + excluded.rd, b = excluded.b, t1 = excluded.t1`,
      k, r.v, r.m, r.s, r.b, ph, 1 - ph, r.r ? 1 : 0, t, t);
    this.sql.exec('DELETE FROM cerr WHERE t1 < ?', t - 14 * 86400000);
    this.sql.exec('DELETE FROM cerr WHERE k IN (SELECT k FROM cerr ORDER BY t1 DESC LIMIT -1 OFFSET 400)');
  }

  /* "Call riders on Discord" (src/rally.js): the name must be riding in that public room right now (the arena reported it in the last
     minute), and the address, the name and everybody have to wait between calls. On success the times are written at once, so two calls
     at the same moment cannot both pass. */
  rideOk(room, nm, ip, t, gap, all) {
    this.sql.exec('CREATE TABLE IF NOT EXISTS ride (k TEXT PRIMARY KEY, t INTEGER NOT NULL)');
    const r = this.sql.exec('SELECT names, t FROM rooms WHERE room = ?', room).toArray()[0];
    let list = []; try { list = r ? JSON.parse(r.names) : []; } catch (e) {}
    if (!r || t - r.t > 60000 || !list.some((n) => String(n).toLowerCase() === nm.toLowerCase())) return { e: 'notin' };
    const last = (k) => { const x = this.sql.exec('SELECT t FROM ride WHERE k = ?', k).toArray()[0]; return x ? x.t : 0; };
    const kI = 'ip:' + ip, kN = 'nm:' + nm.toLowerCase();
    const mine = Math.max(last(kI), last(kN));
    if (t - mine < gap) return { e: 'wait', s: Math.ceil((gap - (t - mine)) / 1000) };
    const any = last('all');
    if (t - any < all) return { e: 'busy', s: Math.ceil((all - (t - any)) / 1000) };
    for (const k of [kI, kN, 'all']) this.sql.exec('INSERT INTO ride (k, t) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET t = excluded.t', k, t);
    this.sql.exec('DELETE FROM ride WHERE t < ?', t - 86400000);
    return { ok: true };
  }

  /* the Discord post failed: the call does not count */
  rideUndo(nm, ip) {
    this.sql.exec('CREATE TABLE IF NOT EXISTS ride (k TEXT PRIMARY KEY, t INTEGER NOT NULL)');
    for (const k of ['ip:' + ip, 'nm:' + nm.toLowerCase(), 'all']) this.sql.exec('DELETE FROM ride WHERE k = ?', k);
  }

  /* how the game runs for players (src/perf.js): one row per 2-minute summary, kept 14 days, at most 30,000 rows */
  perfTable() {
    this.sql.exec('CREATE TABLE IF NOT EXISTS perf (t INTEGER NOT NULL, v TEXT NOT NULL, d TEXT NOT NULL, q INTEGER NOT NULL, pr REAL NOT NULL, cap INTEGER NOT NULL, f INTEGER NOT NULL, s REAL NOT NULL, w INTEGER NOT NULL, p INTEGER NOT NULL, j INTEGER NOT NULL, n INTEGER NOT NULL, k TEXT NOT NULL, sec INTEGER NOT NULL, cc TEXT NOT NULL, co TEXT NOT NULL)');
    this.sql.exec('CREATE INDEX IF NOT EXISTS perf_t ON perf (t)');
    /* 2.71.8: rd, 1 when a slow phone's floor reflection was switched off; tables made before it get the column once */
    if (!this.perfRd) {
      const have = new Set(this.sql.exec('PRAGMA table_info(perf)').toArray().map((r) => r.name));
      if (!have.has('rd')) this.sql.exec('ALTER TABLE perf ADD COLUMN rd INTEGER NOT NULL DEFAULT 0');
      this.perfRd = true;
    }
  }
  perfAdd(r) {
    this.perfTable();
    const t = Date.now();
    this.sql.exec('INSERT INTO perf (t, v, d, q, pr, cap, f, s, w, p, j, n, k, sec, cc, co, rd) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      t, r.v, r.d, r.q, r.pr, r.cap, r.f, r.s, r.w, r.p, r.j, r.n, r.k, r.sec, r.cc, r.co, r.rd ? 1 : 0);
    if (Math.random() < 0.05) { /* tidy now and then, not on every report */
      this.sql.exec('DELETE FROM perf WHERE t < ?', t - 14 * 86400000);
      this.sql.exec('DELETE FROM perf WHERE rowid IN (SELECT rowid FROM perf ORDER BY t DESC LIMIT -1 OFFSET 30000)');
    }
  }
  perfReport(days) {
    this.perfTable();
    const rows = this.sql.exec('SELECT v, d, q, pr, f, s, w, p, j, n, k, sec, cc, co, rd FROM perf WHERE t > ? ORDER BY t DESC LIMIT 30000', Date.now() - days * 86400000).toArray();
    return perfSummary(rows);
  }

  /* how the items are used (src/items.js, 2.70): one row per report, kept 30 days, at most 30,000 rows */
  itemsTable() {
    this.sql.exec('CREATE TABLE IF NOT EXISTS items (t INTEGER NOT NULL, v TEXT NOT NULL, d TEXT NOT NULL, k TEXT NOT NULL, sec INTEGER NOT NULL, j TEXT NOT NULL)');
    this.sql.exec('CREATE INDEX IF NOT EXISTS items_t ON items (t)');
  }
  itemsAdd(r) {
    this.itemsTable();
    const t = Date.now();
    this.sql.exec('INSERT INTO items (t, v, d, k, sec, j) VALUES (?, ?, ?, ?, ?, ?)', t, r.v, r.d, r.k, r.sec,
      JSON.stringify({ bx: r.bx, p: r.p, u: r.u, x: r.x, y: r.y, bu: r.bu, s: r.s }));
    if (Math.random() < 0.05) {
      this.sql.exec('DELETE FROM items WHERE t < ?', t - 30 * 86400000);
      this.sql.exec('DELETE FROM items WHERE rowid IN (SELECT rowid FROM items ORDER BY t DESC LIMIT -1 OFFSET 30000)');
    }
  }
  itemsReport(days, v) {
    this.itemsTable();
    const since = Date.now() - days * 86400000;
    const rows = v
      ? this.sql.exec('SELECT v, sec, j FROM items WHERE t > ? AND v = ? ORDER BY t DESC LIMIT 30000', since, v).toArray()
      : this.sql.exec('SELECT v, sec, j FROM items WHERE t > ? ORDER BY t DESC LIMIT 30000', since).toArray();
    return itemsSummary(rows);
  }

  /* what riders tell us (src/bugs.js): the after-round answers and bug reports, kept 90 days, at most 5,000 rows */
  bugTable() {
    this.sql.exec('CREATE TABLE IF NOT EXISTS bugs (ts INTEGER NOT NULL, t TEXT NOT NULL, r TEXT NOT NULL, c TEXT NOT NULL, m TEXT NOT NULL, v TEXT NOT NULL, d TEXT NOT NULL, b TEXT NOT NULL, q INTEGER NOT NULL, k TEXT NOT NULL, n INTEGER NOT NULL, f INTEGER NOT NULL, s REAL NOT NULL, p INTEGER NOT NULL, j INTEGER NOT NULL, sec INTEGER NOT NULL, e TEXT NOT NULL, cc TEXT NOT NULL, co TEXT NOT NULL)');
    this.sql.exec('CREATE INDEX IF NOT EXISTS bugs_ts ON bugs (ts)');
  }
  bugAdd(x) {
    this.bugTable();
    const ts = Date.now();
    this.sql.exec('INSERT INTO bugs (ts, t, r, c, m, v, d, b, q, k, n, f, s, p, j, sec, e, cc, co) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      ts, x.t, x.r, x.c, x.m, x.v, x.d, x.b, x.q, x.k, x.n, x.f, x.s, x.p, x.j, x.sec, x.e, x.cc, x.co);
    if (Math.random() < 0.1) {
      this.sql.exec('DELETE FROM bugs WHERE ts < ?', ts - 90 * 86400000);
      this.sql.exec('DELETE FROM bugs WHERE rowid IN (SELECT rowid FROM bugs ORDER BY ts DESC LIMIT -1 OFFSET 5000)');
    }
  }
  bugReport(days) {
    this.bugTable();
    return bugSummary(this.sql.exec('SELECT * FROM bugs WHERE ts > ? ORDER BY ts DESC LIMIT 5000', Date.now() - days * 86400000).toArray());
  }

  errList() {
    return this.sql.exec('SELECT v, m, s, b, n, ph, pc, rd, t0, t1 FROM cerr WHERE t1 > ? ORDER BY n DESC, t1 DESC LIMIT 100', Date.now() - 14 * 86400000).toArray();
  }

  /* Owner view. Return counts and medians only. Never return feedback text or error details here. */
  releaseHealth(versions) {
    const day = 86400000, t = Date.now();
    const rows = versions.map((v) => ({ v, crashes: null, votes: null, perf: null }));
    for (const row of rows) {
      /* cerr counts occurrences per error signature, with one last-seen date. */
      try {
        row.crashes = this.sql.exec('SELECT COALESCE(SUM(n), 0) AS n FROM cerr WHERE v = ? AND t1 > ?', row.v, t - 14 * day).one().n;
      } catch {}
      try {
        this.bugTable();
        row.votes = this.sql.exec(`SELECT COUNT(CASE WHEN t = 'r' THEN 1 END) AS n,
          COUNT(CASE WHEN t = 'r' AND r = 'laggy' THEN 1 END) AS laggy,
          COUNT(CASE WHEN t = 'b' AND c = 'lag' THEN 1 END) AS reports
          FROM bugs WHERE v = ? AND ts > ?`, row.v, t - 7 * day).one();
      } catch {}
      try {
        this.perfTable();
        const samples = this.sql.exec('SELECT f, p FROM perf WHERE v = ? AND t > ? ORDER BY t DESC LIMIT 30000', row.v, t - 7 * day).toArray();
        const med = (a) => a.sort((a, b) => a - b)[Math.floor(a.length / 2)] || null;
        row.perf = { n: samples.length, fps: med(samples.map((x) => x.f)), ping: med(samples.map((x) => x.p).filter((p) => p > 0)) };
      } catch {}
    }
    return rows;
  }

  editMs() { const n = parseInt(this.env.STATUS_EDIT_MS, 10); return Number.isFinite(n) && n >= 0 ? n : EDIT_MS; } /* tests set it short */

  get(k) { const r = this.sql.exec('SELECT v FROM meta WHERE k = ?', k).toArray()[0]; return r ? r.v : ''; }
  // Temporary one-time retirement. Never match the feed probe or other game records.
  async retiredSupport(clear = false) {
    const selector = `k IN ('ah:state','ah:panel','ah:setupTick','ah:panelClaim','ah:panelHistory')
      OR (substr(k,1,8) IN ('ah:user:','ah:open:') AND length(k) BETWEEN 24 AND 28 AND substr(k,9) NOT GLOB '*[^0-9]*')
      OR (substr(k,1,10)='ah:ticket:' AND length(k) BETWEEN 26 AND 30 AND substr(k,11) NOT GLOB '*[^0-9]*')`;
    if (clear) this.sql.exec('DELETE FROM meta WHERE ' + selector);
    return this.sql.exec('SELECT count(*) AS n FROM meta WHERE ' + selector).toArray()[0].n === 0;
  }
  /* raise a number kept under k to v, only if it is higher: true if it was raised (one step, so two claims at once cannot both win) */
  mark(k, v) { const cur = parseInt(this.get(k), 10) || 0; if (cur >= v) return false; this.set(k, String(v)); return true; }
  set(k, v) { this.sql.exec('INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v', k, String(v)); }
  /* 2.78.1: set k to b only if it still holds a (what was read before; '' when nothing is kept): false if something changed it since, so
     two claims at once cannot both build on the same old value (the offline-win payout, src/chal.js) */
  swap(k, a, b) { if (this.get(k) !== String(a)) return false; this.set(k, b); return true; }
  /* a list kept under k (the Garage shop keeps what each member owns this way). listAdd adds v in one step and says false if it was
     already there, so two buys at once cannot both go through. */
  listGet(k) { try { const l = JSON.parse(this.get(k) || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; } }
  listAdd(k, v) { const l = this.listGet(k); if (l.includes(v)) return false; l.push(v); this.set(k, JSON.stringify(l)); return true; }
  listDel(k, v) { this.set(k, JSON.stringify(this.listGet(k).filter((x) => x !== v))); }

  /* an arena says who is in it now (an empty list when the last rider left) */
  async report(room, list, site) {
    if (typeof room !== 'string' || !/^(main-[1-9]|lb-[a-z0-9]{4,8})$/.test(room)) return;
    const nm = JSON.stringify((Array.isArray(list) ? list : []).slice(0, 20).map((n) => String(n || 'Rider').slice(0, 16)));
    if (typeof site === 'string' && /^https?:\/\/[a-z0-9.:-]+$/i.test(site) && site !== this.get('site')) this.set('site', site);
    const old = this.sql.exec('SELECT names FROM rooms WHERE room = ?', room).toArray()[0];
    if (nm === '[]') this.sql.exec('DELETE FROM rooms WHERE room = ?', room);
    else this.sql.exec('INSERT INTO rooms (room, names, t) VALUES (?, ?, ?) ON CONFLICT(room) DO UPDATE SET names = excluded.names, t = excluded.t', room, nm, Date.now());
    if ((old ? old.names : '[]') !== nm) await this.soon();
    /* 2.75: today's peak of riders on the grid, for the owner's Admin panel */
    let n = 0;
    for (const r of this.sql.exec('SELECT names FROM rooms WHERE t > ?', Date.now() - STALE_MS).toArray()) { try { n += JSON.parse(r.names).length; } catch (e) {} }
    if (n) this.mark('peak:' + dayKey(Date.now()), n);
  }

  /* may this tournament post go out? Each key (one tournament opening, one champion) is allowed once, and one address or the whole site can only
     make so many a hour, so a forged lobby cannot flood the channel. Returns true and remembers the key, or false. */
  /* free: a match post of a tournament that is already posted (2.42): only once per key, and it does not count toward the caps */
  tgate(key, ip, free = false) {
    if (typeof key !== 'string' || !/^[\w:.-]{3,90}$/.test(key)) return false;
    const t = Date.now(), who = String(ip || '').slice(0, 64);
    const cap = (v, d) => { const n = parseInt(v, 10); return Number.isFinite(n) && n > 0 ? Math.min(n, 1000) : d; };
    this.sql.exec('DELETE FROM tfeed WHERE t < ?', t - TF_MS);
    if (this.sql.exec('SELECT 1 FROM tfeed WHERE k = ?', key).toArray().length) return false;
    if (free) { this.sql.exec('INSERT INTO tfeed (k, ip, t) VALUES (?, ?, ?)', key, '-', t); return true; }
    if (this.sql.exec('SELECT COUNT(*) AS n FROM tfeed WHERE ip = ?', who).toArray()[0].n >= cap(this.env.TFEED_IP, TF_IP)) return false;
    if (this.sql.exec("SELECT COUNT(*) AS n FROM tfeed WHERE ip <> '-'").toArray()[0].n >= cap(this.env.TFEED_ALL, TF_ALL)) return false;
    this.sql.exec('INSERT INTO tfeed (k, ip, t) VALUES (?, ?, ?)', key, who, t);
    return true;
  }

  async soon() {
    const due = Math.max(Date.now() + 500, (parseInt(this.get('editT'), 10) || 0) + this.editMs());
    const cur = await this.ctx.storage.getAlarm();
    if (cur == null || cur > due) await this.ctx.storage.setAlarm(due);
  }

  total() {
    let n = 0;
    for (const r of this.sql.exec('SELECT names FROM rooms').toArray()) n += JSON.parse(r.names).length;
    return n;
  }

  /* the counter channel: rename it when the number changed, at most once per RENAME_MS. Returns when to try again, or 0. */
  async counter(t) {
    const token = String(this.env.DISCORD_BOT_TOKEN || '').trim();
    if (!token || String(this.env.DISCORD_COUNTER ?? '1') === '0') return 0;
    const n = this.total();
    const want = n ? `🟢 Grid Runner: ${n} online` : '⚫ Grid Runner: 0 online';
    if (want === this.get('chName')) return 0;
    const last = parseInt(this.get('chT'), 10) || 0;
    if (t - last < RENAME_MS) return last + RENAME_MS;
    const test = String(this.env.DISCORD_API_TEST || '');
    const api = /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(test) ? test : 'https://discord.com/api/v10';
    const H = { Authorization: `Bot ${token}`, 'Content-Type': 'application/json' };
    try {
      let id = this.get('chId');
      if (!id) {
        const gs = await (await fetch(`${api}/users/@me/guilds`, { headers: H })).json();
        for (const g of Array.isArray(gs) ? gs.slice(0, 10) : []) {
          const cs = await (await fetch(`${api}/guilds/${g.id}/channels`, { headers: H })).json();
          const c = Array.isArray(cs) ? cs.find((x) => x.type === 2 && COUNTER_RE.test(x.name || '')) : null;
          if (c) { id = c.id; break; }
        }
        if (!id) { this.set('chErr', 'no counter channel found: ' + JSON.stringify(gs).slice(0, 150)); console.log('discord: no counter channel found (a voice channel named like "Grid Runner: 0 online")'); this.set('chT', t); return t + RENAME_MS; }
        this.set('chId', id);
      }
      const r = await fetch(`${api}/channels/${id}`, { method: 'PATCH', headers: { ...H, 'X-Audit-Log-Reason': 'Grid Runner player count' }, body: JSON.stringify({ name: want }) });
      if (r.ok) { this.set('chName', want); this.set('chT', t); this.set('chErr', ''); return 0; }
      if (r.status === 404) { this.set('chId', ''); return t + 60000; }
      if (r.status === 429) {
        const j = await r.json().catch(() => ({}));
        return t + Math.max(5000, Math.ceil((Number(j.retry_after) || 60) * 1000) + 1000);
      }
      const why = (await r.text().catch(() => '')).slice(0, 200);
      this.set('chErr', 'rename refused ' + r.status + ' ' + why);
      console.log('discord: counter rename refused', r.status, why);
      this.set('chT', t);
      return t + RENAME_MS;
    } catch (e) {
      this.set('chErr', 'failed ' + String(e && e.message || e).slice(0, 150));
      console.log('discord: counter failed', String(e && e.message || e).slice(0, 200));
      return t + RENAME_MS;
    }
  }

  /* what the message says, without the "updated" time */
  text() {
    const rows = this.sql.exec('SELECT room, names FROM rooms ORDER BY room').toArray();
    const site = this.get('site');
    let all = [], pub = [], priv = 0;
    for (const r of rows) {
      const n = JSON.parse(r.names);
      all = all.concat(n);
      if (r.room.startsWith('main-')) pub.push(`Arena ${r.room.slice(5)}: ${n.length}`);
      else priv += n.length;
    }
    if (!all.length) return `⚫ **Nobody is riding Grid Runner right now.**${site ? ` Be the first: ${site}` : ''}`;
    const parts = pub.slice();
    if (priv) parts.push(`Private matches: ${priv}`);
    return [
      `🟢 **${all.length} rider${all.length === 1 ? '' : 's'} online** in Grid Runner`,
      names(all, 10),
      parts.join(' · '),
      site ? `Jump in: ${site}` : '',
    ].filter(Boolean).join('\n');
  }

  async alarm() {
    const t = Date.now();
    this.sql.exec('DELETE FROM rooms WHERE t < ?', t - STALE_MS);
    const body = this.text();
    if (on(this.env, 'DISCORD_STATUS') && body !== this.get('last')) {
      const msg = `${body}\n-# Updated <t:${Math.floor(t / 1000)}:t>`;
      const id = await upsert(this.env, this.get('msg'), msg, this.get('site'));
      if (id) { this.set('msg', id); this.set('last', body); }
      this.set('editT', t);
    }
    const left = this.sql.exec('SELECT COUNT(*) AS n FROM rooms').toArray()[0].n;
    const next = [];
    if (on(this.env, 'DISCORD_STATUS') && body !== this.get('last')) next.push(t + Math.max(this.editMs(), 5000)); /* the edit did not go through: try again */
    else if (left) next.push(t + CHECK_MS);
    const c = await this.counter(t);
    if (c) next.push(c);
    if (next.length) await this.ctx.storage.setAlarm(Math.min(...next));
  }
}

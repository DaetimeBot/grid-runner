/* Live "riders online" board for Discord: one Durable Object that every arena tells who is in it,
   and that keeps ONE Discord message up to date with the total (src/discord.js upsert). Pin that message in the channel.

   - each arena reports its riders' names when someone joins or leaves, and again every 15 seconds while it has riders
   - an arena that has not reported for 90 seconds counts as empty (it was redeployed, or it crashed)
   - the message is edited at most once every EDIT_MS, and only when what it says changed
   - private matches show as a count only, never with their code
   Turn it off with the text variable DISCORD_STATUS = 0. */
import { DurableObject } from 'cloudflare:workers';
import { upsert, on, names } from './discord.js';

const EDIT_MS = 30000;     /* least time between two edits of the Discord message */
const STALE_MS = 90000;    /* an arena silent this long counts as empty */
const CHECK_MS = 60000;    /* while anyone is listed, look for silent arenas this often */

export class Status extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS rooms (room TEXT PRIMARY KEY, names TEXT NOT NULL, t INTEGER NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)');
  }

  editMs() { const n = parseInt(this.env.STATUS_EDIT_MS, 10); return Number.isFinite(n) && n >= 0 ? n : EDIT_MS; } /* tests set it short */

  get(k) { const r = this.sql.exec('SELECT v FROM meta WHERE k = ?', k).toArray()[0]; return r ? r.v : ''; }
  set(k, v) { this.sql.exec('INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v', k, String(v)); }

  /* an arena says who is in it now (an empty list when the last rider left) */
  async report(room, list, site) {
    if (typeof room !== 'string' || !/^(main-[1-9]|lb-[a-z0-9]{4,8})$/.test(room)) return;
    const nm = JSON.stringify((Array.isArray(list) ? list : []).slice(0, 20).map((n) => String(n || 'Rider').slice(0, 16)));
    if (typeof site === 'string' && /^https?:\/\/[a-z0-9.:-]+$/i.test(site) && site !== this.get('site')) this.set('site', site);
    const old = this.sql.exec('SELECT names FROM rooms WHERE room = ?', room).toArray()[0];
    if (nm === '[]') this.sql.exec('DELETE FROM rooms WHERE room = ?', room);
    else this.sql.exec('INSERT INTO rooms (room, names, t) VALUES (?, ?, ?) ON CONFLICT(room) DO UPDATE SET names = excluded.names, t = excluded.t', room, nm, Date.now());
    if ((old ? old.names : '[]') !== nm) await this.soon();
  }

  async soon() {
    const due = Math.max(Date.now() + 500, (parseInt(this.get('editT'), 10) || 0) + this.editMs());
    const cur = await this.ctx.storage.getAlarm();
    if (cur == null || cur > due) await this.ctx.storage.setAlarm(due);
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
      console.log('discord: status board', id ? 'updated' : 'not updated');
      if (id) { this.set('msg', id); this.set('last', body); }
      this.set('editT', t);
    }
    const left = this.sql.exec('SELECT COUNT(*) AS n FROM rooms').toArray()[0].n;
    if (on(this.env, 'DISCORD_STATUS') && body !== this.get('last')) await this.ctx.storage.setAlarm(t + Math.max(this.editMs(), 5000)); /* the edit did not go through: try again */
    else if (left) await this.ctx.storage.setAlarm(t + CHECK_MS);
  }

  /* for the tests */
  async peek() { return { text: this.text(), msg: !!this.get('msg'), last: this.get('last'), editT: this.get('editT'), alarm: await this.ctx.storage.getAlarm(), now: Date.now(), on: on(this.env, 'DISCORD_STATUS') }; }
}

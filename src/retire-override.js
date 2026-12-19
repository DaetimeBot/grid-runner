// Temporary cron only. No user input, no credentials or object data in logs.
const GUILD = '1376703290284179476';
const APP = '1579467892431261746';
const CHANNEL = '1583487152480845888';
const ROOM = '/channels/' + CHANNEL;
const expires = Date.parse('2026-12-19T04:44:00Z');
const idOK = s => typeof s === 'string' && /^[1-9][0-9]{15,19}$/.test(s);
const sameRoom = c => c?.id === CHANNEL && c.guild_id === GUILD && c.type === 0 &&
  c.name === 'tickets' && idOK(c.parent_id) && Array.isArray(c.permission_overwrites);
const entry = x => JSON.stringify([x.id, x.type, x.allow, x.deny]);

export async function retireOverride(env) {
  if (Date.now() >= expires) return 'expired';
  if (!env.DISCORD_BOT_TOKEN || env.DISCORD_API_TEST || env.DISCORD_TEST_URL ||
      (env.DISCORD_APP_ID || APP) !== APP || (env.FEED_GUILD || GUILD) !== GUILD ||
      (env.DEGEN_GUILD || GUILD) !== GUILD) return 'config';
  async function call(path, method = 'GET') {
    const headers = { Authorization: 'Bot ' + env.DISCORD_BOT_TOKEN };
    if (method === 'DELETE') headers['X-Audit-Log-Reason'] = encodeURIComponent('Retire Grid Runner Bot ticket override after migration to Ticket Tool');
    const r = await fetch('https://discord.com/api/v10' + path,
      { method, headers, redirect: 'manual', signal: AbortSignal.timeout(4500) });
    if (r.status !== (method === 'DELETE' ? 204 : 200)) throw Object.assign(new Error('Discord response'), { code: r.status });
    return method === 'DELETE' ? null : r.json();
  }
  let stage = 'read';
  try {
    if ((await call('/applications/@me'))?.id !== APP) return 'identity';
    const ch = await call(ROOM);
    if (!sameRoom(ch)) return 'room';
    const parent = await call('/channels/' + ch.parent_id);
    if (parent?.id !== ch.parent_id || parent.guild_id !== GUILD || parent.type !== 4 || parent.name !== 'Help Desk') return 'category';
    const roles = await call('/guilds/' + GUILD + '/roles');
    const room = await call(ROOM);
    if (!sameRoom(room) || room.parent_id !== ch.parent_id) return 'changed';
    const list = room.permission_overwrites;
    const all = list.find(p => p.id === GUILD && p.type === 0);
    if (!all || ![all.allow, all.deny].every(v => typeof v === 'string' && /^\d+$/.test(v))) return 'everyone';
    if (list.length === 1) return 'absent';
    const target = list.find(p => p.id !== GUILD);
    if (!idOK(target?.id) || list.length !== 2 || ch.permission_overwrites.length !== 2 ||
        !list.every(p => ch.permission_overwrites.some(x => entry(x) === entry(p)))) return 'changed';
    if (target.type === 0) {
      const matches = roles.filter(r => r.name === 'Grid Runner Bot');
      if (matches.length !== 1 || matches[0].id !== target.id || target.id === APP) return 'role';
      const role = matches[0];
      if ((role.managed || role.tags?.bot_id) && role.tags?.bot_id !== APP) return 'owner';
    } else if (target.type !== 1 || target.id !== APP) return 'member';
    if (Date.now() >= expires) return 'expired';
    stage = 'delete';
    await call(ROOM + '/permissions/' + target.id, 'DELETE');
    stage = 'verify';
    const after = await call(ROOM);
    if (!sameRoom(after) || after.parent_id !== ch.parent_id || after.permission_overwrites.length !== 1 ||
        entry(after.permission_overwrites[0]) !== entry(all)) return 'review';
    return 'verified';
  } catch (e) {
    return stage + (Number.isInteger(e.code) ? '-' + e.code : '-error');
  }
}

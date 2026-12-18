// After Hours support. No ticket bodies are collected by the Worker.
// Discord owns the private thread. Status holds only the panel and routing IDs.
import { deskAccess, THREAD_PERMS } from './desk-access.js';

const GUILD = '1376703290284179476', APP = '1579467892431261746';
const ENDPOINT = 'https://grid-runner.daelan-morris.workers.dev/discord/interactions';
const API = 'https://discord.com/api/v10';
const NONE = { parse: [] };
const MEMBER = 1024n | 65536n | (1n << 38n);
const MANAGE = 1n << 34n;
const ID = s => typeof s === 'string' && /^[1-9][0-9]{15,19}$/.test(s);
const grants = (raw, mask) => {
  if (typeof raw !== 'string' || !/^\d+$/.test(raw)) return false;
  const bits = BigInt(raw);
  return !!(bits & 8n) || (bits & mask) === mask;
};
const active = env => env?.STATUS && env.DISCORD_BOT_TOKEN && !env.DISCORD_API_TEST && !env.DISCORD_TEST_URL &&
  (env.DISCORD_APP_ID || APP) === APP && (env.DEGEN_GUILD || GUILD) === GUILD &&
  (env.FEED_GUILD || GUILD) === GUILD && env.AFTER_HOURS_TICKETS !== '0';
const store = env => env.STATUS.get(env.STATUS.idFromName('global'));
const load = async (st, key) => JSON.parse((await st.get(key)) || 'null');
const controls = (...buttons) => [{ type: 1, components: buttons.map(([action, label, style]) =>
  ({ type: 2, style, label, custom_id: 'ah:' + action })) }];
const safePost = (content, components, nonce) => ({
  content, components, flags: 4096, allowed_mentions: NONE, nonce, enforce_nonce: true
});

async function api(env, path, method = 'GET', data, callback = false) {
  const headers = { 'Content-Type': 'application/json' };
  if (!callback) headers.Authorization = 'Bot ' + env.DISCORD_BOT_TOKEN;
  const r = await fetch(API + path, {
    method, headers, body: data === undefined ? undefined : JSON.stringify(data),
    // The game's workerd compatibility date supports manual redirects. Never
    // follow one with the bot authorization header, and reject every 3xx below.
    redirect: 'manual', signal: AbortSignal.timeout(4000)
  });
  if (!r.ok) throw Object.assign(new Error('Discord request failed'), { status: r.status });
  return r.status === 204 || callback ? null : r.json();
}

// Only provision in the single, existing #tickets under Help Desk.
// A panel is never sent until the bot and staff can actually use private threads.
async function ready(env, expected) {
  const route = '/guilds/' + GUILD;
  const channels = await api(env, route + '/channels');
  const rooms = channels.filter(c => c.type === 0 && c.name === 'tickets');
  const room = rooms[0];
  if (rooms.length !== 1 || !ID(room.id) || (expected && room.id !== expected) ||
      !channels.some(c => c.id === room.parent_id && c.type === 4 && c.name === 'Help Desk')) return { reason: 'channel' };
  const [roles, member] = await Promise.all([api(env, route + '/roles'), api(env, route + '/members/' + APP)]);
  if (member?.user?.id !== APP) return { reason: 'bot' };
  const check = deskAccess(room, roles, member, GUILD);
  if (!check.ok) return { reason: check.reason };
  return { id: room.id };
}

export async function deskTick(env, now = Date.now()) {
  if (!active(env)) return;
  try {
    const st = store(env);
    if (await st.get('ah:panel')) return;
    // Recheck while setup is pending, then back off. No token, user, or ticket data in logs.
    const interval = now < Date.UTC(2026, 11, 19) ? 60000 : 1800000;
    if (!(await st.mark('ah:setupTick', Math.floor(now / interval) * interval))) return;
    const room = await ready(env);
    if (!room.id) return st.set('ah:state', room.reason);
    const app = await api(env, '/applications/@me');
    if (app.id !== APP || app.interactions_endpoint_url !== ENDPOINT) return st.set('ah:state', 'endpoint');
    const path = '/channels/' + room.id + '/messages';
    const panel = safePost(
      '**After Hours  ·  Private support**\nOpen a ticket below, then share the details inside your private thread. Staff with thread access and server administrators can see it. Keep personal information out of this public channel.',
      controls(['open', 'Open private ticket', 1], ['queue', 'Staff queue', 2]), 'ah-tickets-panel-v1'
    );
    let msg;
    if (await st.mark('ah:panelClaim', 1)) {
      await st.set('ah:state', 'pending');
      try {
        msg = await api(env, path, 'POST', panel);
      } catch (e) {
        if ([403, 429].includes(e.status)) {
          await st.set('ah:panelClaim', '0');
          await st.set('ah:state', e.status === 403 ? 'bot' : 'pending');
        }
        return;
      }
    } else {
      // Reconcile an uncertain receipt. Never post a duplicate.
      if (!(await st.mark('ah:panelHistory', Math.floor(now / 300000)))) return;
      const recent = await api(env, path + '?limit=25');
      msg = recent.find(m => m.author?.id === APP && m.channel_id === room.id &&
        m.content === panel.content && m.components?.[0]?.components?.[0]?.custom_id === 'ah:open');
    }
    if (!ID(msg?.id) || msg.channel_id !== room.id || msg.author?.id !== APP) return;
    await st.set('ah:panel', JSON.stringify({ room: room.id, message: msg.id }));
    await st.set('ah:state', 'ready');
  } catch (e) {
    // A transport error following a post is ambiguous. Never re-post a claimed panel.
    try {
      await store(env).set('ah:state', e?.status ? 'discord' : 'transport');
    } catch {}
  }
}

// Read-only operational health. Do not expose Discord IDs, interaction data or ticket details.
export async function deskHealth(env) {
  const headers = { 'Cache-Control': 'no-store', 'X-AH-Desk': 'pending' };
  try {
    const st = store(env);
    const phase = await st.get('ah:state');
    if (['channel','bot','members','moderator','data','endpoint','pending','ready','discord','transport'].includes(phase))
      headers['X-AH-Desk'] = phase;
    if (!active(env)) headers['X-AH-Desk'] = 'inactive';
    const probe = await st.get('ah:probe');
    if (['accepted','claimed','unconfirmed'].includes(probe)) headers['X-AH-Feed'] = probe;
  } catch {}
  return new Response(null, { status: 204, headers });
}

const link = id => 'https://discord.com/channels/' + GUILD + '/' + id;
const privateRoom = (room, parent) => ID(room?.id) && room.type === 12 && room.guild_id === GUILD &&
  room.parent_id === parent && room.owner_id === APP && room.thread_metadata?.invitable === false;
const running = room => room.thread_metadata?.archived === false && !room.thread_metadata.locked;
const archive = (env, id) => api(env, '/channels/' + id, 'PATCH', { archived: true, locked: true });
const unavailable = 'Private support is unavailable right now. Please contact a moderator. Keep details out of the public channel.';

async function openTicket(env, st, parent, user, interactionId) {
  const last = await st.get('ah:user:' + user);
  if (ID(last)) {
    const room = await api(env, '/channels/' + last).catch(e => {
      if (e.status === 404) return null;
      throw e;
    });
    if (room && privateRoom(room, parent) && running(room)) return 'Your current ticket is here → ' + link(room.id);
  }
  if (!(await st.claimDeskOpen(user))) return 'Please wait a moment, then use Open private ticket again.';
  const check = await ready(env, parent);
  if (check.id !== parent) return unavailable;
  const room = await api(env, '/channels/' + parent + '/threads', 'POST', {
    type: 12, invitable: false, auto_archive_duration: 1440, name: 'ticket-' + interactionId.slice(-10)
  });
  if (!privateRoom(room, parent) || !running(room)) return unavailable;
  const path = '/channels/' + room.id;
  try {
    await api(env, path + '/thread-members/' + user, 'PUT');
    const greeting = await api(env, path + '/messages', 'POST', safePost(
      '**Private ticket opened**\nTell staff what happened and what you need help with. Never share passwords, tokens or payment details. Use Close ticket when this is resolved.',
      controls(['close', 'Close ticket', 2]), interactionId
    ));
    if (!ID(greeting?.id) || greeting.channel_id !== room.id || greeting.author?.id !== APP) throw Error('No receipt');
    await st.set('ah:ticket:' + room.id, JSON.stringify({ user, message: greeting.id }));
    await st.set('ah:user:' + user, room.id);
    return 'Your private ticket is ready → ' + link(room.id);
  } catch {
    await archive(env, room.id).catch(() => {});
    return unavailable;
  }
}

async function handleClick(i, env) {
  const st = store(env), panel = await load(st, 'ah:panel');
  if (!ID(panel?.room) || !ID(panel.message)) return unavailable;
  const user = i.member.user.id, staff = grants(i.member.permissions, MANAGE);
  if (i.data.custom_id === 'ah:close') {
    const ticket = await load(st, 'ah:ticket:' + i.channel_id);
    if (!ticket || ticket.message !== i.message.id || (ticket.user !== user && !staff)) return unavailable;
    const room = await api(env, '/channels/' + i.channel_id);
    if (!privateRoom(room, panel.room) || !running(room)) return unavailable;
    const closed = await archive(env, room.id);
    if (!closed?.thread_metadata?.locked || !closed.thread_metadata.archived) return unavailable;
    await st.set('ah:ticket:' + room.id, '');
    return 'Ticket closed and archived.';
  }
  if (i.channel_id !== panel.room || i.message.id !== panel.message) return unavailable;
  if (i.data.custom_id === 'ah:queue') {
    if (!staff) return 'Only staff with thread management access can view this queue.';
    const list = await api(env, '/guilds/' + GUILD + '/threads/active');
    const rooms = list.threads.filter(c => privateRoom(c, panel.room) && running(c) && /^ticket-\d{10}$/.test(c.name));
    if (!rooms.length) return 'There are no active tickets.';
    return '**Active support tickets · ' + rooms.length + '**\n' +
      rooms.slice(0, 15).map(c => '[' + c.name + '](' + link(c.id) + ')').join('\n') +
      (rooms.length > 15 ? '\nView the complete list under Threads in #tickets.' : '');
  }
  if (!grants(i.member.permissions, MEMBER) || !grants(i.app_permissions, THREAD_PERMS)) return unavailable;
  return openTicket(env, st, panel.room, user, i.id);
}

// Called only after verification of Discord's Ed25519 signature. Always reply privately.
export function deskInteraction(i, env, ctx, ts) {
  const reject = () => Response.json({ type: 4, data: { content: unavailable, flags: 64, allowed_mentions: NONE } });
  if (!active(env) || !ctx?.waitUntil || !/^\d{10}$/.test(ts) || Math.abs(Date.now()/1000 - Number(ts)) > 180 ||
      i.guild_id !== GUILD || i.application_id !== APP || i.type !== 3 || i.data?.component_type !== 2 ||
      !['ah:open','ah:close','ah:queue'].includes(i.data.custom_id) || i.message?.author?.id !== APP ||
      !ID(i.channel_id) || !ID(i.message?.id) || !ID(i.id) || !ID(i.member?.user?.id) || i.member.user.bot ||
      i.message.channel_id !== i.channel_id || !i.token) return reject();
  ctx.waitUntil((async () => {
    let content;
    try { content = await handleClick(i, env); } catch { content = unavailable; }
    const path = '/webhooks/' + APP + '/' + encodeURIComponent(i.token) + '/messages/@original';
    await api(env, path, 'PATCH', { content, allowed_mentions: NONE }, true).catch(() => {});
  })());
  return Response.json({type: 5, data:{ flags:64 }});
}

// Offline only. Exercise the actual interaction handler and permission checks.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const guild = '1376703290284179476', app = '1579467892431261746';
const id = n => String(1600000000000000000n + BigInt(n));
const [parent, category, panel, creator, other, staff, modRole, botRole, thread, welcome] =
  Array.from({length: 10}, (_, n) => id(n + 1));
const history = 1n << 16n, manage = 1n << 34n;
const member = 1024n | history | (1n << 38n);
const bot = member | manage | 2048n | (1n << 36n);
const botUser = {id: app, bot: true};
const mod = {id: modRole, name: 'Moderator', permissions: String(member | manage)};
const roles = [{id: guild, name: '@everyone', permissions: String(member)}, mod,
  {id: botRole, name: 'Grid Runner', permissions: String(bot), managed: true}];
const channels = [
  {id: category, type: 4, name: 'Help Desk', guild_id: guild},
  {id: parent, parent_id: category, guild_id: guild, type: 0, name: 'tickets', permission_overwrites: []}
];
const guildPath = '/guilds/' + guild, roomPath = '/channels/' + thread;
const endpoint = 'https://discord.com/api/v10';
let f;

function reset() {
  const state = new Map([['ah:panel', JSON.stringify({room: parent, message: panel})]]);
  const status = {
    get: k => state.get(k) || '',
    claimDeskOpen(user) {
      const key = 'ah:open:' + user;
      if (Number(state.get(key)) > Date.now()) return false;
      state.set(key, String(Date.now()+60000));
      return true;
    },
    set(k, v) { state.set(k, String(v)); },
    mark(k, n) {
      if ((Number(state.get(k)) || 0) >= n) return false;
      state.set(k, String(n));
      return true;
    }
  };
  f = {
    state, calls: [], bad: [], callbacks: new Map(), next: 100, invalid: {}, extras: [],
    env: {
      DISCORD_BOT_TOKEN: 'mock-only',
      STATUS: {idFromName: name => name, get: key => key === 'global' ? status : null}
    }
  };
}

// No passthrough. Retain unexpected requests so a caught handler error cannot mask a failure.
Object.defineProperty(globalThis, 'fetch', { configurable: false, writable: false, value: async (url, init) => {
  const path = url.slice(endpoint.length), method = init.method || 'GET';
  const body = init.body && JSON.parse(init.body);
  const route = method + ' ' + path;
  const callback = /^PATCH \/webhooks\/\d+\/fake-\d+\/messages\/@original$/.test(route);
  if (!url.startsWith(endpoint + '/') || init.headers.Authorization !== (callback ? undefined : 'Bot mock-only'))
    f.bad.push(route);
  if (callback) {
    f.callbacks.set(path, body);
    return new Response(null, {status: 204});
  }
  f.calls.push({route, body});
  switch (route) {
    case 'GET ' + guildPath + '/channels': return Response.json(channels);
    case 'GET ' + guildPath + '/roles': return Response.json(roles);
    case 'GET ' + guildPath + '/members/' + app: return Response.json({user: botUser, roles: [botRole]});
    case 'POST /channels/' + parent + '/threads':
      f.room = {
        id: thread, name: body.name, type: body.type, guild_id: guild, parent_id: parent, owner_id: app,
        thread_metadata: {invitable: body.invitable, archived: false, locked: false}, ...f.invalid
      };
      return Response.json(f.room);
    case 'PUT ' + roomPath + '/thread-members/' + creator:
      return new Response(null, {status: f.rejectJoin ? 403 : 204});
    case 'POST ' + roomPath + '/messages':
      return Response.json({id: welcome, channel_id: thread, author: botUser});
    case 'GET ' + roomPath: return Response.json(f.room);
    case 'PATCH ' + roomPath:
      Object.assign(f.room.thread_metadata, body);
      return Response.json(f.room);
    case 'GET ' + guildPath + '/threads/active':
      return Response.json({threads: [f.room, ...f.extras], members: []});
    default: f.bad.push(route); throw Error('Unrecognised mock request');
  }
}});
const { deskInteraction } = await import('../src/desk.js');

async function click(action = 'open', user = creator, options = {}) {
  const entry = id(f.next++), token = 'fake-' + entry;
  const channel = options.channel ?? (action === 'close' ? thread : parent);
  const tasks = [];
  const i = {
    type: 3, id: entry, application_id: app, token, guild_id: guild, channel_id: channel,
    data: {component_type: 2, custom_id: 'ah:' + action},
    member: {user: {id: user, bot: !!options.isBot}, roles: user === staff ? [modRole] : [],
      permissions: String(options.permissions ?? (user === staff ? member | manage : member))},
    app_permissions: String(options.botPermissions ?? bot),
    message: {id: options.message ?? (action === 'close' ? welcome : panel), author: botUser, channel_id: channel}
  };
  const response = await deskInteraction(i, f.env, {waitUntil: p => tasks.push(p)}, String(Math.floor(Date.now()/1000)));
  const ack = await response.json();
  assert.equal(ack.data.flags, 64, 'interaction must be ephemeral');
  await Promise.all(tasks);
  assert.deepEqual(f.bad, []);
  const reply = ack.type === 4 ? ack.data : f.callbacks.get('/webhooks/' + app + '/' + token + '/messages/@original');
  assert.ok(reply, 'must respond to this interaction');
  assert.deepEqual(reply.allowed_mentions, {parse: []});
  return reply.content;
}
const writes = () => f.calls.filter(c => !c.route.startsWith('GET '));
const link = 'https://discord.com/channels/' + guild + '/' + thread;

test('open uses a private non-invitable thread, adds only creator and greets privately', async () => {
  reset();
  assert.ok((await click()).includes(link));
  assert.deepEqual(writes().map(c => c.route), [
    'POST /channels/' + parent + '/threads', 'PUT ' + roomPath + '/thread-members/' + creator,
    'POST ' + roomPath + '/messages'
  ]);
  const [{body: spec}, , {body: greeting}] = writes();
  assert.equal(spec.type, 12);
  assert.equal(spec.invitable, false);
  assert.match(spec.name, /^ticket-\d{10}$/);
  assert.deepEqual(greeting.allowed_mentions, {parse: []});
  assert.equal(greeting.flags, 4096);
  assert.equal(greeting.components[0].components[0].custom_id, 'ah:close');
  assert.equal(f.state.get('ah:user:' + creator), thread);
  assert.deepEqual(JSON.parse(f.state.get('ah:ticket:' + thread)), {user: creator, message: welcome});
  for (const value of f.state.values()) assert.doesNotMatch(value, /fake-|mock-only|Private ticket opened/);
});

test('concurrent opens create once and subsequent clicks return the same thread', async () => {
  reset();
  const results = await Promise.all([click(), click(), click()]);
  assert.ok(results.some(text => text.includes(link)));
  assert.ok((await click()).includes(link));
  assert.equal(writes().filter(c => c.route.endsWith('/threads')).length, 1);
  assert.equal(writes().length, 3);
});

test('another channel, copied panel, bot user, or missing permissions cannot open', async () => {
  reset();
  for (const bad of [{channel: id(44)}, {message: id(45)}, {isBot: true},
    {permissions: member & ~history}, {permissions: 1024n}, {botPermissions: bot & ~manage}]) {
    const result = await click('open', creator, bad);
    assert.doesNotMatch(result, /discord\.com|ticket-\d/);
  }
  assert.equal(f.calls.length, 0);
  assert.equal(f.state.size, 1);
});

test('untrusted thread responses never receive a participant, greeting, or ticket link', async () => {
  for (const invalid of [{type: 11}, {parent_id: id(46)}, {owner_id: other}, {guild_id: id(47)},
    {thread_metadata: {invitable: true, archived: false, locked: false}}]) {
    reset();
    f.invalid = invalid;
    assert.ok(!(await click()).includes(link));
    assert.equal(writes().length, 1);
    assert.equal(f.state.has('ah:user:' + creator), false);
  }
});

test('failed thread membership locks and archives the unused thread without exposing it', async () => {
  reset();
  f.rejectJoin = true;
  assert.ok(!(await click()).includes(link));
  assert.deepEqual(writes().at(-1), {route: 'PATCH ' + roomPath, body: {archived: true, locked: true}});
  assert.equal(writes().length, 3);
  assert.equal(f.state.has('ah:ticket:' + thread), false);
});

test('close rejects another member or copied button and lets the creator archive and lock once', async () => {
  reset();
  await click();
  f.calls.length = 0;
  await click('close', other);
  await click('close', creator, {message: id(48)});
  assert.deepEqual(f.calls, []);
  assert.match(await click('close'), /closed/i);
  assert.deepEqual(writes(), [{route: 'PATCH ' + roomPath, body: {archived: true, locked: true}}]);
  assert.ok(!f.state.get('ah:ticket:' + thread));
  await click('close');
  assert.equal(writes().length, 1);
});

test('only staff can request the queue, returned ephemerally with unrelated threads excluded', async () => {
  reset();
  await click();
  f.calls.length = 0;
  f.extras = [{type: 11}, {parent_id: id(80)}, {owner_id: other}, {name: 'personal'},
    {thread_metadata: {...f.room.thread_metadata, archived: true}},
    {thread_metadata: {...f.room.thread_metadata, invitable: true}}]
    .map((patch, n) => ({...f.room, id: id(n + 50), name: 'ticket-900000000' + n, ...patch}));
  const denied = await click('queue', other);
  assert.doesNotMatch(denied, /discord\.com|ticket-\d|active support tickets/i);
  assert.deepEqual(f.calls, []);
  const queue = await click('queue', staff);
  assert.ok(queue.includes(link));
  assert.ok(!queue.includes(creator));
  for (const room of f.extras) assert.ok(!queue.includes(room.id));
  assert.deepEqual(f.calls.map(c => c.route), ['GET ' + guildPath + '/threads/active']);
});

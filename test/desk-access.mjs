import test from 'node:test';
import assert from 'node:assert/strict';
import { deskAccess, THREAD_PERMS } from '../src/desk-access.js';

const ADMIN = 8n, VIEW = 1024n, SEND = 2048n, HISTORY = 65536n;
const MANAGE = 1n << 34n, PRIVATE = 1n << 36n, REPLY = 1n << 38n;
const role = (id, name, mask) => ({ id, name, permissions: String(mask) });
const overwrite = (id, allow, deny, type = 0) => ({ id, type, allow: String(allow), deny: String(deny) });
const success = { ok: true, reason: '', moderatorId: '2' };

function fixture() {
  const channel = { id: '7', guild_id: '1', type: 0, name: 'tickets', permission_overwrites: [] };
  const roles = [
    role('1', '@everyone', VIEW | REPLY | HISTORY),
    role('2', 'Moderator', MANAGE),
    { ...role('3', 'Bot', SEND | HISTORY | PRIVATE), managed: true },
    { ...role('4', 'Helper', MANAGE), managed: true }
  ];
  const member = { user: { id: '5', bot: true }, roles: ['3', '4'] };
  return { channel, roles, member, check: () => deskAccess(channel, roles, member, '1') };
}

test('minimal masks, including replies without parent send permission, do not mutate the inputs', () => {
  assert.equal(THREAD_PERMS, VIEW | SEND | HISTORY | MANAGE | PRIVATE | REPLY);
  const f = fixture();
  const before = JSON.stringify(f);
  assert.deepEqual(f.check(), success);
  assert.equal(JSON.stringify(f), before);
});

test('a missing bot bit fails even when the bot can otherwise start a private thread', () => {
  for (const bit of [VIEW, SEND, HISTORY, MANAGE, PRIVATE, REPLY]) {
    const f = fixture();
    f.channel.permission_overwrites.push(overwrite('5', 0n, bit, 1));
    assert.equal(f.check().reason, 'bot', String(bit));
  }
});

test('everyone first, combined role allows win regardless of order, then member overwrites', () => {
  const f = fixture();
  const list = f.channel.permission_overwrites;
  list.push(overwrite('1', 0n, SEND), overwrite('4', SEND, 0n), overwrite('3', HISTORY, SEND));
  assert.deepEqual(f.check(), success);
  list.reverse();
  f.member.roles.reverse();
  assert.deepEqual(f.check(), success);
  list.push(overwrite('5', 0n, HISTORY, 1));
  assert.equal(f.check().reason, 'bot');
  list.splice(1, 1); // remove the second role's SEND allow
  list[2] = overwrite('5', SEND, 0n, 1);
  assert.deepEqual(f.check(), success);
});

test('guild administrators bypass channel restrictions for bot and moderator', () => {
  const f = fixture();
  f.roles[1].permissions = String(ADMIN);
  f.roles[2].permissions = String(ADMIN);
  f.channel.permission_overwrites.push(overwrite('5', 0n, THREAD_PERMS, 1), overwrite('2', 0n, THREAD_PERMS));
  assert.deepEqual(f.check(), success);
});

test('everyone must be able to see and reply without global private-thread access', () => {
  for (const mask of [VIEW, REPLY, VIEW | REPLY, VIEW | REPLY | HISTORY | MANAGE, ADMIN]) {
    const f = fixture();
    f.roles[0].permissions = String(mask);
    assert.equal(f.check().reason, 'members');
  }
  for (const item of [overwrite('1', MANAGE, 0n), overwrite('1', 0n, VIEW), overwrite('1', 0n, REPLY)]) {
    const f = fixture();
    f.channel.permission_overwrites.push(item);
    assert.equal(f.check().reason, 'members');
  }
  const f = fixture();
  f.roles[0].permissions = '0';
  f.channel.permission_overwrites.push(overwrite('1', VIEW | REPLY | HISTORY, SEND), overwrite('3', SEND, 0n));
  assert.deepEqual(f.check(), success);
});

test('unrelated interest roles and member overrides cannot get ticket access', () => {
  const f = fixture();
  f.roles.push(role('8', 'Game Nights', MANAGE));
  assert.equal(f.check().reason, 'members');
  f.roles.pop();
  f.channel.permission_overwrites.push(overwrite('9', MANAGE, 0n, 1));
  assert.equal(f.check().reason, 'members');
});

test('only a distinct moderator access failure returns a helper candidate', () => {
  for (const mask of [VIEW, REPLY, MANAGE]) {
    const f = fixture();
    f.channel.permission_overwrites.push(overwrite('2', 0n, mask));
    assert.deepEqual(f.check(), { ok: false, reason: 'moderator', moderatorId: '2' });
  }
  const f = fixture();
  f.roles[1].permissions = '0';
  f.channel.permission_overwrites.push(overwrite('2', MANAGE, 0n));
  assert.deepEqual(f.check(), success);
});

test('wrong guild, channel name or channel type fails', () => {
  for (const change of [{ guild_id: '6' }, { name: 'Tickets' }, { type: 11 }, { type: 15 }, { type: '0' }]) {
    const f = fixture();
    Object.assign(f.channel, change);
    assert.equal(f.check().reason, 'channel');
  }
});

test('incomplete, contradictory or ambiguous input fails closed', () => {
  assert.equal(deskAccess().reason, 'data');
  for (const corrupt of [
    f => delete f.channel.permission_overwrites,
    f => delete f.channel.id,
    f => delete f.member.user,
    f => { f.member.guild_id = '6'; },
    f => { f.member.pending = 'false'; },
    f => { f.member.user.bot = false; },
    f => { f.roles[1].managed = true; },
    f => f.member.roles.push('8'),
    f => f.member.roles.push('3'),
    f => f.roles.shift(),
    f => f.roles.splice(1, 1),
    f => f.roles.push(role('6', 'Moderator', ADMIN)),
    f => f.roles.push(role('3', 'Duplicate', ADMIN)),
    f => { f.roles[2].permissions = '-1'; },
    f => { f.roles[2].permissions = 8; },
    f => f.channel.permission_overwrites.push(null),
    f => f.channel.permission_overwrites.push(overwrite('6', 0, 0)),
    f => f.channel.permission_overwrites.push(overwrite('2', 0, 0, 1)),
    f => f.channel.permission_overwrites.push(overwrite('2', VIEW, VIEW)),
    f => f.channel.permission_overwrites.push(overwrite('2', '', '0')),
    f => f.channel.permission_overwrites.push(overwrite('2', 0, 0), overwrite('2', 0, 0))
  ]) {
    const f = fixture();
    corrupt(f);
    assert.deepEqual(f.check(), { ok: false, reason: 'data', moderatorId: '' }, String(corrupt));
  }
});

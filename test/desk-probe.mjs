// Run with node test/desk-probe.mjs. No credentials, network, or live Status store.
import assert from 'node:assert/strict';
import { test } from 'node:test';

const now = Date.parse('2026-12-18T15:20:00Z');
const end = Date.parse('2026-12-19T00:00:00Z');
const guild = '1376703290284179476';
const token = 'offline-placeholder';
let active;
// Install a complete in-memory replacement before loading the real Discord module.
Object.defineProperty(globalThis, 'fetch', { value: async (input, request = {}) => {
  const { pathname } = new URL(input);
  const f = active;
  f.requests.push(pathname);
  if (request.headers?.Authorization === 'Bot ' + token) {
    if (pathname.endsWith('/guilds/' + guild + '/channels') && !request.method) {
      return Response.json([
        { id: 'voice', type: 2, name: 'Grid Runner: 0 online' },
        { id: 'chat', type: 0, name: 'gr-chat' },
        { id: 'feed', type: 0, name: 'gr-updates' }
      ]);
    }
    if (pathname.endsWith('/channels/feed/messages') && request.method === 'POST') {
      f.sent.push({ body: JSON.parse(request.body), prior: f.state.get('ah:probe') });
      return f.reply();
    }
  }
  f.unexpected++;
  throw Error('Unrecognised request blocked by offline fixture');
}, configurable: false, writable: false });
const { probeFeed } = await import('../src/desk-probe.js');

function fixture(reply = () => Response.json({id: 'mock-message-id'})) {
  const f = active = { state: new Map(), sent: [], requests: [], unexpected: 0, lookups: [], reply };
  const status = f.status = {
    mark(key, n) {
      if ((parseInt(f.state.get(key), 10) || 0) >= n) return false;
      f.state.set(key, String(n));
      return true;
    },
    set(key, value) { f.state.set(key, value); }
  };
  f.env = {
    STATUS: { idFromName: name => name, get: id => { f.lookups.push(id); return status; } },
    DISCORD_BOT_TOKEN: token,
    // Only satisfies on()'s syntax check. Any attempt to use this address fails the test.
    DISCORD_WEBHOOK: 'https://discord.com/api/webhooks/0/fixture'
  };
  return f;
}
function checkDelivery(f, expected) {
  assert.equal(f.unexpected, 0);
  assert.equal(f.lookups.every(id => id === 'global'), true);
  assert.equal(f.sent.length, 1);
  assert.equal(f.sent[0].prior, 'claimed');
  assert.equal(f.state.get('ah:probe'), expected);
  assert.equal(f.state.size, 2);
  assert.deepEqual([...f.state.values()].sort(), ['1', expected]);
}

test('inert outside the window, on test deployments, or without a production feed', async () => {
  const f = fixture();
  for (const t of [NaN, Infinity, 0, end, end + 60000, now - 86400000]) await probeFeed(f.env, t);
  for (const options of [
    { STATUS: null }, { DISCORD_BOT_TOKEN: null }, { DISCORD_BOT_TOKEN: '  ' },
    { DISCORD_RELEASES: '0' }, { DISCORD_WEBHOOK: '' }, { FEED_GUILD: 'different' },
    { DISCORD_TEST_URL: 'http://127.0.0.1:8793/mock' },
    { DISCORD_API_TEST: 'http://127.0.0.1:8793' },
    { DISCORD_TEST_URL: 'http://127.0.0.1:8793/mock', DISCORD_API_TEST: 'http://127.0.0.1:8793' }
  ]) await probeFeed({...f.env, ...options}, now);
  assert.equal(f.state.size, 0);
  assert.equal(f.lookups.length, 0);
  assert.equal(f.requests.length, 0);
});

test('concurrent ticks and later retries produce one silent, mention-free bot post', async () => {
  const f = fixture();
  const results = await Promise.all(Array.from({length: 20}, () => probeFeed(f.env, now)));
  assert.ok(results.every(r => r === undefined));
  await probeFeed(f.env, now + 60000);
  checkDelivery(f, 'accepted');
  const { body } = f.sent[0];
  assert.equal(body.flags, 4096);
  assert.deepEqual(body.allowed_mentions, {parse: []});
  assert.match(body.content, /Grid Runner delivery test/);
  assert.doesNotMatch(body.content, /@|https?:/);
});

test('rejection, missing receipt and lost response stay unconfirmed without retries', async () => {
  for (const reply of [
    () => Response.json({error: 'mock refusal'}, {status: 403}),
    () => Response.json({}),
    () => { throw Error('simulated transport failure'); }
  ]) {
    const f = fixture(reply);
    f.env.FEED_GUILD = guild;
    await probeFeed(f.env, now);
    await probeFeed(f.env, now + 60000);
    checkDelivery(f, 'unconfirmed');
  }
});

test('indeterminate atomic claim suppresses the next tick without sending', async () => {
  const f = fixture();
  const mark = f.status.mark;
  f.status.mark = (...args) => { mark(...args); throw Error('storage timeout'); };
  await probeFeed(f.env, now);
  f.status.mark = mark;
  await probeFeed(f.env, now + 60000);
  assert.deepEqual([...f.state.values()], ['1']);
  assert.equal(f.requests.length, 0);
});

test('a failed final state write leaves the claim intact and prevents duplication', async () => {
  const f = fixture();
  const set = f.status.set;
  f.status.set = (k, v) => {
    if (v === 'accepted') throw Error('storage unavailable');
    set(k, v);
  };
  await probeFeed(f.env, now);
  f.status.set = set;
  await probeFeed(f.env, now + 60000);
  checkDelivery(f, 'claimed');
});

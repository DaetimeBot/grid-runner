// node --test test/desk-signed.mjs. Exercise the real interaction entry point entirely offline.
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { after, mock, test } from 'node:test';

const blocked = mock.method(globalThis, 'fetch', async () => assert.fail('Unexpected network request'));
const ctx = { waitUntil: mock.fn(() => assert.fail('Unexpected background job')) };
after(() => {
  mock.restoreAll();
  assert.equal(blocked.mock.callCount(), 0);
  assert.equal(ctx.waitUntil.mock.callCount(), 0);
});

// Only the data: module gets this disposable public key. Resolve the real desk
// module relative to link.js, but avoid importing board.js and cloudflare:workers.
const { publicKey, privateKey } = generateKeyPairSync('ed25519');
const hex = Buffer.from(publicKey.export({ format: 'jwk' }).x, 'base64url').toString('hex');
const url = new URL('../src/link.js', import.meta.url);
const source = (await readFile(url, 'utf8'))
  .replace(/const PUBKEY = '[0-9a-f]{64}';/, "const PUBKEY = '" + hex + "';")
  .replace("import { idOf } from './board.js';", "function idOf() { throw Error('Unexpected game lookup'); }")
  .replaceAll("from './", "from '" + new URL('./', url).href);
assert.ok(source.includes(hex), 'Expected to replace the verification key in memory');
const { interactions } = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));

// Public routing IDs match desk.js. Each signed refusal changes a single check.
const env = {
  DEGEN_GUILD: '1376703290284179476',
  DISCORD_APP_ID: '1579467892431261746',
  DISCORD_BOT_TOKEN: 'offline-placeholder',
  STATUS: { idFromName: name => name, get: () => ({ get: async () => '' }) },
  HUB: {}
};
const button = {
  type: 3,
  id: '100000000000000003',
  application_id: env.DISCORD_APP_ID,
  guild_id: env.DEGEN_GUILD,
  channel_id: '100000000000000005',
  message: { id: '100000000000000006', channel_id: '100000000000000005', author: { id: env.DISCORD_APP_ID, bot: true } },
  member: { user: { id: '100000000000000007', bot: false } },
  token: 'fixture',
  data: { component_type: 2, custom_id: 'ah:open' }
};

function request(payload, { unsigned = false, alter = false, shift = false, age = 0 } = {}) {
  const body = JSON.stringify(payload, null, 2);
  const now = Math.floor(Date.now() / 1000) - age;
  const headers = new Headers({ 'Content-Type': 'application/json' });
  if (!unsigned) {
    headers.set('X-Signature-Timestamp', String(shift ? now - 1 : now));
    headers.set('X-Signature-Ed25519', sign(null, Buffer.from(String(now) + body), privateKey).toString('hex'));
  }
  // The trailing newline leaves JSON semantics intact, but changes the signed bytes.
  return new Request('https://offline.invalid/discord/interactions', { method: 'POST', headers, body: alter ? body + '\n' : body });
}

async function ephemeral(response) {
  assert.equal(response.status, 200);
  const reply = await response.json();
  assert.equal(reply.type, 4);
  assert.equal(reply.data.flags, 64);
  assert.deepEqual(reply.data.allowed_mentions, { parse: [] });
  assert.ok(reply.data.content);
  return reply.data.content;
}

test('a signed PING works without guild information', async () => {
  const response = await interactions(request({ type: 1 }), {}, ctx);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { type: 1 });
});

test('unsigned PING and unsigned or modified desk clicks are refused', async () => {
  assert.equal((await interactions(request({ type: 1 }, { unsigned: true }), env, ctx)).status, 401);
  for (const change of [{ unsigned: true }, { alter: true }, { shift: true }]) {
    const response = await interactions(request(button, change), env, ctx);
    assert.equal(response.status, 401, JSON.stringify(change));
  }
});

test('the legacy test switch cannot dispatch unsigned desk clicks', async () => {
  const bypass = { ...env, DISCORD_API_TEST: 'offline', DISCORD_INTERACTIONS_TEST: '1' };
  const response = await interactions(request(button, { unsigned: true }), bypass, ctx);
  if (response.status !== 401) assert.equal(await ephemeral(response), 'Unknown action.');
});

test('signed ah:open refuses wrong guild, mismatched panel channel, and stale timestamp privately', async () => {
  for (const req of [
    request({ ...button, guild_id: '100000000000000004' }),
    request({ ...button, channel_id: '100000000000000008' }),
    request(button, { age: 600 })
  ]) {
    const content = await ephemeral(await interactions(req, env, ctx));
    assert.match(content, /private support is unavailable/i);
  }
});

test('signed gridlink and gridunlink still use the existing account handlers', async () => {
  const command = { type: 2, guild_id: env.DEGEN_GUILD, application_id: env.DISCORD_APP_ID, member: button.member };
  const link = { ...command, data: { name: 'gridlink', options: [{ name: 'code', type: 3, value: 'ABCDEF' }] } };
  const unlink = { ...command, data: { name: 'gridunlink' } };
  assert.match(await ephemeral(await interactions(request(link), env, ctx)), /wrong or expired/i);
  assert.match(await ephemeral(await interactions(request(unlink), env, ctx)), /no Grid Runner rider linked/i);
});

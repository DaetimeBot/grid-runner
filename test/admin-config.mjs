/* node test/admin-config.mjs. Use the real Arena methods with a failing in-memory Status store. */
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

const out = await build({
  stdin: {
    contents: "export { admCfg, adminRoute } from './admin.js'; export { Arena } from './worker.js';",
    resolveDir: fileURLToPath(new URL('../src/', import.meta.url))
  },
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  write: false,
  plugins: [
    {
      name: 'cf',
      setup(b) {
        b.onResolve({ filter: /^cloudflare:workers$/ }, () => ({ path: 'cf', namespace: 'cf' }));
        b.onLoad({ filter: /.*/, namespace: 'cf' }, () => ({ contents: 'export class DurableObject {}' }));
      }
    }
  ]
});
const { admCfg, adminRoute, Arena } = await import(
  'data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].contents).toString('base64')
);
let config = '',
  writes = 0;
const store = {
  get: async key => {
    assert.equal(key, 'admcfg');
    if (config instanceof Error) throw config;
    return config;
  },
  set: async () => {
    writes++;
  }
};
const env = { OWNER_IDS: 'd5177b09dd3971a1', STATUS: { idFromName: x => x, get: () => store } };
const room = Object.assign(Object.create(Arena.prototype), {
  env,
  ctx: {
    storage: {
      put: () => {
        writes++;
      }
    }
  }
});
const apply = () =>
  adminRoute(
    new Request('http://localhost/admin', {
      method: 'POST',
      body: JSON.stringify({ k: 'dailyowner0000000000000000', a: 'rules', w: 50 })
    }),
    env,
    true,
    {},
    () => room
  );
assert.equal((await admCfg(store)).ruleRev, '');
assert(await room.admLoad());
await room.admRules('queueRules', { w: 10 }, '');
assert.equal(room.localRules().pending.w, 10);
config = JSON.stringify({ rules: { w: 20 }, ruleRev: 'reset' });
assert(await room.admLoad(true));
assert.equal(room.winTarget(), 20);
assert.equal(room.localRules(), null);
for (const bad of [new Error('read failed'), '{', 'null', '[]', '{"ruleRev":42}']) {
  config = bad;
  const saved = room.adm,
    stamp = room.admT,
    count = writes;
  assert.equal(await room.admLoad(true), false);
  assert.equal(room.adm, saved);
  assert.equal(room.admT, stamp);
  assert.equal(room.localRules(), null, 'pre-reset queue remains inactive');
  assert.equal(room.winTarget(), 20);
  assert.equal((await apply()).status, 503);
  await assert.rejects(room.admRules('queueRules', { w: 50 }, ''));
  assert.equal(writes, count);
}
config = JSON.stringify({ ruleRev: 'reset', rules: { w: 20 } });
await room.admRules('queueRules', { w: 100 }, 'reset');
room.admT = 0;
config = new Error('read failed');
await assert.rejects(room.admRules('cancelRules', null, 'reset'));
assert.equal(room.localRules().pending.w, 100);
assert.equal(room.admT, 0);
config = JSON.stringify({ ruleRev: 'reset', rules: { w: 20 } });
assert(await room.admLoad());
assert.equal(room.localRules().pending.w, 100);
assert.equal(room.winTarget(), 20);
console.log('ok  missing config, transient read and parse failures, no bad writes or revived queues, retry and recovery');

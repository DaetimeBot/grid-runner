/* One Discord role for every linked rider (2.77.1, src/link.js): Grid Rider at any level, and riders linked under the old level ladder
   (Grid Rider, Copper 10 ... God 100, deleted from the server) move to it cleanly. 2.77.2: no Claude Slayer role any more, for riders
   who beat Claude on Hard before or after linking, or from an older page reporting a Hard win. No dev server: it bundles src/link.js with esbuild
   (a stand-in for cloudflare:workers), and gives it a stand-in store, hub and Discord API.
     node test/link-role.mjs        (from the repo folder, after npm install) */
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

let fails = 0;
const ok = (c, m, x) => { if (!c) { fails++; console.log('  FAIL', m, x !== undefined ? JSON.stringify(x) : ''); } else console.log('  ok  ', m); };
const GUILD = '1376703290284179476';

const out = await build({
  entryPoints: [fileURLToPath(new URL('../src/link.js', import.meta.url))], bundle: true, format: 'esm', platform: 'neutral', write: false, logLevel: 'silent',
  plugins: [{ name: 'cf', setup(b) { b.onResolve({ filter: /^cloudflare:workers$/ }, () => ({ path: 'cf', namespace: 'cf' })); b.onLoad({ filter: /.*/, namespace: 'cf' }, () => ({ contents: 'export class DurableObject {}' })); } }],
});
const file = join(mkdtempSync(join(tmpdir(), 'gr-linkrole-')), 'link.mjs');
writeFileSync(file, out.outputFiles[0].text);
const L = await import(pathToFileURL(file).href);

/* ---- stand-ins: the Status store, the friends hub, and Discord ---- */
const mem = new Map();
const st = { get: async (k) => mem.get(k) ?? '', set: async (k, v) => { mem.set(k, String(v)); } };
const SLAYER = 1 << 5; /* EX_SLAYER in src/hub.js: beat Claude on Hard */
const riders = { r1: { nm: 'Cook', lv: 47, ex: SLAYER }, r2: { nm: 'Est', lv: 12, ex: 0 }, r3: { nm: 'unc', lv: 5, ex: 0 }, r4: { nm: 'Newbie', lv: 64, ex: SLAYER } };
const env = {
  DISCORD_BOT_TOKEN: 'test-token', DISCORD_API_TEST: 'http://localhost:9', DISCORD_INTERACTIONS_TEST: '1', LINK_BOOST: '0',
  STATUS: { idFromName: () => 'g', get: () => st },
  HUB: { idFromName: () => 'g', get: () => ({ one: async (sql, id) => (riders[id] ? { ...riders[id] } : null), linkBoost: async () => null }) },
};
const OLD = ['r-copper', 'r-silver', 'r-gold', 'r-plat', 'r-dia', 'r-god'];
let roles = [{ id: 'r-rider', name: 'Grid Rider' }, { id: 'r-member', name: 'Member' }, { id: 'r-degen', name: 'Live Degen' }, { id: 'r-slayer', name: '🧠 Claude Slayer' }]; /* the server after the six rank roles went */
const calls = [];
globalThis.fetch = async (url, o = {}) => {
  url = String(url);
  const m = o.method || 'GET';
  calls.push({ m, url, body: o.body });
  if (/\/roles$/.test(url) && m === 'GET') return Response.json(roles);
  if (/\/roles$/.test(url) && m === 'POST') { const j = JSON.parse(o.body); const r = { id: 'r-new-' + roles.length, name: j.name }; roles.push(r); return Response.json(r); }
  const mr = url.match(/\/members\/(\w+)\/roles\/([\w-]+)$/);
  if (mr) return new Response(null, { status: OLD.includes(mr[2]) || !roles.some((r) => r.id === mr[2]) ? 404 : 204 }); /* Discord: Unknown Role */
  return Response.json([]);
};
const roleCalls = () => calls.filter((c) => /\/members\//.test(c.url)).map((c) => c.m + ' ' + c.url.split('/members/')[1]);
const say = async (data, member) => {
  const body = JSON.stringify({ type: 2, guild_id: GUILD, member: { user: { id: member, username: member } }, data });
  const r = await L.interactions(new Request('http://localhost/discord/interactions', { method: 'POST', body }), env);
  return ((await r.json()).data || {}).content || '';
};

console.log('== one role');
ok(L.TIERS.length === 1 && L.TIERS[0][1] === 'Grid Rider', 'TIERS is just Grid Rider', L.TIERS);
ok([1, 9, 10, 25, 47, 99, 100].every((lv) => L.tierOf(lv) === 0), 'every level gets tier 0');

console.log('== riders linked under the old ladder (the live state before 2.77.1)');
mem.set('dlroles', JSON.stringify(['r-rider', ...OLD]));
mem.set('dlinks', JSON.stringify({ r1: { d: 'm1', t: 3, n: 'Cook' }, r2: { d: 'm2', t: 1, n: 'Est x 99' }, r3: { d: 'm3', t: 0, n: 'unc' } }));
await L.linkTick(env);
const cmd = calls.find((c) => c.m === 'PUT' && /\/commands$/.test(c.url));
ok(cmd && /Grid Rider role/.test(cmd.body) && !/level role/.test(cmd.body), 'the 2-hour check registers the commands with the new text', cmd && cmd.body);
ok(calls.filter((c) => c.m === 'GET' && /\/roles$/.test(c.url)).length === 1 && mem.get('dlroles') === '["r-rider"]', 'the remembered seven role ids are read again: just Grid Rider now', mem.get('dlroles'));
const rc = roleCalls();
ok(rc.includes('PUT m1/roles/r-rider') && rc.includes('PUT m2/roles/r-rider'), 'Cook (was Gold) and Est (was Copper) get Grid Rider, which they already have', rc);
ok(!rc.some((x) => / m3\//.test(x)), 'unc (already on Grid Rider) is left alone', rc);
ok(!rc.some((x) => OLD.some((o) => x.endsWith('/' + o))) && !rc.some((x) => x.startsWith('DELETE')), 'nothing tries to give or take the deleted roles', rc);
const links = JSON.parse(mem.get('dlinks'));
ok(!rc.some((x) => x.endsWith('/r-slayer')) && !calls.some((c) => c.m === 'POST'), 'Cook beat Claude on Hard, and the check gives no Claude Slayer and makes no role (2.77.2)', rc);
ok(['r1', 'r2', 'r3'].every((k) => links[k].t === 0) && links.r2.n === 'Est x 99' && links.r1.d === 'm1', 'every stored link is on tier 0, names and members kept', links);

calls.length = 0;
await L.linkTick(env);
ok(!calls.some((c) => /\/members\/|\/roles$/.test(c.url)), 'the next check has nothing to do', calls.map((c) => c.m + ' ' + c.url));

console.log('== linking and unlinking');
mem.set('dlc:ABCDEF', JSON.stringify({ id: 'r4', t: Date.now() }));
calls.length = 0;
let msg = await say({ name: 'gridlink', options: [{ name: 'code', value: 'ABCDEF' }] }, 'm4');
ok(/^Linked to \*\*Newbie\*\*, level 64\. You now have \*\*Grid Rider\*\*\.$/.test(msg), 'a level 64 rider who beat Hard links and gets Grid Rider; the reply has no ladder and no Claude Slayer', msg);
ok(roleCalls().join() === 'PUT m4/roles/r-rider', 'only Grid Rider is put on them', roleCalls());
ok(JSON.parse(mem.get('dlinks')).r4.t === 0, 'their link is stored on tier 0');
calls.length = 0;
const k4 = 'abcdefghijklmnopqrstuvwx12';
const sl = await (await L.dlinkRoute(new Request('http://localhost/dlink', { method: 'POST', body: JSON.stringify({ a: 'slayer', k: k4 }) }), env, () => true, new URL('http://localhost/dlink'))).json();
ok(sl.off === 1 && !calls.some((c) => /roles/.test(c.url)), 'a Hard win reported by a page from before 2.77.2 gives nothing and makes no role', [sl, calls]);
calls.length = 0;
msg = await say({ name: 'gridunlink' }, 'm1');
ok(/Grid Rider role is gone/.test(msg) && !/level role/.test(msg), 'unlinking says the Grid Rider role is gone', msg);
ok(roleCalls().join() === 'DELETE m1/roles/r-rider' && !JSON.parse(mem.get('dlinks')).r1, 'and takes only Grid Rider off', roleCalls());

console.log('== setup (stand-in Discord only)');
calls.length = 0;
let res = await (await L.setupNow(env)).json();
ok(Array.isArray(res.made) && res.made.length === 0 && !calls.some((c) => c.m === 'POST'), 'setup makes no roles: the six rank roles stay gone', res);
roles = roles.filter((r) => r.id !== 'r-rider');
calls.length = 0;
res = await (await L.setupNow(env)).json();
const made = calls.filter((c) => c.m === 'POST' && /\/roles$/.test(c.url)).map((c) => JSON.parse(c.body));
ok(res.made.join() === 'Grid Rider' && made.length === 1 && made[0].color === 0x19e6ff, 'with Grid Rider missing, setup makes only Grid Rider, in its cyan', res);

console.log(fails ? `FAILED ${fails}` : 'ALL OK');
process.exit(fails ? 1 : 0);

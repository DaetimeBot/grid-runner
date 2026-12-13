/* The Discord link bonus (2.45): linking gives +10 levels, once per rider and once per Discord member, and riders who linked before the
   bonus existed get it too. Since 2.77.1 every linked rider gets the one role Grid Rider, whatever their level (test/link-role.mjs covers
   links stored under the old level ladder). This test starts its own dev servers (port 8793, a fresh state folder) and a stand-in for Discord (port 8792):
   first with LINK_BOOST:0 (riders link the old way), then again on the same state with the bonus on, as the update does on the live site.
     node test/link-boost.mjs          (Node 22, from the repo folder; takes about a minute) */
import http from 'node:http';
import { spawn, execSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PORT = 8793, BASE = `http://localhost:${PORT}`, GUILD = '1376703290284179476';
let fails = 0;
const ok = (c, m, x) => { if (!c) { fails++; console.log('  FAIL', m, x !== undefined ? JSON.stringify(x) : ''); } else console.log('  ok  ', m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rnd = (n) => Array.from({ length: n }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join('');
const need = (l) => 120 + 30 * l;
const xpAt = (lv) => { let x = 0; for (let l = 1; l < lv; l++) x += need(l); return x; };

/* ---- a stand-in for Discord: the webhook and the bot API for roles ---- */
const puts = [];
const roles = [{ id: 'r-rider', name: 'Grid Rider' }, { id: 'r-other', name: 'Members' }];
const srv = http.createServer((req, res) => {
  let b = '';
  req.on('data', (c) => (b += c));
  req.on('end', () => {
    const json = (o) => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
    if (req.url.startsWith('/hook')) { res.writeHead(204); res.end(); return; }
    if (req.method === 'GET' && /\/guilds\/\d+\/roles$/.test(req.url)) return json(roles);
    const m = req.url.match(/\/guilds\/\d+\/members\/(\w+)\/roles\/([\w-]+)$/);
    if (m && (req.method === 'PUT' || req.method === 'DELETE')) { puts.push({ m: req.method, member: m[1], role: m[2] }); res.writeHead(204); res.end(); return; }
    json([]);
  });
});
await new Promise((r) => srv.listen(8792, r));

/* ---- the dev server, started twice on the same state ---- */
const state = mkdtempSync(join(tmpdir(), 'gr-boost-'));
let wr = null;
async function start(boost) {
  const vars = { DISCORD_TEST_URL: 'http://localhost:8792/hook', DISCORD_API_TEST: 'http://localhost:8792', DISCORD_INTERACTIONS_TEST: 1, DISCORD_BOT_TOKEN: 'test-token', HUB_GAP_MS: 300, ACCT_OFF: 1, LINK_BOOST: boost ? 1 : 0 };
  const args = ['wrangler', 'dev', '--port', String(PORT), '--test-scheduled', '--persist-to', state, ...Object.entries(vars).flatMap(([k, v]) => ['--var', `${k}:${v}`])];
  wr = spawn('npx', args, { shell: process.platform === 'win32', stdio: 'ignore' });
  for (let i = 0; i < 120; i++) { try { if ((await fetch(BASE + '/build.json')).ok) return; } catch (e) {} await sleep(500); }
  throw new Error('the dev server did not start');
}
async function stop() {
  if (!wr) return;
  try { if (process.platform === 'win32') execSync(`taskkill /pid ${wr.pid} /T /F`, { stdio: 'ignore' }); else wr.kill('SIGTERM'); } catch (e) {}
  wr = null;
  for (let i = 0; i < 40; i++) { try { await fetch(BASE + '/build.json'); await sleep(250); } catch (e) { return; } }
}

const post = async (path, body) => (await fetch(BASE + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json();
const fr = async (k, xp, nm = 'Tester') => { const j = await post('/fr', { k, a: 'hb', nm, xp, c: 0x19e6ff, room: '' }); await sleep(350); return j.me; };
const me = async (k) => (await post('/fr', { k, a: 'hb', nm: 'Tester', xp: 0, c: 0x19e6ff, room: '' })).me;
async function link(k, member) {
  const j = await post('/dlink', { a: 'code', k });
  const i = { type: 2, guild_id: GUILD, member: { user: { id: member, username: member } }, data: { name: 'gridlink', options: [{ name: 'code', value: j.code }] } };
  const rr = await post('/discord/interactions', i);
  return (rr.data && rr.data.content) || '';
}
const unlink = async (member) => post('/discord/interactions', { type: 2, guild_id: GUILD, member: { user: { id: member, username: member } }, data: { name: 'gridunlink' } });
const linkState = (k) => post('/dlink', { a: 'state', k });

try {
  console.log('== before the update: riders link with no bonus');
  await start(false);
  const A = rnd(32), B = rnd(32);
  await fr(A, 500, 'EarlyA'); await fr(B, 500, 'EarlyB');
  let msg = await link(A, 'm1');
  ok(/Linked to/.test(msg) && !/bonus/.test(msg), 'A links with no bonus', msg);
  await link(B, 'm2');
  ok((await me(A)).lv === 3 && (await me(B)).lv === 3, 'both stay at level 3');
  await stop();

  console.log('== after the update: riders who were already linked get +10 levels');
  await start(true);
  const s1 = await linkState(A);
  ok(s1.linked && Array.isArray(s1.bst) && s1.bst[0] === 3 && s1.bst[1] === 13, 'A opens the game: the link state brings the bonus, level 3 to 13', s1);
  const a = await me(A);
  ok(a.lv === 13 && a.xp === 500 + (xpAt(13) - xpAt(3)), 'and the hub has A at level 13, keeping the progress into level 3', a);
  ok(!(await linkState(A)).bst, 'the game is told only once');
  await fr(A, 520, 'EarlyA');
  ok((await me(A)).lv === 13, 'an older XP figure sent by the game later does not take it away');
  await post('/dlink', { a: 'state', k: A }); /* nothing more */
  ok((await me(A)).lv === 13, 'asking again gives nothing more');

  puts.length = 0;
  await fetch(BASE + '/__scheduled?cron=0+*/2+*+*+*');
  for (let i = 0; i < 60 && (await me(B)).lv !== 13; i++) await sleep(150);
  ok((await me(B)).lv === 13, 'B, who has not opened the game, gets it from the 2-hour check');
  await sleep(1500); /* the role step comes right after the bonus in the same check */
  ok(!puts.some((x) => x.member === 'm2'), 'and the same check leaves their role alone: Grid Rider at any level (2.77.1)', puts);
  const s2 = await linkState(B);
  ok(Array.isArray(s2.bst) && s2.bst[1] === 13, 'B sees the bonus the next time the game opens', s2);

  console.log('== new links');
  const C = rnd(32), D = rnd(32);
  await fr(C, 0, 'NewC'); await fr(D, 0, 'NewD');
  msg = await link(C, 'm3');
  ok(/Linking bonus: \*\*\+10 levels\*\* \(1 → 11\)/.test(msg) && /You now have \*\*Grid Rider\*\*\./.test(msg), 'a new link says +10 levels and gives Grid Rider', msg);
  ok(!/Copper|Silver|God|moves up|as you level/.test(msg), 'and no longer lists a level ladder', msg);
  ok(puts.some((x) => x.m === 'PUT' && x.member === 'm3' && x.role === 'r-rider') && !puts.some((x) => x.role === 'r-other'), 'the bot put Grid Rider on them and touched no other role', puts);
  ok((await me(C)).lv === 11, 'C is level 11');
  ok((await linkState(C)).bst, 'the game shows it too');
  await unlink('m3');
  msg = await link(D, 'm3');
  ok(/Linked to/.test(msg) && !/bonus/.test(msg) && (await me(D)).lv === 1, 'the same Discord member linking another rider gets no second bonus', msg);
  await sleep(5200); /* a rider can ask for a new link code every 5 seconds */
  msg = await link(C, 'm4');
  ok(/Linked to/.test(msg) && !/bonus/.test(msg) && (await me(C)).lv === 11, 'a rider who had it gets nothing more from another Discord member', msg);
} catch (e) {
  fails++;
  console.log('  CRASH', String(e && e.stack || e));
} finally {
  await stop();
  srv.close();
}
console.log(fails ? `FAILED ${fails}` : 'ALL OK');
process.exit(fails ? 1 : 0);

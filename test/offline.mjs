/* Offline play (2.57): challenges finished on an earlier day or last week can still be claimed, and Public Arena rounds won without a
   connection are paid later, but no faster than a real rider could win them. 2.78.1: both are counted per Discord member, so a second
   rider linked to the same member is not paid a challenge again, and an older win kept by that rider is still paid. Against a dev server
   and a stand-in for Discord and UnbelievaBoat on 8791:
     npx wrangler dev --port 8796 --var DISCORD_TEST_URL:http://localhost:8791/hook --var DISCORD_API_TEST:http://localhost:8791 \
       --var DISCORD_INTERACTIONS_TEST:1 --var DISCORD_BOT_TOKEN:test-token --var UNB_TOKEN:test-unb --var HUB_GAP_MS:300 --var ACCT_OFF:1
     BASE=http://localhost:8796 node test/offline.mjs
   Needs Node 22. */
import http from 'node:http';

const BASE = process.env.BASE || 'http://localhost:8796';
let fails = 0;
const ok = (c, m, x) => { if (!c) { fails++; console.log('  FAIL', m, x !== undefined ? JSON.stringify(x) : ''); } else console.log('  ok  ', m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rnd = (n) => Array.from({ length: n }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join('');
const GUILD = '1376703290284179476';
const DAY = 86400000, MIN = 60000;

const pays = [];
let payStatus = 200;
const srv = http.createServer((req, res) => {
  let b = '';
  req.on('data', (c) => (b += c));
  req.on('end', () => {
    let j; try { j = JSON.parse(b); } catch (e) { j = {}; }
    const json = (o, c = 200) => { res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
    let m;
    if ((m = req.url.match(/^\/unb\/guilds\/\d+\/users\/(\w+)$/)) && req.method === 'PATCH') { if (payStatus !== 200) return json({}, payStatus); pays.push({ member: m[1], ...j }); return json({ cash: j.cash }); }
    if (req.method === 'GET' && /\/guilds\/\d+\/roles$/.test(req.url)) return json([{ id: 'r1', name: 'Grid Rider' }]);
    if (req.method === 'GET' && /\/guilds\/\d+\/channels$/.test(req.url)) return json([{ id: 'c-gen', type: 0, name: 'general' }]);
    if (req.method === 'POST' && /\/messages$/.test(req.url)) return json({ id: '1' });
    res.writeHead(204); res.end();
  });
});
await new Promise((r) => srv.listen(8791, r));

const post = async (path, o) => { const r = await fetch(BASE + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o) }); return { status: r.status, j: await r.json().catch(() => null) }; };
const hb = (k, nm) => post('/fr', { k, a: 'hb', nm, xp: 300, c: 0, room: '', hide: 0 });
async function link(k, member) {
  const c = (await post('/dlink', { a: 'code', k })).j;
  const i = { type: 2, guild_id: GUILD, member: { user: { id: member, username: member } }, data: { name: 'gridlink', options: [{ name: 'code', value: c.code }] } };
  return (await post('/discord/interactions', i)).j;
}
const chal = async (o) => { await sleep(3100); return post('/chal', o); }; /* the server takes one claim per rider every 3 seconds */
const ago = (day, n) => new Date(Date.parse(day + 'T00:00:00Z') - n * DAY).toISOString().slice(0, 10);

const K = rnd(32), M = 'm' + rnd(10);
await hb(K, 'Offliner');
await sleep(400);

console.log('== the list says which challenges ran on the days around today');
let r = await post('/chal', { a: 'list', k: K });
const L = r.j;
ok(L && L.ad && Object.keys(L.ad).length === 15, 'the challenges of 7 days back to 7 days ahead', L && Object.keys(L.ad || {}));
ok(L.ad[L.day] && L.ad[L.day].join() === L.daily.map((c) => c.id).join(), "today's entry is today's list");
ok(L.aw && L.aw[L.week] && L.aw[L.week].join() === L.weekly.map((c) => c.id).join() && L.aw[ago(L.week, 7)], 'and the weeks around, last week included');
ok(Array.isArray(L.pool) && L.pool.length >= 12 && L.pool.every((c) => c.id && c.t && c.n && c.r && c.txt), 'with the whole pool of challenges');
ok(JSON.stringify(L).length < 6000, 'and it stays small', JSON.stringify(L).length);

console.log('== claiming a challenge finished on an earlier day');
const y = ago(L.day, 1), yId = L.ad[y][0], yCh = L.pool.find((c) => c.id === yId);
r = await chal({ a: 'claim', k: K, id: yId, v: yCh.n, p: y });
ok(r.j && r.j.e === 'link', 'not linked: nothing is paid', r.j);
await link(K, M);
r = await chal({ a: 'claim', k: K, id: yId, v: yCh.n - 1, p: y });
ok(r.j && r.j.e === 'goal', 'not finished: not paid', r.j);
r = await chal({ a: 'claim', k: K, id: yId, v: yCh.n, p: y });
ok(r.j && r.j.ok && r.j.coins === yCh.r, "yesterday's challenge pays its coins", r.j);
ok(pays.length === 1 && pays[0].member === M && pays[0].cash === yCh.r, 'to the linked member', pays);
r = await chal({ a: 'claim', k: K, id: yId, v: yCh.n, p: y });
ok(r.j && r.j.e === 'done', 'only once', r.j);
const notY = L.pool.find((c) => c.id.startsWith('d-') && !L.ad[y].includes(c.id));
r = await chal({ a: 'claim', k: K, id: notY.id, v: notY.n, p: y });
ok(r.j && r.j.e === 'old', 'a challenge that did not run that day is refused', r.j);
const d7 = ago(L.day, 7), d7Id = L.ad[d7][0], d7Ch = L.pool.find((c) => c.id === d7Id);
r = await chal({ a: 'claim', k: K, id: d7Id, v: d7Ch.n, p: d7 });
ok(r.j && r.j.ok, '7 days back is still paid', r.j);
r = await chal({ a: 'claim', k: K, id: d7Id, v: d7Ch.n, p: ago(L.day, 8) });
ok(r.j && r.j.e === 'old', '8 days back is too old', r.j);
const tm = ago(L.day, -1);
r = await chal({ a: 'claim', k: K, id: L.ad[tm][0], v: 99999, p: tm });
ok(r.j && r.j.e === 'old', 'tomorrow cannot be claimed yet', r.j);
r = await chal({ a: 'claim', k: K, id: yId, v: yCh.n, p: 'nonsense' });
ok(r.j && r.j.e === 'old', 'a made-up day is refused', r.j);
const lw = ago(L.week, 7), lwId = L.aw[lw][0], lwCh = L.pool.find((c) => c.id === lwId);
r = await chal({ a: 'claim', k: K, id: lwId, v: lwCh.n, p: lw });
ok(r.j && r.j.ok && r.j.coins === lwCh.r, "last week's challenge pays", r.j);
const w2 = ago(L.week, 14);
r = await chal({ a: 'claim', k: K, id: lwId, v: lwCh.n, p: w2 });
ok(r.j && r.j.e === 'old', 'two weeks back is too old', r.j);
const today = L.daily[0];
r = await chal({ a: 'claim', k: K, id: today.id, v: today.n });
ok(r.j && r.j.ok, "today's claims work as before, without a day", r.j);
r = await chal({ a: 'claim', k: K, id: today.id, v: today.n, p: L.day });
ok(r.j && r.j.e === 'done', 'and naming today finds the same claim', r.j);

console.log('== rounds won offline');
const now = Date.now(), before = pays.length;
const K2 = rnd(32);
await hb(K2, 'NoLink');
r = await chal({ a: 'orw', k: K2, ts: [now - 30 * MIN] });
ok(r.j && r.j.e === 'link', 'not linked: nothing is paid', r.j);
r = await chal({ a: 'orw', k: K, ts: [now - 60 * MIN, now - 59 * MIN, now - 50 * MIN, now - 40 * MIN] });
ok(r.j && r.j.ok && r.j.n === 3 && r.j.coins === 1500, 'three wins paid; the one a minute after another is not', r.j);
ok(pays.length === before + 1 && pays.at(-1).cash === 1500 && /3 Public Arena matches while offline/.test(pays.at(-1).reason), 'in one payment', pays.at(-1));
r = await chal({ a: 'orw', k: K, ts: [now - 60 * MIN, now - 50 * MIN, now - 41 * MIN] });
ok(r.j && r.j.ok && r.j.n === 0 && r.j.coins === 0 && r.j.dup === 2, 'the same wins again pay nothing (and are counted as paid before), nor one a minute from a paid one', r.j);
r = await chal({ a: 'orw', k: K, ts: [now - 45 * MIN] });
ok(r.j && r.j.ok && r.j.n === 1 && r.j.coins === 500, 'an older win more than 2 minutes from every paid one is paid (2.78.1)', r.j);
r = await chal({ a: 'orw', k: K, ts: [now - 8 * DAY, now + 10 * MIN, 'x'] });
ok(r.j && r.j.ok && r.j.n === 0, 'wins older than 7 days, in the future or not times are ignored', r.j);
payStatus = 500;
r = await chal({ a: 'orw', k: K, ts: [now - 30 * MIN] });
ok(r.j && r.j.e === 'pay', 'the casino bot does not answer: not paid', r.j);
payStatus = 200;
r = await chal({ a: 'orw', k: K, ts: [now - 30 * MIN] });
ok(r.j && r.j.ok && r.j.n === 1 && r.j.coins === 500, 'so the next try still pays it', r.j);
r = await post('/chal', { a: 'orw', k: K, ts: [now - 20 * MIN] });
ok(r.j && r.j.e === 'slow', 'claims a second apart are refused', r.j);
const K3 = rnd(32), M3 = 'm' + rnd(10);
await hb(K3, 'Grinder');
await sleep(400);
await link(K3, M3);
const day3 = Date.parse(ago(L.day, 3) + 'T12:00:00Z') + 9 * 3600000, at = (i) => day3 + i * 3 * MIN;
r = await chal({ a: 'orw', k: K3, ts: Array.from({ length: 21 }, (_, i) => at(i)) });
ok(r.j && r.j.ok && r.j.n === 20, 'at most 20 a claim', r.j);
let paid = r.j.n;
for (let b = 1; b < 3; b++) {
  r = await chal({ a: 'orw', k: K3, ts: Array.from({ length: 20 }, (_, i) => at(b * 20 + i)) });
  paid += (r.j && r.j.n) || 0;
}
ok(paid === 40, 'at most 40 paid for one day', paid);
r = await chal({ a: 'orw', k: K3, ts: [now - 30 * MIN] });
ok(r.j && r.j.n === 1, 'and the next day pays again', r.j);

console.log('== one Discord member, two riders (2.78.1)');
const K4 = rnd(32);
await hb(K4, 'Second');
await sleep(400);
await link(K4, M); /* /gridlink moves the member's link from K to K4 */
r = await chal({ a: 'orw', k: K4, ts: [now - 180 * MIN] });
ok(r.j && r.j.ok && r.j.n === 1, "a win kept by the member's other rider, older than the ones already paid, is paid", r.j);
r = await chal({ a: 'orw', k: K4, ts: [now - 29 * MIN, now - 180 * MIN] });
ok(r.j && r.j.ok && r.j.n === 0 && r.j.dup === 1, 'but not one a minute from a win paid through the first rider, nor the same win twice', r.j);
const K5 = rnd(32);
await hb(K5, 'Third');
await sleep(400);
await link(K5, M3);
r = await chal({ a: 'orw', k: K5, ts: [at(50)] });
ok(r.j && r.j.ok && r.j.n === 0, "a day's 40 count for the Discord member, not the rider", r.j);
r = await chal({ a: 'claim', k: K4, id: today.id, v: today.n });
ok(r.j && r.j.e === 'done', 'a challenge the member was paid through another rider is not paid again', r.j);
r = await chal({ a: 'claim', k: K4, id: yId, v: yCh.n, p: y });
ok(r.j && r.j.e === 'done', 'nor one from an earlier day', r.j);
r = await post('/chal', { a: 'list', k: K4 });
ok(r.j && r.j.claimed.includes(today.id), 'and the list shows it as claimed for the new rider', r.j && r.j.claimed);
const t2 = L.daily[1], nPay = pays.length;
payStatus = 500;
r = await chal({ a: 'claim', k: K4, id: t2.id, v: t2.n });
ok(r.j && r.j.e === 'pay', 'the casino bot does not answer: not paid', r.j);
payStatus = 200;
r = await chal({ a: 'claim', k: K4, id: t2.id, v: t2.n });
ok(r.j && r.j.ok && r.j.coins === t2.r && pays.length === nPay + 1 && pays.at(-1).member === M, 'so the next try still pays it, to the member', r.j);
await link(K, M); /* and back to the first rider */
r = await chal({ a: 'claim', k: K, id: t2.id, v: t2.n });
ok(r.j && r.j.e === 'done', 'which the first rider then cannot claim again', r.j);
r = await chal({ a: 'claim', k: K5, id: today.id, v: today.n });
ok(r.j && r.j.ok && pays.at(-1).member === M3, 'another Discord member is still paid for the same challenge', r.j);

srv.close();
console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
process.exit(fails ? 1 : 0);

/* The Daily Tournament (2.72): made by the server, announced with @everyone, hosted by the owner or the first rider who signed up, nobody can
   cancel it, and the casino coins are paid only to riders the lobby's arena really saw. Against a dev server and a stand-in for Discord and
   UnbelievaBoat on 8792:
     npx wrangler dev --port 8797 --var DISCORD_TEST_URL:http://localhost:8792/hook --var DISCORD_API_TEST:http://localhost:8792 \
       --var DISCORD_INTERACTIONS_TEST:1 --var DISCORD_BOT_TOKEN:test-token --var UNB_TOKEN:test-unb --var HUB_GAP_MS:300 --var ACCT_OFF:1 \
       --var DAILY_IN_MS:300000 --var DAILY_HOST:d5177b09dd3971a1
     BASE=http://localhost:8797 node test/daily.mjs
   Use a fresh local state (delete .wrangler/state first). Needs Node 22 (WebSocket). DAILY_HOST is the rider id of the key OWNER below.
   Also checks the 6 PM Alaska times (src/daytime.js), daylight saving days included. */
import http from 'node:http';
import { nextDaily } from '../src/daytime.js';

const BASE = process.env.BASE || 'http://localhost:8797';
const WS = BASE.replace(/^http/, 'ws') + '/ws';
let fails = 0;
const ok = (c, m, x) => { if (!c) { fails++; console.log('  FAIL', m, x !== undefined ? JSON.stringify(x) : ''); } else console.log('  ok  ', m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rnd = (n) => Array.from({ length: n }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join('');
const GUILD = '1376703290284179476';

console.log('== 6 PM in Alaska, all year');
for (const [t, want, why] of [
  ['2026-12-12T10:00:00Z', '2026-12-13T03:00:00.000Z', 'winter: 6 PM AKST is 03:00 UTC'],
  ['2026-12-13T03:00:00Z', '2026-12-14T03:00:00.000Z', 'at the start time, the next one is tomorrow'],
  ['2027-07-01T12:00:00Z', '2027-07-02T02:00:00.000Z', 'summer: 6 PM AKDT is 02:00 UTC'],
  ['2027-03-14T12:00:00Z', '2027-03-15T02:00:00.000Z', 'the day the clocks go forward'],
  ['2027-11-07T12:00:00Z', '2027-11-08T03:00:00.000Z', 'the day the clocks go back'],
]) ok(new Date(nextDaily(Date.parse(t))).toISOString() === want, why);

/* the stand-in: Discord (channels, bot posts, the webhook) and the casino */
const posts = [], patches = [];
const srv = http.createServer((req, res) => {
  let b = '';
  req.on('data', (c) => (b += c));
  req.on('end', () => {
    let j; try { j = JSON.parse(b); } catch (e) { j = {}; }
    const json = (o, c = 200) => { res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
    const m = req.url.match(/^\/unb\/guilds\/(\d+)\/users\/(\w+)$/);
    if (m && req.method === 'PATCH') { patches.push({ member: m[2], ...j }); return json({ user_id: m[2], cash: j.cash || 0, bank: 0, total: j.cash || 0 }); }
    if (m) return json({ user_id: m[2], cash: 0, bank: 0, total: 0 });
    if (req.method === 'GET' && /\/guilds\/\d+\/roles$/.test(req.url)) return json([{ id: 'r1', name: 'Grid Rider' }]);
    if (req.method === 'GET' && /\/guilds\/\d+\/channels$/.test(req.url)) return json([{ id: 'c-up', type: 0, name: 'gr-updates' }, { id: 'c-tour', type: 0, name: 'gr-tournaments' }]);
    const pm = req.url.match(/^\/channels\/([\w-]+)\/messages$/);
    if (pm && req.method === 'POST') { posts.push({ ch: pm[1], ...j }); return json({ id: String(posts.length) }); }
    if (req.url.startsWith('/hook')) { posts.push({ ch: 'hook', ...j }); res.writeHead(204); return res.end(); }
    res.writeHead(204); res.end();
  });
});
await new Promise((r) => srv.listen(8792, r));

const post = async (path, o) => { const r = await fetch(BASE + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o) }); return { status: r.status, j: await r.json().catch(() => null) }; };
async function link(k, member) {
  const c = (await post('/dlink', { a: 'code', k })).j;
  const i = { type: 2, guild_id: GUILD, member: { user: { id: member, username: member } }, data: { name: 'gridlink', options: [{ name: 'code', value: c.code }] } };
  return (await post('/discord/interactions', i)).j;
}
/* /tsched takes one request every 1.5 s from a rider */
const last = {};
async function ts(k, n, o) {
  const w = 1600 - (Date.now() - (last[k] || 0));
  if (w > 0) await sleep(w);
  last[k] = Date.now();
  return post('/tsched', { k, n, ...o });
}

const OWNER = 'dailyowner0000000000000000';
const R = { A: { k: OWNER, n: 'Owner', m: '900000000000000001' }, B: { k: rnd(26), n: 'Bee', m: '900000000000000002' }, C: { k: rnd(26), n: 'Cee', m: '900000000000000003' }, E: { k: rnd(26), n: 'Eve', m: '900000000000000005' }, X: { k: rnd(26), n: 'Xan', m: '900000000000000009' } };
for (const r of Object.values(R)) { r.u = 'u' + rnd(12); await post('/fr', { k: r.k, a: 'hb', nm: r.n, xp: 300, c: 0, room: '', hide: 0 }); }

console.log('== the server makes the daily');
let L = (await ts(R.B.k, R.B.n, { a: 'list' })).j;
let D = L && L.list.find((x) => x.d);
ok(!!D, 'a daily is on the list', L);
ok(D && /^Daily Tournament/.test(D.t) && D.hn === '' && D.n === 0, 'titled, no host and nobody signed up yet', D);
ok(D && D.at - Date.now() > 4 * 60000 && D.at - Date.now() < 6 * 60000, 'starts when DAILY_IN_MS says', D && D.at - Date.now());
const L2 = (await ts(R.C.k, R.C.n, { a: 'list' })).j;
ok(L2.list.filter((x) => x.d).length === 1, 'asking again makes no second one');
await sleep(500);
const ann = posts.find((p) => /Daily Tournament/.test(p.content || ''));
ok(ann && ann.ch === 'c-tour', 'announced in #gr-tournaments', ann && ann.ch);
ok(ann && /^@everyone /.test(ann.content) && ann.allowed_mentions && ann.allowed_mentions.parse.includes('everyone'), 'the announcement pings @everyone', ann);
ok(ann && /10,000/.test(ann.content) && /2,500/.test(ann.content), 'it names the prize', ann && ann.content);

console.log('== signing up and the host');
ok((await ts(R.B.k, R.B.n, { a: 'join', id: D.id })).j.e === 'discord', 'not linked: cannot sign up');
for (const r of Object.values(R)) await link(r.k, r.m);
ok((await ts(R.B.k, R.B.n, { a: 'join', id: D.id })).j.ok, 'Bee signs up');
D = (await ts(R.B.k, R.B.n, { a: 'list' })).j.list.find((x) => x.d);
ok(D.host && D.hn === 'Bee', 'the first rider hosts', D);
ok((await ts(R.C.k, R.C.n, { a: 'join', id: D.id })).j.ok, 'Cee signs up');
ok((await ts(R.A.k, R.A.n, { a: 'join', id: D.id })).j.ok, 'the owner signs up');
D = (await ts(R.A.k, R.A.n, { a: 'list' })).j.list.find((x) => x.d);
ok(D.host && D.hn === 'Owner', 'the owner takes over as host', D);
ok((await ts(R.A.k, R.A.n, { a: 'cancel', id: D.id })).j.e === 'daily', 'nobody can cancel it');
ok((await ts(R.A.k, R.A.n, { a: 'leave', id: D.id })).j.ok, 'the host can leave it');
D = (await ts(R.B.k, R.B.n, { a: 'list' })).j.list.find((x) => x.d);
ok(D.host && D.hn === 'Bee' && D.n === 2, 'then the first rider hosts again', D);
ok((await ts(R.A.k, R.A.n, { a: 'join', id: D.id })).j.ok, 'the owner signs up again');
ok((await ts(R.E.k, R.E.n, { a: 'join', id: D.id })).j.ok, 'Eve signs up (she will only watch)');
ok((await ts(R.A.k, R.A.n, { a: 'open', id: D.id })).j.ok, 'the owner opens the lobby');

console.log('== the tournament in the lobby');
const code = D.id.toLowerCase();
function conn(r) {
  return new Promise((res, rej) => {
    const ws = new WebSocket(WS + '?r=lb-' + code);
    const c = { ws, tok: '' };
    ws.onopen = () => ws.send(JSON.stringify({ t: 'h', u: r.u, p: { nm: r.n } }));
    ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.t === 'w') { c.tok = m.tok; res(c); } };
    ws.onerror = rej;
    setTimeout(() => rej(new Error('no hello')), 8000);
  });
}
const cA = await conn(R.A), cB = await conn(R.B), cC = await conn(R.C), cE = await conn(R.E);
ok(/^[a-f0-9]{16,64}$/.test(cA.tok) && cA.tok !== cB.tok, 'every lobby connection gets its own secret');
const roster = [R.A.u, R.B.u, R.C.u];
const pres = (d) => cA.ws.send(JSON.stringify({ t: 'p', d }));
pres({ tn: [1, 1, 1, 10, 0], tr: roster, te: [], tz: [] });
await sleep(800);
const claim = (r, tok) => ts(r.k, r.n, { a: 'dclaim', id: D.id, tok });
ok((await claim(R.C, cC.tok)).j.e === 'wait', 'before the final: nothing to claim yet');
pres({ tn: [3, 3, 2, 10, 0], tr: roster, te: [R.C.u, R.A.u], tw: R.B.u, tz: [R.B.u, 10, 'Bee', R.A.u, 7, 'Owner'] });
await sleep(1200);
/* a second tournament in the same lobby changes nothing */
pres({ tn: [3, 3, 3, 10, 0], tr: [R.A.u, R.E.u], te: [R.E.u], tw: R.A.u, tz: [R.A.u, 10, 'Owner', R.E.u, 1, 'Eve'] });
await sleep(800);

console.log('== the coins');
let r = await claim(R.B, cB.tok);
ok(r.j.ok && r.j.coins === 10000 && r.j.win === 1, 'the champion gets 10,000', r.j);
r = await claim(R.A, cA.tok);
ok(r.j.ok && r.j.coins === 2500 && r.j.win === 0, 'another rider gets 2,500 (the later fake final did not make the owner champion)', r.j);
r = await claim(R.C, cC.tok);
ok(r.j.ok && r.j.coins === 2500, 'an eliminated rider gets 2,500 too', r.j);
ok((await claim(R.C, cC.tok)).j.e === 'done', 'paid only once');
ok((await claim(R.E, cE.tok)).j.e === 'notyou', 'a rider who only watched (not in the roster) gets nothing');
ok((await claim(R.E, 'ab'.repeat(12))).j.e === 'notyou', 'a made-up secret gets nothing');
ok((await claim(R.X, cB.tok)).j.e === 'notin', 'a rider who did not sign up gets nothing, even with the champion\'s secret');
r = await claim(R.E, cB.tok);
ok(r.j.ok && r.j.win === 0 && r.j.coins === 2500, 'a signed-up rider with the champion\'s secret is not paid as champion (the name is not theirs)', r.j);
ok((await ts(R.B.k, R.B.n, { a: 'dclaim', id: D.id, tok: cB.tok })).j.e === 'done', 'the champion cannot claim twice');
const paid = (m) => patches.filter((p) => p.member === m).reduce((s, p) => s + (p.cash || 0), 0);
ok(paid(R.B.m) === 10000 && paid(R.A.m) === 2500 && paid(R.C.m) === 2500, 'the casino got exactly those payments', patches);
ok(patches.every((p) => /Daily Tournament/.test(p.reason || '')), 'with a clear reason in the casino log');

for (const c of [cA, cB, cC, cE]) try { c.ws.close(); } catch (e) {}
srv.close();
console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
process.exit(fails ? 1 : 0);

/* Public Arena round prizes and the casino channel message (2.29), against a dev server and a stand-in for Discord and UnbelievaBoat on 8791:
     npx wrangler dev --port 8796 --test-scheduled --var DISCORD_TEST_URL:http://localhost:8791/hook --var DISCORD_API_TEST:http://localhost:8791 \
       --var DISCORD_INTERACTIONS_TEST:1 --var DISCORD_BOT_TOKEN:test-token --var UNB_TOKEN:test-unb --var HUB_GAP_MS:300 --var ACCT_OFF:1
     BASE=http://localhost:8796 node test/round-prize.mjs
   Use a fresh local state. Needs Node 22. */
import http from 'node:http';

const BASE = process.env.BASE || 'http://localhost:8796';
const WSB = BASE.replace(/^http/, 'ws');
let fails = 0;
const ok = (c, m, x) => { if (!c) { fails++; console.log('  FAIL', m, x !== undefined ? JSON.stringify(x) : ''); } else console.log('  ok  ', m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rnd = (n) => Array.from({ length: n }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join('');
const GUILD = '1376703290284179476';

const pays = [], msgs = [], pins = [], edits = [];
let payStatus = 200, nextMsg = 5000;
const srv = http.createServer((req, res) => {
  let b = '';
  req.on('data', (c) => (b += c));
  req.on('end', () => {
    let j; try { j = JSON.parse(b); } catch (e) { j = {}; }
    const json = (o, c = 200) => { res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
    let m;
    if ((m = req.url.match(/^\/unb\/guilds\/\d+\/users\/(\w+)$/)) && req.method === 'PATCH') { if (payStatus !== 200) return json({}, payStatus); pays.push({ member: m[1], auth: req.headers.authorization, ...j }); return json({ cash: j.cash }); }
    if (req.method === 'GET' && /\/guilds\/\d+\/roles$/.test(req.url)) return json([{ id: 'r1', name: 'Grid Rider' }]);
    if (req.method === 'GET' && /\/guilds\/\d+\/channels$/.test(req.url)) return json([{ id: 'c-gen', type: 0, name: 'general' }, { id: 'c-cas', type: 0, name: '🎰・casino' }]);
    if ((m = req.url.match(/^\/channels\/([\w-]+)\/messages$/)) && req.method === 'POST') { const id = String(nextMsg++); msgs.push({ ch: m[1], id, ...j }); return json({ id }); }
    if ((m = req.url.match(/^\/channels\/([\w-]+)\/messages\/(\d+)$/)) && req.method === 'PATCH') { edits.push({ ch: m[1], id: m[2], ...j }); return json({ id: m[2] }); }
    if ((m = req.url.match(/^\/channels\/([\w-]+)\/pins\/(\d+)$/)) && req.method === 'PUT') { pins.push({ ch: m[1], id: m[2] }); res.writeHead(204); res.end(); return; }
    if (req.url.startsWith('/hook')) { res.writeHead(204); res.end(); return; }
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
class Rider {
  constructor(room) { this.msgs = []; this.ws = new WebSocket(`${WSB}/ws?r=${room}`); this.opened = new Promise((r) => { this.ws.onopen = () => r(true); this.ws.onerror = () => r(false); }); this.ws.onmessage = (e) => { try { this.msgs.push(JSON.parse(e.data)); } catch (x) {} }; }
  async hello(nm) { await this.opened; this.ws.send(JSON.stringify({ t: 'h', u: 'u' + rnd(8), p: { nm, col: 0x19e6ff, me: [0, 0, 0, 74, 1, 0, 0] } })); for (let i = 0; i < 100 && !this.w; i++) { this.w = this.msgs.find((m) => m.t === 'w'); if (!this.w) await sleep(20); } return this.w; }
  score(n) { this.ws.send(JSON.stringify({ t: 'p', d: { me: [1, 1, 0, 74, 1, n, 0] } })); }
  close() { try { this.ws.close(); } catch (e) {} }
}
const claim = (k, room, tok, p = 'c') => post('/chal', { a: 'round', k, p, r: room, tok });

console.log('== the connection secret');
const A = new Rider('main-1'), B = new Rider('main-1');
const wA = await A.hello('Winner'), wB = await B.hello('Other');
ok(wA && /^[a-f0-9]{24}$/.test(wA.tok || ''), 'the arena gives each connection a secret', wA && wA.tok);
ok(wB && wB.tok && wB.tok !== wA.tok, 'a different one for each');
await sleep(150);
ok(!B.msgs.some((m) => JSON.stringify(m).includes(wA.tok)), 'and nobody else ever sees it');

console.log('== a linked winner gets 500 coins, once');
const kA = rnd(32), kB = rnd(32), kC = rnd(32);
await hb(kA, 'Winner'); await hb(kB, 'Other'); await hb(kC, 'Loner');
const la = await link(kA, 'mA'), lb = await link(kB, 'mB');
ok(/Linked to/.test(la && la.data && la.data.content || ''), 'riders linked', la && la.data);
let l = (await post('/chal', { a: 'list', k: kA })).j;
ok(l && l.rp === 500 && l.linked, 'the challenge list says round wins pay 500', l && { rp: l.rp, linked: l.linked });
let r = await claim(kA, 'main-1', wA.tok);
ok(r.j && r.j.e === 'notyou', 'no round has been won yet: nothing to claim', r.j);
A.score(29); await sleep(120); A.score(30); await sleep(250);
const result = (rider) => rider.msgs.filter((m) => m.t === 'round').map((m) => m.d);
ok(result(A).length === 1 && result(A)[0].peer === wA.id && JSON.stringify(result(A)) === JSON.stringify(result(B)), 'the same result reaches both riders');
ok(!JSON.stringify(result(B)).includes(wA.tok), 'the result does not reveal the winning secret');
r = await claim(kB, 'main-1', wB.tok);
ok(r.j && r.j.e === 'notyou' && !pays.length, 'another rider in the room cannot claim it with their own secret', r.j);
r = await claim(kB, 'main-1', 'f'.repeat(24));
ok(r.j && r.j.e === 'notyou', 'or with a guessed one', r.j);
r = await claim(kA, 'main-1', wA.tok, 'u');
ok(r.status === 400 && r.j.e === 'kind', 'sportsbook units are not offered yet', r.j);
r = await claim(kA, 'main-1', wA.tok);
ok(r.j && r.j.ok && r.j.coins === 500, 'the winner collects 500 casino coins', r.j);
ok(pays.length === 1 && pays[0].member === 'mA' && pays[0].cash === 500 && pays[0].auth === 'test-unb' && /Public Arena match/.test(pays[0].reason), 'UnbelievaBoat was asked to add 500 cash to the right member', pays);
r = await claim(kA, 'main-1', wA.tok);
ok(r.j && r.j.e === 'done' && pays.length === 1, 'claiming again pays nothing', r.j);
const pr = await Promise.all([claim(kA, 'main-1', wA.tok), claim(kA, 'main-1', wA.tok)]);
ok(pr.every((x) => x.j.e === 'done') && pays.length === 1, 'nor do two claims at once');
B.score(30); await sleep(200);
r = await claim(kB, 'main-1', wB.tok);
ok(r.j && r.j.e === 'notyou', 'a second rider reaching 30 seconds later is the same round, not a new one', r.j);

console.log('== unlinked, failed payments, and the next round');
const C = new Rider('main-2'); const wC = await C.hello('Loner');
C.score(30); await sleep(250);
r = await claim(kC, 'main-2', wC.tok);
ok(r.status === 403 && r.j.e === 'link', 'an unlinked winner is told to link Discord', r.j);
await link(kC, 'mC');
payStatus = 500;
r = await claim(kC, 'main-2', wC.tok);
ok(r.j && r.j.e === 'pay', 'when UnbelievaBoat fails the game hears so', r.j);
payStatus = 200;
r = await claim(kC, 'main-2', wC.tok);
ok(r.j && r.j.ok && pays.some((p) => p.member === 'mC'), 'and the retry is paid (the failed try did not use up the round)', r.j);
r = await claim(kA, 'main-3', wA.tok);
ok(r.j && r.j.e === 'notyou', 'a secret from one arena does not work in another', r.j);
console.log('   (waiting 21 s for the next round in arena 1)');
A.score(0); B.score(0); await sleep(21000);
B.score(30); await sleep(250);
r = await claim(kB, 'main-1', wB.tok);
ok(r.j && r.j.ok && pays.some((p) => p.member === 'mB'), 'the next round is a new prize, for its own winner', r.j);
r = await claim(kA, 'main-1', wA.tok);
ok(r.j && r.j.e === 'notyou', 'and the last winner cannot claim this one', r.j);
ok(result(B).length === 2 && result(B)[1].id > result(B)[0].id && result(B)[1].peer === wB.id, 'the new match gets its own result after idle');

const bot = new Rider('main-3'), host = await bot.hello('Bot host');
bot.ws.send(JSON.stringify({ t: 'p', round: host.round.id, d: { an: 1, ai: [0, 0, 0, 70, 1, 30, 0] } }));
await sleep(250);
ok(result(bot)[0]?.bot === 0 && !result(bot)[0]?.peer, 'a bot win has no winning human');
r = await claim(kA, 'main-3', host.tok);
ok(r.j?.e === 'notyou', 'the host cannot collect for a bot');
bot.close();

console.log('== the casino channel message');
await fetch(BASE + '/__scheduled?cron=*+*+*+*+*');
for (let i = 0; i < 40 && !msgs.length; i++) await sleep(100);
const im = msgs.find((m) => m.ch === 'c-cas');
ok(im && /Earn casino coins on Grid Runner/.test(im.content) && /500 coins/.test(im.content) && /gridlink/.test(im.content) && /Garage/.test(im.content), 'posted in the casino channel', im && im.content);
ok(im && pins.some((p) => p.ch === 'c-cas' && p.id === im.id), 'and pinned');
ok(im && im.allowed_mentions && im.allowed_mentions.parse.length === 0, 'it cannot ping anybody');
await fetch(BASE + '/__scheduled?cron=*+*+*+*+*'); await sleep(500);
ok(msgs.filter((m) => m.ch === 'c-cas').length === 1 && !edits.length, 'only once');

[A, B, C].forEach((x) => x.close());
srv.close();
console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);

/* The Garage shop (2.53): wheels bought with casino coins, against a dev server and a stand-in for Discord and UnbelievaBoat on 8791:
     npx wrangler dev --port 8796 --var DISCORD_TEST_URL:http://localhost:8791/hook --var DISCORD_API_TEST:http://localhost:8791 \
       --var DISCORD_INTERACTIONS_TEST:1 --var DISCORD_BOT_TOKEN:test-token --var UNB_TOKEN:test-unb --var HUB_GAP_MS:300 --var ACCT_OFF:1
     BASE=http://localhost:8796 node test/shop.mjs
   Use a fresh local state. Needs Node 22. Also checks that the game sells the same wheels at the same prices as src/shop.js. */
import http from 'node:http';
import fs from 'node:fs';

const BASE = process.env.BASE || 'http://localhost:8796';
let fails = 0;
const ok = (c, m, x) => { if (!c) { fails++; console.log('  FAIL', m, x !== undefined ? JSON.stringify(x) : ''); } else console.log('  ok  ', m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rnd = (n) => Array.from({ length: n }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join('');
const GUILD = '1376703290284179476';

/* the stand-in casino: balances by member, and every change asked for */
const bal = {}, patches = [];
let getStatus = 200, patchStatus = 200;
const srv = http.createServer((req, res) => {
  let b = '';
  req.on('data', (c) => (b += c));
  req.on('end', () => {
    let j; try { j = JSON.parse(b); } catch (e) { j = {}; }
    const json = (o, c = 200) => { res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
    const m = req.url.match(/^\/unb\/guilds\/(\d+)\/users\/(\w+)$/);
    if (m) {
      const u = (bal[m[2]] = bal[m[2]] || { cash: 0, bank: 0 });
      if (req.method === 'GET') return getStatus === 200 ? json({ user_id: m[2], cash: u.cash, bank: u.bank, total: u.cash + u.bank }) : json({}, getStatus);
      if (req.method === 'PATCH') {
        if (patchStatus !== 200) return json({}, patchStatus);
        patches.push({ guild: m[1], member: m[2], auth: req.headers.authorization, ...j });
        u.cash += j.cash || 0; u.bank += j.bank || 0;
        return json({ user_id: m[2], cash: u.cash, bank: u.bank, total: u.cash + u.bank });
      }
    }
    if (req.method === 'GET' && /\/guilds\/\d+\/roles$/.test(req.url)) return json([{ id: 'r1', name: 'Grid Rider' }]);
    if (req.method === 'GET' && /\/guilds\/\d+\/channels$/.test(req.url)) return json([{ id: 'c-gen', type: 0, name: 'general' }]);
    if (/\/messages$/.test(req.url) && req.method === 'POST') return json({ id: '1' });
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
const shop = (o) => post('/shop', o);

console.log('== the game and the server sell the same wheels');
/* src/shop.js imports Cloudflare-only modules, so its price list is read as text */
const WHEELS = Object.fromEntries([...fs.readFileSync(new URL('../src/shop.js', import.meta.url), 'utf8').matchAll(/^  (\w+): \['([^']+)', (\d+)\],$/gm)].map((x) => [x[1], [x[2], +x[3]]]));
const game = fs.readFileSync(new URL('../game/grid-runner.html', import.meta.url), 'utf8');
const list = game.slice(game.indexOf('const WHL = ['), game.indexOf('const whIdx'));
const sold = [...list.matchAll(/\[\s*'(\w+)',\s*'([^']+)',\s*(\d+),/g)].map((x) => [x[1], x[2], +x[3]]);
ok(sold.length === 10 && sold[0][0] === 'ring' && sold[0][2] === 0, 'ten wheels in the game, the first one free', sold);
const paid = sold.filter((x) => x[2] > 0);
ok(paid.length === Object.keys(WHEELS).length && paid.every(([id, n, p]) => WHEELS[id] && WHEELS[id][0] === n && WHEELS[id][1] === p), 'the same names and prices on both sides', { paid, WHEELS });
ok(paid.every(([, , p]) => [2500, 7500, 20000].includes(p)), 'priced 2,500, 7,500 or 20,000 coins');

console.log('== not linked');
const kA = rnd(32), kB = rnd(32);
await hb(kA, 'Buyer'); await hb(kB, 'Second');
let r = await shop({ a: 'wallet', k: kA });
ok(r.j && r.j.on === true && r.j.linked === false && r.j.own.length === 0 && r.j.cash === null, 'the wallet says the shop is open but the rider is not linked', r.j);
r = await shop({ a: 'buy', k: kA, id: 'hex' });
ok(r.status === 403 && r.j.e === 'link' && !patches.length, 'buying needs a linked Discord', r.j);
r = await shop({ a: 'buy', k: 'x', id: 'hex' });
ok(r.status === 400, 'a bad rider key is refused');

console.log('== linked');
bal.mBuy = { cash: 1000, bank: 900 };
const la = await link(kA, 'mBuy');
ok(/Linked to/.test((la && la.data && la.data.content) || ''), 'the rider is linked', la && la.data);
r = await shop({ a: 'wallet', k: kA });
ok(r.j && r.j.linked && r.j.cash === 1000 && r.j.bank === 900 && r.j.own.length === 0, 'the wallet shows cash and bank from the casino', r.j);
r = await shop({ a: 'buy', k: kA, id: 'ring' });
ok(r.status === 400 && r.j.e === 'item', 'the free Light Rings are not sold', r.j);
r = await shop({ a: 'buy', k: kA, id: 'toString' });
ok(r.status === 400 && r.j.e === 'item', 'nor anything made up', r.j);
r = await shop({ a: 'buy', k: kA, id: 'hex' });
ok(r.status === 402 && r.j.e === 'poor' && r.j.cash === 1000 && r.j.bank === 900 && r.j.price === 2500 && !patches.length, 'not enough coins (1,900 for 2,500): nothing is taken', r.j);
r = await shop({ a: 'wallet', k: kA });
ok(r.j.own.length === 0, 'and nothing is owned');

console.log('== a buy takes cash first, then bank');
bal.mBuy.bank = 5000;
await sleep(2100);
r = await shop({ a: 'buy', k: kA, id: 'hex' });
ok(r.j && r.j.ok && r.j.price === 2500 && r.j.own.join() === 'hex' && r.j.cash === 0 && r.j.bank === 3500, 'Hex Rims bought', r.j);
ok(patches.length === 1 && patches[0].member === 'mBuy' && patches[0].cash === -1000 && patches[0].bank === -1500 && patches[0].auth === 'test-unb' && patches[0].guild === GUILD && /Garage: Hex Rims/.test(patches[0].reason), 'the casino was asked for 1,000 cash and 1,500 bank, with a reason', patches);
r = await shop({ a: 'buy', k: kA, id: 'hex' });
ok(r.status === 429 && r.j.e === 'slow', 'a second buy right away is told to wait', r.j);
await sleep(2100);
r = await shop({ a: 'buy', k: kA, id: 'hex' });
ok(r.status === 409 && r.j.e === 'done' && patches.length === 1, 'buying the same wheels again takes nothing', r.j);

console.log('== a double tap pays once');
bal.mBuy.cash = 30000;
await sleep(2100);
const two = await Promise.all([shop({ a: 'buy', k: kA, id: 'spoke' }), shop({ a: 'buy', k: kA, id: 'spoke' })]);
ok(two.filter((x) => x.j && x.j.ok).length === 1 && patches.filter((p) => /Spokes/.test(p.reason)).length === 1, 'two buys at once: one goes through, one payment', two.map((x) => x.j));
r = await shop({ a: 'wallet', k: kA });
ok(r.j.own.join() === 'hex,spoke' && r.j.cash === 27500, 'the wallet lists both, and the coins went down once', r.j);

console.log('== the casino says no');
await sleep(2100);
patchStatus = 500;
r = await shop({ a: 'buy', k: kA, id: 'disc' });
ok(r.status === 502 && r.j.e === 'pay', 'the payment failed: the rider is told', r.j);
r = await shop({ a: 'wallet', k: kA });
ok(r.j.own.join() === 'hex,spoke', 'and does not get the wheels', r.j);
patchStatus = 200;
getStatus = 503;
await sleep(2100);
r = await shop({ a: 'buy', k: kA, id: 'disc' });
ok(r.status === 502 && r.j.e === 'pay' && patches.length === 2, 'the balance could not be read: nothing is taken', r.j);
r = await shop({ a: 'wallet', k: kA });
ok(r.j.linked && r.j.cash === null && r.j.own.join() === 'hex,spoke', 'the wallet still lists what they own', r.j);
getStatus = 200;

console.log('== what you own follows your Discord');
const lb = await link(kB, 'mBuy');
ok(/Linked to/.test((lb && lb.data && lb.data.content) || ''), 'a second rider linked to the same Discord member');
r = await shop({ a: 'wallet', k: kB });
ok(r.j.linked && r.j.own.join() === 'hex,spoke', 'sees the same wheels', r.j);
r = await shop({ a: 'wallet', k: kA });
ok(!r.j.linked && r.j.own.length === 0, 'the first rider, no longer linked, sees none', r.j);

srv.close();
console.log(fails ? `FAILED ${fails}` : 'ALL OK');
process.exit(fails ? 1 : 0);

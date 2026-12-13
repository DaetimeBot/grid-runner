/* The Garage shop (2.53, 2.54): wheels, bodies, paint, trails, glows and bursts bought with casino coins, against a dev server and a stand-in for Discord and UnbelievaBoat on 8791:
     npx wrangler dev --port 8796 --var DISCORD_TEST_URL:http://localhost:8791/hook --var DISCORD_API_TEST:http://localhost:8791 \
       --var DISCORD_INTERACTIONS_TEST:1 --var DISCORD_BOT_TOKEN:test-token --var UNB_TOKEN:test-unb --var HUB_GAP_MS:300 --var ACCT_OFF:1
     BASE=http://localhost:8796 node test/shop.mjs
   Use a fresh local state. Needs Node 22. Also checks that the game sells the same items at the same prices as src/shop.js. */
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

console.log('== the game and the server sell the same things');
/* src/shop.js imports Cloudflare-only modules, so its price list is read as text */
const ITEMS = Object.fromEntries([...fs.readFileSync(new URL('../src/shop.js', import.meta.url), 'utf8').matchAll(/^  (\w+): \['([^']+)', (\d+), '([a-z ]+)'\],$/gm)].map((x) => [x[1], [x[2], +x[3], x[4]]]));
const game = fs.readFileSync(new URL('../game/grid-runner.html', import.meta.url), 'utf8');
const p0 = game.indexOf('const SHOPP = {');
const SHOPP = Object.fromEntries([...game.slice(p0, game.indexOf('};', p0)).matchAll(/^\s+(\w+): (\d+),?$/gm)].map((x) => [x[1], +x[2]]));
/* the name the game shows: wheels and bodies are listed as ['id', 'Name', ...]; paint, trails, glows and bursts carry '$id' (shop only) or
   '~id' (a level reward, also sold: 2.55) on their line */
const lineOf = (id) => game.split('\n').find((l) => l.includes("'$" + id + "'") || l.includes("'~" + id + "'")) || '';
const gname = (id) => {
  const m = game.match(new RegExp("\\[\\s*'" + id + "',\\s*'([^']+)'")) || lineOf(id).match(/'([^']+)'/);
  return m ? m[1] : null;
};
const ids = Object.keys(ITEMS);
ok(ids.length === 96 && ids.length === Object.keys(SHOPP).length, '96 items on sale, in the game and on the server (2.78: five level colors became free)', { server: ids.length, game: Object.keys(SHOPP).length });
const off = ids.filter((id) => SHOPP[id] !== ITEMS[id][1] || gname(id) !== ITEMS[id][0]);
ok(!off.length, 'the same names and prices on both sides', off.map((id) => [id, ITEMS[id], SHOPP[id], gname(id)]));
const tiers = { wheels: [2500, 7500, 20000], body: [5000, 15000, 50000], paint: [1000, 2500, 5000], trail: [2500, 7500, 20000], glow: [2500, 7500, 20000], 'derez burst': [2500, 7500, 20000] };
ok(ids.every((id) => tiers[ITEMS[id][2]] && tiers[ITEMS[id][2]].includes(ITEMS[id][1])), 'each kind at its three prices (paint 1,000 to 5,000, bodies 5,000 to 50,000, the rest 2,500 to 20,000)');
const marked = [...game.matchAll(/'\$(\w+)'/g)].map((x) => x[1]);
ok(marked.length === 42 && marked.every((id) => SHOPP[id]), '42 shop-only paints, trails, glows and bursts, each with a price', marked.length);
/* level rewards (2.55): every one is sold, priced by its level: up to 33, up to 66, above (paint 1,000 / 2,500 / 5,000, the rest 2,500 / 7,500 / 20,000) */
const lv = [...game.matchAll(/'~(\w+)'/g)].map((x) => x[1]);
const lvl = (id) => +((lineOf(id).match(/^\s*\[(\d+),/) || lineOf(id).match(/^\s*\['[^']+', (\d+)/) || [])[1]);
const want = (id) => (ITEMS[id][2] === 'paint' ? [1000, 2500, 5000] : [2500, 7500, 20000])[lvl(id) <= 33 ? 0 : lvl(id) <= 66 ? 1 : 2];
ok(lv.length === 39 && lv.every((id) => ITEMS[id] && ITEMS[id][1] === want(id)), '39 level rewards for sale, priced by their level', lv.filter((id) => !ITEMS[id] || ITEMS[id][1] !== want(id)).map((id) => [id, lvl(id), ITEMS[id]]));
ok(!/'[$~](founder|cl\d+|slayer|champ|sw\d)'/.test(game) && !['holo', 'synapse', 'crown', 'singularity'].some((n) => ITEMS['lt_' + n] || ITEMS['lg_' + n] || ITEMS['ld_' + n]), 'exclusives are not sold');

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

console.log('== bodies, paint, trails, glows and bursts (2.54), and level rewards (2.55)');
bal.mBuy = { cash: 0, bank: 100000 };
const buys = [['b_phantom', 50000, 'Phantom body'], ['c_prism', 5000, 'Prism paint'], ['t_nebula', 20000, 'Nebula trail'], ['g_sonar', 2500, 'Sonar glow'], ['d_warp', 20000, 'Warp derez burst']];
bal.mBuy.bank += 27500; /* 2.55: also a new item and a level reward */
buys.push(['d_meteor', 20000, 'Meteor derez burst'], ['lg_flame', 2500, 'Flame glow'], ['lc_sakura', 5000, 'Sakura paint']);
for (const [id, price, what] of buys) {
  await sleep(2100);
  r = await shop({ a: 'buy', k: kB, id });
  const p = patches[patches.length - 1];
  ok(r.j && r.j.ok && r.j.price === price && r.j.own.includes(id) && p.bank === -price && p.reason === 'Grid Runner Garage: ' + what, what + ' bought for ' + price.toLocaleString(), [r.j, p]);
}
ok(bal.mBuy.bank === 2500, 'the bank paid 125,000 in all', bal.mBuy);
await sleep(2100);
r = await shop({ a: 'buy', k: kB, id: 'b_crystal' });
ok(r.status === 402 && r.j.e === 'poor' && r.j.price === 50000, 'a 50,000 body with 2,500 left: refused, nothing taken', r.j);
for (const id of ['classic', '$c_prism', 'c_prism ', 'BUY', 'lt_holo', 'ld_singularity', 'lt_solid']) {
  r = await shop({ a: 'buy', k: kB, id });
  ok(r.status === 400 && r.j.e === 'item', 'not for sale: ' + JSON.stringify(id), r.j);
}

srv.close();
console.log(fails ? `FAILED ${fails}` : 'ALL OK');
process.exit(fails ? 1 : 0);

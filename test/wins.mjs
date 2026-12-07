/* Tournament winners (2.16): reporting a win, the winners list, the badge counts on board rows, and the prize gifts.
   Start a fresh dev server with short limits and one extra gift rider (the id below is the hash of GIFT_KEY):
     npx wrangler dev --port 8797 --persist-to /tmp/wstate4 --var LB_MIN_MS:300 --var LB_CACHE_MS:0 --var WIN_MIN_MS:1500 \
       --var WIN_IP_DAY:5000 --var WIN_MAX:6 --var ACCT_OFF:1 --var GIFT_EXTRA:7f815435068e2d45:Gifty
   then:  BASE=http://localhost:8797 node test/wins.mjs      (run it against a fresh state: a gift can only be collected once) */
import { createHash } from 'node:crypto';

const BASE = process.env.BASE || 'http://localhost:8797';
let fails = 0;
const ok = (c, m, x) => { if (!c) { fails++; console.log('  FAIL', m, x !== undefined ? JSON.stringify(x) : ''); } else console.log('  ok  ', m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rnd = (n) => Array.from({ length: n }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join('');
const idOf = (k) => createHash('sha256').update('gr1:' + k).digest('hex').slice(0, 16);
const post = (body, h = {}) => fetch(BASE + '/lb', { method: 'POST', headers: { 'Content-Type': 'application/json', ...h }, body: typeof body === 'string' ? body : JSON.stringify(body) });
const get = async (me) => (await fetch(BASE + '/lb' + (me ? '?me=' + me : ''))).json();
const score = (k, nm, kills = 20) => post({ k, kills, life: 30, nm, c: 1, pf: 'd' });
const win = (k, i, p, q, n) => post({ k, win: { i, p, q, n } });
const GIFT_KEY = 'giftkeytestonly0abcdefgh1234', GIFT_ID = idOf(GIFT_KEY);
const tag = rnd(5);

console.log('== the two past winners');
let j = await get();
const est = j.wins.find((w) => w.id === '07ad96a9a1db2757'), xim = j.wins.find((w) => w.id === 'eaaf4d0f1f489ed9');
ok(est && est.nm === 'Est x 99' && est.p === '1G Cart' && est.g === 1 && !est.t, '"Est x 99" is on the list of winners with a 1G Cart, and no made-up date', est);
ok(xim && xim.nm === 'XIM' && xim.p === '1G Cart' && xim.g === 1, '"XIM" is too', xim);
ok(!JSON.stringify(j.wins).includes('"k"') && j.gifts.length === 0, 'with nobody named, no gift is handed out');
j = await get('07ad96a9a1db2757');
ok(j.gifts.length === 1 && j.gifts[0].p === '1G Cart' && j.gifts[0].v === 300 && j.gifts[0].w === 'gift-1g-cart', 'asking as that rider shows the prize waiting for them', j.gifts);
ok((await get('eaaf4d0f1f489ed9')).gifts.length === 1, 'and the same for the other rider');
ok((await get('0123456789abcdef')).gifts.length === 0, 'someone else sees nothing waiting');

console.log('== collecting a gift');
await score(GIFT_KEY, 'Gifty');
j = await get(GIFT_ID);
ok(j.gifts.length === 1 && j.mine.tw === 1 && j.mine.tp === '1G Cart', 'the gift rider has one win and the prize shows on their board row', { g: j.gifts, m: j.mine });
let r = await post({ k: rnd(32), claim: 'gift-1g-cart' });
ok(r.status === 204 && (await get(GIFT_ID)).gifts.length === 1, 'a claim from another key changes nothing');
r = await post({ k: GIFT_KEY, claim: 'x' });
ok(r.status === 400, 'a claim with a made-up id is refused', r.status);
r = await post({ k: GIFT_KEY, claim: 'gift-1g-cart' });
j = await get(GIFT_ID);
ok(r.status === 204 && j.gifts.length === 0, 'the rider\'s own key collects it, and it is not offered again');
ok(j.mine.tw === 1 && j.wins.some((w) => w.id === GIFT_ID && w.g === 1), 'but it stays on the winners list and the badge');
r = await post({ k: GIFT_KEY, claim: 'gift-1g-cart' });
ok(r.status === 204 && (await get(GIFT_ID)).gifts.length === 0, 'collecting twice is harmless');

console.log('== reporting a win');
const kA = rnd(32), idA = idOf(kA), nmA = 'Ann ' + tag;
r = await win(kA, 'ABCD:1:peer1', 'Pizza', 0, 4);
ok(r.status === 404, 'a rider with no row on the board has no win to report yet (404, the game asks again later)', r.status);
await score(kA, nmA, 5);
r = await win(kA, 'ABCD:1:peer1', 'Pizza', 0, 4);
ok(r.status === 404, 'a row with fewer than 10 kills does not count either', r.status);
await sleep(2600); /* the board lets a row grow only as fast as a rider could derez */
await score(kA, nmA, 20);
r = await win(kA, 'ABCD:1:peer1', 'Pizza', 40, 4);
ok(r.status === 204, 'a rider on the board reports a win (204)', r.status);
j = await get(idA);
ok(j.wins[0].id === idA && j.wins[0].nm === nmA && j.wins[0].p === 'Pizza' && j.wins[0].q === 40 && j.wins[0].n === 4 && j.wins[0].t > 1e12 && !j.wins[0].g, 'the newest win is first, with name, prize, pool and riders', j.wins[0]);
ok(j.mine.tw === 1 && j.mine.tp === 'Pizza', 'the rider\'s board row carries 1 win and the prize', j.mine);
ok(j.rows.find((x) => x.id === idA).tw === 1, 'and so does the list of rows');
ok(!JSON.stringify(j).includes(kA), 'the private key is never sent back');
r = await win(kA, 'ABCD:1:peer1', 'Something else', 5, 3);
j = await get(idA);
ok(r.status === 204 && j.mine.tw === 1 && j.wins.filter((w) => w.id === idA).length === 1 && j.wins[0].p === 'Pizza', 'the same win reported again is not counted twice, and cannot be rewritten');
r = await win(kA, 'ABCD:2:peer1', 'Second', 0, 3);
ok(r.status === 429, 'a second win straight away is asked to wait (429)', r.status);
await sleep(1700);
r = await win(kA, 'ABCD:2:peer1', 'Second', 0, 3);
j = await get(idA);
ok(r.status === 204 && j.mine.tw === 2 && j.mine.tp === 'Second', 'after the gap it counts, and the badge shows the latest prize', j.mine);
ok(j.wins.filter((w) => w.id === idA).length === 2 && j.wins[0].p === 'Second', 'the list has both, newest first');

console.log('== what is accepted');
await sleep(1700);
r = await win(kA, 'ABCD:3:peer1', '<b>Big</b> "prize" & more', 0, 3);
j = await get(idA);
ok(r.status === 204 && !/[<>"]/.test(j.wins[0].p) && j.wins[0].p.includes('Big'), 'markup is stripped from a prize', j.wins[0].p);
await sleep(1700);
r = await win(kA, 'ABCD:4:peer1', 'fuck you', 0, 3);
j = await get(idA);
ok(r.status === 204 && !j.wins[0].p, 'a prize that fails the word filter is dropped, the win still counts', j.wins[0]);
await sleep(1700);
r = await win(kA, 'ABCD:5:peer1', 'x'.repeat(200), 9e9, 99);
j = await get(idA);
ok(r.status === 204 && j.wins[0].p.length === 40 && j.wins[0].q === 1000000 && j.wins[0].n === 12, 'long prizes, huge pools and big rosters are cut down to limits', j.wins[0]);
for (const bad of ['', 'a', 'has spaces in it', '<script>', 'x'.repeat(100)]) {
  r = await win(kA, bad, 'P', 0, 2);
  ok(r.status === 400, 'a win id like "' + bad.slice(0, 12) + '" is refused', r.status);
}
r = await post({ k: 'short', win: { i: 'ABCD:6:x' } });
ok(r.status === 400, 'a bad key is refused');
r = await post({ k: kA, win: 'nope' });
ok(r.status < 500, 'a win that is not an object does not break anything', r.status);
ok((await post('x'.repeat(2000))).status === 413, 'a huge body is refused');
ok((await post('{}', { Origin: 'https://evil.example' })).status === 403, 'another website cannot call it from a browser');

console.log('== limits');
await sleep(1700);
r = await win(kA, 'ABCD:6:peer1', 'Six', 0, 3);
ok(r.status === 204, 'the sixth win is still fine', r.status);
await sleep(1700);
r = await win(kA, 'ABCD:7:peer1', 'Seven', 0, 3);
ok(r.status === 403, 'one rider cannot report more than the limit (6 on this test server)', r.status);
ok((await get(idA)).mine.tw === 6, 'and the count stays there');

console.log('== names follow the board');
const kB = rnd(32), idB = idOf(kB);
await score(kB, 'Bea ' + tag, 15);
await win(kB, 'WXYZ:1:peerB', 'Cake', 0, 2);
await sleep(400);
await score(kB, 'Bella ' + tag, 15);
j = await get(idB);
ok(j.wins.find((w) => w.id === idB).nm === 'Bella ' + tag, 'if a rider changes their name, the list shows the name on the board now');
const rows = (await get()).rows;
ok(rows.filter((x) => !x.tw).every((x) => !('tw' in x) && !('tp' in x)), 'rows without a win carry no badge fields');

console.log(fails ? '\n' + fails + ' FAILED' : '\nALL OK');
process.exit(fails ? 1 : 0);

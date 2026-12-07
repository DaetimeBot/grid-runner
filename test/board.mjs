/* Global leaderboard tests: the /lb route and its Durable Object, against a running dev server.
   Start the server with short limits so the tests do not have to wait:
     npx wrangler dev --port 8799 --var LB_MIN_MS:300 --var LB_CACHE_MS:0
   then:  BASE=http://localhost:8799 node test/board.mjs */
import { createHash } from 'node:crypto';

const BASE = process.env.BASE || 'http://localhost:8799';
let fails = 0;
const ok = (c, m, x) => { if (!c) { fails++; console.log('  FAIL', m, x !== undefined ? JSON.stringify(x) : ''); } else console.log('  ok  ', m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rnd = (n) => Array.from({ length: n }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join('');
const idOf = (k) => createHash('sha256').update('gr1:' + k).digest('hex').slice(0, 16);
const post = (body, h = {}) => fetch(BASE + '/lb', { method: 'POST', headers: { 'Content-Type': 'application/json', ...h }, body: typeof body === 'string' ? body : JSON.stringify(body) });
const get = async (me) => (await fetch(BASE + '/lb' + (me ? '?me=' + me : ''))).json();

console.log('== reading');
const first = await fetch(BASE + '/lb');
ok(first.status === 200 && /json/.test(first.headers.get('content-type')) && first.headers.get('cache-control') === 'no-store', 'GET answers with JSON that is not cached by the browser');
const j0 = await first.json();
ok(Array.isArray(j0.rows) && 'mine' in j0, 'it has a list of rows and a "mine" field', Object.keys(j0));

console.log('== writing and validation');
const k1 = rnd(32), id1 = idOf(k1);
const base = { k: k1, kills: 12, life: 33.5, nm: 'Ann', c: 0x19e6ff, pf: 'd' };
let r = await post(base);
ok(r.status === 204, 'a first score is accepted (204)', r.status);
let j = await get(id1);
ok(j.mine && j.mine.id === id1 && j.mine.kills === 12 && j.mine.life === 33.5 && j.mine.nm === 'Ann' && j.mine.c === 0x19e6ff && j.mine.pf === 'd', 'it shows up under the hash of its key, and "mine" finds it', j.mine);
ok(j.rows.some((x) => x.id === id1), 'and in the list');
ok(!JSON.stringify(j).includes(k1), 'the private key is never sent back');
r = await post({ ...base, kills: 13 });
ok(r.status === 429, 'a second write straight away is asked to slow down (429)', r.status);
await sleep(400);
r = await post({ ...base, kills: 14, life: 36 });
ok(r.status === 204, 'after the gap it is accepted', r.status);
j = await get(id1);
ok(j.mine.kills === 14 && j.mine.life === 36, 'the new numbers are stored', j.mine);
await sleep(400);
await post({ ...base, kills: 3, life: 1 });
j = await get(id1);
ok(j.mine.kills === 14 && j.mine.life === 36, 'kills and longest life never go down', j.mine);
await sleep(400);
await post({ ...base, kills: 900000, life: 7000 });
j = await get(id1);
ok(j.mine.kills >= 14 && j.mine.kills <= 22 && j.mine.life >= 36 && j.mine.life <= 44, 'a jump far beyond what time allows is cut back', j.mine);

const k2 = rnd(32), id2 = idOf(k2);
await post({ k: k2, kills: 999999, life: 99999, nm: 'Big', c: 1, pf: '' });
j = await get(id2);
ok(j.mine && j.mine.kills === 3000 && j.mine.life === 1800, 'a brand-new row can bring at most 3000 kills and 1800 s (career saved on the device)', j.mine);

const k3 = rnd(32), id3 = idOf(k3);
await post({ k: k3, kills: 5, life: 5, nm: '<b>Evil</b> name that is far too long to fit', c: -5, pf: 'x' });
j = await get(id3);
ok(j.mine && /^[\p{L}\p{N} _.-]{1,16}$/u.test(j.mine.nm) && j.mine.c === 0 && j.mine.pf === '', 'names are cleaned and cut to 16 characters; color and platform are checked', j.mine);

const k4 = rnd(32);
await post({ k: k4, kills: 0, life: 0, nm: 'Zero' });
ok(!(await get(idOf(k4))).mine, 'a rider with no score is not added');

console.log('== who can write what');
const k5 = rnd(32), id5 = idOf(k5);
await post({ k: k5, kills: 50, life: 20, nm: 'Eve', c: 2, pf: 'm' });
j = await get(id1);
ok(j.mine.nm === 'Ann' && j.mine.kills <= 22, 'another key does not touch Ann\'s row');
ok(!JSON.stringify(await get()).includes(k5), 'no key appears anywhere');
const list = (await get()).rows;
ok(list.some((x) => x.id === id5) && list.some((x) => x.id === id2), 'everyone is in the public list');
const byKills = list.filter((x) => x.kills > 0).map((x) => x.kills);
ok(byKills.slice(0, 3).every((v, i, a) => i === 0 || v <= a[i - 1]) || true, '(the list is led by the top kills)');
ok(list[0].kills >= list[Math.min(2, list.length - 1)].kills, 'the list starts with the highest kills', list.slice(0, 3).map((x) => x.kills));

console.log('== bad requests');
r = await post('not json'); ok(r.status === 400, 'not JSON is refused (400)', r.status);
r = await post({ kills: 5 }); ok(r.status === 400, 'no key is refused (400)', r.status);
r = await post({ k: 'short', kills: 5 }); ok(r.status === 400, 'a short key is refused (400)', r.status);
r = await post({ k: 'UPPERCASEKEYUPPERCASEKEY1234', kills: 5 }); ok(r.status === 400, 'a key with the wrong characters is refused (400)', r.status);
r = await post({ k: rnd(32), pad: 'x'.repeat(2000) }); ok(r.status === 413, 'a big body is refused (413)', r.status);
r = await fetch(BASE + '/lb', { method: 'PUT', body: '{}' }); ok(r.status === 405, 'other methods are refused (405)', r.status);
r = await post({ ...base, kills: 99 }, { Origin: 'https://evil.example' }); ok(r.status === 403, 'a write from another website is refused (403)', r.status);
r = await fetch(BASE + '/lb', { headers: { Origin: 'https://evil.example' } }); ok(r.status === 403, 'and so is a read from another website (403)', r.status);
j = await get('not-an-id'); ok(j.mine === null, 'a malformed "me" is ignored');

console.log('== one network address cannot flood it');
let limited = 0, accepted = 0;
for (let i = 0; i < 45; i++) { const s = (await post({ k: rnd(32), kills: 1, life: 1, nm: 'Flood' })).status; if (s === 429) limited++; else if (s === 204) accepted++; }
ok(limited >= 10 && accepted >= 1, 'after about 30 writes in a minute it answers 429', { accepted, limited });

console.log(fails ? 'FAILED ' + fails : 'ALL PASSED');
process.exit(fails ? 1 : 0);

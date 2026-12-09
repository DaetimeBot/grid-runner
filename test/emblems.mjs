/* Emblems and calling cards on the server (2.60): the friends hub keeps each rider's pick (em, cc) and when it was made (lt), the latest pick
   wins, friends see it, the Global leaderboard rows carry the emblem and a profile carries both. Seeds its own riders on a fresh state:
     npx wrangler dev --port 8797 --var LB_CACHE_MS:0 --var LB_MIN_MS:300 --var HUB_GAP_MS:300 --persist-to <new folder>
     BASE=http://localhost:8797 node test/emblems.mjs */
import crypto from 'node:crypto';

const BASE = process.env.BASE || 'http://localhost:8797';
let fails = 0;
const ok = (c, m, x) => { if (!c) { fails++; console.log('  FAIL', m, x !== undefined ? JSON.stringify(x) : ''); } else console.log('  ok  ', m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rnd = (n) => Array.from({ length: n }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join('');
const idOf = (k) => crypto.createHash('sha256').update('gr1:' + k).digest('hex').slice(0, 16);
const post = async (p, o) => { const r = await fetch(BASE + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o) }); return { status: r.status, j: await r.json().catch(() => null) }; };
const hb = async (k, nm, extra = {}) => { await sleep(350); return (await post('/fr', { k, a: 'hb', nm, xp: 300, c: 0x19e6ff, room: '', hide: 0, ...extra })).j; };

const A = rnd(32), B = rnd(32), nmA = 'Emb' + rnd(5), nmB = 'Card' + rnd(5);
console.log('== a rider\'s pick');
let j = await hb(A, nmA);
ok(j.me.em === 0 && j.me.cc === 0 && j.me.lt === 0, 'a new rider has the first emblem and card', j.me);
j = await hb(A, nmA, { em: 4, cc: 2 });
ok(j.me.em === 0, 'a pick without its time is not taken', j.me);
const t0 = Date.now();
j = await hb(A, nmA, { em: 4, cc: 2, lt: t0 });
ok(j.me.em === 4 && j.me.cc === 2 && j.me.lt === t0, 'a pick is kept with when it was made', j.me);
j = await hb(A, nmA, { em: 7, cc: 9, lt: t0 - 5000 });
ok(j.me.em === 4 && j.me.cc === 2, 'an older pick (another device) does not replace it', j.me);
j = await hb(A, nmA, { em: 7, cc: 9, lt: t0 + 1000 });
ok(j.me.em === 7 && j.me.cc === 9, 'a newer one does', j.me);
j = await hb(A, nmA);
ok(j.me.em === 7 && j.me.cc === 9, 'a check-in without a pick keeps it', j.me);
j = await hb(A, nmA, { em: 999, cc: -3, lt: Date.now() + 10 * 86400000 });
ok(j.me.em === 63 && j.me.cc === 0 && j.me.lt <= Date.now() + 61000, 'numbers out of range are held in it, and a time far ahead to a minute ahead', j.me);
j = await hb(A, nmA, { em: 7, cc: 9, lt: Date.now() + 120000 });
ok(j.me.em === 7, 'so a real pick right after still wins', j.me);

console.log('== friends see it');
await hb(B, nmB, { em: 2, cc: 5, lt: Date.now() });
await post('/fr', { k: A, a: 'add', to: (await hb(B, nmB)).me.code });
const rq = (await hb(B, nmB)).reqs[0];
await post('/fr', { k: B, a: 'acc', id: rq.id });
j = await hb(A, nmA);
const fb = j.friends.find((f) => f.nm === nmB);
ok(fb && fb.em === 2 && fb.cc === 5, "a friend's emblem and card come with the friends list", fb);

console.log('== the Global leaderboard and profiles');
ok((await post('/acct', { a: 'new', u: nmA, k: A, p: 'Test-' + rnd(10) })).status === 200, 'an account for the profile');
await post('/lb', { k: A, kills: 50, life: 30, nm: nmA, c: 0x19e6ff, pf: '' });
await post('/lb', { k: B, kills: 40, life: 20, nm: nmB, c: 0xff2e63, pf: '' });
await sleep(400);
const lb = await (await fetch(BASE + '/lb')).json();
const ra = lb.rows.find((r) => r.id === idOf(A)), rb = lb.rows.find((r) => r.id === idOf(B));
ok(ra && ra.em === 7 && rb && rb.em === 2, 'leaderboard rows carry the emblem', [ra, rb]);
const pf = await (await fetch(BASE + '/lb?p=' + idOf(A))).json();
ok(pf.em === 7 && pf.cc === 9, 'and a profile carries the emblem and the card', pf);

console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
process.exit(fails ? 1 : 0);

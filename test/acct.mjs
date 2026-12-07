/* Accounts: the /acct route, name protection on /lb, and the guessing limits. Against a running dev server:
     npx wrangler dev --port 8798 --var LB_MIN_MS:300 --var LB_CACHE_MS:0 --var ACCT_RPM:5000 --var ACCT_NEW_DAY:5000
   then:  BASE=http://localhost:8798 node test/acct.mjs
   (Limit tests: LIMITS=1 BASE=http://localhost:8797 node test/acct.mjs, against a server started without the ACCT_ variables.)
   The passwords here are made-up test values for this app. */
import { createHash } from 'node:crypto';

const BASE = process.env.BASE || 'http://localhost:8798';
let fails = 0;
const ok = (c, m, x) => { if (!c) { fails++; console.log('  FAIL', m, x !== undefined ? JSON.stringify(x) : ''); } else console.log('  ok  ', m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rnd = (n) => Array.from({ length: n }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join('');
const idOf = (k) => createHash('sha256').update('gr1:' + k).digest('hex').slice(0, 16);
const call = async (body, h = {}) => { const r = await fetch(BASE + '/acct', { method: 'POST', headers: { 'Content-Type': 'application/json', ...h }, body: typeof body === 'string' ? body : JSON.stringify(body) }); let j = null; try { j = await r.json(); } catch (e) {} return { s: r.status, j: j || {} }; };
const lb = (b) => fetch(BASE + '/lb', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
const tag = rnd(5);
const PW = 'test-pass-' + rnd(6), PW2 = 'other-pass-' + rnd(6);

if (process.env.LIMITS) {
  console.log('== limits');
  let slow = 0;
  for (let i = 0; i < 110; i++) { const r = await call({ a: 'chk', u: 'Lim' + tag }); if (r.s === 429) slow++; }
  ok(slow >= 15, 'more than 90 requests a minute from one address are asked to slow down', slow);
  await sleep(61000);
  const k = rnd(32);
  let made = 0, stopped = 0;
  for (let i = 0; i < 24; i++) { const r = await call({ a: 'new', u: 'Mk' + tag + i, p: PW, k: rnd(32) }); if (r.j.ok) made++; else if (r.s === 429) stopped++; }
  ok(made === 20 && stopped === 4, 'one address can make 20 accounts a day, then it is stopped', { made, stopped });
  console.log(fails ? '\n' + fails + ' FAILED' : '\nALL OK');
  process.exit(fails ? 1 : 0);
}

console.log('== names');
let r = await call({ a: 'chk', u: 'Ann' + tag });
ok(r.s === 200 && r.j.s === 'free', 'a name nobody has is free', r);
r = await call({ a: 'chk', u: 'Claude' });
ok(r.j.s === 'bad' && r.j.why === 'reserved', 'names the game uses itself cannot be claimed', r.j);
r = await call({ a: 'chk', u: 'Rider' });
ok(r.j.s === 'bad', '"Rider" (the name shown when there is none) cannot be claimed');
r = await call({ a: 'chk', u: 'x' });
ok(r.j.s === 'bad', 'a one letter name is not allowed');
r = await call({ a: 'chk', u: '  <b>  ' });
ok(r.j.s === 'bad', 'a name with nothing usable in it is not allowed');
ok((await fetch(BASE + '/acct')).status === 405, 'GET is not allowed');
ok((await call('{not json')).s === 400, 'broken JSON is refused');
ok((await call('x'.repeat(2000))).s === 413, 'a huge body is refused');
ok((await fetch(BASE + '/acct', { method: 'POST', headers: { Origin: 'https://evil.example' }, body: '{}' })).status === 403, 'another website cannot call it from a browser');

console.log('== making an account');
const nm = 'Est x ' + tag, k1 = rnd(32), id1 = idOf(k1);
for (const [p, why] of [['short1', 'short'], ['x'.repeat(65), 'long'], [nm, 'weak'], ['password', 'weak'], ['Password', 'weak']]) {
  r = await call({ a: 'new', u: nm, p, k: k1 });
  ok(r.s === 400 && r.j.e === why, 'password "' + (p.length > 12 ? p.slice(0, 8) + '..' : p) + '" is refused as ' + why, r);
}
const nmA = 'Ann ' + tag, kA = rnd(32), idA = idOf(kA);
r = await call({ a: 'new', u: nmA, p: PW, k: kA });
ok(r.s === 200 && r.j.ok && r.j.nm === nmA, 'a good name and password make an account', r);
ok(!JSON.stringify(r.j).includes(PW) && !JSON.stringify(r.j).includes('pb1'), 'the answer never carries the password or its hash');
r = await call({ a: 'new', u: nmA, p: PW2, k: rnd(32) });
ok(r.s === 409 && r.j.e === 'taken', 'the same name cannot be claimed twice', r);
for (const v of ['ANN ' + tag.toUpperCase(), 'ann_' + tag, 'a n n ' + tag, 'Ann.' + tag, 'Ánn ' + tag]) {
  r = await call({ a: 'chk', u: v, k: rnd(32) });
  ok(r.j.s === 'login', 'a look-alike spelling "' + v + '" is the same name', r.j);
}
r = await call({ a: 'chk', u: 'Ann ' + tag, k: kA });
ok(r.j.s === 'mine', 'asked with the account\'s own key, it says mine', r.j);
await call({ a: 'new', u: 'Xim' + tag.replace(/[il1o0]/g, 'z'), p: PW, k: rnd(32) });
r = await call({ a: 'chk', u: 'XlM' + tag.replace(/[il1o0]/g, 'z') });
ok(r.j.s === 'login', 'the look-alike letters i, l and 1 are one letter ("Xim" and "XlM")', r.j);
r = await call({ a: 'new', u: 'Bob ' + tag, p: PW, k: kA });
ok(r.s === 409 && r.j.e === 'bound', 'one private key cannot be made into a second account', r);

console.log('== logging in');
r = await call({ a: 'login', u: nmA, p: PW });
ok(r.s === 200 && r.j.ok && r.j.k === kA && r.j.nm === nmA, 'the right password returns the rider\'s key and name', r);
r = await call({ a: 'login', u: nmA.toUpperCase(), p: PW });
ok(r.j.ok && r.j.nm === nmA, 'the name can be typed in any case', r);
r = await call({ a: 'login', u: nmA, p: PW2 });
ok(r.s === 401 && r.j.e === 'login' && !r.j.k, 'a wrong password is refused and gives nothing', r);
r = await call({ a: 'login', u: 'Nobody ' + tag, p: PW });
ok(r.s === 401 && r.j.e === 'login', 'an unknown name gets the very same answer as a wrong password', r);
r = await call({ a: 'login', u: nmA, p: PW.toUpperCase() });
ok(r.s === 401, 'the password is case sensitive');

console.log('== guessing');
const nmL = 'Lock ' + tag, kL = rnd(32);
await call({ a: 'new', u: nmL, p: PW, k: kL });
let last = null;
for (let i = 0; i < 5; i++) last = await call({ a: 'login', u: nmL, p: 'wrong-guess-' + i });
ok(last.s === 401, 'five wrong tries are all just refused', last);
r = await call({ a: 'login', u: nmL, p: PW });
ok(r.s === 429 && r.j.e === 'locked' && r.j.wait > 0 && !r.j.k, 'then even the right password waits, and says for how long', r);
r = await call({ a: 'login', u: nmA, p: PW });
ok(r.j.ok, 'other names are not held up');

console.log('== changing the password');
r = await call({ a: 'pw', u: nmA, p: PW2, np: 'brand-new-' + tag });
ok(r.s === 401, 'it needs the old password', r);
r = await call({ a: 'pw', u: nmA, p: PW, np: 'short' });
ok(r.s === 400 && r.j.e === 'short', 'and the new one has to be a real password', r);
const PW3 = 'brand-new-' + tag;
r = await call({ a: 'pw', u: nmA, p: PW, np: PW3 });
ok(r.s === 200 && r.j.ok, 'the old password and a good new one change it', r);
ok((await call({ a: 'login', u: nmA, p: PW })).s === 401, 'the old password stops working');
ok((await call({ a: 'login', u: nmA, p: PW3 })).j.ok, 'the new one works');

console.log('== forgot the password');
r = await call({ a: 'rst', k: rnd(32), np: PW2 });
ok(r.s === 401, 'a key that belongs to no account cannot reset anything', r);
r = await call({ a: 'rst', k: kA, np: PW2 });
ok(r.s === 200 && r.j.ok && r.j.nm === nmA, 'the rider\'s own key (the recovery code) sets a new password', r);
ok((await call({ a: 'login', u: nmA, p: PW2 })).j.ok && (await call({ a: 'login', u: nmA, p: PW3 })).s === 401, 'which then works, and the one before does not');
r = await call({ a: 'rst', k: kA, np: 'abc' });
ok(r.s === 400, 'a weak new password is refused here too');

console.log('== the leaderboard respects names');
r = await lb({ k: kA, kills: 5, life: 10, nm: nmA, c: 1, pf: 'd' });
ok(r.status === 204, 'the account\'s own key writes its row under its name', r.status);
r = await lb({ k: rnd(32), kills: 5, life: 10, nm: nmA, c: 1, pf: 'd' });
ok(r.status === 409, 'another key cannot use the name', r.status);
r = await lb({ k: rnd(32), kills: 5, life: 10, nm: nmA.toUpperCase().replace(/ /g, '_'), c: 1, pf: 'd' });
ok(r.status === 409, 'not even a look-alike spelling of it', r.status);
const kF = rnd(32);
r = await lb({ k: kF, kills: 5, life: 10, nm: 'Free ' + tag, c: 1, pf: 'd' });
ok(r.status === 204, 'a name without an account is still fine to use');
const lj = await (await fetch(BASE + '/lb')).json();
ok(lj.rows.filter((x) => x.nm.toLowerCase() === nmA.toLowerCase()).length === 1, 'the board shows the name once');

console.log('== a name already on the board');
const nmH = 'Held ' + tag, kH = rnd(32), kO = rnd(32);
await lb({ k: kH, kills: 9, life: 20, nm: nmH, c: 1, pf: '' });
r = await call({ a: 'chk', u: nmH, k: kO });
ok(r.j.s === 'held', 'a name on the leaderboard from someone else\'s unprotected row is not free to claim', r.j);
r = await call({ a: 'new', u: nmH, p: PW, k: kO });
ok(r.s === 409 && r.j.e === 'taken', 'and cannot be claimed by them', r);
r = await call({ a: 'chk', u: nmH, k: kH });
ok(r.j.s === 'free', 'but the rider who has that row can claim it', r.j);
r = await call({ a: 'new', u: nmH, p: PW, k: kH });
ok(r.j.ok, 'and does', r);
r = await call({ a: 'chk', u: nmH, k: kO });
ok(r.j.s === 'login', 'from then on it is an account name', r.j);

console.log(fails ? '\n' + fails + ' FAILED' : '\nALL OK');
process.exit(fails ? 1 : 0);

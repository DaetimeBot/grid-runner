/* Friends and XP tests: the /fr route and the Hub Durable Object, against a running dev server.
   Start the server with short limits so the tests do not have to wait:
     npx wrangler dev --port 8799 --var HUB_GAP_MS:300 --var HUB_ONLINE_MS:4000
   then:  BASE=http://localhost:8799 node test/hub.mjs
   The last group deliberately uses up the per-IP request allowance, so leave a minute before running it again. */
import { readFileSync } from 'node:fs';

const BASE = process.env.BASE || 'http://localhost:8799';
let fails = 0;
const ok = (c, m, x) => { if (!c) { fails++; console.log('  FAIL', m, x !== undefined ? JSON.stringify(x) : ''); } else console.log('  ok  ', m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rnd = (n) => Array.from({ length: n }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join('');
const raw = (body, h = {}, method = 'POST') => fetch(BASE + '/fr', { method, headers: { 'Content-Type': 'application/json', ...h }, body: method === 'GET' ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)) });
const call = async (k, a, extra = {}) => { const r = await raw({ k, a, ...extra }); const j = await r.json().catch(() => null); return { status: r.status, j }; };

/* the game's own copy of the level curve, read out of the page so the two cannot drift apart */
const html = readFileSync(new URL('../game/grid-runner.html', import.meta.url), 'utf8');
const need = html.match(/function NEEDXP\(l\)\s*\{\s*return ([^;}]+);?\s*\}/);
const maxlv = html.match(/MAXLV\s*=\s*(\d+)/);
const gameLv = (xp) => { const f = new Function('l', 'return ' + need[1]); let l = 1, x = xp; while (l < +maxlv[1] && x >= f(l)) { x -= f(l); l++; } return l; };

console.log('== request checks');
ok(need && maxlv, 'found the level curve in the game', [!!need, !!maxlv]);
let r = await raw(null, {}, 'GET');
ok(r.status === 405, 'GET is refused (405)', r.status);
r = await raw('not json');
ok(r.status === 400, 'bad JSON is refused (400)', r.status);
r = await raw({ k: 'short', a: 'hb' });
ok(r.status === 400, 'a key of the wrong shape is refused (400)', r.status);
r = await raw({ k: rnd(32), a: 'nope' });
ok(r.status === 400, 'an unknown action is refused (400)', r.status);
r = await raw({ k: rnd(32), a: 'hb', nm: 'x'.repeat(2000) });
ok(r.status === 413, 'a large body is refused (413)', r.status);
r = await raw({ k: rnd(32), a: 'hb' }, { Origin: 'https://evil.example' });
ok(r.status === 403, 'another site cannot call it (403)', r.status);

console.log('== a profile and its level');
const kA = rnd(32), kB = rnd(32), kC = rnd(32), kD = rnd(32), kE = rnd(32);
let a = await call(kA, 'add', { to: 'ABCDEF' });
ok(a.j && a.j.ok === false && a.j.err === 'nohb', 'acting before the first check-in says nohb', a.j);
a = await call(kA, 'hb', { nm: 'Alice', xp: 999999, c: 0x19e6ff, room: 'main-1' });
ok(a.status === 200 && a.j.ok && /^[A-HJ-NP-Z2-9]{6}$/.test(a.j.me.code), 'check-in creates a profile with a 6 character friend code', a.j && a.j.me);
ok(a.j.me.xp === 30000, 'the first XP upload is capped at 30000', a.j.me.xp);
ok(a.j.me.lv === gameLv(30000), 'the server level matches the game\'s own level curve at 30000 XP', [a.j.me.lv, gameLv(30000)]);
ok(!JSON.stringify(a.j).includes(kA), 'the private key is never sent back');
for (const xp of [0, 149, 150, 299, 2000, 29999]) {
  const k = rnd(32); const x = await call(k, 'hb', { nm: 'Lv' + xp, xp });
  ok(x.j.me.lv === gameLv(xp) && x.j.me.xp === xp, 'XP ' + xp + ' is level ' + gameLv(xp) + ' on both sides', x.j.me);
}
await sleep(100);
let g = await call(kA, 'hb', { nm: 'Changed', xp: 5 });
ok(g.j.me.xp === 30000, 'a check-in straight after the last one is ignored (4 s gap, 300 ms here)', g.j.me);
await sleep(400);
g = await call(kA, 'hb', { nm: 'Alice', xp: 0 });
ok(g.j.me.xp === 30000, 'XP never goes down', g.j.me);
await sleep(400);
const kG = rnd(32);
await call(kG, 'hb', { nm: 'Grow', xp: 100 });
await sleep(400);
g = await call(kG, 'hb', { nm: 'Grow', xp: 100000 });
ok(g.j.me.xp > 100 && g.j.me.xp < 1200, 'a jump far beyond what time allows is cut back', g.j.me);
await sleep(400);
const kN = rnd(32);
g = await call(kN, 'hb', { nm: '<b>Al</b>"ice"; DROP', xp: 10, room: 'evil room' });
ok(g.status === 200 && g.j.ok, 'odd names are accepted');
await sleep(400);
g = await call(kA, 'hb', { nm: 'Alice', xp: 30000, room: 'evil room' });
await sleep(400);

console.log('== friend requests');
const b = await call(kB, 'hb', { nm: 'Bobby', xp: 500, c: 0xff4d4d, room: 'main-1' });
const codeA = (await call(kA, 'hb', { nm: 'Alice' })).j.me.code, codeB = b.j.me.code;
await sleep(400);
let x = await call(kA, 'add', { to: codeB });
ok(x.j.ok && x.j.out.length === 1 && x.j.out[0].code === codeB, 'Alice asks Bobby by code and sees the request waiting', x.j);
x = await call(kN, 'add', { to: codeB });
ok(x.j.ok, 'the rider with the odd name asks Bobby too');
ok(x.j.out.every((o) => !('room' in o) && !('on' in o)), 'a waiting request shows no online status or room');
x = await call(kB, 'hb', { nm: 'Bobby', xp: 500, room: 'main-1' });
const qa = x.j.reqs.find((q) => q.code === codeA), qn = x.j.reqs.find((q) => q.code !== codeA);
ok(x.j.reqs.length === 2 && qa && qa.nm === 'Alice', 'Bobby sees the request from Alice', x.j.reqs);
ok(qn && !/[<>";]/.test(qn.nm), 'and the odd name was cleaned', qn);
ok(x.j.friends.length === 0, 'they are not friends yet');
x = await call(kA, 'hb', { nm: 'Alice' });
ok(x.j.friends.length === 0, 'Alice cannot see where Bobby is until he accepts', x.j.friends);
const aid = qa.id;
x = await call(kB, 'acc', { id: aid });
ok(x.j.ok && x.j.friends.length === 1 && x.j.friends[0].on === 1 && x.j.friends[0].room === '', 'Bobby accepts: Alice is a friend (her odd room name was dropped)', x.j.friends);
await sleep(400);
x = await call(kA, 'hb', { nm: 'Alice', room: 'lb-abcd' });
ok(x.j.friends.length === 1 && x.j.friends[0].nm === 'Bobby' && x.j.friends[0].room === 'main-1' && x.j.friends[0].lv === gameLv(500), 'Alice now sees Bobby online in his arena, with his level', x.j.friends);
await sleep(400);
x = await call(kB, 'hb', { nm: 'Bobby', room: 'main-1' });
ok(x.j.friends[0].room === 'lb-abcd', 'and Bobby sees Alice in her private match', x.j.friends[0]);
await sleep(400);
x = await call(kB, 'hb', { nm: 'Bobby', xp: 500, room: 'main-1', hide: 1 });
x = await call(kA, 'hb', { nm: 'Alice', room: 'lb-abcd' });
ok(x.j.friends[0].on === 0 && x.j.friends[0].room === '', 'a rider who hides shows as offline with no room', x.j.friends[0]);
x = await call(kA, 'add', { to: codeB });
ok(x.j.ok === false && x.j.err === 'already', 'adding a friend you already have is refused', x.j.err);
x = await call(kA, 'add', { to: codeA });
ok(x.j.err === 'self', 'adding your own code is refused', x.j.err);
x = await call(kA, 'add', { to: 'QQQQQQ' });
ok(x.j.err === 'notfound', 'an unknown code is not found', x.j.err);
x = await call(kA, 'add', { to: 'abc' });
ok(x.j.err === 'notfound', 'a malformed code is not found', x.j.err);
await sleep(4500);
x = await call(kA, 'hb', { nm: 'Alice', room: 'lb-abcd' });
ok(x.j.friends[0].on === 0, 'a friend who stops checking in goes offline', x.j.friends[0]);

console.log('== decline, mutual add and remove');
await call(kC, 'hb', { nm: 'Cara', xp: 10 });
await sleep(400);
x = await call(kC, 'add', { to: codeA });
ok(x.j.ok && x.j.out.length === 1, 'Cara asks Alice');
x = await call(kA, 'hb', { nm: 'Alice' });
const cid = x.j.reqs[0] && x.j.reqs[0].id;
x = await call(kA, 'dec', { id: cid });
ok(x.j.ok && x.j.reqs.length === 0, 'Alice declines and the request is gone');
x = await call(kC, 'hb', { nm: 'Cara' });
ok(x.j.out.length === 1 && x.j.friends.length === 0, 'Cara still sees it as waiting (a decline is silent)', x.j.out);
x = await call(kC, 'add', { to: codeA });
x = await call(kA, 'hb', { nm: 'Alice' });
ok(x.j.reqs.length === 0, 'asking again does not bring it back', x.j.reqs);
x = await call(kA, 'acc', { id: cid });
ok(x.j.ok === false && x.j.err === 'gone', 'a declined request cannot be accepted later', x.j.err);
const d = await call(kD, 'hb', { nm: 'Dan' }), e = await call(kE, 'hb', { nm: 'Eve' });
await sleep(400);
await call(kD, 'add', { to: e.j.me.code });
x = await call(kE, 'add', { to: d.j.me.code });
ok(x.j.ok && x.j.friends.length === 1 && x.j.reqs.length === 0, 'when both ask each other they become friends at once', x.j);
x = await call(kD, 'hb', { nm: 'Dan' });
ok(x.j.friends.length === 1 && x.j.out.length === 0, 'and it is the same for the other side', x.j);
x = await call(kD, 'rm', { id: x.j.friends[0].id });
ok(x.j.friends.length === 0, 'removing a friend empties the list');
x = await call(kE, 'hb', { nm: 'Eve' });
ok(x.j.friends.length === 0, 'on both sides', x.j.friends);

console.log('== limits');
const kF = rnd(32);
await call(kF, 'hb', { nm: 'Flood' });
let slow = 0;
const rs = await Promise.all(Array.from({ length: 200 }, () => raw({ k: kF, a: 'add', to: 'ABCDEF' })));
for (const q of rs) if (q.status === 429) slow++;
ok(slow > 0, 'too many calls from one address are asked to slow down (429)', slow);

console.log(fails ? '\n' + fails + ' FAILED' : '\nALL OK');
process.exit(fails ? 1 : 0);

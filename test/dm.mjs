/* Direct messages and add-by-id: the /fr route against a running dev server.
   Start the server with short limits:
     npx wrangler dev --port 8799 --var HUB_GAP_MS:300 --var HUB_ONLINE_MS:4000 --var DM_GAP_MS:300 --var DM_UNREAD_MAX:5 --var DM_PER_MIN:12 --var DM_KEEP:8
   then:  BASE=http://localhost:8799 node test/dm.mjs
   Each rider here uses its own made-up network address (CF-Connecting-IP) so the per-address allowance of the other tests is not used up. */
import { createHash } from 'node:crypto';

const BASE = process.env.BASE || 'http://localhost:8799';
let fails = 0;
const ok = (c, m, x) => { if (!c) { fails++; console.log('  FAIL', m, x !== undefined ? JSON.stringify(x) : ''); } else console.log('  ok  ', m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rnd = (n) => Array.from({ length: n }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join('');
const idOf = (k) => createHash('sha256').update('gr1:' + k).digest('hex').slice(0, 16);
const ipOf = new Map();
const call = async (k, a, extra = {}) => {
  if (!ipOf.has(k)) ipOf.set(k, '10.' + Math.floor(Math.random() * 250) + '.' + Math.floor(Math.random() * 250) + '.' + Math.floor(Math.random() * 250));
  const r = await fetch(BASE + '/fr', { method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ipOf.get(k) }, body: JSON.stringify({ k, a, ...extra }) });
  return { status: r.status, j: await r.json().catch(() => null) };
};
const GAP = 350;

console.log('== add a rider by their leaderboard id');
const kA = rnd(32), kB = rnd(32), kC = rnd(32), kD = rnd(32), kE = rnd(32);
const idA = idOf(kA), idB = idOf(kB), idC = idOf(kC), idD = idOf(kD), idE = idOf(kE);
for (const [k, n] of [[kA, 'Alice'], [kB, 'Bobby'], [kC, 'Cara'], [kD, 'Dan'], [kE, 'Eve']]) { const r = await call(k, 'hb', { nm: n, xp: 100 }); if (!r.j.ok) console.log('hb failed', r.j); }
await sleep(GAP);
let x = await call(kA, 'addid', { id: idB });
ok(x.j.ok && x.j.out.length === 1 && x.j.out[0].id === idB, 'Alice asks Bobby using the id from the leaderboard', x.j);
x = await call(kB, 'hb', { nm: 'Bobby' });
ok(x.j.reqs.length === 1 && x.j.reqs[0].id === idA && x.j.reqs[0].nm === 'Alice', 'Bobby sees the request, and the id is the same hash the game computes', x.j.reqs);
x = await call(kB, 'addid', { id: idA });
ok(x.j.ok && x.j.friends.length === 1 && x.j.friends[0].id === idA, 'when Bobby asks back they are friends at once', x.j);
x = await call(kA, 'addid', { id: idB });
ok(x.j.err === 'already', 'asking again is refused as already friends', x.j.err);
x = await call(kA, 'addid', { id: idA });
ok(x.j.err === 'self', 'adding yourself is refused', x.j.err);
x = await call(kA, 'addid', { id: '0123456789abcdef' });
ok(x.j.err === 'notfound', 'an id nobody has is not found', x.j.err);
for (const bad of ['xyz', 12, null, '0123456789ABCDEF', "0123456789abcde'"]) { x = await call(kA, 'addid', { id: bad }); ok(x.j.err === 'notfound', 'a malformed id is not found: ' + JSON.stringify(bad), x.j.err); }

console.log('== sending and reading');
let m = await call(kA, 'msg', { to: idB, tx: 'hello Bobby' });
ok(m.j.ok && m.j.unread === 0, 'Alice sends a message to a friend', m.j);
x = await call(kB, 'hb', { nm: 'Bobby' });
const fa = x.j.friends.find((f) => f.id === idA);
ok(x.j.unread === 1 && fa && fa.un === 1 && fa.lm === 'hello Bobby' && fa.ux > 0, 'Bobby has 1 unread with a preview, with no need to be online when it was sent', [x.j.unread, fa]);
x = await call(kA, 'hb', { nm: 'Alice' });
ok(x.j.unread === 0 && !('un' in x.j.friends[0]), 'the sender has nothing unread', x.j.friends[0]);
x = await call(kB, 'th', { id: idA });
ok(x.j.ok && x.j.th && x.j.th.msgs.length === 1 && x.j.th.msgs[0].tx === 'hello Bobby' && x.j.th.msgs[0].me === 0, 'Bobby opens the conversation and reads it', x.j.th);
ok(x.j.unread === 0 && !('un' in x.j.friends.find((f) => f.id === idA)), 'opening it marks it read', x.j.friends);
await sleep(GAP);
m = await call(kB, 'msg', { to: idA, tx: 'hi Alice' });
x = await call(kA, 'th', { id: idB });
ok(x.j.th.msgs.length === 2 && x.j.th.msgs[0].me === 1 && x.j.th.msgs[0].rd === 1 && x.j.th.msgs[1].me === 0 && x.j.th.msgs[1].tx === 'hi Alice', 'the thread shows both sides in order, mine marked as read by Bobby', x.j.th.msgs);
const lastN = x.j.th.msgs[1].n;
await sleep(GAP);
await call(kB, 'msg', { to: idA, tx: 'again' });
x = await call(kA, 'th', { id: idB, since: lastN });
ok(x.j.th.msgs.length === 1 && x.j.th.msgs[0].tx === 'again', 'polling with since only brings the new message', x.j.th.msgs);

console.log('== who can message whom');
x = await call(kC, 'msg', { to: idA, tx: 'hello stranger' });
ok(x.j.ok === false && x.j.err === 'nofriend', 'a rider who is not a friend cannot send', x.j.err);
x = await call(kC, 'th', { id: idA });
ok(x.j.ok === false && x.j.err === 'nofriend' && !x.j.th, 'or read a conversation', x.j.err);
await call(kA, 'addid', { id: idC }); await sleep(GAP);
x = await call(kC, 'msg', { to: idA, tx: 'only asked' });
ok(x.j.err === 'nofriend', 'a pending request is not enough', x.j.err);
x = await call(kA, 'msg', { to: idA, tx: 'to me' });
ok(x.j.err === 'nofriend', 'no messages to yourself', x.j.err);
x = await call(kA, 'msg', { to: 'nothex', tx: 'x' });
ok(x.j.err === 'nofriend', 'a bad id is refused', x.j.err);

console.log('== message content');
await sleep(GAP);
x = await call(kA, 'msg', { to: idB, tx: '   ' });
ok(x.j.err === 'empty', 'an empty message is refused', x.j.err);
x = await call(kA, 'msg', { to: idB, tx: 12345 });
ok(x.j.err === 'empty', 'a non-text message is refused', x.j.err);
await sleep(GAP);
x = await call(kA, 'msg', { to: idB, tx: 'you are a fucking idiot' });
ok(x.j.err === 'bad', 'the language filter blocks it', x.j.err);
await sleep(GAP);
x = await call(kA, 'msg', { to: idB, tx: 'a'.repeat(500) });
ok(x.j.ok, 'a long message is accepted');
x = await call(kB, 'th', { id: idA });
const longM = x.j.th.msgs.find((q) => q.tx.startsWith('aaaa'));
ok(longM && longM.tx.length === 200, 'and cut to 200 characters', longM && longM.tx.length);
await sleep(GAP);
await call(kA, 'msg', { to: idB, tx: 'tab\there\nnew\u0000line <b>bold</b>' });
x = await call(kB, 'th', { id: idA });
const odd = x.j.th.msgs[x.j.th.msgs.length - 1];
ok(odd.tx === 'tab here new line <b>bold</b>', 'control characters become spaces (the game shows text as plain text)', odd);

console.log('== limits');
await sleep(GAP);
x = await call(kA, 'msg', { to: idB, tx: 'one' });
x = await call(kA, 'msg', { to: idB, tx: 'two right away' });
ok(x.j.err === 'slow', 'two messages straight after each other: the second waits', x.j.err);
await sleep(GAP);
// unread cap is 5 here: Dan fills Eve's inbox
await call(kD, 'addid', { id: idE }); await call(kE, 'addid', { id: idD }); await sleep(GAP);
const res = [];
for (let i = 0; i < 6; i++) { x = await call(kD, 'msg', { to: idE, tx: 'n' + i }); res.push(x.j.ok ? 'ok' : x.j.err); await sleep(GAP); }
ok(res.slice(0, 5).every((r) => r === 'ok') && res[5] === 'full', 'a friend with 5 unread messages from you gets no more until they read', res);
x = await call(kE, 'hb', { nm: 'Eve' });
ok(x.j.friends[0].un === 5 && x.j.unread === 5 && x.j.friends[0].lm === 'n4', 'the receiver sees the count and the newest as preview', x.j.friends[0]);
await call(kE, 'th', { id: idD });
x = await call(kD, 'msg', { to: idE, tx: 'after reading' });
ok(x.j.ok, 'after they read, sending works again');
// history keeps the newest 8 here
await sleep(GAP);
await call(kE, 'th', { id: idD });
for (let i = 0; i < 4; i++) { await call(kD, 'msg', { to: idE, tx: 'k' + i }); await sleep(GAP); await call(kE, 'th', { id: idD }); }
x = await call(kE, 'th', { id: idD });
ok(x.j.th.msgs.length === 8 && x.j.th.msgs[7].tx === 'k3' && x.j.th.msgs[0].tx !== 'n0', 'only the newest 8 messages are kept (8 on this test server, 100 on the real one)', x.j.th.msgs.map((q) => q.tx));
// per minute: 12 here
const kP = rnd(32), kQ = rnd(32), idQ = idOf(kQ);
await call(kP, 'hb', { nm: 'Pat' }); await call(kQ, 'hb', { nm: 'Quin' }); await sleep(GAP);
await call(kP, 'addid', { id: idQ }); await call(kQ, 'addid', { id: idOf(kP) }); await sleep(GAP);
const per = [];
for (let i = 0; i < 14; i++) { x = await call(kP, 'msg', { to: idQ, tx: 'p' + i }); per.push(x.j.ok ? 'ok' : x.j.err); await call(kQ, 'th', { id: idOf(kP) }); await sleep(GAP); }
ok(per.slice(0, 12).every((r) => r === 'ok') && per.slice(12).every((r) => r === 'slow'), 'a rider can send 12 messages a minute on this test server (20 on the real one)', per);

console.log('== removing a friend');
x = await call(kA, 'rm', { id: idB });
ok(x.j.ok && !x.j.friends.some((f) => f.id === idB), 'Alice removes Bobby');
x = await call(kB, 'th', { id: idA });
ok(x.j.err === 'nofriend', 'the conversation is closed for both', x.j.err);
await call(kA, 'addid', { id: idB }); await call(kB, 'addid', { id: idA });
x = await call(kB, 'th', { id: idA });
ok(x.j.ok && x.j.th.msgs.length === 0, 'if they become friends again the old messages are gone', x.j.th);

console.log(fails ? '\n' + fails + ' FAILED' : '\nALL OK');
process.exit(fails ? 1 : 0);

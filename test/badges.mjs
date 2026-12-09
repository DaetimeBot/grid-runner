/* Profile badges (2.35): the hub keeps each rider's tournament wins (tw) and daily challenge streak (ds, counted by the server from the
   last challenge day the game reports, dd), and friends see them along with the exclusives (ex) and Claude wins (cw).
   Start a dev server with a fresh state and a short profile gap:
     npx wrangler dev --port 8799 --var HUB_GAP_MS:300 --var ACCT_OFF:1
   then:  BASE=http://localhost:8799 node test/badges.mjs */
import { readFileSync } from 'node:fs';

const BASE = process.env.BASE || 'http://localhost:8799';
let fails = 0;
const ok = (c, m, x) => { if (!c) { fails++; console.log('  FAIL', m, x !== undefined ? JSON.stringify(x) : ''); } else console.log('  ok  ', m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rnd = (n) => Array.from({ length: n }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join('');
const call = async (k, a, extra = {}) => { const r = await fetch(BASE + '/fr', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ k, a, ...extra }) }); return { status: r.status, j: await r.json().catch(() => null) }; };
const hb = async (k, extra = {}) => { await sleep(380); return (await call(k, 'hb', { nm: 'Tester', xp: 100, c: 0x19e6ff, room: '', hide: 0, ...extra })).j; };
const today = Math.floor((Date.now() - 9 * 3600000) / 86400000);

console.log('== the game and the hub use the same challenge day');
const html = readFileSync(new URL('../game/grid-runner.html', import.meta.url), 'utf8');
const hub = readFileSync(new URL('../src/hub.js', import.meta.url), 'utf8');
ok(/function chDayN\(t\)\s*\{\s*return Math\.floor\(\(\(t \|\| Date\.now\(\)\) - 9 \* 36e5\) \/ 864e5\);\s*\}/.test(html), 'the game counts days from 09:00 UTC');
ok(/chDay = \(t\) => Math\.floor\(\(t - 9 \* 3600000\) \/ 86400000\)/.test(hub), 'and so does the hub');
ok(/tw: myTw\(\),\s*dd: stkLoad\(\)\.d,\s*ds: STK\.n/.test(html), 'the game sends tw, dd and (2.57) its own streak ds with every check-in');

console.log('== tournament wins');
const A = rnd(32), B = rnd(32), C = rnd(32);
let j = await hb(A, { tw: 3 });
ok(j.me.tw === 3, 'the first report is taken as it is', j.me);
j = await hb(A, { tw: 2 });
ok(j.me.tw === 3, 'it never goes down', j.me);
j = await hb(A, { tw: 50 });
ok(j.me.tw === 4, 'a big jump is held to one more win at a time', j.me);
j = await hb(A, { tw: 5 });
ok(j.me.tw === 5, 'one more win is taken', j.me);
j = await hb(C, { tw: 9999 });
ok(j.me.tw === 50, 'a brand-new rider cannot claim more than 50', j.me);

console.log('== the daily challenge streak');
j = await hb(A, { dd: today - 1 });
ok(j.me.ds === 1 && j.me.dd === today - 1, 'a challenge finished yesterday starts a streak of 1', j.me);
j = await hb(A, { dd: today });
ok(j.me.ds === 2 && j.me.dd === today, 'and today makes it 2', j.me);
j = await hb(A, { dd: today });
ok(j.me.ds === 2, 'reporting the same day again changes nothing', j.me);
j = await hb(A, { dd: today + 5 });
ok(j.me.ds === 2 && j.me.dd === today, 'a day in the future is held to today', j.me);
j = await hb(A, { dd: today - 4 });
ok(j.me.ds === 2 && j.me.dd === today, 'an old day changes nothing', j.me);
j = await hb(A, {});
ok(j.me.ds === 2, 'a check-in without dd keeps it', j.me);
j = await hb(B, { dd: today - 3 });
ok(j.me.ds === 0, 'a last challenge day 3 days ago is no streak', j.me);
j = await hb(B, { dd: today });
ok(j.me.ds === 1, 'and the next one starts again at 1', j.me);

console.log('== days played offline count (2.57)');
const SEED_DS = +hub.match(/SEED_DS = (\d+)/)[1];
const dsNext = new Function('SEED_DS', 'return ' + hub.match(/export const dsNext = (\(ds, dd, ddIn, dsIn\) => [^\n]+);/)[1])(SEED_DS);
ok(dsNext(3, 100, 101, 0) === 4 && dsNext(3, 100, 104, 0) === 1, 'without the game streak: the next day adds one, a gap starts at 1');
ok(dsNext(3, 100, 104, 7) === 7, 'the game kept counting 4 offline days: the server takes its 7');
ok(dsNext(3, 100, 104, 50) === 7, 'but never more than the old streak plus the days since', dsNext(3, 100, 104, 50));
ok(dsNext(3, 100, 101, 1) === 4, 'a smaller game streak never shortens it');
ok(dsNext(0, 0, 100, 30) === SEED_DS && dsNext(0, 0, 100, 0) === 1, 'a first report is taken up to ' + SEED_DS + ' days');
const D = rnd(32), E = rnd(32);
let x;
x = await hb(D, { dd: today, ds: 30 });
ok(x.me.ds === SEED_DS, 'a new rider whose game says 30 days starts at ' + SEED_DS, x.me);
x = await hb(E, { dd: today - 1, ds: 2 });
ok(x.me.ds === 2, 'a rider seen first yesterday with a 2-day streak keeps it', x.me);
x = await hb(E, { dd: today, ds: 9 });
ok(x.me.ds === 3, 'and the next day it grows by one at most', x.me);

console.log('== friends see the badges');
const codeB = j.me.code;
await call(A, 'add', { to: codeB });
const rq = (await hb(B)).reqs.find((r) => r);
await call(B, 'acc', { id: rq.id });
j = await hb(A, { ex: 1, cw: 12 });
const fb = j.friends[0];
ok(fb && fb.tw === 0 && fb.ds === 1 && fb.cw === 0 && fb.ex === 0, 'Alice sees Bobby\'s badges (a 1-day streak, nothing else)', fb);
j = await hb(B);
const fa = j.friends[0];
ok(fa && fa.tw === 5 && fa.ds === 2 && fa.cw === 12 && fa.ex === 1, 'Bobby sees Alice\'s: 5 wins, a 2-day streak, 12 Claude wins, her exclusives', fa);

console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);

/* Nightly prime time and "Call riders on Discord" (2.37). Starts a stand-in for Discord on port 8791, then talks to a dev server started with
   the clock moved to 13 minutes before the next prime time (RALLY_SHIFT_MS, see the line printed by:  node test/rally.cjs --shift):
     npx wrangler dev --port 8782 --test-scheduled --var ACCT_OFF:1 --var DISCORD_TEST_URL:http://localhost:8791/hook \
       --var RIDE_GAP_MS:30000 --var RIDE_ALL_MS:2000 --var RALLY_SHIFT_MS:<shift>
     SITE=http://localhost:8782 node test/rally.cjs
   Needs Playwright with Chromium. */
const http = require('http');
const fs = require('fs');
const path = require('path');
const SITE = process.env.SITE || 'http://localhost:8782';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const ok = (c, m, x) => { if (!c) { fails++; console.log('  FAIL', m, x !== undefined ? JSON.stringify(x) : ''); } else console.log('  ok  ', m); };

/* the game's and the server's prime-time code, read out of the files so the two cannot drift apart */
const html = fs.readFileSync(path.join(__dirname, '../game/grid-runner.html'), 'utf8');
const rally = fs.readFileSync(path.join(__dirname, '../src/rally.js'), 'utf8');
const PRM = /const PRIME_H\s*=\s*(\d+),\s*PRIME_MIN\s*=\s*(\d+);/, gH = +(html.match(PRM) || [])[1], gM = +(html.match(PRM) || [])[2];
const sH = +(rally.match(/PRIME_H = (\d+), PRIME_MIN = (\d+)/) || [])[1], sM = +(rally.match(/PRIME_H = (\d+), PRIME_MIN = (\d+)/) || [])[2];
const gWin = new Function('PRIME_H', 'PRIME_MIN', (html.match(/(function primeWin\(t\)\s*\{[\s\S]*?\n\})\s*const primeOn/) || [])[1] + '\nreturn primeWin;')(gH, gM);
const DAY = 864e5, next = (t) => gWin(t).s;
/* the shift that puts the server 13 minutes before the next window (printed for the dev-server line) */
const shiftFor = (t) => next(t + 14 * 60000) - 13 * 60000 - t;
if (process.argv.includes('--shift')) { console.log(shiftFor(Date.now())); process.exit(0); }

const posts = [];
const srv = http.createServer((req, res) => { let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => { try { posts.push(JSON.parse(b)); } catch (e) {} res.writeHead(204); res.end(); }); });

(async () => {
  await new Promise((r) => srv.listen(8791, r));
  console.log('== the game and the server agree');
  ok(gH === sH && gM === sM && gH >= 0 && gM > 0, 'the same prime-time hours in the game and on the server', [gH, gM, sH, sM]);
  const base = Date.UTC(2026, 11, 7, 0, 0, 0);
  const w1 = gWin(base + 3600000);
  ok(w1.s === base + gH * 3600000 && w1.e === w1.s + gM * 60000, 'before it starts, the window is today\'s', [w1.s - base, w1.e - base]);
  ok(gWin(base + gH * 3600000 + 60000).s === w1.s, 'during it, it is the one that is on');
  ok(gWin(base + gH * 3600000 + gM * 60000).s === w1.s + DAY, 'right after it, it is tomorrow\'s');
  ok(gWin(base + 23 * 3600000).s === w1.s + DAY, 'late in the day, it is tomorrow\'s');
  ok(new Date(w1.s).getUTCHours() === 2 && gM === 60, 'it is 02:00 to 03:00 UTC (5 PM Alaska time)');

  console.log('== prime-time posts (the server clock is 13 minutes before a window)');
  const cron = () => fetch(SITE + '/__scheduled?cron=' + encodeURIComponent('* * * * *'));
  await cron(); await sleep(1500);
  const pre = posts.filter((p) => /Prime time\*\* starts/.test(p.content));
  ok(pre.length === 1 && /Double XP/.test(pre[0].content) && /<t:\d+:R>/.test(pre[0].content) && pre[0].allowed_mentions && pre[0].allowed_mentions.parse.length === 0, 'Discord hears 15 minutes ahead, with a time that shows in each reader\'s own clock', posts.map((p) => p.content));
  await cron(); await cron(); await sleep(1500);
  ok(posts.filter((p) => /Prime time/.test(p.content)).length === 1, 'and only once');

  console.log('== Call riders on Discord');
  let r = await fetch(SITE + '/ride', { method: 'POST', body: JSON.stringify({ nm: 'Ghost', room: 'main-1' }) });
  ok((await r.json()).e === 'notin', 'a name that is not riding in that arena is refused');
  r = await fetch(SITE + '/ride', { method: 'POST', body: JSON.stringify({ nm: 'Ghost', room: 'lb-abcd' }) });
  ok(r.status === 400, 'a private match cannot be called', r.status);
  r = await fetch(SITE + '/ride', { method: 'POST', headers: { Origin: 'https://evil.example' }, body: JSON.stringify({ nm: 'Ghost', room: 'main-1' }) });
  ok(r.status === 403, 'another site cannot call', r.status);

  const { chromium } = require('playwright');
  const b = await chromium.launch({ args: ['--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const mk = async (name) => { const c = await b.newContext({ viewport: { width: 1100, height: 760 } }); await c.addInitScript((n) => { try { localStorage.setItem('gr-name', n); } catch (e) {} }, name); const p = await c.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.errs = errs; await p.goto(SITE + '/'); await sleep(1500); return p; };
  const A = await mk('Zed');
  const box = await A.evaluate(() => ({ hidden: $('prm').hidden, t: $('prm').innerText.replace(/\s+/g, ' '), on: $('prm').classList.contains('on') }));
  ok(!box.hidden && /NIGHTLY PRIME TIME/.test(box.t) && /your time/.test(box.t) && !box.on, 'the main menu shows when prime time is, in the rider\'s own time', box);
  ok(await A.evaluate(() => xpMul()) === 1 + (await A.evaluate(() => dxpOn() ? 1 : 0)), 'outside prime time XP is not doubled by it');
  await A.evaluate(() => { const real = Date.now; const w = primeWin(); Date.now = () => w.s + 60000; prmUi(); window.__x = xpMul(); window.__t = $('prm').innerText; Date.now = real; prmUi(); });
  const inT = await A.evaluate(() => ({ x: window.__x, t: window.__t.replace(/\s+/g, ' '), dx: dxpOn() }));
  ok(inT.x === (inT.dx ? 3 : 2) && /PRIME TIME/.test(inT.t) && /Ends in/.test(inT.t), 'during prime time all XP is doubled (3x with Double XP week) and the box says when it ends', inT);
  await A.evaluate(() => { document.getElementById('go').click(); });
  await A.waitForFunction(() => run && P.alive, null, { timeout: 15000 });
  await sleep(1500);
  await A.keyboard.press('Escape');
  await A.waitForFunction(() => menuOpen, null, { timeout: 5000 });
  const card = await A.evaluate(() => { const e = document.getElementById('pzride'); return e ? e.innerText.replace(/\s+/g, ' ') : null; });
  ok(card && /Want company\?/.test(card) && /Call riders on Discord/.test(card), 'the menu in a public arena has Call riders on Discord', card);
  let said = '';
  for (let i = 0; i < 12; i++) {
    await A.click('#pzride button');
    await A.waitForFunction(() => !/Posting/.test(document.querySelector('#pzride button').textContent), null, { timeout: 8000 });
    said = await A.evaluate(() => document.getElementById('pzride').innerText.replace(/\s+/g, ' '));
    if (!/Ride for a few seconds/.test(said)) break;
    await sleep(2000); /* the arena tells the server who is riding every 15 seconds */
  }
  const call = posts.find((p) => /Zed\*\* is riding in the arena right now and wants company/.test(p.content));
  ok(/Posted in Discord/.test(said) && call && call.allowed_mentions.parse.length === 0, 'pressing it posts in Discord with the rider\'s name', { said, posts: posts.map((p) => p.content) });
  ok(await A.evaluate(() => document.querySelector('#pzride button').disabled), 'and the button is done for now');
  r = await A.evaluate(async () => (await fetch('/ride', { method: 'POST', body: JSON.stringify({ nm: myName, room: curRoom() }) })).json());
  ok(r.e === 'wait' && r.s > 0, 'calling again right away is asked to wait', r);
  const B = await mk('Yan');
  await B.evaluate(() => { document.getElementById('go').click(); });
  await B.waitForFunction(() => run && P.alive, null, { timeout: 15000 });
  let rb = null;
  for (let i = 0; i < 12; i++) { rb = await B.evaluate(async () => (await fetch('/ride', { method: 'POST', body: JSON.stringify({ nm: myName, room: curRoom() }) })).json()); if (rb.e !== 'notin') break; await sleep(2000); }
  ok(rb && rb.e === 'wait', 'another rider from the same address waits too (one call an hour per address)', rb);
  await sleep(((rb && rb.s) || 30) * 1000 + 800); /* the test server waits 30 seconds instead of an hour: wait out what it says is left */
  rb = await B.evaluate(async () => (await fetch('/ride', { method: 'POST', body: JSON.stringify({ nm: myName, room: curRoom() }) })).json());
  ok(rb && rb.ok && posts.some((p) => /Yan\*\* is riding/.test(p.content)), 'once the wait is over they can call', rb);
  ok(A.errs.length === 0 && B.errs.length === 0, 'no page errors', [...A.errs, ...B.errs]);
  await b.close(); srv.close();
  console.log(fails ? `\n${fails} FAILED` : '\nall passed');
  process.exit(fails ? 1 : 0);
})();

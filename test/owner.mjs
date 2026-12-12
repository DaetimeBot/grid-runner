/* The Owner tag (2.73). Only the arena sets ow on a rider's presence, after the rider's browser showed a key that hashes to an owner's id.
   Against a dev server that treats the test key below as the owner:
     npx wrangler dev --port 8798 --var OWNER_IDS:d5177b09dd3971a1 --var ACCT_OFF:1
     BASE=http://localhost:8798 node test/owner.mjs
   Needs Node 22 (WebSocket) and Playwright (a browser tab watches the owner join and leave). SHOTS=<folder> saves screenshots. */
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://localhost:8798';
const WS = BASE.replace(/^http/, 'ws') + '/ws';
const OWNER_KEY = 'dailyowner0000000000000000'; /* its rider id is d5177b09dd3971a1 */
let fails = 0;
const ok = (c, m, x) => { if (!c) { fails++; console.log('  FAIL', m, x !== undefined ? JSON.stringify(x) : ''); } else console.log('  ok  ', m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(f, ms = 8000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await f()) return true; } catch (e) {} await sleep(100); } return false; }

console.log('== the owner id is the same in the page and the server');
const srvIds = fs.readFileSync(new URL('../src/owner.js', import.meta.url), 'utf8').match(/OWNER_IDS = \[([^\]]*)\]/)[1];
const shimIds = fs.readFileSync(new URL('../client/shim.js', import.meta.url), 'utf8').match(/OWN = \{ ids: \[([^\]]*)\]/)[1];
ok(srvIds === shimIds && /85d4b1887c74fe34/.test(srvIds), 'src/owner.js and client/shim.js agree (Cook)', [srvIds, shimIds]);

/* a raw connection to a room: its presence as the others see it */
function conn(room, u, pres) {
  return new Promise((res, rej) => {
    const ws = new WebSocket(WS + '?r=' + room), c = { ws, id: '', peers: new Map() };
    ws.onopen = () => ws.send(JSON.stringify({ t: 'h', u, p: pres }));
    ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.t === 'w') { c.id = m.id; for (const q of m.peers) c.peers.set(q.id, q.p); res(c); }
      if (m.t === 'j') c.peers.set(m.id, m.p);
      if (m.t === 'l') c.peers.delete(m.id);
      if (m.t === 'u') for (const [id, p] of m.u) if (c.peers.has(id)) Object.assign(c.peers.get(id), p);
    };
    ws.onerror = rej;
    setTimeout(() => rej(new Error('no hello')), 8000);
  });
}
const send = (c, o) => c.ws.send(JSON.stringify(o));
const owOf = (watch, c) => (watch.peers.get(c.id) || {}).ow | 0;

console.log('== nobody can give themselves the tag');
const room = 'lb-own' + Math.floor(Math.random() * 90 + 10);
const W = await conn(room, 'uwatch', { nm: 'Watcher' });
const F = await conn(room, 'ufake', { nm: 'Faker', ow: 1 });
await sleep(400);
ok(W.peers.has(F.id) && owOf(W, F) === 0, 'ow in the hello is dropped');
send(F, { t: 'p', d: { ow: 1, nm: 'Faker' } });
await sleep(600);
ok(owOf(W, F) === 0, 'ow in a presence update is dropped');
send(F, { t: 'o', k: 'x'.repeat(26) });
await sleep(600);
ok(owOf(W, F) === 0, 'a key that is not the owner\'s gives nothing');
send(F, { t: 'o', k: 'd5177b09dd3971a1' });
await sleep(600);
ok(owOf(W, F) === 0, 'the public id is not the key');

console.log('== the owner\'s key does');
const O = await conn(room, 'uowner', { nm: 'Cook' });
send(O, { t: 'o', k: OWNER_KEY });
ok(await until(() => owOf(W, O) === 1, 3000), 'everyone in the room sees the owner tag');
send(O, { t: 'p', d: { ow: 0 } });
await sleep(500);
ok(owOf(W, O) === 1, 'the owner cannot drop it by a presence update either (only by name)');
send(O, { t: 'o', k: '' });
ok(await until(() => owOf(W, O) === 0, 3000), 'switching to another name takes it away');
send(O, { t: 'o', k: OWNER_KEY });
ok(await until(() => owOf(W, O) === 1, 3000), 'and back');
const late = await conn(room, 'ulate', { nm: 'Late' });
await sleep(300);
ok((late.peers.get(O.id) || {}).ow === 1, 'a rider who joins later sees it too');
for (let i = 0; i < 6; i++) send(F, { t: 'o', k: 'y'.repeat(26) });
await sleep(600);
ok(F.ws.readyState === 1 || F.ws.readyState === 3, 'too many tries is treated as flooding (no crash)');
for (const c of [W, F, O, late]) try { c.ws.close(); } catch (e) {}

console.log('== in the game');
const b = await chromium.launch({ args: ['--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await b.newContext({ viewport: { width: 1100, height: 650 } });
await ctx.addInitScript(() => { try { localStorage.setItem('gr-name', 'Viewer'); } catch (e) {} });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
await page.goto(BASE + '/');
await until(() => page.evaluate(() => window.GR_NET && GR_NET.state === 'online'), 15000);
ok(await page.evaluate(() => Array.isArray(GR_OWN.ids) && GR_OWN.me() === false), 'a normal rider is not the owner');
await page.evaluate(() => { for (const id of ['wnp', 'rwd']) { const e = document.getElementById(id); if (e) e.style.display = 'none'; } document.getElementById('go').click(); });
await until(() => page.evaluate(() => run === true), 15000);
await sleep(4500); /* past the quiet moment after joining */
/* the owner rides beside the viewer: find the viewer's position and room from its own presence */
const at = await page.evaluate(() => [P.p.x, P.p.z, P.a]);
const roomName = await page.evaluate(() => 'main-' + (GR_NET.shard || 1));
const OC = await conn(roomName, 'uowner2', { nm: 'Cook', col: 0x19e6ff, lv: 56, me: [at[0] + 14, at[1] + 30, at[2], 0, 1, 3, 0] });
send(OC, { t: 'o', k: OWNER_KEY });
const sawJoin = await until(() => page.evaluate(() => [...document.querySelectorAll('#ann .an.ow')].some((e) => /owner, Cook, joined the server/.test(e.textContent))), 6000);
ok(sawJoin, 'a gold banner: the owner joined the server', { roomName });
ok(await until(() => page.evaluate(() => [...remotes.values()].some((c) => c.ow === 1 && c.nm === 'Cook')), 4000), 'the owner\'s bike knows it is the owner (name tag star and OWNER)');
ok(await page.evaluate(() => { const d = document.createElement('div'); fillRows(d, [{ n: 'Cook', k: 3, ow: 1, lv: 56 }]); return !!d.querySelector('.own'); }), 'the in-match board shows the Owner tag');
ok(await page.evaluate(() => { gMe = gMe || 'zz'; return !!gRowEl({ id: GR_OWN.ids[0], nm: 'Cook', txt: '448', lv: 56 }, 0).querySelector('.own') && !gRowEl({ id: 'aaaaaaaaaaaaaaaa', nm: 'Pump', txt: '9', lv: 3 }, 1).querySelector('.own'); }), 'the leaderboard row of the owner\'s id has the Owner tag, others do not');
if (process.env.SHOTS) {
  await page.evaluate(() => { const c = [...remotes.values()].find((x) => x.ow); if (c && c.tag) { const cv = c.tag.userData.cv; window.__tag = cv.toDataURL(); } });
  await page.screenshot({ path: process.env.SHOTS + '/owner-joined.png' });
  const tag = await page.evaluate(() => window.__tag || '');
  if (tag) fs.writeFileSync(process.env.SHOTS + '/owner-tag.png', Buffer.from(tag.split(',')[1], 'base64'));
}
OC.ws.close();
ok(await until(() => page.evaluate(() => [...document.querySelectorAll('#ann .an.ow')].some((e) => /left the server/.test(e.textContent))), 9000), 'and a banner when the owner leaves');
ok(!errs.length, 'no errors in the page', errs);
await b.close();
console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
process.exit(fails ? 1 : 0);

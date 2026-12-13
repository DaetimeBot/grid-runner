/* The owner's moderation and info tools (2.75): warn, chat log, name reset, bans that follow the rider, live stats, rider cards. Against the
   same dev server as test/admin.mjs (run that one first or alone, either works; a fresh local state is best):
     npx wrangler dev --port 8796 --var OWNER_IDS:d5177b09dd3971a1 --var ACCT_OFF:1 --var DISCORD_TEST_URL:http://localhost:8793/hook \
       --var DISCORD_API_TEST:http://localhost:8793 --var DISCORD_INTERACTIONS_TEST:1 --var DISCORD_BOT_TOKEN:test-token --var UNB_TOKEN:test-unb \
       --var HUB_GAP_MS:300 --var DAILY:0
     BASE=http://localhost:8796 node test/admin-tools.mjs
   Needs Node 22 and Playwright. SHOTS=<folder> saves screenshots. */
import http from 'node:http';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://localhost:8796';
const WS = BASE.replace(/^http/, 'ws') + '/ws';
const OWNER = 'dailyowner0000000000000000'; /* rider id d5177b09dd3971a1 */
let fails = 0;
const ok = (c, m, x) => { if (!c) { fails++; console.log('  FAIL', m, x !== undefined ? JSON.stringify(x) : ''); } else console.log('  ok  ', m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rnd = (n) => Array.from({ length: n }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join('');
const idOf = (k) => crypto.createHash('sha256').update('gr1:' + k).digest('hex').slice(0, 16);
async function until(f, ms = 6000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await f()) return true; } catch (e) {} await sleep(100); } return false; }

const srv = http.createServer((req, res) => { req.resume(); req.on('end', () => { res.writeHead(204); res.end(); }); });
await new Promise((r) => srv.listen(8793, r));

const post = async (path, o) => { const r = await fetch(BASE + path, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: BASE }, body: JSON.stringify(o) }); return { status: r.status, j: await r.json().catch(() => null) }; };
const adm = (o, k = OWNER) => post('/admin', { k, ...o });
/* a rider's connection; k: their private key, sent like the game does ({ t: 'o' }) */
function conn(room, u, nm, k) {
  return new Promise((res, rej) => {
    const ws = new WebSocket(WS + '?r=' + room), c = { ws, u, k, ev: [], chat: [], raw: [], x: 0, w: null, closed: false };
    ws.onopen = () => { ws.send(JSON.stringify({ t: 'h', u, p: { nm, me: [0, 0, 0, 0, 1, 0, 0] } })); if (k) ws.send(JSON.stringify({ t: 'o', k })); };
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      c.raw.push(e.data);
      if (m.t === 'w') { c.w = m; setTimeout(() => res(c), 300); }
      if (m.t === 'x') { c.x = m.c; res(c); }
      if (m.t === 'e' && m.k === 'adm') c.ev.push({ f: m.f, d: m.d });
      if (m.t === 'e' && m.k === 'chat') c.chat.push(m.d.t);
    };
    ws.onclose = () => { c.closed = true; res(c); };
    ws.onerror = () => {};
    setTimeout(() => rej(new Error('no answer')), 8000);
  });
}
const chat = (c, t) => c.ws.send(JSON.stringify({ t: 'e', k: 'chat', d: { t } }));
/* the last name another rider was shown for peer id (from the presence batches) */
function shownAs(c, id) {
  let nm = null;
  for (const s of c.raw) { const m = JSON.parse(s); if (m.t === 'u') for (const [i, p] of m.u) if (i === id && 'nm' in p) nm = p.nm; if (m.t === 'j' && m.id === id && m.p && m.p.nm) nm = m.p.nm; }
  return nm;
}

const R = { k: rnd(26), n: 'Rexx' + rnd(3) };
R.id = idOf(R.k);
await post('/fr', { k: R.k, a: 'hb', nm: R.n, xp: 900, c: 0, room: '', hide: 0 });
await post('/lb', { k: R.k, kills: 7, life: 30, nm: R.n, c: 0 });

console.log('== the arena knows each rider (from the key the game sends)');
const A = await conn('main-1', 'urex' + rnd(6), R.n, R.k), W = await conn('main-1', 'uwit' + rnd(6), 'Witness', rnd(26));
const who = (await adm({ a: 'who' })).j.list;
ok(who.some((r) => r.by === A.u && r.rid === R.id), 'the owner sees the rider id of who is online', who);
ok(!W.raw.some((s) => s.includes(R.id)), 'other riders never get it');

console.log('== warn');
ok((await adm({ a: 'warn', by: A.u, nm: R.n, m: 'Please stop blocking spawns' })).j.ok, 'warn a rider');
ok(await until(() => A.ev.some((e) => e.f === 'srv' && e.d.w === 'Please stop blocking spawns')), 'they get the warning, from the server');
await sleep(300);
ok(!W.ev.some((e) => e.d.w), 'nobody else does');
ok((await adm({ a: 'warn', by: 'unobody' + rnd(6), m: 'hi' })).j.e === 'gone', 'a rider who is not online cannot be warned');
ok((await adm({ a: 'warn', by: A.u, m: 'hi' }, rnd(26))).status === 403, 'only the owner can warn');

console.log('== the chat log');
chat(A, 'gg everyone');
await until(() => W.chat.includes('gg everyone'));
let cl = (await adm({ a: 'chat' })).j.list;
ok(cl.some((x) => x.m === 'gg everyone' && x.nm === R.n && x.by === A.u && x.id === R.id && x.room === 'main-1'), 'the owner sees what was said, by whom, where', cl.slice(0, 3));
await adm({ a: 'mute', by: A.u, id: R.id, nm: R.n, on: 1 });
chat(A, 'you cannot hear me');
await sleep(600);
cl = (await adm({ a: 'chat' })).j.list;
ok(!W.chat.includes('you cannot hear me') && cl.some((x) => x.m === 'you cannot hear me' && x.mu === 1), 'a muted rider\'s chat reaches nobody but shows in the log, marked muted', cl.slice(0, 2));
await adm({ a: 'mute', by: A.u, nm: R.n, on: 0 });

console.log('== reset a name');
const r1 = (await adm({ a: 'name', id: R.id, on: 1 })).j;
ok(r1.ok && r1.cfg.names[R.id] && r1.cfg.names[R.id].nm === R.n, 'reset the name (the real one is kept)', r1);
ok(await until(() => A.ev.some((e) => e.d.nh === 1)), 'the rider is told');
ok(await until(() => shownAs(W, A.w.id) === 'Rider'), 'other riders see "Rider"', shownAs(W, A.w.id));
A.ws.send(JSON.stringify({ t: 'p', d: { nm: R.n } }));
await sleep(500);
ok(shownAs(W, A.w.id) === 'Rider', 'sending the name again does not bring it back');
await post('/lb', { k: R.k, kills: 8, life: 31, nm: R.n, c: 0 });
const lb = await (await fetch(BASE + '/lb?me=' + R.id)).json();
ok(lb.mine && lb.mine.nm === 'Rider', 'the leaderboard shows "Rider", even after a new score', lb.mine);
let card = (await adm({ a: 'card', id: R.id })).j;
ok(card.ok && card.nm === R.n && card.shown === 'Rider' && card.hidden === 1, 'the card has the real name and that it is reset', card);
const r2 = (await adm({ a: 'name', id: R.id, on: 0 })).j;
ok(r2.ok && !r2.cfg.names[R.id], 'give the name back');
ok(await until(() => shownAs(W, A.w.id) === R.n), 'everyone sees the real name again', shownAs(W, A.w.id));
ok((await adm({ a: 'name', id: 'd5177b09dd3971a1', on: 1 })).j.e === 'self', 'the owner\'s name cannot be reset');

console.log('== bans follow the rider');
const b1 = (await adm({ a: 'ban', id: R.id, nm: R.n, min: 60 })).j;
ok(b1.ok && b1.cfg.rbans[R.id], 'ban the rider (not just a device)', b1);
ok(await until(() => A.closed), 'they are removed');
const A2 = await conn('main-2', 'unewphone' + rnd(6), R.n, R.k);
ok(A2.x === 4004 || (await until(() => A2.closed, 3000)), 'on another phone, as soon as the game sends its key, they are removed again', { x: A2.x, closed: A2.closed });
const other = await conn('main-2', 'unewphone2' + rnd(6), 'Someone', rnd(26));
ok(!other.x && !other.closed, 'other riders still get in');
ok((await adm({ a: 'ban', id: 'd5177b09dd3971a1', nm: 'Cook', min: 60 })).j.e === 'self', 'the owner cannot be banned');
card = (await adm({ a: 'card', id: R.id })).j;
ok(card.ban && card.ban.u > Date.now(), 'the card shows the ban', card.ban);
ok((await adm({ a: 'unban', id: R.id })).j.ok, 'unban');
const A3 = await conn('main-2', 'unewphone3' + rnd(6), R.n, R.k);
await sleep(500);
ok(!A3.x && !A3.closed, 'they can ride again');
/* a ban from the online list covers both: the device, and the rider on any other device */
await adm({ a: 'ban', by: A3.u, id: R.id, nm: R.n, min: 0 });
const cfg = (await adm({ a: 'cfg' })).j.cfg;
ok(cfg.bans[A3.u] && cfg.rbans[R.id], 'a kick from the online list covers the device and the rider', cfg);
await adm({ a: 'unban', by: A3.u });
const cfg2 = (await adm({ a: 'cfg' })).j.cfg;
ok(!cfg2.bans[A3.u] && !cfg2.rbans[R.id], 'and one unban lifts both', cfg2);

console.log('== stats and cards');
const s = (await adm({ a: 'stats' })).j;
ok(s.ok && s.on >= 2 && s.all >= 1 && s.week >= 1 && Array.isArray(s.top), 'live stats', s);
card = (await adm({ a: 'card', id: R.id })).j;
ok(card.ok && card.lv >= 1 && card.xp > 0 && card.kills >= 7 && card.discord === 0 && Array.isArray(card.log), 'a rider card', card);
ok(card.log.some((l) => /Reset .* name/.test(l.line)), 'with what the owner did to them', card.log);
ok((await adm({ a: 'card', id: '0123456789abcdef' })).j.e === 'rider', 'an unknown rider');
for (const c of [W, other, A3]) try { c.ws.close(); } catch (e) {}

console.log('== in the game');
const b = await chromium.launch({ args: ['--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errs = [];
async function tab(nm, w, h) {
  const ctx = await b.newContext({ viewport: { width: w || 1100, height: h || 760 } });
  await ctx.addInitScript((n) => { try { localStorage.setItem('gr-name', n); } catch (e) {} }, nm);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errs.push(nm + ': ' + e.message));
  await p.goto(BASE + '/');
  await until(() => p.evaluate(() => window.GR_NET && GR_NET.state === 'online'), 15000);
  return p;
}
const O = await tab('Cook'), V = await tab('Viewer' + rnd(3));
await O.evaluate((k) => {
  GR_OWN.me = () => true;
  GR_OWN.call = (body) => fetch('/admin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ k, ...body }) }).then((r) => r.json().then((j) => ({ s: r.status, j })));
}, OWNER);
await until(() => O.evaluate(() => document.getElementById('tadm') && document.getElementById('tadm').style.display !== 'none'), 3000);
await V.evaluate(() => { for (const id of ['wnp', 'rwd']) { const e = document.getElementById(id); if (e) e.style.display = 'none'; } document.getElementById('go').click(); });
await until(() => V.evaluate(() => run === true), 15000);
await O.evaluate(() => admShow(true));
ok(await until(() => O.evaluate(() => ADM.stats && /online now/.test(document.getElementById('adp').textContent)), 5000), 'the panel opens with live stats');
const vRid = await V.evaluate(() => GR_LB.legacy());
ok(await until(async () => { await O.evaluate(() => admRefresh(true)); return O.evaluate(() => ADM.who.some((r) => /Viewer/.test(r.nm) && r.rid)); }, 10000), 'the game sends its key: the panel knows the viewer\'s rider id', vRid.length);
/* warn from the online list */
await O.evaluate(() => { window.prompt = () => 'Last warning, keep it clean'; [...[...document.querySelectorAll('#adp .adr')].find((r) => /Viewer/.test(r.textContent)).querySelectorAll('button')].find((x) => x.textContent === 'Warn').click(); });
ok(await until(() => V.evaluate(() => { const e = document.getElementById('admW'); return e && e.style.display === 'block' && /Last warning, keep it clean/.test(e.textContent); }), 5000), 'the rider gets the warning on screen');
if (process.env.SHOTS) await V.screenshot({ path: process.env.SHOTS + '/admin-warn.png' });
await V.evaluate(() => [...document.querySelectorAll('#admW button')].find((x) => x.textContent === 'OK').click());
ok(await V.evaluate(() => document.getElementById('admW').style.display === 'none'), 'OK closes it');
/* the chat log in the panel */
await V.evaluate(() => GR_NET && mainRoom && mainRoom.emit('chat', { t: 'hello from the viewer' }));
await sleep(500);
await O.evaluate(() => [...document.querySelectorAll('#adp button')].find((x) => x.textContent === 'Show chat').click());
ok(await until(() => O.evaluate(() => /hello from the viewer/.test(document.querySelector('#adp .adchat').textContent)), 5000), 'the chat log shows the line');
/* a rider card, from the online list */
await O.evaluate(() => [...[...document.querySelectorAll('#adp .adr')].find((r) => /Viewer/.test(r.textContent) && !r.classList.contains('adcm')).querySelectorAll('button')].find((x) => x.textContent === 'Card').click());
ok(await until(() => O.evaluate(() => { const c = document.getElementById('adcard'); return c && /Rider card: Viewer/.test(c.textContent) && /Reset name/.test(c.textContent); }), 6000), 'the rider card opens', await O.evaluate(() => ADM.card));
await O.evaluate(() => { window.confirm = () => true; [...document.querySelectorAll('#adcard button')].find((x) => x.textContent === 'Reset name').click(); });
ok(await until(() => V.evaluate(() => document.getElementById('admA') && /reset your name/.test(document.getElementById('admA').textContent)), 6000), 'Reset name: the rider is told');
ok(await until(() => O.evaluate(() => /Give name back/.test(document.getElementById('adcard').textContent)), 6000), 'and the card offers to give it back');
if (process.env.SHOTS) await O.screenshot({ path: process.env.SHOTS + '/admin-card.png' });
await O.evaluate(() => [...document.querySelectorAll('#adcard button')].find((x) => x.textContent === 'Give name back').click());
ok(await until(() => V.evaluate(() => /gave you your name back/.test(document.getElementById('admA').textContent)), 6000), 'Give name back');
const ph = await tab('Phone', 390, 844);
await ph.evaluate((k) => { GR_OWN.me = () => true; GR_OWN.call = (body) => fetch('/admin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ k, ...body }) }).then((r) => r.json().then((j) => ({ s: r.status, j }))); }, OWNER);
await ph.evaluate(() => admShow(true));
await until(() => ph.evaluate(() => !!ADM.stats), 5000);
await ph.evaluate(() => admCard(ADM.who.find((r) => r.rid) ? ADM.who.find((r) => r.rid).rid : ''));
await sleep(1200);
ok(await ph.evaluate(() => { const p = document.getElementById('adp'); return p.scrollWidth <= p.clientWidth + 1; }), 'on a phone nothing sticks out sideways');
if (process.env.SHOTS) await ph.screenshot({ path: process.env.SHOTS + '/admin-phone-card.png' });
ok(!errs.length, 'no errors in the pages', errs);
await b.close();
srv.close();
console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
process.exit(fails ? 1 : 0);

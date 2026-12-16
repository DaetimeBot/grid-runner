/* The owner's Admin panel (2.74): only the owner's key works, and each power does what it says, for every rider. Against a dev server
   and a stand-in for Discord and UnbelievaBoat on 8793:
     npx wrangler dev --port 8796 --var OWNER_IDS:d5177b09dd3971a1 --var ACCT_OFF:1 --var DISCORD_TEST_URL:http://localhost:8793/hook \
       --var DISCORD_API_TEST:http://localhost:8793 --var DISCORD_INTERACTIONS_TEST:1 --var DISCORD_BOT_TOKEN:test-token --var UNB_TOKEN:test-unb \
       --var HUB_GAP_MS:300 --var DAILY:0
     BASE=http://localhost:8796 node test/admin.mjs
   Use a fresh local state. Needs Node 22 and Playwright (two browser tabs: the panel, and a rider who sees what the owner does). SHOTS=<folder>
   saves screenshots. */
import http from 'node:http';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://localhost:8796';
const WS = BASE.replace(/^http/, 'ws') + '/ws';
const OWNER = 'dailyowner0000000000000000'; /* rider id d5177b09dd3971a1 */
const GUILD = '1376703290284179476';
let fails = 0;
const ok = (c, m, x) => { if (!c) { fails++; console.log('  FAIL', m, x !== undefined ? JSON.stringify(x) : ''); } else console.log('  ok  ', m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rnd = (n) => Array.from({ length: n }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join('');
async function until(f, ms = 6000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await f()) return true; } catch (e) {} await sleep(100); } return false; }

const patches = [];
const srv = http.createServer((req, res) => {
  let b = '';
  req.on('data', (c) => (b += c));
  req.on('end', () => {
    let j; try { j = JSON.parse(b); } catch (e) { j = {}; }
    const json = (o) => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
    const m = req.url.match(/^\/unb\/guilds\/(\d+)\/users\/(\w+)$/);
    if (m && req.method === 'PATCH') { patches.push({ member: m[2], ...j }); return json({ user_id: m[2], cash: j.cash || 0, bank: 0, total: 0 }); }
    if (m) return json({ user_id: m[2], cash: 0, bank: 0, total: 0 });
    if (/\/guilds\/\d+\/roles$/.test(req.url)) return json([{ id: 'r1', name: 'Grid Rider' }]);
    if (/\/guilds\/\d+\/channels$/.test(req.url)) return json([]);
    res.writeHead(204); res.end();
  });
});
await new Promise((r) => srv.listen(8793, r));

const post = async (path, o) => { const r = await fetch(BASE + path, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: BASE }, body: JSON.stringify(o) }); return { status: r.status, j: await r.json().catch(() => null) }; };
const adm = (o, k = OWNER) => post('/admin', { k, ...o });
async function link(k, member) {
  const c = (await post('/dlink', { a: 'code', k })).j;
  return (await post('/discord/interactions', { type: 2, guild_id: GUILD, member: { user: { id: member, username: member } }, data: { name: 'gridlink', options: [{ name: 'code', value: c.code }] } })).j;
}
function conn(room, u, nm) {
  return new Promise((res, rej) => {
    const ws = new WebSocket(WS + '?r=' + room), c = { ws, u, ev: [], chat: [], x: 0, w: null, closed: false };
    ws.onopen = () => ws.send(JSON.stringify({ t: 'h', u, p: { nm, me: [0, 0, 0, 0, 1, 0, 0] } }));
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.t === 'w') { c.w = m; res(c); }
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

console.log('== only the owner');
for (const a of ['cfg', 'who', 'ann', 'boost', 'ban', 'rules', 'xp', 'coins'])
  ok((await adm({ a, m: 'hi', min: 30 }, 'notowner' + rnd(18))).status === 403, `a stranger's key cannot ${a}`);
ok((await adm({ a: 'cfg' }, 'd5177b09dd3971a1')).status === 403, 'the public id is not the key');
ok((await adm({ a: 'cfg' })).j.ok, 'the owner\'s key can');

console.log('== riders online, announcements, Double XP');
const A = await conn('main-1', 'urider' + rnd(6), 'Alpha'), B = await conn('main-1', 'urider' + rnd(6), 'Bravo');
const who = (await adm({ a: 'who' })).j.list;
ok(who.some((r) => r.nm === 'Alpha' && r.room === 'main-1' && r.by === A.u) && who.some((r) => r.nm === 'Bravo'), 'the panel lists who is online, with their arena', who);
ok((await adm({ a: 'ann', m: 'Server restart in 5 minutes' })).j.ok, 'announce');
ok(await until(() => A.ev.some((e) => e.f === 'srv' && e.d.m === 'Server restart in 5 minutes') && B.ev.some((e) => e.d.m)), 'every rider gets the announcement, from the server');
ok((await adm({ a: 'ann', m: '   ' })).j.e === 'empty', 'an empty announcement is refused');
A.ws.send(JSON.stringify({ t: 'e', k: 'adm', d: { m: 'fake' } }));
await sleep(400);
ok(!B.ev.some((e) => e.d.m === 'fake'), 'a rider cannot send an announcement');
ok((await adm({ a: 'boost', min: 60 })).j.ok, 'Double XP for an hour');
ok(await until(() => A.ev.some((e) => e.d.bx > 59 * 60000 && e.d.bx <= 60 * 60000)), 'riders are told, with the time left');
const late = await conn('main-2', 'ulate' + rnd(6), 'Late');
ok(late.w && late.w.adm && late.w.adm.bx > 59 * 60000, 'a rider who connects later learns it on arrival (another arena too)', late.w && late.w.adm);
ok((await adm({ a: 'boost', min: 5 })).j.e === 'bad', 'less than 15 minutes is refused');
ok((await adm({ a: 'boost', min: 0 })).j.ok && (await until(() => A.ev.some((e) => e.d.bx === 0))), 'and it can be stopped');

console.log('== mute');
ok((await adm({ a: 'mute', by: A.u, nm: 'Alpha', on: 1 })).j.ok, 'mute Alpha');
await sleep(200);
chat(A, 'can anyone hear me');
chat(B, 'hello from bravo');
await sleep(800);
ok(!B.chat.includes('can anyone hear me'), 'Alpha\'s chat reaches nobody');
ok(A.chat.includes('hello from bravo'), 'others still chat');
await adm({ a: 'mute', by: A.u, nm: 'Alpha', on: 0 });
await sleep(300);
chat(A, 'back again');
ok(await until(() => B.chat.includes('back again'), 3000), 'unmuted, Alpha is heard again');

console.log('== kick and ban');
ok((await adm({ a: 'ban', by: B.u, nm: 'Bravo', min: 0 })).j.ok, 'kick Bravo');
ok(await until(() => B.closed), 'Bravo is removed at once');
const B2 = await conn('main-3', B.u, 'Bravo');
ok(B2.x === 4004, 'and cannot come straight back (any arena)', B2.x);
ok((await adm({ a: 'cfg' })).j.cfg.bans[B.u].u > Date.now(), 'a kick is a 2 minute ban');
await adm({ a: 'unban', by: B.u });
const B3 = await conn('main-1', B.u, 'Bravo');
ok(B3.w && !B3.x, 'unbanned, Bravo can ride again');
ok((await adm({ a: 'ban', by: B.u, nm: 'Bravo', min: -1 })).j.ok && (await until(() => B3.closed)), 'a ban until unbanned removes them too');
const B4 = await conn('main-1', B.u, 'Bravo');
ok(B4.x === 4004, 'and keeps them out');
await adm({ a: 'unban', by: B.u });

console.log('== arena rules');
ok((await adm({ a: 'rules', w: 50, b: 0, i: 0 })).j.ok, 'first to 50, no bots, no items');
ok(await until(() => A.ev.some((e) => e.d.ru && e.d.ru.w === 50 && e.d.ru.b === 0 && e.d.ru.i === 0)), 'riders get the rules');
ok((await adm({ a: 'rules', w: 7 })).j.e === 'bad', 'a silly score is refused');
ok((await adm({ a: 'rules', rules: null })).j.ok && (await until(() => A.ev.some((e) => 'ru' in e.d && e.d.ru === null))), 'back to normal');

console.log('== give XP and coins');
const R1 = { k: rnd(26), n: 'Giftee' + rnd(3) }, R2 = { k: rnd(26), n: 'Nolink' + rnd(3) };
for (const r of [R1, R2]) await post('/fr', { k: r.k, a: 'hb', nm: r.n, xp: 300, c: 0, room: '', hide: 0 });
await link(R1.k, '900000000000000011');
const f1 = (await adm({ a: 'find', nm: R1.n.toLowerCase() })).j.list;
ok(f1.length === 1 && f1[0].nm === R1.n, 'find a rider by name (any case)', f1);
const lv0 = f1[0].lv, x = (await adm({ a: 'xp', id: f1[0].id, lv: 5 })).j;
ok(x.ok && x.to === x.from + 5, 'give 5 levels', x);
const me = (await post('/fr', { k: R1.k, a: 'hb', nm: R1.n, xp: 300, c: 0, room: '', hide: 0 })).j;
ok(me && me.me && me.me.lv === x.to, 'the rider\'s game gets them at its next sync (and its lower upload does not undo them)', me && me.me);
ok((await adm({ a: 'xp', id: f1[0].id, lv: 50 })).j.e === 'bad', 'more than 20 levels at once is refused');
const c1 = (await adm({ a: 'coins', id: f1[0].id, n: 5000 })).j;
ok(c1.ok && patches.some((p) => p.member === '900000000000000011' && p.cash === 5000), 'give 5,000 coins to a linked rider', c1);
const f2 = (await adm({ a: 'find', nm: R2.n })).j.list;
ok((await adm({ a: 'coins', id: f2[0].id, n: 100 })).j.e === 'link', 'a rider without Discord linked cannot get coins');
ok((await adm({ a: 'coins', id: f1[0].id, n: 500000 })).j.e === 'bad', 'more than 100,000 is refused');
const log = (await adm({ a: 'cfg' })).j.log.map((l) => l.line);
ok(log.some((l) => /5,000 casino coins/.test(l)) && log.some((l) => /Kicked Bravo/.test(l)) && log.some((l) => /Announcement/.test(l)), 'everything is in the log', log.slice(0, 6));
for (const c of [A, late, B3, B4]) try { c.ws.close(); } catch (e) {}

console.log('== in the game');
const b = await chromium.launch({ args: ['--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errs = [];
async function tab(nm, w, h) {
  const ctx = await b.newContext({ viewport: { width: w || 1100, height: h || 700 } });
  await ctx.addInitScript((n) => { try { localStorage.setItem('gr-name', n); } catch (e) {} }, nm);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errs.push(nm + ': ' + e.message));
  await p.goto(BASE + '/');
  await until(() => p.evaluate(() => window.GR_NET && GR_NET.state === 'online'), 15000);
  return p;
}
const O = await tab('Cook'), V = await tab('Viewer');
ok(await O.evaluate(() => !document.getElementById('tadm') || document.getElementById('tadm').style.display === 'none'), 'a rider who is not the owner has no Admin tile');
/* the test server's owner is the test key: make this tab that rider (the shim's own check is for Cook's real id) */
await O.evaluate((k) => {
  GR_OWN.me = () => true;
  GR_OWN.call = (body) => fetch('/admin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ k, ...body }) }).then((r) => r.json().then((j) => ({ s: r.status, j })));
}, OWNER);
ok(await until(() => O.evaluate(() => document.getElementById('tadm') && document.getElementById('tadm').style.display !== 'none'), 3000), 'the owner gets the Admin tile on the main menu');
await O.evaluate(() => document.getElementById('tadm').click());
ok(await until(() => O.evaluate(() => getComputedStyle(document.getElementById('adp')).display === 'block' && /Riders online/.test(document.getElementById('adp').textContent)), 4000), 'it opens the Admin panel');
await V.evaluate(() => { for (const id of ['wnp', 'rwd']) { const e = document.getElementById(id); if (e) e.style.display = 'none'; } document.getElementById('go').click(); });
await until(() => V.evaluate(() => run === true), 15000);
/* The stats can list Viewer before their riding presence reaches the arena. Wait for the actual moderation row. */
ok(await until(async () => { await O.evaluate(() => admRefresh(true)); return O.evaluate(() => [...document.querySelectorAll('#adp .adr')].some(r => /Viewer/.test(r.textContent))); }, 10000), 'the panel lists the riding tab', await O.evaluate(() => ({ who: ADM.who, msg: ADM.msg, my: myUid() })));
await O.fill('#adp input[data-k="ann"]', 'Tournament at 6 PM, sign up now!');
await O.evaluate(() => [...document.querySelectorAll('#adp button')].find((b) => b.textContent === 'Send').click());
ok(await until(() => V.evaluate(() => document.getElementById('admA') && document.getElementById('admA').classList.contains('on') && /Tournament at 6 PM/.test(document.getElementById('admA').textContent)), 5000), 'the rider sees the announcement', await V.evaluate(() => ({ a: document.getElementById('admA') && document.getElementById('admA').outerHTML.slice(0, 200), net: GR_NET.state, msgO: 0 })));
if (process.env.SHOTS) await V.screenshot({ path: process.env.SHOTS + '/admin-announce.png' });
const m0 = await V.evaluate(() => xpMul());
await O.evaluate(() => [...document.querySelectorAll('#adp button')].find((b) => b.textContent === '1 hour').click());
ok(await until(() => V.evaluate((m) => xpMul() === m + 1, m0), 5000), 'Double XP from the panel: the rider earns one more times XP', m0);
await O.selectOption('#adp select[data-k="w"]', '50');
await O.evaluate(() => { document.querySelector('#adp input[data-c="i"]').checked = false; document.querySelector('#adp input[data-c="b"]').checked = false; [...document.querySelectorAll('#adp button')].find((b) => b.textContent === 'Apply to all arenas').click(); });
ok(await until(() => V.evaluate(() => WIN === 50 && admNoItems() && aiM === 0), 5000), 'rules from the panel: the rider plays first to 50, no items, no bots');
if (process.env.SHOTS) await O.screenshot({ path: process.env.SHOTS + '/admin-panel.png' });
await O.evaluate(() => [...document.querySelectorAll('#adp button')].find((b) => b.textContent === 'Reset all arenas now').click());
ok(await until(() => V.evaluate(() => WIN === 30 && !admNoItems() && aiM === 15), 5000), 'and back to normal');
await O.evaluate(() => [...document.querySelectorAll('#adp button')].find((b) => b.textContent === 'Stop').click());
await O.evaluate(() => { window.confirm = () => true; [...[...document.querySelectorAll('#adp .adr')].find((r) => /Viewer/.test(r.textContent)).querySelectorAll('button')].find((x) => x.textContent === 'Kick').click(); });
ok(await until(() => V.evaluate(() => GR_NET.state === 'removed'), 6000), 'Kick from the panel: the rider is removed', await O.evaluate(() => ({ msg: ADM.msg, rows: [...document.querySelectorAll('#adp .adr')].map((r) => r.textContent) })));
const ph = await tab('Phone', 390, 844);
await ph.evaluate((k) => { GR_OWN.me = () => true; GR_OWN.call = (body) => fetch('/admin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ k, ...body }) }).then((r) => r.json().then((j) => ({ s: r.status, j }))); }, OWNER);
await until(() => ph.evaluate(() => document.getElementById('tadm') && document.getElementById('tadm').style.display !== 'none'), 3000);
await ph.evaluate(() => admShow(true));
await sleep(800);
ok(await ph.evaluate(() => { const r = document.getElementById('adp').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight; }), 'on a phone the panel fits the screen', await ph.evaluate(() => { const r = document.getElementById('adp').getBoundingClientRect(); return [r.left, r.right, r.top, r.bottom, innerWidth, innerHeight]; }));
if (process.env.SHOTS) await ph.screenshot({ path: process.env.SHOTS + '/admin-phone.png' });
await adm({ a: 'cfg' }).then(async (r) => { for (const by of Object.keys(r.j.cfg.bans)) await adm({ a: 'unban', by }); });
ok(!errs.length, 'no errors in the pages', errs);
await b.close();
srv.close();
console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
process.exit(fails ? 1 : 0);

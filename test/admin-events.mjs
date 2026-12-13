/* The owner's events (2.76): Discord posts from the panel, scheduled Double XP, arena events (item storm, speed round, bounty), the
   Owner's Cup and gifts to everyone online. Against a dev server like test/admin.mjs's, plus --test-scheduled (the minute cron):
     npx wrangler dev --port 8796 --test-scheduled --var ADM_AHEAD_MS:3000 --var OWNER_IDS:d5177b09dd3971a1 --var ACCT_OFF:1 --var DISCORD_TEST_URL:http://localhost:8793/hook \
       --var DISCORD_API_TEST:http://localhost:8793 --var DISCORD_INTERACTIONS_TEST:1 --var DISCORD_BOT_TOKEN:test-token --var UNB_TOKEN:test-unb \
       --var HUB_GAP_MS:300 --var DAILY:0
     BASE=http://localhost:8796 node test/admin-events.mjs
   Needs Node 22 and Playwright. SHOTS=<folder> saves screenshots. */
import http from 'node:http';
import crypto from 'node:crypto';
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
const idOf = (k) => crypto.createHash('sha256').update('gr1:' + k).digest('hex').slice(0, 16);
async function until(f, ms = 6000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await f()) return true; } catch (e) {} await sleep(100); } return false; }

const posts = [], patches = [];
const srv = http.createServer((req, res) => {
  let b = '';
  req.on('data', (c) => (b += c));
  req.on('end', () => {
    let j; try { j = JSON.parse(b); } catch (e) { j = {}; }
    const json = (o) => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
    if (req.url.startsWith('/hook')) { posts.push(j); res.writeHead(204); return res.end(); }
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
const cron = () => fetch(BASE + '/__scheduled?cron=' + encodeURIComponent('* * * * *'));
async function link(k, member) {
  const c = (await post('/dlink', { a: 'code', k })).j;
  return (await post('/discord/interactions', { type: 2, guild_id: GUILD, member: { user: { id: member, username: member } }, data: { name: 'gridlink', options: [{ name: 'code', value: c.code }] } })).j;
}
function conn(room, u, nm, k) {
  return new Promise((res, rej) => {
    const ws = new WebSocket(WS + '?r=' + room), c = { ws, u, k, ev: [], x: 0, w: null, closed: false };
    ws.onopen = () => { ws.send(JSON.stringify({ t: 'h', u, p: { nm, me: [0, 0, 0, 0, 1, 0, 0] } })); if (k) ws.send(JSON.stringify({ t: 'o', k })); };
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.t === 'w') { c.w = m; setTimeout(() => res(c), 300); }
      if (m.t === 'e' && m.k === 'adm') c.ev.push({ f: m.f, d: m.d });
    };
    ws.onclose = () => { c.closed = true; res(c); };
    ws.onerror = () => {};
    setTimeout(() => rej(new Error('no answer')), 8000);
  });
}
const text = (p) => String(p.content || '');

console.log('== only the owner');
for (const a of ['sched', 'ev', 'cup', 'gift']) ok((await adm({ a, min: 10, kind: 'storm' }, rnd(26))).status === 403, `a stranger cannot ${a}`);

console.log('== announcements in Discord');
let r = (await adm({ a: 'ann', m: 'New season starts tonight', dc: 1, ev: 1 })).j;
ok(r.ok && r.dc === 1, 'announce and post in Discord', r);
const ap = posts.find((p) => /New season starts tonight/.test(text(p)));
ok(ap && /^@everyone/.test(text(ap)) && ap.allowed_mentions.parse.includes('everyone'), 'with @everyone when asked', ap);
r = (await adm({ a: 'ann', m: 'Quiet one', dc: 1 })).j;
const qp = posts.find((p) => /Quiet one/.test(text(p)));
ok(qp && !/@everyone/.test(text(qp)) && !qp.allowed_mentions.parse.length, 'and without it when not', qp);
const n0 = posts.length;
await adm({ a: 'ann', m: 'Arena only' });
await sleep(300);
ok(posts.length === n0, 'no Discord box: nothing posted');

console.log('== scheduled Double XP');
const A = await conn('main-1', 'uevA' + rnd(6), 'Alpha', rnd(26)), B = await conn('main-1', 'uevB' + rnd(6), 'Bravo', rnd(26));
ok((await adm({ a: 'sched', at: Date.now() - 60000, min: 60 })).j.e === 'bad', 'a time gone by is refused');
ok((await adm({ a: 'sched', at: Date.now() + 15 * 86400000, min: 60 })).j.e === 'bad', 'more than 14 days ahead is refused');
const at = Date.now() + 5 * 60000;
r = (await adm({ a: 'sched', at, min: 60 })).j;
ok(r.ok && r.cfg.sched.length === 1 && r.cfg.sched[0].a === at, 'schedule Double XP in 5 minutes for an hour', r.cfg && r.cfg.sched);
ok(await until(() => posts.some((p) => /Double XP\*\* is coming/.test(text(p)))), 'it is announced in Discord');
for (let i = 0; i < 6; i++) await adm({ a: 'sched', at: at + (i + 1) * 3600000, min: 30 });
ok((await adm({ a: 'sched', at: at + 9 * 3600000, min: 30 })).j.e === 'many', 'at most 6');
for (let i = 0; i < 6; i++) await adm({ a: 'unsched', at: at + (i + 1) * 3600000 });
ok((await adm({ a: 'cfg' })).j.cfg.sched.length === 1, 'drop scheduled ones');
/* one the test can wait for (the server is told ADM_AHEAD_MS: 3 seconds is enough ahead) */
await adm({ a: 'unsched', at });
r = (await adm({ a: 'sched', at: Date.now() + 4000, min: 30 })).j;
const st0 = r.cfg.sched[0].a;
await cron();
await sleep(500);
ok(!posts.some((p) => /Double XP is on now/.test(text(p))) && !A.ev.some((e) => e.d.bx > 0), 'not before it starts');
await until(() => Date.now() > st0 + 500, 10000);
await cron();
ok(await until(() => A.ev.some((e) => e.f === 'srv' && e.d.bx > 25 * 60000) && B.ev.some((e) => e.d.bx > 0), 8000), 'when it starts, every arena gets Double XP', A.ev.slice(-2));
ok(await until(() => posts.some((p) => /^@everyone ⚡ \*\*Double XP is on now\*\* for 30 minutes/.test(text(p)))), 'and Discord gets @everyone', posts.slice(-2).map(text));
const nOn = posts.filter((p) => /Double XP is on now/.test(text(p))).length;
await cron();
await sleep(800);
ok(posts.filter((p) => /Double XP is on now/.test(text(p))).length === nOn, 'only once');
const C = await conn('main-2', 'uevC' + rnd(6), 'Charlie', rnd(26));
ok(C.w.adm && C.w.adm.bx > 0, 'a rider who joins later gets it too', C.w.adm);
await adm({ a: 'unsched', at: st0 });

console.log('== arena events');
ok((await adm({ a: 'ev', kind: 'storm', min: 60 })).j.e === 'bad', 'longer than 30 minutes is refused');
r = (await adm({ a: 'ev', kind: 'storm', min: 10 })).j;
ok(r.ok && r.cfg.ev.k === 'storm', 'item storm', r.cfg && r.cfg.ev);
ok(await until(() => A.ev.some((e) => e.d.ev && e.d.ev.k === 'storm' && e.d.ev.ms > 9 * 60000)), 'every rider gets it');
ok((await adm({ a: 'ev', kind: 'bounty', min: 10 })).j.e === 'bad', 'a bounty needs a rider');
r = (await adm({ a: 'ev', kind: 'bounty', min: 10, by: B.u, nm: 'Bravo' })).j;
ok(r.ok && r.cfg.ev.by === B.u, 'bounty on Bravo');
ok(await until(() => A.ev.some((e) => e.d.ev && e.d.ev.k === 'bounty' && e.d.ev.by === B.u && e.d.ev.nm === 'Bravo')), 'riders know who it is on');
await adm({ a: 'ev', kind: '' });
ok(await until(() => A.ev.length && A.ev[A.ev.length - 1].d.ev === null), 'stop');

console.log("== the Owner's Cup");
ok((await adm({ a: 'cup', min: 10, pw: 500, pr: 0 })).j.e === 'bad', 'a champion prize under 1,000 is refused');
r = (await adm({ a: 'cup', min: 10, pw: 20000, pr: 1000, t: 'Friday Night Cup' })).j;
ok(r.ok && /^[A-Z2-9]{5}$/.test(r.id), 'start a cup in 10 minutes', r);
const L = (await post('/tsched', { a: 'list', k: OWNER })).j.list;
const cup = L.find((x) => x.id === r.id);
ok(cup && cup.cup === 1 && cup.pw === 20000 && cup.pr === 1000 && cup.t === 'Friday Night Cup' && cup.host && cup.in && cup.n === 1, 'it is on the list, hosted by the owner, with its prize', cup);
ok(!L.some((x) => x.d && !x.cup), 'it is not mistaken for the daily');
ok(await until(() => posts.some((p) => /^@everyone 🏆 \*\*Friday Night Cup\*\*, hosted by the owner/.test(text(p)) && /20,000/.test(text(p)) && /1,000/.test(text(p)))), 'posted in Discord with @everyone and the prize', posts.slice(-1).map(text));

/* the cup pays its own prize, through the daily's claim: two riders sign up, ride the final in the lobby, and claim */
const ts = (k, n, o) => post('/tsched', { k, n, ...o });
const H1 = { k: rnd(26), n: 'Cupa' + rnd(3), u: 'ucup1' + rnd(6), m: '900000000000000031' }, H2 = { k: rnd(26), n: 'Cupb' + rnd(3), u: 'ucup2' + rnd(6), m: '900000000000000032' };
for (const h of [H1, H2]) { await post('/fr', { k: h.k, a: 'hb', nm: h.n, xp: 300, c: 0, room: '', hide: 0 }); await link(h.k, h.m); }
ok((await ts(H1.k, H1.n, { a: 'join', id: r.id })).j.ok && (await ts(H2.k, H2.n, { a: 'join', id: r.id })).j.ok, 'riders sign up for the cup');
ok((await ts(OWNER, 'Cook', { a: 'cancel', id: r.id })).j.e === 'daily', 'nobody cancels it from the menu');
const lobby = (h) => new Promise((res) => { const ws = new WebSocket(WS + '?r=lb-' + r.id.toLowerCase()), c = { ws }; ws.onopen = () => ws.send(JSON.stringify({ t: 'h', u: h.u, p: { nm: h.n } })); ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.t === 'w') { c.tok = m.tok; res(c); } }; });
const l1 = await lobby(H1), l2 = await lobby(H2);
const roster = [H1.u, H2.u];
l1.ws.send(JSON.stringify({ t: 'p', d: { tn: [1, 1, 1, 10, 0], tr: roster, te: [], tz: [] } }));
await sleep(800);
l1.ws.send(JSON.stringify({ t: 'p', d: { tn: [3, 3, 2, 10, 0], tr: roster, te: [H2.u], tw: H1.u, tz: [H1.u, 10, H1.n, H2.u, 4, H2.n] } }));
await sleep(1200);
const pc = patches.length;
const w1 = (await ts(H1.k, H1.n, { a: 'dclaim', id: r.id, tok: l1.tok })).j;
await sleep(1600);
const w2 = (await ts(H2.k, H2.n, { a: 'dclaim', id: r.id, tok: l2.tok })).j;
ok(w1.ok && w1.win === 1 && w1.coins === 20000, 'the champion gets the cup prize, 20,000', w1);
ok(w2.ok && w2.win === 0 && w2.coins === 1000, 'the other rider gets 1,000', w2);
ok(patches.slice(pc).some((p) => p.member === H1.m && p.cash === 20000 && /Owner's Cup/.test(p.reason || '')), 'paid by the casino, as the Owner\'s Cup', patches.slice(pc));
for (const c of [l1, l2]) try { c.ws.close(); } catch (e) {}

console.log('== gift everyone online');
const G1 = { k: rnd(26), n: 'Gifta' + rnd(3) }, G2 = { k: rnd(26), n: 'Giftb' + rnd(3) };
for (const g of [G1, G2]) await post('/fr', { k: g.k, a: 'hb', nm: g.n, xp: 300, c: 0, room: '', hide: 0 });
await link(G1.k, '900000000000000021');
const g1 = await conn('main-3', 'ugift1' + rnd(5), G1.n, G1.k), g2 = await conn('main-4', 'ugift2' + rnd(5), G2.n, G2.k);
const lv1 = (await adm({ a: 'card', id: idOf(G1.k) })).j.lv;
r = (await adm({ a: 'gift', lv: 2 })).j;
ok(r.ok && r.riders >= 2 && r.xp >= 2, 'give everyone online 2 levels', r);
ok((await adm({ a: 'card', id: idOf(G1.k) })).j.lv === lv1 + 2, 'they got them');
ok(await until(() => g2.ev.some((e) => /gave everyone online 2 levels/.test(e.d.m || ''))), 'and are told');
const p0 = patches.length;
r = (await adm({ a: 'gift', n: 750 })).j;
ok(r.ok && r.paid === 1 && r.nolink >= 1, 'coins go to every linked rider online', r);
ok(patches.slice(p0).length === 1 && patches.slice(p0)[0].member === '900000000000000021' && patches.slice(p0)[0].cash === 750, 'paid once, the right amount', patches.slice(p0));
ok((await adm({ a: 'gift', n: 50000 })).j.e === 'bad', 'more than 10,000 each is refused');
const log = (await adm({ a: 'cfg' })).j.log.map((l) => l.line);
ok(log.some((l) => /Gift to everyone online: 750/.test(l)) && log.some((l) => /Friday Night Cup/.test(l)) && log.some((l) => /Bounty on Bravo/.test(l)), 'all in the log', log.slice(0, 8));
for (const c of [A, B, C, g1, g2]) try { c.ws.close(); } catch (e) {}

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
await V.evaluate(() => { for (const id of ['wnp', 'rwd']) { const e = document.getElementById(id); if (e) e.style.display = 'none'; } document.getElementById('go').click(); });
await until(() => V.evaluate(() => run === true), 15000);
await O.evaluate(() => admShow(true));
ok(await until(() => O.evaluate(() => /Arena events/.test(document.getElementById('adp').textContent) && /Owner's Cup/.test(document.getElementById('adp').textContent)), 5000), 'the panel has the event sections');
const click = (p, label) => p.evaluate((l) => { window.confirm = () => true; [...document.querySelectorAll('#adp button')].find((x) => x.textContent === l).click(); }, label);
await click(O, 'Speed round (10 min)');
ok(await until(() => V.evaluate(() => admSpd() === 1.25 && /Speed round/.test(document.getElementById('admA').textContent)), 6000), 'speed round: the rider rides 25% faster and is told');
ok(await until(() => V.evaluate(() => P.v > SPD * 1.15), 4000), 'and the bike really goes faster', await V.evaluate(() => [P.v, SPD]));
await click(O, 'Item storm (10 min)');
ok(await until(() => V.evaluate(() => admStorm() && admSpd() === 1), 6000), 'item storm replaces it');
ok(await V.evaluate(() => { const b = BX[0], u = b.until, g = b.gone; b.gone = true; b.until = now + 5; bxTick(now); const back = !b.gone; b.gone = g; b.until = u; return back; }), 'in a storm a taken box is back after a quarter of the usual wait');
if (process.env.SHOTS) await O.screenshot({ path: process.env.SHOTS + '/admin-events.png' });
ok(await until(async () => { await O.evaluate(() => admRefresh(true)); return O.evaluate(() => ADM.who.some((r) => /Viewer/.test(r.nm))); }, 10000), 'the viewer is online');
await O.evaluate(() => [...[...document.querySelectorAll('#adp .adr')].find((r) => /Viewer/.test(r.textContent)).querySelectorAll('button')].find((x) => x.textContent === 'Bounty').click());
ok(await until(() => V.evaluate(() => admEv('bounty') && /bounty on you/.test(document.getElementById('admA').textContent)), 6000), 'bounty: the rider knows it is on them');
/* the viewer derezzes a stand-in for the bounty rider: the XP comes with the bonus */
const gain = await V.evaluate(() => {
  const by = ADM.ev.by;
  remotes.set('zzbnty', { by, nm: 'X' });
  const x0 = PROG.xp;
  admBountyHit('zzbnty');
  remotes.delete('zzbnty');
  return [PROG.xp - x0, Math.round(ADM_BOUNTY * xpMul())];
});
ok(gain[0] === gain[1] && gain[0] >= 300, 'a derez of the bounty rider pays the bonus XP', gain);
const none = await V.evaluate(() => { remotes.set('zzother', { by: 'someoneelse', nm: 'Y' }); const x0 = PROG.xp; admBountyHit('zzother'); remotes.delete('zzother'); return PROG.xp - x0; });
ok(none === 0, 'a derez of anyone else does not');
await click(O, 'Stop');
ok(await until(() => V.evaluate(() => !admEv('bounty') && !admStorm()), 6000), 'Stop ends it');
await O.fill('#adp input[data-k="ann"]', 'See you at the cup');
await O.evaluate(() => { const x = document.querySelector('#adp input[data-c="annDc"]'); x.checked = true; x.onchange(); });
await click(O, 'Send');
ok(await until(() => posts.some((p) => /See you at the cup/.test(text(p)))), 'the Discord box on the announcement posts it');
const ph = await tab('Phone', 390, 844);
await ph.evaluate((k) => { GR_OWN.me = () => true; GR_OWN.call = (body) => fetch('/admin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ k, ...body }) }).then((r) => r.json().then((j) => ({ s: r.status, j }))); }, OWNER);
await ph.evaluate(() => admShow(true));
await sleep(1500);
ok(await ph.evaluate(() => { const p = document.getElementById('adp'); return p.scrollWidth <= p.clientWidth + 1; }), 'on a phone nothing sticks out sideways');
if (process.env.SHOTS) { await ph.evaluate(() => { const s = [...document.querySelectorAll('#adp h3')].find((h) => /Arena events/.test(h.textContent)); s && s.scrollIntoView(); }); await ph.screenshot({ path: process.env.SHOTS + '/admin-phone-events.png' }); }
ok(!errs.length, 'no errors in the pages', errs);
await b.close();
srv.close();
console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
process.exit(fails ? 1 : 0);

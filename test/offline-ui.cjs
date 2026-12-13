/* Offline play in the game (2.57): the challenge lists kept on the device, challenges finished on a day that ended before the game could
   reach the server, and a Public Arena round won without a connection. Needs Playwright with Chromium and the dev server of
   test/offline.mjs (it plays Discord and UnbelievaBoat on 8791 itself):     SITE=http://localhost:8796 node test/offline-ui.cjs */
const { chromium } = require('playwright');
const http = require('http');
const BASE = process.env.SITE || 'http://localhost:8796';
const GUILD = '1376703290284179476', MEM = 'm' + Math.random().toString(36).slice(2, 10);
let fails = 0;
const ok = (c, m, x) => { if (!c) { fails++; console.log('  FAIL', m, x !== undefined ? JSON.stringify(x) : ''); } else console.log('  ok  ', m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ARGS = ['--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
async function until(f, ms = 6000, step = 100) { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await f()) return true; } catch (e) {} await sleep(step); } return false; }

const pays = [];
const srv = http.createServer((req, res) => {
  let b = '';
  req.on('data', (c) => (b += c));
  req.on('end', () => {
    let j; try { j = JSON.parse(b); } catch (e) { j = {}; }
    const json = (o, c = 200) => { res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
    let m;
    if ((m = req.url.match(/^\/unb\/guilds\/\d+\/users\/(\w+)$/)) && req.method === 'PATCH') { pays.push({ member: m[1], ...j }); return json({ cash: j.cash }); }
    if ((m = req.url.match(/^\/unb\/guilds\/\d+\/users\/(\w+)$/)) && req.method === 'GET') return json({ cash: 1000, bank: 0 });
    if (req.method === 'GET' && /\/guilds\/\d+\/roles$/.test(req.url)) return json([{ id: 'r1', name: 'Grid Rider' }]);
    if (req.method === 'GET' && /\/guilds\/\d+\/channels$/.test(req.url)) return json([{ id: 'c-gen', type: 0, name: 'general' }]);
    if (req.method === 'POST' && /\/messages$/.test(req.url)) return json({ id: '1' });
    res.writeHead(204); res.end();
  });
});
const post = async (path, o) => { const r = await fetch(BASE + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o) }); return r.json().catch(() => null); };

(async () => {
  await new Promise((r) => srv.listen(8791, r));
  const b = await chromium.launch({ args: ARGS }), errs = [];
  const ctx = await b.newContext({ viewport: { width: 1100, height: 700 } });
  await ctx.addInitScript(() => { try { localStorage.setItem('gr-voice', '{"on":0}'); localStorage.setItem('gr-name', 'Offy'); } catch (e) {} });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/');
  ok(await until(() => p.evaluate(() => !!(PRO.p[PRO.cur] && PRO.p[PRO.cur].key)), 8000), 'the page has a rider');
  const key = await p.evaluate(() => PRO.p[PRO.cur].key);
  await post('/fr', { k: key, a: 'hb', nm: 'Offy', xp: 300, c: 0, room: '', hide: 0 });
  await sleep(400);
  const code = (await post('/dlink', { a: 'code', k: key })).code;
  await post('/discord/interactions', { type: 2, guild_id: GUILD, member: { user: { id: MEM, username: MEM } }, data: { name: 'gridlink', options: [{ name: 'code', value: code }] } });
  await p.evaluate(() => { CHL.srv = null; chLoad(); });
  ok(await until(() => p.evaluate(() => CHL.srv && CHL.srv.linked && !CHL.settle)), 'linked to Discord, and the challenges are loaded');

  console.log('== the lists are kept on the device');
  const c = await p.evaluate(() => JSON.parse(localStorage.getItem('gr-chs') || '{}'));
  ok(c.ad && Object.keys(c.ad).length === 15 && Array.isArray(c.pool) && c.aw, 'the days and weeks around today, with the pool', Object.keys(c));
  ok(await p.evaluate(() => JSON.parse(localStorage.getItem('gr-chs')).lk[exKey()] === 1), 'and that this rider is linked');

  console.log('== challenges finished on a day that ended before the game could reach the server');
  const before = await p.evaluate(() => {
    const s = CHL.srv, y = chAgo(s.day, 1), dc = {};
    for (const id of s.ad[y]) { const ch = s.pool.find((x) => x.id === id); dc[ch.t] = Math.max(dc[ch.t] || 0, ch.n); }
    CHS[exKey()] = { day: y, week: s.week, dc, wc: {}, xp: [] };
    localStorage.setItem('gr-stk', '{}');
    window.__xl = [];
    const o = xpAdd;
    xpAdd = (n, w) => (window.__xl.push([n, w]), o(n, w));
    return { xp: PROG.xp, y, mul: xpMul(), ids: s.ad[y], pays: 0 };
  });
  const n0 = pays.length;
  await p.evaluate(() => chLoad());
  ok(await until(() => p.evaluate(() => /3 challenges finished offline: \+\d+ XP/.test(document.body.innerText)), 4000), 'their XP is paid, with a banner');
  const xl0 = await p.evaluate(() => window.__xl);
  ok(xl0.length === 1 && xl0[0][0] === 450 && xl0[0][1] === 'challenge', 'three daily challenges worth of XP, in one grant', xl0);
  ok(await until(() => pays.length === n0 + 3, 15000), 'and their coins are claimed, one after another', pays.slice(n0));
  ok(pays.slice(n0).every((x) => x.member === MEM && /^Grid Runner challenge: /.test(x.reason)), 'to the linked member');
  ok(await until(() => p.evaluate(() => /casino coins sent to your Discord balance for finished challenges/.test(document.body.innerText)), 4000), 'with a banner');
  const h = await p.evaluate((y) => CHS[exKey()].hd[y], before.y);
  ok(h && h.x.length === 3 && h.k.length === 3, 'the device remembers they are paid', h);
  ok(await p.evaluate(() => stkLoad().d === chDayN() - 1 && STK.n === 1), 'and the daily streak counts that day');
  await p.evaluate(() => {
    window.__xl = [];
    chLoad();
  });
  await sleep(4500);
  const xl = await p.evaluate(() => window.__xl);
  ok(pays.length === n0 + 3 && !xl.length, 'loading again pays nothing twice', { pays: pays.slice(n0 + 3), xl });

  console.log('== starting without a connection');
  await p.route('**/chal', (r) => r.abort());
  const off = await p.evaluate(async () => {
    CHL.srv = null;
    await chLoad();
    const s = CHL.srv;
    return s && { off: s.off, daily: s.daily.map((x) => x.id), want: s.ad[chPer().day], linked: s.linked, rp: s.rp };
  });
  ok(off && off.off === 1 && off.daily.join() === off.want.join() && off.daily.length === 3, "today's challenges come from the list kept on the device", off);
  ok(off && off.linked && off.rp === 500, 'with the link and the round prize');
  const t = await p.evaluate(() => {
    const ch = CHL.srv.daily[0], x0 = PROG.xp;
    chAdd(ch.t, ch.n, ch.t === 'streak');
    return { id: ch.id, paid: chMine().xp.includes(ch.id), dxp: PROG.xp - x0 };
  });
  ok(t.paid && t.dxp > 0, 'finishing one offline pays its XP right away', t);

  console.log('== a Public Arena round won offline');
  const w = await p.evaluate(() => {
    GR_NET.state = 'offline';
    rpOffer();
    return { orw: JSON.parse(localStorage.getItem('gr-orw') || '{}')[exKey()], txt: $('rpz').innerText, hidden: $('rpz').hidden };
  });
  ok(Array.isArray(w.orw) && w.orw.length === 1 && Math.abs(w.orw[0] - Date.now()) < 60000, 'the win is kept on the device', w);
  ok(!w.hidden && /Won offline: 500 casino coins go to your Discord balance once you are back online/.test(w.txt), 'and the win box says the prize comes later', w.txt);
  const n1 = pays.length;
  await p.unroute('**/chal');
  await p.evaluate(() => { GR_NET.state = 'online'; dispatchEvent(new Event('grnet')); });
  ok(await until(() => pays.length === n1 + 2, 15000), 'back online: the challenge finished offline and the round are both paid', pays.slice(n1));
  const rp = pays.slice(n1).find((x) => /while offline/.test(x.reason));
  ok(rp && rp.cash === 500 && /won 1 Public Arena match while offline/.test(rp.reason), 'the round pays 500 coins', rp);
  ok(await until(() => p.evaluate(() => /1 match won earlier, and finished challenges/.test(document.body.innerText)), 4000), 'with a banner');
  ok(await p.evaluate(() => !JSON.parse(localStorage.getItem('gr-orw') || '{}')[exKey()]), 'and the device forgets the paid win');
  ok(await p.evaluate((id) => CHL.srv.claimed.includes(id), t.id), "today's finished challenge shows as claimed");

  console.log('== kept wins the server cannot pay (2.78.1)');
  const n2 = pays.length;
  await sleep(3200); /* the server takes one claim per rider every 3 seconds */
  await p.evaluate(() => { const t = Date.now(); orwSave([t - 10 * 60000, t - 9 * 60000]); chLoad(); });
  ok(await until(() => pays.length === n2 + 1, 15000), 'of two wins a minute apart, one is paid', pays.slice(n2));
  ok(await until(() => p.evaluate(() => /\+500 casino coins sent to your Discord balance \(1 match won earlier\)\. 1 more could not be paid: at most 40 a day, at least 2 minutes apart/.test($('pk').textContent)), 4000), 'and the banner says the other could not be paid', await p.evaluate(() => $('pk').textContent));
  ok(await p.evaluate(() => !orwLoad().length), 'the device forgets both');
  await until(() => p.evaluate(() => !CHL.settle), 4000);
  await sleep(3200);
  await p.evaluate(() => { orwSave([Date.now() - 9.5 * 60000]); chLoad(); });
  ok(await until(() => p.evaluate(() => /^1 match won earlier could not be paid: at most 40 a day, at least 2 minutes apart, for each Discord account\.$/.test($('pk').textContent)), 8000), 'none paid: the banner says so by itself', await p.evaluate(() => $('pk').textContent));
  ok(pays.length === n2 + 1 && (await p.evaluate(() => !orwLoad().length)), 'nothing more is paid, and the device forgets it');

  ok(errs.length === 0, 'no page errors', errs);
  await b.close();
  srv.close();
  console.log(fails ? `\n${fails} FAILED` : '\nall passed');
  process.exit(fails ? 1 : 0);
})();

/* Wheels in the Garage (2.53), in the browser: the Wheels tab, previews, the camera turning to the side, buying with casino coins (two taps,
   not linked, not enough coins, the casino failing), the wheels staying after a reload, the Decoy copy, and another rider seeing them.
   Needs Playwright, Node 22, and a dev server talking to a stand-in for Discord and UnbelievaBoat that this test runs on 8791:
     npx wrangler dev --port 8796 --var DISCORD_TEST_URL:http://localhost:8791/hook --var DISCORD_API_TEST:http://localhost:8791 \
       --var DISCORD_INTERACTIONS_TEST:1 --var DISCORD_BOT_TOKEN:test-token --var UNB_TOKEN:test-unb --var HUB_GAP_MS:300 --var ACCT_OFF:1
     SITE=http://localhost:8796 node test/wheels.cjs
   Use a fresh local state. */
const http = require('http');
const { chromium } = require('playwright');
const SITE = process.env.SITE || 'http://localhost:8796';
const GUILD = '1376703290284179476';
let n = 0, f = 0;
const ok = (c, m, x) => { n++; if (!c) f++; console.log((c ? 'ok   ' : 'FAIL ') + m + (c || x === undefined ? '' : ' ' + JSON.stringify(x))); };
const w = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms = 8000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await fn()) return true; } catch (e) {} await w(100); } return false; }

/* the stand-in casino */
const bal = {}, patches = [];
let patchStatus = 200;
const srv = http.createServer((req, res) => {
  let b = '';
  req.on('data', (c) => (b += c));
  req.on('end', () => {
    let j; try { j = JSON.parse(b); } catch (e) { j = {}; }
    const json = (o, c = 200) => { res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
    const m = req.url.match(/^\/unb\/guilds\/\d+\/users\/(\w+)$/);
    if (m) {
      const u = (bal[m[1]] = bal[m[1]] || { cash: 0, bank: 0 });
      if (req.method === 'GET') return json({ cash: u.cash, bank: u.bank, total: u.cash + u.bank });
      if (patchStatus !== 200) return json({}, patchStatus);
      patches.push({ member: m[1], ...j });
      u.cash += j.cash || 0; u.bank += j.bank || 0;
      return json({ cash: u.cash, bank: u.bank, total: u.cash + u.bank });
    }
    if (req.method === 'GET' && /\/roles$/.test(req.url)) return json([{ id: 'r1', name: 'Grid Rider' }]);
    if (req.method === 'GET' && /\/channels$/.test(req.url)) return json([]);
    if (req.method === 'POST' && /\/messages$/.test(req.url)) return json({ id: '1' });
    res.writeHead(204); res.end();
  });
});
const post = async (path, o) => (await fetch(SITE + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o) })).json();
async function link(k, member) {
  const c = await post('/dlink', { a: 'code', k });
  return post('/discord/interactions', { type: 2, guild_id: GUILD, member: { user: { id: member, username: member } }, data: { name: 'gridlink', options: [{ name: 'code', value: c.code }] } });
}
const foot = (pg) => pg.evaluate(() => document.querySelector('#gar .gfoot').innerText.replace(/\s*\n\s*/g, ' | '));
const pick = (pg, name) => pg.evaluate((nm) => [...document.querySelectorAll('#gar .gi')].find((e) => e.querySelector('b').textContent === nm).click(), name);
const press = (pg, label) => pg.evaluate((l) => { const b = [...document.querySelectorAll('#gar .gfb button')].find((e) => e.textContent === l); if (b) b.click(); return !!b; }, label);

(async () => {
  await new Promise((r) => srv.listen(8791, r));
  const b = await chromium.launch();
  const errs = [];
  const open = async (nm, vp) => {
    const c = await b.newContext({ viewport: vp || { width: 1280, height: 800 } });
    await c.addInitScript((x) => { window.GR_NOEV = 1; if (!localStorage.getItem('gr-name')) localStorage.setItem('gr-name', x); }, nm);
    const pg = await c.newPage();
    pg.on('pageerror', (e) => errs.push(nm + ': ' + e.message));
    await pg.goto(SITE + '/');
    await w(3000);
    return { c, pg };
  };
  const { c: ca, pg } = await open('Wheelie');

  console.log('== the Wheels tab');
  await pg.click('#garm');
  await w(500);
  await pg.click('#gar .gtab[data-k="wheels"]');
  await w(1600);
  const t = await pg.evaluate(() => ({
    tabs: [...document.querySelectorAll('#gar .gtab')].map((x) => x.textContent).join(),
    cards: [...document.querySelectorAll('#gar .gi')].map((x) => x.innerText.replace(/\n/g, ' ')),
    side: Math.abs(Math.sin(GAR.a)), others: C.filter((c) => c !== P).some((c) => c.g.visible), srv: WH.srv
  }));
  ok(t.tabs === 'Paint,Wheels,Trail,Glow,Derez', 'a Wheels tab, second', t.tabs);
  ok(t.cards.length === 10 && t.cards[0] === 'Light Rings Equipped' && t.cards.slice(1).every((x) => /\u{1FA99} (2,500|7,500|20,000)$/u.test(x)), 'ten wheels: the Light Rings on, the rest with a price', t.cards);
  ok(t.side > 0.97, 'the camera turns to the side, where wheels show best', t.side);
  ok(!t.others, 'only your bike is on the stand');
  ok(t.srv && t.srv.on && t.srv.linked === false, 'the shop says this rider is not linked yet', t.srv);
  await pick(pg, 'Spokes');
  await w(300);
  let s = await pg.evaluate(() => ({ whi: P.whi, eq: whEq(), net: whNet(), parts: P.wl[0].userData.sp.children.length }));
  ok(s.whi === 2 && s.eq === 'ring' && s.parts === 5, 'tapping Spokes puts them on the bike, without equipping them', s);
  let ft = await foot(pg);
  ok(/2,500 casino coins/.test(ft) && /Link Discord to buy/.test(ft) && !/\| Buy\b/.test(ft), 'not linked: the price, and a button to link Discord', ft);
  const r0 = await pg.evaluate(() => P.wl[0].userData.sp.rotation.z);
  await w(500);
  ok(Math.abs((await pg.evaluate(() => P.wl[0].userData.sp.rotation.z)) - r0) > 0.3, 'the wheels turn slowly on the stand');

  console.log('== linked, with coins');
  const key = await pg.evaluate(() => PRO.p[PRO.cur].key);
  bal.mWheel = { cash: 2000, bank: 1500 };
  const la = await link(key, 'mWheel');
  ok(/Linked to/.test((la && la.data && la.data.content) || ''), 'the rider links Discord', la && la.data);
  await pg.evaluate(() => whWallet(true));
  await w(800);
  ft = await foot(pg);
  ok(/Your casino coins: 3,500/.test(ft) && /\| Buy$/.test(ft), 'the Garage shows the coins (cash and bank) and a Buy button', ft);
  await pick(pg, 'Atom');
  await w(200);
  ft = await foot(pg);
  ok(/20,000 casino coins/.test(ft) && /You have 3,500\./.test(ft) && !/Buy/.test(ft), 'too dear: says how many coins you have, no Buy', ft);
  await pick(pg, 'Spokes');
  await w(200);
  ok(await press(pg, 'Buy'), 'Buy');
  ft = await foot(pg);
  ok(/Yes, buy for 2,500/.test(ft) && /Cancel/.test(ft) && !patches.length, 'asks first: nothing is taken on the first tap', ft);
  await press(pg, 'Cancel');
  ok(/\| Buy$/.test(await foot(pg)) && !patches.length, 'Cancel goes back');
  await press(pg, 'Buy');
  await press(pg, 'Yes, buy for 2,500');
  ok(await until(() => pg.evaluate(() => whEq() === 'spoke')), 'Yes buys them');
  s = await pg.evaluate(() => ({ whi: P.whi, net: whNet(), own: whCur().o, save: localStorage.getItem('gr-whl'), card: [...document.querySelectorAll('#gar .gi')][2].innerText.replace(/\n/g, ' ') }));
  ft = await foot(pg);
  ok(patches.length === 1 && patches[0].member === 'mWheel' && patches[0].cash === -2000 && patches[0].bank === -500, 'the casino took 2,000 cash and 500 bank', patches);
  ok(s.whi === 2 && s.net === 2 && s.own.join() === 'spoke' && /spoke/.test(s.save) && s.card === 'Spokes Equipped' && /Equipped/.test(ft) && /Your casino coins: 1,000/.test(ft), 'they are yours and on: saved, shown as Equipped, coins down to 1,000', { s, ft });
  await pick(pg, 'Light Rings');
  await w(200);
  ok(/\| Equip$/.test(await foot(pg)), 'the free Light Rings can be put back on any time');
  await pick(pg, 'Spokes');

  console.log('== the casino fails');
  bal.mWheel.cash = 50000;
  patchStatus = 500;
  await pg.evaluate(() => whWallet(true));
  await w(2300);
  await pick(pg, 'Hex Rims');
  await press(pg, 'Buy');
  await press(pg, 'Yes, buy for 2,500');
  await until(async () => /did not answer/.test(await foot(pg)));
  ft = await foot(pg);
  ok(/casino bot did not answer/.test(ft) && (await pg.evaluate(() => !whOwn('hex') && whEq() === 'spoke')), 'the rider is told, and does not get them', ft);
  patchStatus = 200;
  await pg.click('#gar .gback');
  await w(300);
  ok(await pg.evaluate(() => P.whi === 2 && whNet() === 2), 'leaving the Garage keeps the wheels you own on');
  ok(await pg.evaluate(() => (() => { const k = (g) => { let n = 0; g.traverse((o) => { if (o.isMesh) n++; }); return n; }; return k(decoyMk(0xffffff, 2)) === k(decoyMk(0xffffff, 0)) + 8; })()), 'a Decoy copy gets the same wheels');
  await pg.reload();
  await w(3000);
  ok(await pg.evaluate(() => P.whi === 2 && whEq() === 'spoke'), 'still on after a reload');

  console.log('== another rider sees them');
  const { c: cb, pg: pb } = await open('Watcher');
  await pg.click('#go');
  await pb.click('#go');
  const seen = await until(() => pb.evaluate(() => [...remotes.values()].some((c) => c.nm === 'Wheelie' && c.whi === 2)), 12000);
  ok(seen, 'the other rider sees the Spokes', await pb.evaluate(() => [...remotes.values()].map((c) => [c.nm, c.whi])));
  ok(await pb.evaluate(() => { const c = [...remotes.values()].find((x) => x.nm === 'Wheelie'); return !!c && c.wl[0].userData.sp.children.length === 5; }), 'built with spokes on their screen');

  ok(errs.length === 0, 'no page errors', errs);
  await ca.close(); await cb.close(); await b.close(); srv.close();
  console.log(f ? 'FAILED ' + f : 'ALL OK ' + n);
  process.exit(f ? 1 : 0);
})();

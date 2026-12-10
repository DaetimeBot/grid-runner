/* The Garage shop in the browser. Wheels (2.53): the Wheels tab, previews, the camera turning to the side, buying with casino coins (two
   taps, not linked, not enough coins, the casino failing), the Decoy copy. Bodies, paint, trails, glows and bursts (2.54): the Body tab,
   prices in every tab, buying one of each, a level reward bought early and an exclusive not for sale (2.55), a paint that changes color, everything staying after a reload, and another rider seeing it all.
   Needs Playwright, Node 22, and a dev server talking to a stand-in for Discord and UnbelievaBoat that this test runs on 8791:
     npx wrangler dev --port 8796 --var DISCORD_TEST_URL:http://localhost:8791/hook --var DISCORD_API_TEST:http://localhost:8791 \
       --var DISCORD_INTERACTIONS_TEST:1 --var DISCORD_BOT_TOKEN:test-token --var UNB_TOKEN:test-unb --var HUB_GAP_MS:300 --var ACCT_OFF:1
     SITE=http://localhost:8796 node test/garage-shop.cjs
   Use a fresh local state. */
const http = require('http');
const { chromium } = require('playwright');
const SITE = process.env.SITE || 'http://localhost:8796';
const GUILD = '1376703290284179476';
let n = 0, f = 0;
const ok = (c, m, x) => { n++; if (!c) f++; console.log((c ? 'ok   ' : 'FAIL ') + m + (c || x === undefined ? '' : ' ' + JSON.stringify(x))); };
const w = (ms) => new Promise((r) => setTimeout(r, ms));
const coins = (pg) => pg.evaluate(() => (document.querySelector('#gar .gcoin') || {}).textContent || '');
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
const pick = (pg, name) => pg.evaluate((nm) => [...document.querySelectorAll('#gar .gi')].find((e) => (e.querySelector('b') ? e.querySelector('b').textContent : e.getAttribute('aria-label').split(',')[0]) === nm).click(), name);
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
    side: Math.abs(Math.sin(GAR.a)), others: C.filter((c) => c !== P).some((c) => c.g.visible), srv: SH.srv
  }));
  ok(t.tabs === 'Paint,Body,Wheels,Trail,Glow,Derez', 'six tabs: Paint, Body, Wheels, Trail, Glow, Derez', t.tabs);
  ok(t.cards.length === 10 && t.cards[0] === 'Light Rings Equipped' && t.cards.slice(1).every((x) => /\u{1FA99} (2,500|7,500|20,000)$/u.test(x)), 'ten wheels: the Light Rings on, the rest with a price', t.cards);
  ok(t.side > 0.97, 'the camera turns to the side, where wheels show best', t.side);
  ok(!t.others, 'only your bike is on the stand');
  ok(t.srv && t.srv.on && t.srv.linked === false, 'the shop says this rider is not linked yet', t.srv);
  ok(await pg.evaluate(() => !document.querySelector('#gar .gcoin') && $('mcoin').hidden), 'not linked: no coins shown, in the Garage or on the menu card (2.56)');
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
  await pg.evaluate(() => shWallet(true));
  await w(800);
  ft = await foot(pg);
  ok((await coins(pg)) === '\u{1FA99} 3,500 casino coins' && /\| Buy$/.test(ft), 'the Garage shows the coins (cash and bank) under the rider name, and a Buy button', [await coins(pg), ft]);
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
  s = await pg.evaluate(() => ({ whi: P.whi, net: whNet(), own: shCur().o, save: localStorage.getItem('gr-whl'), card: [...document.querySelectorAll('#gar .gi')][2].innerText.replace(/\n/g, ' ') }));
  ft = await foot(pg);
  ok(patches.length === 1 && patches[0].member === 'mWheel' && patches[0].cash === -2000 && patches[0].bank === -500, 'the casino took 2,000 cash and 500 bank', patches);
  ok(s.whi === 2 && s.net === 2 && s.own.join() === 'spoke' && /spoke/.test(s.save) && s.card === 'Spokes Equipped' && /Equipped/.test(ft) && (await coins(pg)) === '\u{1FA99} 1,000 casino coins', 'they are yours and on: saved, shown as Equipped, coins down to 1,000', { s, ft });
  await pick(pg, 'Light Rings');
  await w(200);
  ok(/\| Equip$/.test(await foot(pg)), 'the free Light Rings can be put back on any time');
  await pick(pg, 'Spokes');

  console.log('== the casino fails');
  bal.mWheel.cash = 50000;
  patchStatus = 500;
  await pg.evaluate(() => shWallet(true));
  await w(2300);
  await pick(pg, 'Hex Rims');
  await press(pg, 'Buy');
  await press(pg, 'Yes, buy for 2,500');
  await until(async () => /did not answer/.test(await foot(pg)));
  ft = await foot(pg);
  ok(/casino bot did not answer/.test(ft) && (await pg.evaluate(() => !shOwn('hex') && whEq() === 'spoke')), 'the rider is told, and does not get them', ft);
  patchStatus = 200;
  await pg.click('#gar .gback');
  await w(300);
  ok(await pg.evaluate(() => P.whi === 2 && whNet() === 2), 'leaving the Garage keeps the wheels you own on');
  /* 2.56: the coins on the rider's own menu card */
  await pg.evaluate(() => shWallet(true));
  await w(800);
  s = await pg.evaluate(() => ({ hid: $('mcoin').hidden, txt: $('mcoin').innerText.replace(/\n/g, ' '), vis: $('mcoin').getBoundingClientRect().height > 0 }));
  const tot = (bal.mWheel.cash + bal.mWheel.bank).toLocaleString('en-US');
  ok(!s.hid && s.vis && s.txt === '\u{1FA99} ' + tot + ' casino coins', 'the menu card shows the coins (' + tot + ')', s);
  bal.mWheel.bank += 500; /* a round prize, paid on Discord */
  await pg.evaluate(() => {
    SH.at = 0;
    dlState();
  });
  ok(await until(() => pg.evaluate((t) => $('mcoin').innerText.includes(t), (bal.mWheel.cash + bal.mWheel.bank).toLocaleString('en-US'))), 'and catches up when the coins change');
  await pg.click('#mcoin');
  await w(500);
  ok(await pg.evaluate(() => GAR.on), 'tapping it opens the Garage');
  await pg.click('#gar .gback');
  await w(300);
  ok(await pg.evaluate(() => (() => { const k = (g) => { let n = 0; g.traverse((o) => { if (o.isMesh) n++; }); return n; }; const l = new T.MeshBasicMaterial(), d = 2 * (k(whMake(2, l)) - k(whMake(0, l))); return d !== 0 && k(decoyMk(0xffffff, 2, 0)) === k(decoyMk(0xffffff, 0, 0)) + d; })()), 'a Decoy copy gets the same wheels');

  console.log('== bodies (2.54)');
  await pg.click('#garm');
  await w(500);
  await pg.click('#gar .gtab[data-k="body"]');
  await w(1200);
  const bc = await pg.evaluate(() => [...document.querySelectorAll('#gar .gi')].map((x) => x.innerText.replace(/\n/g, ' ')));
  ok(bc.join('|') === 'Classic Equipped|Wedge \u{1FA99} 5,000|Arrow \u{1FA99} 5,000|Chopper \u{1FA99} 15,000|Tank \u{1FA99} 15,000|Phantom \u{1FA99} 50,000|Crystal \u{1FA99} 50,000', 'seven bodies: the Classic on, six for 5,000 to 50,000', bc);
  ok((await pg.evaluate(() => Math.abs(Math.sin(GAR.a)))) > 0.97, 'the camera turns to the side for bodies too');
  await pick(pg, 'Phantom');
  await w(300);
  s = await pg.evaluate(() => ({ bdi: P.bdi, eq: bdEq(), net: bdNet(), parts: P.bl.length }));
  ok(s.bdi === 5 && s.eq === 'classic' && s.net === 5 && s.parts === 4, 'tapping Phantom puts it on the bike (a shell, its edges and two stripes), without equipping it', s);
  bal.mWheel = { cash: 1000, bank: 200000 };
  await pg.evaluate(() => shWallet(true));
  await w(2300);
  await press(pg, 'Buy');
  ft = await foot(pg);
  ok(/Phantom body/.test(ft) && /Yes, buy for 50,000/.test(ft), 'Buy asks: yes, buy for 50,000', ft);
  await press(pg, 'Yes, buy for 50,000');
  ok(await until(() => pg.evaluate(() => bdEq() === 'b_phantom')), 'Yes buys it and puts it on');
  let pt = patches[patches.length - 1];
  ok(pt.reason === 'Grid Runner Garage: Phantom body' && pt.cash === -1000 && pt.bank === -49000, 'the casino took 50,000 (1,000 cash, 49,000 bank) for the Phantom body', pt);
  ok(/Equipped/.test(await foot(pg)) && (await pg.evaluate(() => P.bdi === 5 && bdNet() === 5)), 'shown as Equipped');

  console.log('== paint, trails, glows, bursts (2.54)');
  await pg.click('#gar .gtab[data-k="paint"]');
  await w(300);
  const pc = await pg.evaluate(() =>
    [...document.querySelectorAll('#gar .gi')].map((x) => x.getAttribute('aria-label').split(',')[0] + (x.style.backgroundImage ? '~' : '') + (x.querySelector('.glk') ? x.querySelector('.glk').textContent : ''))
  );
  const sp = pc.slice(pc.indexOf('Cobalt Sky\u{1FA99}'), pc.indexOf('Cobalt Sky\u{1FA99}') + 15);
  ok(
    sp.join() === 'Cobalt Sky\u{1FA99},Lemon Drop\u{1FA99},Orchid\u{1FA99},Pearl~\u{1FA99},Ember~\u{1FA99},Deep Sea~\u{1FA99},Prism~\u{1FA99},Glitch~\u{1FA99},Storm~\u{1FA99},Mint\u{1FA99},Periwinkle\u{1FA99},Chrome~\u{1FA99},Gold Rush~\u{1FA99},Siren~\u{1FA99},Cosmic~\u{1FA99}',
    'fifteen paints only for coins, the ten that change color shown with their colors (2.55: six more)',
    sp
  );
  ok(pc.includes('Sakura\u{1FA99}') && pc.includes('Plasma Violet\u{1FA99}') && pc.includes('Parchment\u{1F512}'), 'level colors can be bought too (2.55); exclusives stay locked', pc);
  const ord = await pg.evaluate(() => {
    const L = [...document.querySelectorAll('#gar .gi')].map((x) => x.getAttribute('aria-label').split(',')[0]),
      lv = XCOL.filter((x) => !x[3] || x[3][0] === '~').map((x) => L.indexOf(x[2])),
      ex = XCOL.filter((x) => x[3] && x[3][0] !== '$' && x[3][0] !== '~').map((x) => L.indexOf(x[2]));
    return { cobalt: L.indexOf('Cobalt Sky'), cosmic: L.indexOf('Cosmic'), lastLevel: Math.max(...lv), firstEx: Math.min(...ex), n: lv.length };
  });
  ok(ord.n === 24 && ord.cobalt > ord.lastLevel && ord.cosmic < ord.firstEx, 'after the level colors and before the exclusives', ord);
  const items = [
    ['paint', 'Prism', '5,000', 'Prism paint', () => myCol === 0xff40a0],
    ['trail', 'Nebula', '20,000', 'Nebula trail', () => PROG.sty === 11],
    ['glow', 'Sonar', '2,500', 'Sonar glow', () => PROG.gfx === 12],
    ['derez', 'Supernova', '20,000', 'Supernova derez burst', () => PROG.bfx === 4, 'Level 68 · '] /* 2.55: a level reward, bought early */,
    ['derez', 'Warp', '20,000', 'Warp derez burst', () => PROG.bfx === 12]
  ];
  for (const [tab, nm, price, what, on, lvl = ''] of items) {
    await pg.click('#gar .gtab[data-k="' + tab + '"]');
    await w(2200);
    await pick(pg, nm);
    await w(200);
    ft = await foot(pg);
    const card = tab === 'paint' ? '' : await pg.evaluate((n) => [...document.querySelectorAll('#gar .gi')].find((e) => e.querySelector('b').textContent === n).innerText.replace(/\n/g, ' '), nm);
    ok(new RegExp(price + ' casino coins').test(ft) && (tab === 'paint' || card === nm + ' ' + lvl + '\u{1FA99}' + (lvl ? ' ' : ' ') + price) && (!lvl || /or free at level 68/.test(ft)), what + ': for ' + price + ' coins' + (lvl ? ', or free at level 68' : ''), { ft, card });
    await press(pg, 'Buy');
    await press(pg, 'Yes, buy for ' + price);
    ok(await until(() => pg.evaluate(on)), what + ' bought and put on');
    pt = patches[patches.length - 1];
    ok(pt.reason === 'Grid Runner Garage: ' + what && pt.bank === -+price.replace(',', ''), 'the casino took ' + price, pt);
  }
  await w(2500); /* the Warp burst has played and the bike is back */
  const ph = [];
  for (let i = 0; i < 6; i++) {
    ph.push(await pg.evaluate(() => P.wmat.color.getHex()));
    await w(250);
  }
  ok(new Set(ph).size >= 3 && !ph.includes(0xff40a0), 'Prism paint changes color as the bike sits there', ph.map((x) => x.toString(16)));
  ok(await pg.evaluate(() => !colOK(0x3d9bff) && colOK(0xff40a0)), 'a paint not bought stays locked');
  s = await pg.evaluate(() => ({ lv: PROG.lv, ok: okL(68, '~ld_supernova'), card: [...document.querySelectorAll('#gar .gi')].find((e) => e.querySelector('b').textContent === 'Supernova').innerText.replace(/\n/g, ' ') }));
  ok(s.lv < 68 && s.ok && s.card === 'Supernova Owned', 'Supernova stays yours below level 68, shown as Owned', s);
  await pick(pg, 'Singularity');
  await w(200);
  ft = await foot(pg);
  const exc = await pg.evaluate(() => [...document.querySelectorAll('#gar .gi')].find((e) => e.querySelector('b').textContent === 'Singularity').innerText.replace(/\n/g, ' '));
  ok(exc === 'Singularity Exclusive' && /Exclusive: Beat Claude 100 times/.test(ft) && !/casino coins|Buy/.test(ft), 'an exclusive is not for sale: it says how to earn it', { exc, ft });
  await w(4000); /* its preview has played */
  ok(await pg.evaluate(() => GAR.pv.bfx === 9 && PROG.bfx === 12), 'previewing it does not equip it');
  ph.length = 0;
  for (let i = 0; i < 6; i++) {
    ph.push(await pg.evaluate(() => P.wmat.color.getHex()));
    await w(250);
  }
  ok(new Set(ph).size >= 3, 'and the paint changes color again once the preview is over', ph.map((x) => x.toString(16)));
  await pg.click('#gar .gback');
  await w(300);
  ok(await pg.evaluate(() => (() => { const k = (g) => { let n = 0; g.traverse((o) => { if (o.isMesh) n++; }); return n; }; const b = (i) => bodyMake(i, 0xffffff).reduce((n, o) => n + k(o), 0), i = BODY.findIndex((_, j) => b(j) !== b(0)); return i > 0 && k(decoyMk(0xffffff, 0, i)) === k(decoyMk(0xffffff, 0, 0)) + b(i) - b(0); })()), 'a Decoy copy gets the same body');
  await pg.reload();
  await w(3000);
  s = await pg.evaluate(() => ({ whi: P.whi, wh: whEq(), bdi: P.bdi, bd: bdEq(), col: myCol, sty: PROG.sty, gfx: PROG.gfx, bfx: PROG.bfx }));
  ok(s.whi === 2 && s.wh === 'spoke' && s.bdi === 5 && s.bd === 'b_phantom' && s.col === 0xff40a0 && s.sty === 11 && s.gfx === 12 && s.bfx === 12, 'everything bought is still on after a reload', s);

  console.log('== another rider sees them');
  const { c: cb, pg: pb } = await open('Watcher');
  await pg.click('#go');
  await pb.click('#go');
  const seen = await until(() => pb.evaluate(() => [...remotes.values()].some((c) => c.nm === 'Wheelie' && c.whi === 2 && c.bdi === 5)), 12000);
  ok(seen, 'the other rider sees the Spokes and the Phantom body', await pb.evaluate(() => [...remotes.values()].map((c) => [c.nm, c.whi, c.bdi])));
  ok(await pb.evaluate(() => { const c = [...remotes.values()].find((x) => x.nm === 'Wheelie'); return !!c && c.wl[0].userData.sp.children.length === 5 && c.bl.length === 4; }), 'built with spokes and the Phantom shell on their screen');
  s = await pb.evaluate(() => { const c = [...remotes.values()].find((x) => x.nm === 'Wheelie'); return c && { col: c.col, sty: c.sty, gfx: c.gfx, bfx: c.bfx }; });
  ok(s && s.col === 0xff40a0 && s.sty === 11 && s.gfx === 12 && s.bfx === 12, 'and the Prism paint, Nebula trail, Sonar glow and Warp burst', s);
  ok(await pb.evaluate(() => $('mcoin').hidden && !JSON.stringify([...remotes.values()].map((c) => c.presence || {})).includes('cash')), 'no one else sees the coins: not on their menu, not in what riders send (2.56)');

  ok(errs.length === 0, 'no page errors', errs);
  await ca.close(); await cb.close(); await b.close(); srv.close();
  console.log(f ? 'FAILED ' + f : 'ALL OK ' + n);
  process.exit(f ? 1 : 0);
})();

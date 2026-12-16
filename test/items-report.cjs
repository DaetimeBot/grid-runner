/* How the items are used (2.70; one box count again in 2.71): the page counts boxes, rolls, uses, derezzes and Shield saves and sends them with its frame-rate
   summary to /items; the /items page shows the totals. Needs Playwright with Chromium and a dev server with a fresh state:
     npx wrangler dev --port 8786 --var ACCT_OFF:1 --var PERF_MIN_SEC:2 --persist-to <new folder>
     SITE=http://localhost:8786 node test/items-report.cjs */
const { chromium } = require('playwright');
const SITE = process.env.SITE || 'http://localhost:8786';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const ok = (c, m, x) => { if (!c) { fails++; console.log('  FAIL', m, x !== undefined ? JSON.stringify(x) : ''); } else console.log('  ok  ', m); };
const sum = async (q = '') => (await fetch(SITE + '/items?f=json' + q)).json();
const until = async (fn, ms = 10000) => { const t0 = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > ms) return null; await sleep(250); } };
const z = () => [0, 0, 0, 0, 0, 0, 0];
const good = { v: '9.9.9', d: 'computer', k: 'arena', sec: 120, bx: 6, p: [1, 1, 0, 1, 1, 0, 1], u: [1, 1, 0, 1, 1, 0, 0], x: [0, 0, 0, 1, 1, 0, 0], y: z(), bu: z(), s: 1 };
let ipn = 1;
/* each report from its own address, except where the test is about one address */
const post = (body, h = {}) => fetch(SITE + '/items', { method: 'POST', headers: { 'CF-Connecting-IP': '10.7.0.' + ipn++, ...h }, body: typeof body === 'string' ? body : JSON.stringify(body) });

(async () => {
  console.log('== the route');
  ok((await sum()).n === 0, 'a fresh site has no reports');
  ok((await post('not json')).status === 400, 'a report that is not JSON is refused');
  ok((await post({ ...good, pad: 'x'.repeat(2000) })).status === 413, 'a report over 1 KB is refused');
  ok((await post({ ...good, v: '' })).status === 400, 'a report without a version is refused');
  ok((await post({ ...good, sec: 1 })).status === 400, 'a report of almost no riding is refused');
  ok((await post({ ...good, b: 'lots' })).status === 400, 'a report with a count that is not a list is refused');
  ok((await post(good, { Origin: 'https://evil.example' })).status === 403, 'a report from another site is refused');
  const page = await fetch(SITE + '/items');
  ok(page.ok && /text\/html/.test(page.headers.get('content-type')) && /No reports yet/.test(await page.text()), 'the /items page says there are none yet');
  const { bx: _bx, ...old } = good; /* a page on 2.70.0 sends the boxes by color (b) */
  ok((await post({ ...old, v: '2.70.0-x', sec: 99999, d: 'toaster', k: 'nonsense', b: [-5, 1e9, 'a'], p: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13], s: -4 })).status === 204, 'a 2.70.0 report with silly numbers is accepted but tidied');
  let S = await sum();
  ok(S.n === 1 && S.min === 60 && S.versions[0].k === '2.70.0' && S.saves === 0, 'the riding time and version are tidied', S);
  ok(S.boxes === 999, 'its boxes by color are added up into one count, kept between 0 and 999', S.boxes);
  ok(S.items.length === 12 && S.items[11].k === 'Overcharge' && S.items.map((i) => i.got).join() === '1,2,3,4,5,6,7,8,9,10,11,12', 'only the twelve items are kept', S.items.map((i) => i.got));
  const codes = []; for (let i = 0; i < 7; i++) codes.push((await post(good, { 'CF-Connecting-IP': '10.4.4.4' })).status);
  ok(codes.filter((c) => c === 204).length === 6 && codes[6] === 429, 'one address can send 6 a minute', codes);
  ok((await post({ ...good, v: '1.2.3' })).status === 204, 'a report from another version');
  S = await sum();
  ok(S.n === 8 && S.boxes === 999 + 7 * 6, 'all the accepted reports are counted, and their boxes', [S.n, S.boxes]);
  const it = S.items;
  ok(it[3].k === 'Mine' && it[3].type === undefined && it[3].got === 4 + 7 && it[3].used === 8 && it[3].dz === 8 && it[3].per100 === 100, 'the item totals add up', it[3]);
  ok(it[1].k === 'Shield' && it[0].k === 'Turbo' && S.saves === 7, 'items in game order, Shield saves add up', [it[0], it[1], S.saves]);
  ok(it[5].used === 0 && it[5].per100 === 0 && it[5].usedPct === 0, 'an item nobody used shows no shares', it[5]);
  const v69 = await sum('&v=1.2.3');
  ok(v69.n === 1 && v69.v === '1.2.3', 'the totals can be for one version', v69);
  const html = await (await fetch(SITE + '/items')).text();
  ok(/Boxes taken: 1041\./.test(html) && /Trail Wipe/.test(html) && /Per 100 uses/.test(html) && /Hits blocked by a Shield item: 7/.test(html) && /Last 7 days/.test(html), 'the /items page shows the tables');
  ok((await (await fetch(SITE + '/items?days=1')).text()).includes('<b>Last day</b>'), 'and can show the last day');
  ok((await (await fetch(SITE + '/items?v=<b>x')).text()).indexOf('<b>x') < 0, 'a version in the address is not put on the page as it is');

  console.log('== a real ride');
  const b = await chromium.launch({ args: ['--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const c = await b.newContext({ viewport: { width: 1000, height: 700 } });
  await c.addInitScript(() => { try { localStorage.setItem('gr-name', 'Boxy'); } catch (e) {} });
  const p = await c.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
  const sent = []; p.on('request', (r) => { if (r.url().endsWith('/items') && r.method() === 'POST') sent.push(r.postData()); });
  await p.goto(SITE + '/'); await until(() => p.evaluate(() => !!document.getElementById('go') && typeof VER === 'string'));
  await p.evaluate(() => { for (const id of ['wnp', 'rwd']) { const e = document.getElementById(id); if (e) e.style.display = 'none'; } document.getElementById('go').click(); });
  ok(await until(() => p.evaluate(() => run === true && P.alive)), 'the rider starts riding');
  await p.evaluate(() => { const k = window.kill; window.kill = function (c) { if (c === P) return; return k.apply(this, arguments); }; });
  /* take a box, get its item and use it; then 10 seconds of riding is too little to send */
  const got = await p.evaluate(() => {
    istReset(); itemReset(); invT = now + 9;
    const b = BX.find((x) => !x.gone);
    // Pin this reporting fixture to Overcharge. Blink and Trail Breaker
    // require safe/valid targets and can correctly decline to spend a roll.
    const pick = itemPick;
    itemPick = () => 12;
    P.p.set(b.x - 9, 0, b.z); bxPx = b.x - 9; bxPz = b.z; P.p.set(b.x + 3, 0, b.z); itemStep(0.016);
    itemPick = pick;
    itmRoll = now - 1; itemStep(0.016); const id = itm; itemUse();
    IST.sec = 10; perfSend();
    return { id, bx: IST.bx, sec: IST.sec };
  });
  await sleep(800);
  ok(got.id === 12 && got.bx === 1 && sent.length === 0, 'after a short ride nothing is sent and the counts are kept', [got, sent.length]);
  const before = (await sum()).n;
  await p.evaluate(() => { IST.sec = 40; perfSend(); });
  ok(await until(async () => (await sum()).n > before), 'after a longer ride the counts are sent with the frame-rate summary');
  const rec = sent.length ? JSON.parse(sent[0]) : {};
  const ver = await p.evaluate(() => VER);
  ok(rec.v === ver && rec.d === 'computer' && rec.k === 'arena' && rec.sec === 40 && rec.bx === 1 && rec.b === undefined && rec.p[got.id - 1] === 1 && rec.u[got.id - 1] === 1, 'with the version, the box, the item it rolled and its use', rec);
  ok(!/Boxy|localhost|gr-|peer/.test(sent[0] || ''), 'and no rider name or address', sent[0]);
  ok(await p.evaluate(() => IST.sec < 3 && IST.bx === 0 && IST.sent === 1), 'the page starts counting again');
  const mine = await sum('&v=' + ver);
  ok(mine.n === 1 && mine.boxes === 1 && mine.items[got.id - 1].used === 1, 'the /items totals for this version show it', mine);
  ok(errs.length === 0, 'no page errors', errs);
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nall passed');
  process.exit(fails ? 1 : 0);
})();

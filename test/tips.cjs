/* 2.46: the tip card on the main menu. Needs the Worker:  npx wrangler dev --port 8799 --var ACCT_OFF:1
   then  SITE=http://localhost:8799 node test/tips.cjs   (screenshots go to the system temp folder) */
const { chromium } = require('playwright');
const SITE = process.env.SITE || 'http://localhost:8799', D = require('os').tmpdir() + '/';
let n = 0, f = 0;
const ok = (c, m, x) => { n++; if (!c) f++; console.log((c ? 'ok   ' : 'FAIL ') + m + (c || x === undefined ? '' : ' ' + JSON.stringify(x))); };
const w = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch();
  const errs = [];
  const c = await b.newContext({ viewport: { width: 1280, height: 850 } });
  const p = await c.newPage();
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(SITE + '/');
  await w(3000);
  ok(await p.evaluate(() => !$('tip').hidden && /^TIP/.test($('tip').innerText) && $('tip').getBoundingClientRect().height > 30), 'the main menu shows a tip');
  ok(await p.evaluate(() => { const t = $('tip').getBoundingClientRect(), h = $('mhd').getBoundingClientRect(); return t.bottom <= h.top + 1; }), 'above Choose how to ride on a computer');
  await p.screenshot({ path: D + 'tips-desktop.png' });
  /* every tip that fits this rider renders, and Next tip walks through all of them */
  const seen = await p.evaluate(() => { const s = new Set(); for (let i = 0; i < TIPS.length + 2; i++) { $('tip').querySelector('button[aria-label="Next tip"]').click(); s.add(tipI); } return [...s]; });
  const want = await p.evaluate(() => TIPS.map((t, i) => i).filter((i) => tipOk(TIPS[i])));
  ok(want.every((i) => seen.includes(i)) && seen.length === want.length, 'Next tip goes through every tip that fits (' + want.length + ')', { seen, want });
  ok(await p.evaluate(() => TIPS.every((t, i) => { tipI = i; try { const x = typeof t[1] === 'function' ? t[1]() : t[1]; return typeof x === 'string' && x.length > 20 && x.length < 200 && !/undefined|NaN/.test(x); } catch (e) { return false; } })), 'every tip text is a clean sentence');
  ok(await p.evaluate(() => /Every day at \d{1,2}:\d{2}/.test(TIPS.find((t) => t[0] === 'Prime time')[1]())), 'the prime time tip gives the time on the rider\'s own clock');
  /* the Discord tip: only for riders who have not linked */
  const dl = await p.evaluate(() => { const t = TIPS.find((x) => x[0] === 'Link Discord'); const a = tipOk(t); DL.linked = true; const b2 = tipOk(t); DL.linked = false; return [a, b2]; });
  ok(dl[0] === true && dl[1] === false, 'the Discord tip shows only while the rider is not linked', dl);
  /* a tip's button opens the right place */
  await p.evaluate(() => { tipI = TIPS.findIndex((x) => x[0] === 'Rewards') - 1; tipShow(1); });
  ok(await p.evaluate(() => /Rewards:/.test($('tip').innerText)), 'the Rewards tip', await p.evaluate(() => $('tip').innerText));
  await p.evaluate(() => [...$('tip').querySelectorAll('button')].find((x) => x.textContent === 'Garage').click());
  await w(300);
  ok(await p.evaluate(() => GAR.on), 'its button opens the Garage (2.78), where rewards are put on');
  await p.evaluate(() => garShow(false));
  /* rotation: a new tip after a while, but not while the pointer is on it */
  const r = await p.evaluate(async () => { tipNext(0); const a = tipI; tipHold = true; tipShow(0); const before = tipI; tipHold = false; return [a, before]; });
  ok(r[0] === r[1], 'showing again with no step keeps the tip');
  ok(await p.evaluate(() => typeof TIP_MS === 'number' && TIP_MS >= 10000), 'it changes every ' + (await p.evaluate(() => TIP_MS)) / 1000 + ' seconds');
  /* 2.47: the line under Easy / Normal / Hard on the duel card says what the picked difficulty means */
  const dd = await p.evaluate(() => {
    const o = {};
    for (const k of ['easy', 'normal', 'hard']) {
      document.querySelector('#tdu .diff button[data-k="' + k + '"]').click();
      const e = document.querySelector('#tdu .dfi');
      o[k] = { txt: e.innerText, vis: e.getBoundingClientRect().height > 10, title: document.querySelector('#tdu .diff button[data-k="' + k + '"]').title };
    }
    return o;
  });
  ok(/^Easy: .*do not count toward the Claude rewards/.test(dd.easy.txt) && dd.easy.vis, 'picking Easy says what it means', dd.easy);
  ok(/^Normal: .*count toward the Claude rewards/.test(dd.normal.txt), 'Normal too', dd.normal);
  ok(/^Hard: .*Claude Slayer/.test(dd.hard.txt), 'and Hard', dd.hard);
  ok(['easy', 'normal', 'hard'].every((k) => dd[k].title.length > 30), 'each button has the same text as a hover title');
  await p.screenshot({ path: D + 'duel-info.png' });
  await p.evaluate(() => document.querySelector('#tdu .diff button[data-k="normal"]').click());
  /* phone */
  const c2 = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const q = await c2.newPage();
  q.on('pageerror', (e) => errs.push(e.message));
  await q.goto(SITE + '/');
  await w(3000);
  const ph = await q.evaluate(() => { const r = $('tip').getBoundingClientRect(); return { w: Math.round(r.width), vis: !$('tip').hidden, over: r.right <= innerWidth + 1 }; });
  ok(ph.vis && ph.w > 330 && ph.over, 'on a phone it is full width and fits the screen', ph);
  await q.evaluate(() => document.querySelector('#tdu .diff button[data-k="hard"]').click());
  await q.evaluate(() => $('tdu').scrollIntoView({ block: 'center' }));
  await w(300);
  await q.screenshot({ path: D + 'duel-info-phone.png' });
  await q.evaluate(() => document.querySelector('#tdu .diff button[data-k="normal"]').click());
  await q.evaluate(() => $('tip').scrollIntoView({ block: 'center' }));
  await w(300);
  await q.screenshot({ path: D + 'tips-phone.png' });
  ok(errs.length === 0, 'no page errors', errs);
  console.log(f ? 'FAILED ' + f : 'ALL OK ' + n);
  await b.close();
  process.exit(f ? 1 : 0);
})();

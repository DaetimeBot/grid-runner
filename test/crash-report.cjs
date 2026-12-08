/* Crash reports (2.36): errors in players' browsers reach /err and are counted. Needs Playwright with Chromium and a dev server with a fresh state:
     npx wrangler dev --port 8781 --var ACCT_OFF:1 --persist-to <new folder>
     SITE=http://localhost:8781 node test/crash-report.cjs */
const { chromium } = require('playwright');
const SITE = process.env.SITE || 'http://localhost:8781';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const ok = (c, m, x) => { if (!c) { fails++; console.log('  FAIL', m, x !== undefined ? JSON.stringify(x) : ''); } else console.log('  ok  ', m); };
const list = async () => (await fetch(SITE + '/err?f=json')).json();
const until = async (fn, ms = 8000) => { const t0 = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > ms) return null; await sleep(200); } };

(async () => {
  console.log('== the route');
  ok((await list()).length === 0, 'a fresh site has no errors');
  let r = await fetch(SITE + '/err', { method: 'POST', body: 'not json' });
  ok(r.status === 400, 'a report that is not JSON is refused', r.status);
  r = await fetch(SITE + '/err', { method: 'POST', body: JSON.stringify({ v: '1.0.0', m: 'x'.repeat(2000) }) });
  ok(r.status === 413, 'a report over 1 KB is refused', r.status);
  r = await fetch(SITE + '/err', { method: 'POST', body: JSON.stringify({ v: '', m: 'no version' }) });
  ok(r.status === 400, 'a report without a version is refused', r.status);
  r = await fetch(SITE + '/err', { method: 'POST', headers: { Origin: 'https://evil.example' }, body: JSON.stringify({ v: '1.0.0', m: 'x' }) });
  ok(r.status === 403, 'a report from another site is refused', r.status);
  const page = await fetch(SITE + '/err');
  ok(page.ok && /text\/html/.test(page.headers.get('content-type')) && /No errors reported/.test(await page.text()), 'the /err page says there are none');

  const b = await chromium.launch({ args: ['--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const open = async (inject) => {
    const c = await b.newContext({ viewport: { width: 1000, height: 700 } });
    await c.addInitScript(() => { try { localStorage.setItem('gr-name', 'Crashy'); } catch (e) {} });
    if (inject) await c.route(SITE + '/', async (route) => { const res = await route.fetch(); route.fulfill({ response: res, body: (await res.text()).replace('</body>', inject + '</body>') }); });
    const p = await c.newPage(); await p.goto(SITE + '/'); await sleep(1500); return p;
  };

  console.log('== an error in the game');
  const A = await open();
  ok((await list()).length === 0, 'a normal page load reports nothing');
  await A.evaluate(() => { setTimeout(() => { null.boom(); }, 0); });
  let rows = await until(async () => { const l = await list(); return l.length ? l : null; });
  const ver = await A.evaluate(() => VER);
  const e1 = rows && rows[0];
  ok(e1 && e1.n === 1 && e1.v === ver && /null/.test(e1.m) && e1.pc === 1 && e1.ph === 0 && /Chrome/.test(e1.b) && e1.s, 'the error arrives once, with the version, message, place, device and browser', e1);
  ok(e1 && !/Crashy|localhost/.test(JSON.stringify(e1)), 'with no rider name and no site address in it', e1);
  await A.evaluate(() => { setTimeout(() => { null.boom(); }, 0); });
  await sleep(1500);
  ok((await list())[0].n === 1, 'the same error again on the same page is not sent twice');
  await A.evaluate(() => { for (let i = 0; i < 9; i++) setTimeout(() => { throw new Error('many ' + i); }, 0); });
  await sleep(1500);
  ok((await list()).length === 5, 'one page sends at most 5 different errors', (await list()).length);
  await A.evaluate(() => { Promise.reject(new Error('async boom')); fetch('http://localhost:1/nothing').catch(() => {}); Promise.reject(new TypeError('Failed to fetch')); });
  await sleep(1500);
  ok(!(await list()).some((x) => /async boom|Failed to fetch/.test(x.m)), 'past the limit nothing more is sent');

  const B = await open();
  await B.evaluate(() => { setTimeout(() => { null.boom(); }, 0); });
  ok(await until(async () => (await list()).find((x) => /null/.test(x.m) && x.n === 2)), 'the same error from another player adds to the count');
  await B.evaluate(() => { Promise.reject(new Error('async boom')); Promise.reject(new TypeError('Failed to fetch')); });
  ok(await until(async () => (await list()).some((x) => /Unhandled: async boom/.test(x.m))), 'an error in async code is reported too');
  await sleep(800);
  ok(!(await list()).some((x) => /Failed to fetch/.test(x.m)), 'but a failed network call is not');

  console.log('== an error that stops the game from starting');
  await open('<script>const dupe=1;</script><script>const dupe=2;</script>');
  ok(await until(async () => (await list()).some((x) => /dupe/.test(x.m) && x.v === ver)), 'is reported, with the version read from the page', (await list()).map((x) => x.m));

  const html = await (await fetch(SITE + '/err')).text();
  ok(/<table>/.test(html) && /during a ride|computer/.test(html), 'the /err page lists them');
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nall passed');
  process.exit(fails ? 1 : 0);
})();

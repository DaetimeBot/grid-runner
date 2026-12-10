/* How the game runs (2.39): while riding, the page sends frame and ping summaries to /perf, and the /perf page shows the totals.
   Also checks the quicker double turn (35 ms between turns). Needs Playwright with Chromium and a dev server with a fresh state:
     npx wrangler dev --port 8784 --var ACCT_OFF:1 --var PERF_MIN_SEC:2 --persist-to <new folder>
     SITE=http://localhost:8784 node test/perf-report.cjs */
const { chromium } = require('playwright');
const SITE = process.env.SITE || 'http://localhost:8784';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const ok = (c, m, x) => { if (!c) { fails++; console.log('  FAIL', m, x !== undefined ? JSON.stringify(x) : ''); } else console.log('  ok  ', m); };
const sum = async (q = '') => (await fetch(SITE + '/perf?f=json' + q)).json();
const until = async (fn, ms = 10000) => { const t0 = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > ms) return null; await sleep(250); } };
const good = { v: '9.9.9', d: 'computer', q: 2, pr: 1, cap: 0, f: 60, s: 0.5, w: 20, p: 40, j: 3, n: 4, k: 'arena', sec: 120 };
const post = (body, h = {}) => fetch(SITE + '/perf', { method: 'POST', headers: h, body: typeof body === 'string' ? body : JSON.stringify(body) });

(async () => {
  console.log('== the route');
  ok((await sum()).n === 0, 'a fresh site has no reports');
  ok((await post('not json')).status === 400, 'a report that is not JSON is refused');
  ok((await post({ ...good, pad: 'x'.repeat(2000) })).status === 413, 'a report over 1 KB is refused');
  ok((await post({ ...good, v: '' })).status === 400, 'a report without a version is refused');
  ok((await post({ ...good, sec: 1 })).status === 400, 'a report of almost no riding is refused');
  ok((await post(good, { Origin: 'https://evil.example' })).status === 403, 'a report from another site is refused');
  const page = await fetch(SITE + '/perf');
  ok(page.ok && /text\/html/.test(page.headers.get('content-type')) && /No reports yet/.test(await page.text()), 'the /perf page says there are none yet');
  ok((await post({ ...good, f: 99999, p: -5, k: 'nonsense', d: 'toaster' })).status === 204, 'a report with silly numbers is accepted but tidied');
  let S = await sum();
  ok(S.n === 1 && S.devices[0].k === 'computer' && S.devices[0].fps === 1000 && S.kinds[0].k === 'solo', 'out-of-range numbers are clamped, unknown kinds become solo', S.devices);
  /* 2.71.7: iPhones (and iPads) and Android phones are kept apart; other phones, and every phone before, stay 'phone' */
  for (const d of ['ios', 'android', 'phone']) await post({ ...good, d }, { 'CF-Connecting-IP': '10.5.5.' + d.length });
  S = await sum();
  const dk = S.devices.map((x) => x.k).sort().join('|');
  ok(S.n === 4 && dk === 'Android|computer|iPhone or iPad|phone (other, or before 2.71.7)', 'iPhones, Android phones and other phones are shown apart', S.devices);
  /* 2.71.8: rd, the floor reflection switched off for a slow phone; only 1 counts */
  await post({ ...good, d: 'android', rd: 1 }, { 'CF-Connecting-IP': '10.6.6.1' });
  await post({ ...good, d: 'android', rd: 'yes' }, { 'CF-Connecting-IP': '10.6.6.2' });
  await post({ ...good, v: '2.71.7', d: 'android' }, { 'CF-Connecting-IP': '10.6.6.3' }); /* too old to say: left out of the share */
  S = await sum();
  const an = S.devices.find((x) => x.k === 'Android') || {}, cp = S.devices.find((x) => x.k === 'computer') || {};
  ok(an.n === 4 && an.rd === 33 && cp.rd === 0, 'the share of reports with the reflection switched off, per device (only rd 1 counts, only versions that can say)', S.devices);
  const ph = await (await fetch(SITE + '/perf')).text();
  ok(/<th>Reflections off<\/th>/.test(ph) && /<td>33%<\/td>/.test(ph), 'the /perf page has a Reflections off column', ph.slice(0, 0));
  ok(S.gfx.some((x) => x.k === 'Android, High') && S.gfx.some((x) => x.k === 'iPhone or iPad, High'), 'and by graphics setting too', S.gfx.map((x) => x.k));
  const codes = []; for (let i = 0; i < 7; i++) codes.push((await post(good, { 'CF-Connecting-IP': '10.4.4.4' })).status);
  ok(codes.filter((c) => c === 204).length === 6 && codes[6] === 429, 'one address can send 6 a minute', codes);

  console.log('== a real ride');
  const b = await chromium.launch({ args: ['--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const c = await b.newContext({ viewport: { width: 1000, height: 700 } });
  await c.addInitScript(() => { window.GR_PERF_MS = 4000; window.GR_PERF_MIN = 2000; try { localStorage.setItem('gr-name', 'Speedy'); } catch (e) {} });
  const p = await c.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
  const sent = []; p.on('request', (r) => { if (r.url().endsWith('/perf') && r.method() === 'POST') sent.push(r.postData()); });
  await p.goto(SITE + '/'); await until(() => p.evaluate(() => !!document.getElementById('go') && typeof VER === 'string'));
  const before = (await sum()).n;
  await p.evaluate(() => { for (const id of ['wnp', 'rwd']) { const e = document.getElementById(id); if (e) e.style.display = 'none'; } document.getElementById('go').click(); });
  ok(await until(() => p.evaluate(() => run === true && P.alive)), 'the rider starts riding');
  await p.evaluate(() => { const k = window.kill; window.kill = function (c) { if (c === P) return; return k.apply(this, arguments); }; }); /* stay alive while frames are counted */
  ok(await until(async () => (await sum()).n > before, 15000), 'after a few seconds of riding a report arrives');
  const rec = sent.length ? JSON.parse(sent[0]) : {};
  const ver = await p.evaluate(() => VER);
  ok(rec.v === ver && rec.d === 'computer' && rec.rd === 0 && rec.f > 0 && rec.sec >= 2 && rec.k === 'arena' && rec.n >= 1 && rec.w > 0, 'it has the version, device, frame rate, room and riders', rec);
  ok(!/Speedy|localhost|gr-/.test(sent[0] || ''), 'with no rider name or address in it', sent[0]);
  S = await sum();
  ok(S.versions.some((v) => v.k === ver) && S.kinds.some((k) => k.k === 'arena'), 'the totals list this version and the arena', S.versions.map((v) => v.k));
  const html = await (await fetch(SITE + '/perf')).text();
  ok(/Frames by device/.test(html) && /Typical FPS/.test(html) && /Last 7 days/.test(html), 'the /perf page shows the tables');
  ok(/days=14/.test(html) && (await (await fetch(SITE + '/perf?days=1')).text()).includes('<b>Last day</b>'), 'and can show the last day or 14 days');

  console.log('== quicker double turns');
  const dbl = await p.evaluate(async () => {
    P.lt = 0; P.e = 0; keys.Boost = 0; /* cruise speed, no boost */
    const a0 = P.a, x0 = P.p.x, z0 = P.p.z, v = P.v, t0 = performance.now();
    qTurn(1, t0); qTurn(1, t0 + 1);
    await new Promise((r) => setTimeout(r, 200));
    const back = Math.abs(Math.abs(((P.a - a0 + Math.PI * 3) % (Math.PI * 2)) - Math.PI) - Math.PI); /* 0 when the bike points the other way */
    const side = Math.abs((P.p.x - x0) * Math.cos(a0) - (P.p.z - z0) * Math.sin(a0)); /* how far the new line is from the old one */
    return { back, side, v, want: v * TURN_GAP, gap: TURN_GAP, alive: P.alive };
  });
  ok(dbl.gap === 0.035, 'the shortest time between turns is 35 ms', dbl.gap);
  ok(dbl.back < 0.01 && dbl.alive, 'two quick taps turn the bike right round, and it lives', dbl);
  ok(Math.abs(dbl.side - dbl.want) < 0.6 && dbl.side < dbl.v * 0.05 - 0.3, 'the two lines are speed x 35 ms apart, closer than the old 50 ms', dbl);
  console.log('== which kind of device a page names');
  for (const [name, dev, want] of [['an iPhone', 'iPhone 13', 'ios'], ['an iPad', 'iPad Pro 11', 'ios'], ['an Android phone', 'Pixel 7', 'android'], ['a computer', null, 'computer']]) {
    const dc = await b.newContext(dev ? { ...require('playwright').devices[dev] } : { viewport: { width: 1000, height: 700 } });
    await dc.addInitScript(() => { window.GR_PERF_MS = 3000; window.GR_PERF_MIN = 1500; try { localStorage.setItem('gr-name', 'Speedy'); } catch (e) {} });
    const dp = await dc.newPage(); await dp.goto(SITE + '/'); await until(() => dp.evaluate(() => typeof perfDev === 'function'));
    const got = await dp.evaluate(() => perfDev());
    ok(got === want, name + ' sends ' + want, got);
    if (want === 'android') {
      /* 2.71.8: a phone whose floor reflection was switched off says so in its report */
      const ps = []; dp.on('request', (r) => { if (r.url().endsWith('/perf') && r.method() === 'POST') ps.push(r.postData()); });
      await dp.evaluate(() => { for (const id of ['wnp', 'rwd']) { const e = document.getElementById(id); if (e) e.style.display = 'none'; } document.getElementById('go').click(); });
      await until(() => dp.evaluate(() => run === true && P.alive));
      await dp.evaluate(() => { rfDrop = true; const k = window.kill; window.kill = function (c) { if (c === P) return; return k.apply(this, arguments); }; });
      await until(() => ps.length > 0, 15000);
      const pr = ps.length ? JSON.parse(ps[0]) : {};
      ok(pr.d === 'android' && pr.rd === 1, 'its report says the floor reflection was switched off', pr);
    }
    await dc.close();
  }
  ok(errs.length === 0, 'no page errors', errs);
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nall passed');
  process.exit(fails ? 1 : 0);
})();

/* What riders tell us (2.40): the after-round question and the Report a bug form reach /bugs, with the ride's details and no name.
   Needs Playwright with Chromium and a dev server with a fresh state:
     npx wrangler dev --port 8785 --var ACCT_OFF:1 --persist-to <new folder>
     SITE=http://localhost:8785 node test/feedback.cjs */
const { chromium } = require('playwright');
const SITE = process.env.SITE || 'http://localhost:8785';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const ok = (c, m, x) => { if (!c) { fails++; console.log('  FAIL', m, x !== undefined ? JSON.stringify(x) : ''); } else console.log('  ok  ', m); };
const sum = async () => (await fetch(SITE + '/bugs?f=json')).json();
const until = async (fn, ms = 10000) => { const t0 = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > ms) return null; await sleep(200); } };
const post = (body, h = {}) => fetch(SITE + '/bugs', { method: 'POST', headers: h, body: typeof body === 'string' ? body : JSON.stringify(body) });
const base = { v: '9.9.9', d: 'computer', b: 'Chrome/Windows', q: 2, k: 'arena', n: 3, f: 60, s: 1, p: 50, j: 4, sec: 200, e: [] };

(async () => {
  console.log('== the route');
  let S = await sum();
  ok(S.answers === 0 && S.reports.length === 0, 'a fresh site has nothing');
  ok((await post('nope')).status === 400, 'a report that is not JSON is refused');
  ok((await post({ ...base, t: 'r', r: 'meh' })).status === 400, 'an answer that is not Smooth, Laggy or Buggy is refused');
  ok((await post({ ...base, t: 'b', c: 'game', m: 'x' })).status === 400, 'a bug report with no real text is refused');
  ok((await post({ ...base, t: 'b', c: 'game', m: 'x'.repeat(5000) })).status === 413, 'a report over 4 KB is refused');
  ok((await post({ ...base, t: 'r', r: 'smooth' }, { Origin: 'https://evil.example' })).status === 403, 'a report from another site is refused');
  ok((await fetch(SITE + '/bugs').then((r) => r.text())).includes('No bug reports'), 'the /bugs page says there are none');
  const codes = []; for (let i = 0; i < 9; i++) codes.push((await post({ ...base, t: 'r', r: 'smooth' }, { 'CF-Connecting-IP': '10.5.5.5' })).status);
  ok(codes.filter((c) => c === 204).length === 8 && codes[8] === 429, 'one address can send 8 in 10 minutes', codes);
  ok((await post({ ...base, t: 'b', c: 'look', m: 'the <b>wall</b> is <script>pink</script>' }, { 'CF-Connecting-IP': '10.5.5.6' })).status === 204, 'a bug report is taken');
  const page = await fetch(SITE + '/bugs').then((r) => r.text());
  ok(page.includes('&lt;script&gt;') && !page.includes('<script>pink'), 'what riders write is shown as text, never as page code');
  ok(/Answers by version/.test(page) && /100% \(8\)/.test(page), 'the page counts the answers by version');

  console.log('== after a round');
  const b = await chromium.launch({ args: ['--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const open = async (extra) => {
    const c = await b.newContext({ viewport: { width: 1100, height: 760 } });
    await c.addInitScript((x) => { window.GR_FB_AFTER = 1500; try { localStorage.setItem('gr-name', 'Secretname'); if (x) for (const k in x) localStorage.setItem(k, x[k]); } catch (e) {} }, extra || null);
    const p = await c.newPage(); p.errs = []; p.on('pageerror', (e) => p.errs.push(String(e)));
    p.sent = []; p.on('request', (r) => { if (r.url().endsWith('/bugs') && r.method() === 'POST') p.sent.push(r.postData()); });
    await p.goto(SITE + '/'); await until(() => p.evaluate(() => !!document.getElementById('go') && typeof VER === 'string'));
    return p;
  };
  const ride = async (p) => {
    await p.evaluate(() => { for (const id of ['wnp', 'rwd']) { const e = document.getElementById(id); if (e) e.style.display = 'none'; } document.getElementById('go').click(); });
    await until(() => p.evaluate(() => run === true && P.alive));
    await p.evaluate(() => { const k = window.kill; window.kill = function (c) { if (c === P) return; return k.apply(this, arguments); }; });
  };
  /* the question needs GR_FB_AFTER ms of counted riding first: on a busy machine frames come slowly, so wait for it before ending the round */
  const endRound = async (p) => { await until(() => p.evaluate(() => PERF.total >= 1600), 30000); await p.evaluate(() => { grace = 0; P.score = WIN; }); };
  const A = await open();
  ok(await A.evaluate(() => !!document.getElementById('fbmb') && /Report a bug/.test(document.getElementById('fbmb').textContent)), 'the main menu has a Report a bug button');
  await ride(A);
  await sleep(2500); /* ride past the (test) 1.5 s minimum */
  await endRound(A);
  ok(await until(() => A.evaluate(() => $('win').style.display === 'block' && !!document.querySelector('#wb .fbq'))), 'the end-of-round screen asks how the ride felt');
  ok(await A.evaluate(() => [...document.querySelectorAll('#wb .fbq button')].map((x) => x.textContent).join('|')) === 'Smooth|Laggy|Buggy|Don\'t ask again', 'with Smooth, Laggy, Buggy and Don\'t ask again');
  await A.click('#wb .fbq .fb-laggy');
  ok(await until(async () => (await sum()).reports.some((x) => x.t === 'r' && x.r === 'laggy' && x.v !== '9.9.9')), 'one tap on Laggy sends the answer');
  const r1 = JSON.parse(A.sent[0] || '{}'), ver = await A.evaluate(() => VER);
  ok(r1.t === 'r' && r1.r === 'laggy' && r1.v === ver && r1.d === 'computer' && /Chrome/.test(r1.b) && r1.k === 'arena' && r1.f > 0 && r1.sec >= 1 && typeof r1.q === 'number', 'with the version, device, browser, graphics, room and how the ride ran', r1);
  ok(!/Secretname|"nm"|code/.test(A.sent[0] || ''), 'and no rider name or code', A.sent[0]);
  ok(await A.evaluate(() => /Thanks/.test(document.querySelector('#wb .fbq').textContent) && !!document.querySelector('#wb .fbq button')), 'it says thanks and offers to say more');
  await A.click('#wb .fbq button');
  ok(await A.evaluate(() => !!document.getElementById('fbk') && document.getElementById('fbty').value === 'lag'), 'Tell us what happened opens the form, set to Lag or slow');
  const a0 = await A.evaluate(() => P.a);
  await A.click('#fbtx'); await A.keyboard.type('stutter when four riders turn at once');
  await sleep(300);
  ok(await A.evaluate((a) => P.a === a && turnQ.length === 0, a0), 'typing in the form does not steer the bike (A and D are turn keys)');
  await A.click('#fbk .fbr .go');
  ok(await until(async () => (await sum()).reports.some((x) => x.t === 'b' && x.c === 'lag' && x.r === 'laggy' && /four riders/.test(x.m))), 'the description arrives as a bug report, tied to the Laggy answer');
  ok(await A.evaluate(() => /Thank you/.test(document.getElementById('fbk').textContent)), 'the form says thank you');
  await A.keyboard.press('Escape');
  ok(await A.evaluate(() => !document.getElementById('fbk')), 'Esc closes it');
  await until(() => A.evaluate(() => $('win').style.display === 'none'), 12000);
  await endRound(A);
  await until(() => A.evaluate(() => $('win').style.display === 'block'));
  ok(await A.evaluate(() => !document.querySelector('#wb .fbq')), 'the next round does not ask again (once a day)');

  console.log('== the pause menu, and Don\'t ask again');
  await until(() => A.evaluate(() => $('win').style.display === 'none'), 12000);
  await A.keyboard.press('Escape');
  ok(await until(() => A.evaluate(() => [...document.querySelectorAll('#pz button')].some((x) => x.textContent === 'Report a bug'))), 'the pause menu has Report a bug');
  await A.evaluate(() => [...document.querySelectorAll('#pz button')].find((x) => x.textContent === 'Report a bug').click());
  await A.fill('#fbtx', 'hi');
  await A.click('#fbk .fbr .go');
  ok(await A.evaluate(() => /few words/.test(document.querySelector('#fbk .fbm').textContent)), 'a report of a word or two is not sent: it asks for a few words');
  await A.evaluate(() => document.querySelector('#fbk .fbr .lbtn:not(.go)').click());
  ok(await A.evaluate(() => !document.getElementById('fbk')), 'Cancel closes the form');
  const B = await open();
  await ride(B); await sleep(2500); await endRound(B);
  await until(() => B.evaluate(() => !!document.querySelector('#wb .fbq')));
  await B.evaluate(() => [...document.querySelectorAll('#wb .fbq button')].find((x) => /ask again/.test(x.textContent)).click());
  ok(await B.evaluate(() => !document.querySelector('#wb .fbq') && localStorage.getItem('gr-fbno') === '1'), 'Don\'t ask again hides it and remembers');
  const C = await open({ 'gr-fbno': '1' });
  await ride(C); await sleep(2500); await endRound(C);
  await until(() => C.evaluate(() => $('win').style.display === 'block'));
  ok(await C.evaluate(() => !document.querySelector('#wb .fbq')), 'a rider who said don\'t ask again is not asked');
  for (const p of [A, B, C]) ok(p.errs.length === 0, 'no page errors', p.errs);
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nall passed');
  process.exit(fails ? 1 : 0);
})();

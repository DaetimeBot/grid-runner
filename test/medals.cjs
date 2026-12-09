/* Multi-kill medals (Double Kill, Triple Kill, Overkill...), 2.64.3: they count on the real clock, and only while you ride with the game on
   screen. Before, they used the game clock, which stops in the background and while paused, so derezzes that came in then (bots hitting the
   wall you left) all landed at one moment and were called out as an Overkill out of nowhere. Runs on the game file, no server needed:
     node test/medals.cjs [path to grid-runner.html]      (needs Playwright) */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const THREE = fs.readFileSync(path.join(__dirname, '..', 'public', 'vendor', 'three.min.js'), 'utf8');
const FILE = process.argv[2] || path.join(__dirname, '..', 'game', 'grid-runner.html');
let fails = 0;
const ok = (c, m, x) => { console.log((c ? 'ok   ' : 'FAIL ') + m + (!c && x !== undefined ? ' ' + JSON.stringify(x) : '')); if (!c) fails++; };
(async () => {
  const b = await chromium.launch({ args: ['--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.route('**/three.min.js', (r) => r.fulfill({ contentType: 'application/javascript', body: THREE }));
  await p.route('**/fonts.*/**', (r) => r.abort());
  await p.goto('file://' + FILE);
  await p.waitForTimeout(500);
  await p.click('#go');
  await p.waitForFunction(() => run && P.alive, null, { timeout: 10000 });
  /* every test runs in one evaluate, so the game clock (now) cannot move in between: exactly what happened in the background */
  const setup = () => {
    AIs.forEach((a) => { a.off = true; a.alive = false; a.g.visible = false; });
    window.__said = [];
    SND.say = (t) => window.__said.push(t);
    const pn = performance.now.bind(performance);
    window.__off = 0;
    performance.now = () => pn() + window.__off;
    mkN = 0;
    mkT = -1e9;
    invT = now + 999;
  };
  /* 2.64.4: a browser run by a test never speaks (the announcer uses the computer's own voice, which test pages do not mute) */
  const spoke = await p.evaluate(() => { let n = 0; const o = speechSynthesis.speak.bind(speechSynthesis); speechSynthesis.speak = () => n++; SNS.ann = 1; SNS.mute = 0; SND.say('Overkill'); speechSynthesis.speak = o; return { n, webdriver: navigator.webdriver }; });
  ok(spoke.webdriver && spoke.n === 0, 'a test browser never says the announcer lines out loud', spoke);
  await p.evaluate(setup);

  const quick = await p.evaluate(() => { __said.length = 0; for (let i = 0; i < 4; i++) { addKill('Bot', false); __off += 1000; } return __said.slice(); });
  ok(JSON.stringify(quick) === JSON.stringify(['Double Kill', 'Triple Kill', 'Overkill']), 'four derezzes a second apart while riding: Double Kill, Triple Kill, Overkill', quick);

  const spread = await p.evaluate(() => { mkN = 0; __off += 10000; __said.length = 0; const n0 = now; for (let i = 0; i < 4; i++) { addKill('Bot', false); __off += 6000; } return { said: __said.slice(), clockStood: now === n0 }; });
  ok(spread.clockStood && spread.said.length === 0, 'four derezzes six real seconds apart while the game clock stands still: no medal (this was the random Overkill)', spread);

  const paused0 = await p.evaluate(() => { mkN = 0; __off += 10000; __said.length = 0; const k0 = gKills; paused = true; for (let i = 0; i < 4; i++) addKill('Bot', false); paused = false; return { said: __said.slice(), counted: gKills - k0 }; });
  ok(paused0.said.length === 0 && paused0.counted === 4, 'while paused: the derezzes count, but no medal is called', paused0);

  const hidden = await p.evaluate(() => {
    mkN = 0; __off += 10000; __said.length = 0;
    const k0 = gKills;
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    for (let i = 0; i < 4; i++) addKill('Bot', false);
    delete document.hidden;
    const inBg = __said.slice();
    addKill('Bot', false);
    const first = __said.length;
    __off += 1000;
    addKill('Bot', false);
    return { inBg, counted: gKills - k0, firstBack: first, then: __said.slice() };
  });
  ok(hidden.inBg.length === 0 && hidden.counted >= 4, 'with the page in the background: the derezzes count, no medal', hidden);
  ok(hidden.firstBack === 0 && JSON.stringify(hidden.then) === JSON.stringify(['Double Kill']), 'back on screen, a new chain starts from the next derez', hidden);

  const dead = await p.evaluate(() => { mkN = 0; __off += 10000; __said.length = 0; P.alive = false; for (let i = 0; i < 3; i++) addKill('Bot', false); P.alive = true; return __said.slice(); });
  ok(dead.length === 0, 'derezzes credited after you were derezzed (on their way already): no medal', dead);
  ok(await p.evaluate(() => document.getElementById('md').textContent === 'Double Kill'), 'the medal on screen matches what was said');
  ok(!errs.length, 'no page errors', errs);
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL OK');
  process.exit(fails ? 1 : 0);
})();

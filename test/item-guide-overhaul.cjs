/* Twelve-item guide, HUD and actual control paths. Run node test/item-guide-overhaul.cjs after a build. SHOTS is optional. */
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const fs = require('node:fs');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const asset = name => join(__dirname, '..', 'public', name);
const fonts = [500, 800]
  .map(
    w =>
      '@font-face{font-family:Orbitron;font-weight:' +
      w +
      ';src:url(data:font/woff2;base64,' +
      fs.readFileSync(asset('fonts/orbitron-' + w + '.woff2')).toString('base64') +
      ')}'
  )
  .join('\n');
const shots = process.env.SHOTS;
if (shots) fs.mkdirSync(shots, { recursive: true });
async function check(browser, width, height) {
  const mobile = width <= 850;
  const p = await browser.newPage({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 1 });
  p.setDefaultTimeout(12000);
  const errors = [];
  p.on('pageerror', e => {
    errors.push(e.message);
    console.error(e.message);
  });
  await p.route(/^https?:/, r => {
    const u = r.request().url();
    if (u.endsWith('/three.min.js')) return r.fulfill({ path: asset('vendor/three.min.js'), contentType: 'application/javascript' });
    if (u.startsWith('https://fonts.googleapis.com/')) return r.fulfill({ contentType: 'text/css', body: fonts });
    return r.abort();
  });
  await p.addInitScript(() => {
    for (const [k, v] of Object.entries({
      'gr-wn': '9.9.9',
      'gr-itg': '1',
      'gr-itb': '1',
      'gr-name': 'Pilot',
      'gr-vinfo-x': '3',
      'gr-ex': '{"_":1}',
      'gr-its': '3333333',
      'gr-set': '{"pickups":false,"tips":true}',
      'gr-gfx': '{"v":2,"q":0,"rf":0,"cap":30}'
    }))
      localStorage.setItem(k, v);
  });
  await p.goto(pathToFileURL(process.argv[2] || join(__dirname, '..', 'game/grid-runner.html')).href);
  await p.evaluate(() => document.fonts.ready);
  await p.click('#itgb');
  const guide = await p.evaluate(() => {
    const panel = $('itg'),
      problems = [];
    for (let i = 1; i < ITM.length; i++) {
      $('igi' + i).click();
      const d = $('igd' + i),
        b = $('igi' + i),
        r = b.getBoundingClientRect(),
        l = panel.getBoundingClientRect();
      if (
        itgOpen !== i ||
        d.hidden ||
        !b.querySelector('svg path,svg circle') ||
        !b.textContent.includes(ITM[i][0]) ||
        !d.textContent.includes('Base odds') ||
        panel.scrollWidth > panel.clientWidth + 1 ||
        r.top < l.top - 1 ||
        r.bottom > l.bottom + 1
      )
        problems.push(i);
    }
    return {
      problems,
      items: ITM.slice(1).map(i => i[0]),
      icons: new Set(ITI.slice(1)).size,
      timing: panel.textContent.includes('0.35-second'),
      laser: $('igd6').textContent,
      phase: $('igd3').textContent
    };
  });
  assert.deepEqual(guide.problems, [], width + ' guide details');
  assert.equal(guide.icons, 12);
  assert.ok(guide.timing);
  assert.deepEqual(guide.items.slice(-5), ['Air Brake', 'Blink', 'Second Chance', 'Trail Breaker', 'Overcharge']);
  assert.match(guide.laser, /stops at a tower/);
  assert.match(guide.phase, /one second or less/);
  await p.evaluate(() => itgShow(true, 9));
  if (shots && (width === 1280 || width === 390)) {
    await p.waitForTimeout(250);
    await p.screenshot({ path: join(shots, 'guide-' + width + '.png') });
  }
  await p.keyboard.press('Escape');
  await p.waitForFunction(() => !itgVis());
  await p.evaluate(() => {
    rkSaid = 1;
    const move = step;
    step = (c, dt, turn, boost) => move(c, c === P ? 0 : dt, turn, boost);
    $('go').click();
    applyAI(0);
    invT = 0;
  });
  await p.waitForFunction(() => run && P.alive && BX.length);
  const state = await p.evaluate(() => {
    const problems = [];
    window.give = id => {
      itemReset();
      itmUi();
      $('msg').textContent = '';
      itmPend = id;
      itmRoll = now - 0.01;
      itemStep(0.016);
      itmUi();
    };
    for (let id = 1; id < ITM.length; id++) {
      give(id);
      const b = $('itm'),
        r = b.getBoundingClientRect(),
        name = $('itmn'),
        k = $('itmk');
      if (
        itm !== id ||
        r.width < 44 ||
        r.height < 44 ||
        name.textContent !== ITM[id][0].toUpperCase() ||
        !b.getAttribute('aria-label').includes(ITM[id][0]) ||
        name.scrollWidth > name.clientWidth + 1 ||
        name.getBoundingClientRect().right > r.right ||
        k.getBoundingClientRect().bottom > r.bottom ||
        !$('itc').hidden ||
        $('msg').hasAttribute('data-pickup') ||
        !b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))
      )
        problems.push({ id, slot: [r.left, r.top, r.width, r.height], name: [name.scrollWidth, name.clientWidth] });
    }
    const old = ld('gr-its');
    SET.pickups = true;
    give(12);
    const extended = ld('gr-its');
    SET.pickups = false;
    give(3);
    itemUse();
    itmUi();
    const phase = $('itfx').querySelector('[title="Phase"]');
    const fresh = !phase.hidden && !phase.classList.contains('urgent');
    phaseT = now + 0.8;
    itmUi();
    const warning = phase.classList.contains('urgent') && phase.textContent.includes('0.8s');
    phaseT = 0;
    itmUi();
    const expired = phase.hidden;
    give(1);
    return { problems, old, extended, fresh, warning, expired };
  });
  assert.deepEqual(state.problems, [], width + ' item slots');
  assert.equal(state.old, '3333333');
  assert.equal(state.extended, '333333300001');
  assert(state.fresh && state.warning && state.expired, JSON.stringify(state));
  if (mobile) await p.tap('#itm');
  else await p.keyboard.press('KeyF');
  await p.waitForFunction(() => $('itm').getAttribute('aria-label') === 'Cancel Turbo');
  if (mobile) await p.tap('#itm');
  else await p.keyboard.press('KeyF');
  assert(await p.evaluate(() => turboT === 0 && itm === 0));
  if (!mobile) {
    const controller = await p.evaluate(() => {
      give(1);
      let pressed = PB.X;
      const real = padGet;
      padGet = () => ({
        id: 'DualSense',
        axes: [0, 0],
        buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: i === pressed, value: i === pressed ? 1 : 0 }))
      });
      padPoll();
      padPoll();
      itmUi();
      const started = now < turboT && $('itmk').textContent === 'SQUARE' && $('itmn').textContent === 'CANCEL';
      pressed = -1;
      padPoll();
      pressed = PB.DOWN;
      padPoll();
      itmUi();
      padGet = real;
      return started && turboT === 0 && $('itm').style.display === 'none';
    });
    assert(controller, 'Square activates Turbo once, D-pad down cancels');
  }
  assert.deepEqual(errors, []);
  console.log(width + 'x' + height + ' OK · 12 guides, slot fit, disabled pickup history, Phase warning and Turbo cancel');
  await p.close();
}
(async () => {
  const b = await chromium.launch({ args: ['--mute-audio', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    for (const size of [
      [1280, 800],
      [390, 844],
      [320, 568],
      [844, 390]
    ])
      await check(b, ...size);
  } finally {
    await b.close();
  }
})().catch(e => {
  console.error(e);
  process.exitCode = 1;
});

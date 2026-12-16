/* Settings navigation and frame measurements. Run node test/settings-sections.cjs [game/grid-runner.html].
   Standalone Playwright with local assets only. Set SHOTS to save Gameplay and Display screens. */
const assert = require('node:assert/strict');
const { chromium, devices } = require('playwright');
const { mkdirSync, readFileSync } = require('node:fs');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');

const file = pathToFileURL(process.argv[2] || join(__dirname, '..', 'game/grid-runner.html')).href;
const asset = name => join(__dirname, '..', 'public', name);
const fonts = [500, 800]
  .map(w => {
    const font = readFileSync(asset('fonts/orbitron-' + w + '.woff2')).toString('base64');
    return '@font-face{font-family:Orbitron;font-weight:' + w + ';src:url(data:font/woff2;base64,' + font + ')}';
  })
  .join('\n');
const shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const errors = [];

async function check(browser, name, width, height) {
  const touch = name !== 'desktop';
  const p = await browser.newPage({ ...(touch ? devices['iPhone 13'] : {}), viewport: { width, height }, deviceScaleFactor: 1 });
  p.setDefaultTimeout(10000);
  p.on('pageerror', e => errors.push(e.message));
  await p.route(/^https?:/, r => {
    const url = r.request().url();
    if (url.endsWith('/three.min.js')) return r.fulfill({ path: asset('vendor/three.min.js'), contentType: 'application/javascript' });
    if (url.startsWith('https://fonts.googleapis.com/')) return r.fulfill({ contentType: 'text/css', body: fonts });
    return r.abort();
  });
  await p.addInitScript(() => {
    localStorage.setItem('gr-wn', '9.9.9');
    localStorage.setItem('gr-name', 'Pilot');
    localStorage.setItem('gr-ex', '{"_":1}');
  });
  const click = sel => (touch ? p.tap(sel) : p.click(sel));
  const choose = (label, choice) => click('#stg [aria-label="' + label + '"] button:text-is("' + choice + '")');
  const tab = id => click('#stg [data-panel="' + id + '"]');
  const shot = async id => {
    if (!shots) return;
    await p.waitForTimeout(400);
    await p.screenshot({ path: join(shots, 'settings-' + name + '-' + id + '.png') });
  };
  await p.goto(file);
  await p.evaluate(() => document.fonts.ready);
  await click('#stgm');
  assert.equal(await p.locator('#stg section:visible').first().getAttribute('id'), 'st-gameplay');
  await shot('gameplay');
  if (!touch) {
    const onControls = await p.evaluate(() => {
      padFocus(document.querySelector('#stg [data-panel="gameplay"]'));
      padMove('r');
      padPress();
      return document.activeElement.dataset.panel === 'controls' && !$('st-controls').hidden;
    });
    assert.ok(onControls, 'controller switches section and keeps focus');
    await p.evaluate(() => padKey('Escape'));
    assert.equal(await p.isVisible('#stg'), false);
    assert.equal(await p.evaluate(() => document.activeElement.id), 'stgm', 'Back restores menu focus');
    await click('#stgm');
  }
  await choose('Tips', 'Off');
  await choose('Item pickup pop-ups', 'On');
  assert.equal(await p.evaluate(() => !SET.tips && SET.pickups), true, 'independent rider tips and pickup help');
  for (const id of ['gameplay', 'controls', 'audio', 'display', 'account']) {
    await tab(id);
    const state = await p.evaluate(() => {
      const g = $('stg');
      const current = g.querySelector('.stChoice[aria-pressed="true"]');
      const active = [...g.querySelectorAll('.stSection')].filter(el => el.getClientRects().length);
      const fit = [...g.querySelectorAll('.stChoice,#stgx')].every(el => {
        const b = el.getBoundingClientRect();
        return (
          b.left >= 0 &&
          b.right <= innerWidth &&
          b.height >= 40 &&
          b.top >= 0 &&
          b.bottom <= innerHeight &&
          el.contains(document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2))
        );
      });
      return {
        active: active.map(el => el.id),
        current: current.getAttribute('aria-controls'),
        fit,
        extra: g.scrollWidth - g.clientWidth,
        top: g.scrollTop
      };
    });
    assert.deepEqual(state, { active: ['st-' + id], current: 'st-' + id, fit: true, extra: 0, top: 0 }, name + ' ' + id);
    if (id === 'controls') assert.ok(await p.isVisible(touch ? '#st-controls [aria-label="Left boost"]' : '#st-controls .kcap'));
    if (id === 'audio') await choose('Music', 'Off');
    if (id === 'display') {
      await choose('FPS limit', '30');
      await p.waitForFunction(() => /^\d+$/.test(document.querySelectorAll('.stReadings dd')[1].textContent));
      await shot('display');
      const sample = await p.evaluate(() => {
        stFrame(1500); // tab switching or sleep clears partial intervals
        for (let i = 0; i < 48; i++) stFrame(20);
        stFrame(40);
        return [...document.querySelectorAll('.stReadings dd')].map(el => el.textContent);
      });
      assert.deepEqual(sample, ['—', '49', '20.4 ms', '40 ms'], 'offline ping stays blank, FPS and times come from drawn frames');
    }
    await p.evaluate(() => {
      $('stg').scrollTop = $('stg').scrollHeight;
    });
    assert.ok(
      await p.evaluate(() => $('stgx').getBoundingClientRect().top >= $('stg').getBoundingClientRect().top),
      'Done remains reachable'
    );
  }
  await click('#stgx');
  assert.equal(await p.evaluate(() => stPerf === null && !$('stg').firstChild), true, 'closing releases the sample and clears forms');
  await p.reload();
  assert.equal(await p.evaluate(() => !SET.tips && SET.pickups && GFX.cap === 30 && !SNS.mus), true, 'changes survive reload');
  console.log('ok', name, width + 'x' + height);
  await p.close();
}

(async () => {
  const browser = await chromium.launch({ args: ['--ignore-gpu-blocklist', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    await check(browser, 'desktop', 1280, 800);
    await check(browser, 'phone', 390, 844);
    await check(browser, 'small', 320, 568);
    await check(browser, 'landscape', 844, 390);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})().catch(e => {
  console.error(e);
  process.exitCode = 1;
});

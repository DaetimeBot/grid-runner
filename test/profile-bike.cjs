/* The rider card uses a still of the equipped bike, never the Garage preview.
   Run node test/profile-bike.cjs [game/grid-runner.html]. No server or player data. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const file = pathToFileURL(process.argv[2] || path.join(__dirname, '..', 'game/grid-runner.html')).href;
const asset = n => path.join(__dirname, '..', 'public', n);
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
async function check(browser) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route(/^https?:/, r => {
    const url = r.request().url();
    if (url.endsWith('/three.min.js')) return r.fulfill({ path: asset('vendor/three.min.js') });
    if (url.startsWith('https://fonts.googleapis.com/')) return r.fulfill({ contentType: 'text/css', body: fonts });
    return r.abort();
  });
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seed')) return;
    sessionStorage.setItem('seed', '1');
    localStorage.setItem('gr-name', 'Rider7897');
    localStorage.setItem('gr-col', String(0x19e6ff));
    localStorage.setItem('gr-ex', '{"_":1}');
  });
  await page.goto(file);
  await page.evaluate(() => document.fonts.ready);
  const wait = () => page.waitForFunction(() => !profileBike.pending && !!$('mav').firstElementChild, null, { timeout: 7500 });
  const shot = async name => {
    if (!shots) return;
    await page.locator('#mcard').screenshot({ path: path.join(shots, 'profile-' + name + '.png') });
    await page.evaluate(() => {
      window.badgeImage = document.querySelector('#mav canvas').toDataURL();
    });
    const data = await page.evaluate(() => window.badgeImage.split(',')[1]);
    fs.writeFileSync(path.join(shots, 'badge-' + name + '.png'), Buffer.from(data, 'base64'));
  };
  const pixels = () => page.evaluate(() => document.querySelector('#mav canvas').toDataURL());
  const key = () => page.evaluate(() => $('mav').dataset.bike);
  try {
    await wait();
    const first = await pixels();
    assert.equal(await key(), [0x19e6ff, 0, 0, 0].join('/'));
    await shot('starter');
    await page.evaluate(() => {
      window.firstBike = $('mav').firstElementChild;
      progUI();
      progUI();
      syncProf();
    });
    await wait();
    assert(await page.evaluate(() => firstBike === $('mav').firstElementChild));
    await page.evaluate(() => {
      garShow(true);
      garTab('body');
      garPick('body', 'b_chopper');
      garShow(false);
    });
    await wait();
    assert((await pixels()) === first, 'previewing a locked item does not change the profile');
    await page.evaluate(() => {
      shCur().o = ['b_chopper', 'spoke'];
      shSave();
      garShow(true);
      garTab('body');
      garPick('body', 'b_chopper');
      garEquip('body', 'b_chopper');
      garShow(false);
    });
    await wait();
    const body = await pixels();
    assert(body !== first, 'different equipped body');
    await page.evaluate(() => {
      garShow(true);
      garTab('wheels');
      garPick('wheels', 'spoke');
      garEquip('wheels', 'spoke');
      garShow(false);
    });
    await wait();
    const bike = await pixels();
    assert(body !== bike, 'different equipped wheels');
    await shot('chopper');
    await page.evaluate(() => setCol(0xff2bd6));
    await wait();
    const pink = await pixels();
    assert(bike !== pink, 'different paint');
    await page.evaluate(() => {
      progBind({ d: 1, x: 4850, gf: 2, c: 0xff2bd6 });
    });
    await wait();
    assert(pink !== (await pixels()), 'the equipped glow changed the backdrop');
    assert.equal(await key(), [0xff2bd6, 3, 2, 2].join('/'));
    await shot('flame');
    await page.reload();
    await wait();
    assert.equal(await key(), [0xff2bd6, 3, 2, 2].join('/'), 'equipped appearance survives reload');
    await page.evaluate(() => {
      shCur().o = [];
      progBind({ d: 1, x: 0, gf: 2, c: 0x39ff7a });
    });
    await wait();
    assert.equal(await key(), [0x39ff7a, 0, 0, 0].join('/'), 'unowned cosmetics are never used for a new rider');
    for (const [width, height] of [
      [1280, 800],
      [390, 844],
      [320, 640],
      [844, 390]
    ]) {
      await page.setViewportSize({ width, height });
      const report = await page.evaluate(() => {
        mnFit();
        const input = document.querySelector('#mrow .prof input'),
          card = $('mcard').getBoundingClientRect(),
          badge = $('mav').getBoundingClientRect(),
          edit = $('mpen').getBoundingClientRect();
        return {
          fit: input.scrollWidth <= input.clientWidth + 1,
          clear: badge.left >= card.left && badge.right <= input.getBoundingClientRect().left && badge.right < edit.left,
          visible: badge.width > 0 && badge.height > 0,
          width: input.clientWidth,
          font: input.style.fontSize
        };
      });
      console.log(width, report);
      assert(report.fit && report.clear && report.visible, 'profile layout at ' + width);
      if (width < 500) await shot('phone-' + width);
    }
    await page.evaluate(() => {
      window.bikePortrait = () => {
        throw Error('canvas unavailable');
      };
      setCol(0xff6a1a);
    });
    await page.waitForFunction(() => !profileBike.pending);
    assert(await page.evaluate(() => !$('mav').firstElementChild && getComputedStyle($('mav')).backgroundColor === 'rgb(255, 106, 26)'));
    assert.deepEqual(errors, []);
    console.log('PASS equipped profile bike, updates, persistence, fallback and layout');
  } catch (e) {
    console.error('page errors', errors);
    throw e;
  }
}
(async () => {
  const browser = await chromium.launch({
    args: ['--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
  });
  try {
    await check(browser);
  } finally {
    await browser.close();
  }
})().catch(e => {
  console.error(e);
  process.exitCode = 1;
});

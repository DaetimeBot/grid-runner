/* Per-rider NEW marks, Progress and Garage. Standalone, no network or purchases.
   node test/reward-previews.cjs [game/grid-runner.html]  (SHOTS=folder for screenshots) */
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { readFileSync, mkdirSync } = require('node:fs');
const file = pathToFileURL(process.argv[2] || join(__dirname, '..', 'game/grid-runner.html')).href;
const asset = n => join(__dirname, '..', 'public', n);
const fonts = [500, 800]
  .map(
    w =>
      '@font-face{font-family:Orbitron;font-weight:' +
      w +
      ';src:url(data:font/woff2;base64,' +
      readFileSync(asset('fonts/orbitron-' + w + '.woff2')).toString('base64') +
      ')}'
  )
  .join('\n');
const shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const errors = [];
async function check(browser, label, width, height) {
  const mobile = label !== 'desktop';
  const p = await browser.newPage({ viewport: { width, height }, hasTouch: mobile, isMobile: mobile });
  p.on('pageerror', e => errors.push(e.message));
  p.setDefaultTimeout(9000);
  await p.route(/^https?:/, r => {
    const url = r.request().url();
    if (url.endsWith('/three.min.js')) return r.fulfill({ path: asset('vendor/three.min.js') });
    if (url.startsWith('https://fonts.googleapis.com/')) return r.fulfill({ contentType: 'text/css', body: fonts });
    return r.abort();
  });
  const shot = async n => {
    if (!shots) return;
    await p.waitForTimeout(500);
    await p.screenshot({ path: join(shots, n + '-' + label + '.png') });
  };
  const click = s => (mobile ? p.tap(s) : p.click(s));
  const pending = () => p.evaluate(() => nwList());
  await p.addInitScript(() => {
    if (sessionStorage.getItem('seed')) return;
    sessionStorage.setItem('seed', '1');
    localStorage.setItem('gr-name', 'Pilot');
    localStorage.setItem('gr-ex', JSON.stringify({ _: 1 }));
    localStorage.setItem('gr-xp', JSON.stringify({ x: 4850, d: 1 }));
    localStorage.setItem('gr-newr', JSON.stringify({ _: ['Flame glow', 'Gradient trail'], second: ['Crown glow'] }));
    localStorage.setItem('gr-svc', JSON.stringify({ _: { hk: 28 } }));
  });
  await p.goto(file);
  await p.evaluate(() => document.fonts.ready);
  await p.evaluate(() => {
    CHL.srv = { ...chPer(), daily: [{ id: 'd-ride', txt: 'Derez 10 riders', t: 'kill', n: 10, r: 50 }], weekly: [], claimed: [] };
    chMine().dc.kill = 6;
    gKills = 52;
  });
  await click('#prgm');
  assert.deepEqual(await p.evaluate(() => [PTAB, document.activeElement.textContent]), ['home', 'Overview']);
  assert.match(await p.innerText('#prg .recPair .rewardRow b'), /Gradient trail/);
  assert.match(await p.innerText('#prg .recNext'), /Solar Flare color/);
  assert(
    await p.evaluate(
      () => document.querySelector('#prg .recNext').getBoundingClientRect().bottom <= $('prg').getBoundingClientRect().bottom
    )
  );
  assert.match(await p.innerText('#prg .recActive'), /6 \/ 10/);
  assert.equal(await p.locator('#prg .pacc').count(), 0);
  assert(await p.evaluate(() => $('prg').scrollWidth <= $('prg').clientWidth + 1));
  await shot('progress');
  await click('#prg .tl button:nth-child(2)');
  assert.equal(await p.locator('#prg .rst').count(), 10);
  assert(await p.evaluate(() => !!$('prg').querySelector('.rmed') && !!$('prg').querySelector('.rall')));
  await p.keyboard.press('Escape');
  assert.deepEqual(await pending(), ['Flame glow', 'Gradient trail']);
  await click('#prgm');
  await click('#prg [aria-label="Try on Flame glow in Garage"]');
  assert.deepEqual(await p.evaluate(() => [GAR.tab, GAR.pv.gfx, PROG.gfx, document.activeElement.textContent]), ['glow', 2, 0, 'Equip']);
  assert.deepEqual(await pending(), ['Gradient trail']);
  await shot('garage');
  const report = await p.evaluate(() => {
    const g = $('gar'),
      box = e => e.getBoundingClientRect(),
      eq = g.querySelector('.gEquip'),
      hit = e => {
        const r = box(e);
        return e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
      };
    return [
      hit(eq),
      hit(g.querySelector('.gi.sel')),
      g.scrollWidth <= innerWidth + 1,
      [...g.querySelectorAll('.gtab,.gfilter')].every(e => hit(e) && e.scrollWidth <= e.clientWidth + 1)
    ];
  });
  assert.deepEqual(report, [true, true, true, true], label + ' visible preview, Equip and tabs ' + JSON.stringify(report));
  if (mobile) await click('#gar .gEquip');
  else
    await p.evaluate(() => {
      document.body.classList.add('padnav');
      padPress();
    });
  assert.equal(await p.evaluate(() => PROG.gfx), 2);
  await p.keyboard.press('Escape');
  assert(await p.evaluate(()=> PTAB==='home' && $('prg').style.display==='block' && document.activeElement.dataset.reward==='Flame glow'
    && !document.activeElement.closest('.rewardRow').querySelector('.rewardNew')), 'Back restores the same item without restoring its NEW mark');
  await p.reload();
  await p.waitForFunction(() => PROG.gfx === 2);
  assert.deepEqual(await pending(), ['Gradient trail']);
  await click('#garm');
  await click('#gar .gtab[data-k="body"]');
  await click('#gar .gi.shp');
  assert(await p.evaluate(() => GAR.pv.bd !== bdEq() && !document.querySelector('#gar .gEquip')));
  await click('#gar .gfilter[data-filter="new"]');
  assert.equal(await p.evaluate(() => GAR.tab), 'trail');
  assert.equal(await p.locator('#gar .gi').count(), 1);
  await click('#gar .gi.nw');
  assert.deepEqual(await pending(), []);
  assert(await p.evaluate(() => P.sty === 1 && PROG.sty === 0 && !!document.querySelector('#gar .gi.sel:not(.nw)')));
  await click('#gar .gEquip');
  assert(await p.evaluate(() => PROG.sty === 1 && bdEq() === 'classic' && !SH.buy && !SH.ask && !shCur().o.length));
  await click('#gar .gfilter[data-filter="owned"]');
  assert.equal(await p.locator('#gar .gi.lk,#gar .gi.shp').count(), 0);
  await click('#gar .gfilter[data-filter="all"]');
  assert((await p.locator('#gar .gi.shp').count()) > 0);
  await click('#gar .gback');
  await p.evaluate(() => {
    sesBegin();
    PROG.xp = 5400;
    PROG.lv = 16;
    levelUp(15, 16);
    exGrant('champ', true);
    sesEnd();
  });
  await click('#rwd [aria-label="Try on Solar Flare color in Garage"]');
  assert.deepEqual(await p.evaluate(() => [GAR.tab, P.col, myCol !== P.col, document.activeElement.textContent]), [
    'paint',
    0xff9500,
    true,
    'Equip'
  ]);
  assert.deepEqual(await pending(), ['Champion color', 'Crown glow']);
  await p.keyboard.press('Escape');
  await click('#prgm');
  await click('#prg [aria-label="Try on Crown glow in Garage"]');
  assert.deepEqual(await p.evaluate(() => [GAR.tab, GAR.pv.gfx, PROG.gfx, nwList()]), ['glow', 9, 2, ['Champion color']]);
  assert(await p.evaluate(() => svc().hk === 28 && JSON.parse(localStorage.getItem('gr-newr')).second[0] === 'Crown glow'));
  await p.close();
  console.log('ok   ' + label + ' overview, exact reward previews, independent marks, filters and safe equip');
}
(async () => {
  const b = await chromium.launch({
    args: ['--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
  });
  try {
    await check(b, 'desktop', 1366, 820);
    await check(b, 'phone', 390, 844);
    await check(b, 'landscape', 844, 390);
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})().catch(e => {
  console.error(e);
  process.exitCode = 1;
});

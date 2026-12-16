/* Pickup help, separate from general Tips. Run node test/pickup-popups.cjs [path to grid-runner.html].
   Standalone Playwright, local assets only. Set SHOTS to save the opt-out and the setting. */
const assert = require('node:assert/strict');
const { chromium, devices } = require('playwright');
const { readFileSync, mkdirSync } = require('node:fs');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');

const file = pathToFileURL(process.argv[2] || join(__dirname, '..', 'game/grid-runner.html')).href;
const asset = name => join(__dirname, '..', 'public', name);
const fonts = [500, 800]
  .map(w => {
    const data = readFileSync(asset('fonts/orbitron-' + w + '.woff2')).toString('base64');
    return '@font-face{font-family:Orbitron;font-weight:' + w + ';src:url(data:font/woff2;base64,' + data + ')}';
  })
  .join('\n');
const shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
async function shot(p, name) {
  if (!shots) return;
  await p.waitForTimeout(400);
  await p.screenshot({ path: join(shots, 'pickup-' + name + '.png') });
}
const errors = [];
const group = '#stg [aria-label="Item pickup pop-ups"]';

async function open(browser, opts, seed = {}) {
  const p = await browser.newPage(opts);
  p.setDefaultTimeout(7000);
  p.on('pageerror', e => errors.push(e.message));
  await p.route(/^https?:/, r => {
    const url = r.request().url();
    if (url.endsWith('/three.min.js')) return r.fulfill({ path: asset('vendor/three.min.js'), contentType: 'application/javascript' });
    if (url.startsWith('https://fonts.googleapis.com/')) return r.fulfill({ contentType: 'text/css', body: fonts });
    return r.abort();
  });
  await p.addInitScript(
    values => {
      if (sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      for (const [k, v] of Object.entries(values)) localStorage.setItem(k, v);
    },
    { 'gr-wn': '9.9.9', 'gr-ex': '{"_":1}', 'gr-name': 'Pilot', 'gr-vinfo-x': '3', ...seed }
  );
  await p.goto(file);
  await p.evaluate(() => document.fonts.ready);
  return p;
}

/* Hold the bike at its spawn so a collision cannot interrupt the controls while Playwright takes screenshots.
   Turns, pickup timing, overlays and item use still use the game's code. */
async function ride(p) {
  await p.evaluate(() => {
    rkSaid = 1;
    const move = step;
    step = (c, dt, turn, boost) => move(c, c === P ? 0 : dt, turn, boost);
    $('go').click();
    applyAI(0);
    invT = 0;
  });
  /* Let the first riding frame place the perks. On a short landscape phone they limit the room beside the slot. */
  await p.waitForFunction(() => run && P.alive && BX.length && $('perks').getBoundingClientRect().width > 0);
}
async function roll(p, id) {
  const state = await p.evaluate(i => {
    itemReset();
    itmUi();
    $('msg').textContent = '';
    bxTake(BX[0]);
    itmPend = i;
    itmUi();
    const rolling = $('itm').classList.contains('roll') && $('itmn').textContent === '...';
    itmRoll = now - 0.01;
    itemStep(0.016);
    itmUi();
    return {
      rolling,
      held: itm,
      label: $('itmn').textContent,
      expected: ITM[i][0].toUpperCase(),
      card: !$('itc').hidden,
      msg: $('msg').textContent,
      history: ld('gr-its')
    };
  }, id);
  assert(state.rolling && state.held === id && state.label === state.expected, JSON.stringify(state));
  return state;
}
async function silent(p, id) {
  const n = await roll(p, id);
  assert(!n.card && !n.msg && (await p.isHidden('#itcOff')), 'pickup help should be off ' + JSON.stringify(n));
}
async function hide(p, touch = false) {
  const angle = await p.evaluate(() => P.a);
  await p.waitForSelector('#itcOff');
  assert(await p.evaluate(() => padRiding() && document.activeElement !== $('itcOff')), 'no modal or forced focus');
  if (touch) await p.tap('#itcOff');
  else await p.click('#itcOff');
  await p.waitForFunction(() => !SET.pickups && $('itc').hidden);
  assert(await p.isHidden('#itcOff'));
  assert(await p.evaluate(a => P.a === a && !turnQ.length && itm > 0 && !paused && !menuOpen, angle), 'opt-out keeps bike input and item');
  assert.equal(await p.evaluate(() => JSON.parse(ld('gr-set')).pickups), false);
}

(async () => {
  const b = await chromium.launch({ args: ['--mute-audio', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const desktop = { viewport: { width: 1280, height: 800 } };
  try {
    const p = await open(b, desktop);
    await p.evaluate(() => showSet(true));
    assert(await p.evaluate(() => SET.pickups === true && SET.tips === true));
    assert.equal(await p.locator(group + ' [aria-pressed=true]').textContent(), 'On');
    await p.click(group + ' button:has-text("Off")');
    assert(await p.evaluate(() => !SET.pickups && SET.tips), 'available immediately and separate from Tips');
    await shot(p, 'settings');
    assert(
      await p.evaluate(sel => {
        const on = document.querySelector(sel + ' button');
        if (!padCands().includes(on)) return false;
        padFocus(on);
        padPress();
        return SET.pickups && SET.tips;
      }, group),
      'controller can enable the setting'
    );
    await p.click('#stg .stgxt');
    await ride(p);
    for (const id of [1, 1]) {
      assert((await roll(p, id)).card);
      assert(await p.isHidden('#itcOff'), 'no opt-out before third pickup');
    }
    const third = await roll(p, 2);
    assert(third.card && third.history === '210000000000', JSON.stringify(third));
    await p.waitForSelector('#itcOff');
    await shot(p, 'desktop');
    const angle = await p.evaluate(() => P.a);
    await p.keyboard.press('KeyA');
    await p.waitForFunction(a => P.a !== a, angle);
    await p.evaluate(() => say('Shield blocked a hit', 5000));
    await hide(p);
    assert(await p.evaluate(() => $('msg').textContent === 'Shield blocked a hit' && $('msg').style.opacity === '1' && SET.tips));
    await p.keyboard.press('KeyF');
    assert(await p.evaluate(() => shield && !itm));
    assert(
      await p.evaluate(() => {
        pulseHit(P.p.x, P.p.z, AIs[0]);
        return !shield && $('msg').textContent === 'Shield blocked a Pulse';
      })
    );
    await silent(p, 3);
    assert.equal(await p.evaluate(() => ld('gr-its')), '210000000000', 'disabled help does not spend the per-item quota');
    await p.reload();
    assert(await p.evaluate(() => !SET.pickups && SET.tips));
    await ride(p);
    await silent(p, 4);
    await p.keyboard.press('Escape');
    assert(await p.isHidden('#pz .itcPause'), 'disabled pickup help has no extra pause-menu shortcut');
    await p.locator('#pz').getByText('Item guide', { exact: true }).click();
    assert(await p.evaluate(() => itgVis() && itgOpen === 4), 'manual guide still opens on the held item');
    await p.keyboard.press('Escape');
    await p.locator('#pz').getByText('Settings', { exact: true }).click();
    await p.click(group + ' button:has-text("On")');
    await p.click('#stg .stgxt');
    await p.keyboard.press('Escape');
    await p.waitForFunction(() => !paused && !menuOpen);
    assert((await roll(p, 1)).card, 're-enable resumes previous quota');
    const short = await roll(p, 1);
    assert(!short.card && short.msg === 'Turbo: press F' && short.history === '310000000000', JSON.stringify(short));
    await hide(p);
    assert(
      await p.evaluate(() => !$('msg').textContent || $('msg').style.opacity === '0' || $('msg').hidden),
      'dismiss current short pickup'
    );
    await silent(p, 1);
    console.log(
      'ok  Settings, controller, third notice across items, keyboard, shield feedback, reload, manual guide and short after quota'
    );
    await p.close();

    const tips = await open(b, desktop, { 'gr-set': '{"tips":false}' });
    await ride(tips);
    for (let i = 0; i < 3; i++) {
      const n = await roll(tips, 4);
      assert(!n.card && n.msg === 'Mine: press F' && !n.history, JSON.stringify(n));
      if (i < 2) assert(await tips.isHidden('#itcOff'));
    }
    await tips.waitForSelector('#itcOff');
    await tips.keyboard.press('Escape');
    await tips.waitForSelector('#pz .itcPause');
    assert(
      await tips.evaluate(() => {
        const button = document.querySelector('#pz .itcPause');
        if (!padCands().includes(button)) return false;
        padFocus(button);
        padPress();
        return !SET.tips && !SET.pickups && paused && itm === 4;
      }),
      'controller shortcut hides pickups while staying paused'
    );
    assert(await tips.isHidden('#pz .itcPause'));
    await tips.keyboard.press('Escape');
    await tips.waitForFunction(() => !paused && !menuOpen);
    await silent(tips, 4);
    await tips.close();
    console.log('ok  Tips off keeps the short message until pickup help is disabled');

    const phone = await open(b, { ...devices['iPhone 13'], deviceScaleFactor: 1 }, { 'gr-its': '3333333' });
    await ride(phone);
    const familiar = await roll(phone, 1);
    assert(!familiar.card && familiar.msg === 'Turbo: tap the item', JSON.stringify(familiar));
    await phone.waitForSelector('#itcOff');
    await shot(phone, 'phone');
    await hide(phone, true);
    await phone.tap('#itm');
    assert(await phone.evaluate(() => !itm && turboT > now), 'slot still works by touch');
    await silent(phone, 2);
    await phone.close();
    console.log('ok  old per-item counts unlock opt-out without three more notices, touch slot still works');

    const compact = await open(b, { ...devices['iPhone SE landscape'], deviceScaleFactor: 1 }, { 'gr-its': '1100000' });
    await ride(compact);
    const small = await roll(compact, 3);
    assert(!small.card && /^Phase: 3 seconds through light walls/.test(small.msg), JSON.stringify(small));
    await compact.waitForSelector('#itcOff');
    await shot(compact, 'landscape');
    assert(
      await compact.evaluate(() => {
        const off = $('itcOff').getBoundingClientRect(),
          slot = $('itm').getBoundingClientRect();
        return off.bottom <= slot.top || off.left >= slot.right || off.right <= slot.left;
      }),
      'the fallback action leaves the item slot clear'
    );
    await hide(compact, true);
    await silent(compact, 3);
    assert.deepEqual(errors, []);
    console.log('ok  small-screen fallback, touch dismissal and no page errors');
  } finally {
    await b.close();
  }
})().catch(e => {
  console.error(e);
  process.exitCode = 1;
});

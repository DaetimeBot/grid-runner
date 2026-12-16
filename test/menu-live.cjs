/* Built web page with synthetic riders. No external network or account.
   Run node test/menu-live.cjs after npm run build. Optional SHOTS=folder. */
const { chromium, devices } = require('playwright');
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const pub = path.join(__dirname, '..', 'public'),
  site = 'http://localhost:8862';
const errs = [];
async function check(browser, w, h, owner) {
  const phone = w <= 860,
    portrait = phone && h > w,
    name = w + 'x' + h + (owner ? '-owner' : '');
  const c = await browser.newContext({
    ...(phone ? devices['iPhone 13'] : {}),
    viewport: { width: w, height: h },
    deviceScaleFactor: 1,
    serviceWorkers: 'block'
  });
  const p = await c.newPage();
  p.on('pageerror', e => {
    errs.push(e.message);
    console.error(name, e.message);
  });
  p.setDefaultTimeout(9500);
  await c.routeWebSocket(/.*/, ws =>
    ws.onMessage(data => {
      const msg = JSON.parse(data);
      if (msg.t === 'h') ws.send(JSON.stringify({ t: 'w', grid: 2, id: '1', peers: [], round: { id: 0, layout: 0 } }));
      if (msg.t === 'k') ws.send('{"t":"k"}');
    })
  );
  await c.route('**/*', r => {
    const u = new URL(r.request().url()),
      n = u.pathname;
    if (u.origin !== site) return r.abort();
    if (
      n === '/' ||
      /^\/(vendor|icons|fonts)\/[\w.-]+$/.test(n) ||
      ['/icon.svg', '/build.json', '/manifest.webmanifest', '/eta.json'].includes(n)
    )
      return r.fulfill({ path: path.join(pub, n === '/' ? 'index.html' : n) });
    let json = {};
    if (n === '/fr') json = { me: { code: 'DEMO', xp: 4850 }, friends: [], out: [], reqs: [], unread: 0 };
    if (n === '/arena') json = { now: Date.now(), rooms: [], gap: 10000 };
    if (n === '/acct') json = { off: true };
    return r.fulfill({ json });
  });
  await p.addInitScript(
    rider => {
      const key = rider.toLowerCase();
      const data = {
        'gr-name': rider,
        'gr-acask': String(Date.now()),
        'gr-gfx': '{"v":2,"cap":30,"q":0,"bl":0,"rf":0}',
        'gr-itg': '1',
        'gr-voice': '{"on":0}',
        'gr-ex': JSON.stringify({ _: 1, [key]: 1 }),
        'gr-pro': JSON.stringify({
          cur: key,
          p: { [key]: { n: rider, key: 'p'.repeat(32), x: 4850, k: 64, b: 106, w: 3, c: 0x19e6ff } }
        })
      };
      for (const [k, v] of Object.entries(data)) localStorage.setItem(k, v);
    },
    portrait && owner ? 'WestWindWanderer' : 'Pilot'
  );
  await p.goto(site);
  await p.evaluate(() => document.fonts.ready);
  await p.waitForFunction(() => rootRoom?.open() && $('go').offsetWidth && $('mav').dataset.bike);
  /* Finish the initial request before handing the score feed to the fixture. */
  await p.waitForFunction(() => {
    if (AL.busy || !AL.d) return false;
    AL.busy = true;
    return true;
  });
  await p.evaluate(owner => {
    if (owner) {
      GR_OWN.me = () => true;
      admEntry();
    }
    tnmShow(true);
    mstUpdate();
    nwAdd(['Seafoam color', 'Gradient trail']);
    fdSync(true);
    window.box = id => {
      const r = $(id).getBoundingClientRect();
      return [r.x, r.y, r.width, r.height].map(Math.round);
    };
    window.live = (num, k = 18, win = 30, re = 0) => {
      const riders = ['Nova', 'Orbit', 'Flux', 'Sky', 'Coda', 'Pilot Two', 'Jet', 'North', 'Nightshade']
        .slice(0, num)
        .map((nm, i) => ({ nm, k: Math.max(0, k - i * 2), lv: i + 9, c: i % 2 ? 0x56efee : 0xff94ce }));
      AL.d = { rooms: [{ room: 'main-1', riders, watch: 3, win, re }], off: 0, gap: 10000 };
      admTake({ ru: win === 30 ? null : { w: win } });
      liveOthers = { n: num, d: Math.floor(num / 2), m: Math.ceil(num / 2) };
      mstUpdate();
      alRender();
    };
    live(0);
  }, owner);
  await p.waitForTimeout(460);
  const shot = async key => {
    if (process.env.SHOTS) {
      fs.mkdirSync(process.env.SHOTS, { recursive: true });
      await p.mouse.move(1, 1);
      await p.screenshot({ path: path.join(process.env.SHOTS, key + '-' + name + '.png'), animations: 'disabled' });
    }
  };
  const measure = () =>
    p.evaluate(portrait => {
      const nav = $('mnav').getBoundingClientRect(),
        limit = getComputedStyle($('mnav')).position === 'fixed' ? nav.top : innerHeight,
        modes = portrait ? ['duel', 'tnm'] : [];
      const bad = ['go', ...modes, 'alToggle', 'alQueue', ...($('tadm') ? ['tadm'] : [])].filter(id => {
        const el = $(id),
          r = el.getBoundingClientRect();
        if (!r.width || !r.height) return !['alToggle', 'alQueue', 'tadm'].includes(id);
        if (modes.includes(id)) {
          if (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1) return true;
          for (const x of [r.left + 9, r.right - 9])
            for (const y of [r.top + 9, r.bottom - 9]) if (!el.contains(document.elementFromPoint(x, y))) return true;
        }
        return (
          r.left < 0 ||
          r.right > innerWidth + 1 ||
          r.top < 0 ||
          r.bottom > (id === 'tadm' ? innerHeight : limit) + 1 ||
          !el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
        );
      });
      return {
        row: box('go'),
        single: $('mprivate').hidden && !$('mprivate').offsetWidth && Math.abs($('rideActions').clientWidth - $('go').offsetWidth) < 2,
        modes: Object.fromEntries(modes.map(id => [id, box(id)])),
        score: box('alToggle'),
        queue: box('alQueue'),
        limit,
        bad,
        overflow: $('ov').scrollWidth - innerWidth
      };
    }, portrait);
  const empty = await measure();
  const stable = (state, stage) => {
    assert(state.single, name + ' Play alone fills the action row ' + stage);
    assert.deepEqual(state.row, empty.row, name + ' stable Play button ' + stage);
    if (!portrait) return;
    assert.deepEqual(state.bad, [], name + ' all portrait actions visible and hittable ' + stage);
    assert.deepEqual(state.modes, empty.modes, name + ' stable Duel and Tournament ' + stage);
    assert(state.overflow <= 0, name + ' horizontal clipping ' + stage);
  };
  stable(empty, 'while idle');
  if (w === 390 || w === 1440) await shot('ready');
  await p.evaluate(() => live(9));
  await p.waitForTimeout(150);
  const live = await measure();
  console.log(name, JSON.stringify(live));
  await shot('live');
  stable(live, 'on first live result');
  assert.deepEqual(live.bad, [], name + ' all primary buttons visible and hittable');
  assert(live.overflow <= 0 && live.queue[2] > 0 && live.score[2] > 0);
  assert.equal(await p.locator('#alScore').innerText(), '18/30');
  assert.equal(await p.locator('#alLead').innerText(), 'Nova');
  const tap = async id => (phone ? p.tap(id) : p.click(id));
  // Viewport coordinates prevent Playwright from scrolling a clipped button into view.
  const tapMode = ([x, y, width, height]) => p.touchscreen.tap(x + width / 2, y + height / 2);
  if (portrait) {
    await p.evaluate(() => {
      alRoom().riders[0].nm = 'WideWorldWinner9';
      alRender();
      TSC.L = [{ id: 'ABCD', in: true, at: tsNow() + 1200000, t: 'Midnight Championship Finals', n: 15, mx: 16 }];
      tsUi();
      fdSync(true);
    });
    assert.equal(await p.locator('#alLead').innerText(), 'WideWorldWinner9');
    assert(await p.evaluate(() => !$('tsn').hidden && !$('tsa').hidden));
    stable(await measure(), 'with a long leader name and scheduled tournament');
    await p.evaluate(() => {
      TSC.L = [];
      tsUi();
      fdSync(true);
    });
    stable(await measure(), 'after the event ends');
    if (owner && w >= 360) {
      // Simulate phone insets while browser chrome reduces the available viewport.
      const safe = await p.addStyleTag({ content: ':root {--sat: 44px; --sab: 34px;}' });
      assert.deepEqual((await measure()).bad, [], name + ' clears both safe areas');
      assert.equal((await measure()).limit, h - 99);
      await safe.evaluate(el => el.remove());
    }
    await p.tap('#duelInfo');
    assert(await p.isVisible('#duelCopy'));
    await p.tap('#tdu .diff button[data-k="hard"]');
    assert.match(await p.innerText('#duelCopy'), /Claude Slayer/);
    await p.tap('#duelInfo');
    assert(await p.isHidden('#duelCopy'));
    stable(await measure(), 'after closing difficulty details');
    await tapMode(live.modes.tnm);
    assert.equal(await p.locator('#lobby:visible h2').first().innerText(), 'Tournament');
    await p.keyboard.press('Escape');
    await p.locator('#lobby').waitFor({ state: 'hidden' });
  }
  if (phone || h <= 720) {
    assert(await p.locator('#alDetails').isHidden());
    await tap('#alToggle');
  }
  assert.equal(await p.locator('#alDetails .alr').count(), 9);
  assert(await p.locator('#alDetails').isVisible());
  assert(
    await p.evaluate(() => $('tgo').getBoundingClientRect().bottom >= $('itgb').getBoundingClientRect().bottom),
    'expanded standings leave Item guide reachable'
  );
  assert.deepEqual((await measure()).row, empty.row);
  if (w === 390 || w === 844) await shot('standings');
  assert(
    await p.evaluate(() => {
      const e = $('alRows');
      e.scrollTop = 52;
      live(9, 19);
      return e.scrollTop === 52 && e.tabIndex === 0;
    }),
    'standings scroll is preserved during a score refresh'
  );
  await tap('#alToggle');
  await p.evaluate(() => {
    $('alQueue').focus();
    window.btnRef = $('alQueue');
    live(3, 7, 10);
    nwList().forEach(nwClear);
    fdSync(true);
  });
  assert.deepEqual(await p.evaluate(() => [document.activeElement.id, $('alQueue') === btnRef, $('alScore').textContent]), [
    'alQueue',
    true,
    '7/10'
  ]);
  stable(await measure(), 'on reward removal and target change');
  await tap('#alQueue');
  assert(await p.evaluate(() => AL.q));
  await p.evaluate(() => {
    live(8, 9, 10);
    fdGo(1, true);
    $('mfeed').hidden = true;
  });
  stable(await measure(), 'when last announcement expires');
  assert(await p.evaluate(() => AL.q && $('alQueue').textContent.includes('Cancel')));
  await tap('#alQueue');
  assert(!(await p.evaluate(() => AL.q)));
  await p.evaluate(() => {
    fdSync(true);
    live(3, 30, 10, Date.now());
  });
  stable(await measure(), 'during break');
  assert(await p.evaluate(() => $('alLead').textContent.includes('Next in')));
  if (w === 390) await shot('break');
  await p.evaluate(() => live(0));
  stable(await measure(), 'after returning to idle');
  if (portrait) {
    await tapMode(empty.modes.duel);
    assert(await p.evaluate(() => run && duel), name + ' tapping Duel starts a duel');
  }
  if (w === 390) {
    await p.evaluate(() => toMenu());
    await p.waitForFunction(() => ovOn() && !duel);
    await p.evaluate(() => live(2, 19));
    await tap('#alQueue');
    await p.evaluate(() => live(2, 30, 30, Date.now() - 9350));
    assert(await p.evaluate(() => run && !AL.q && !duel), 'next round launches once');
  }
  await c.close();
}
(async () => {
  const browser = await chromium.launch({
    args: ['--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
  });
  try {
    for (const [w, h, owner] of [
      [390, 844, false],
      [390, 844, true],
      [360, 640, false],
      [360, 640, true],
      [320, 568, false],
      [320, 568, true],
      [844, 390, true],
      [1440, 900, true],
      [740, 360, false],
      [1024, 640, false]
    ])
      await check(browser, w, h, owner);
    assert.deepEqual(errs, []);
    console.log('ALL PASSED: phone mode positions and taps, standings, owner, changing targets, cancellation and auto-start');
  } finally {
    await browser.close();
  }
})().catch(e => {
  console.error(e);
  process.exitCode = 1;
});

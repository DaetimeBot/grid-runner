/* Menu, release badge and community entry points (2.84). Run with a local Wrangler, ACCT_OFF:1.
   SITE=http://localhost:8787 node test/discord-invite.cjs. No real Discord link or account needed. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const site = process.env.SITE || 'http://localhost:8787';
assert(['localhost', '127.0.0.1'].includes(new URL(site).hostname));
(async () => {
  const browser = await chromium.launch();
  try {
    for (const [width, height] of [
      [1366, 820],
      [390, 844],
      [320, 568],
      [844, 390]
    ]) {
      const mobile = width < 900;
      const c = await browser.newContext({ viewport: { width, height }, hasTouch: mobile, isMobile: mobile, serviceWorkers: 'block' });
      const p = await c.newPage();
      const errors = [];
      p.on('pageerror', e => errors.push(e.message));
      await c.route('**/*', r => (new URL(r.request().url()).origin === new URL(site).origin ? r.continue() : r.abort()));
      await p.addInitScript(() => {
        window.GR_NOEV = 1;
        localStorage.setItem('gr-name', 'Pilot');
        localStorage.setItem('gr-ver', '2.83.0');
        localStorage.setItem('gr-dcw', '1');
        localStorage.setItem('gr-ex', '{"pilot":1}');
        localStorage.setItem('gr-acask', String(Date.now()));
        window.open = (url, target, opts) => {
          window.__invite = [url, target, opts];
        };
      });
      p.setDefaultTimeout(9000);
      await p.goto(site);
      await p.waitForFunction(() => rootRoom?.open() && $('go').offsetWidth);
      await p.waitForTimeout(750);
      assert(
        await p.evaluate(
          () =>
            !$('wnp') &&
            !$('dcw') &&
            !$('mdl') &&
            !document.querySelector('#mnav #dcm') &&
            $('ver').classList.contains('nw') &&
            !pnlOpen().length
        )
      );
      const click = sel => (mobile ? p.tap(sel) : p.click(sel));
      const fits = await p.evaluate(() => {
        nwAdd(['Gradient trail', 'Seafoam color']);
        fdSync(true);
        const bar = getComputedStyle($('mnav')).position === 'fixed' ? $('mnav').getBoundingClientRect().top : innerHeight;
        return $('mprivate').hidden && ['go', 'frm'].every(id => {
          const b = $(id).getBoundingClientRect();
          return b.height >= 38 && b.top >= 0 && b.bottom <= (id === 'frm' ? innerHeight : bar) && b.right <= innerWidth && b.left >= 0;
        });
      });
      assert(fits, 'public play and Friends visible before scrolling at ' + width);
      await click('#frm');
      await click('#frd .frplay');
      await p.locator('#lobby').waitFor({ state: 'visible' });
      assert.match(await p.innerText('#lobby'), /Create match[\s\S]+Join by code/);
      assert(await p.evaluate(() => $('lobby').contains(document.activeElement) && padCands().every(x => $('lobby').contains(x))));
      await p.keyboard.press('Escape');
      await p.waitForFunction(() => $('frd').contains(document.activeElement));
      await p.locator('#frCommunity').waitFor({ state: 'visible' });
      assert(await p.evaluate(() => $('frd').contains(document.activeElement)));
      await click('#frDiscord');
      assert(await p.isVisible('#frLink'));
      await click('#dcm');
      assert.equal(await p.locator('#dci li').count(), 7);
      await p.getByRole('button', { name: 'Join the Discord', exact: true }).click();
      const args = await p.evaluate(() => __invite);
      assert.match(args[0], /^https:\/\/discord\.gg\//);
      assert.deepEqual(args.slice(1), ['_blank', 'noopener']);
      await p.keyboard.press('Escape');
      assert(await p.evaluate(() => document.activeElement === $('dcm') && !$('dci').offsetWidth));
      await p.keyboard.press('Escape');
      await p.evaluate(() => $('ver').scrollIntoView({ block: 'center' }));
      await click('#ver');
      assert(await p.evaluate(() => padShown('wn') && !$('ver').classList.contains('nw') && ld('gr-notes') === VER));
      await p.keyboard.press('Escape');
      assert(!(await p.isVisible('#wn')));
      await p.reload();
      await p.waitForFunction(() => !!$('go').onclick);
      assert(await p.evaluate(() => !$('ver').classList.contains('nw')));
      assert.deepEqual(errors, []);
      console.log('ok', width, height, 'public and private play, community, focus, notes and persistence');
      await c.close();
    }
  } finally {
    await browser.close();
  }
})().catch(e => {
  console.error(e);
  process.exitCode = 1;
});

/* Account settings, recovery privacy, and Discord account linking in Friends.
   Needs Playwright with Chromium and a dev server with accounts off:
     npx wrangler dev --port 8799 --var HUB_GAP_MS:300 --var ACCT_OFF:1
     SITE=http://localhost:8799 node test/settings-account.cjs */
const { chromium } = require('playwright');
const BASE = process.env.SITE || 'http://localhost:8799';
let fails = 0;
const ok = (c, m, x) => { if (!c) { fails++; console.log('  FAIL', m, x !== undefined ? JSON.stringify(x) : ''); } else console.log('  ok  ', m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ARGS = ['--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const PARTS = ['Your rider names', 'Back up this name', 'Restore a name'];

(async () => {
  const b = await chromium.launch({ args: ARGS }), errs = [];
  for (const mobile of [false, true]) {
    const tag = mobile ? 'phone' : 'desktop';
    console.log('== ' + tag);
    const ctx = await b.newContext(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: 1100, height: 720 } });
    await ctx.addInitScript(() => { try { localStorage.setItem('gr-voice', '{"on":0}'); localStorage.setItem('gr-name', 'Settler'); } catch (e) {} });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(BASE + '/');
    await sleep(2500);
    const heads = (sel) => p.evaluate((s) => [...document.querySelectorAll(s + ' h2')].map((h) => h.textContent), sel);
    const shown = (id) => p.evaluate((i) => document.getElementById(i).style.display === 'block', id);

    await p.click('#stgm');
    await p.click('#stg [data-panel="account"]');
    const sh = await heads('#st-account');
    ok(sh.includes('Account') && PARTS.every((x) => sh.includes(x)), tag + ': Account has rider names, back up and restore', sh);
    ok(!await p.evaluate(() => /Discord/.test($('stg').textContent)), tag + ': no duplicate Discord prompts in Settings');
    const masked = () => p.evaluate(() => document.querySelector('#stac input[readonly]').value === '');
    ok(await masked(), tag + ': recovery code is absent by default');
    const recovery = p.locator('#stac .acBackup');
    await recovery.getByText('Reveal').click();
    ok(await p.evaluate(() => !!recCode() && document.querySelector('#stac input[readonly]').value === recCode()),tag + ': Reveal shows this rider’s code');
    await recovery.getByText('Hide').click();
    ok(await masked(), tag + ': Hide clears the field');
    await p.evaluate(() => {
      Object.defineProperty(navigator,'clipboard',{value:{writeText:async text => {window.copiedThisRider = !!text && text === recCode();}}});
    });
    await recovery.getByText('Copy').click();
    ok(await p.evaluate(() => window.copiedThisRider) && await masked(),tag + ': explicit Copy works while masked');
    await recovery.getByText('Reveal').click();
    await p.click('#stg [data-panel="gameplay"]');
    await p.click('#stg [data-panel="account"]');
    ok(await masked(), tag + ': leaving Account clears the revealed code');
    await p.click('#stgx');
    await p.evaluate(() => prgShow(true, 'prog'));
    await sleep(300);
    const ph = await heads('#prg');
    ok(PARTS.every((x) => !ph.includes(x)) && !(await p.getByText('Open Account',{exact:true}).count()), tag + ': Progress has no duplicate account settings or prompt',ph);
    await p.evaluate(() => acctGo());
    ok((await shown('stg')) && !(await shown('prg')), tag + ': Account shortcut closes Progress and opens Settings');
    ok(await p.evaluate(() => {
      const r = document.querySelector('#stac h2').getBoundingClientRect(), hd = document.querySelector('#stg .sthd').getBoundingClientRect();
      return r.top >= hd.bottom - 2 && r.bottom <= innerHeight;
    }),tag + ': Account heading starts below the sticky header');
    await p.evaluate(() => acctGo(true));
    ok(!(await shown('stg')) && (await shown('frd')) && (await p.isVisible('#frLink')), tag + ': linking shortcut opens Friends at Discord and closes Settings');
    await p.locator('#frLink button').filter({hasText:/Link Discord|New code/}).first().click();
    ok(await (async () => { for (let i = 0; i < 40; i++) { if (await p.evaluate(() => /Play a match first|gridlink in any channel|Could not get a code|Wait a few seconds/.test($('frLink').innerText))) return true; await sleep(150); } return false; })(), tag + ': Link Discord answers inline in Friends');
    await p.click('#dcm');
    await p.keyboard.press('Escape');
    ok(await p.evaluate(()=>document.activeElement===$('dcm') && !$('frLink').hidden), tag + ': Back from the community returns to Friends with the link area expanded');
    await p.evaluate(() => {frShow(false);acctGo();});

    await p.evaluate(() => { const i = document.querySelector('#stac input[placeholder="Paste a recovery code"]'); i.value = 'nonsense'; [...document.querySelectorAll('#stac button')].find((x) => x.textContent === 'Restore').click(); });
    await sleep(200);
    ok(await p.evaluate(() => /That code is not valid/.test($('stac').innerText)), tag + ': a bad recovery code says so');
    await p.keyboard.press('Escape');
    await sleep(200);
    ok(!(await shown('stg')), tag + ': Esc closes Settings');
    await ctx.close();
  }
  ok(errs.length === 0, 'no page errors', errs);
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nall passed');
  process.exit(fails ? 1 : 0);
})();

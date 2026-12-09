/* The Account part of Settings (2.58): rider names, the Discord link, backing up and restoring a name moved there from Progress.
   Needs Playwright with Chromium and a dev server with accounts off:
     npx wrangler dev --port 8799 --var HUB_GAP_MS:300 --var ACCT_OFF:1
     SITE=http://localhost:8799 node test/settings-account.cjs */
const { chromium } = require('playwright');
const BASE = process.env.SITE || 'http://localhost:8799';
let fails = 0;
const ok = (c, m, x) => { if (!c) { fails++; console.log('  FAIL', m, x !== undefined ? JSON.stringify(x) : ''); } else console.log('  ok  ', m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ARGS = ['--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const PARTS = ['Your rider names', 'Discord level role', 'Back up this name', 'Restore a name'];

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
    await sleep(300);
    const sh = await heads('#stg');
    ok(sh.includes('Account') && PARTS.every((x) => sh.includes(x)), tag + ': Settings has Account, with rider names, Discord, back up and restore', sh);
    ok(sh.indexOf('Account') > sh.indexOf('Graphics'), tag + ': after the game settings');
    ok(await p.evaluate(() => /^GRK1\./.test(document.querySelector('#stac input[readonly]').value)), tag + ': the recovery code is there to copy');
    await p.click('#stgm').catch(() => p.evaluate(() => showSet(false)));
    await p.evaluate(() => showSet(false));

    await p.evaluate(() => prgShow(true, 'prog'));
    await sleep(300);
    const ph = await heads('#prg');
    ok(PARTS.every((x) => !ph.includes(x)), tag + ': Progress no longer has them', ph);
    ok(await p.evaluate(() => /in Settings, under Account/.test($('prg').innerText)), tag + ': it says where they are');
    await p.evaluate(() => [...document.querySelectorAll('#prg button')].find((x) => x.textContent === 'Open Account').click());
    await sleep(500);
    ok((await shown('stg')) && !(await shown('prg')), tag + ': Open Account closes Progress and opens Settings');
    const vis = (sel) => p.evaluate((s) => { const h = typeof s === 'string' && s[0] === '#' ? document.querySelector(s) : [...document.querySelectorAll('#stg h2')].find((x) => x.textContent === s); const r = h.getBoundingClientRect(), hd = document.querySelector('#stg .sthd').getBoundingClientRect(); return r.top >= Math.max(0, getComputedStyle(document.querySelector('#stg .sthd')).position === 'sticky' ? hd.bottom - 2 : 0) && r.bottom <= innerHeight; }, sel);
    ok(await vis('Account'), tag + ': at the Account heading, not hidden under the Settings header');
    await p.evaluate(() => showSet(false));

    await p.evaluate(() => $('mdl').click());
    await sleep(500);
    ok((await shown('stg')) && (await vis('Discord level role')), tag + ': the Discord badge on the menu card opens Settings at the Discord link');
    await p.evaluate(() => [...document.querySelectorAll('#stg button')].find((x) => /Link Discord|New code/.test(x.textContent)).click());
    ok(await (async () => { for (let i = 0; i < 40; i++) { if (await p.evaluate(() => /Play a match first|gridlink in any channel|Could not get a code|Wait a few seconds/.test($('stg').innerText))) return true; await sleep(150); } return false; })(), tag + ': Link Discord answers right there in Settings');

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

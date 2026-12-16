/* The Combat Record (2.59), the first tab of Progress: the dog tag, the service record and its new counters (real riders derezzed, best
   derez streak, challenges done, Claude wins on Hard), kept per rider name. Needs Playwright with Chromium and a dev server with accounts off:
     npx wrangler dev --port 8799 --var HUB_GAP_MS:300 --var ACCT_OFF:1
     SITE=http://localhost:8799 node test/record.cjs */
const { chromium } = require('playwright');
const BASE = process.env.SITE || 'http://localhost:8799';
let fails = 0;
const ok = (c, m, x) => { if (!c) { fails++; console.log('  FAIL', m, x !== undefined ? JSON.stringify(x) : ''); } else console.log('  ok  ', m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ARGS = ['--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];

(async () => {
  const b = await chromium.launch({ args: ARGS }), errs = [];
  const ctx = await b.newContext({ viewport: { width: 1100, height: 760 } });
  await ctx.addInitScript(() => { try { localStorage.setItem('gr-voice', '{"on":0}'); if (!localStorage.getItem('gr-name')) localStorage.setItem('gr-name', 'Veteran'); } catch (e) {} });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/');
  await sleep(2500);
  const stat = (label) => p.evaluate((l) => { const t = [...document.querySelectorAll('#prg .rst')].find((x) => x.querySelector('span').textContent === l); return t ? t.querySelector('b').textContent : null; }, label);

  console.log('== the record');
  await p.evaluate(() => prgShow(true, 'prog'));
  await sleep(300);
  const r0 = await p.evaluate(() => ({
    h: document.querySelector('#prg h2.rech').textContent,
    tab: [...document.querySelectorAll('#prg .tl button')].map((x) => x.textContent),
    name: document.querySelector('#prg .rtag .rnm').textContent,
    lv: !!document.querySelector('#prg .rtag .lvb'),
    bar: !!document.querySelector('#prg .rtag #prgf'),
    tiles: [...document.querySelectorAll('#prg .rst span')].map((x) => x.textContent),
    subs: [...document.querySelectorAll('#prg h2.sub')].map((x) => x.textContent)
  }));
  ok(r0.h === 'Combat Record' && r0.tab[0] === 'Overview' && r0.tab[1] === 'Record', 'Progress keeps the Combat Record in its Record tab', r0);
  ok(r0.name === 'Veteran' && r0.lv && r0.bar, 'the dog tag has the name, the level and the XP bar', r0);
  ok(['Derezzes', 'Real riders derezzed', 'Public Arena wins', 'Longest ride', 'Claude duels won', 'Tournaments won', 'Daily streak', 'Best derez streak', 'Challenges done', 'Medals'].every((x) => r0.tiles.includes(x)), 'the service record has its ten numbers', r0.tiles);
  ok(['Service record', 'Medals', 'Earn XP'].every((x) => r0.subs.includes(x)), 'with medals and how to earn XP', r0.subs);
  ok(await p.evaluate(() => { const d = document.querySelector('#prg details.rall'); return d && !d.open && d.querySelectorAll('.rw').length > 20; }), 'every level reward is there, folded away');

  console.log('== the counters');
  const k0 = await p.evaluate(() => gKills);
  await p.evaluate(() => { P.streak = 0; duel = false; addKill('Alice', true); addKill('Bot 3', false); addKill('Bob', true); });
  await p.evaluate(() => prgRender());
  ok((await stat('Derezzes')) === String(k0 + 3) && (await stat('Real riders derezzed')) === '2', 'a derez counts, and real riders count apart from bots', [await stat('Derezzes'), await stat('Real riders derezzed')]);
  ok((await stat('Best derez streak')) === '3', 'the best streak in one ride is kept', await stat('Best derez streak'));
  await p.evaluate(() => { P.streak = 0; addKill('Carol', true); prgRender(); });
  ok((await stat('Best derez streak')) === '3', 'a shorter streak does not lower it');
  await p.evaluate(() => { const c = { id: 'd-test-' + Date.now(), txt: 'Test', t: 'kill', n: 1, r: 1 }; chPay(c); chPay(c); prgRender(); });
  ok((await stat('Challenges done')) === '1', 'a finished challenge counts once', await stat('Challenges done'));
  await p.evaluate(() => { dname = 'hard'; duelWinRewards(); dname = 'normal'; duelWinRewards(); prgRender(); });
  ok(/on Hard/.test(await p.evaluate(() => [...document.querySelectorAll('#prg .rst')].find((x) => /Claude duels won/.test(x.textContent)).textContent)) && (await p.evaluate(() => svc().ch)) === 1, 'Claude wins on Hard are counted apart', await p.evaluate(() => svc()));
  await p.evaluate(() => svcFlush());

  console.log('== kept per rider name, and after a reload');
  await p.evaluate(() => { prgShow(false); useName('Rookie2'); });
  await sleep(300);
  await p.evaluate(() => prgShow(true, 'prog'));
  ok((await stat('Real riders derezzed')) === '0' && (await stat('Challenges done')) === '0', 'another rider name has its own record');
  await p.evaluate(() => { prgShow(false); useName('Veteran'); });
  await sleep(300);
  await p.reload();
  await sleep(2500);
  await p.evaluate(() => prgShow(true, 'prog'));
  ok((await stat('Real riders derezzed')) === '3' && (await stat('Best derez streak')) === '3' && (await stat('Challenges done')) === '1', 'and Veteran\'s counts come back after a reload', [await stat('Real riders derezzed'), await stat('Best derez streak')]);
  await ctx.close();

  console.log('== phones');
  for (const w of [390, 320]) {
    const c2 = await b.newContext({ viewport: { width: w, height: 760 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    await c2.addInitScript(() => { try { localStorage.setItem('gr-voice', '{"on":0}'); localStorage.setItem('gr-name', 'Phoneguy'); } catch (e) {} });
    const q = await c2.newPage();
    q.on('pageerror', (e) => errs.push(e.message));
    await q.goto(BASE + '/');
    await sleep(2000);
    const o = await q.evaluate(() => { gKills = 1234567; prgShow(true, 'prog'); const L = $('prg'); return { side: L.scrollWidth > L.clientWidth + 1, cut: [...L.querySelectorAll('.rst b, .rst span, .rnm')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent), two: getComputedStyle(L.querySelector('.rgrid')).gridTemplateColumns.split(' ').length }; });
    ok(!o.side && !o.cut.length && o.two === 2, w + 'px: two columns of numbers, nothing cut off or sideways', o);
    await c2.close();
  }
  ok(errs.length === 0, 'no page errors', errs);
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nall passed');
  process.exit(fails ? 1 : 0);
})();

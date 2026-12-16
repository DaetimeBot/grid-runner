/* Controllers (2.65): a pretend Xbox pad through navigator.getGamepads, the game running as usual. Runs on the game file, no server:
     node test/gamepad.cjs [path to grid-runner.html]      (needs Playwright)
   Checks: the menu (focus ring, moving, pressing, Menu starts a ride), riding (D-pad, bumpers and stick turn, with the moment the pad
   reported; A and the triggers boost; View holds the leaderboard; X uses the item), Menu pauses and B resumes, Y watches and A rides
   again, rumble, the Settings section, a short window's pause menu (2.71.3), and unplugging. */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const THREE = fs.readFileSync(path.join(__dirname, '..', 'public', 'vendor', 'three.min.js'), 'utf8');
const FILE = process.argv[2] || path.join(__dirname, '..', 'game', 'grid-runner.html');
let fails = 0;
const ok = (c, m, x) => {
  console.log((c ? 'ok   ' : 'FAIL ') + m + (!c && x !== undefined ? ' ' + JSON.stringify(x) : ''));
  if (!c) fails++;
};
const PADJS = `(() => {
  const b = () => Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 }));
  window.__rum = [];
  window.__pad = { id: 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)', index: 0, connected: true, mapping: 'standard',
    buttons: b(), axes: [0, 0, 0, 0], timestamp: 0,
    vibrationActuator: { playEffect: (t, o) => { window.__rum.push([t, o.duration, o.strongMagnitude]); return Promise.resolve('complete'); } } };
  window.__plugged = false;
  navigator.getGamepads = () => [window.__plugged && window.__pad.connected ? window.__pad : null, null, null, null];
  window.__set = (i, on, ts) => { const x = window.__pad.buttons[i]; x.pressed = !!on; x.value = on ? 1 : 0; window.__pad.timestamp = ts || performance.now(); };
  window.__ax = (x, y) => { window.__pad.axes[0] = x; window.__pad.axes[1] = y; window.__pad.timestamp = performance.now(); };
})();`;
(async () => {
  const b = await chromium.launch({ args: ['--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(PADJS);
  await p.route('**/three.min.js', r => r.fulfill({ contentType: 'application/javascript', body: THREE }));
  await p.route('**/fonts.*/**', r => r.abort());
  await p.goto('file://' + FILE);
  await p.waitForTimeout(700);
  /* the first exclusives check runs 1.5 s after the page starts; during the beta it hands a new rider Founder with a banner of its own,
     which on a slow machine landed right after "Controller connected" and covered it. Let it go first. */
  await p.waitForFunction(() => Date.now() >= DXP_END || EXS !== 0, null, { timeout: 5000 }).catch(() => {});
  const W = ms => p.waitForTimeout(ms || 120);
  const tap = async (i, ms) => {
    await p.evaluate(i => __set(i, true), i);
    await p.waitForFunction(i => PAD.prev[i] === true, i);
    if(ms) await W(ms);
    await p.evaluate(i => __set(i, false), i);
    await p.waitForFunction(i => !PAD.prev[i], i);
    await W(60);
  };
  const A = 0, B = 1, X = 2, Y = 3, LB = 4, RB = 5, LT = 6, RT = 7, VIEW = 8, MENU = 9, UP = 12, DOWN = 13, LEFT = 14, RIGHT = 15;

  /* ---- menus ---- */
  ok(await p.evaluate(() => !PAD.on), 'no controller before one is plugged in');
  await p.evaluate(() => { __plugged = true; });
  await tap(A);
  const m1 = await p.evaluate(() => ({ on: PAD.on, nm: PAD.nm, act: document.activeElement && document.activeElement.id, ring: document.body.classList.contains('padnav'), run, how: document.getElementById('how').textContent, pk: document.getElementById('pk').textContent, pkOn: document.getElementById('pk').style.opacity === '1', pkBg: getComputedStyle(document.getElementById('pk')).backgroundColor }));
  ok(m1.on && m1.nm === 'Xbox Wireless Controller', 'the controller is found, with a short name', m1);
  ok(m1.act === 'go' && m1.ring && !m1.run, 'the first A on the menu picks Play (with a ring) without starting', m1);
  ok(/D-pad/.test(m1.how) && /boost/.test(m1.how), 'the menu hints add the controller', m1.how);
  ok(/Controller connected: Xbox Wireless Controller/.test(m1.pk) && m1.pkOn && /^rgba?\(4, 10, 18/.test(m1.pkBg), 'the menu shows "Controller connected" as a banner on a solid backing (2.65.1)', m1);
  await tap(RIGHT);
  ok(await p.evaluate(() => document.activeElement.id === 'duel'), 'right moves from Play to Duel', await p.evaluate(() => document.activeElement.id));
  await tap(UP);
  ok(await p.evaluate(() => /Normal/.test(document.activeElement.textContent)), 'up from Duel picks the difficulty above it');
  await tap(DOWN);
  await tap(LEFT);
  /* 2.77: the Item guide button under Play sits level with Duel, so left from Duel lands on it, and up from it is Play */
  ok(await p.evaluate(() => document.activeElement.id === 'itgb'), 'down and left come back to the left tile (the Item guide button, level with Duel)', await p.evaluate(() => document.activeElement.id));
  await tap(UP);
  ok(await p.evaluate(() => document.activeElement.id === 'go'), 'up from it is Play');
  await tap(DOWN);
  ok(await p.evaluate(() => document.activeElement.id === 'itgb'), 'down from Play is the Item guide button');
  await tap(DOWN);
  ok(await p.evaluate(() => document.activeElement.id === 'itgb'), 'down from it stays (nothing below it), instead of jumping across the screen');
  await tap(LEFT);
  await tap(UP);
  const side = await p.evaluate(() => (document.activeElement.textContent || '').trim());
  ok(/Settings|Garage/.test(side), 'left reaches the side menu, and up moves through it', side);
  await tap(RIGHT);
  /* Settings through the pad: focus its button and press A */
  await p.evaluate(() => { const s = [...document.querySelectorAll('button')].find(e => /^Settings$/.test(e.textContent.trim()) && e.offsetParent); window.__stgBtn = !!s; s && s.focus(); });
  await tap(A);
  ok(await p.evaluate(() => document.activeElement.dataset.panel==='gameplay' && padCands().every(e=>e.closest('#stg'))), 'opening Settings transfers navigation into Gameplay');
  await tap(RIGHT);await tap(A);
  ok(await p.evaluate(()=>stTab==='controls' && document.activeElement.dataset.panel==='controls'),'D-pad and A open Controls and keep focus in the section bar');
  const st = await p.evaluate(() => { const g = document.getElementById('stg'); return { open: getComputedStyle(g).display !== 'none', txt: g.textContent }; });
  ok(st.open && /Controller/.test(st.txt) && /Connected: Xbox Wireless Controller/.test(st.txt) && /hold View/.test(st.txt) && /Controller rumble/.test(st.txt), 'Settings shows the controller, its buttons and Controller rumble', st.txt.slice(0, 120));
  await tap(B);
  ok(await p.evaluate(() => getComputedStyle(document.getElementById('stg')).display === 'none'), 'B closes Settings');
  ok(await p.evaluate(()=>document.activeElement.id==='stgm'),'B returns focus to the Settings opener');
  await tap(MENU);
  await p.waitForFunction(() => run && P.alive, null, { timeout: 8000 }).catch(() => {});
  ok(await p.evaluate(() => run && P.alive), 'Menu on the main menu starts a ride');

  /* ---- riding ---- */
  await p.evaluate(() => { AIs.forEach(a => { a.off = true; a.alive = false; a.g.visible = false; }); invT = now + 999; P.p.set(0, 0, 0); clearTrail(P); P.a = 0;
    window.__turns = []; const q = qTurn; window.qTurn = (t, ts) => { __turns.push([t, ts]); return q(t, ts); }; window.__items = 0; window.itemUse = () => { __items++; }; });
  await W(300);
  const t0 = await p.evaluate(() => performance.now() - 7);
  await p.evaluate(t => __set(14, true, t), t0);
  await W(80);
  await p.evaluate(() => __set(14, false));
  await W(80);
  const tq = await p.evaluate(() => __turns.slice());
  ok(tq.length === 1 && tq[0][0] === 1 && Math.abs(tq[0][1] - t0) < 0.01, 'D-pad left turns left once, at the moment the pad reported it', { tq, t0 });
  await tap(RIGHT); await tap(LB); await tap(RB);
  await p.evaluate(() => __ax(0.9, 0)); await W(); await p.evaluate(() => __ax(0.5, 0)); await W(); await p.evaluate(() => __ax(0, 0)); await W();
  await p.evaluate(() => __ax(-0.9, 0)); await W(); await p.evaluate(() => __ax(0, 0)); await W();
  const tq2 = await p.evaluate(() => __turns.map(t => t[0]));
  ok(JSON.stringify(tq2) === '[1,-1,1,-1,-1,1]', 'D-pad right, LB, RB and one flick each way of the stick turn once each', tq2);
  const bo = [];
  for (const i of [RT, A, LT]) {
    await p.evaluate(i => __set(i, true), i); await W();
    bo.push(await p.evaluate(() => boostKey()));
    await p.evaluate(i => __set(i, false), i); await W();
    bo.push(await p.evaluate(() => boostKey()));
  }
  ok(JSON.stringify(bo) === '[true,false,true,false,true,false]', 'RT, A and LT boost while held', bo);
  await p.evaluate(() => __set(8, true)); await W(150);
  const lb1 = await p.evaluate(() => document.getElementById('lb').style.display);
  await p.evaluate(() => __set(8, false)); await W(150);
  const lb2 = await p.evaluate(() => document.getElementById('lb').style.display);
  ok(lb1 === 'block' && lb2 !== 'block', 'holding View shows the leaderboard, letting go hides it', [lb1, lb2]);
  await tap(X);
  ok(await p.evaluate(() => __items === 1), 'X uses the item');
  await tap(DOWN);
  ok(await p.evaluate(() => __items === 2 && __turns.length === 6), 'D-pad down uses the item too, and does not turn (2.69)');
  await tap(MENU);
  const pz = await p.evaluate(() => ({ paused, menuOpen }));
  ok(pz.paused || pz.menuOpen, 'Menu pauses', pz);
  await tap(DOWN);
  ok(await p.evaluate(() => document.getElementById('pz').contains(document.activeElement)), 'in the pause menu the D-pad picks its buttons');
  const nT = await p.evaluate(() => __turns.length);
  await tap(LEFT);
  ok(await p.evaluate(n => __turns.length === n, nT), 'and does not turn the bike');
  await tap(B);
  ok(await p.evaluate(() => !paused && !menuOpen && run), 'B resumes');
  await W(200);
  /* derezzed: Y watches, A rides again, and the pad shakes */
  await p.evaluate(() => { AIs.forEach(a => { a.off = false; a.alive = true; a.g.visible = true; }); __rum.length = 0; kill(P, 'w'); P.t = 1.4; });
  const rum1 = await p.evaluate(() => __rum.slice());
  ok(rum1.length === 1 && rum1[0][0] === 'dual-rumble' && rum1[0][2] >= 0.8, 'a strong rumble when you are derezzed', rum1);
  await tap(Y);
  ok(await p.evaluate(() => specOn && !P.alive), 'Y watches a rider');
  await tap(RIGHT);
  ok(await p.evaluate(() => specOn), 'the D-pad switches rider while watching');
  await tap(A);
  await W(300);
  ok(await p.evaluate(() => !specOn && P.alive), 'A rides again');
  await p.evaluate(() => { __rum.length = 0; addKill('Bot', false); });
  const rum2 = await p.evaluate(() => __rum.slice());
  ok(rum2.length === 1 && rum2[0][1] <= 120, 'a short buzz for a derez of yours', rum2);
  await p.evaluate(() => { SET.vib = false; __rum.length = 0; addKill('Bot', false); });
  ok(await p.evaluate(() => __rum.length === 0), 'no rumble with Controller rumble off');
  /* 2.71.3: a short window (a 1366 x 768 laptop with a browser's bars): the pause box scrolls, its parts keep their size, and the D-pad
     reaches every button in it, even one below and to the left of the last (as Call riders on Discord sits under the Remove buttons) */
  await p.setViewportSize({ width: 1024, height: 460 }); /* the live site's pause menu has four more buttons: it overflows at about 650 px */
  await p.evaluate(() => { AIs.forEach(a => { a.off = false; a.alive = true; a.g.visible = true; }); });
  await W(200);
  await tap(MENU);
  const sp = await p.evaluate(() => {
    const c = document.querySelector('#pz .pzc');
    const x = document.createElement('button');
    x.id = '__low'; x.type = 'button'; x.className = 'lbtn sm'; x.textContent = 'Low';
    x.style.cssText = 'align-self:flex-start;width:120px';
    c.append(x);
    const l = document.getElementById('pzai');
    return { paused, scrolls: c.scrollHeight > c.clientHeight + 4, rows: [...c.querySelectorAll('#pzai .pzr')].length, listClipped: l.scrollHeight > l.clientHeight + 2 };
  });
  ok(sp.paused && sp.scrolls && sp.rows >= 4 && !sp.listClipped, 'a short window: the pause box scrolls and the rider list shows every rider (it was squeezed and cut off)', sp);
  const walk = [];
  for (let i = 0; i < 20 && walk[walk.length - 1] !== '__low'; i++) { await tap(DOWN); walk.push(await p.evaluate(() => document.activeElement.id || document.activeElement.textContent.trim().slice(0, 12))); }
  const seen = await p.evaluate(() => { const c = document.querySelector('#pz .pzc').getBoundingClientRect(), r = document.getElementById('__low').getBoundingClientRect(); return r.top >= c.top - 1 && r.bottom <= c.bottom + 1; });
  ok(walk[walk.length - 1] === '__low' && seen, 'down the pause menu reaches a button below and to the left of the last one, scrolled into view', walk);
  await p.evaluate(() => document.getElementById('__low').remove());
  await tap(B);
  await p.setViewportSize({ width: 1280, height: 800 });
  await W(200);
  /* unplugged while boosting */
  await p.evaluate(() => __set(7, true)); await W();
  await p.evaluate(() => { __pad.connected = false; }); await W(150);
  const un = await p.evaluate(() => ({ on: PAD.on, boost: boostKey() }));
  ok(!un.on && !un.boost, 'unplugging lets go of boost', un);
  ok(!errs.length, 'no page errors', errs);
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL OK');
  process.exit(fails ? 1 : 0);
})();

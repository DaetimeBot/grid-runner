/* One hand on the keyboard (2.69): the arrow keys or W A S D move through menus, Enter or Space presses; S and the down arrow use the
   item while riding. Runs on the game file, no server:
     node test/keys-menu.cjs [path to grid-runner.html]      (needs Playwright)
   Checks: the menu (first press picks Play, both key sets move, Enter and Space press, a slider, a button the mouse picked, typing in a
   text field), the menu's key hints, riding (down arrow, S and F use the item and do not turn; the item slot names the down arrow for a
   rider on the arrows), the end-of-match card (a living bike keeps steering), the pause menu, and saved keys from before 2.69. */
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
(async () => {
  const b = await chromium.launch({ args: ['--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => { window.speechSynthesis && (window.speechSynthesis.speak = () => {}); });
  await p.route('**/three.min.js', r => r.fulfill({ contentType: 'application/javascript', body: THREE }));
  await p.route('**/fonts.*/**', r => r.abort());
  const load = async () => {
    await p.goto('file://' + FILE);
    await p.waitForTimeout(700);
    /* the first exclusives check can hand a new rider Founder with a banner; let it go first (as in gamepad.cjs) */
    await p.waitForFunction(() => Date.now() >= DXP_END || EXS !== 0, null, { timeout: 5000 }).catch(() => {});
  };
  await load();
  const W = ms => p.waitForTimeout(ms || 120);
  const key = async k => { await p.keyboard.press(k); await W(90); };
  const act = () => p.evaluate(() => { const a = document.activeElement; return a ? a.id || (a.textContent || '').trim().slice(0, 30) : ''; });
  const ring = () => p.evaluate(() => document.body.classList.contains('padnav'));

  /* ---- the menu ---- */
  await key('ArrowDown');
  ok((await act()) === 'go' && (await ring()) && !(await p.evaluate(() => run)), 'the first arrow on the menu picks Play, with a ring, without starting', await act());
  await key('ArrowRight');
  ok((await act()) === 'duel', 'the right arrow moves from Play to Duel', await act());
  await key('KeyA');
  /* 2.77: the Item guide button under Play sits level with Duel, so left from Duel lands on it */
  ok((await act()) === 'itgb', 'A moves back to the left tile (the Item guide button, level with Duel)', await act());
  await key('KeyW');
  ok((await act()) === 'go', 'W from it is Play', await act());
  await key('KeyS');
  await key('KeyD');
  await key('KeyW');
  ok(/Normal/.test(await act()), 'D then W reach the difficulty above Duel', await act());
  await key('KeyS');
  await key('ArrowLeft');
  ok((await act()) === 'itgb', 'S and the left arrow come back to the left tile', await act());
  const how = await p.evaluate(() => document.getElementById('how').textContent);
  ok(/F/.test(how) && /S/.test(how) && /↓/.test(how) && /use item/.test(how), 'the menu hints name the item keys', how);

  /* Settings by Enter, a slider by the arrows, Escape closes */
  await p.evaluate(() => document.getElementById('stgm').focus());
  await key('Enter');
  const st = await p.evaluate(() => {
    const g = document.getElementById('stg'),
      row = [...g.querySelectorAll('.sr.kb')].find(r => /Use item/.test(r.textContent));
    return { open: getComputedStyle(g).display !== 'none', keys: row ? [...row.querySelectorAll('.kcap')].map(x => x.textContent) : null };
  });
  ok(st.open, 'Enter on the picked Settings button opens Settings', st);
  ok(JSON.stringify(st.keys) === JSON.stringify(['F', 'S', '↓']), 'Settings lists F, S and the down arrow for Use item', st.keys);
  const sl = await p.evaluate(() => {
    const r = [...document.querySelectorAll('#stg input[type=range]')].find(x => x.offsetParent && +x.value < +x.max);
    if (!r) return null;
    r.id = r.id || '__rg';
    r.focus();
    return { id: r.id, v: +r.value };
  });
  if (sl) {
    await key('ArrowRight');
    const v2 = await p.evaluate(id => +document.getElementById(id).value, sl.id);
    ok(v2 > sl.v, 'the right arrow moves a picked slider', [sl.v, v2]);
    await key('ArrowDown');
    ok(await p.evaluate(id => document.activeElement.id !== id, sl.id), 'the down arrow moves off the slider');
  } else ok(false, 'a slider in Settings to try');
  await key('Escape');
  ok(await p.evaluate(() => getComputedStyle(document.getElementById('stg')).display === 'none'), 'Escape closes Settings');

  /* a button the mouse (or Tab) picked keeps its place: the first arrow only shows the ring there */
  await p.mouse.move(600, 300);
  await p.mouse.move(640, 330);
  await p.evaluate(() => document.getElementById('duel').focus());
  ok(!(await ring()), 'the mouse takes the ring away');
  await key('ArrowLeft');
  ok((await act()) === 'duel' && (await ring()), 'the first arrow shows the ring on the button already picked', await act());
  await key('ArrowLeft');
  ok((await act()) === 'itgb', 'and the next one moves on from there', await act());

  /* typing in a text field is left alone */
  const typed = await (async () => {
    await p.evaluate(() => { const i = document.createElement('input'); i.id = '__ti'; document.getElementById('ov').append(i); i.focus(); });
    await p.keyboard.type('wasd');
    await p.keyboard.press('ArrowLeft');
    const r = await p.evaluate(() => ({ v: document.getElementById('__ti').value, a: document.activeElement.id }));
    await p.evaluate(() => document.getElementById('__ti').remove());
    return r;
  })();
  ok(typed.v === 'wasd' && typed.a === '__ti', 'W A S D and the arrows type and move the cursor in a text field', typed);

  /* Space on Play rides */
  await key('ArrowDown');
  ok((await act()) === 'go', 'back on Play', await act());
  await key('Space');
  await p.waitForFunction(() => run && P.alive, null, { timeout: 8000 }).catch(() => {});
  ok(await p.evaluate(() => run && P.alive), 'Space on Play starts a ride');

  /* ---- riding ---- */
  await p.evaluate(() => {
    AIs.forEach(a => { a.off = true; a.alive = false; a.g.visible = false; });
    invT = now + 999; P.p.set(0, 0, 0); clearTrail(P); P.a = 0;
    window.__items = 0;
    const u = itemUse;
    window.itemUse = () => { __items++; u(); };
  });
  await W(300);
  const a0 = await p.evaluate(() => P.a);
  await key('ArrowDown');
  await key('KeyS');
  await key('KeyF');
  const r1 = await p.evaluate(() => ({ n: __items, a: P.a, act: document.activeElement && document.activeElement.id }));
  ok(r1.n === 3, 'the down arrow, S and F each use the item', r1);
  ok(Math.abs(r1.a - a0) < 1e-6, 'and none of them turns the bike', [a0, r1.a]);
  /* the item slot names the down arrow for a rider who turns with the arrows, F for one on W A S D */
  await key('ArrowLeft');
  await W(150);
  await p.evaluate(() => { itm = 1; itmPend = 0; itmRoll = 0; hudI = ''; });
  await W(150);
  const k1 = await p.evaluate(() => document.getElementById('itmk').textContent);
  await key('KeyA');
  await p.evaluate(() => { hudI = ''; });
  await W(150);
  const k2 = await p.evaluate(() => document.getElementById('itmk').textContent);
  ok(k1 === '↓' && k2 === 'F', 'the item slot shows the down arrow after arrow turns, F after W A S D turns', [k1, k2]);
  await key('KeyS');
  ok(await p.evaluate(() => itm === 0 && turboT > now), 'S really uses it: Turbo fires');

  /* the end-of-match card: the bike still rides, so the arrows still steer */
  await p.evaluate(() => { document.getElementById('win').style.display = 'block'; P.a = 0; });
  await key('ArrowLeft');
  await W(150);
  const wc = await p.evaluate(() => ({ a: P.a, inWin: document.getElementById('win').contains(document.activeElement) }));
  ok(Math.abs(wc.a) > 1 && !wc.inWin, 'with the end-of-match card up, a living bike still turns', wc);
  await p.evaluate(() => { document.getElementById('win').style.display = 'none'; });

  /* the pause menu */
  await key('Escape');
  ok(await p.evaluate(() => menuOpen), 'Escape pauses');
  const pa = await p.evaluate(() => P.a);
  await key('ArrowDown');
  ok(await p.evaluate(() => document.getElementById('pz').contains(document.activeElement)), 'in the pause menu the arrows pick its buttons');
  await key('KeyS');
  await key('ArrowLeft');
  ok(await p.evaluate(a => Math.abs(P.a - a) < 1e-6 && itm === 0, pa), 'and do not turn the bike or use an item');
  await p.evaluate(() => { const r = [...document.querySelectorAll('#pz button')].find(e => /Resume/i.test(e.textContent)); r && r.focus(); });
  await key('Enter');
  ok(await p.evaluate(() => !menuOpen && !paused && run), 'Enter on Resume rides on');

  /* ---- keys saved before 2.69 ---- */
  await p.evaluate(() => localStorage.setItem('gr-keys', JSON.stringify({ IT: ['KeyG'] })));
  await load();
  const m1 = await p.evaluate(() => KB.IT);
  ok(JSON.stringify(m1) === JSON.stringify(['KeyG', 'KeyS', 'ArrowDown']), 'a rider who set G for items keeps it and gets S and the down arrow too', m1);
  await p.evaluate(() => localStorage.setItem('gr-keys', JSON.stringify({ LB: ['KeyS'], IT: ['KeyF'] })));
  await load();
  const m2 = await p.evaluate(() => ({ it: KB.IT, lb: KB.LB }));
  ok(JSON.stringify(m2.it) === JSON.stringify(['KeyF', '', 'ArrowDown']) && m2.lb[0] === 'KeyS', 'a rider who put S on something else keeps it there', m2);
  await p.evaluate(() => localStorage.removeItem('gr-keys'));
  await load();
  ok(await p.evaluate(() => JSON.stringify(KB.IT) === JSON.stringify(['KeyF', 'KeyS', 'ArrowDown'])), 'a new rider gets F, S and the down arrow');

  ok(!errs.length, 'no page errors', errs);
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL OK');
  process.exit(fails ? 1 : 0);
})();

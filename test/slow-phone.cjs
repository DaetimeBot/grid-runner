/* A slow phone loses its floor reflection (2.71.8): on a phone on a fixed graphics setting, 6 slow seconds (under 45 frames a second,
   or under 75% of a lower frame cap) out of the last 8 while riding switch the floor reflection off for a 5-second try. If the frame
   rate then clearly rises it stays off for the rest of the visit, with a note; if not (a phone the system holds at 30, like an iPhone
   in Low Power Mode) it comes back and is not tried again. The saved setting is not changed; Settings shows it, also when already
   open; choosing On brings it back for good. A phone that keeps up, a few dips, a long gap, Auto quality, reflections already off and
   computers are left alone. The frame times are fed straight to rfTick, so the test
   does not depend on how fast this machine is. Runs on the game file, no server needed:
     node test/slow-phone.cjs */
const { chromium, devices } = require('playwright');
const fs = require('fs');
const path = require('path');
const THREE = fs.readFileSync(path.join(__dirname, '..', 'public', 'vendor', 'three.min.js'), 'utf8');
const FILE = process.argv[2] || path.join(__dirname, '..', 'game', 'grid-runner.html');
let fails = 0;
const ok = (c, m, x) => { console.log((c ? 'ok   ' : 'FAIL ') + m + (!c && x !== undefined ? ' ' + JSON.stringify(x) : '')); if (!c) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function open(b, dev) {
  const ctx = await b.newContext(dev);
  await ctx.addInitScript(() => { try { localStorage.setItem('gr-name', 'Slowpoke'); localStorage.setItem('gr-vinfo-x', '3'); } catch (e) {} });
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.route('**/three.min.js', (r) => r.fulfill({ contentType: 'application/javascript', body: THREE }));
  await p.route('**/fonts.*/**', (r) => r.abort());
  await p.goto('file://' + FILE);
  await sleep(1200);
  await p.evaluate(() => {
    for (const id of ['wnp', 'rwd']) { const e = document.getElementById(id); if (e) e.style.display = 'none'; }
    document.getElementById('go').click();
  });
  await p.waitForFunction(() => run && P.alive, null, { timeout: 15000 });
  /* from here on the test feeds rfTick its frame times; the game's own loop calls a stand-in */
  await p.evaluate(() => {
    window.__rfTick = rfTick;
    window.rfTick = () => {};
    /* fps frames a second for secs seconds, from time t (ms); a fresh count unless keep */
    /* __ever: whether the reflection was switched off at any moment since the last fresh count */
    window.__feed = (fps, secs, t, keep) => {
      if (!keep) { rfDrop = false; rfOwn = false; rfChk = 0; rfRest(); rfN = 0; window.__ever = false; }
      const n = Math.round(fps * secs);
      for (let i = 0; i < n; i++) { t += 1000 / fps; __rfTick(t); if (rfDrop) window.__ever = true; }
      return t;
    };
    /* slow at a for 7 s (the try starts), then b for 6 s (the try ends) */
    window.__try = (a, b, t) => __feed(b, 6, __feed(a, 7, t), true);
    window.__note = () => { const k = $('pk'); return k.style.opacity === '1' && /Floor reflections are off/.test(k.textContent); };
    window.__clear = () => { $('pk').style.opacity = 0; $('pk').textContent = ''; };
  });
  return { ctx, p, errs };
}
(async () => {
  const b = await chromium.launch({ args: ['--mute-audio', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

  console.log('== an Android phone on Ultra');
  {
    const { ctx, p, errs } = await open(b, { ...devices['Pixel 7'] });
    const s0 = await p.evaluate(() => ({ mob: IS_MOBILE, q: GFX.q, rf: GFX.rf, drop: rfDrop, rk: LK.rk.value }));
    ok(s0.mob && s0.q === 3 && s0.rf === 1 && !s0.drop && s0.rk > 0, 'a phone starts on Ultra with the floor reflection on and drawn', s0);
    const r = await p.evaluate(() => {
      const o = {};
      __feed(60, 20, 1e5); o.fast = __ever;
      __feed(46, 20, 2e5); o.justOk = __ever;
      let t = __feed(30, 5.5, 3e5); o.five = __ever;
      __feed(30, 1.5, t, true); o.trying = rfDrop && rfChk > 0;
      /* a few dips: 2 slow seconds in every 5 */
      t = 4e5; for (let k = 0; k < 6; k++) { t = __feed(30, 2, t, k > 0); t = __feed(60, 3, t, true); } o.dips = __ever;
      /* a long gap starts the count again: 5 slow seconds, 3 s with no frames, 3 slow seconds */
      t = __feed(30, 5.2, 5e5); t = __feed(30, 3.2, t + 3000, true); o.gap = __ever;
      return o;
    });
    ok(!r.fast, 'a phone that keeps up at 60 keeps its reflection', r);
    ok(!r.justOk, 'so does one at 46', r);
    ok(!r.five && r.trying, 'one at 30 keeps it for 5 seconds, then tries without it', r);
    ok(!r.dips, 'a few dips (2 slow seconds in every 5) do not switch it off', r);
    ok(!r.gap, 'a long gap (a hidden page, a hitch) starts the count again', r);
    const tr = await p.evaluate(() => {
      const o = {};
      __clear(); let t = __try(30, 30, 1e6); o.lowPower = { drop: rfDrop, own: rfOwn, note: __note() };
      window.__ever = false; __feed(30, 12, t, true); o.lowPowerLater = __ever;
      __clear(); __try(30, 32, 2e6); o.little = { drop: rfDrop, own: rfOwn };
      /* slow seconds mixed with fast ones (30, 30, 30, 60...), the same with or without the reflection: not better, so back on */
      __clear(); t = 25e5; for (let k = 0; k < 5; k++) { t = __feed(30, 3, t, k > 0); t = __feed(60, 1, t, true); } o.mixed = { ever: __ever, drop: rfDrop, own: rfOwn, note: __note() };
      /* the same mix, but the slow seconds rise to 36 without the reflection: better */
      __clear(); t = __feed(30, 3, 27e5); t = __feed(60, 1, t, true); t = __feed(30, 3, t, true); t = __feed(60, 1, t, true); o.mixStart = rfDrop && rfChk > 0;
      for (let k = 0; k < 3; k++) { t = __feed(36, 3, t, true); t = __feed(60, 1, t, true); } o.mixedBetter = { drop: rfDrop, chk: rfChk };
      __clear(); __try(30, 34, 3e6); o.better = { drop: rfDrop, chk: rfChk, note: __note() };
      /* a try cut short by a long gap or by leaving the ride: back on, and tried again later */
      t = __feed(30, 7, 4e6); t = __feed(30, 1, t + 3000, true); o.gapTry = { drop: rfDrop, own: rfOwn };
      t = __feed(30, 7, t, true); o.again = rfDrop && rfChk > 0;
      t = __feed(30, 7, 5e6); rfRest(); o.left = { drop: rfDrop, own: rfOwn, chk: rfChk };
      return o;
    });
    ok(!tr.lowPower.drop && tr.lowPower.own && !tr.lowPower.note, 'held at 30 by the system (Low Power Mode): no better without it, so it comes back, quietly', tr);
    ok(!tr.lowPowerLater, 'and it is not tried again this visit', tr);
    ok(!tr.little.drop, 'a gain of 2 frames is not enough', tr);
    ok(tr.mixed.ever && !tr.mixed.drop && tr.mixed.own && !tr.mixed.note, 'slow seconds mixed with fast ones that stay the same: back on, quietly', tr);
    ok(tr.mixStart && tr.mixedBetter.drop && !tr.mixedBetter.chk, 'the same mix with its slow seconds up from 30 to 36: it stays off', tr);
    ok(tr.better.drop && !tr.better.chk && tr.better.note, 'from 30 to 34 is: it stays off, with a note', tr);
    ok(!tr.gapTry.drop && !tr.gapTry.own && tr.again, 'a try cut short by a long gap gives it back, and tries again later', tr);
    ok(!tr.left.drop && !tr.left.own && !tr.left.chk, 'so does leaving the ride during a try', tr);
    /* switched off: a note, no reflection drawn, the saved setting untouched; an open Settings panel follows */
    await p.evaluate(() => { __clear(); showSet(true); __try(30, 50, 6e6); });
    await sleep(400);
    const d = await p.evaluate(() => {
      const g = document.querySelector('#stg [aria-label="Floor reflections"]'), on = g && [...g.children].find((x) => x.classList.contains('on'));
      return { drop: rfDrop, rf: GFX.rf, rk: LK.rk.value, note: __note(), saved: JSON.parse(localStorage.getItem('gr-gfx') || '{}').rf, open: on && on.textContent };
    });
    ok(d.drop && d.rk === 0, 'switched off: the floor shows no reflection', d);
    ok(d.note, 'a note says so', d);
    ok(d.rf === 1 && d.saved !== 0, 'the saved setting still says On', d);
    ok(d.open === 'Off', 'Settings, already open, shows it Off at once', d);
    await p.evaluate(() => showSet(false));
    /* Settings shows it off, says why, and On brings it back for good */
    await p.evaluate(() => showSet(true));
    const st = await p.evaluate(() => {
      const g = document.querySelector('#stg [aria-label="Floor reflections"]'), on = g && [...g.children].find((x) => x.classList.contains('on'));
      return { row: !!g, on: on && on.textContent, why: (g && g.parentNode.nextSibling && g.parentNode.nextSibling.textContent) || '' };
    });
    ok(st.row && st.on === 'Off' && /Switched off because the game was running slowly/.test(st.why), 'Settings shows Floor reflections Off and why', st);
    await p.evaluate(() => [...document.querySelector('#stg [aria-label="Floor reflections"]').children].find((x) => x.textContent === 'On').click());
    await p.evaluate(() => showSet(false));
    await sleep(500);
    const back = await p.evaluate(() => { const o = { drop: rfDrop, own: rfOwn, rk: LK.rk.value, saved: JSON.parse(localStorage.getItem('gr-gfx') || '{}').rf }; rfRest(); window.__ever = false; __feed(20, 12, 8e6, true); o.after = __ever; return o; });
    ok(!back.drop && back.own && back.rk > 0 && back.saved === 1, 'choosing On brings the reflection back', back);
    ok(!back.after, 'and it stays on this visit, however slow', back);
    ok(!errs.length, 'no page errors', errs);
    await ctx.close();
  }

  console.log('== other settings and devices');
  {
    const { ctx, p, errs } = await open(b, { ...devices['iPhone 13'] });
    const r = await p.evaluate(() => {
      const o = {};
      GFX.q = 4; __feed(25, 12, 1e5); o.auto = __ever; GFX.q = 3;
      GFX.rf = 0; __feed(25, 12, 2e5); o.rfOff = __ever; GFX.rf = 1;
      GFX.cap = 30; __feed(25, 12, 3e5); o.cap30ok = __ever; __try(20, 28, 4e5); o.cap30slow = rfDrop && !rfChk;
      GFX.cap = 120; __feed(80, 12, 5e5); o.cap120 = __ever; GFX.cap = 0;
      __try(25, 40, 6e5); o.iphone = rfDrop && !rfChk;
      /* a graphics change during a try (here the glow) gives the try up: back on, and it can try again later */
      let t = __feed(25, 7, 65e4); o.chkStart = rfDrop && rfChk > 0;
      showSet(true); [...document.querySelector('#stg [aria-label="Glow"]').children].find((x) => !x.classList.contains('on')).click(); showSet(false);
      o.chgUndo = { drop: rfDrop, chk: rfChk, own: rfOwn };
      GFX.bl = 2; applyGfx();
      /* and Auto chosen some other way during a try: given up at the next second */
      t = __feed(25, 7, 66e4); GFX.q = 4; t = __feed(25, 2, t, true); o.autoUndo = { drop: rfDrop, chk: rfChk }; GFX.q = 3;
      /* tapping On when it was never switched off changes nothing */
      __feed(60, 2, 7e5); showSet(true); [...document.querySelector('#stg [aria-label="Floor reflections"]').children].find((x) => x.textContent === 'On').click(); showSet(false);
      o.tapOn = rfOwn;
      return o;
    });
    ok(!r.auto, 'Auto quality is left to its own way down', r);
    ok(!r.rfOff, 'nothing happens with reflections already off', r);
    ok(!r.cap30ok && r.cap30slow, 'a 30 fps cap: 25 is fine, 20 is slow', r);
    ok(!r.cap120, 'a 120 fps cap at 80 is fine', r);
    ok(r.iphone, 'an iPhone at 25 that is better without it loses it too', r);
    ok(!r.tapOn, 'tapping On when it was never switched off does not stop the watch', r);
    ok(r.chkStart && !r.chgUndo.drop && !r.chgUndo.chk && !r.chgUndo.own, 'a graphics change during the try gives it up (the reflection back, not for good)', r);
    ok(!r.autoUndo.drop && !r.autoUndo.chk, 'so does Auto quality chosen during the try', r);
    ok(!errs.length, 'no page errors', errs);
    await ctx.close();
  }
  {
    const { ctx, p, errs } = await open(b, { viewport: { width: 1280, height: 720 } });
    const r = await p.evaluate(() => { __try(20, 50, 1e5); return { mob: IS_MOBILE, drop: __ever }; });
    ok(!r.mob && !r.drop, 'a computer keeps its reflection, however slow', r);
    ok(!errs.length, 'no page errors', errs);
    await ctx.close();
  }
  await b.close();
  console.log(fails ? 'FAILED ' + fails : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('CRASH', e); process.exit(1); });

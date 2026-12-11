/* Fullscreen (2.71.9): a computer has a round Fullscreen button beside the sound button on the main menu, and a Fullscreen row in
   Settings (phones had the row already). From 2.71.11 phones get the button too where their browser allows fullscreen (Android; an
   iPhone's does not, and its menu stays as it was), with the footer laid out for phones held upright and sideways. In Chrome and Edge the game keeps Esc as its pause key in fullscreen
   (keyboard lock, here a stand-in that records its calls); where Esc leaves fullscreen at once, leaving it while riding opens the pause
   menu as Esc would, but not when the game left it itself (the Settings row) or on a phone. A browser that says no gets a note; a page
   where fullscreen is not allowed shows neither the button nor the row. Runs on the game file, no server needed:
     node test/fullscreen.cjs [path to grid-runner.html] */
const { chromium, devices } = require('playwright');
const fs = require('fs');
const path = require('path');
const THREE = fs.readFileSync(path.join(__dirname, '..', 'public', 'vendor', 'three.min.js'), 'utf8');
const FILE = process.argv[2] || path.join(__dirname, '..', 'game', 'grid-runner.html');
/* the game's own font (Orbitron, as the live site serves it), so the connection status is as wide as players see it */
const FONT = (w) => fs.readFileSync(path.join(__dirname, '..', 'public', 'fonts', 'orbitron-' + w + '.woff2'));
const ORB = [500, 800].map((w) => `@font-face{font-family:Orbitron;font-style:normal;font-weight:${w};src:url(https://fonts.gstatic.com/o${w}.woff2) format("woff2")}`).join('');
let fails = 0;
const ok = (c, m, x) => { console.log((c ? 'ok   ' : 'FAIL ') + m + (!c && x !== undefined ? ' ' + JSON.stringify(x) : '')); if (!c) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function open(b, dev, init) {
  const ctx = await b.newContext(dev);
  await ctx.addInitScript(() => {
    try { localStorage.setItem('gr-name', 'Widescreen'); localStorage.setItem('gr-vinfo-x', '3'); } catch (e) {}
    /* keyboard lock's stand-in: records lock and unlock */
    window.__kl = [];
    const kb = { lock: (k) => { __kl.push('lock:' + (k || []).join()); return Promise.resolve(); }, unlock: () => { __kl.push('unlock'); } };
    Object.defineProperty(Navigator.prototype, 'keyboard', { configurable: true, get: () => kb });
  });
  if (init) await ctx.addInitScript(init);
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.route('**/three.min.js', (r) => r.fulfill({ contentType: 'application/javascript', body: THREE }));
  await p.route('**/fonts.googleapis.com/**', (r) => r.fulfill({ contentType: 'text/css', body: ORB }));
  await p.route('**/fonts.gstatic.com/**', (r) => r.fulfill({ contentType: 'font/woff2', headers: { 'access-control-allow-origin': '*' }, body: FONT(r.request().url().includes('o800') ? 800 : 500) }));
  await p.goto('file://' + FILE);
  await sleep(1200);
  await p.evaluate(() => document.fonts.ready);
  await p.evaluate(() => {
    for (const id of ['wnp', 'rwd', 'wn']) { const e = document.getElementById(id); if (e) e.style.display = 'none'; }
    window.__clear = () => { $('pk').style.opacity = 0; $('pk').textContent = ''; window.__bn = []; };
    window.__clear();
    /* every note the game shows, as another note (a first visit's "Exclusive unlocked") can cover one on screen */
    /* the status's words as drawn on screen (its box can be narrower than its text, which then runs out of it) */
    window.__words = () => {
      const out = [], w = document.createTreeWalker($('mst'), NodeFilter.SHOW_TEXT);
      for (let n; (n = w.nextNode()); ) {
        const r = document.createRange();
        r.selectNodeContents(n);
        out.push(...[...r.getClientRects()].filter((x) => x.width > 0));
      }
      return out;
    };
    const bn = banner;
    window.banner = (t, ms) => { __bn.push(t); bn(t, ms); };
  });
  return { ctx, p, errs };
}
const st = (p) => p.evaluate(() => {
  const b = $('fsm'), g = document.querySelector('#stg [aria-label="Fullscreen"]'), on = g && g.querySelector('[aria-pressed="true"]');
  return { fs: !!document.fullscreenElement, cls: b.classList.contains('on'), label: b.getAttribute('aria-label'), title: b.title, row: g ? on && on.textContent : null, kl: __kl.join(' '), menu: typeof menuOpen === 'boolean' && menuOpen, run };
});
const until = (p, f, a) => p.waitForFunction(f, a, { timeout: 4000 }).then(() => true, () => false);
const rowBtn = (p, t) => p.locator('#stg [aria-label="Fullscreen"] button', { hasText: new RegExp('^' + t + '$') });
async function ride(p) {
  await p.evaluate(() => document.getElementById('go').click());
  return until(p, () => run && P.alive);
}

(async () => {
  const b = await chromium.launch({ args: ['--mute-audio', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

  console.log('== a computer');
  {
    const { ctx, p, errs } = await open(b, { viewport: { width: 1280, height: 800 } });
    const r = await p.evaluate(() => {
      const e = $('fsm'), m = $('mutm'), s = $('mside'), a = e.getBoundingClientRect(), c = m.getBoundingClientRect(), d = s.getBoundingClientRect();
      return { ok: FS_OK, mob: IS_MOBILE, shown: !e.hidden && getComputedStyle(e).display !== 'none', w: Math.round(a.width), h: Math.round(a.height), left: a.right <= c.left, row: Math.abs(a.top - c.top) < 2, inSide: a.left >= d.left && c.right <= d.right, foot: $('mfoot').contains(e), svg: !!e.querySelector('svg .fi') && getComputedStyle(e.querySelector('.fo')).display === 'none' };
    });
    ok(r.ok && !r.mob && r.shown, 'the Fullscreen button shows on the main menu', r);
    ok(r.w >= 40 && r.h >= 40 && r.left && r.row && r.inSide && r.foot, 'it is round button sized and sits just before the sound button, in the sidebar', r);
    ok(r.svg, 'it shows the "make bigger" corners while not in fullscreen', r);
    /* the live site's connection status beside the buttons: a long one ("Offline, solo ride only") puts the two buttons under it,
       together, never past the sidebar's edge (it hides what sticks out) */
    /* a sidebar as full as the live site's (Friends, Discord, Report a bug) */
    await p.evaluate(() => {
      $('frm').style.display = '';
      $('dcm').hidden = false;
      const f = document.createElement('button');
      f.id = 'fbmb';
      f.textContent = 'Report a bug';
      $('mfoot').before(f);
    });
    /* a big window, a laptop's short one, a window snapped to half a small screen, a short one, and narrow ones (where the sidebar
       becomes a top row beside the title) */
    for (const [w, h] of [[1280, 800], [1366, 657], [1000, 600], [960, 1000], [700, 500], [800, 900], [440, 900], [1024, 400], [720, 500], [640, 400]]) {
      await p.setViewportSize({ width: w, height: h });
      await sleep(150);
      const lay = await p.evaluate(() => {
        const el = $('mst'), sd = $('mside'), out = [];
        const over = (a, b) => a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
        for (const st of ['online', 'connecting', 'reconnecting', 'offline', 'full', 'busy']) {
          window.GR_NET = { state: st };
          el.textContent = '';
          el.append(netBadge(true), pingEl(42, true));
          el.style.display = 'flex';
          const s = sd.getBoundingClientRect(), edge = getComputedStyle(sd).display === 'contents' ? innerWidth : s.right - parseFloat(getComputedStyle(sd).borderRightWidth);
          const f = $('fsm').getBoundingClientRect(), m = $('mutm').getBoundingClientRect(), t = el.getBoundingClientRect();
          /* nothing drawn over the version box below, nor the status over the title's words */
          const v = $('ver').getBoundingClientRect(), rg = document.createRange();
          rg.selectNodeContents(document.querySelector('#mbrand h1'));
          const words = [...rg.getClientRects()];
          const o = { st, inside: f.left >= 0 && m.right <= edge + 0.5, together: Math.abs(f.top - m.top) < 1 && f.right <= m.left, clear: !over(t, f) && !over(t, m) && !__words().some((r) => over(r, f) || over(r, m)), ver: !over(f, v) && !over(m, v) && !over(t, v), title: !words.some((r) => over(r, t)) };
          if (!(o.inside && o.together && o.clear && o.ver && o.title)) out.push(Object.assign(o, { mst: [t.left, t.right, t.top, t.bottom].map(Math.round), fsm: [f.left, f.top].map(Math.round), mut: [m.right, m.top].map(Math.round), edge: Math.round(edge) }));
        }
        el.textContent = '';
        el.style.display = '';
        delete window.GR_NET;
        return out;
      });
      ok(!lay.length, w + 'x' + h + ': every connection status leaves both buttons whole, side by side, clear of the text, the title and the version box', lay);
    }
    await p.setViewportSize({ width: 1280, height: 800 });
    await sleep(150);
    let s = await st(p);
    ok(!s.fs && s.label === 'Fullscreen' && s.title === 'Fullscreen' && !s.cls, 'it is named Fullscreen', s);

    /* the browser says no */
    await p.evaluate(() => { window.__rf = Element.prototype.requestFullscreen; Element.prototype.requestFullscreen = () => Promise.reject(new TypeError('Permissions check failed')); });
    await p.click('#fsm');
    await sleep(200);
    const no = await p.evaluate(() => ({ t: __bn.join(' | '), fs: !!document.fullscreenElement, label: $('fsm').getAttribute('aria-label') }));
    ok(/did not allow fullscreen\. F11 works too\./.test(no.t) && !no.fs && no.label === 'Fullscreen', 'a browser that says no: a note naming F11, and the button stays as it was', no);
    await p.evaluate(() => { Element.prototype.requestFullscreen = __rf; __clear(); });

    /* the button */
    await p.click('#fsm');
    ok(await until(p, () => !!document.fullscreenElement), 'clicking it starts fullscreen');
    await sleep(100);
    s = await st(p);
    ok(s.cls && s.label === 'Leave fullscreen' && s.title === 'Leave fullscreen', 'the button then offers to leave fullscreen', s);
    ok(await p.evaluate(() => getComputedStyle($('fsm').querySelector('.fo')).display !== 'none' && getComputedStyle($('fsm').querySelector('.fi')).display === 'none'), 'and shows the "make smaller" corners');
    ok(s.kl === 'lock:Escape', 'Esc stays the game\'s key in fullscreen (keyboard lock asked for Escape only)', s);
    ok(!(await p.evaluate(() => __bn.some((t) => /fullscreen/i.test(t)))), 'no note when fullscreen works');
    await p.click('#fsm');
    ok(await until(p, () => !document.fullscreenElement), 'clicking it again leaves fullscreen');
    await sleep(100);
    s = await st(p);
    ok(!s.cls && s.label === 'Fullscreen' && s.kl === 'lock:Escape unlock' && !s.menu, 'the button is back, the keyboard is let go, no pause menu on the main menu', s);

    /* Settings */
    await p.click('#stgm');
    await sleep(150);
    s = await st(p);
    ok(s.row === 'Off', 'Settings has a Fullscreen row on a computer, showing Off', s);
    await rowBtn(p, 'On').click();
    ok(await until(p, () => !!document.fullscreenElement), 'its On starts fullscreen');
    await sleep(150);
    s = await st(p);
    ok(s.row === 'On' && s.cls, 'the open Settings panel and the menu button both show it', s);
    await rowBtn(p, 'Off').click();
    ok(await until(p, () => !document.fullscreenElement), 'its Off leaves fullscreen');
    await sleep(150);
    s = await st(p);
    ok(s.row === 'Off' && !s.cls && s.label === 'Fullscreen', 'and both show that', s);
    /* typing in a box in Settings is not wiped by a redraw when fullscreen starts or ends (a redraw would remove this box) */
    const typed = await p.evaluate(async () => {
      const i = document.createElement('input');
      $('stg').append(i);
      i.focus();
      i.value = 'half typed';
      await document.documentElement.requestFullscreen();
      await new Promise((r) => setTimeout(r, 150));
      await document.exitFullscreen();
      await new Promise((r) => setTimeout(r, 150));
      const o = { there: i.isConnected, focus: document.activeElement === i, v: i.value };
      i.remove();
      return o;
    });
    ok(typed.there && typed.focus && typed.v === 'half typed', 'typing in Settings is not interrupted by a redraw', typed);
    /* a slider just dragged keeps the focus, and the row still follows fullscreen ending (it was left showing On) */
    const sl = await p.evaluate(async () => {
      const r = document.querySelector('#stg input[type="range"]');
      if (!r) return 'no slider';
      await document.documentElement.requestFullscreen();
      await new Promise((w) => setTimeout(w, 150));
      r.focus();
      await document.exitFullscreen();
      await new Promise((w) => setTimeout(w, 150));
      const g = document.querySelector('#stg [aria-label="Fullscreen"] [aria-pressed="true"]');
      return { row: g && g.textContent, on: g && g.classList.contains('on'), focus: document.activeElement === r };
    });
    ok(sl.row === 'Off' && sl.on && sl.focus, 'with a Settings slider in use, the row still shows fullscreen ending and the slider keeps the focus', sl);
    await p.click('#stg .stgxt');
    /* a held Esc closes one panel, not the one under it as well (Chrome sends the repeats of a held Esc in fullscreen) */
    await p.evaluate(() => { showG(true); prgShow(true, 'prog'); });
    await sleep(200);
    const two = await p.evaluate(() => [$('prg').style.display, $('glb').style.display]);
    await p.keyboard.down('Escape');
    for (let i = 0; i < 6; i++) { await sleep(40); await p.keyboard.down('Escape'); }
    await p.keyboard.up('Escape');
    await sleep(150);
    const left = await p.evaluate(() => [$('prg').style.display, $('glb').style.display]);
    ok(two[0] === 'block' && two[1] === 'block' && left[0] !== 'block' && left[1] === 'block', 'a held Esc closes Progress, and not the leaderboard under it too', { two, left });
    await p.evaluate(() => showG(false));

    /* riding */
    ok(await ride(p), 'a ride starts');
    await p.click('#stgb');
    await sleep(150);
    await rowBtn(p, 'On').click();
    ok(await until(p, () => !!document.fullscreenElement), 'fullscreen from Settings while riding');
    await p.click('#stg .stgxt');
    await sleep(100);
    s = await st(p);
    ok(s.run && !s.menu && s.fs, 'riding in fullscreen, no menu open', s);
    /* Firefox and Safari: Esc leaves fullscreen without reaching the page; the game sees fullscreen end by itself */
    await p.evaluate(() => document.exitFullscreen());
    ok(await until(p, () => !document.fullscreenElement), 'fullscreen ends (as Esc does in Firefox)');
    ok(await until(p, () => menuOpen), 'leaving fullscreen while riding opens the pause menu, as Esc would');
    s = await st(p);
    ok(s.kl.endsWith('unlock'), 'and lets the keyboard go', s);
    /* the game leaving fullscreen itself (Settings, Off) does not pause */
    await p.evaluate(() => closeMenu());
    ok(await until(p, () => !menuOpen && run), 'back to riding');
    await p.click('#stgb');
    await sleep(150);
    await rowBtn(p, 'On').click();
    ok(await until(p, () => !!document.fullscreenElement), 'fullscreen again from Settings');
    await sleep(100);
    await rowBtn(p, 'Off').click();
    ok(await until(p, () => !document.fullscreenElement), 'Settings, Off leaves it');
    await sleep(300);
    s = await st(p);
    ok(!s.menu && s.run, 'leaving it from Settings does not open the pause menu', s);
    await p.click('#stg .stgxt');
    /* a pause menu already open stays the only one */
    await p.click('#stgb');
    await sleep(100);
    await rowBtn(p, 'On').click();
    ok(await until(p, () => !!document.fullscreenElement), 'fullscreen once more');
    await p.click('#stg .stgxt');
    await p.evaluate(() => openMenu());
    const m0 = await p.evaluate(() => ({ menu: menuOpen, paused }));
    await p.evaluate(() => document.exitFullscreen());
    await until(p, () => !document.fullscreenElement);
    await sleep(200);
    const m1 = await p.evaluate(() => ({ menu: menuOpen, paused }));
    ok(m0.menu && m1.menu && m0.paused === m1.paused, 'with the pause menu already open, leaving fullscreen leaves it as it is', [m0, m1]);

    /* Chrome and Edge, Esc kept for the game (the test browser passes Esc on in fullscreen the same way): the pause menu closes when a
       short press is let go, and holding Esc to leave fullscreen keeps the ride stopped */
    const E = () => p.evaluate(() => ({ menu: menuOpen, paused, fs: !!document.fullscreenElement, x: Math.round(P.p.x * 10), z: Math.round(P.p.z * 10), alive: P.alive }));
    await p.evaluate(() => closeMenu());
    ok(await until(p, () => !menuOpen && run && P.alive), 'riding again');
    await p.evaluate(() => fsSet(true));
    ok(await until(p, () => !!document.fullscreenElement && fsLk), 'fullscreen, with Esc kept for the game');
    await p.keyboard.press('Escape');
    let e1 = await E();
    ok(e1.menu && e1.paused && e1.fs, 'Esc in fullscreen pauses the ride (no other riders: it stops)', e1);
    await p.keyboard.down('Escape');
    await sleep(60);
    let e2 = await E();
    ok(e2.menu && e2.paused, 'pressing Esc again does not unpause while the key is down', e2);
    for (let i = 0; i < 25; i++) { await sleep(40); await p.keyboard.down('Escape'); }
    e2 = await E();
    ok(e2.menu && e2.paused && e2.fs && e2.x === e1.x && e2.z === e1.z, 'held for a second: still paused, the bike has not moved', [e1, e2]);
    await p.evaluate(() => document.exitFullscreen()); /* the browser leaves fullscreen after the hold */
    await until(p, () => !document.fullscreenElement);
    await p.keyboard.up('Escape');
    await sleep(200);
    e2 = await E();
    ok(e2.menu && e2.paused && !e2.fs && e2.alive && e2.x === e1.x && e2.z === e1.z, 'when fullscreen ends and Esc is let go, the menu is open and the ride still stopped', [e1, e2]);
    await p.evaluate(() => fsSet(true));
    ok(await until(p, () => !!document.fullscreenElement && fsLk), 'fullscreen again, from the pause menu');
    await p.keyboard.down('Escape');
    await sleep(100);
    e2 = await E();
    ok(e2.menu && e2.paused, 'a short press: nothing yet while the key is down', e2);
    await p.keyboard.up('Escape');
    ok(await until(p, () => !menuOpen && !paused && run), 'and the menu closes when it is let go, the ride goes on');
    await p.keyboard.press('Escape');
    ok(await until(p, () => menuOpen && paused), 'Esc pauses again');
    await p.keyboard.down('Escape');
    await sleep(1100);
    await p.keyboard.up('Escape');
    await sleep(150);
    e2 = await E();
    ok(e2.menu && e2.paused && e2.fs, 'a long press the browser did not act on (let go after a second) leaves the menu open', e2);
    await p.evaluate(() => padKey('Escape'));
    ok(await until(p, () => !menuOpen && !paused), "a controller's Menu button still closes it at once (it sends no held key)");
    /* Esc to resume and a turn straight after, before Esc is let go: the turn counts */
    await p.keyboard.press('Escape');
    ok(await until(p, () => menuOpen && paused), 'paused once more');
    const lt0 = await p.evaluate(() => P.lt);
    await p.keyboard.down('Escape');
    await sleep(50);
    await p.keyboard.down('ArrowLeft');
    await sleep(50);
    await p.keyboard.up('Escape');
    await p.keyboard.up('ArrowLeft');
    await sleep(150);
    const tn = await p.evaluate((a) => ({ menu: menuOpen, paused, turned: P.lt !== a }), lt0);
    ok(!tn.menu && !tn.paused && tn.turned, 'Esc and a turn key pressed together: the ride goes on and the bike turns', tn);
    await p.evaluate(() => fsSet(false));
    await until(p, () => !document.fullscreenElement);
    ok(!errs.length, 'no page errors', errs);
    await ctx.close();
  }

  console.log('== a phone');
  {
    const { ctx, p, errs } = await open(b, { ...devices['Pixel 7'] });
    const r = await p.evaluate(() => ({ mob: IS_MOBILE, ok: FS_OK, shown: !$('fsm').hidden && getComputedStyle($('fsm')).display !== 'none', fsb: $('ov').classList.contains('fsb') }));
    ok(r.mob && r.ok && r.shown && r.fsb, 'an Android phone gets the Fullscreen button on the menu', r);
    await p.tap('#fsm');
    ok(await until(p, () => !!document.fullscreenElement), 'a tap on it starts fullscreen');
    await sleep(150);
    let s = await st(p);
    ok(s.cls && s.label === 'Leave fullscreen' && s.kl === '', 'it shows Leave fullscreen, and a phone asks for no keyboard lock', s);
    await p.tap('#fsm');
    ok(await until(p, () => !document.fullscreenElement), 'another tap leaves it');
    await sleep(150);
    s = await st(p);
    ok(!s.cls && s.label === 'Fullscreen' && !s.menu, 'it shows Fullscreen again, and the menu is still the main menu', s);
    /* phones held upright and sideways, with a sidebar as full as the live site's and every connection status */
    await p.evaluate(() => {
      $('frm').style.display = '';
      $('dcm').hidden = false;
      const f = document.createElement('button');
      f.id = 'fbmb';
      f.textContent = 'Report a bug';
      $('mfoot').before(f);
    });
    for (const [w, h] of [[320, 568], [360, 640], [390, 844], [412, 915], [768, 1024], [568, 320], [640, 360], [720, 360], [780, 360], [851, 393], [915, 412], [1280, 712], [1080, 740]]) {
      await p.setViewportSize({ width: w, height: h });
      await sleep(150);
      const lay = await p.evaluate(() => {
        const el = $('mst'), out = [];
        const R = (e) => e.getBoundingClientRect();
        const over = (a, c) => a.left < c.right - 1 && a.right > c.left + 1 && a.top < c.bottom - 1 && a.bottom > c.top + 1;
        for (const st of ['online', 'connecting', 'reconnecting', 'offline', 'full', 'busy']) {
          window.GR_NET = { state: st };
          el.textContent = '';
          el.append(netBadge(true), pingEl(42, true));
          el.style.display = 'flex';
          const f = R($('fsm')), m = R($('mutm')), t = R(el), bug = R($('fbmb')), rg = document.createRange(), said = __words();
          rg.selectNodeContents(document.querySelector('#mbrand h1'));
          const words = [...rg.getClientRects()];
          /* the smallest phone held sideways (320 px tall) has no room for the two longest notes (Arena is full, Too many connections),
             both rare and passing: there the buttons may sit partly below, a scroll of the sidebar away, but still clear of everything */
          const tight = innerHeight <= 320 && (st === 'full' || st === 'busy');
          /* a phone held upright: the buttons on top and the status under them, so the title keeps its line (one line from 390 px wide) */
          const up = innerWidth <= 600 && innerHeight >= 521,
            lines = new Set([...rg.getClientRects()].map((r) => Math.round(r.top))).size;
          const o = { st, stack: !up || (f.bottom <= t.top + 1 && t.right <= m.right + 1), title1: !(up && innerWidth >= 390 && st === 'online') || lines === 1, seen: f.left >= 0 && m.right <= innerWidth && f.top >= 0 && (tight || m.bottom <= innerHeight), together: Math.abs(f.top - m.top) < 1 && f.right <= m.left, clear: !over(t, f) && !over(t, m) && !said.some((r) => over(r, f) || over(r, m)) && !over(bug, f) && !over(bug, m) && !words.some((r) => over(r, t) || over(r, f) || over(r, m)) };
          if (!(o.seen && o.together && o.clear && o.stack && o.title1)) out.push(Object.assign(o, { mst: [t.left, t.top, t.right, t.bottom].map(Math.round), fsm: [f.left, f.top].map(Math.round), mut: [m.right, m.bottom].map(Math.round), bug: [bug.top, bug.bottom].map(Math.round) }));
        }
        el.textContent = '';
        el.style.display = '';
        delete window.GR_NET;
        return out;
      });
      ok(!lay.length, w + 'x' + h + ': both buttons on screen, side by side, clear of the status, Report a bug and the title, with every connection status' + (w <= 600 && h >= 521 ? ' (upright: buttons above the status, the title on its line)' : ''), lay);
    }
    await p.setViewportSize(devices['Pixel 7'].viewport);
    await sleep(150);
    await p.evaluate(() => $('stgm').click());
    await sleep(150);
    s = await st(p);
    ok(s.row === 'Off', 'a phone keeps its Fullscreen row in Settings', s);
    await rowBtn(p, 'On').tap();
    ok(await until(p, () => !!document.fullscreenElement), 'its On starts fullscreen');
    await sleep(150);
    s = await st(p);
    ok(s.row === 'On' && !/lock:/.test(s.kl), 'the row shows On, and a phone asks for no keyboard lock', s);
    await rowBtn(p, 'Off').tap();
    ok(await until(p, () => !document.fullscreenElement), 'its Off leaves it');
    await p.evaluate(() => showSet(false));
    ok(await ride(p), 'a ride starts');
    await p.evaluate(() => document.documentElement.requestFullscreen());
    await until(p, () => !!document.fullscreenElement);
    await p.evaluate(() => document.exitFullscreen());
    await until(p, () => !document.fullscreenElement);
    await sleep(300);
    s = await st(p);
    ok(!s.menu && s.run, 'on a phone, leaving fullscreen while riding does not pause (as before)', s);
    ok(!errs.length, 'no page errors', errs);
    await ctx.close();
  }

  console.log('== an iPhone (its browser allows no fullscreen for pages)');
  {
    const { ctx, p, errs } = await open(b, { ...devices['iPhone 13'] }, () => {
      Object.defineProperty(Document.prototype, 'fullscreenEnabled', { configurable: true, get: () => false });
      Object.defineProperty(Document.prototype, 'webkitFullscreenEnabled', { configurable: true, get: () => false });
    });
    const r = await p.evaluate(() => ({ mob: IS_MOBILE, ok: FS_OK, hidden: $('fsm').hidden, disp: getComputedStyle($('fsm')).display, fsb: $('ov').classList.contains('fsb') }));
    ok(r.mob && !r.ok && r.hidden && r.disp === 'none' && !r.fsb, 'no Fullscreen button, and its footer is laid out as before (no room made for one)', r);
    const mu = await p.evaluate(() => { const m = $('mutm').getBoundingClientRect(), f = $('mfoot').getBoundingClientRect(); return Math.round(f.right - m.right); });
    ok(mu <= 1, 'the sound button keeps its place at the right', mu);
    await p.evaluate(() => $('stgm').click());
    await sleep(150);
    const s = await st(p);
    ok(s.row === null, 'and no Fullscreen row in Settings (as before)', s);
    ok(!errs.length, 'no page errors', errs);
    await ctx.close();
  }

  console.log('== fullscreen not allowed (a page in a frame without it)');
  {
    const { ctx, p, errs } = await open(b, { viewport: { width: 1280, height: 800 } }, () => {
      Object.defineProperty(Document.prototype, 'fullscreenEnabled', { configurable: true, get: () => false });
      Object.defineProperty(Document.prototype, 'webkitFullscreenEnabled', { configurable: true, get: () => false });
    });
    const r = await p.evaluate(() => ({ ok: FS_OK, hidden: $('fsm').hidden, disp: getComputedStyle($('fsm')).display }));
    ok(!r.ok && r.hidden && r.disp === 'none', 'no Fullscreen button', r);
    await p.click('#stgm');
    await sleep(150);
    const s = await st(p);
    ok(s.row === null, 'and no Fullscreen row in Settings', s);
    const mu = await p.evaluate(() => { const m = $('mutm').getBoundingClientRect(), f = $('mfoot').getBoundingClientRect(); return Math.round(f.right - m.right); });
    ok(mu <= 1, 'the sound button keeps its place at the right', mu);
    ok(!errs.length, 'no page errors', errs);
    await ctx.close();
  }

  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

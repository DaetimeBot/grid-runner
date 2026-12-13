/* The menu card box (2.51): the main menu's info cards (Level Rush, Double XP week, prime time, Discord, new rewards, tips...) share one box
   and show one at a time. Checks one card on top and the rest inert, a steady height, dots and arrows, a swipe, the slow turn and what stops
   it, urgent cards coming to the front, starting again from the top when the menu comes back, the short Discord text on small screens, and
   that Play is on the first screen on a computer and on phones.
   Needs Playwright and a dev server:  npx wrangler dev --port 8799 --var ACCT_OFF:1
   Run:  SITE=http://localhost:8799 node test/menu-feed.cjs   (screenshots go to the system temp folder) */
const { chromium } = require('playwright');
const SITE = process.env.SITE || 'http://localhost:8799', D = require('os').tmpdir() + '/';
let n = 0, f = 0;
const ok = (c, m, x) => { n++; if (!c) f++; console.log((c ? 'ok   ' : 'FAIL ') + m + (c || x === undefined ? '' : ' ' + JSON.stringify(x))); };
const w = (ms) => new Promise((r) => setTimeout(r, ms));
const state = () => {
  const L = fdList(), on = [...document.querySelectorAll('#mfeed > [data-fon]')];
  return {
    ids: FD.ids, cur: FD.i, on: on.map((e) => e.id), live: L.filter((e) => !e.inert).map((e) => e.id),
    op: L.map((e) => getComputedStyle(e).opacity), hs: L.map((e) => Math.round(e.getBoundingClientRect().height)),
    box: Math.round($('mfeed').getBoundingClientRect().height), dots: [...document.querySelectorAll('#mfeed .fdot')].map((d) => d.dataset.k),
    curDot: (document.querySelector('#mfeed .fdot[aria-current="true"]') || {}).dataset?.k || ''
  };
};
(async () => {
  const b = await chromium.launch();
  const errs = [];
  const open = async (vp, mob) => {
    const c = await b.newContext({ viewport: vp, isMobile: !!mob, hasTouch: !!mob });
    await c.addInitScript(() => { window.GR_NOEV = 1; localStorage.setItem('gr-name', 'Feed'); });
    const p = await c.newPage();
    p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(SITE + '/');
    await w(3500);
    return { c, p };
  };
  /* ---------- computer ---------- */
  {
    const { c, p } = await open({ width: 1280, height: 800 });
    const s = await p.evaluate(state);
    console.log(JSON.stringify(s));
    ok(s.ids.length >= 3 && s.on.length === 1 && s.live.length === 1 && s.on[0] === s.cur, 'one card on top, the others inert', s);
    ok(s.op.filter((o) => o === '1').length === 1, 'only the card on top can be seen', s.op);
    ok(new Set(s.hs).size === 1 && s.box > s.hs[0], 'every card is as tall as the tallest, and the box holds it and the dots', s);
    ok(s.dots.join() === s.ids.join() && s.curDot === s.cur, 'a dot for each card, the one on top marked', s);
    const fl = await p.evaluate(async () => {
      const o = {}, h0 = $('mfeed').getBoundingClientRect().height, i0 = FD.i;
      document.querySelector('#mfeed .fnx').click(); o.next = FD.i; o.nextOk = FD.ids.indexOf(o.next) === (FD.ids.indexOf(i0) + 1) % FD.ids.length;
      document.querySelector('#mfeed .fpv').click(); o.back = FD.i === i0;
      const last = FD.ids[FD.ids.length - 1];
      document.querySelector('#mfeed .fdot[data-k="' + last + '"]').click(); o.dot = FD.i === last;
      o.same = $('mfeed').getBoundingClientRect().height === h0;
      o.held = FD.hold > Date.now() + 20000;
      return o;
    });
    ok(fl.nextOk && fl.back && fl.dot, 'the arrows and the dots flip the cards', fl);
    ok(fl.same, 'flipping does not change the box height, so Play does not move', fl);
    ok(fl.held, 'flipping by hand stops the slow turn for a while', fl);
    /* the slow turn */
    const t = await p.evaluate(async () => { FD.hold = 0; FD.at = Date.now() - 10000; const a = FD.i; await new Promise((r) => setTimeout(r, 1300)); return { a, b: FD.i }; });
    ok(t.a !== t.b, 'after a while the next card comes up on its own', t);
    await p.mouse.move(640, (await p.evaluate(() => $('mfeed').getBoundingClientRect().top + 30)));
    const hv = await p.evaluate(async () => { FD.hold = 0; FD.at = Date.now() - 10000; const a = FD.i; await new Promise((r) => setTimeout(r, 1300)); return { a, b: FD.i }; });
    ok(hv.a === hv.b, 'not while the pointer is on the box', hv);
    await p.mouse.move(640, 780);
    /* a new reward comes to the front; the card on top hiding moves on */
    const ur = await p.evaluate(async () => {
      nwClear(); await new Promise((r) => setTimeout(r, 50));
      const low = FD.ids.filter((k) => k !== 'nwr').slice(-1)[0]; fdShow(low);
      nwAdd(['Flame glow']); nwUI(); await new Promise((r) => setTimeout(r, 50));
      const o = { jump: FD.i };
      nwClear(); nwUI(); await new Promise((r) => setTimeout(r, 50));
      o.after = FD.i; o.gone = !FD.ids.includes('nwr');
      return o;
    });
    ok(ur.jump === 'nwr', 'a new reward jumps to the front', ur);
    ok(ur.gone && ur.after && ur.after !== 'nwr', 'when the card on top goes away another one takes its place', ur);
    /* back on the menu after a ride: from the top */
    const top = await p.evaluate(async () => {
      fdShow(FD.ids[FD.ids.length - 1]);
      $('ov').style.display = 'none'; await new Promise((r) => setTimeout(r, 1200));
      $('ov').style.display = ''; await new Promise((r) => setTimeout(r, 1200));
      return { cur: FD.i, first: FD.ids[0] };
    });
    ok(top.cur === top.first, 'back on the menu it starts again from the most important card', top);
    const lay = await p.evaluate(() => {
      const g = $('go').getBoundingClientRect(), d = $('dlk');
      return { go: g.bottom, vh: innerHeight, dlk: d && !d.hidden ? d.innerText : '' };
    });
    ok(lay.go <= lay.vh, 'Play is on the first screen at 1280 x 800', lay);
    ok(!lay.dlk || (/Daetimeboy's Club/.test(lay.dlk) && /Grid Rider role/.test(lay.dlk)), 'the Discord card has its full text on a computer', lay.dlk);
    await p.evaluate(() => fdShow(FD.ids[0]));
    await p.screenshot({ path: D + 'menu-feed-computer.png' });
    await c.close();
  }
  /* ---------- phones ---------- */
  for (const vp of [{ width: 390, height: 844 }, { width: 360, height: 640 }, { width: 844, height: 390 }]) {
    const nm = vp.width + 'x' + vp.height;
    const { c, p } = await open(vp, true);
    const r = await p.evaluate(() => {
      const g = $('go').getBoundingClientRect(), nav = $('mnav').getBoundingClientRect(), side = getComputedStyle($('mside')).display !== 'contents';
      const d = $('dlk');
      return { go: Math.round(g.bottom), bar: side ? innerHeight : Math.round(nav.top), dlk: d && !d.hidden ? d.innerText : '', n: FD.ids.length, sw: document.documentElement.scrollWidth, iw: innerWidth };
    });
    ok(r.go <= r.bar, nm + ': Play is on the first screen, above the bottom bar', r);
    ok(!r.dlk || (/plus the Grid Rider role|pays \d/.test(r.dlk) && !/Daetimeboy's Club/.test(r.dlk)), nm + ': the Discord card has its short text', r.dlk);
    ok(r.sw <= r.iw, nm + ': nothing sticks out sideways', r);
    const tp = await p.evaluate(() => { const t = $('tip'), up = matchMedia('(max-width: 860px) and (min-height: 521px)').matches; return { up, inBox: t.parentElement === $('mfeed'), below: t.getBoundingClientRect().top > $('tgo').getBoundingClientRect().bottom, inert: t.inert, hidden: t.hidden }; });
    ok(tp.up ? !tp.inBox && tp.below && !tp.inert : tp.inBox, nm + (tp.up ? ': held upright, the tip is under the ride cards, not in the box' : ': held sideways, the tip stays in the box (hidden there)'), tp);
    /* a sideways swipe flips; an up or down one does not */
    const sw = await p.evaluate(() => {
      const f = $('mfeed'), q = f.getBoundingClientRect(), y = q.top + 40, ev = (t, x, yy) => f.dispatchEvent(new PointerEvent(t, { pointerType: 'touch', clientX: x, clientY: yy, bubbles: true }));
      const a = FD.i;
      ev('pointerdown', q.left + 250, y); ev('pointerup', q.left + 80, y);
      const b = FD.i;
      ev('pointerdown', q.left + 80, y); ev('pointerup', q.left + 250, y);
      const c = FD.i;
      ev('pointerdown', q.left + 100, y); ev('pointerup', q.left + 110, y + 120);
      return { a, b, c, d: FD.i, next: FD.ids[(FD.ids.indexOf(a) + 1) % FD.ids.length] };
    });
    ok(sw.b === sw.next && sw.c === sw.a && sw.d === sw.a, nm + ': swiping left shows the next card, right the one before, up or down nothing', sw);
    await p.evaluate(() => fdShow($('dlk') && !$('dlk').hidden ? 'dlk' : FD.ids[0]));
    await p.screenshot({ path: D + 'menu-feed-' + nm + '.png' });
    await c.close();
  }
  ok(errs.length === 0, 'no page errors', errs);
  await b.close();
  console.log(f ? 'FAILED ' + f : 'ALL OK ' + n);
  process.exit(f ? 1 : 0);
})();

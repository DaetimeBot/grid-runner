/* The Garage (2.50): the menu button, your bike on show, previews (locked items too) that only stick with Equip, new-reward marks, and
   leaving with Back or Escape. 2.52: dragging to look around, zooming, the bike filling the open part of the screen, the folding panel on
   phones, and color rows that do not overlap. Needs Playwright and a dev server: npx wrangler dev --port 8799 --var ACCT_OFF:1
   Run: SITE=http://localhost:8799 node test/garage.cjs */
const { chromium } = require('playwright');
const SITE = process.env.SITE || 'http://localhost:8799';
let n = 0, f = 0;
const ok = (c, m, x) => { n++; if (!c) f++; console.log((c ? 'ok   ' : 'FAIL ') + m + (c || x === undefined ? '' : ' ' + JSON.stringify(x))); };
const w = (ms) => new Promise((r) => setTimeout(r, ms));
/* in the page: the bike's box on screen, and the open part of the screen (beside the panel, or between the title and the panel) */
const VIEW = () => {
  const bx = new THREE.Box3().setFromObject(P.inner), xs = [], ys = [];
  for (const x of [bx.min.x, bx.max.x]) for (const y of [bx.min.y, bx.max.y]) for (const z of [bx.min.z, bx.max.z]) {
    const v = new THREE.Vector3(x, y, z).project(cam); xs.push(((v.x + 1) / 2) * innerWidth); ys.push(((1 - v.y) / 2) * innerHeight);
  }
  const pn = $('gar').querySelector('.gpan').getBoundingClientRect(), tp = $('gar').querySelector('.gtop').getBoundingClientRect(), side = pn.top < 2;
  return { bike: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].map(Math.round), open: side ? [0, 0, Math.round(pn.left), innerHeight] : [0, Math.round(tp.bottom), innerWidth, Math.round(pn.top)], W: innerWidth, H: innerHeight };
};
const inside = (v) => v.bike[0] >= v.open[0] - 2 && v.bike[2] <= v.open[2] + 2 && v.bike[1] >= v.open[1] - 2 && v.bike[3] <= v.open[3] + 2;
(async () => {
  const b = await chromium.launch();
  const errs = [];
  for (const [nm, vp] of [['computer', { width: 1280, height: 800 }], ['phone', { width: 390, height: 844 }]]) {
    const c = await b.newContext({ viewport: vp, isMobile: nm === 'phone', hasTouch: nm === 'phone' });
    const pg = await c.newPage();
    pg.on('pageerror', (e) => errs.push(e.message));
    await pg.addInitScript(() => (window.GR_NOEV = 1)); /* no event card popping up over the menu */
    await pg.goto(SITE + '/');
    await w(3000);
    /* a level 20 rider with one new reward waiting */
    await pg.evaluate(() => { PROG.xp = 0; for (let l = 1; l < 20; l++) PROG.xp += 120 + 30 * l; PROG.lv = lvOf(PROG.xp); PROG.gfx = 0; PROG.sty = 0; setCol(BASEPAL[0]); nwAdd(['Flame glow']); progUI(); });
    const nb = await pg.evaluate(() => ({ t: $('garm').innerText, nw: $('garm').classList.contains('nw'), ban: $('nwr').hidden ? '' : $('nwr').innerText }));
    ok(/Garage \([1-9]\d*\)/.test(nb.t) || (nm === 'phone' && nb.nw), nm + ': the Garage button counts new rewards', nb);
    ok(/Open the Garage/.test(nb.ban), nm + ': the new-reward banner opens the Garage', nb.ban);
    await pg.click('#garm');
    await w(800);
    const o = await pg.evaluate(() => ({
      on: GAR.on, menu: getComputedStyle($('ov')).visibility, bike: P.g.visible, wall: P.pts.length,
      tabs: [...document.querySelectorAll('#gar .gtab')].map((x) => x.textContent), sw: document.querySelectorAll('#gar .gsw .gi').length,
      title: $("gar").querySelector(".gttl").innerText, nsw: BASEPAL.length + XCOL.length, dot: document.querySelector('#gar .gtab[data-k="glow"]').classList.contains('nwt')
    }));
    ok(o.on && o.menu === 'hidden' && o.bike && o.wall > 30, nm + ': the Garage opens with the menu out of the way and the bike on show with a light wall', o);
    ok(o.tabs.join() === 'Paint,Body,Wheels,Trail,Glow,Derez' && o.sw === o.nsw && /GARAGE/.test(o.title) && /Level 20/.test(o.title), nm + ': six tabs, every color, the rider and level', o);
    ok(o.dot, nm + ': the Glow tab is marked for the new Flame glow');
    /* 2.52: the bike fills the open part of the screen */
    const v0 = await pg.evaluate(VIEW);
    const bw = v0.bike[2] - v0.bike[0], ow = v0.open[2] - v0.open[0], oh = v0.open[3] - v0.open[1];
    ok(inside(v0) && bw >= Math.min(Math.min(ow, oh) * 0.4, 250), nm + ': the bike is big (on big screens it stops growing at a set size), and fits in the open part of the screen', { ...v0, bw });
    ok(await pg.evaluate(() => Math.round(cam.fov) === GAR_FOV), nm + ': with the close-up lens');
    ok(await pg.evaluate(() => !!document.querySelector('#gar .ghint.on')), nm + ': a hint says how to look around');
    /* drag to look around; holding still does not drift; the slow turn comes back */
    const sa = await pg.evaluate(() => ({ a: GAR.a, pt: GAR.pt }));
    const x0 = Math.round(v0.open[0] + ow * 0.3), y0 = Math.round(v0.open[1] + oh * 0.5);
    await pg.mouse.move(x0, y0);
    await pg.mouse.down();
    for (let i = 1; i <= 10; i++) { await pg.mouse.move(x0 + i * 10, y0 + i * 4); await w(16); }
    const sb = await pg.evaluate(() => ({ a: GAR.a, pt: GAR.pt, spin: GAR.spin }));
    await w(400);
    const sc = await pg.evaluate(() => ({ a: GAR.a }));
    await pg.mouse.up();
    ok(sb.a < sa.a - 0.5 && sb.pt > sa.pt + 0.1 && sb.spin < 0.2, nm + ': dragging turns the view around the bike and up or down, and stops the slow turn', { sa, sb });
    ok(Math.abs(sc.a - sb.a) < 0.01, nm + ': holding still keeps it still', { sb, sc });
    ok(await pg.evaluate(() => !document.querySelector('#gar .ghint.on') && localStorage.getItem('gr-garh') === '1'), nm + ': the hint goes away once you have dragged, for good');
    await w(3400);
    ok(await pg.evaluate(() => GAR.spin > 0.3), nm + ': after a moment the slow turn comes back');
    if (nm === 'computer') {
      const z0 = await pg.evaluate(() => GAR.zm);
      await pg.mouse.wheel(0, -300);
      await w(150);
      const z1 = await pg.evaluate(() => GAR.zm);
      await pg.mouse.dblclick(x0, y0);
      await w(150);
      const z2 = await pg.evaluate(() => ({ zm: GAR.zm, pt: GAR.pt }));
      ok(z1 > z0 * 1.3 && z2.zm === 1 && Math.abs(z2.pt - 0.26) < 0.01, nm + ': the wheel zooms in, a double click goes back to the first view', { z0, z1, z2 });
    } else {
      /* a pinch: two fingers moving apart */
      const z = await pg.evaluate(() => {
        const st = $('gar').querySelector('.gstage'), ev = (t, id, x, y) => st.dispatchEvent(new PointerEvent(t, { pointerId: id, pointerType: 'touch', clientX: x, clientY: y, bubbles: true }));
        const z0 = GAR.zm;
        ev('pointerdown', 11, 150, 250); ev('pointerdown', 12, 240, 250);
        for (let i = 1; i <= 5; i++) { ev('pointermove', 11, 150 - i * 10, 250); ev('pointermove', 12, 240 + i * 10, 250); }
        ev('pointerup', 11, 100, 250); ev('pointerup', 12, 290, 250);
        return { z0, z1: GAR.zm };
      });
      ok(z.z1 > z.z0 * 1.5, nm + ': pinching zooms in', z);
      await pg.evaluate(() => { GAR.zm = 1; GAR.pt = 0.26; });
      /* the color dots do not overlap, and the panel leaves room for the bike */
      const L = await pg.evaluate(() => {
        const g = [...document.querySelectorAll('#gar .gsw .gi')], cols = getComputedStyle(g[0].parentElement).gridTemplateColumns.split(' ').length;
        return { gap: Math.round(g[cols].getBoundingClientRect().top - g[0].getBoundingClientRect().bottom), pan: Math.round($('gar').querySelector('.gpan').getBoundingClientRect().height), H: innerHeight };
      });
      ok(L.gap >= 4 && L.pan <= L.H * 0.5, nm + ': color rows do not overlap, and the panel takes at most half the screen', L);
      /* fold the panel down: the bike gets the screen */
      await pg.click('#gar .ghandle');
      await w(600);
      const fd = await pg.evaluate(() => ({ min: $('gar').classList.contains('gmin'), exp: $('gar').querySelector('.ghandle').getAttribute('aria-expanded'), tabs: getComputedStyle($('gar').querySelector('.gtabs')).display, foot: $('gar').querySelector('.gfoot').offsetHeight > 0 }));
      const v1 = await pg.evaluate(VIEW);
      ok(fd.min && fd.exp === 'false' && fd.tabs === 'none' && fd.foot, nm + ': the handle folds the panel down to its last line', fd);
      ok(inside(v1) && v1.open[3] - v1.open[1] > oh * 1.5, nm + ': and the bike gets most of the screen', { v1, before: oh });
      await pg.click('#gar .ghandle');
      await w(300);
      ok(await pg.evaluate(() => !$('gar').classList.contains('gmin')), nm + ': tapping it again brings the panel back');
    }
    /* a locked color: shown on the bike, not equipped */
    const lk = await pg.evaluate(() => {
      const x = garItems('paint').find((i) => !i.ok && !/Exclusive/.test(i.lk));
      [...document.querySelectorAll('#gar .gsw .gi')].find((e) => e.style.getPropertyValue('--c') === hx(x.v)).click();
      return { want: x.v, bike: P.col, mine: myCol, foot: $('gar').querySelector('.gfoot').innerText, eqb: !![...document.querySelectorAll('#gar .gfb button')].find((e) => e.textContent === 'Equip') };
    });
    ok(lk.bike === lk.want && lk.mine !== lk.want && /or free at level \d+/.test(lk.foot) && !lk.eqb, nm + ': a locked color shows on the bike, says how to unlock it (or buy it: 2.55), and has no Equip', lk);
    /* an unlocked color: Equip */
    const eq = await pg.evaluate(() => {
      const x = garItems('paint').find((i) => i.ok && i.v !== myCol);
      [...document.querySelectorAll('#gar .gsw .gi')].find((e) => e.style.getPropertyValue('--c') === hx(x.v)).click();
      [...document.querySelectorAll('#gar .gfb button')].find((e) => e.textContent === 'Equip').click();
      return { want: x.v, mine: myCol, saved: +localStorage.getItem('gr-col'), foot: $('gar').querySelector('.gfoot').innerText };
    });
    ok(eq.mine === eq.want && eq.saved === eq.want && /Equipped/.test(eq.foot), nm + ': Equip makes it your color and saves it', eq);
    /* a trail preview that is not equipped is undone on leaving */
    const tr = await pg.evaluate(() => { garTab('trail'); [...document.querySelectorAll('#gar .gi')].find((e) => e.querySelector('b').textContent === 'Gradient').click(); return { bike: P.sty, mine: PROG.sty }; });
    ok(tr.bike === 1 && tr.mine === 0, nm + ': a trail you tap shows on the light wall without being equipped', tr);
    await pg.screenshot({ path: require('os').tmpdir() + '/garage-' + nm + '.png' });
    await pg.click('#gar .gback');
    await w(400);
    const back = await pg.evaluate(() => ({ on: GAR.on, menu: getComputedStyle($('ov')).visibility, bike: P.g.visible, wall: P.pts.length, sty: P.sty, col: P.col === myCol, nw: nwList().length, t: $('garm').innerText }));
    ok(!back.on && back.menu === "visible" && !back.bike && back.wall === 0 && back.sty === 0 && back.col, nm + ': Back returns to the menu and puts your real look back', back);
    ok(await pg.evaluate(() => nwHas('Flame glow')), nm + ': leaving the Garage preserves an unviewed glow', back);
    await w(900);
    ok(await pg.evaluate(() => cam.fov > GAR_FOV + 15 && !(cam.view && cam.view.enabled)), nm + ': the menu camera gets its own lens and framing back');
    /* Escape, and the Progress card */
    await pg.evaluate(() => { prgShow(true, 'prog'); [...document.querySelectorAll('#prg .pgar button')][0].click(); });
    await w(300);
    ok(await pg.evaluate(() => GAR.on && $('prg').style.display !== 'block'), nm + ': the Garage card in Progress opens it');
    await pg.keyboard.press('Escape');
    await w(200);
    ok(await pg.evaluate(() => !GAR.on && $('prg').style.display==='block' && PTAB==='prog'), nm + ': Escape returns to the Progress record');
    await pg.keyboard.press('Escape');
    ok(await pg.evaluate(() => $('prg').style.display!=='block' && getComputedStyle($('ov')).visibility === 'visible'), nm + ': Back from the record reaches the menu');
    await c.close();
  }
  ok(errs.length === 0, 'no page errors', errs);
  await b.close();
  console.log(f ? 'FAILED ' + f : 'ALL OK ' + n);
  process.exit(f ? 1 : 0);
})();

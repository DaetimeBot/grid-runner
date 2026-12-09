/* The Garage (2.50): the menu button, your bike on show, previews (locked items too) that only stick with Equip, new-reward marks, and
   leaving with Back or Escape. Needs Playwright and a dev server: npx wrangler dev --port 8799 --var ACCT_OFF:1
   Run: SITE=http://localhost:8799 node test/garage.cjs */
const { chromium } = require('playwright');
const SITE = process.env.SITE || 'http://localhost:8799';
let n = 0, f = 0;
const ok = (c, m, x) => { n++; if (!c) f++; console.log((c ? 'ok   ' : 'FAIL ') + m + (c || x === undefined ? '' : ' ' + JSON.stringify(x))); };
const w = (ms) => new Promise((r) => setTimeout(r, ms));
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
    ok(o.tabs.join() === 'Paint,Trail,Glow,Derez' && o.sw === o.nsw && /GARAGE/.test(o.title) && /Level 20/.test(o.title), nm + ': four tabs, every color, the rider and level', o);
    ok(o.dot, nm + ': the Glow tab is marked for the new Flame glow');
    /* a locked color: shown on the bike, not equipped */
    const lk = await pg.evaluate(() => {
      const x = garItems('paint').find((i) => !i.ok && !/Exclusive/.test(i.lk));
      [...document.querySelectorAll('#gar .gsw .gi')].find((e) => e.style.getPropertyValue('--c') === hx(x.v)).click();
      return { want: x.v, bike: P.col, mine: myCol, foot: $('gar').querySelector('.gfoot').innerText, eqb: !![...document.querySelectorAll('#gar .gfb button')].find((e) => e.textContent === 'Equip') };
    });
    ok(lk.bike === lk.want && lk.mine !== lk.want && /Reach level \d+\. Preview only/.test(lk.foot) && !lk.eqb, nm + ': a locked color shows on the bike, says how to unlock it, and has no Equip', lk);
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
    ok(back.nw === 0, nm + ': having seen the Garage clears the new-reward marks', back);
    /* Escape, and the Progress card */
    await pg.evaluate(() => { prgShow(true, 'prog'); [...document.querySelectorAll('#prg .pgar button')][0].click(); });
    await w(300);
    ok(await pg.evaluate(() => GAR.on && $('prg').style.display !== 'block'), nm + ': the Garage card in Progress opens it');
    await pg.keyboard.press('Escape');
    await w(200);
    ok(await pg.evaluate(() => !GAR.on && getComputedStyle($('ov')).visibility === 'visible'), nm + ': Escape leaves the Garage');
    await c.close();
  }
  ok(errs.length === 0, 'no page errors', errs);
  await b.close();
  console.log(f ? 'FAILED ' + f : 'ALL OK ' + n);
  process.exit(f ? 1 : 0);
})();

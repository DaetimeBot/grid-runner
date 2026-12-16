/* The Item guide (2.77): the "What's in the item boxes?" button and the guide panel (opening, closing by Esc, the corner x and a click
   outside, the keyboard, the pause menu, the tips), the note beside the item slot the first times each item comes up (placement on a
   computer and on phones upright and sideways, counts, the Tips switch, a controller), the white ring where a held Mine lands, your own
   Mines drawn white, the messages when an item is used, and the derez message naming the item.
   Needs Playwright (npm i -D playwright && npx playwright install chromium); no server. Run: node test/item-guide.cjs [path to grid-runner.html];
   set SHOTS=folder to also save screenshots. */
const { chromium, devices } = require('playwright');
const fs = require('fs');
const path = require('path');
const THREE = fs.readFileSync(path.join(__dirname, '..', 'public', 'vendor', 'three.min.js'), 'utf8');
const FILE = process.argv[2] || path.join(__dirname, '..', 'game', 'grid-runner.html'),
  SHOTS = process.env.SHOTS;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let fails = 0;
const ok = (c, m, x) => {
  console.log((c ? 'ok   ' : 'FAIL ') + m + (!c && x !== undefined ? ' ' + JSON.stringify(x) : ''));
  if (!c) fails++;
};
const meet = (a, b) => !!(a && b && a.w && b.w && a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t);
const rect = (page, sel) =>
  page.evaluate(s => {
    const e = document.querySelector(s);
    if (!e) return null;
    const r = e.getBoundingClientRect();
    return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height };
  }, sel);
async function open(browser, opts, store) {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
  page.on('console', m => {
    if (m.type() === 'error' && !/fonts|net::ERR|favicon/i.test(m.text())) errs.push('CONSOLE ' + m.text());
  });
  await page.addInitScript(s => {
    if (sessionStorage.getItem('igt')) return;
    sessionStorage.setItem('igt', '1');
    localStorage.setItem('gr-vinfo-x', '3');
    for (const k in s) localStorage.setItem(k, s[k]);
  }, store || {});
  await page.route('**/three.min.js', r => r.fulfill({ contentType: 'application/javascript', body: THREE }));
  await page.route('**/fonts.*/**', r => r.abort());
  await page.goto('file://' + (FILE.startsWith('/') ? '' : '/') + FILE.replace(/\\/g, '/'));
  await page.waitForTimeout(700);
  return { page, ctx, errs };
}
const shot = (page, n) => SHOTS && page.screenshot({ path: path.join(SHOTS, n + '.png') });
/* start a ride with the bots out of the way */
async function ride(page) {
  await page.evaluate(() => $('go').click());
  await page.waitForTimeout(600);
  await page.evaluate(() => {
    AIs.forEach(a => {
      a.off = true;
      a.alive = false;
      a.g.visible = false;
      clearTrail(a);
    });
    invT = 0;
  });
}
/* an item comes out of a box: the roll ends on the next frame. The bike first goes to open road (a spawn can face a tower) */
const roll = (page, id) =>
  page.evaluate(i => {
    if (!P.alive) {
      spawn(P, true);
      P.alive = true;
      P.g.visible = true;
    }
    const free = (x, z, a) => {
      for (let d = 0; d <= 120; d += 3) {
        const px = x + Math.sin(a) * d,
          pz = z + Math.cos(a) * d;
        if (Math.abs(px) > HALF - 20 || Math.abs(pz) > HALF - 20 || bxTowerAt(px, pz)) return false;
      }
      return true;
    };
    let best = null;
    for (let x = -300; x <= 300 && !best; x += 60)
      for (let z = -300; z <= 300 && !best; z += 60)
        for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) if (!best && free(x, z, a)) best = [x, z, a];
    clearTrail(P);
    P.p.set(best[0], 0, best[1]);
    P.a = best[2];
    bxPx = best[0];
    bxPz = best[1];
    $('msg').textContent = '';
    itm = 0;
    itmPend = i;
    itmRoll = now - 0.01;
  }, id);
const note = page =>
  page.evaluate(() => ({
    on: !$('itc').hidden,
    txt: [...$('itc').querySelectorAll('b,i,.icl,small')].map(e => e.textContent).join(' '),
    msg: $('msg').textContent,
    its: localStorage.getItem('gr-its')
  }));

(async () => {
  const browser = await chromium.launch({
    args: ['--mute-audio', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
  });
  /* ---------- the guide on a computer ---------- */
  {
    const { page, ctx, errs } = await open(browser, { viewport: { width: 1280, height: 800 } });
    const M = await page.evaluate(() => {
      const b = $('itgb'),
        r = b.getBoundingClientRect();
      return {
        arena:
          b.closest('#tgo') === $('go').closest('#tgo') &&
          b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)),
        nw: !b.querySelector('.nw').hidden,
        seen: localStorage.getItem('gr-itg'),
        tall: b.getBoundingClientRect().height
      };
    });
    ok(M.arena && M.nw && M.seen === null && M.tall >= 40, 'the guide is reachable on the Play card and marked NEW until opened', M);
    await page.click('#itgb');
    await page.waitForTimeout(150);
    const G = await page.evaluate(() => {
      const L = $('itg'),
        t = L.innerText;
      return {
        vis: getComputedStyle(L).display,
        rows: L.querySelectorAll('.igi').length,
        open: [...L.querySelectorAll('.igi')].filter(b => b.getAttribute('aria-expanded') === 'true').length,
        focus: document.activeElement.id,
        title: $('itgh').textContent,
        use: L.querySelector('.iguse').textContent,
        dz: (t.match(/Derez means/g) || []).length,
        banned: /tron|light ?cycle/i.test(t + ITM.map(i => i && i[2]).join() + JSON.stringify(ITG) + TIPS.map(x => x[1]).join()),
        live: !!L.querySelector('.nx'),
        nw: $('itgb').querySelector('.nw').hidden,
        seen: localStorage.getItem('gr-itg'),
        x: !!L.querySelector('.pnx')
      };
    });
    ok(
      G.vis === 'block' && G.rows === 12 && G.open === 0 && G.title === 'Item boxes',
      'the guide opens with all twelve items, none open',
      G
    );
    ok(G.focus === 'igi1', 'the keyboard starts on the first item', G.focus);
    ok(G.use === 'Use it: press F, S or ↓', 'it says how to use an item with the keys set in Settings', G.use);
    ok(G.dz === 1 && !G.banned, 'derez is explained once, and no banned words anywhere in the item texts', G);
    ok(!G.live && G.nw && G.seen === '1' && G.x, 'no live note on the menu; NEW goes away once opened; a corner x', G);
    /* it is a dialog: the D-pad, the arrows and Tab stay inside it */
    const PC = await page.evaluate(() => {
      const c = padCands();
      return { n: c.length, all: c.every(e => $('itg').contains(e)) };
    });
    ok(PC.n > 0 && PC.all, 'with the guide up, the controller and the arrows only reach its own buttons', PC);
    for (let i = 0; i < 14; i++) await page.keyboard.press('Shift+Tab');
    ok(await page.evaluate(() => $('itg').contains(document.activeElement)), 'Tab and Shift+Tab stay inside the guide');
    await page.click('#igi4');
    const C4 = await page.evaluate(() => {
      const d = $('igd4');
      return {
        exp: $('igi4').getAttribute('aria-expanded'),
        vis: !d.hidden,
        chips: [...d.querySelectorAll('.igch span')].map(s => s.textContent),
        dg: !!d.querySelector('svg.dg'),
        txt: d.innerText,
        others: [1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 12].every(i => $('igd' + i).hidden)
      };
    });
    ok(C4.exp === 'true' && C4.vis && C4.others, 'a click opens the Mine card and only that one', C4);
    ok(
      C4.chips.join('|') === 'Lands 26 ahead|Lasts 30 s|Up to 3 out|Safe for you' && C4.dg,
      'the Mine card shows its numbers and a picture',
      C4.chips
    );
    ok(/USE IT WELL/.test(C4.txt) && /9% leading · 4% far behind/.test(C4.txt), 'with a tip and the real odds', C4.txt.slice(-160));
    await shot(page, 'pc-guide-mine');
    const XC = await page.evaluate(() => {
      const x = $('itg').querySelector('.pnx').getBoundingClientRect(),
        c = $('igi4').querySelector('.igcv').getBoundingClientRect();
      return { meet: c.left < x.right && c.right > x.left && c.top < x.bottom && c.bottom > x.top };
    });
    ok(!XC.meet, "the corner x does not sit on the open item's arrow", XC);
    await page.click('#igi4');
    ok(await page.evaluate(() => $('igd4').hidden && itgOpen === 0), 'clicking the open item closes it');
    /* the keyboard: arrows move between items, Enter opens one */
    await page.evaluate(() => $('igi1').focus());
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    const K = await page.evaluate(() => ({ f: document.activeElement.id, o: itgOpen }));
    ok(K.f === 'igi2' && K.o === 2, 'the arrow keys move down the items and Enter opens one', K);
    await page.keyboard.press('Escape');
    const E = await page.evaluate(() => ({ vis: $('itg').style.display, f: document.activeElement.id }));
    ok(E.vis === 'none' && E.f === 'itgb', 'Esc closes it and puts the keyboard back on the button', E);
    await page.click('#itgb');
    await page.waitForTimeout(100);
    await page.mouse.click(1240, 780);
    ok(await page.evaluate(() => $('itg').style.display === 'none'), 'a click outside closes it');
    await page.click('#itgb');
    await page.waitForTimeout(100);
    await page.click('#itg .pnx');
    ok(await page.evaluate(() => $('itg').style.display === 'none'), 'the corner x closes it');
    await page.evaluate(() => prgShow(true));
    await page.evaluate(() => $('itgb').click());
    ok(
      await page.evaluate(() => $('prg').style.display === 'none' && $('itg').style.display === 'block'),
      'it closes Progress when it opens'
    );
    await page.evaluate(() => itgShow(false));
    /* the copy: short lines fit beside the slot, the odds add up, the numbers come from the game */
    const Q = await page.evaluate(() => ({
      long: ITM.filter(Boolean)
        .filter(i => i[2].length > 55)
        .map(i => i[0]),
      lead: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].reduce((a, i) => a + itgPct(i, 0), 0),
      last: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].reduce((a, i) => a + itgPct(i, 1), 0),
      spot: mineSpot(0, 0, 0).map(Math.round),
      mph: [ITG_MPH(SPD), ITG_MPH(BST)],
      tip: TIPS.filter(t => t[0] === 'Items').length
    }));
    ok(!Q.long.length, 'every short line is at most 55 characters', Q.long);
    ok(Q.lead >= 99 && Q.lead <= 101 && Q.last >= 99 && Q.last <= 101, 'the odds add up to 100%', Q);
    ok(
      Q.spot.join() === '0,26' && Q.mph.join() === '166,277' && Q.tip === 13,
      'a Mine lands 26 ahead; 166 and 277 mph; thirteen item tips',
      Q
    );
    /* the item tips open the guide on their item */
    const T = await page.evaluate(() => {
      const t = TIPS.find(x => /Holding a Mine/.test(x[1]));
      t[2][1]();
      const o = [$('itg').style.display, itgOpen];
      itgShow(false);
      return o;
    });
    ok(T[0] === 'block' && T[1] === 4, 'the Mine tip opens the guide on the Mine', T);
    ok(!errs.length, 'no errors on the menu', errs);
    await ctx.close();
  }
  /* ---------- in a ride on a computer ---------- */
  {
    const { page, ctx, errs } = await open(browser, { viewport: { width: 1280, height: 800 } });
    await page.evaluate(() => localStorage.removeItem('gr-itb'));
    await ride(page);
    const H = await page.evaluate(() => {
      showHint();
      const a = $('hint').innerHTML;
      bxTake(BX[0]);
      itmPend = 0;
      itmRoll = 0;
      showHint();
      return [a, $('hint').innerHTML, localStorage.getItem('gr-itb')];
    });
    ok(
      /^Ride through a \? box to get an item<br>/.test(H[0]) && !/box to get/.test(H[1]) && H[2] === '1',
      'the ride-start tip says how to get an item until the first box',
      H
    );
    await roll(page, 4);
    await page.waitForTimeout(250);
    let N = await note(page);
    ok(
      N.on && N.txt === 'MINE press F Drops just ahead. Derezzes other players, never you More: press Esc, then Item guide',
      'the first Mine: a note beside the slot says what it does',
      N.txt
    );
    ok(N.msg === '' && N.its === '000100000000', 'instead of the old message, and it is counted', N);
    const P1 = await page.evaluate(() => {
      const r = e => {
        const q = $(e).getBoundingClientRect();
        return { l: q.left, t: q.top, r: q.right, b: q.bottom, w: q.width };
      };
      return { c: r('itc'), s: r('itm'), m: r('mm'), vw: innerWidth, vh: innerHeight };
    });
    ok(
      P1.c.l >= P1.s.r + 8 && P1.c.r <= P1.vw && P1.c.t >= 0 && P1.c.b <= P1.vh && !meet(P1.c, P1.m),
      'it sits right of the slot, on the screen, off the minimap',
      P1
    );
    const R = await page.evaluate(() => {
      const s = mineSpot(P.p.x, P.p.z, P.a);
      return { vis: !!MNP && MNP.visible, d: MNP ? Math.hypot(MNP.position.x - s[0], MNP.position.z - s[1]) : -1 };
    });
    ok(R.vis && R.d < 0.01, 'a white ring on the floor shows where the Mine will land', R);
    await shot(page, 'pc-ride-mine');
    await page.evaluate(() => itemUse());
    await page.waitForTimeout(150);
    const U = await page.evaluate(() => {
      const g = P.mm && P.mm[P.mm.length - 1];
      return {
        note: !$('itc').hidden,
        ring: MNP.visible,
        msg: $('msg').textContent,
        kids: g ? g.children.length : -1,
        col: g ? g.userData.r.material.color.getHex() : -1
      };
    });
    ok(
      !U.note && !U.ring && U.msg === "Mine dropped ahead. It can't hurt you",
      'using it clears the note and the ring and says what happened',
      U
    );
    ok(U.kids === 4 && U.col === 0xffffff, 'your own Mine is white on your screen, with no red spike', U);
    /* a rider's Mine stays red with its spike */
    const RM = await page.evaluate(() => {
      const r = mk(0xff00ff, false, 'Mx');
      r.kind = 'remote';
      r.peer = 'rm1';
      r.alive = true;
      r.g.visible = true;
      r.nm = 'Mx';
      remotes.set('rm1', r);
      r.mines = [[400, 400]];
      mineSync(r, now);
      const g = r.mm[0];
      return { kids: g.children.length, col: g.userData.r.material.color.getHex() };
    });
    ok(RM.kids === 5 && RM.col === 0xff4d6d, "another rider's Mine stays red with its spike", RM);
    /* the derez names the item */
    const D = await page.evaluate(() => {
      const r = remotes.get('rm1'),
        o = {},
        reset = () => {
          spawn(P, true);
          P.alive = true;
          P.g.visible = true;
          invT = 0;
          shield = false;
          phaseT = 0;
          P.p.set(100, 0, 100);
          P.a = 0;
          bxPx = 100;
          bxPz = 100;
        };
      reset();
      r.mines = [[100, 100]];
      itemStep(0.016);
      o.mine = [P.alive, $('msg').textContent];
      r.mines = [];
      reset();
      kill(P, 'w');
      o.wall = $('msg').textContent;
      reset();
      pulseHit(100, 120, r);
      o.pulse = [P.alive, $('msg').textContent];
      reset();
      r.p.set(100, 0, 40);
      laserFire(100, 40, 0, r);
      o.laser = [P.alive, $('msg').textContent];
      reset();
      kill(P, r);
      o.plain = $('msg').textContent;
      reset();
      return o;
    });
    ok(D.mine[0] === false && D.mine[1] === "Derezzed by Mx's Mine", "a Mine's derez says whose Mine it was", D.mine);
    ok(D.pulse[1] === "Derezzed by Mx's Pulse" && D.laser[1] === "Derezzed by Mx's Laser", 'so do a Pulse and a Laser', D);
    ok(D.wall === 'You hit a wall' && D.plain === 'Derezzed by Mx', 'walls and plain derezzes are as before', D);
    /* the use messages */
    const S = await page.evaluate(() => {
      const use = (i, f) => {
        if (f) f();
        turboT = 0;
        itm = i;
        itmRoll = 0;
        itmPend = 0;
        itemUse();
        return $('msg').textContent;
      };
      return {
        turbo: use(1),
        shield: use(2, () => {
          shield = false;
          shieldT = 0;
        }),
        streak: use(2, () => {
          shield = true;
          shieldT = 0;
        }),
        phase: use(3)
      };
    });
    ok(
      S.turbo === 'Turbo · use again to cancel' && S.phase === 'Phase: 3 seconds through light walls, safe from Mines and Lasers',
      'Turbo and Phase say what they do',
      S
    );
    ok(
      S.shield === 'Shield · one hit for 8s, except towers and edges' && S.streak === 'Shield already active · item kept',
      'the Shield says so when a streak shield is already up',
      S
    );
    /* the count: three times per item, then the short message again; Tips off means no note */
    await page.evaluate(() => {
      shield = false;
      phaseT = 0;
      turboT = 0;
      localStorage.setItem('gr-its', '0003000');
    });
    await roll(page, 4);
    await page.waitForTimeout(200);
    N = await note(page);
    ok(!N.on && N.msg === 'Mine: press F' && N.its === '0003000', 'after three times the Mine gets the short message instead', N);
    await page.evaluate(() => {
      SET.tips = false;
    });
    await roll(page, 1);
    await page.waitForTimeout(200);
    N = await note(page);
    ok(!N.on && N.msg === 'Turbo: press F' && N.its === '0003000', 'with Tips off there is no note and nothing is counted', N);
    await page.evaluate(() => {
      SET.tips = true;
    });
    await roll(page, 6);
    await page.waitForTimeout(200);
    ok((await note(page)).on, 'the Laser gets its note');
    await page.evaluate(() => {
      itcT = now;
    });
    await page.waitForTimeout(150);
    ok(!(await note(page)).on, 'the note goes after its time');
    await roll(page, 5);
    await page.waitForTimeout(200);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);
    ok(!(await note(page)).on, 'the note goes when the game pauses');
    /* the pause menu: Item guide opens on the held item; Esc closes only the guide, a second Esc resumes */
    const PZ = await page.evaluate(() => {
      const b = [...$('pz').querySelectorAll('button')].find(x => x.textContent === 'Item guide');
      if (b) {
        b.focus();
        b.click();
      }
      return { btn: !!b, vis: $('itg').style.display, open: itgOpen, live: !!$('itg').querySelector('.nx') };
    });
    ok(PZ.btn && PZ.vis === 'block' && PZ.open === 5 && !PZ.live, 'the pause menu has Item guide, which opens on the item you hold', PZ);
    await page.waitForTimeout(120);
    await shot(page, 'pc-pause-guide');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(100);
    const PE = await page.evaluate(() => ({
      g: $('itg').style.display,
      pz: $('pz').style.display,
      f: document.activeElement.textContent,
      m: menuOpen
    }));
    ok(PE.g === 'none' && PE.pz === 'flex' && PE.f === 'Item guide' && PE.m, 'Esc closes the guide only, back on its button', PE);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(100);
    ok(await page.evaluate(() => !menuOpen && !paused), 'a second Esc resumes');
    await page.waitForTimeout(200);
    N = await note(page);
    ok(N.on && /^PULSE/.test(N.txt), 'the note waited through the pause and is back', N);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(100);
    await page.evaluate(() => [...$('pz').querySelectorAll('button')].find(x => x.textContent === 'Item guide').click());
    await page.evaluate(() => closeMenu());
    ok(await page.evaluate(() => $('itg').style.display === 'none'), 'resuming closes the guide');
    /* a controller: the slot and the note say X; riding with the keys brings F back */
    const X = await page.evaluate(() => {
      PAD.act = true;
      itm = 7;
      itmPend = 0;
      itmRoll = 0;
      itmUi();
      const a = $('itmk').textContent;
      return a;
    });
    await page.keyboard.press('KeyA');
    const X2 = await page.evaluate(() => {
      itmUi();
      return [$('itmk').textContent, PAD.act];
    });
    ok(X === 'X' && X2[0] === 'F' && X2[1] === false, 'the slot says X for a controller, and F again after a riding key', [X, X2]);
    /* a PlayStation pad: its X (Cross) boosts, so the item is Square */
    const PS = await page.evaluate(() => {
      padFound({ id: 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)' });
      const ps = PAD.ps;
      PAD.act = true;
      itm = 6;
      itmPend = 0;
      itmRoll = 0;
      itmUi();
      const r = { ps, slot: $('itmk').textContent, how: itgHow(), act: itcAct(), more: itcMore(), keys: $('how').textContent };
      padFound({ id: 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)' });
      r.xb = [PAD.ps, itcAct()];
      PAD.on = false;
      PAD.ps = false;
      PAD.act = false;
      itm = 0;
      itmUi();
      kHow();
      return r;
    });
    ok(
      PS.ps &&
        PS.slot === 'SQUARE' &&
        PS.how === 'Use it: press Square or D-pad ↓' &&
        PS.act === 'press Square' &&
        /Options/.test(PS.more) &&
        /Square/.test(PS.keys),
      'a PlayStation pad is told Square (its X boosts) and Options',
      PS
    );
    ok(PS.xb[0] === false && PS.xb[1] === 'press X', 'an Xbox pad is told X', PS.xb);
    /* with other riders in, the menu does not pause the game: a note that comes up under it waits until the menu closes */
    await page.evaluate(() => {
      localStorage.setItem('gr-its', '0000000');
      menuOpen = true;
    });
    await roll(page, 6);
    await page.waitForTimeout(250);
    N = await note(page);
    ok(!N.on && N.its === '0000000', 'a note that comes up under an open menu waits, not counted until it is seen', N);
    await page.evaluate(() => {
      menuOpen = false;
    });
    await page.waitForTimeout(200);
    N = await note(page);
    ok(N.on && /^LASER press F/.test(N.txt) && N.its === '000001000000', 'and shows (and counts) once the menu closes', N);
    ok(!errs.length, 'no errors in the ride', errs);
    await ctx.close();
  }
  /* ---------- phones: upright, sideways and a short one ---------- */
  for (const [nm, dev] of [
    ['upright', devices['Pixel 7']],
    ['iphone', devices['iPhone 13']],
    ['sideways', devices['Pixel 7 landscape']],
    ['iphone-side', devices['iPhone 13 landscape']],
    ['se-side', devices['iPhone SE landscape']],
    ['small', devices['iPhone SE']]
  ]) {
    const { page, ctx, errs } = await open(browser, dev);
    const up = dev.viewport.height > dev.viewport.width;
    const M = await page.evaluate(() => {
      const g = $('go').getBoundingClientRect(),
        b = $('itgb');
      b.scrollIntoView({ block: 'nearest' });
      const r = b.getBoundingClientRect();
      return {
        go: [g.top, g.bottom],
        vh: innerHeight,
        h: r.height,
        tap: b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)),
        small: getComputedStyle(b.querySelector('small')).display
      };
    });
    ok(
      M.go[0] >= 0 && M.go[1] <= M.vh && M.tap && M.h >= (up ? 44 : 34) && M.small === 'none',
      nm + ': Play stays on the screen; the guide button is big enough',
      M
    );
    await page.tap('#itgb');
    await page.waitForTimeout(200);
    const G = await page.evaluate(() => {
      const L = $('itg').getBoundingClientRect(),
        rows = [...document.querySelectorAll('#itg .igi')].map(b => b.getBoundingClientRect().height);
      return {
        vis: $('itg').style.display,
        box: [L.top, L.bottom, L.left, L.right],
        vw: innerWidth,
        vh: innerHeight,
        min: Math.min(...rows),
        use: $('itg').querySelector('.iguse').textContent
      };
    });
    ok(
      G.vis === 'block' &&
        G.box[0] >= 0 &&
        G.box[1] <= G.vh &&
        G.box[2] >= 0 &&
        G.box[3] <= G.vw &&
        G.min >= 46 &&
        G.use === 'Use it: tap the item button (it says TAP)',
      nm + ': the guide fits the screen, with rows big enough to tap',
      G
    );
    await page.tap('#igi6');
    await page.waitForTimeout(150);
    const L6 = await page.evaluate(() => {
      const L = $('itg').getBoundingClientRect(),
        b = $('igi6').getBoundingClientRect();
      return { open: itgOpen, top: b.top >= L.top - 1 && b.bottom <= L.bottom + 1 };
    });
    ok(L6.open === 6 && L6.top, nm + ': tapping the Laser opens its card and keeps it in view', L6);
    await shot(page, nm + '-guide');
    await page.evaluate(() => itgShow(false));
    await ride(page);
    await roll(page, 3);
    await page.waitForTimeout(250);
    const N = await note(page);
    const B = await page.evaluate(() => {
      const r = e => {
        const q = $(e).getBoundingClientRect();
        return { l: q.left, t: q.top, r: q.right, b: q.bottom, w: q.width };
      };
      const v = new T.Vector3(P.p.x, 1.5, P.p.z).project(cam);
      const bike = ((1 - v.y) / 2) * innerHeight;
      return {
        c: r('itc'),
        s: r('itm'),
        m: r('mm'),
        p: r('perks'),
        b1: r('bst'),
        b2: r('bst2'),
        k: r('msg'),
        sky: $('itc').classList.contains('sky'),
        bike: Math.max(bike, innerHeight * 0.53),
        vw: innerWidth,
        vh: innerHeight
      };
    });
    if (!N.on) {
      /* no room beside the slot before the perks or the minimap: the same words as a message, never on top of them */
      ok(
        nm === 'se-side' && /^Phase: 3 seconds through light walls.*Tap the item$/.test(N.msg),
        nm + ': no room for the note, so a message says it',
        N
      );
    } else {
      ok(
        N.on && /^PHASE tap it 3 seconds through light walls/.test(N.txt),
        nm + ': the note says what the Phase does and to tap it',
        N.txt
      );
      const inside = B.c.l >= 0 && B.c.r <= B.vw && B.c.t >= 0 && B.c.b <= B.vh;
      /* upright: above the slot if that stays below the bike, else in the sky above the bike */
      const place = !up
        ? B.c.l >= B.s.r + 8
        : B.sky
          ? B.c.b <= B.bike - 20 && B.c.t >= B.vh * 0.3 - 1
          : B.c.b <= B.s.t - 6 && B.c.t >= B.bike + 20;
      ok(
        inside && place && B.c.w > 0,
        nm +
          ': ' +
          (!up ? 'right of the slot' : B.sky ? 'in the sky, above the bike' : 'above the slot, below the bike') +
          ', on the screen',
        B
      );
      if (dev === devices['iPhone 13'] || nm === 'small') ok(B.sky, nm + ': a short phone gets the note in the sky', B);
      if (nm === 'upright') ok(!B.sky, nm + ': a tall phone gets the note above the slot', B);
      ok(
        !meet(B.c, B.m) && !meet(B.c, B.p) && !meet(B.c, B.b1) && !meet(B.c, B.b2),
        nm + ': clear of the minimap, the perks and the boost buttons',
        B
      );
      await shot(page, nm + '-ride');
      /* the note lets touches through: a tap on it still turns the bike */
      const a0 = await page.evaluate(() => P.a);
      await page.touchscreen.tap((B.c.l + B.c.r) / 2, (B.c.t + B.c.b) / 2);
      await page.waitForTimeout(200);
      ok((await page.evaluate(() => P.a)) !== a0, nm + ': a tap on the note still turns the bike');
      await page.tap('#itm');
      await page.waitForTimeout(150);
      ok(await page.evaluate(() => itm === 0 && $('itc').hidden), nm + ': a tap on the slot uses the item and the note goes');
    }
    ok(!errs.length, nm + ': no errors', errs);
    await ctx.close();
  }
  await browser.close();
  console.log(fails ? 'FAILED ' + fails : 'ALL OK');
  process.exit(fails ? 1 : 0);
})();

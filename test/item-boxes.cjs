/* Item boxes (2.71): one kind of rainbow mystery box again (2.70.0 had red, blue and green boxes, each with its own items); a roll gives
   any of twelve items, the slot cycles their icons; the counts kept for /items; the boxes on the minimap as small hollow white
   squares. Runs on the game file, no server:
     node test/item-boxes.cjs [path to grid-runner.html]      (needs Playwright) */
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
  const p = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.route('**/three.min.js', r => r.fulfill({ contentType: 'application/javascript', body: THREE }));
  await p.route('**/fonts.*/**', r => r.abort());
  await p.goto('file://' + FILE);
  await p.waitForTimeout(700);
  await p.click('#go');
  await p.waitForTimeout(700);
  await p.evaluate(() => { AIs.forEach(a => { a.off = true; a.alive = false; a.g.visible = false; clearTrail(a); }); });
  await p.waitForTimeout(600);

  /* ---- one kind of box ---- */
  const T = await p.evaluate(() => {
    const o = {};
    o.n = BX.length;
    o.noType = BX.every(b => b.ty === undefined);
    o.gone = [typeof ITK, typeof ITL, typeof itmTy];
    run = true; paused = false; duel = false; spawn(P, true); P.alive = true; P.g.visible = true; itemReset();
    for (const x of BX.slice(0, 3)) { cam.position.set(x.x + 20, 30, x.z); bxTick(1); }
    o.oneTex = new Set(BX.slice(0, 3).map(x => x.g && x.g.userData.m[0].map)).size;
    /* the colors cycle through the rainbow, and boxes next to each other are not the same color */
    const g = BX[0].g;
    cam.position.set(BX[0].x + 20, 30, BX[0].z);
    bxTick(1); const c1 = g.userData.m[0].color.getHex();
    bxTick(3); const c2 = g.userData.m[0].color.getHex();
    bxTick(1); cam.position.set(BX[1].x + 20, 30, BX[1].z); bxTick(1);
    o.cycle = c1 !== c2;
    o.diff = BX[1].g && BX[1].g.userData.m[0].color.getHex() !== c1;
    o.same4 = g.userData.m.every(m => m.color.getHex() === g.userData.m[0].color.getHex());
    return o;
  });
  ok(T.n === 24 && T.noType, '24 boxes, none with a type', T);
  ok(T.gone.join() === 'undefined,undefined,undefined', 'the box types of 2.70.0 are gone from the game', T.gone);
  ok(T.oneTex === 1, 'every box has the same "?" picture', T.oneTex);
  ok(T.cycle && T.diff && T.same4, 'the boxes cycle through the rainbow, each a little apart from the next', T);

  /* ---- rolls: all twelve, blended catch-up weights ---- */
  const R = await p.evaluate(() => {
    const o = {};
    o.any = [...new Set(Array.from({ length: 3000 }, () => itemPick()))].sort((a,b)=>a-b).join();
    const pct = back => {
      const c = {};
      for (let i = 0; i < 20000; i++) { const x = itemPick(back); c[x] = (c[x] || 0) + 1; }
      for (const k in c) c[k] = Math.round(c[k] / 200);
      return c;
    };
    o.lead = pct(0);
    o.last = pct(1);
    return o;
  });
  ok(R.any === '1,2,3,4,5,6,7,8,9,10,11,12', 'a box can give any of the twelve items', R.any);
  ok(R.lead[4] <= 12 && R.lead[5] <= 6 && R.last[5] >= 8 && R.last[4] < 7, 'less frequent Mines across the field and more Pulses for a trailing rider', R);

  /* ---- taking a box: the slot cycles the pool, the counts ---- */
  const K = await p.evaluate(() => {
    const o = {};
    run = true; paused = false; duel = false; spawn(P, true); P.alive = true; P.g.visible = true; itemReset(); istReset(); invT = now + 9;
    const b = BX[5];
    P.p.set(b.x - 9, 0, b.z); bxPx = b.x - 9; bxPz = b.z;
    P.p.set(b.x + 3, 0, b.z);
    itemStep(0.016);
    o.took = [b.gone, itmPend >= 1 && itmPend <= 12];
    const icons = new Set();
    const t0 = now;
    for (let i = 0; i < 60; i++) { now = t0 + i * 0.02; hudI = ''; itmUi(); icons.add(document.getElementById('itmi').innerHTML); }
    now = t0;
    o.icons = icons.size;
    itmRoll = now - 1; itemStep(0.016);
    o.got = itm;
    o.ist1 = { bx: IST.bx, p: IST.p.slice() };
    /* Provide a valid target/landing if this random roll needs one. */
    if (itm===9||itm===11){
      P.p.set(0,0,0);P.a=0;
      for(const a of AIs){a.off=true;clearTrail(a)}
      if(itm===11){const a=AIs[0];a.off=false;a.alive=true;addPt(a,0,20)}
    }
    itemUse();
    o.ist2 = IST.u.slice();
    return o;
  });
  ok(K.took[0] && K.took[1], 'riding through a box takes it and rolls an item', K.took);
  ok(K.icons === 12, 'the slot can display all twelve icons during a roll', K.icons);
  ok(K.got >= 1 && K.got <= 12 && K.ist1.bx === 1 && K.ist1.p[K.got] === 1, 'the box and the roll are counted', K);
  ok(K.ist2[K.got] === 1, 'and so is using it', K.ist2);

  /* ---- derezzes and saves counted where they are decided ---- */
  const D = await p.evaluate(() => {
    const o = {};
    run = true; paused = false; duel = false; spawn(P, true); P.alive = true; P.g.visible = true; itemReset(); istReset(); invT = 0; shield = false; shieldT = 0;
    const rider = { nm: 'Rex', kind: 'remote' };
    P.p.set(0, 0, 0);
    pulseHit(10, 0, rider);
    o.byRider = [IST.x[5], P.alive];
    spawn(P, true); P.alive = true; P.g.visible = true; invT = 0; P.p.set(0, 0, 0);
    pulseHit(10, 0, AIs[1]);
    o.byBot = [IST.y[5], P.alive];
    spawn(P, true); P.alive = true; P.g.visible = true; invT = 0; P.p.set(0, 0, 0);
    itm = 2; itmRoll = 0; itemUse();
    laserFire(-50, 0, Math.PI / 2, rider);
    o.save = [IST.s, P.alive, shield];
    shield = true; shieldT = 0; /* a streak shield */
    laserFire(-50, 0, Math.PI / 2, rider);
    o.streakSave = IST.s;
    return o;
  });
  ok(D.byRider[0] === 1 && !D.byRider[1], 'a derez by a rider\'s Pulse is counted as a rider\'s', D.byRider);
  ok(D.byBot[0] === 1 && !D.byBot[1], 'one by a bot\'s Pulse as a bot\'s', D.byBot);
  ok(D.save[0] === 1 && D.save[1] && !D.save[2], 'a hit the Shield item blocks is counted', D.save);
  ok(D.streakSave === 1, 'one the streak shield blocks is not', D.streakSave);

  /* ---- the minimap shows the boxes near you as small hollow white squares ---- */
  const M = await p.evaluate(() => {
    run = true; paused = false; duel = false; spawn(P, true); P.alive = true; P.g.visible = true; itemReset(); invT = now + 9;
    const b = BX[4];
    P.p.set(b.x, 0, b.z - 40);
    const seen = [], filled = [];
    const s0 = mc.strokeRect, f0 = mc.fillRect;
    mc.strokeRect = function (x, y, w, h) { if (w === h && w >= 8 && w <= 11.3) seen.push(this.strokeStyle); return s0.apply(this, arguments); };
    mc.fillRect = function (x, y, w, h) { if (w === h && w >= 8 && w <= 11.3) filled.push(this.fillStyle); return f0.apply(this, arguments); };
    drawMM();
    const near = seen.slice();
    seen.length = 0;
    duel = true; drawMM(); duel = false;
    mc.strokeRect = s0; mc.fillRect = f0;
    return { near, filled: filled.length, duel: seen.length };
  });
  ok(M.near.length >= 3 && M.near.every(c => /255, 255, 255/.test(c)) && M.filled === 0, 'the minimap draws the nearby boxes as hollow white squares', M);
  ok(M.duel === 0, 'and none in a duel', M.duel);

  /* ---- the tips ---- */
  const tips = await p.evaluate(() => TIPS.map(t => t[1]).join(' | '));
  ok(!/three colors/.test(tips) && /Pulse leaves a field/.test(tips), 'no tip about box colors; the Pulse field tip stays');
  ok(!errs.length, 'no page errors', errs);
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL OK');
  process.exit(fails ? 1 : 0);
})();

/* Item box types (2.70): red Attack, blue Defense, green Movement boxes, each rolling only its own items; the slot spins through that
   type's items; boxes on the minimap; the counts kept for /items. Runs on the game file, no server:
     node test/item-types.cjs [path to grid-runner.html]      (needs Playwright) */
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

  /* ---- the types ---- */
  const T = await p.evaluate(() => {
    const o = {};
    o.itk = ITK.map(k => k[0]).join();
    o.itl = JSON.stringify(ITL);
    o.count = [0, 1, 2].map(t => BX.filter(b => b.ty === t).length);
    o.rows = [];
    for (let r = 0; r < 8; r++) o.rows.push(BX.slice(r * 3, r * 3 + 3).map(b => b.ty).sort().join(''));
    /* a box near the camera is drawn in its type's color */
    run = true; paused = false; duel = false; spawn(P, true); P.alive = true; P.g.visible = true; itemReset();
    const bx = BX[0];
    cam.position.set(bx.x + 20, 30, bx.z);
    bxTick(1);
    o.col = bx.g ? bx.g.userData.m.map(m => m.color.getHex()) : null;
    o.want = ITK[bx.ty][1];
    o.texDiff = BXQ.filter(Boolean).length;
    for (const x of BX.slice(0, 3)) { cam.position.set(x.x + 20, 30, x.z); bxTick(1); }
    o.texDiff = new Set(BX.slice(0, 3).map(x => x.g && x.g.userData.m[0].map)).size;
    return o;
  });
  ok(T.itk === 'Attack,Defense,Movement', 'three box types', T.itk);
  ok(T.itl === '[[4,5,6],[2,7],[1,3]]', 'Attack: Mine, Pulse, Laser; Defense: Shield, Trail Wipe; Movement: Turbo, Phase', T.itl);
  ok(T.count.join() === '8,8,8' && T.rows.every(r => r === '012'), 'eight of each, and every row of three has one of each', T);
  ok(T.col && T.col.every(c => c === T.want), 'a box is drawn in the color of its type', T);
  ok(T.texDiff === 3, 'each type has its own picture on the box', T.texDiff);

  /* ---- rolls ---- */
  const R = await p.evaluate(() => {
    const o = { only: [], lead: {}, last: {} };
    for (let t = 0; t < 3; t++) {
      const seen = new Set();
      for (let i = 0; i < 3000; i++) seen.add(itemPick(t));
      o.only.push([...seen].sort().join());
    }
    const pct = (t, back) => {
      const c = {};
      for (let i = 0; i < 20000; i++) { const x = itemPick(t, back); c[x] = (c[x] || 0) + 1; }
      for (const k in c) c[k] = Math.round(c[k] / 200);
      return c;
    };
    o.lead = pct(0, 0);
    o.last = pct(0, 1);
    o.any = [...new Set(Array.from({ length: 3000 }, () => itemPick()))].sort().join();
    return o;
  });
  ok(R.only.join('|') === '4,5,6|2,7|1,3', 'a box rolls only items of its own type', R.only);
  ok(R.lead[4] > 55 && R.lead[5] < 15 && R.last[5] > 35 && R.last[4] < 25, 'in a red box the leader mostly gets Mines, the last rider mostly Pulses and Lasers', R);
  ok(R.any === '1,2,3,4,5,6,7', 'without a type, any of the seven', R.any);

  /* ---- taking a box: the roll is of its type, the slot spins through that type, the counts ---- */
  const K = await p.evaluate(() => {
    const o = {};
    run = true; paused = false; duel = false; spawn(P, true); P.alive = true; P.g.visible = true; itemReset(); istReset(); invT = now + 9;
    const b = BX.find(x => x.ty === 1);
    P.p.set(b.x - 9, 0, b.z); bxPx = b.x - 9; bxPz = b.z;
    P.p.set(b.x + 3, 0, b.z);
    itemStep(0.016);
    o.took = [b.gone, itmTy, ITL[1].includes(itmPend)];
    const icons = new Set();
    const t0 = now;
    for (let i = 0; i < 40; i++) { now = t0 + i * 0.02; hudI = ''; itmUi(); icons.add(document.getElementById('itmi').innerHTML); }
    now = t0;
    o.icons = icons.size;
    o.spinCol = getComputedStyle(document.getElementById('itm')).getPropertyValue('--ic').trim();
    itmRoll = now - 1; itemStep(0.016);
    o.got = itm;
    o.ist1 = { b: IST.b.slice(), p: IST.p.slice() };
    itemUse();
    o.ist2 = IST.u.slice();
    return o;
  });
  ok(K.took[0] && K.took[1] === 1 && K.took[2], 'riding through a blue box rolls a Defense item', K.took);
  ok(K.icons === 2, 'while it rolls the slot spins through the two Defense items only', K.icons);
  ok((K.got === 2 || K.got === 7) && K.ist1.b.join() === '0,1,0' && K.ist1.p[K.got] === 1, 'the box and the roll are counted', K);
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

  /* ---- the minimap shows the boxes near you in their colors ---- */
  const M = await p.evaluate(() => {
    run = true; paused = false; duel = false; spawn(P, true); P.alive = true; P.g.visible = true; itemReset(); invT = now + 9;
    const b = BX[4];
    P.p.set(b.x, 0, b.z - 40);
    const seen = [];
    const f0 = mc.fillRect;
    mc.fillRect = function (x, y, w, h) { if (w === 8 && h === 8) seen.push(this.fillStyle); return f0.apply(this, arguments); };
    drawMM();
    const near = seen.slice();
    seen.length = 0;
    duel = true; drawMM(); duel = false;
    mc.fillRect = f0;
    return { near, duel: seen.length, want: [0, 1, 2].map(t => '#' + ITK[t][1].toString(16).padStart(6, '0')) };
  });
  ok(M.near.length >= 3 && M.want.every(c => M.near.includes(c)), 'the minimap draws the nearby boxes in all three colors', M);
  ok(M.duel === 0, 'and none in a duel', M.duel);

  /* ---- the tips mention the colors ---- */
  ok(await p.evaluate(() => TIPS.some(t => /three colors/.test(t[1]))), 'a tip explains the colors');
  ok(!errs.length, 'no page errors', errs);
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL OK');
  process.exit(fails ? 1 : 0);
})();

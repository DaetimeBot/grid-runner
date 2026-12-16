/* 2.86 item effects in the assembled game. Serve no network or accounts.
   node test/item-overhaul.cjs [path to grid-runner.html] */
const { chromium } = require('playwright');
const path = require('node:path'),
  { pathToFileURL } = require('node:url'),
  assert = require('node:assert/strict');
const file = pathToFileURL(path.resolve(process.argv[2] || 'game/grid-runner.html')).href;
(async () => {
  const b = await chromium.launch({ args: ['--ignore-gpu-blocklist', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const errs = [];
    async function fixture() {
      const p = await b.newPage({ viewport: { width: 800, height: 450 } });
      p.on('pageerror', e => errs.push(e.message));
      await p.route('**/*', r => {
        const url = r.request().url();
        if (url.endsWith('/three.min.js'))
          return r.fulfill({ path: path.resolve('public/vendor/three.min.js'), contentType: 'application/javascript' });
        return url === file ? r.continue() : r.abort();
      });
      await p.goto(file);
      await p.evaluate(() => {
        $('go').click();
        window.readyGrid = () => {
          run = true;
          paused = duel = over = false;
          isHost = true;
          itemReset();
          istReset();
          shield = false;
          invT = 0;
          P.alive = P.g.visible = true;
          P.p.set(0, 0, 0);
          P.a = 0;
          P.v = SPD;
          P.e = 1;
          P.score = P.streak = 0;
          bxPx = bxPz = 0;
          PH.length = 0;
          clearTrail(P);
          AIs.forEach(a => {
            a.off = true;
            a.alive = false;
            a.g.visible = false;
            a.axh = 0;
            clearTrail(a);
          });
          SET.pickups = false;
        };
        window.useItem = id => {
          itm = id;
          itmPend = 0;
          itmRoll = 0;
          itemUse();
        };
        window.lineBot = () => {
          const a = AIs[0];
          a.off = false;
          a.alive = a.g.visible = true;
          a.p.set(70, 0, 18);
          a.a = 0;
          a.sh = false;
          a.e = 1;
          a.inv = 0;
          a.score = 0;
          for (let x = -25; x <= 25; x++) addPt(a, x, 18);
          return a;
        };
      });
      return p;
    }
    const p = await fixture();
    const result = await p.evaluate(() => {
      const passed = [];
      const check = (v, n) => {
        if (!v) throw Error(n);
        passed.push(n);
      };
      const near = (x, y) => Math.abs(x - y) < 1e-6;
      readyGrid();
      useItem(8);
      step(P, 0.01, 0, false);
      check(near(P.brakeT - now, 1) && P.v <= SPD * 0.5 && itm === 0, 'Air Brake immediately halves cruise speed');
      now += 1.1;
      step(P, 0.1, 0, false);
      check(P.v > SPD * 0.5, 'Brake expires');
      readyGrid();
      const a = lineBot();
      addPt(P, 0, -1);
      PH.push({ t: now, x: 0, z: 0 });
      const before = P.jumpSeq || 0;
      useItem(9);
      check(
        P.p.z === 32 && itm === 0 && !P.pts.length && !PH.length && bxPz === 32 && P.jumpSeq === (before + 1) % 1000,
        'Blink crosses a light trail and clears position history'
      );
      readyGrid();
      const t = arenaTowers()[0];
      P.p.set(t.x, 0, t.z - 15);
      useItem(9);
      check(itm === 9 && P.p.z === t.z - 15 && IST.u[9] === 0, 'Blink cannot cross a tower');
      P.p.set(0, 0, HALF - 40);
      useItem(9);
      check(itm === 9 && P.p.z === HALF - 40, 'Blink requires an exit');
      readyGrid();
      lineBot();
      addPt(a, 0, BLINK_D);
      useItem(9);
      check(itm === 9 && P.p.z === 0, 'Blink rejects an occupied landing');
      clearTrail(a);
      a.mines = [[0, BLINK_D, now]];
      useItem(9);
      check(itm === 9 && P.p.z === 0, 'Blink checks live mines');
      readyGrid();
      lineBot();
      P.score = 4;
      P.streak = 3;
      useItem(10);
      check(near(P.chanceT - now, 12), 'Second Chance arms for 12s');
      itDz(4, a);
      kill(P, a);
      check(
        P.alive && P.score === 4 && P.streak === 3 && a.score === 0 && P.chanceT === 0 && invT > now && !IST.y[4] && !dzIt,
        'Second Chance prevents a fatal item collision, score and attribution'
      );
      kill(P, 'w');
      check(!P.alive, 'second lethal collision is real');
      readyGrid();
      useItem(10);
      now += 12.1;
      kill(P, 'w');
      check(!P.alive, 'expired Second Chance does not save');
      readyGrid();
      useItem(11);
      check(itm === 11 && !IST.u[11], 'Breaker retained without a target');
      lineBot();
      itemUse();
      check(
        !hit(0, 18, P, 12) && hit(18, 18, P, 12) === a && IST.u[11] === 1 && itemOut().br.length === 4,
        'Breaker opens only a small gap'
      );
      addPt(a, 0, 19);
      check(!hit(0, 19, P, 12) && a.pts.at(-1).cutUntil > now, 'new trail segments respect the opening');
      now += 2.3;
      itemCutTick();
      check(hit(0, 18, P, 12) === a && !itemOut().br.length && a.pts.at(-1).cutUntil === 0, 'opening closes on time');
      readyGrid();
      P.e = 0.1;
      useItem(12);
      check(P.e === 1 && near(P.chargeT - now, 4) && turboT === 0, 'Overcharge leaves boost optional');
      useItem(1);
      check(turboT > now, 'Turbo activates');
      itemUse();
      check(!turboT && IST.u[1] === 1, 'Turbo cancels without a second use');
      useItem(7);
      check(near(P.wipeT - now, 1) && !invT, 'Wipe only protects against trails');
      useItem(3);
      check(now < phaseT && invT > phaseT, 'Phase protects for its duration');
      itemReset();
      check(!P.chargeT && !P.brakeT && !phaseT && !invT && !P.wipeT && !P.chanceT && !P.breakT, 'round reset removes active effects');
      readyGrid();
      lineBot();
      a.p.set(t.x, 0, t.z + 30);
      P.p.set(t.x, 0, t.z - 30);
      useItem(6);
      check(a.alive && !IST.x[6], 'tower blocks laser');
      readyGrid();
      P.e = 1;
      pulseHit(50, 0, { kind: 'remote' });
      check(near(P.stun - now, 1.5) && P.e === 0.75, 'reduced Pulse drain and slow');
      readyGrid();
      invT = now + 1;
      pulseHit(10, 0, { kind: 'remote' });
      check(P.alive && P.e === 1 && !P.stun, 'no Pulse damage or drain during spawn protection');
      readyGrid();
      useItem(8);
      useItem(12);
      kill(P, 'w');
      check(!P.brakeT && !P.chargeT, 'no effects after death');
      readyGrid();
      duel = true;
      useItem(12);
      check(itm === 12 && !P.chargeT, 'duel excludes items');
      duel = false;
      const savedTN = TN,
        started = lob.started;
      TN = {};
      lob.started = true;
      useItem(8);
      check(itm === 8 && !P.brakeT, 'tournament excludes items');
      lob.started = started;
      TN = savedTN;
      readyGrid();
      const realRandom = Math.random;
      Math.random = () => 0;
      P.itemLast = P.itemRepeat = 0;
      check([itemPick(), itemPick(), itemPick()].join() === '1,1,2', 'no third consecutive roll');
      shield = true;
      Math.random = () => 0.16;
      check(itemPick(0) !== 2, 'no redundant Shield');
      shield = false;
      const realRows = rows;
      function odds(gap) {
        rows = () => [{ k: gap }, { k: 0, me: true }];
        let n = 0;
        for (let i = 0; i < 1000; i++) {
          Math.random = () => (i + 0.5) / 1000;
          P.itemLast = P.itemRepeat = 0;
          if (itemPick() === 5) n++;
        }
        return n;
      }
      check(odds(10) > odds(1), 'larger deficit increases catch-up weight at identical rank');
      rows = realRows;
      Math.random = realRandom;
      const b = BX[0];
      bxTake(b);
      check(near(itmRoll - now, 0.35), 'roulette takes 350ms');
      now += 0.36;
      itemStep(0.016);
      check(itm && itcId === 0, 'disabled pickup tips stay off');
      cam.position.set(b.x, 10, b.z);
      now = b.until - 0.7;
      bxTick(now);
      check(b.g.visible && !b.g.userData.c.visible && b.gone, 'charging glow never exposes pickup prematurely');
      for (const id of [8, 9, 10, 11, 12]) {
        readyGrid();
        lineBot();
        clearTrail(a);
        a.p.set(0, 0, 0);
        P.p.set(-100, 0, -100);
        if (id === 11) for (let x = -20; x <= 20; x++) addPt(P, x, 18);
        a.itm = id;
        aiFire(a, id);
        check(!a.itm && IST.bu[id] === 1 && itemOut().ax[1] === id, 'bot use and telemetry ' + id);
        if (id === 10) {
          kill(a, P);
          check(a.alive && !P.score && !a.chanceT, 'bot rescue does not give a point');
        }
      }
      return passed;
    });
    for (const row of result) console.log('ok', row);
    /* Pass the real item presence between two isolated game pages. The
       existing relay tests handle transport. These assert the jump and
       gap are processed exactly once, including a late first snapshot. */
    const q = await fixture();
    const packets = await p.evaluate(() => {
      readyGrid();
      lineBot();
      const prior = itemOut();
      useItem(9);
      const after = itemOut();
      P.p.set(0, 0, 0);
      useItem(11);
      const hole = itemOut();
      now += 2.3;
      itemCutTick();
      return { prior, after, hole, closed: itemOut() };
    });
    const net = await q.evaluate(({ prior, after, hole, closed }) => {
      readyGrid();
      const bot = lineBot(),
        c = mk(0x22ffff, false, 'Fixture');
      c.kind = 'remote';
      c.alive = true;
      c.net = { x: 0, z: 0, a: 0, v: 0, t: now, al: 1 };
      itemNet(c, prior);
      c.wp.push(0, 2);
      addPt(c, 0, -1);
      c.net.z = 32;
      itemNet(c, after);
      netStep(c, 0.01);
      const jumped = c.p.z === 32 && !c.wp.length && !c.pts.some(p => p.z < 32);
      addPt(c, 0, 33);
      itemNet(c, after);
      const noReplay = c.pts.some(p => p.z === 33);
      itemNet(c, hole);
      const opened = hit(0, 18, P, 12) === null;
      const until = c.breakT;
      now += 0.1;
      itemNet(c, hole);
      const stable = c.breakT === until;
      itemNet(c, closed);
      const resealed = hit(0, 18, P, 12) === bot;
      const late = {};
      itemNet(late, hole);
      const lateJoin = hit(0, 18, P, 12) === null;
      itemReset();
      const cleared = itemGaps.size === 0 && hit(0, 18, P, 12) === bot;
      return { jumped, noReplay, opened, stable, resealed, lateJoin, cleared };
    }, packets);
    for (const [name, pass] of Object.entries(net)) {
      assert.ok(pass, name);
      console.log('ok', name);
    }
    assert.deepEqual(errs, []);
    console.log('ALL PASSED', result.length + Object.keys(net).length);
  } finally {
    await b.close();
  }
})().catch(e => {
  console.error(e);
  process.exitCode = 1;
});

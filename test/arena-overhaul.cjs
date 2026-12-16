/* Two isolated browser sessions against a fresh local Worker, ACCT_OFF:1.
   SITE=http://localhost:8796 node test/arena-overhaul.cjs */
const assert = require('node:assert/strict'),
  { chromium } = require('playwright');
const site = process.env.SITE || 'http://localhost:8796';
assert.ok(['localhost', '127.0.0.1'].includes(new URL(site).hostname));
const errors = [];
async function open(b, name) {
  const p = await b.newPage({ viewport: { width: 480, height: 380 }, serviceWorkers: 'block' });
  p.on('pageerror', e => errors.push(e.message));
  p.setDefaultTimeout(18000);
  p.on('console',msg=>{if(msg.type()==='error'&&!msg.text().includes('net::')&&!msg.text().includes('WebSocket'))console.log(msg.text().slice(0,160))});
  await p.route('**/*', r => (new URL(r.request().url()).origin === site ? r.continue() : r.abort()));
  await p.addInitScript(n => {
    localStorage.setItem('gr-name', n);
    localStorage.setItem('gr-voice', '{"on":0}');
    localStorage.setItem('gr-gfx', '{"v":2,"cap":30,"q":0,"rf":0}');
    // Stop the automatic physics clock so both riders can make repeatable moves.
    const raf = requestAnimationFrame;
    window.requestAnimationFrame = fn => (fn.name === 'loop' ? 0 : raf(fn));
  }, name);
  await p.goto(site);
  await p.waitForFunction(() => room?.open() && $('go'));
  await p.evaluate(() => {
    $('go').click();
    applyAI(0);
    window.moveTest = (x, z) => {
      P.p.set(x, 0, z);
      P.a = 0;
      P.v = 74;
      P.alive = true;
      lastSend = -1;
      netSend(true);
    };
    window.playItem = n => {
      itm = n;
      itmPend = itmRoll = 0;
      itemUse();
      netSend(true);
    };
    window.mapTest = () => [arenaLayoutId, arenaTowers().map(t => [t.x, t.z, t.s]), BX.map(b => [b.x, b.z])];
    window.peerTest = () => [...remotes.values()][0];
    moveTest(-50, 0);
  });
  return p;
}
(async () => {
  const b = await chromium.launch({ args: ['--ignore-gpu-blocklist', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const a = await open(b, 'FixtureA');
    const grid = await a.evaluate(() => mapTest());
    assert.equal(grid[1].length, 24);
    assert.equal(grid[2].length, 24);
    const legacy = await a.evaluate(
      () =>
        new Promise(resolve => {
          const ws = new WebSocket('ws://' + location.host + '/ws?r=main-1');
          ws.onopen = () => {
            ws.close();
            resolve('incompatible');
          };
          ws.onerror = () => resolve('refused');
        })
    );
    assert.equal(legacy, 'refused');
    await a.waitForTimeout(200);
    await a.evaluate(() => {
      bxTake(BX[4]);
      netSend(true);
    });
    await a.waitForTimeout(180);
    const z = await open(b, 'FixtureB');
    await z.waitForFunction(() => BX[4].gone && peerTest()?.net);
    assert.deepEqual(await z.evaluate(() => mapTest()), grid);
    console.log('ok  incompatible browser held back, late join matches 24 towers, 24 boxes and active pickup timer');
    await z.evaluate(() => moveTest(90, 0));
    await a.waitForFunction(() => peerTest()?.net?.x === 90);
    await a.evaluate(() => moveTest(0, 0));
    await z.waitForFunction(() => peerTest()?.net?.x === 0 && peerTest().jumped === 0);
    await z.evaluate(() => {
      const c = peerTest();
      netStep(c, 0.02);
      addPt(c, 0, 0);
      addPt(c, 0, 2);
    });
    await a.evaluate(() => playItem(9));
    await z.waitForFunction(() => peerTest()?.jumped === 1);
    assert.deepEqual(
      await z.evaluate(() => {
        const c = peerTest();
        return [c.p.x, c.p.z, c.pts.length, c.wp.length];
      }),
      [0, 32, 0, 0]
    );
    await a.evaluate(() => {
      const c = peerTest();
      c.alive = true;
      addPt(c, 0, 55);
      playItem(11);
    });
    await z.waitForFunction(() => itemGaps.get(peerTest())?.z === 55);
    assert.equal(
      await z.evaluate(() => {
        addPt(P, 0, 55);
        return hit(0, 55, null, 0) === null;
      }),
      true
    );
    await z.evaluate(() => {
      now += 3;
      itemCutTick();
    });
    assert.ok(await z.evaluate(() => hit(0, 55, null, 0) === P));
    await a.evaluate(() => {
      playItem(10);
      kill(P, 'w');
      netSend(true);
    });
    await z.waitForFunction(() => peerTest()?.jumped === 2);
    assert.deepEqual(await a.evaluate(() => [P.alive, P.score, hit(P.p.x, P.p.z, P, 12) === null]), [true, 0, true]);
    console.log('ok  Blink, Trail Breaker, expiry, Second Chance, no phantom path or score');
    await z.evaluate(() => mainRoom.lost(mainRoom.ws, 0));
    await z.waitForFunction(() => mainRoom.open() && mainRoom.conns >= 2);
    assert.deepEqual(await z.evaluate(() => mapTest()), grid);
    await z.evaluate(() => moveTest(90, 0));
    await a.waitForFunction(() => peerTest()?.net?.x === 90);
    const idx = grid[0];
    await a.evaluate(() => {
      P.score = WIN;
      netSend(true);
    });
    const both = fn => Promise.all([a, z].map(fn));
    await both(p => p.waitForFunction(() => over));
    assert.deepEqual(await both(p => p.evaluate(() => arenaLayoutId)), [idx, idx]);
    await both(p => p.waitForFunction(() => !over && P.score === 0));
    const [one, two] = await both(p => p.evaluate(() => mapTest()));
    assert.deepEqual(one, two);
    assert.equal(one[0], (idx + 1) % 3);
    assert.notDeepEqual(grid[1], one[1]);
    assert.notDeepEqual(grid[2], one[2]);
    assert.ok(await a.evaluate(() => !itemGaps.size && !BX.some(b => b.gone) && !P.chanceT && P.alive));
    await z.evaluate(() => {
      toMenu();
      mainRoom.hop(2);
      $('go').click();
    });
    await z.waitForFunction(() => mainRoom.open() && mainRoom.roundShard === 2);
    assert.equal(await z.evaluate(() => arenaLayoutId), 0);
    await z.evaluate(() => {
      toMenu();
      mainRoom.hop(1);
      $('go').click();
    });
    await z.waitForFunction(() => mainRoom.open() && mainRoom.roundShard === 1);
    assert.deepEqual(await z.evaluate(() => mapTest()), one);

    await a.evaluate(() => moveTest(-70, 0));
    await z.waitForFunction(() => peerTest()?.net?.x === -70);
    assert.deepEqual(
      await z.evaluate(() => {
        toMenu();
        applyAI(0);
        $('duel').click();
        const result = [duel, remotes.size, isHost, AIs[0].off];
        toMenu();
        return result;
      }),
      [true, 0, true, false],
      'a busy public room cannot take over Claude'
    );
    await a.evaluate(() => {
      toMenu();
      return enterLobby('GR286', true, false);
    });
    await a.waitForFunction(() => lob.r?.open());
    await z.evaluate(() => enterLobby('GR286', false, false));
    await both(p => p.waitForFunction(() => lob.members.length === 2 && lob.members.some(q=>q.presence.hs)));
    assert.equal(await a.evaluate(()=>lobHost()===lob.r.myId),true);
    await a.evaluate(() => startMatch(0));
    await both(p => p.waitForFunction(() => run && lob.started && room === lob.r,null,{timeout:4000})).catch(async err=>{
      console.log('private state',await both(p=>p.evaluate(()=>[run,lob.started,room===lob.r,!!lob.r,lob.members.length,lobHost()===lob.r?.myId,!!TN])),errors);throw err;
    });
    await both(p => p.evaluate(() => moveTest(0, 0)));
    await both(p => p.waitForFunction(() => remotes.size === 1));
    assert.deepEqual(await both(p => p.evaluate(() => arenaLayoutId)), [0, 0]);
    await a.evaluate(() => {
      P.score = WIN;
      lastSend = now;
      grace = 0;
      checkWin();
    });
    await z.waitForFunction(() => peerTest()?.kills === WIN);
    await z.evaluate(() => {
      grace = 0;
      checkWin();
    });
    assert.deepEqual(await both(p => p.evaluate(() => over)), [true, true]);
    await both(p => p.waitForFunction(() => !over && P.score === 0));
    assert.deepEqual(await both(p => p.evaluate(() => arenaLayoutId)), [0, 0]);
    console.log('ok  Claude remains local, private finish forced between regular sends, private reset stable');
    assert.deepEqual(errors, []);
    console.log('ok  reconnect, frozen result, synchronized round switch, cleared effects, arena hops');
  } finally {
    await b.close();
  }
})().catch(e => {
  console.error(e);
  process.exitCode = 1;
});

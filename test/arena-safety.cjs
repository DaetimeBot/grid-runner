/* Seeded regression against the complete offline page after npm run build.
   No live accounts, network or generated fixture files. node test/arena-safety.cjs */
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({
    args: ['--mute-audio', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
  });
  try {
    const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    p.on('pageerror', e => {
      errors.push(e.message);
      console.error(e.message);
    });
    p.on('console', m => {
      if (/THREE.WebGLProgram|shader error/i.test(m.text())) errors.push(m.text());
    });
    await p.route('https://**/*', r =>
      r.request().url().endsWith('/three.min.js')
        ? r.fulfill({ path: path.join(__dirname, '..', 'public/vendor/three.min.js') })
        : r.abort()
    );
    await p.goto(pathToFileURL(path.resolve(process.argv[2] || 'game/grid-runner.html')).href);
    assert.deepEqual(errors, []);
    const summary = await p.evaluate(() => {
      let seed = 286;
      const check = (test, label) => {
        if (!test) throw new Error(label);
      };
      const realRandom = Math.random;
      const rng = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
      Math.random = rng;
      let speed = 1;
      admSpd = () => speed;
      SET.tips = false;
      SET.cam = 2;
      PROG.lv = 10;
      SND.play = () => {};
      AIs.forEach(c => {
        c.alive = false;
        c.off = true;
        clearPts(c);
      });
      const dirs = [
        [0, 1],
        [1, 0],
        [0, -1],
        [-1, 0]
      ];
      // Independent ray vs the actual inflated tower rectangles and the arena edge.
      function ray(x, z, dx, dz) {
        let m = HALF - 1 - x * dx - z * dz;
        for (const t of arenaTowers()) {
          const a = t.x - x,
            b = t.z - z,
            h = t.s / 2 + 0.7,
            d = a * dx + b * dz;
          if (d >= -h && Math.abs(a * dz - b * dx) < h) m = Math.min(m, d - h);
        }
        return m;
      }
      const res = { spawns: 0, populated: 0, forced: 0, steps: 0, layouts: [], small: [] };
      const spawnAt = (first, x, z) => {
        invT = 0;
        P.p.set(x, 0, z);
        spawn(P, first);
        const dx = Math.round(Math.sin(P.a)),
          dz = Math.round(Math.cos(P.a));
        const { x: u, z: v } = P.p;
        check(ray(u, v, dx, dz) >= 2 * 124 * 1.12 * 1.06 * speed, 'not enough forward room');
        check(ray(u, v, -dx, -dz) >= 26, 'camera obstructed');
        check(
          Math.abs((u - cam.position.x) * dx + (v - cam.position.z) * dz - (10 + 9 * Math.min(0.6, 1 - cam.aspect)) * 1.4) < 1e-5,
          'camera failed to snap'
        );
        for (const k of [0, 26, 52]) for (const s of [1, -1]) check(ray(u + dx * k, v + dz * k, dz * s, dx * s) >= 58, 'short side');
        res.spawns++;
        return [dx, dz];
      };
      const sig = () => JSON.stringify([arenaTowers(), BX.map(b => [b.id, b.x, b.z])]);
      const patterns = [];
      for (let id = 0; id < 3; id++) {
        arenaLayout(id);
        const towers = arenaTowers();
        check(towers.length === 24, 'tower count');
        let min = Infinity,
          pairs = 0,
          boxLane = Infinity;
        for (let i = 0; i < towers.length; i++) {
          const a = towers[i];
          check(twk(a.x / 70, a.z / 70) === a && hit(a.x, a.z, P, 12) === 'w', 'renderer, minimap or collision cache mismatch');
          for (const b of towers.slice(i + 1)) {
            const edge = (a.s + b.s) / 2 + 1.4;
            const gap = Math.hypot(Math.max(0, Math.abs(a.x - b.x) - edge), Math.max(0, Math.abs(a.z - b.z) - edge));
            min = Math.min(min, gap);
            if (gap < 50) {
              pairs++;
              const dx = a.x === b.x ? 1 : 0,
                dz = 1 - dx;
              for (const s of [-1, 1]) check(ray((a.x + b.x) / 2, (a.z + b.z) / 2, s * dx, s * dz) > 100, 'blocked shortcut');
            }
          }
        }
        check(min >= 45 && pairs === 4, 'spacing or shortcuts');
        check(BX.length === 24, 'pickup count');
        for (const [i, b] of BX.entries()) {
          check(b.id === i && !bxTowerAt(b.x, b.z), 'pickup position');
          for (const [dx, dz] of dirs)
            for (const off of [-4.47, 0, 4.47]) boxLane = Math.min(boxLane, ray(b.x + off * dz, b.z + off * dx, dx, dz));
        }
        check(boxLane >= 190, 'short pickup exit');
        check(!patterns.includes(sig()), 'layouts identical');
        patterns.push(sig());
        BX[0].gone = true;
        arenaLayout(id);
        check(BX[0].gone, 'repeated map snapshot reset active boxes');
        BX[0].gone = false;
        // Half first joins, half respawns beside tower faces, alternating ordinary and Speed Round.
        for (let j = 0; j < 20000; j++) {
          speed = j % 4 < 2 ? 1 : 1.25;
          const t = towers[(j >> 1) % 24],
            [ux, uz] = dirs[Math.floor(j / 48) % 4];
          spawnAt(j % 2 === 0, t.x + (ux * t.s) / 2, t.z + (uz * t.s) / 2);
          check(invT - now < 1.11, 'unnecessary grace in empty arena');
        }
        for (const factor of [1, 1.25])
          for (const boost of [false, true]) {
            speed = factor;
            spawnAt(true, 0, 0);
            P.streak = 8;
            for (let i = 0; i < 240; i++) {
              P.slipT = 1;
              step(P, 1 / 120, 0, boost);
              check(!hit(P.p.x, P.p.z, P, 12), '2-second drive collision');
              res.steps++;
            }
            P.streak = 0;
          }
        // Synthetic populated match. Actual one-unit points in long vertical and horizontal light walls.
        const n = C.length;
        for (let j = 0; j < 9; j++) {
          const p = { x: ((j % 3) - 1) * 150, z: (((j / 3) | 0) - 1) * 150 },
            pts = [];
          for (let k = 0; k < 200; k++) pts.push({ x: p.x + (j % 2 ? k : 0), z: p.z + (j % 2 ? 0 : k) });
          C.push({ alive: j !== 8, p, pts, net: { ...p, al: 1, t: now }, mines: [[p.x - 15, p.z + 20]], cells: new Map() });
        }
        for (let j = 0; j < 500; j++) {
          const [dx, dz] = spawnAt(j % 2 === 0, 449, 449);
          const { x, z } = P.p;
          check(invT - now < 1.11, 'overused crowded fallback');
          for (const o of C.slice(n)) {
            check(Math.hypot(x - o.p.x, z - o.p.z) >= 45, 'close to bike or new arrival');
            for (const p of o.pts) {
              const a = (p.x - x) * dx + (p.z - z) * dz,
                b = Math.abs((p.x - x) * dz - (p.z - z) * dx);
              check(a < 0 || a > 2 * 124 * 1.12 * 1.06 * speed || b > 1.15, 'thin trail skipped');
            }
            for (const m of o.mines) check(segD2(m[0], m[1], x, z, x + dx * 368, z + dz * 368) > 5.5 ** 2, 'mine in departure lane');
          }
          res.populated++;
        }
        C.length = n;
        // A deliberately impossible all-lanes-blocked traffic pattern still has a solid-safe recovery.
        const pts = [];
        for (let a = -430; a <= 430; a += 28)
          for (let b = -450; b <= 450; b++) {
            pts.push({ x: a, z: b }, { x: b, z: a });
          }
        C.push({ alive: false, pts, cells: new Map() });
        spawnAt(false, 449, 449);
        check(invT - now >= 2.1 && invT - now < 2.2, 'congestion protection not bounded');
        C.length = n;
        res.layouts.push({ id, gap: min, boxLane, pairs });
      }
      for (let id = 0; id < 3; id++) {
        arenaLayout(id);
        check(sig() === patterns[id], 'non-deterministic tower or box position');
        for (const h of [450, 320, 225]) {
          setArena(h);
          for (const factor of [1, 1.25]) {
            speed = factor;
            Math.random = () => 0;
            const count = arenaReserves(Math.ceil(2 * 124 * 1.12 * 1.06 * speed)).length;
            check(count > 0, 'arena has no verified fallback');
            for (const x of [h - 1, -h + 1])
              for (const z of [h - 1, -h + 1]) {
                spawnAt(false, x, z);
                res.forced++;
              }
            Math.random = rng;
            if (h < 450) for (let k = 0; k < 200; k++) spawnAt(k % 2 === 0, h - 1, h - 1);
            res.small.push([h, id, speed, count]);
          }
        }
        setArena(450);
      }
      Math.random = realRandom;
      arenaLayout(0);
      spawnAt(true, 0, 0);
      // Simulate a delayed packet whose lookback straddles grace expiry.
      const oldLag = lagOf;
      lagOf = () => 0.13;
      run = true;
      for (const source of ['spawn', 'wipe']) {
        invT = source === 'spawn' ? now - 0.05 : 0;
        P.wipeT = source === 'wipe' ? now - 0.05 : 0;
        shield = true;
        PH.length = 0;
        PH.push({ x: 0, z: 0, t: now - 0.1 }, { x: 0, z: 10, t: now });
        retro(AIs[0], { x: 0, z: 2 });
        check(shield, 'late trail hit during ' + source + ' protection');
        retro(AIs[0], { x: 0, z: 8 });
        check(!shield, 'wall ignored after ' + source + ' protection');
      }
      run = false;
      lagOf = oldLag;
      chunks();
      frame();
      return res;
    });
    console.log(JSON.stringify(summary));
    assert.deepEqual(errors, []);
    console.log(
      'PASS: tower pairs, box lanes, static and populated spawns, held boost, speed events, camera, blocked fallback, delayed packet grace and small boards'
    );
  } finally {
    await browser.close();
  }
})().catch(e => {
  console.error(e);
  process.exitCode = 1;
});

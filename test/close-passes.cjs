/* Deterministic close-pass sequences at actual tower and trail collision scales.
   Run node test/close-passes.cjs, no server needed. */
const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  vm = require('node:vm'),
  path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../game/src/js/48-close-passes.js'), 'utf8');
function fixture() {
  const awards = [],
    P = { alive: true, score: 18, p: { x: 0, z: 0 }, a: 0, e: 0.15, v: 74 },
    C = [P];
  const towers = [
    { x: 210, z: 210, s: 22 },
    { x: 280, z: 210, s: 22 },
    { x: 140, z: 70, s: 14 }
  ];
  const w = {
    P,
    C,
    SET: { tips: true },
    document: { hidden: false },
    now: 1,
    invT: 0,
    duel: false,
    tnOn: () => false,
    arenaTowers: () => towers,
    arenaLayoutId: 0,
    GS: 4,
    gk: (x, z) => (x + 300) * 1024 + z + 300,
    xpAdd: (n, why) => awards.push([n, why])
  };
  vm.runInNewContext(source, w);
  const move = (x, z, a = 0) => {
    Object.assign(P.p, { x, z });
    P.a = a;
    w.now += 0.03;
    w.closePassTick();
    assert.equal(P.score, 18, 'no extra points');
  };
  const lane = (x, z = 210) => {
    for (let i = -22; i <= 22; i += 2) move(x, z + i);
  };
  const trail = (x, z, t = 0) =>
    C.push({ alive: true, cells: new Map([[w.gk(Math.floor(x / 4), Math.floor(z / 4)), [{ x, z, cutUntil: t }]]]) });
  return { w, P, C, awards, move, lane, trail };
}
{
  const { w, P, awards, lane } = fixture();
  lane(245);
  assert.deepEqual(awards, [[3, 'Thread the Needle']]);
  assert.ok(P.e > 0.15 && P.e < 0.3);
  lane(150, 70);
  assert.equal(awards.length, 1, 'global cooldown');
  w.now += 10;
  lane(245);
  assert.equal(awards.length, 1, 'same gap cannot be farmed from either direction');
  lane(150, 70);
  assert.deepEqual(awards[1], [2, 'Close Call']);
  w.now += 70;
  P.e = 0.99;
  w.SET.tips = false;
  lane(245);
  assert.equal(P.e, 1);
  assert.deepEqual(awards[2], [3, '']);
}
{
  const { w, P, awards, lane, move } = fixture();
  lane(165, 70);
  lane(200, 210);
  move(245, 190);
  move(245, 230); // too wide, collision area, teleport
  w.invT = w.now + 3;
  lane(245);
  w.invT = 0;
  P.wipeT = w.now + 2;
  lane(245);
  P.wipeT = 0;
  w.duel = true;
  lane(245);
  w.duel = false;
  w.tnOn = () => true;
  lane(245);
  assert.equal(awards.length, 0, 'no immunity, skipped corridor, excluded modes or false hits');
}
{
  const { w, awards, move, trail } = fixture();
  trail(-6, 0);
  trail(6, 0);
  for (let i = -12; i <= 28; i += 2) move(0, i);
  assert.deepEqual(awards, [[4, 'Escape Artist']]);
  w.now += 12;
  for (let i = -12; i <= 28; i += 2) move(0, i);
  assert.equal(awards.length, 1, 'repeat escape throttled');
}
for (const mode of ['cut', 'own', 'one side', 'hidden', 'crash']) {
  const { w, P, C, awards, move, trail } = fixture();
  trail(-6, 0);
  if (mode !== 'own') trail(mode === 'one side' ? -5 : 5, 0, mode === 'cut' ? 20 : 0);
  if (mode === 'hidden') w.document.hidden = true;
  for (let i = -12; i <= 28; i += 2) {
    if (mode === 'crash' && i === 4) P.alive = false;
    move(0, i);
  }
  assert.equal(awards.length, 0, mode);
}
console.log('PASS: three clean maneuvers, cooldowns, capped boost, no score, no immunity or excluded-mode farming, cut/hidden/death cases');

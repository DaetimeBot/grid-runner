/* Run node test/turn-send.cjs. Feed the actual game sender and browser shim
   a deterministic clock. Measure when the socket would receive a corner,
   independent of drawing load, network RTT and the speed of the test PC. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
const shim = new vm.Script(source('client/shim.js'));
const net = source('game/src/js/06-network.js');
const sender = new vm.Script(net.slice(net.indexOf('let nsN ='), net.indexOf('let mainRoom =')));
const noop = () => {};
function fixture(peers = 2) {
  let clock = 1000,
    seq = 0;
  const positions = [],
    timers = new Map();
  const ctx = vm.createContext({
    window: {},
    location: { protocol: 'http:', host: 'localhost' },
    document: { addEventListener: noop },
    addEventListener: noop,
    setInterval: noop,
    clearInterval: noop,
    Date: { now: () => Math.floor(clock) },
    setTimeout(fn, wait) {
      timers.set(++seq, { fn, due: clock + wait });
      return seq;
    },
    clearTimeout(id) {
      timers.delete(id);
    },
    WebSocket: class {
      readyState = 1;
      close() {}
      send(data) {
        const msg = JSON.parse(data);
        if (msg.t === 'p') positions.push({ at: clock - 1000, patch: msg.d });
      }
    },
    LIVE: true,
    duel: false,
    over: false,
    lastSend: 0,
    remotes: { size: peers },
    P: { p: { x: 0, z: 0 }, a: 0, v: 1, score: 0, alive: true, tc: 0 },
    rnd: Math.round,
    myCol: 0,
    myName: 'Pilot',
    PROG: {},
    whNet: noop,
    bdNet: noop,
    itemOut: noop,
    FR: {},
    pingMs: () => 82,
    IS_MOBILE: false,
    shield: false,
    PF: 'd',
    aiM: 0,
    KC: 3,
    cornerOut: c => [c.tc, 1, 2],
    isHost: false,
    VC: null
  });
  shim.runInContext(ctx);
  const room = (ctx.room = ctx.window.GR_ROOT);
  room.myId = 'test';
  sender.runInContext(ctx);
  function advance(t) {
    assert(t + 1000 >= clock);
    for (;;) {
      const next = [...timers].filter(([, x]) => x.due <= 1000 + t).sort((a, b) => a[1].due - b[1].due)[0];
      if (!next) break;
      const [id, x] = next;
      timers.delete(id);
      clock = x.due;
      x.fn();
    }
    clock = 1000 + t;
    ctx.now = clock / 1000;
    ctx.P.p.x = t;
  }
  function frame(t, turn = false) {
    advance(t);
    if (turn) ctx.P.tc++;
    ctx.netSend(turn);
  }
  frame(0);
  return { frame, advance, ctx, room, positions };
}
function delay(peers, hz, atFrame, crash = false) {
  const { ctx, positions, frame } = fixture(peers);
  const t = (atFrame * 1000) / hz;
  for (let i = 1; i <= atFrame + Math.ceil(hz * 0.08); i++) {
    if (i === atFrame && crash) ctx.P.alive = false;
    frame((i * 1000) / hz, !crash && i === atFrame);
  }
  const event = positions.find(({ patch }) => (crash ? patch.me?.[4] === 0 : patch.mc?.[0] === 1));
  assert(event, 'the urgent state reaches the socket');
  return Math.round((event.at - t) * 100) / 100;
}
// Each possible turn frame within the first ordinary update interval,
// plus a death immediately after the previous position.
const waits = [];
for (const hz of [60, 90, 120, 144, 240]) {
  for (const peers of [2, 7]) {
    const phases = Math.ceil((peers === 2 ? 0.033 : 0.05) * hz);
    const delays = Array.from({ length: phases }, (_, i) => delay(peers, hz, i + 1));
    const crash = delay(peers, hz, 1, true);
    console.log(hz + ' Hz, ' + (peers + 1) + ' riders (ms):', JSON.stringify({ turn: delays, crash }));
    waits.push(...delays, crash);
  }
}
function afterTraffic(kind, urgent) {
  const { frame, advance, room, positions } = fixture();
  const t = urgent ? 17 : 34;
  advance(t - 1);
  if (kind === 'ping') room.pingNow();
  else room.emit('derez', {});
  frame(t, urgent);
  advance(t + 40);
  return positions[1].at - t;
}
for (const [peers, interval] of [
  [2, 33],
  [7, 50]
]) {
  const { positions, frame } = fixture(peers);
  frame(interval - 1);
  assert.equal(positions.length, 1, 'regular presence is still paced');
  frame(interval + 1);
  assert.equal(positions.length, 2);
}
{
  const { ctx, positions, frame, advance } = fixture();
  ctx.LIVE = false;
  frame(7, true);
  advance(25);
  assert.equal(positions.length, 1, 'local games keep their previous cadence');
}
const extra = ['ping', 'event'].flatMap(kind => [afterTraffic(kind, true), afterTraffic(kind, false)]);
console.log('Additional send wait (ms) after ping then event, urgent/ordinary:', extra);
assert(
  waits.every(ms => ms >= 0 && ms <= 12),
  'turns and crashes use only the 12 ms presence guard'
);
assert.deepEqual(extra, [0, 0, 0, 0], 'control messages do not consume a position slot');
{
  const { frame, advance, room, positions } = fixture();
  advance(3);
  room.presence({ tn: [1, 2, 3] });
  frame(7, true);
  advance(11);
  assert.equal(positions.length, 1);
  advance(12);
  assert.equal(positions.length, 2);
  assert.deepEqual(positions[1].patch.tn, [1, 2, 3]);
  assert.equal(positions[1].patch.mc[0], 1);
  advance(38);
  assert.equal(positions.length, 2, 'no duplicate after overtaking an ordinary update');
  frame(41);
  assert.equal(positions.length, 2, 'ordinary updates keep the 30 ms socket guard');
  advance(42);
  assert.equal(positions.length, 3);
}
{
  const { frame, room, positions, advance } = fixture();
  frame(6, true);
  room.setRound({ id: 71, layout: 2 }, true);
  room.hop(2);
  room.hop(1);
  room.setRound({ id: 71, layout: 2 }, true);
  assert.equal(room.layout, 2, 'returning before a hop completes still restores the map');
  advance(32);
  assert.equal(positions.length, 1, 'a pending turn does not leak to a new socket');
}
{
  const { room, advance } = fixture();
  room.pingNow();
  advance(80);
  room.rx('{"t":"k"}');
  room.pingNow();
  advance(220);
  room.rx('{"t":"k"}');
  assert.equal(room.rtt, 98, 'same 70/30 smoothing on 80 and 140 ms');
  assert.equal(room.jit, 60);
  room.pingNow();
  room.hop(1);
  assert.equal(room.rtt, 98, 'a no-op hop retains its measurement');
  room.hop(2);
  assert.deepEqual([room.rtt, room.jit, room.pingAt], [0, 0, 0], 'a new arena measures its own RTT');
  room.myId = 'new';
  room.pingNow();
  advance(295);
  room.rx('{"t":"k"}');
  assert.equal(room.rtt, 75);
}
console.log('PASS: ' + waits.length + ' urgent cases, message isolation, timer coalescing and ping');

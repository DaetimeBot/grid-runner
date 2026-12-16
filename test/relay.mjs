/* Relay protocol tests. Start the site first (npm run dev, or wrangler dev --port 8799), then:
     BASE=ws://localhost:8799 node test/relay.mjs
   Needs Node 22 or newer (built-in WebSocket). Add SLOW=1 to also test waking from sleep (takes about 25 seconds). */
const BASE = process.env.BASE || 'ws://localhost:8799';
let fails = 0, passes = 0;
const ok = (c, m, x) => { if (c) { passes++; console.log('  ok  ', m); } else { fails++; console.log('  FAIL', m, x === undefined ? '' : JSON.stringify(x)); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rnd = () => Math.random().toString(36).slice(2, 8);

class C {
  constructor(room, ip) {
    this.msgs = [];
    this.closed = null;
    this.ws = new WebSocket(`${BASE}/ws?r=${room}`, ip ? { headers: { 'CF-Connecting-IP': ip } } : undefined);
    this.opened = new Promise((res) => { this.ws.onopen = () => res(true); this.ws.onerror = () => res(false); });
    this.ws.onmessage = (e) => { try { this.msgs.push(JSON.parse(e.data)); } catch (x) {} };
    this.ws.onclose = (e) => { this.closed = e.code; };
  }
  send(o) { this.ws.send(typeof o === 'string' ? o : JSON.stringify(o)); }
  async wait(pred, ms = 2000) {
    const t0 = Date.now();
    for (;;) {
      const m = this.msgs.find(pred);
      if (m) return m;
      if (Date.now() - t0 > ms) return null;
      await sleep(15);
    }
  }
  async hello(p, u) {
    await this.opened;
    this.send({ t: 'h', u: u || 'u' + rnd(), p: p || { nm: 'Rider', col: 0x19e6ff, me: [0, 0, 0, 74, 1, 0, 0] } });
    const w = await this.wait((m) => m.t === 'w');
    this.id = w && w.id;
    return w;
  }
  close() { try { this.ws.close(); } catch (e) {} }
}

const room = 'main-' + (1 + Math.floor(Math.random() * 8)); /* a random arena so reruns start empty */
console.log('arena', room);

(async () => {
  /* ---- basics ---- */
  const a = new C(room), b = new C(room);
  const wa = await a.hello({ nm: 'Alice', col: 0x57ff7a, me: [1, 2, 0.5, 74, 1, 3, 1], hp: 1, pf: 'd' }, 'alicealice');
  ok(wa && wa.t === 'w' && wa.id && wa.peers.length === 0, 'first rider gets a welcome with no peers', wa);
  const wb = await b.hello({ nm: 'Bob', col: 0xff4d4d, me: [5, 6, 1, 74, 1, 0, 0] }, 'bobbobbob');
  ok(wb && wb.peers.length === 1 && wb.peers[0].id === a.id && wb.peers[0].p.nm === 'Alice' && wb.peers[0].p.me[0] === 1 && wb.peers[0].by === 'alicealice', 'second rider is told about the first (name, position, id)', wb);
  const ja = await a.wait((m) => m.t === 'j' && m.id === b.id);
  ok(ja && ja.p.nm === 'Bob', 'first rider is told when the second joins', ja);

  /* ---- presence ---- */
  a.msgs.length = 0; b.msgs.length = 0;
  a.send({ t: 'p', d: { me: [10, 20, 1, 80, 1, 4, 2], ai: [1, 2, 3, 4, 5, 6, 7] } });
  const ub = await b.wait((m) => m.t === 'u');
  ok(ub && ub.u[0][0] === a.id && ub.u[0][1].me[0] === 10 && ub.u[0][1].ai.length === 7, 'presence reaches the other rider', ub);
  await sleep(150);
  ok(!a.msgs.some((m) => m.t === 'u'), 'you do not receive your own presence');
  /* batching: many quick updates become few messages carrying the newest values */
  b.msgs.length = 0;
  for (let i = 0; i < 20; i++) a.send({ t: 'p', d: { me: [i, i, 0, 70, 1, 0, 0] } });
  await sleep(300);
  const ups = b.msgs.filter((m) => m.t === 'u');
  const last = ups[ups.length - 1];
  ok(ups.length >= 1 && ups.length <= 8 && last.u[0][1].me[0] === 19, '20 quick updates arrive as a few batches ending on the newest', { batches: ups.length, last: last && last.u[0][1].me });
  /* values are clamped / cleaned */
  b.msgs.length = 0;
  a.send({ t: 'p', d: { me: [1e9, -1e9, 'x', 999999, 1, 9999999, -5], col: -3, hs: 'yes', nm: 'fuck', evil: 'x', pf: 'zzz' } });
  const cl = await b.wait((m) => m.t === 'u');
  const pc = cl && cl.u[0][1];
  ok(pc && pc.me[0] === 1500 && pc.me[1] === -1500 && pc.me[2] === 0 && pc.me[3] === 500 && pc.me[5] === 100000 && pc.me[6] === 0 && pc.col === 0 && pc.hs === 1 && pc.nm === '' && pc.pf === '' && !('evil' in pc), 'out-of-range values are clamped, bad names blanked, unknown keys dropped', pc);

  /* level, trail style, friend code and ping travel with presence and are cleaned like everything else */
  await sleep(120);
  b.msgs.length = 0;
  a.send({ t: 'p', d: { me: [1, 2, 0, 70, 1, 0, 0], lv: 57, ts: 3, fc: 'ABCDE2', pg: 45 } });
  const lp = await b.wait((m) => m.t === 'u');
  const pl = lp && lp.u[0][1];
  ok(pl && pl.lv === 57 && pl.ts === 3 && pl.fc === 'ABCDE2' && pl.pg === 45, 'level, trail style, friend code and ping reach the other rider', pl);
  await sleep(120);
  b.msgs.length = 0;
  a.send({ t: 'p', d: { me: [1, 2, 0, 70, 1, 0, 0], ts: 8 } });
  const lt8 = await b.wait((m) => m.t === 'u');
  ok(lt8 && lt8.u[0][1].ts === 8, 'the Scanline, Circuit, Holo and Synapse trail styles (5 to 8) reach the other rider as they are, not as God (2.27)', lt8 && lt8.u[0][1]);
  await sleep(120);
  b.msgs.length = 0;
  a.send({ t: 'p', d: { me: [1, 2, 0, 70, 1, 0, 0], lv: 9999, ts: 99, fc: '<script>', pg: -7 } });
  const lq = await b.wait((m) => m.t === 'u');
  const pq = lq && lq.u[0][1];
  ok(pq && pq.lv === 100 && pq.ts === 31 && pq.fc === '' && pq.pg === 0, 'out-of-range level, style and ping are clamped and a bad friend code is blanked', pq);
  await sleep(120);
  b.msgs.length = 0;
  a.send({ t: 'p', d: { me: [1, 2, 0, 70, 1, 0, 0], lv: 'x', ts: 'y', fc: 'ABCDEI', pg: 'z' } });
  const lr = await b.wait((m) => m.t === 'u');
  const pr = lr && lr.u[0][1];
  ok(pr && pr.lv === 0 && pr.ts === 0 && pr.fc === '' && pr.pg === 0, 'non-numbers become zero and a code with a letter that is never used (I) is blanked', pr);

  /* bike glow and derez burst (2.7) travel with presence and are clamped like the rest */
  await sleep(120);
  b.msgs.length = 0;
  a.send({ t: 'p', d: { me: [1, 2, 0, 70, 1, 0, 0], gf: 6, bf: 3 } });
  const gp = await b.wait((m) => m.t === 'u');
  const gq = gp && gp.u[0][1];
  ok(gq && gq.gf === 6 && gq.bf === 3, 'glow and burst reach the other rider', gq);
  await sleep(120);
  b.msgs.length = 0;
  a.send({ t: 'p', d: { me: [1, 2, 0, 70, 1, 0, 0], gf: 999, bf: -4 } });
  const gr = await b.wait((m) => m.t === 'u');
  const gs = gr && gr.u[0][1];
  ok(gs && gs.gf === 31 && gs.bf === 0, 'out-of-range glow and burst are clamped', gs);
  await sleep(120);
  b.msgs.length = 0;
  a.send({ t: 'p', d: { me: [1, 2, 0, 70, 1, 0, 0], gf: 'x', bf: { a: 1 } } });
  const gt = await b.wait((m) => m.t === 'u');
  const gu = gt && gt.u[0][1];
  ok(gu && gu.gf === 0 && gu.bf === 0, 'non-numbers become zero', gu);

  /* item boxes (2.8): pick-up counter, mines, Pulse and Phase travel with presence and are clamped */
  await sleep(120);
  b.msgs.length = 0;
  a.send({ t: 'p', d: { me: [1, 2, 0, 70, 1, 0, 0], ib: [12, 7], mn: [3, 10.5, -20, 30, 40], pu: [4, 55, -66], ph: 1 } });
  const ip = await b.wait((m) => m.t === 'u');
  const iq = ip && ip.u[0][1];
  ok(iq && JSON.stringify(iq.ib) === '[12,7]' && JSON.stringify(iq.mn) === '[3,10.5,-20,30,40]' && JSON.stringify(iq.pu) === '[4,55,-66]' && iq.ph === 1, 'box pick-up, mines, Pulse and Phase reach the other rider', iq);
  await sleep(120);
  b.msgs.length = 0;
  a.send({ t: 'p', d: { me: [1, 2, 0, 70, 1, 0, 0], ib: [5000, 999], mn: [-4, 99999, -99999], pu: [-1, 1e9, -1e9], ph: 7 } });
  const ir = await b.wait((m) => m.t === 'u');
  const is = ir && ir.u[0][1];
  ok(is && JSON.stringify(is.ib) === '[999,23]' && JSON.stringify(is.mn) === '[0,1500,-1500]' && JSON.stringify(is.pu) === '[0,1500,-1500]' && is.ph === 1, 'out-of-range values are clamped', is);
  await sleep(120);
  b.msgs.length = 0;
  a.send({ t: 'p', d: { me: [1, 2, 0, 70, 1, 0, 0], ib: [1, 2, 3], mn: [1, 2], pu: [1, 2], ph: 0 } });
  const it = await b.wait((m) => m.t === 'u');
  const iu = it && it.u[0][1];
  ok(iu && iu.ib === 0 && iu.mn === 0 && iu.pu === 0 && iu.ph === 0, 'lists of the wrong length become zero', iu);
  await sleep(120);
  b.msgs.length = 0;
  a.send({ t: 'p', d: { me: [1, 2, 0, 70, 1, 0, 0], mn: [1, 1, 1, 1, 1, 1, 1, 1, 1], ib: 'x', pu: { a: 1 } } });
  const iv = await b.wait((m) => m.t === 'u');
  const iw = iv && iv.u[0][1];
  ok(iw && iw.mn === 0 && iw.ib === 0 && iw.pu === 0, 'more than three mines, and non-lists, become zero', iw);

  /* new items (2.12): Laser, Trail Wipe, Slow Zone and Decoy travel with presence and are clamped */
  await sleep(120);
  b.msgs.length = 0;
  a.send({ t: 'p', d: { me: [1, 2, 0, 70, 1, 0, 0], lz: [5, 10.5, -20, 1.57], wi: 9, sz: [30, -40], dc: [6, 1, 2, 3, 74] } });
  const j1 = await b.wait((m) => m.t === 'u');
  const j2 = j1 && j1.u[0][1];
  ok(j2 && JSON.stringify(j2.lz) === '[5,10.5,-20,1.57]' && j2.wi === 9 && JSON.stringify(j2.sz) === '[30,-40]' && JSON.stringify(j2.dc) === '[6,1,2,3,74]', 'Laser, Trail Wipe, Slow Zone and Decoy reach the other rider', j2);
  await sleep(120);
  b.msgs.length = 0;
  a.send({ t: 'p', d: { me: [1, 2, 0, 70, 1, 0, 0], lz: [5000, 1e9, -1e9, 99], wi: -3, sz: [1e9, 1e9], dc: [-1, 1e9, -1e9, -99, 5000] } });
  const j3 = await b.wait((m) => m.t === 'u');
  const j4 = j3 && j3.u[0][1];
  ok(j4 && JSON.stringify(j4.lz) === '[999,1500,-1500,10]' && j4.wi === 0 && JSON.stringify(j4.sz) === '[1500,1500]' && JSON.stringify(j4.dc) === '[0,1500,-1500,-10,200]', 'the new item values are clamped', j4);
  await sleep(120);
  b.msgs.length = 0;
  a.send({ t: 'p', d: { me: [1, 2, 0, 70, 1, 0, 0], lz: [1, 2], sz: 'x', dc: { a: 1 } } });
  const j5 = await b.wait((m) => m.t === 'u');
  const j6 = j5 && j5.u[0][1];
  ok(j6 && j6.lz === 0 && j6.sz === 0 && j6.dc === 0, 'lists of the wrong length become zero', j6);

  /* the bots' items (2.70): the rider who hosts the bots sends ax (6 numbers per bot) and am (the bots' mines, 3 numbers each) */
  await sleep(120);
  b.msgs.length = 0;
  a.send({ t: 'p', d: { me: [1, 2, 0, 70, 1, 0, 0], ax: [3, -17, 10.5, -20, 1.57, 1, 0, 0, 0, 0, 0, 0], am: [0, 26, 0, 2, -40, 5] } });
  const k1 = await b.wait((m) => m.t === 'u');
  const k2 = k1 && k1.u[0][1];
  ok(k2 && JSON.stringify(k2.ax) === '[3,-17,10.5,-20,1.57,1,0,0,0,0,0,0]' && JSON.stringify(k2.am) === '[0,26,0,2,-40,5]', "the bots' item events and mines reach the other rider", k2);
  await sleep(120);
  b.msgs.length = 0;
  a.send({ t: 'p', d: { me: [1, 2, 0, 70, 1, 0, 0], ax: [5000, -99, 1e9, -1e9, 99, 7], am: [9, 1e9, -1e9] } });
  const k3 = await b.wait((m) => m.t === 'u');
  const k4 = k3 && k3.u[0][1];
  ok(k4 && JSON.stringify(k4.ax) === '[999,-24,1500,-1500,10,3]' && JSON.stringify(k4.am) === '[3,1500,-1500]', "the bots' item values are clamped", k4);
  await sleep(120);
  b.msgs.length = 0;
  a.send({ t: 'p', d: { me: [1, 2, 0, 70, 1, 0, 0], ax: Array(30).fill(0), am: [1, 2] } });
  const k5 = await b.wait((m) => m.t === 'u');
  const k6 = k5 && k5.u[0][1];
  ok(k6 && k6.ax === 0 && k6.am === 0, 'too many bots, or a broken mine list, become zero', k6);

  /* 2.86: one serial and at most one timed opening per rider or bot. */
  for (const [jp, br, valid] of [
    [[999,1,2,3,4], [0,21,-30,2200,4,-10,40,500], true],
    [[2,3], [0,0,0,500,0,1,2,500], false],
    [[1,2,'3',4,5], [4,451,0,1000], false],
    [null, [0,21,-30,2201], false]
  ]) {
    await sleep(120);
    b.msgs.length = 0;
    a.send({ t:'p', d:{jp,br,ax:[3,12,0,0,0,0]} });
    const buf = await b.wait(m => m.t === 'u');
    const patch = buf?.u[0][1];
    ok(patch && patch.ax[1] === 12 && JSON.stringify(patch.jp) === JSON.stringify(valid ? jp : 0) && JSON.stringify(patch.br) === JSON.stringify(valid ? br : 0), 'jump, Overcharge and temporary gap validation', patch);
  }

  /* tournament (2.9): the host's stage, riders, results, champion and prize travel with presence and are cleaned */
  await sleep(120);
  b.msgs.length = 0;
  a.send({ t: 'p', d: { me: [1, 2, 0, 70, 1, 0, 0], tn: [1, 2, 7, 10], tr: ['abc_1', 'Def-2'], te: ['abc_1'], tz: ['Def-2', 14, 'Dee', 'abc_1', 3, 'Abe'], tw: '', tp: '1G Cart' } });
  const tq = await b.wait((m) => m.t === 'u');
  const tr = tq && tq.u[0][1];
  ok(tr && JSON.stringify(tr.tn) === '[1,2,7,10]' && JSON.stringify(tr.tr) === '["abc_1","Def-2"]' && JSON.stringify(tr.te) === '["abc_1"]' && JSON.stringify(tr.tz) === '["Def-2",14,"Dee","abc_1",3,"Abe"]' && tr.tw === '' && tr.tp === '1G Cart', 'tournament stage, riders, results and prize reach the other rider', tr);
  await sleep(120);
  b.msgs.length = 0;
  a.send({ t: 'p', d: { me: [1, 2, 0, 70, 1, 0, 0], tn: [9, -3, 5000, 99], tr: ['ok_1', 'bad id!', 5, '<x>'], te: 'x', tz: ['a', 500, 'N', 'b', -4, 'M'], tw: 'x y', tp: 'z'.repeat(90) } });
  const ts = await b.wait((m) => m.t === 'u');
  const tt = ts && ts.u[0][1];
  ok(tt && JSON.stringify(tt.tn) === '[3,0,999,30]' && JSON.stringify(tt.tr) === '["ok_1"]' && JSON.stringify(tt.te) === '[]' && JSON.stringify(tt.tz) === '["a",99,"N","b",0,"M"]' && tt.tw === '' && tt.tp.length === 40, 'out-of-range tournament values are clamped and bad ids dropped', tt);
  await sleep(120);
  b.msgs.length = 0;
  a.send({ t: 'p', d: { me: [1, 2, 0, 70, 1, 0, 0], tn: [1, 2, 3], tz: ['a', 1] } });
  const tu = await b.wait((m) => m.t === 'u');
  const tv = tu && tu.u[0][1];
  ok(tv && tv.tn === 0 && JSON.stringify(tv.tz) === '[]', 'a tournament list of the wrong length is dropped', tv);

  /* credits (2.14): a rider's pledge and the host's pool, prize value and snapshot of who pledged what */
  await sleep(120);
  b.msgs.length = 0;
  a.send({ t: 'p', d: { me: [1, 2, 0, 70, 1, 0, 0], cp: 50, tq: 150, tv: 100, tj: ['abc_1', 100, 'Def-2', 50] } });
  const crq = await b.wait((m) => m.t === 'u');
  const crr = crq && crq.u[0][1];
  ok(crr && crr.cp === 50 && crr.tq === 150 && crr.tv === 100 && JSON.stringify(crr.tj) === '["abc_1",100,"Def-2",50]', 'a pledge, the pool, the prize value and the pledge list reach the other rider', crr);
  await sleep(120);
  b.msgs.length = 0;
  a.send({ t: 'p', d: { me: [1, 2, 0, 70, 1, 0, 0], cp: -5, tq: 99999999999, tv: 5000, tj: ['abc_1', 99999999, 'bad id!', 7] } });
  const crs = await b.wait((m) => m.t === 'u');
  const crt = crs && crs.u[0][1];
  ok(crt && crt.cp === 0 && crt.tq === 12000000 && crt.tv === 1000 && JSON.stringify(crt.tj) === '["abc_1",1000000,"",7]', 'out-of-range credit values are clamped and bad ids dropped', crt);
  await sleep(120);
  b.msgs.length = 0;
  a.send({ t: 'p', d: { me: [1, 2, 0, 70, 1, 0, 0], cp: 'x', tq: null, tv: {}, tj: ['abc_1', 5, 'only one'] } });
  const cru = await b.wait((m) => m.t === 'u');
  const crv = cru && cru.u[0][1];
  ok(crv && crv.cp === 0 && crv.tq === 0 && crv.tv === 0 && JSON.stringify(crv.tj) === '[]', 'text or odd-length credit values are reduced to nothing', crv);

  /* streak and shield flag: other riders draw the streak effects from these */
  await sleep(120);
  b.msgs.length = 0;
  a.send({ t: 'p', d: { me: [1, 2, 0, 70, 1, 3, 14], sd: 1 } });
  const ls = await b.wait((m) => m.t === 'u');
  const ps = ls && ls.u[0][1];
  ok(ps && ps.me[6] === 14 && ps.sd === 1, 'streak count and shield-ready flag reach the other rider', ps);
  await sleep(120);
  b.msgs.length = 0;
  a.send({ t: 'p', d: { me: [1, 2, 0, 70, 1, 3, 999999], sd: 'yes' } });
  const lt = await b.wait((m) => m.t === 'u');
  const pt = lt && lt.u[0][1];
  ok(pt && pt.me[6] === 10000 && pt.sd === 1, 'a huge streak is clamped and the shield flag is a plain 0 or 1', pt);

  /* ---- events ---- */
  b.msgs.length = 0;
  a.send({ t: 'e', k: 'derez', d: { to: b.id, n: 'Alice' } });
  const dz = await b.wait((m) => m.t === 'e' && m.k === 'derez');
  ok(dz && dz.d.to === b.id && dz.d.n === 'Alice' && dz.f === a.id, 'derez credit reaches the rider it names', dz);
  b.msgs.length = 0;
  a.send({ t: 'e', k: 'derez', d: { to: 'zzzzzz', n: 'Alice' } });
  await sleep(200);
  ok(!b.msgs.some((m) => m.k === 'derez'), 'derez for someone who is not here is dropped');
  a.send({ t: 'e', k: 'chat', d: { t: 'gg  well\u0000 played‮' } });
  const ch = await b.wait((m) => m.k === 'chat');
  ok(ch && ch.d.t === 'gg well played', 'chat text is cleaned (control characters, spacing)', ch);
  await sleep(1300);
  a.send({ t: 'e', k: 'chat', d: { t: 'you fucking noob, shit' } });
  const ch2 = await b.wait((m) => m.k === 'chat' && m.d.t !== 'gg well played');
  ok(ch2 && !/fuck|shit/i.test(ch2.d.t) && /noob/.test(ch2.d.t), 'chat filter masks the bad words and keeps the rest', ch2);
  await sleep(1300);
  a.send({ t: 'e', k: 'chat', d: { t: 'x'.repeat(400) } });
  const ch3 = await b.wait((m) => m.k === 'chat' && m.d.t.startsWith('xxx'));
  ok(ch3 && ch3.d.t.length === 100, 'chat is cut to 100 characters', ch3 && ch3.d.t.length);
  b.msgs.length = 0;
  a.send({ t: 'e', k: 'kf', d: { t: 'k', v: 'Alice', vc: 255, vp: a.id, k: 'Bob', kc: 16711680, kp: b.id, vd: 'd', junk: '<script>', big: 'x'.repeat(100) } });
  const kf = await b.wait((m) => m.k === 'kf');
  ok(kf && kf.d.t === 'k' && kf.d.v === 'Alice' && kf.d.k === 'Bob' && !('junk' in kf.d) && !('big' in kf.d), 'killfeed events keep only the fields the game reads', kf);
  b.msgs.length = 0;
  a.send({ t: 'e', k: 'go', d: { c: 'ABCDE', g: [2, 1] } });
  a.send({ t: 'e', k: 'invite', d: { to: ['x'], c: 'ABCDE' } });
  a.send({ t: 'e', k: 'whatever', d: { x: 1 } });
  await sleep(250);
  ok(!b.msgs.some((m) => m.t === 'e'), 'match-start in the public arena, invites and unknown events are dropped');

  /* ---- names ---- */
  const nn = new C(room);
  const wn = await nn.hello({ nm: 'N1gger', col: 1, me: 0 });
  const nn2 = new C(room);
  const wn2 = await nn2.hello({ nm: 'Nigeria', col: 1, me: 0 });
  ok(wn && wn2 && wn2.peers.find((p) => p.id === nn.id).p.nm === '', 'a slur is removed from a name even with look-alike characters');
  const w3 = new C(room); await w3.hello({ nm: 'Nigeria', col: 1, me: 0 });
  ok(w3.msgs.find((m) => m.t === 'w').peers.find((p) => p.id === nn2.id).p.nm === 'Nigeria', 'an ordinary name that only contains part of a bad word is kept');
  nn.close(); nn2.close(); w3.close();

  /* ---- keepalive, leave ---- */
  a.msgs.length = 0;
  a.send({ t: 'k' });
  ok(!!(await a.wait((m) => m.t === 'k')), 'keepalive is answered');
  b.msgs.length = 0;
  const aid = a.id;
  a.close();
  const lv = await b.wait((m) => m.t === 'l' && m.id === aid);
  ok(!!lv, 'the others are told when a rider leaves');

  /* ---- limits ---- */
  const big = new C(room);
  await big.hello();
  big.send(JSON.stringify({ t: 'p', d: { nm: 'x'.repeat(3500) } }));
  await sleep(200);
  ok(big.closed === null, 'a 3.5 KB message that is not a voice handshake is ignored, the connection stays', big.closed);
  big.send(JSON.stringify({ t: 'p', d: { nm: 'x'.repeat(7000) } }));
  await sleep(300);
  ok(big.closed === 1009, 'an oversized message closes the connection', big.closed);
  const junk = new C(room); await junk.hello();
  for (let i = 0; i < 30; i++) junk.send('not json ' + i);
  await sleep(300);
  ok(junk.closed === null, 'a little junk is tolerated');
  junk.close();

  /* ---- AI riders: the host's mask ("an", one bit per bot) is passed on as a whole number from 0 to 15 ---- */
  {
    const hp = { nm: 'H', col: 0x19e6ff, me: [0, 0, 0, 74, 1, 0, 0], an: 5 };
    const h1 = new C(room), h2 = new C(room);
    await h1.hello({ ...hp, nm: 'AH1' }); await h2.hello({ ...hp, nm: 'AH2', an: 99 });
    const wa = h2.msgs.find((m) => m.t === 'w');
    ok(wa && wa.peers.find((x) => x.id === h1.id).p.an === 5, 'the AI mask is passed on', wa && wa.peers.map((x) => x.p.an));
    h1.send({ t: 'p', d: { an: 12 } });
    ok(await h2.wait((m) => m.t === 'u' && m.u.some((x) => x[0] === h1.id && x[1].an === 12)), 'a change reaches the others');
    h1.send({ t: 'p', d: { an: 99 } }); h1.send({ t: 'p', d: { an: -3 } }); h1.send({ t: 'p', d: { an: 'x' } });
    await sleep(250);
    const seen = h2.msgs.filter((m) => m.t === 'u').flatMap((m) => m.u.filter((x) => x[0] === h1.id && 'an' in x[1]).map((x) => x[1].an));
    ok(seen.every((v) => Number.isInteger(v) && v >= 0 && v <= 15) && h1.closed === null, 'out-of-range or odd values are clamped to 0-15', seen);
    h1.close(); h2.close();
  }

  /* ---- turn corners: "mc" (a rider's last corners) and "ac" (the host's bots) pass through as numbers inside fixed limits ---- */
  {
    const h1 = new C(room), h2 = new C(room);
    await h1.hello({ nm: 'CN1', col: 0x19e6ff, me: [0, 0, 0, 74, 1, 0, 0], mc: [5, 0, 0, 0, 0, -10.5, 20.25] });
    await h2.hello({ nm: 'CN2', col: 0x19e6ff, me: [0, 0, 0, 74, 1, 0, 0] });
    const wc = h2.msgs.find((m) => m.t === 'w');
    const pc = wc && wc.peers.find((x) => x.id === h1.id);
    ok(pc && Array.isArray(pc.p.mc) && pc.p.mc.length === 7 && pc.p.mc[0] === 5 && pc.p.mc[5] === -10.5, 'corners are passed on', pc && pc.p.mc);
    h1.send({ t: 'p', d: { mc: [1234, 99999, -99999, 'x', null, 3, 4], ac: [1, 1, 2, 3, 4, 2, 0, 0, 0, 0, 7, 5, 5, 5, 5, 3, 1, 1, 1, 1] } });
    await sleep(250);
    const us = h2.msgs.filter((m) => m.t === 'u').flatMap((m) => m.u.filter((x) => x[0] === h1.id).map((x) => x[1]));
    const mcs = us.filter((x) => 'mc' in x).map((x) => x.mc), acs = us.filter((x) => 'ac' in x).map((x) => x.ac);
    ok(mcs.length && mcs.every((a) => Array.isArray(a) && a.every((v) => typeof v === 'number' && Number.isFinite(v)) && a[0] <= 999 && a.slice(1).every((v) => Math.abs(v) <= 1500)), 'odd corner values are clamped to numbers inside the arena', mcs);
    ok(acs.length && acs.every((a) => a.length === 20 && a.every((v) => Number.isFinite(v))), 'the bots\' corners pass on, 20 numbers', acs);
    h1.send({ t: 'p', d: { mc: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], ac: new Array(30).fill(1) } });
    await sleep(250);
    const bad = h2.msgs.filter((m) => m.t === 'u').flatMap((m) => m.u.filter((x) => x[0] === h1.id && ('mc' in x[1] || 'ac' in x[1])).map((x) => x[1])).slice(-1)[0];
    ok(bad && bad.mc === 0 && bad.ac === 0 && h1.closed === null, 'a list that is too long is dropped, not stored', bad);
    h1.close(); h2.close();
  }

  /* ---- voice handshake ("rtc"): only between two riders who both have voice on, only to the one it is for ---- */
  {
    const vp = { nm: 'V', col: 0x19e6ff, me: [0, 0, 0, 74, 1, 0, 0], vc: 1 };
    const v1 = new C(room), v2 = new C(room), v3 = new C(room), v4 = new C(room);
    await v1.hello({ ...vp, nm: 'V1' }); await v2.hello({ ...vp, nm: 'V2', vc: 7 }); await v3.hello({ ...vp, nm: 'V3' }); await v4.hello({ ...vp, nm: 'V4', vc: 0 });
    const w4 = v4.msgs.find((m) => m.t === 'w'), j4 = v1.msgs.find((m) => m.t === 'j' && m.id === v4.id);
    ok(w4 && w4.peers.find((x) => x.id === v2.id).p.vc === 1 && j4 && j4.p.vc === 0, 'the voice flag is passed on as 0 or 1 (7 becomes 1)', [w4 && w4.peers.map((x) => x.p.vc), j4 && j4.p.vc]);
    const SDP = 'v=0\r\no=- 1 2 IN IP4 127.0.0.1\r\ns=-\r\nt=0 0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n';
    v1.send({ t: 'e', k: 'rtc', d: { to: v2.id, g: 'abc12345', o: SDP, evil: 'x', n: 'y' } });
    const got = await v2.wait((m) => m.t === 'e' && m.k === 'rtc');
    ok(got && got.f === v1.id && got.d.g === 'abc12345' && got.d.o === SDP && Object.keys(got.d).sort().join() === 'g,o', 'an offer reaches the rider it is for, stripped to its known fields', got);
    await sleep(150);
    ok(!v3.msgs.some((m) => m.k === 'rtc') && !v4.msgs.some((m) => m.k === 'rtc') && !v1.msgs.some((m) => m.k === 'rtc'), 'nobody else (and not the sender) gets it');
    v2.send({ t: 'e', k: 'rtc', d: { to: v1.id, g: 'abc12345', a: SDP } });
    const ans = await v1.wait((m) => m.k === 'rtc');
    ok(ans && ans.f === v2.id && ans.d.a === SDP, 'the answer comes back', ans);
    v1.send({ t: 'e', k: 'rtc', d: { to: v2.id, g: 'abc12345', c: 'candidate:1 1 udp 2122260223 10.0.0.2 5000 typ host' } });
    v1.send({ t: 'e', k: 'rtc', d: { to: v2.id, g: 'abc12345', b: 1 } });
    await sleep(250);
    ok(v2.msgs.filter((m) => m.k === 'rtc').length === 3 && v2.msgs.filter((m) => m.k === 'rtc').some((m) => m.d.b === 1) && v2.msgs.some((m) => m.k === 'rtc' && m.d.c), 'candidates and goodbyes are passed on too');
    const n0 = v3.msgs.length + v4.msgs.length + v2.msgs.length;
    v1.send({ t: 'e', k: 'rtc', d: { to: v4.id, g: 'abc12345', o: SDP } });      /* the target has voice off */
    v4.send({ t: 'e', k: 'rtc', d: { to: v1.id, g: 'abc12345', o: SDP } });      /* the sender has voice off */
    v1.send({ t: 'e', k: 'rtc', d: { to: 'nobody1', g: 'abc12345', o: SDP } });   /* nobody by that id */
    v1.send({ t: 'e', k: 'rtc', d: { to: v1.id, g: 'abc12345', o: SDP } });       /* to itself */
    v1.send({ t: 'e', k: 'rtc', d: { to: v3.id, g: 'x', o: SDP } });              /* bad generation id */
    v1.send({ t: 'e', k: 'rtc', d: { to: v3.id, g: 'abc12345', o: 'hello' } });   /* not an SDP */
    v1.send({ t: 'e', k: 'rtc', d: { to: v3.id, g: 'abc12345', o: SDP + 'a'.repeat(4600) } }); /* too long */
    v1.send({ t: 'e', k: 'rtc', d: { to: v3.id, g: 'abc12345', c: 'nope' } });
    v1.send({ t: 'e', k: 'rtc', d: { to: v3.id, g: 'abc12345' } });
    v1.send({ t: 'e', k: 'rtc', d: 'string' });
    await sleep(300);
    ok(v3.msgs.length + v4.msgs.length + v2.msgs.length === n0 && !v1.msgs.some((m) => m.k === 'rtc' && m.d.o) && v1.closed === null, 'bad or unwanted handshakes are dropped without trouble');
    v4.send({ t: 'p', d: { vc: 1 } });
    await v1.wait((m) => m.t === 'u' && m.u.some((x) => x[0] === v4.id && x[1].vc === 1));
    v1.send({ t: 'e', k: 'rtc', d: { to: v4.id, g: 'abc12345', o: SDP } });
    ok(await v4.wait((m) => m.k === 'rtc'), 'switching voice on later opens the handshake');
    let sent = 0;
    for (let i = 0; i < 60; i++) { v1.send({ t: 'e', k: 'rtc', d: { to: v3.id, g: 'abc12345', c: 'candidate:' + i + ' 1 udp 1 10.0.0.2 5000 typ host' } }); sent++; }
    await sleep(500);
    const cands = v3.msgs.filter((m) => m.k === 'rtc' && m.d.c).length;
    ok(cands === 60 && v1.closed === null, 'a burst of 60 candidates all arrive (own allowance, not the event one)', cands);
    v1.send({ t: 'e', k: 'chat', d: { t: 'still works' } });
    ok(await v3.wait((m) => m.k === 'chat' && m.d.t === 'still works'), 'chat still has its own allowance');
    [v1, v2, v3, v4].forEach((x) => x.close());
    await sleep(100);
  }

  const spam = new C(room); await spam.hello();
  const bystander = new C(room); await bystander.hello();
  for (let r = 0; r < 12 && spam.closed === null; r++) { for (let i = 0; i < 60; i++) { try { spam.send({ t: 'p', d: { me: [i, 0, 0, 70, 1, 0, 0] } }); } catch (e) {} } await sleep(40); }
  /* Wait for the close event to reach Node, including when the local Worker is draining the burst. */
  for (let i = 0; spam.closed === null && i < 80; i++) await sleep(25);
  ok(spam.closed === 4003, 'a rider who floods the relay is cut off (code 4003)', spam.closed);
  const again = new C(room);
  await again.opened;
  const x = await again.wait((m) => m.t === 'x', 1500);
  ok(x && x.c === 4003, 'and cannot come straight back in', x);
  ok(bystander.closed === null, 'other riders are not affected by the flood');
  const evs = new C(room); await evs.hello();
  const recv = new C(room); await recv.hello(); recv.msgs.length = 0;
  for (let i = 0; i < 40; i++) evs.send({ t: 'e', k: 'chat', d: { t: 'spam ' + i } });
  await sleep(400);
  ok(recv.msgs.filter((m) => m.k === 'chat').length <= 5, 'chat flood is limited to a few messages', recv.msgs.filter((m) => m.k === 'chat').length);
  [b, big, bystander, again, evs, recv, spam].forEach((c) => c.close());

  /* ---- delay: updates are batched every 30 ms, but a turn or a crash is sent at once ---- */
  {
    const a = new C('main-9'), b = new C('main-9'); await a.hello(); await b.hello(); /* its own arena: the flood test above banned this machine from the one it used */
    const arrival = (c, pred, ms = 1000) => new Promise((res) => {
      const f = (e) => { let m; try { m = JSON.parse(e.data); } catch (x) { return; } if (pred(m)) { c.ws.removeEventListener('message', f); res(performance.now()); } };
      c.ws.addEventListener('message', f);
      setTimeout(() => { c.ws.removeEventListener('message', f); res(null); }, ms);
    });
    const patchOf = (id, key, chk) => (m) => m.t === 'u' && m.u.some(([i, p]) => i === id && key in p && chk(p[key]));
    const median = (x) => x.slice().sort((p, q) => p - q)[Math.floor(x.length / 2)];
    const run = async (n, mk, key, chk) => {
      const out = [];
      for (let i = 0; i < n; i++) {
        await sleep(110); /* let the batch timer go idle */
        const got = arrival(b, patchOf(a.id, key, (v) => chk(v, i)));
        const t0 = performance.now();
        a.send({ t: 'p', d: mk(i) });
        const t1 = await got;
        if (t1 !== null) out.push(t1 - t0);
      }
      return out;
    };
    const plain = await run(8, (i) => ({ me: [10 + i, 0, 0, 70, 1, 0, 0] }), 'me', (v, i) => v[0] === 10 + i);
    const turn = await run(8, (i) => ({ me: [20 + i, 0, 0, 70, 1, 0, 0], mc: [i + 1, 5, 5, 0, 0, 0, 0] }), 'mc', (v, i) => v[0] === i + 1);
    const crash = await run(6, (i) => ({ me: [30 + i, 0, 0, 0, i % 2 ? 1 : 0, 0, 0] }), 'me', (v, i) => v[0] === 30 + i);
    console.log('       delay in ms: plain update', Math.round(median(plain)), ', turn', Math.round(median(turn)), ', crash or respawn', Math.round(median(crash)));
    ok(plain.length === 8 && turn.length === 8 && crash.length === 6, 'every update arrives', [plain.length, turn.length, crash.length]);
    ok(median(plain) < 55, 'a plain position update waits for the 30 ms batch, not the old 60 ms one', median(plain));
    ok(median(turn) < 15 && median(turn) < median(plain) - 8, 'a turn (a new corner) is sent at once', [median(turn), median(plain)]);
    ok(median(crash) < 20 || median(crash) < median(plain) - 8, 'a crash or a respawn is sent at once too', [median(crash), median(plain)]);
    /* the presence allowance is 55 a second (burst 80): a rider turning a lot at 30 updates a second is never cut off or dropped */
    for (let i = 0; i < 100; i++) { a.send({ t: 'p', d: { me: [500 + i, 0, 0, 70, 1, 0, 0] } }); await sleep(10); }
    const last = await b.wait((m) => m.t === 'u' && m.u.some(([i, p]) => i === a.id && p.me && p.me[0] === 599), 1500);
    ok(!!last && a.closed === null, 'a burst of 100 updates in a second all get through', a.closed);
    a.close(); b.close();
  }

  /* ---- private matches ---- */
  const code = 'K7M2Q';
  const p1 = new C('lb-k7m2q'), p2 = new C('lb-k7m2q');
  await p1.hello({ nm: 'Host', col: 1, hs: 1, rd: 0, pl: 0, cfg: [2, 1] });
  await p2.hello({ nm: 'Guest', col: 2, rd: 0, pl: 0 });
  p2.msgs.length = 0;
  p1.send({ t: 'e', k: 'go', d: { c: code, g: [2, 1] } });
  const go = await p2.wait((m) => m.k === 'go');
  ok(go && go.d.c === code && go.d.g[0] === 2 && go.f === p1.id, 'match start reaches the guests of a private match', go);
  ok(go && go.d.s === 0, 'a plain match start carries no countdown', go);
  p2.msgs.length = 0;
  p1.send({ t: 'e', k: 'go', d: { c: code, g: [0, 1], s: 10 } });
  const go2 = await p2.wait((m) => m.k === 'go');
  ok(go2 && go2.d.s === 10, 'a tournament start carries its countdown seconds', go2);
  p2.msgs.length = 0;
  p1.send({ t: 'e', k: 'go', d: { c: code, g: [0, 1], s: 9999 } });
  const go3 = await p2.wait((m) => m.k === 'go');
  ok(go3 && go3.d.s === 30, 'the countdown is capped at 30 seconds', go3);
  p2.msgs.length = 0;
  p1.send({ t: 'e', k: 'go', d: { c: code, g: [0, 1], s: -5 } });
  const go4 = await p2.wait((m) => m.k === 'go');
  ok(go4 && go4.d.s === 0, 'a negative countdown becomes zero', go4);
  p2.msgs.length = 0;
  p1.send({ t: 'e', k: 'go', d: { c: 'ZZZZZ', g: [2, 1] } });
  await sleep(200);
  ok(!p2.msgs.some((m) => m.k === 'go'), 'a match start with the wrong code is dropped');
  const other = new C('main-9'); await other.hello();
  ok(!other.msgs.some((m) => m.t === 'j'), 'riders in the public arena do not see private match riders');
  other.close(); p1.close(); p2.close();
  const bad = new C('nope'); await bad.opened; await sleep(200);
  ok((await bad.opened) === false && !(await bad.wait((m) => m.t === 'w', 100)), 'a made-up room name is refused');

  /* ---- sleep and wake ---- */
  if (process.env.SLOW) {
    const s1 = new C('lb-sleep1'), s2 = new C('lb-sleep1');
    await s1.hello({ nm: 'Sleepy', col: 3, me: [1, 1, 0, 70, 1, 0, 0] }, 'sleepyuser1');
    await s2.hello({ nm: 'Wakey', col: 4, me: [2, 2, 0, 70, 1, 0, 0] }, 'wakeyuser22');
    console.log('  ... waiting 22 s so the room goes to sleep');
    await sleep(22000);
    s2.msgs.length = 0;
    s1.send({ t: 'p', d: { me: [9, 9, 0, 70, 1, 0, 0] } });
    const up = await s2.wait((m) => m.t === 'u', 3000);
    ok(up && up.u[0][0] === s1.id && up.u[0][1].me[0] === 9, 'after sleeping, the room still knows who is who');
    s1.send({ t: 'e', k: 'derez', d: { to: s2.id, n: 'Sleepy' } });
    ok(!!(await s2.wait((m) => m.k === 'derez', 2000)), 'after sleeping, events still reach the right rider');
    const s3 = new C('lb-sleep1');
    const w3b = await s3.hello({ nm: 'Third', col: 5 }, 'thirduser33');
    ok(w3b && w3b.peers.length === 2 && w3b.peers.some((p) => p.by === 'sleepyuser1' && p.p.nm === 'Sleepy'), 'after sleeping, a newcomer sees both riders with their names', w3b && w3b.peers.map((p) => [p.id, p.by, p.p.nm]));
    s1.close(); s2.close(); s3.close();
  }

  /* ---- arena cap and per-address cap (needs the default limits: 10 and 6; skipped when a header cannot set the address) ---- */
  const cr = 'main-' + (1 + Math.floor(Math.random() * 8));
  const ips = [];
  for (let i = 0; i < 12; i++) { const c = new C(cr, '10.9.8.' + (i + 1)); ips.push(c); await c.opened; await sleep(30); }
  await sleep(300);
  const rej = (c) => { const m = c.msgs.find((x) => x.t === 'x'); return m ? m.c : 0; };
  const welcomed = ips.filter((c) => !rej(c)).length;
  const full = ips.filter((c) => rej(c) === 4001).length;
  const sameAddr = ips.filter((c) => rej(c) === 4002).length;
  if (sameAddr > 0) {
    console.log('  note: the test could not set distinct addresses on this server, so the arena cap was not tested separately');
    ok(sameAddr >= 1, 'more than the allowed connections from one address are refused (code 4002)', { welcomed, sameAddr });
  } else {
    ok(welcomed === 10 && full === 2, 'an arena holds 10 riders and sends the 11th and 12th to the next arena (code 4001)', { welcomed, full });
  }
  ips.forEach((c) => c.close());
  await sleep(200);

  /* ---- the main menu's live card (2.71.3): a rider who leaves the grid (the main menu or a pause send me: 0) stops counting as riding at once ---- */
  {
    const H = BASE.replace(/^ws/, 'http');
    const nm = 'Lc' + rnd();
    const x = new C('main-1', '10.9.' + (1 + Math.floor(Math.random() * 200)) + '.7');
    await x.hello({ nm, col: 0x19e6ff, me: [0, 0, 0, 74, 1, 3, 0] });
    const live = async () => { const j = await (await fetch(H + '/arena')).json(); return (j.rooms || []).find((q) => q.room === 'main-1') || { riders: [], watch: 0 }; };
    const r1 = await live();
    ok(r1.riders.some((q) => q.nm === nm), 'a rider sending its position is riding on the main menu\'s live card', r1);
    x.send({ t: 'p', d: { me: 0, ai: 0 } });
    await sleep(300);
    const r2 = await live();
    ok(!r2.riders.some((q) => q.nm === nm) && r2.watch >= 1, 'once it leaves the grid (me: 0) it is only watching, at once (it stayed riding for 20 s)', r2);
    x.send({ t: 'p', d: { me: [1, 2, 0, 70, 1, 3, 0] } });
    await sleep(300);
    ok((await live()).riders.some((q) => q.nm === nm), 'and riding again when it rides again');
    x.close();
    await sleep(150);
  }

  console.log(`\n${fails ? 'FAILED ' + fails : 'ALL PASSED'} (${passes} ok)`);
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });

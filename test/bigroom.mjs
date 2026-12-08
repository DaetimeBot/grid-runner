/* No tournament rider limit (2.38): a private match takes far more than the old 8 riders, and a tournament host's big update
   (about 100 bytes per rider) gets through. Start the site first (npm run dev, or wrangler dev --port 8799), then:
     BASE=ws://localhost:8799 node test/bigroom.mjs
   Needs Node 22 or newer (built-in WebSocket). Each rider comes from its own address, as on the real site. */
const BASE = process.env.BASE || 'ws://localhost:8799';
let fails = 0;
const ok = (c, m, x) => { if (!c) { fails++; console.log('  FAIL', m, x === undefined ? '' : JSON.stringify(x)); } else console.log('  ok  ', m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rnd = () => Math.random().toString(36).slice(2, 8);

class C {
  constructor(room, ip) {
    this.msgs = []; this.closed = null;
    this.ws = new WebSocket(`${BASE}/ws?r=${room}`, { headers: { 'CF-Connecting-IP': ip } });
    this.opened = new Promise((res) => { this.ws.onopen = () => res(true); this.ws.onerror = () => res(false); });
    this.ws.onmessage = (e) => { try { this.msgs.push(JSON.parse(e.data)); } catch (x) {} };
    this.ws.onclose = (e) => { this.closed = e.code; };
  }
  send(o) { this.ws.send(JSON.stringify(o)); }
  async wait(pred, ms = 4000) { const t0 = Date.now(); for (;;) { const m = this.msgs.find(pred); if (m) return m; if (Date.now() - t0 > ms || this.closed) return null; await sleep(15); } }
  async hello(nm, u) { await this.opened; this.send({ t: 'h', u, p: { nm, col: 0x19e6ff, me: [0, 0, 0, 74, 1, 0, 0] } }); const w = await this.wait((m) => m.t === 'w'); this.id = w && w.id; return w; }
  close() { try { this.ws.close(); } catch (e) {} }
  async refused() { const m = await this.wait((m) => m.t === 'x', 2000); return (m && m.c) || this.closed; } /* the reason comes as a message first */
}

(async () => {
  const room = 'lb-' + rnd().slice(0, 5).replace(/[^a-z0-9]/g, 'x').padEnd(5, 'q');
  const N = 30;
  console.log('== ' + N + ' riders in one private match (' + room + ')');
  const cs = [];
  for (let i = 0; i < N; i++) { const c = new C(room, '10.9.' + Math.floor(i / 200) + '.' + (i % 200 + 1)); cs.push(c); }
  const ws = [];
  for (let i = 0; i < N; i++) ws.push(await cs[i].hello('R' + i, 'user' + i + rnd()));
  const welcomed = ws.filter(Boolean).length, refused = cs.filter((c) => c.closed === 4001).length;
  ok(welcomed === N && refused === 0, `all ${N} riders get in (the old limit was 8)`, { welcomed, refused });
  const last = ws[N - 1];
  ok(last && last.peers.length === N - 1, 'the last one is told about everybody else', last && last.peers.length);

  console.log('== a tournament host with ' + N + ' riders sends its whole bracket at once');
  const host = cs[0], tr = [], tz = [], tj = [];
  for (let i = 0; i < 64; i++) { tr.push('user' + i + 'abcdefgh'); tz.push('user' + i + 'abcdefgh', i, 'Rider number ' + i); tj.push('user' + i + 'abcdefgh', 10); }
  const big = { tn: [1, 1, 3, 10], tr, te: tr.slice(0, 40), tz, tw: '', tp: 'A very nice prize', tv: 100, tq: 640, tj, ta: 0, cfg: [0, 1] };
  const bytes = JSON.stringify({ t: 'p', d: big }).length;
  cs[5].msgs.length = 0;
  host.send({ t: 'p', d: big });
  const got = await cs[5].wait((m) => m.t === 'u' && m.u.some((x) => x[0] === host.id && x[1].tz));
  ok(got && host.closed === null, `an update of ${bytes} bytes (64 riders' worth) reaches the others and the host stays connected`, { got: !!got, closed: host.closed });
  const gp = got && got.u.find((x) => x[0] === host.id)[1];
  ok(gp && gp.tr.length === 64 && gp.te.length === 40 && gp.tz.length === 192 && gp.tz[190] === 63 && gp.tj.length === 128, 'all 64 riders arrive: the roster, who is out, the results and the pledges are not cut short (they were cut to 12 before 2.41.2)', gp && { tr: gp.tr.length, te: gp.te.length, tz: gp.tz.length, tj: gp.tj.length });
  const huge = { tp: 'x'.repeat(20000) };
  const v = new C(room, '10.9.9.9'); await v.hello('Flood', 'flood' + rnd());
  v.send({ t: 'p', d: huge });
  await sleep(800);
  ok(v.closed !== null || !(await cs[5].wait((m) => m.t === 'u' && m.u.some((x) => x[0] === v.id && x[1].tp), 800)), 'a message over the size limit (20 KB) is still not passed on');
  for (const c of [...cs, v]) c.close();

  console.log('== a group on one network (one address)');
  const room2 = 'lb-' + rnd().replace(/[^a-z0-9]/g, 'x').slice(0, 5).padEnd(5, 'q');
  const same = []; for (let i = 0; i < 21; i++) same.push(new C(room2, '10.8.8.8'));
  const sw = []; for (let i = 0; i < 21; i++) sw.push(await same[i].hello('Home' + i, 'home' + i + rnd()));
  /* they all connect at once, so which one arrives last is up to the network: count them */
  const sCodes = await Promise.all(same.map((c, i) => (sw[i] ? 0 : c.refused())));
  ok(sw.filter(Boolean).length === 20, '20 riders from one address all get into a private match (it was 6)', sw.filter(Boolean).length);
  ok(sCodes.filter((c) => c === 4002).length === 1, 'and a 21st from that address is refused (code 4002)', sCodes);
  for (const c of same) c.close();
  const pub = 'main-' + (2 + Math.floor(Math.random() * 7)), pc = [];
  for (let i = 0; i < 7; i++) pc.push(new C(pub, '10.7.7.7'));
  const pw = []; for (let i = 0; i < 7; i++) pw.push(await pc[i].hello('Pub' + i, 'pub' + i + rnd()));
  const pCodes = await Promise.all(pc.map((c, i) => (pw[i] ? 0 : c.refused())));
  ok(pw.filter(Boolean).length === 6 && pCodes.filter((c) => c === 4002).length === 1, 'a public arena still takes 6 from one address', pCodes);
  for (const c of pc) c.close();
  console.log(fails ? `\n${fails} FAILED` : '\nall passed');
  process.exit(fails ? 1 : 0);
})();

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
  const host = cs[0], tr = cs.map((c, i) => 'user' + i + 'abcdefgh'), tz = [];
  for (let i = 0; i < 64; i++) tz.push('user' + i + 'abcdefgh', i, 'Rider number ' + i);
  const big = { tn: [1, 1, 3, 10], tr: [...tr, ...tr], te: tr.slice(0, 10), tz, tw: '', tp: 'A very nice prize', tv: 100, tq: 0, tj: [], ta: 0, cfg: [0, 1] };
  const bytes = JSON.stringify({ t: 'p', d: big }).length;
  cs[5].msgs.length = 0;
  host.send({ t: 'p', d: big });
  const got = await cs[5].wait((m) => m.t === 'u' && m.u.some((x) => x[0] === host.id && x[1].tz));
  ok(got && host.closed === null, `an update of ${bytes} bytes (64 riders' worth) reaches the others and the host stays connected`, { got: !!got, closed: host.closed });
  const huge = { tp: 'x'.repeat(20000) };
  const v = new C(room, '10.9.9.9'); await v.hello('Flood', 'flood' + rnd());
  v.send({ t: 'p', d: huge });
  await sleep(800);
  ok(v.closed !== null || !(await cs[5].wait((m) => m.t === 'u' && m.u.some((x) => x[0] === v.id && x[1].tp), 800)), 'a message over the size limit (20 KB) is still not passed on');
  for (const c of [...cs, v]) c.close();
  console.log(fails ? `\n${fails} FAILED` : '\nall passed');
  process.exit(fails ? 1 : 0);
})();

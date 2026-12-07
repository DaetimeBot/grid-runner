/* Discord feed tests. Starts a stand-in for Discord on port 8791, then talks to a dev server started with it:
     npx wrangler dev --port 8799 --test-scheduled --var DISCORD_TEST_URL:http://localhost:8791/hook --var LB_MIN_MS:300 --var LB_CACHE_MS:0
     BASE=http://localhost:8799 node test/discord.mjs
   Use a fresh local state (delete .wrangler/state) so the arena and the weekly snapshot start empty. Needs Node 22. */
import http from 'node:http';

const BASE = process.env.BASE || 'http://localhost:8799';
const WS = BASE.replace(/^http/, 'ws');
let fails = 0;
const ok = (c, m, x) => { if (!c) { fails++; console.log('  FAIL', m, x !== undefined ? JSON.stringify(x) : ''); } else console.log('  ok  ', m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rnd = (n) => Array.from({ length: n }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join('');

const posts = [];
const srv = http.createServer((req, res) => {
  let b = '';
  req.on('data', (c) => (b += c));
  req.on('end', () => { try { posts.push(JSON.parse(b)); } catch (e) { posts.push({ bad: b }); } res.writeHead(204); res.end(); });
});
await new Promise((r) => srv.listen(8791, r));
const waitPost = async (pred, ms = 3000) => {
  const t0 = Date.now();
  for (;;) {
    const p = posts.find(pred);
    if (p) return p;
    if (Date.now() - t0 > ms) return null;
    await sleep(25);
  }
};

class C {
  constructor(room) {
    this.msgs = [];
    this.ws = new WebSocket(`${WS}/ws?r=${room}`);
    this.opened = new Promise((res) => { this.ws.onopen = () => res(true); this.ws.onerror = () => res(false); });
    this.ws.onmessage = (e) => { try { this.msgs.push(JSON.parse(e.data)); } catch (x) {} };
  }
  send(o) { this.ws.send(JSON.stringify(o)); }
  async hello(nm) {
    await this.opened;
    this.send({ t: 'h', u: 'u' + rnd(6), p: { nm, col: 0x19e6ff, me: [0, 0, 0, 74, 1, 0, 0] } });
    for (let i = 0; i < 100 && !this.id; i++) { const w = this.msgs.find((m) => m.t === 'w'); if (w) this.id = w.id; else await sleep(20); }
    return this.id;
  }
  close() { try { this.ws.close(); } catch (e) {} }
}

console.log('== release');
await fetch(BASE + '/');
await sleep(800);
ok(!posts.some((p) => /is live/.test(p.content || '')), 'the first deploy only records the version, nothing old is announced');

console.log('== riders online');
const room = 'main-' + (1 + Math.floor(Math.random() * 8));
const a = new C(room);
await a.hello('Ann_@everyone');
await sleep(500);
ok(!posts.some((p) => /riding the grid/.test(p.content || '')), 'one rider alone posts nothing');
const b = new C(room);
await b.hello('Bob');
const live = await waitPost((p) => /riding the grid/.test(p.content || ''));
ok(live, 'a second rider posts "riding the grid right now"', posts);
ok(live && live.content.includes('**Ann\\_everyone**') && live.content.includes('**Bob**') && !live.content.includes('@'), 'it names both riders, with Markdown escaped (the @ is stripped from names)', live && live.content);
ok(live && live.allowed_mentions && Array.isArray(live.allowed_mentions.parse) && live.allowed_mentions.parse.length === 0, 'mentions are switched off');
ok(live && live.content.includes(BASE), 'it links the site', live && live.content);
ok(live && /\/icons\/icon-512\.png$/.test(live.avatar_url || ''), 'it uses the game icon as the avatar', live && live.avatar_url);
const c = new C(room);
await c.hello('Cy');
await sleep(600);
ok(posts.filter((p) => /riding the grid/.test(p.content || '')).length === 1, 'a third rider soon after does not post again');

console.log('== streaks');
const kf = (killer, kNm, victim, vNm) => victim.send({ t: 'e', k: 'kf', d: { t: 'k', v: vNm, vc: 0, vp: victim.id, k: kNm, kc: 0, kp: killer.id } });
for (let i = 0; i < 4; i++) { kf(a, 'Ann', b, 'Bob'); await sleep(200); }
await sleep(500);
ok(!posts.some((p) => /streak/.test(p.content || '')), 'four derezzes post nothing');
kf(a, 'Ann', b, 'Bob');
const s5 = await waitPost((p) => /5-derez streak/.test(p.content || ''));
ok(s5 && /\*\*Ann\*\*/.test(s5.content), 'the fifth posts "Ann is on a 5-derez streak"', s5 && s5.content);
c.send({ t: 'e', k: 'kf', d: { t: 'k', v: 'Bob', vc: 0, vp: b.id, k: 'Clu', kc: 0, kp: null } });
await sleep(400);
kf(b, 'Bob', a, 'Ann');
const end = await waitPost((p) => /ended/.test(p.content || ''));
ok(end && /\*\*Bob\*\* ended \*\*Ann\*\*'s 5-derez streak/.test(end.content), 'when Ann goes down, "Bob ended Ann\'s 5-derez streak"', end && end.content);
ok(!posts.some((p) => /Clu/.test(p.content || '')), 'an AI derez does not count toward a streak');

console.log('== weekly top 5');
const k1 = rnd(32), k2 = rnd(32);
const lb = (k, nm, kills) => fetch(BASE + '/lb', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ k, kills, life: 42, nm, c: 0, pf: '' }) });
await lb(k1, 'Ann', 30);
await lb(k2, 'Bob', 12);
await fetch(BASE + '/__scheduled?cron=0+2+*+*+1');
const w1 = await waitPost((p) => /top 5/.test(p.content || ''));
ok(w1 && /all-time/.test(w1.content) && /🥇 \*\*Ann\*\*: 30/.test(w1.content) && /🥈 \*\*Bob\*\*: 12/.test(w1.content), 'the first weekly post is the all-time top', w1 && w1.content);
await sleep(4000); /* the board only lets kills grow about as fast as a person could derez */
await lb(k2, 'Bob', 20);
posts.length = 0;
await fetch(BASE + '/__scheduled?cron=0+2+*+*+1');
const w2 = await waitPost((p) => /top 5/.test(p.content || ''));
ok(w2 && /weekly top 5/.test(w2.content) && /🥇 \*\*Bob\*\*: 8 derezzes/.test(w2.content) && !/Ann\*\*: /.test(w2.content), 'the next one counts only what was gained since', w2 && w2.content);

a.close(); b.close(); c.close();
srv.close();
console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);

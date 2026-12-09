/* Discord posts through the Grid Runner bot (2.66.1): with the bot set up, everything goes into the gr- channels and nothing through the
   webhook, whose channel (#grid-runner-chat) is for people. Starts a stand-in for Discord (the bot API and the webhook) on port 8793, then
   talks to a dev server started with it:
     npx wrangler dev --port 8798 --var DISCORD_TEST_URL:http://localhost:8793/hook --var DISCORD_API_TEST:http://localhost:8793 --var DISCORD_BOT_TOKEN:test-token --var FEED_GUILD:g9 --var STATUS_EDIT_MS:200 --var ACCT_OFF:1
     BASE=http://localhost:8798 node test/discord-bot.mjs
   Use a fresh local state (delete .wrangler/state) so the arena and the live board start empty. Needs Node 22. */
import http from 'node:http';

const BASE = process.env.BASE || 'http://localhost:8798';
const WS = BASE.replace(/^http/, 'ws');
let fails = 0;
const ok = (c, m, x) => { if (!c) { fails++; console.log('  FAIL', m, x !== undefined ? JSON.stringify(x) : ''); } else console.log('  ok  ', m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rnd = (n) => Array.from({ length: n }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join('');

/* ---- the stand-in: the guild's channels, bot posts, edits and pins, and the webhook ---- */
const CHANNELS = [
  { id: 'c9', type: 0, name: '❍・grid-runner-chat' },
  { id: 'u1', type: 0, name: '❍・gr-updates' },
  { id: 't1', type: 0, name: '❍・gr-tournaments' },
  { id: 'l1', type: 0, name: '❍・gr-leaderboard' },
];
const bot = [], edits = [], pins = [], hook = [], refused = [], gone = new Set();
let refuse = false, nextId = 5000;
const srv = http.createServer((req, res) => {
  let b = '';
  req.on('data', (c) => (b += c));
  req.on('end', () => {
    let j; try { j = JSON.parse(b); } catch (e) { j = {}; }
    const json = (o, c = 200) => { res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
    const u = req.url;
    if (u.startsWith('/hook')) { hook.push(j); if (/wait=true/.test(u)) return json({ id: String(nextId++) }); res.writeHead(204); res.end(); return; }
    if (req.method === 'GET' && u === '/guilds/g9/channels') return json(CHANNELS);
    if (req.method === 'GET' && u === '/users/@me/guilds') return json([]);
    let m = u.match(/^\/channels\/(\w+)\/messages$/);
    if (m && req.method === 'POST') {
      if (refuse) { refused.push({ ch: m[1], ...j }); return json({ message: 'Missing Permissions', code: 50013 }, 403); }
      const id = String(nextId++);
      bot.push({ ch: m[1], id, ...j });
      return json({ id });
    }
    m = u.match(/^\/channels\/(\w+)\/messages\/(\d+)$/);
    if (m && req.method === 'PATCH') {
      if (gone.has(m[2])) return json({ message: 'Unknown Message', code: 10008 }, 404);
      edits.push({ ch: m[1], id: m[2], ...j });
      return json({ id: m[2] });
    }
    m = u.match(/^\/channels\/(\w+)\/(?:messages\/)?pins\/(\d+)$/);
    if (m && req.method === 'PUT') { pins.push({ ch: m[1], id: m[2], why: req.headers['x-audit-log-reason'] || '' }); res.writeHead(204); res.end(); return; }
    json({ message: 'not here' }, 404);
  });
});
await new Promise((r) => srv.listen(8793, r));
const waitFor = async (list, pred, ms = 4000) => {
  const t0 = Date.now();
  for (;;) {
    const p = list.find(pred);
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

console.log('== riders online and streaks go to #gr-updates through the bot');
await fetch(BASE + '/');
const room = 'main-' + (1 + Math.floor(Math.random() * 6));
const a = new C(room), b = new C(room);
await a.hello('Ann');
await b.hello('Bob');
const live = await waitFor(bot, (p) => /riding the grid/.test(p.content || ''));
ok(live && live.ch === 'u1', '"riding the grid right now" is posted by the bot in #gr-updates', live || bot);
ok(live && live.allowed_mentions && live.allowed_mentions.parse.length === 0, 'with mentions off');
const kf = (killer, kNm, victim, vNm) => victim.send({ t: 'e', k: 'kf', d: { t: 'k', v: vNm, vc: 0, vp: victim.id, k: kNm, kc: 0, kp: killer.id } });
for (let i = 0; i < 5; i++) { kf(a, 'Ann', b, 'Bob'); await sleep(150); }
const s5 = await waitFor(bot, (p) => /5-derez streak/.test(p.content || ''));
ok(s5 && s5.ch === 'u1' && /\*\*Ann\*\*/.test(s5.content), 'a 5-derez streak is posted by the bot in #gr-updates', s5 || bot.map((p) => p.content));

console.log('== the live riders-online board');
const board = await waitFor(bot, (p) => /riders? online/.test(p.content || ''), 5000);
ok(board && board.ch === 'u1', 'the bot posts the board in #gr-updates', board || bot.map((p) => p.content));
const pin = board && (await waitFor(pins, (p) => p.id === board.id, 2000));
ok(pin && pin.ch === 'u1' && /board/.test(pin.why), 'and pins it there', pins);
const c = new C(room);
await c.hello('Cy');
const e3 = board && (await waitFor(edits, (e) => /3 riders online/.test(e.content || ''), 5000));
ok(e3 && e3.id === board.id && e3.ch === 'u1', 'a change edits that same message through the bot', edits.map((e) => [e.ch, e.id]));
gone.add(board ? board.id : '');
c.close();
const fresh = await waitFor(bot, (p) => /riders? online/.test(p.content || '') && p.id !== (board && board.id), 5000);
ok(fresh && fresh.ch === 'u1', 'when the board is gone (deleted, or the old one in the webhook channel) a new one is posted in #gr-updates', fresh || bot.map((p) => p.content));
ok(fresh && (await waitFor(pins, (p) => p.id === fresh.id, 2000)), 'and pinned', pins);

console.log('== a post the bot cannot make is dropped, not sent through the webhook');
refuse = true;
kf(b, 'Bob', a, 'Ann'); /* Ann's streak of 5 ends: "Bob ended Ann's 5-derez streak" */
const tried = await waitFor(refused, (p) => /ended/.test(p.content || ''));
ok(tried && tried.ch === 'u1', 'the bot tried #gr-updates and Discord refused it', refused);
await sleep(500);
refuse = false;

console.log('== nothing went through the webhook');
ok(hook.length === 0, 'the webhook channel (#grid-runner-chat) got no posts at all', hook.map((p) => p.content));
ok(!bot.some((p) => p.ch === 'c9'), 'and the bot never posted in #grid-runner-chat either');

a.close(); b.close();
srv.close();
console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);

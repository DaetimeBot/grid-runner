/* Discord feed tests. Starts a stand-in for Discord on port 8791, then talks to a dev server started with it:
     npx wrangler dev --port 8799 --test-scheduled --var DISCORD_TEST_URL:http://localhost:8791/hook --var LB_MIN_MS:300 --var LB_CACHE_MS:0 --var STATUS_EDIT_MS:200 --var DISCORD_BOT_TOKEN:test-token --var TFEED_IP:7 --var DISCORD_API_TEST:http://localhost:8791
     BASE=http://localhost:8799 node test/discord.mjs
   Use a fresh local state (delete .wrangler/state) so the arena and the weekly snapshot start empty. Needs Node 22. */
import http from 'node:http';

const BASE = process.env.BASE || 'http://localhost:8799';
const WS = BASE.replace(/^http/, 'ws');
let fails = 0;
const ok = (c, m, x) => { if (!c) { fails++; console.log('  FAIL', m, x !== undefined ? JSON.stringify(x) : ''); } else console.log('  ok  ', m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rnd = (n) => Array.from({ length: n }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join('');

const posts = [];   /* new messages (POST) */
const edits = [];   /* edits of the live board (PATCH .../messages/<id>) */
let nextId = 1000;
const renames = [], auth = [];
const srv = http.createServer((req, res) => {
  let b = '';
  req.on('data', (c) => (b += c));
  req.on('end', () => {
    let j; try { j = JSON.parse(b); } catch (e) { j = { bad: b }; }
    /* stand-in for the bot API, for the counter channel */
    if (req.url === '/users/@me/guilds') { auth.push(req.headers.authorization); res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify([{ id: 'g1' }])); return; }
    if (req.url === '/guilds/g1/channels') { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify([{ id: 't1', type: 0, name: 'general' }, { id: 'c1', type: 2, name: '⚫ Grid Runner: 0 online' }])); return; }
    if (req.url.startsWith('/channels/')) { renames.push({ id: req.url.split('/')[2], ...j }); res.writeHead(200, { 'Content-Type': 'application/json' }); res.end('{}'); return; }
    if (req.method === 'PATCH') { const id = (req.url.match(/messages\/(\d+)/) || [])[1]; edits.push({ id, ...j }); res.writeHead(id === '404' ? 404 : 200, { 'Content-Type': 'application/json' }); res.end('{}'); return; }
    if (/wait=true/.test(req.url)) { const id = String(nextId++); posts.push({ id, ...j }); res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ id })); return; }
    posts.push(j); res.writeHead(204); res.end();
  });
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

console.log('== riders online: only named riders on the grid count (2.41.2)');
const room0 = 'main-' + ((+room.slice(5) % 8) + 1);
const raw = async (p) => { const k = new C(room0); await k.opened; k.send({ t: 'h', u: 'u' + rnd(6), p }); for (let i = 0; i < 100 && !k.msgs.some((m) => m.t === 'w'); i++) await sleep(20); return k; };
const liveN = () => posts.filter((p) => /riding the grid/.test(p.content || '')).length;
const n0 = liveN();
const x1 = await raw({ col: 1, me: [0, 0, 0, 74, 1, 0, 0] }), x2 = await raw({ col: 2, me: [5, 0, 0, 74, 1, 0, 0] });
await sleep(700);
ok(liveN() === n0, 'two riders with no name post nothing (they used to show as "Rider and Rider")');
const z1 = await raw({ nm: 'Zed', col: 3 }), z2 = await raw({ nm: 'Wu', col: 4 });
await sleep(700);
ok(liveN() === n0, 'two named riders on the title screen (not riding yet) post nothing');
z1.send({ t: 'p', d: { me: [10, 0, 0, 74, 1, 0, 0] } });
await sleep(700);
ok(liveN() === n0, 'one named rider on the grid is not enough');
z2.send({ t: 'p', d: { me: [20, 0, 0, 74, 1, 0, 0] } });
const live2 = await waitPost((p) => /riding the grid/.test(p.content || '') && /Zed/.test(p.content));
ok(live2 && live2.content.includes('**Zed**') && live2.content.includes('**Wu**') && !/Rider/.test(live2.content), 'when the second named rider starts riding it posts, naming only them', live2 && live2.content);
for (const k of [x1, x2, z1, z2]) k.close();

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

console.log('== live riders-online board');
const board = await waitPost((p) => p.id && /online/.test(p.content || ''), 4000);
ok(board && /🟢 \*\*\d riders? online\*\*/.test(board.content), 'the first rider posts the board (with ?wait=true, so its id comes back)', board && board.content);
ok(board && board.allowed_mentions && board.allowed_mentions.parse.length === 0, 'mentions are off on the board too');
const latest = () => (edits.length ? edits[edits.length - 1] : board) || {};
for (let i = 0; i < 80 && !/3 riders online/.test(latest().content || ''); i++) await sleep(50);
const b3 = latest();
ok(/🟢 \*\*3 riders online\*\*/.test(b3.content || '') && /Arena \d: 3/.test(b3.content) && /\*\*Cy\*\*/.test(b3.content) && /-# Updated <t:\d+:t>/.test(b3.content), 'with three riders it lists the count, the arena, the names and the time', b3.content);
ok(edits.length > 0 && edits.every((e) => e.id === board.id), 'later changes edit that same message', edits.map((e) => e.id));
const priv = new C('lb-abcd');
await priv.hello('Dee');
for (let i = 0; i < 80 && !/4 riders online/.test(latest().content || ''); i++) await sleep(50);
const b4 = latest();
ok(/4 riders online/.test(b4.content || '') && /Private matches: 1/.test(b4.content) && !/abcd/i.test(b4.content), 'a private match shows as a count, never its code', b4.content);
ok(posts.filter((p) => p.id).length === 1, 'still only one board message');

console.log('== counter channel');
let rn = null;
for (let i = 0; i < 80 && !rn; i++) { rn = renames[0]; await sleep(50); }
ok(rn && rn.id === 'c1' && /^🟢 Grid Runner: \d online$/.test(rn.name), 'the bot finds the voice channel by its name and renames it with the count', renames);
ok(auth[0] === 'Bot test-token', 'it signs in with the bot token');
ok(renames.length === 1, 'and renames it only once inside five minutes, however many riders come and go', renames);

console.log('== tournaments');
const tourn = async (nm) => { const room = 'lb-' + rnd(6), h = new C(room); await h.hello(nm); return { room, code: room.slice(3).toUpperCase(), h }; };
const uidA = 'uidAaaa', uidB = 'uidBbbb';
const open = (h, extra = {}) => h.send({ t: 'p', d: { tn: [0, 0, 0, 10], tr: [uidA, uidB], tp: 'Pizza party', tv: 50, tq: 0, tw: '', tz: [], ta: 0, ...extra } });
const announce = (h, extra = {}) => open(h, { ta: 1, ...extra });  /* the host pressed "Announce in Discord" */
const mine = (code) => (p) => new RegExp(code).test(p.content || '');
const t1 = await tourn('Rocket');
open(t1.h);
await sleep(150);
for (let i = 0; i < 4; i++) { open(t1.h, { tp: 'Pizza party'.slice(0, 5 + i) }); await sleep(250); }
open(t1.h);
await sleep(900);
ok(!posts.some(mine(t1.code)), 'a new tournament lobby is not announced while the host is setting it up (no matter how long it sits there)');
announce(t1.h);
const o1 = await waitPost(mine(t1.code));
ok(o1 && /🏆 \*\*Rocket\*\* opened a tournament/.test(o1.content), 'it posts that the host opened a tournament when the host presses Announce', o1 && o1.content);
ok(o1 && /Prize: \*\*Pizza party\*\* \(worth 50 credits\)/.test(o1.content), 'with the prize and what it is worth', o1 && o1.content);
ok(o1 && o1.content.includes(`Join with code **${t1.code}**`) && o1.content.includes(`/?m=${t1.code}`), 'and the join code and link', o1 && o1.content);
ok(o1 && o1.allowed_mentions && o1.allowed_mentions.parse.length === 0, 'mentions are switched off on tournament posts too');
for (let i = 0; i < 3; i++) { announce(t1.h); await sleep(120); }
await sleep(600);
ok(posts.filter(mine(t1.code)).length === 1, 'the host updating the lobby does not post it again', posts.filter(mine(t1.code)).map((p) => p.content));

/* 2.42: after match 1, who went through and who is out (six riders: three matches, last place out) */
const m1 = (h) => h.send({ t: 'p', d: { tn: [2, 1, 3, 10], tr: ['uidA', 'uidB', 'uidC', 'uidD', 'uidE', 'uidF'], te: ['uidF'], tz: ['uidB', 30, 'Nova', 'uidA', 22, 'Rocket', 'uidC', 9, 'Cy', 'uidD', 7, 'Dee', 'uidE', 5, 'Eve', 'uidF', 1, 'Fox'], tw: '' } });
m1(t1.h);
const mp = await waitPost((p) => /Match 1 of 3 done/.test(p.content || ''));
ok(mp && /\*\*Nova\*\* 30 · \*\*Rocket\*\* 22/.test(mp.content) && /and 1 more/.test(mp.content), 'after match 1 it posts the top scores', mp && mp.content);
ok(mp && /Through: \*\*Nova\*\*, \*\*Rocket\*\*, \*\*Cy\*\*, \*\*Dee\*\* and \*\*Eve\*\*/.test(mp.content) && /Out: \*\*Fox\*\*/.test(mp.content), 'who went through and who is out', mp && mp.content);
ok(mp && mp.allowed_mentions && mp.allowed_mentions.parse.length === 0, 'with mentions off');
for (let i = 0; i < 4; i++) { m1(t1.h); await sleep(100); }
await sleep(500);
ok(posts.filter((p) => /Match 1 of 3 done/.test(p.content || '')).length === 1, 'the host re-sending the results posts them only once');
t1.h.send({ t: 'p', d: { tn: [2, 2, 4, 10], te: ['uidF', 'uidE'], tz: ['uidB', 15, 'Nova', 'uidA', 11, 'Rocket', 'uidC', 9, 'Cy', 'uidD', 4, 'Dee', 'uidE', 2, 'Eve'] } });
const mp2 = await waitPost((p) => /Match 2 of 3 done/.test(p.content || ''));
ok(mp2 && /Out: \*\*Eve\*\*/.test(mp2.content) && !/Fox/.test(mp2.content) && /Next: the final/.test(mp2.content), 'after match 2: only that match\'s riders, and the final is next', mp2 && mp2.content);

/* 2.42: another rider takes over (generation 1): one post, and the first host's name stays */
const t1b = new C(t1.room);
await t1b.hello('Nova');
const take = (h, ep, extra = {}) => h.send({ t: 'p', d: { tn: [2, 2, 4, 10, ep], th: ['uidA', 'Rocket'], tr: ['uidA', 'uidB', 'uidC', 'uidD', 'uidE', 'uidF'], te: ['uidF', 'uidE'], tz: ['uidB', 15, 'Nova', 'uidA', 11, 'Rocket', 'uidC', 9, 'Cy', 'uidD', 4, 'Dee', 'uidE', 2, 'Eve'], tp: 'Pizza party', tv: 50, ...extra } });
take(t1b, 1);
const hp = await waitPost((p) => /The host dropped/.test(p.content || ''));
ok(hp && /\*\*Nova\*\* is running \*\*Rocket\*\*'s tournament now/.test(hp.content), 'a takeover is posted, naming the new host and the first host', hp && hp.content);
for (let i = 0; i < 3; i++) { take(t1b, 1); await sleep(100); }
t1.h.send({ t: 'p', d: { tn: [2, 2, 4, 10] } }); /* the old host's last update arrives late */
await sleep(500);
ok(posts.filter((p) => /The host dropped/.test(p.content || '')).length === 1, 'only once, and a late update from the old host changes nothing');

/* the final: the champion and how many riders they beat */
const fin = (h, extra = {}) => h.send({ t: 'p', d: { tn: [3, 3, 5, 10, 1], tr: ['uidA', 'uidB', 'uidC', 'uidD', 'uidE', 'uidF'], te: [], tz: ['uidB', 31, 'Nova', 'uidA', 12, 'Rocket'], tw: 'uidB', tp: 'Pizza party', tv: 50, tq: 300, ...extra } });
fin(t1b);
const w1t = await waitPost((p) => /won the tournament/.test(p.content || '') && /Nova/.test(p.content || ''));
ok(w1t && /🏆 \*\*Nova\*\* won the tournament out of \*\*6 riders\*\*!/.test(w1t.content), 'the champion is announced with how many riders they won out of', w1t && w1t.content);
ok(w1t && /Prize: \*\*Pizza party\*\* \(worth 50 credits\)/.test(w1t.content) && /Prize pool: 300 credits/.test(w1t.content), 'with the prize and the credit pool', w1t && w1t.content);
ok(w1t && /Hosted by \*\*Rocket\*\*/.test(w1t.content), 'and who hosted it', w1t && w1t.content);
for (let i = 0; i < 4; i++) { fin(t1b); await sleep(100); }
await sleep(500);
ok(posts.filter((p) => /won the tournament/.test(p.content || '') && /Nova/.test(p.content || '')).length === 1, 'the host re-sending the final every few seconds posts the winner only once');
t1b.close();

/* the same lobby runs another tournament */
open(t1.h, { tp: 'A trophy' });
await sleep(700);
ok(!posts.some((p) => /A trophy/.test(p.content || '')), 'the next tournament in the same lobby waits for its own Announce');
announce(t1.h, { tp: 'A trophy' });
const o1b = await waitPost((p) => /A trophy/.test(p.content || '') && /opened a tournament/.test(p.content || ''));
ok(o1b, 'a second tournament in the same lobby is announced too', o1b && o1b.content);

/* started before the lobby post: nobody can join any more, so it says "underway" and gives no join code */
const t2 = await tourn('Zed');
open(t2.h, { tp: 'Bragging' });
await sleep(300);
ok(!posts.some((p) => /Bragging/.test(p.content || '')), 'a lobby that only opened posts nothing');
t2.h.send({ t: 'p', d: { tn: [1, 1, 1, 10], tr: [uidA, uidB, 'uidC'], tp: 'Bragging', tv: 0, tq: 0 } });
const o2 = await waitPost((p) => /Bragging/.test(p.content || ''));
ok(o2 && /\*\*Zed\*\*'s tournament is underway with \*\*3 riders\*\*\. Prize: \*\*Bragging\*\*/.test(o2.content) && !/Join with code/.test(o2.content), 'pressing Start without announcing posts that it is underway, with the rider count', o2 && o2.content);
await sleep(700);
ok(posts.filter((p) => /Bragging/.test(p.content || '')).length === 1, 'and the lobby post does not follow it');

/* no prize */
const t2b = await tourn('Dee');
announce(t2b.h, { tp: '', tv: 0 });
const o2b = await waitPost(mine(t2b.code));
ok(o2b && /Prize: bragging rights/.test(o2b.content), 'no prize typed: it says bragging rights', o2b && o2b.content);

/* the host leaves without announcing */
const t3 = await tourn('Gone');
open(t3.h, { tp: 'Ghost prize' });
t3.h.close();
await sleep(1200);
ok(!posts.some((p) => /Ghost prize/.test(p.content || '')), 'a lobby whose host left without announcing it is never announced');

/* names and prizes come from players */
const t4 = await tourn('Bad *name*');
announce(t4.h, { tp: '@everyone **free**' });
const o4 = await waitPost(mine(t4.code));
ok(o4 && !/@everyone/.test(o4.content) && /\\\*\\\*free\\\*\\\*/.test(o4.content), 'mentions and Markdown in the prize are broken up', o4 && o4.content);

/* one address cannot flood the channel: TFEED_IP is 7 an hour, and the tournaments above have used some of them */
const before = posts.filter((p) => /opened a tournament|underway|won the tournament/.test(p.content || '')).length;
const flood = [];
for (let i = 0; i < 6; i++) { const f = await tourn('Spam' + i); announce(f.h, { tp: 'Flood ' + i }); flood.push(f); }
await sleep(1500);
const after = posts.filter((p) => /opened a tournament|underway|won the tournament/.test(p.content || '')).length;
ok(after === 7 && after > before, 'one address gets at most TFEED_IP tournament posts an hour, however many lobbies it opens', { before, after });
for (const x of [t1, t2, t2b, t3, t4, ...flood]) x.h.close();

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

a.close(); b.close(); c.close(); priv.close();
let e2 = null;
for (let i = 0; i < 100 && !e2; i++) { e2 = edits.find((e) => /Nobody is riding/.test(e.content || '')); await sleep(50); }
ok(e2 && e2.id === board.id, 'when everyone leaves, the board says nobody is riding', edits.map((e) => e.content));
srv.close();
console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);

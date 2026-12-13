/* Progress that follows the account (2.28), and the Discord side of it. Starts a stand-in for Discord on port 8791, then talks to a dev server:
     npx wrangler dev --port 8796 --test-scheduled --var DISCORD_TEST_URL:http://localhost:8791/hook --var DISCORD_API_TEST:http://localhost:8791 \
       --var DISCORD_INTERACTIONS_TEST:1 --var DISCORD_BOT_TOKEN:test-token --var HUB_GAP_MS:300 --var ACCT_OFF:1 --var TS_AHEAD_MS:1500 --var TS_REMIND_MS:2500
     BASE=http://localhost:8796 node test/progress-sync.mjs
   Use a fresh local state (a new --persist-to folder). It covers: the hub keeping the exclusives (only ever more) and the Claude win count (only up,
   and not faster than duels can be won), the game and the hub agreeing on the bit numbers and the ladder, the ladder posts in Discord, that no
   Claude Slayer role is given any more (retired in 2.77.2), and the scheduled-tournament posts (sign-up link, reminder, start, lobby open with a join link). Needs Node 22. */
import http from 'node:http';
import { readFileSync } from 'node:fs';

const BASE = process.env.BASE || 'http://localhost:8796';
let fails = 0;
const ok = (c, m, x) => { if (!c) { fails++; console.log('  FAIL', m, x !== undefined ? JSON.stringify(x) : ''); } else console.log('  ok  ', m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rnd = (n) => Array.from({ length: n }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join('');
const GUILD = '1376703290284179476';

/* ---- a stand-in for Discord: the webhook, and the bot API for roles ---- */
const posts = [], puts = [], reqs = [];
const roles = [{ id: 'r-rider', name: 'Grid Rider' }, { id: 'r-slayer', name: '🧠 Claude Slayer' }];
const srv = http.createServer((req, res) => {
  let b = '';
  req.on('data', (c) => (b += c));
  req.on('end', () => {
    let j; try { j = JSON.parse(b); } catch (e) { j = {}; }
    reqs.push(req.method + ' ' + req.url);
    const json = (o, c = 200) => { res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
    if (req.url.startsWith('/hook')) { posts.push(j); res.writeHead(204); res.end(); return; }
    if (req.method === 'GET' && /\/guilds\/\d+\/roles$/.test(req.url)) return json(roles);
    const m = req.url.match(/\/guilds\/\d+\/members\/(\w+)\/roles\/([\w-]+)$/);
    if (m && (req.method === 'PUT' || req.method === 'DELETE')) { puts.push({ m: req.method, member: m[1], role: m[2] }); res.writeHead(204); res.end(); return; }
    if (req.method === 'PUT' && /\/commands$/.test(req.url)) return json([]);
    json({});
  });
});
await new Promise((r) => srv.listen(8791, r));
const said = (re, from = 0) => posts.slice(from).find((p) => re.test(p.content || ''));
const waitPost = async (re, from = 0, ms = 4000) => { const t0 = Date.now(); for (;;) { const p = said(re, from); if (p) return p; if (Date.now() - t0 > ms) return null; await sleep(40); } };

const fr = async (k, extra = {}) => { const r = await fetch(BASE + '/fr', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ k, a: 'hb', nm: 'Tester', xp: 100, c: 0x19e6ff, room: '', hide: 0, ...extra }) }); return { status: r.status, j: await r.json().catch(() => null) }; };
const me = async (k) => (await fr(k)).j.me; /* a check-in that sends nothing new (ex and cw left out) just reads back what is stored */
const gap = () => sleep(420);

/* ---- the game and the hub agree ---- */
console.log('== the game and the hub agree on the bit numbers and the ladder');
const html = readFileSync(new URL('../game/grid-runner.html', import.meta.url), 'utf8');
const hubSrc = readFileSync(new URL('../src/hub.js', import.meta.url), 'utf8');
const exr = [...(html.match(/const EXR\s*=\s*\[(.*?)\];/s) || [, ''])[1].matchAll(/\['(\w+)',\s*'([^']+)'/g)].map((m) => [m[1], m[2]]);
ok(exr.length >= 11 && exr.length <= 16, 'found the exclusive list in the game', exr.length);
const slayerBit = 1 << exr.findIndex((e) => e[0] === 'slayer');
const hubSlayer = +(hubSrc.match(/EX_SLAYER = 1 << (\d+)/) || [])[1];
ok(slayerBit === 1 << hubSlayer, 'the hub knows which bit is Claude Slayer', [slayerBit, hubSlayer]);
const cld = [...(html.match(/CLD\s*=\s*\[(\s*\[.*?\])\s*\],\s*CLN\s*=/s) || [, ''])[1].matchAll(/\[(\d+),\s*'(\w+)'\]/g)].map((m) => [+m[1], m[2]]);
const steps = [...(hubSrc.match(/CL_STEPS = \[(.*?)\];/s) || [, ''])[1].matchAll(/\[(\d+), '([^']+)'\]/g)].map((m) => [+m[1], m[2]]);
ok(cld.length === 5 && cld.length === steps.length, 'five ladder steps on both sides', [cld.length, steps.length]);
ok(cld.every(([n, k], i) => steps[i][0] === n && (exr.find((e) => e[0] === k) || [])[1] === steps[i][1]), 'same win counts and the same reward names', [cld, steps]);
ok(/a: 'hb',\s*nm: gDisp \|\| myName \|\| 'Rider',\s*xp: PROG\.xp,\s*c: myCol,\s*room: curRoom\(\),\s*hide: PROG\.hide,\s*ex: EXS,\s*cw: CWN/.test(html), 'the game sends ex and cw with every check-in');
ok(/exMerge\(\+j\.me\.ex \| 0,\s*\+j\.me\.cw \| 0\)/.test(html), 'the game merges what the hub sends back');

/* ---- the hub keeps progress ---- */
console.log('== a new device gets back what the account has');
await fetch(BASE + '/build.json');
/* a rider in the public arena: the arena tells the Worker its site address, which the cron uses for links in posts */
const ws = new WebSocket(BASE.replace(/^http/, 'ws') + '/ws?r=main-1');
await new Promise((res) => { ws.onopen = () => res(true); ws.onerror = () => res(false); });
ws.send(JSON.stringify({ t: 'h', u: 'u' + rnd(6), p: { nm: 'Sitekeeper', col: 0x19e6ff, me: [0, 0, 0, 74, 1, 0, 0] } }));
await sleep(500);
const A = rnd(32);
let r = await fr(A, { ex: 1 | 8, cw: 7 });
ok(r.status === 200 && r.j.me && r.j.me.ex === 9 && r.j.me.cw === 7, 'the first check-in keeps the exclusives and the wins from before', r.j && r.j.me);
await gap();
r = await fr(A, { ex: 4, cw: 7 });
ok(r.j.me.ex === 13, 'new bits are added to the old ones (1+8+4 = 13)', r.j.me);
await gap();
r = await fr(A, { ex: 0, cw: 0 });
ok(r.j.me.ex === 13 && r.j.me.cw === 7, 'a device that has nothing cannot take anything away', r.j.me);
await gap();
r = await fr(A, { ex: -5, cw: -5 });
ok(r.j.me.ex === 13 && r.j.me.cw === 7, 'negative values are ignored', r.j.me);
const big = (await fr(rnd(32), { ex: 99999999 })).j.me;
ok(big.ex === 0xffff, 'a huge bit mask is held to the 16 bits the game can use', big);
await gap();
r = await fr(A, { cw: 8 });
ok(r.j.me.cw === 8, 'one more win is taken', r.j.me);
await gap();
r = await fr(A, { cw: 9999 });
ok(r.j.me.cw > 8 && r.j.me.cw <= 8 + 6, 'a huge jump is held to a few wins at a time', r.j.me.cw);
const B = (await me(A)); /* "another device": the same key asks again and gets the same */
ok(B.ex === 13 && B.cw >= 9, 'another device with the same key gets the same progress', B);

console.log('== the ladder is posted in Discord, once per step');
const C = rnd(32);
let mark = posts.length;
await fr(C, { cw: 3 });
await gap();
ok(!said(/beaten Claude/, mark), 'a first report never announces old wins');
for (let i = 0; i < 6; i++) { await fr(C, { cw: 5 }); await gap(); }
let p = await waitPost(/beaten Claude \*\*5 times\*\*/, mark);
ok(p && /Sparring Partner/.test(p.content), 'passing 5 wins posts Sparring Partner', p && p.content);
const n5 = posts.slice(mark).filter((x) => /beaten Claude \*\*5 times/.test(x.content || '')).length;
for (let i = 0; i < 3; i++) { await fr(C, { cw: 5 }); await gap(); }
ok(posts.slice(mark).filter((x) => /beaten Claude \*\*5 times/.test(x.content || '')).length === n5 && n5 === 1, 'and only once', n5);
mark = posts.length;
for (let i = 0; i < 8 && !said(/\*\*10 times/, mark); i++) { await fr(C, { cw: 10 }); await gap(); }
p = await waitPost(/beaten Claude \*\*10 times\*\*/, mark);
ok(p && /Debugger/.test(p.content), '10 wins posts Debugger', p && p.content);
ok(p && p.allowed_mentions && p.allowed_mentions.parse.length === 0, 'the post cannot ping anybody');
const D = rnd(32);
await fr(D, { cw: 97, nm: 'Top Rider' });
mark = posts.length;
for (let i = 0; i < 6 && !said(/Singularity/, mark); i++) { await fr(D, { cw: 101, nm: 'Top Rider' }); await gap(); }
p = await waitPost(/Singularity/, mark);
ok(p && /Top Rider/.test(p.content) && /ladder is complete/.test(p.content), '100 wins posts Singularity', p && p.content);
const E = rnd(32);
mark = posts.length;
await fr(E, { cw: 4000, nm: 'Cheater' });
await gap(); await fr(E, { cw: 4000, nm: 'Cheater' });
ok((await me(E)).cw <= 150 + 6 && !said(/Cheater/, mark), 'a made-up count is capped at 150 and posts nothing');

/* ---- 2.77.2: the Claude Slayer role in Discord is retired (the stand-in still has one, to show the bot leaves it alone) ---- */
console.log('== no Claude Slayer role any more');
async function link(k, member) {
  const j = await (await fetch(BASE + '/dlink', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ a: 'code', k }) })).json();
  const i = { type: 2, guild_id: GUILD, member: { user: { id: member, username: member } }, data: { name: 'gridlink', options: [{ name: 'code', value: j.code }] } };
  const rr = await (await fetch(BASE + '/discord/interactions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(i) })).json();
  return rr.data && rr.data.content;
}
const F = rnd(32), G = rnd(32);
await fr(F, { ex: slayerBit, nm: 'SlayerFirst', xp: 500 });
await fr(G, { ex: 1, nm: 'NoSlayer', xp: 500 });
let msg = await link(F, 'm100');
ok(/Linked to/.test(msg || '') && /Grid Rider/.test(msg) && !/Claude Slayer/.test(msg), 'linking after beating Hard gives Grid Rider and says nothing about Claude Slayer', msg);
ok(puts.some((x) => x.m === 'PUT' && x.member === 'm100' && x.role === 'r-rider') && !puts.some((x) => x.role === 'r-slayer'), 'only Grid Rider was put on them', puts);
const sl = await (await fetch(BASE + '/dlink', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ a: 'slayer', k: F }) })).json();
ok(sl.off === 1 && !puts.some((x) => x.role === 'r-slayer'), 'a Hard win reported by an older page gives nothing', sl);
msg = await link(G, 'm200');
ok(msg && /Linked to/.test(msg) && !/Claude Slayer/.test(msg), 'a rider without it is linked the same way', msg);
await gap(); await fr(G, { ex: 1 | slayerBit, nm: 'NoSlayer', xp: 500 }); /* later, on another device, they beat Hard */
await fetch(BASE + '/__scheduled?cron=0+*/2+*+*+*');
await sleep(2000);
ok(!puts.some((x) => x.role === 'r-slayer'), 'the 2-hour check does not give it either', puts);
ok(!reqs.some((x) => /^POST .*\/roles$/.test(x)), 'and the bot never makes a role', reqs.filter((x) => /roles/.test(x)));

/* ---- scheduled tournaments in Discord ---- */
console.log('== scheduled tournaments: sign-up link, reminder, start, lobby open');
const H = rnd(32), SITE = BASE;
const tcall = async (o) => (await (await fetch(BASE + '/tsched', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ k: H, n: 'Hosty', ...o }) })).json());
const tick = () => fetch(BASE + '/__scheduled?cron=*+*+*+*+*');
const J2 = rnd(32), signUp = async (id) => (await (await fetch(BASE + '/tsched', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ k: J2, n: 'Joiny', a: 'join', id }) })).json());
/* 2.66: signing up and scheduling need a linked Discord (accounts are off on this server) */
await fr(H, { nm: 'Hosty' }); await fr(J2, { nm: 'Joiny' });
let nol = await tcall({ a: 'make', t: 'No Link Cup', at: Date.now() + 3600e3, mx: 4 });
ok(nol.e === 'discord', 'a rider without Discord linked cannot schedule a tournament (2.66)', nol);
await link(H, 'm300'); await link(J2, 'm301');
await sleep(1600);
mark = posts.length;
let mk = await tcall({ a: 'make', t: '$300 Test Finals', at: Date.now() + 4500, mx: 4, p: '$300', v: 300 });
ok(mk.ok && /^[A-HJ-NP-Z2-9]{5}$/.test(mk.id || ''), 'scheduled one 4.5 s ahead', mk);
ok((await signUp(mk.id)).ok, 'a second rider signs up');
p = await waitPost(/scheduled a tournament/, mark);
ok(p && p.content.includes(`${SITE}/?s=${mk.id}`), 'the schedule post carries the sign-up link', p && p.content);
ok(p && p.content.includes('**$300 Test Finals**') && p.content.includes('Prize: **$300** (worth 300 credits)'), 'it keeps the $ in the name and shows the prize set when scheduling (2.42.1)', p && p.content);
{ const v = (await tcall({ a: 'list' })).list.find((x) => x.id === mk.id); ok(v && v.p === '$300' && v.v === 300, 'the list carries the prize and its worth', v); }
await sleep(2200); /* now inside the 2.5 s reminder window */
await tick();
p = await waitPost(/starts <t:/, mark);
ok(p && /Test Finals/.test(p.content) && p.content.includes(`/?s=${mk.id}`), 'the reminder comes from the cron, with nobody on the menu', p && p.content);
const remindN = posts.slice(mark).filter((x) => /starts <t:/.test(x.content || '')).length;
await tick(); await sleep(200);
ok(posts.slice(mark).filter((x) => /starts <t:/.test(x.content || '')).length === remindN, 'and only once');
await sleep(2600); /* past the start */
await tick();
p = await waitPost(/is starting now/, mark);
ok(p && /Test Finals/.test(p.content) && p.content.includes(`/?s=${mk.id}`), 'a start post when the time comes and the lobby is still closed', p && p.content);
await tick(); await sleep(200);
ok(posts.slice(mark).filter((x) => /is starting now/.test(x.content || '')).length === 1, 'also only once');
await sleep(1600);
const op = await tcall({ a: 'open', id: mk.id });
ok(op.ok, 'the host opens the lobby', op);
p = await waitPost(/is open, hosted by/, mark);
ok(p && p.content.includes(`code **${mk.id}**`) && p.content.includes(`${SITE}/?m=${mk.id}`), 'the open post has the code and a join link', p && p.content);
/* one that is opened before its start gets no "starting now" */
await sleep(1600);
mark = posts.length;
const mk2 = await tcall({ a: 'make', t: 'Early Bird', at: Date.now() + 4200, mx: 4 });
await signUp(mk2.id);
await sleep(1700);
await tcall({ a: 'open', id: mk2.id });
await sleep(2800);
await tick(); await sleep(300);
ok(!said(/Early Bird.*starting now/, mark) && !!said(/Early Bird.*is open, hosted by/, mark), 'a lobby opened early gets the open post and no start post', posts.slice(mark).map((x) => x.content));

/* 2.38.2: nobody else signs up by the start: it is called off, quietly */
console.log('== a scheduled tournament nobody else signed up for');
await sleep(1600);
mark = posts.length;
const mk3 = await tcall({ a: 'make', t: 'Lonely Cup', at: Date.now() + 4200 });
ok(mk3.ok, 'scheduled one with no limit (nothing sent for most riders)', mk3);
let lst = await tcall({ a: 'list' });
const v3 = lst.list.find((x) => x.id === mk3.id);
ok(v3 && v3.mx === 0 && v3.n === 1, 'it is listed with no limit and only the host', v3);
await sleep(1700);
const op3 = await tcall({ a: 'open', id: mk3.id });
ok(op3.e === 'alone', 'the host cannot open the lobby while nobody else has signed up', op3);
await sleep(2800); /* past the start */
await tick(); await sleep(400);
lst = await tcall({ a: 'list' });
ok(!lst.list.some((x) => x.id === mk3.id), 'at the start time it is called off and leaves the list');
ok(!said(/Lonely Cup.*(starting now|is open)/, mark), 'and nothing about it starting is posted', posts.slice(mark).map((x) => x.content));
ok((await tcall({ a: 'open', id: mk3.id })).e === 'gone', 'opening it afterwards says it is gone');

try { ws.close(); } catch (e) {}
srv.close();
console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);

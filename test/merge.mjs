/* Merging a rider into an account (2.64, src/merge.js): one person's phone rider folded into their PC account.
   Starts its own dev servers (three, one after another, on one saved state): the first sets up a phone rider and a PC account with
   scores, XP, medals, friends, requests and messages; the second starts with MERGE_EXTRA=<phone>:<pc> and checks the sums, the friends,
   the messages, that the phone rider is gone and can write nothing, and that /acct hands its device the account; a page that still has
   the phone rider switches to the account by itself. The third starts again with the same merge and checks nothing was added twice.
     node test/merge.mjs        (needs Playwright for the page part; PORT=8781 by default, it also uses the two ports after it) */
import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '..');
const WR = path.join(ROOT, 'node_modules/wrangler/bin/wrangler.js');
const PORT = +(process.env.PORT || 8781);
const STATE = fs.mkdtempSync(path.join(os.tmpdir(), 'gr-merge-'));
let fails = 0, BASE = '';
const ok = (c, m, x) => { if (!c) { fails++; console.log('  FAIL', m, x !== undefined ? JSON.stringify(x) : ''); } else console.log('  ok  ', m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rnd = (n) => Array.from({ length: n }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join('');
const idOf = (k) => crypto.createHash('sha256').update('gr1:' + k).digest('hex').slice(0, 16);
const post = async (p, o) => { const r = await fetch(BASE + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o) }); let j = null; try { j = JSON.parse(await r.text()); } catch (e) {} return { status: r.status, j }; };
const get = async (p) => (await fetch(BASE + p, { cache: 'no-store' })).json();
const need = (l) => 120 + 30 * l;
const lvOf = (xp) => { let l = 1, x = xp; while (l < 100 && x >= need(l)) { x -= need(l); l++; } return l; };
const chDay = (t) => Math.floor((t - 9 * 3600000) / 86400000);

let server = null;
async function start(port, vars) {
  const args = [WR, 'dev', '--port', String(port), '--persist-to', STATE, '--var', 'LB_MIN_MS:300', '--var', 'LB_CACHE_MS:0', '--var', 'HUB_GAP_MS:300', '--var', 'ACCT_RPM:5000', '--var', 'ACCT_NEW_DAY:5000', '--var', 'GR_NOEV:1', '--var', 'WIN_MIN_MS:0'];
  for (const v of vars) args.push('--var', v);
  server = spawn(process.execPath, args, { cwd: ROOT, env: process.env });
  let log = '';
  server.stdout.on('data', (d) => { log += d; });
  server.stderr.on('data', (d) => { log += d; });
  BASE = 'http://localhost:' + port;
  for (let i = 0; i < 90; i++) { await sleep(1000); try { if ((await fetch(BASE + '/build.json')).ok) return; } catch (e) {} }
  console.log(log.slice(-1500));
  throw new Error('the dev server did not start');
}
function stop() {
  if (!server) return;
  if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(server.pid), '/T', '/F']);
  else server.kill();
  server = null;
}

const kPh = rnd(32), kPc = rnd(32), kC = rnd(32), kD = rnd(32), kE = rnd(32);
const idPh = idOf(kPh), idPc = idOf(kPc), idC = idOf(kC);
const nmPh = 'Ph' + rnd(6), nmPc = 'Pc' + rnd(6), nmC = 'Cfr' + rnd(5), nmD = 'Dfr' + rnd(5), nmE = 'Efr' + rnd(5);
const today = chDay(Date.now()), t0 = Date.now();
const hb = async (k, nm, extra = {}) => { await sleep(350); return (await post('/fr', { k, a: 'hb', nm, c: 0x19e6ff, room: '', hide: 0, ...extra })).j; };
const codeOf = async (k, nm) => (await hb(k, nm)).me.code;
const befriend = async (k1, n1, k2, n2, accept = true) => {
  await post('/fr', { k: k1, a: 'add', to: await codeOf(k2, n2) });
  if (!accept) return;
  const id1 = idOf(k1);
  await post('/fr', { k: k2, a: 'acc', id: id1 });
};

try {
  console.log('== before: a phone rider and a PC account');
  await start(PORT, []);
  ok((await post('/acct', { a: 'new', u: nmPc, k: kPc, p: 'merge-test-pass' })).j.ok === 1, 'the PC rider has an account');
  ok((await post('/lb', { k: kPh, kills: 20, life: 81, nm: nmPh, c: 0xff2e63, pf: 'm', rw: 2 })).status === 204, 'the phone rider is on the board');
  await sleep(400);
  ok((await post('/lb', { k: kPc, kills: 21, life: 78.3, nm: nmPc, c: 0x19e6ff, pf: 'd', rw: 3 })).status === 204, 'and the PC rider');
  ok((await post('/lb', { k: kPh, win: { i: 'mrg1:1:' + idPh, p: 'Cup', q: 100, n: 4 } })).status === 204, 'the phone rider won a tournament');
  await hb(kPh, nmPh, { xp: 900, ex: 2, cw: 3, tw: 1, em: 2, cc: 3, lt: t0, dd: today, ds: 4 });
  await hb(kPc, nmPc, { xp: 3300, ex: 4, cw: 5, em: 1, cc: 1, lt: t0 - 60000, dd: today - 1, ds: 2 });
  await hb(kC, nmC); await hb(kD, nmD); await hb(kE, nmE);
  await befriend(kC, nmC, kPh, nmPh); /* C and the phone: friends */
  await befriend(kD, nmD, kPh, nmPh, false); /* D asked the phone, not answered */
  await befriend(kPc, nmPc, kD, nmD); /* D and the PC: friends */
  await befriend(kE, nmE, kPh, nmPh); /* E and the phone: friends */
  await befriend(kE, nmE, kPc, nmPc, false); /* E asked the PC, not answered */
  await befriend(kPc, nmPc, kPh, nmPh); /* the two of them are friends with each other */
  await sleep(900);
  ok((await post('/fr', { k: kC, a: 'msg', to: idPh, tx: 'hello phone' })).j.ok !== false, 'C writes to the phone rider');
  await sleep(900);
  await post('/fr', { k: kPh, a: 'msg', to: idC, tx: 'hi C' });
  const pcBefore = await hb(kPc, nmPc), phBefore = await hb(kPh, nmPh);
  ok(pcBefore.me.xp === 3300 && phBefore.me.xp === 900 && phBefore.friends.length === 3 && pcBefore.friends.length === 2, 'set up: XP and friends as planned', { pc: pcBefore.me, ph: phBefore.me, f: [phBefore.friends.length, pcBefore.friends.length] });
  stop();

  console.log('== the merge');
  await start(PORT + 1, ['MERGE_EXTRA:' + idPh + ':' + idPc]);
  const lb = await get('/lb?me=' + idPc);
  ok(lb.mine && lb.mine.kills === 41 && lb.mine.life === 81 && lb.mine.rw === 5 && lb.mine.tw === 1 && lb.mine.nm === nmPc && lb.mine.pf === 'd', 'derezzes and wins added, the better longest ride, the PC name kept', lb.mine);
  ok(!lb.rows.some((r) => r.id === idPh) && !(lb.rws || []).some((r) => r.id === idPh) && !(lb.champs || []).some((r) => r.id === idPh), 'the phone rider has left the board');
  ok((lb.champs || []).some((r) => r.id === idPc && r.n === 1), 'the tournament win moved to the account');
  ok((lb.wins || []).some((w) => w.id === idPc && w.nm === nmPc), 'and the winners list shows the account');
  const me = await hb(kPc, nmPc, { xp: 3300, cw: 5, em: 1, cc: 1, lt: t0 - 60000, dd: today - 1, ds: 2 });
  ok(me.me.xp === 4200 && me.me.lv === lvOf(4200), 'XP added together, the level follows', me.me);
  ok(me.me.ex === 6 && me.me.cw === 8 && me.me.tw === 1 && me.me.ds === 4 && me.me.dd === today, 'medals combined, Claude wins and tournament wins added, the better daily streak', me.me);
  ok(me.me.em === 2 && me.me.cc === 3, 'the later emblem and card pick (the phone one) kept', me.me);
  const fr = Object.fromEntries(me.friends.map((f) => [f.nm, f]));
  ok(me.friends.length === 3 && fr[nmC] && fr[nmD] && fr[nmE] && !me.friends.some((f) => f.id === idPh), 'friends: C (from the phone), D, and E (whose request to the PC is now accepted); not itself', me.friends.map((f) => f.nm));
  ok(!me.reqs.length, 'no requests left over (D asked the phone, but D and the PC were already friends)', me.reqs);
  const c = await hb(kC, nmC);
  ok(c.friends.length === 1 && c.friends[0].id === idPc && c.friends[0].nm === nmPc, "C's friend is now the account", c.friends);
  const th = await post('/fr', { k: kC, a: 'th', id: idPc });
  const tx = ((th.j && th.j.th && th.j.th.msgs) || []).map((m) => m.tx);
  ok(tx.includes('hello phone') && tx.includes('hi C'), 'their messages moved to the account', th.j);
  ok((await get('/lb?p=' + idPc)).kills === 41, 'the profile card shows the sums');

  console.log('== the phone rider afterwards');
  const chk = await post('/acct', { a: 'chk', u: nmPh, k: kPh });
  ok(chk.j.s === 'merged' && chk.j.nm === nmPc && chk.j.k === kPc, 'its device asks about its account and is handed the one it went into', chk.j);
  ok((await post('/acct', { a: 'chk', u: nmPc, k: kPc })).j.s === 'mine', 'the account itself is unchanged');
  ok((await post('/lb', { k: kPh, kills: 50, life: 90, nm: nmPh, c: 1, pf: 'm' })).status === 410, 'it cannot write a board row again (410)');
  ok((await post('/fr', { k: kPh, a: 'hb', nm: nmPh, xp: 1000 })).status === 410, 'nor a friends profile (410)');
  ok((await post('/acct', { a: 'new', u: 'Fresh' + rnd(5), k: kPh, p: 'merge-test-pass' })).status === 409, 'nor claim a new name');
  await post('/lb', { k: kPh, win: { i: 'mrg2:1:' + idPh, p: 'Cup', q: 100, n: 4 } });
  ok(((await get('/lb')).champs || []).some((r) => r.id === idPc && r.n === 2), 'a tournament win it still reports goes to the account');

  console.log('== its page switches by itself');
  let pw = null;
  try { pw = createRequire(path.join(ROOT, 'package.json'))('playwright'); } catch (e) { console.log('  (Playwright not installed: page part skipped)'); }
  if (pw) {
    const b = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    const ctx = await b.newContext({ viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    const pro = { p: { [nmPh.toLowerCase()]: { n: nmPh, k: 20, b: 81, key: kPh, x: 900, f: 1 } } };
    await ctx.addInitScript(([pro, nm, svc]) => {
      if (sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem('gr-pro', JSON.stringify(pro));
      localStorage.setItem('gr-name', nm);
      localStorage.setItem('gr-svc', JSON.stringify(svc));
      localStorage.setItem('gr-voice', '{"on":0}');
      localStorage.setItem('gr-wn', '9.9.9');
      window.GR_NOEV = 1;
    }, [pro, nmPh, { [nmPh.toLowerCase()]: { hk: 5, bs: 7, cd: 2 }, [nmPc.toLowerCase()]: { hk: 1, bs: 3 } }]);
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(BASE + '/');
    let box = '';
    for (let i = 0; i < 40 && !/One account now/.test(box); i++) { await sleep(250); box = await p.evaluate(() => ($('acg') && $('acg').style.display === 'flex' ? $('acg').innerText : '')); }
    ok(/One account now/.test(box) && box.includes(nmPh) && box.includes(nmPc), 'it says the phone rider was merged into the account', box);
    const st = await p.evaluate(([a, b]) => ({ nm: myName, has: Object.keys(PRO.p), key: (PRO.p[b] || {}).key, acc: (PRO.p[b] || {}).a, old: !!PRO.p[a], svc: JSON.parse(localStorage.getItem('gr-svc') || '{}') }), [nmPh.toLowerCase(), nmPc.toLowerCase()]);
    ok(st.nm === nmPc && !st.old && st.key === kPc && st.acc === 1, 'this device now rides as the account (its key, protected); the phone rider is gone from it', st);
    ok(st.svc[nmPc.toLowerCase()] && st.svc[nmPc.toLowerCase()].hk === 6 && st.svc[nmPc.toLowerCase()].bs === 7 && st.svc[nmPc.toLowerCase()].cd === 2 && !st.svc[nmPh.toLowerCase()], 'its record counters on this device go with it', st.svc);
    await p.locator('#acg button', { hasText: 'Start riding' }).click();
    ok(await p.evaluate(() => $('acg').style.display === 'none'), 'Start riding closes the box');
    let pr = null;
    for (let i = 0; i < 40; i++) { await sleep(500); pr = await p.evaluate(() => ({ xp: PROG.xp, k: gKills, b: gBest })); if (pr.xp >= 4200 && pr.k >= 41) break; }
    ok(pr.xp >= 4200 && pr.k >= 41 && pr.b >= 81, 'and it takes the merged XP and derezzes from the server', pr);
    await p.reload();
    await sleep(3000);
    ok(await p.evaluate((n) => myName === n && $('acg').style.display !== 'flex', nmPc), 'after a reload it is still the account, with nothing to answer');
    ok(!errs.length, 'no page errors', errs);
    await b.close();
  }
  stop();

  console.log('== started again with the same merge');
  await start(PORT + 2, ['MERGE_EXTRA:' + idPh + ':' + idPc]);
  const lb2 = await get('/lb?me=' + idPc);
  ok(lb2.mine.kills >= 41 && lb2.mine.kills < 60 && lb2.mine.rw === 5, 'nothing is added twice on the board', lb2.mine);
  const me2 = await hb(kPc, nmPc, { xp: 3300 });
  ok(me2.me.xp >= 4200 && me2.me.xp < 5000 && me2.me.cw === 8 && me2.friends.length === 3, 'nor in the hub', me2.me);
  ok((await post('/lb', { k: kPh, kills: 50, life: 90, nm: nmPh, c: 1, pf: 'm' })).status === 410, 'the phone rider stays merged');
} catch (e) {
  fails++;
  console.log('  FAIL', e && e.stack ? e.stack : e);
} finally {
  stop();
  try { fs.rmSync(STATE, { recursive: true, force: true }); } catch (e) {}
}
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);

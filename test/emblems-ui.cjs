/* Emblems and calling cards in the game (2.60): the locker in the Combat Record, goals, the pick and where it shows (the record, the Global
   leaderboard, Friends, the profile card, other riders in the arena). Needs Playwright with Chromium and a dev server with accounts off:
     npx wrangler dev --port 8799 --var HUB_GAP_MS:300 --var ACCT_OFF:1
     SITE=http://localhost:8799 node test/emblems-ui.cjs */
const { chromium } = require('playwright');
const BASE = process.env.SITE || 'http://localhost:8799';
let fails = 0;
const ok = (c, m, x) => { if (!c) { fails++; console.log('  FAIL', m, x !== undefined ? JSON.stringify(x) : ''); } else console.log('  ok  ', m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ARGS = ['--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
async function until(f, ms = 8000, step = 150) { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await f()) return true; } catch (e) {} await sleep(step); } return false; }

(async () => {
  const b = await chromium.launch({ args: ARGS }), errs = [];
  const open = async (nm, vp) => {
    const ctx = await b.newContext(vp || { viewport: { width: 1100, height: 760 } });
    await ctx.addInitScript((n) => { try { localStorage.setItem('gr-voice', '{"on":0}'); if (!localStorage.getItem('gr-name')) localStorage.setItem('gr-name', n); } catch (e) {} }, nm);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(BASE + '/');
    await sleep(2500);
    return { ctx, p };
  };
  const { ctx, p } = await open('Lockerman');

  console.log('== the lists');
  const L0 = await p.evaluate(() => ({ e: EMB.length, c: CARD.length, ids: new Set([...EMB.map((x) => x[0]), ...CARD.map((x) => 'c' + x[0])]).size, free: [EMB[0][6], CARD[0][2]], fr: Object.keys(EMBF), bad: EMB.filter((x) => !EMBF[x[2]]).map((x) => x[0]) }));
  ok(L0.e >= 20 && L0.c >= 16 && L0.ids === L0.e + L0.c && L0.free.every((x) => x === null) && !L0.bad.length, 'twenty emblems and sixteen calling cards with their own ids; the first of each is free', L0);
  ok(L0.e <= 64 && L0.c <= 64, 'within what the server keeps (0 to 63)');

  console.log('== goals');
  await p.evaluate(() => { gKills = 0; gRW = 0; gBest = 0; prgShow(true, 'prog'); });
  const st0 = await p.evaluate(() => { const s = lookStats(); return { ok: EMB.map((x, i) => embOk(i, s)).filter(Boolean).length, c: CARD.map((x, i) => cardOk(i, s)).filter(Boolean).length }; });
  ok(st0.ok === 1 && st0.c === 1, 'a new rider has only the first emblem and card', st0);
  await p.evaluate(() => { gKills = 120; svcAdd('hk', 12); prgRender(); });
  const st1 = await p.evaluate(() => ({ spark: embOk(EMB.findIndex((x) => x[0] === 'spark')), first: embOk(EMB.findIndex((x) => x[0] === 'first')), blade: embOk(EMB.findIndex((x) => x[0] === 'blade')) }));
  ok(st1.spark && st1.first && !st1.blade, '100 derezzes and 10 real riders unlock theirs, 1,000 not yet', st1);
  ok(await p.evaluate(() => { exGrant('slayer', true); return embOk(EMB.findIndex((x) => x[0] === 'breaker')); }), 'beating Claude on Hard before 2.60 (the Claude Slayer medal) counts');

  console.log('== the locker');
  const lk = await p.evaluate(() => ({ tabs: [...document.querySelectorAll('#prg .lkt button')].map((x) => x.textContent), n: document.querySelectorAll('#prg .lkg .lk').length, no: document.querySelectorAll('#prg .lkg .lk.no').length, eq: document.querySelectorAll('#prg .lkg .lk.eq').length }));
  ok(/Emblems \d+\/\d+/.test(lk.tabs[0]) && /Calling cards \d+\/\d+/.test(lk.tabs[1]) && lk.n === L0.e && lk.eq === 1 && lk.no > 10, 'Emblems and Calling cards tabs, every emblem, the locked ones marked', lk);
  await p.evaluate(() => { const i = EMB.findIndex((x) => x[0] === 'blade'); document.querySelectorAll('#prg .lkg .lk')[i].click(); });
  const lt = await p.evaluate(() => ({ em: PROG.em, info: document.querySelector('#prg .lki').innerText }));
  ok(lt.em === 0 && /Derez 1,000 riders or bots/.test(lt.info) && /120 \/ 1,000/.test(lt.info), 'tapping a locked one shows its goal and how far, and does not wear it', lt);
  await p.evaluate(() => { const i = EMB.findIndex((x) => x[0] === 'spark'); document.querySelectorAll('#prg .lkg .lk')[i].click(); });
  const eq = await p.evaluate(() => ({ em: PROG.em, q: PRO.p[PRO.cur].em, lt: PRO.p[PRO.cur].lt, info: document.querySelector('#prg .lki').innerText, head: document.querySelector('#prg .rtag .emb').getAttribute('aria-label') }));
  ok(eq.em === 1 && eq.q === 1 && eq.lt > 0 && /Equipped/.test(eq.info) && /Spark/.test(eq.head), 'tapping an unlocked one wears it, saves it and shows it on the record', eq);
  await p.evaluate(() => { document.querySelectorAll('#prg .lkt button')[1].click(); });
  await p.evaluate(() => { gKills = 600; prgRender(); const i = CARD.findIndex((x) => x[0] === 'circuit'); document.querySelectorAll('#prg .lkc .lk')[i].click(); });
  ok(await p.evaluate(() => PROG.cc === CARD.findIndex((x) => x[0] === 'circuit') && document.querySelector('#prg .rtag .ccard').title === 'Circuit Board calling card'), 'a calling card the same way, and the record wears it');
  ok(await until(async () => { const j = await p.evaluate(async () => (await (await fetch('/fr', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ k: PRO.p[PRO.cur].key, a: 'hb', nm: myName, xp: PROG.xp, c: myCol, room: '', hide: 0 }) })).json())); return j && j.me && j.me.em === 1 && j.me.cc === 3; }, 9000, 800), 'the pick reaches the friends hub');

  console.log('== two devices: the latest pick wins');
  const tk = await p.evaluate(() => {
    const q = PRO.p[PRO.cur], t = q.lt;
    lookTake({ em: 5, cc: 6, lt: t - 1000 });
    const old = [PROG.em, PROG.cc];
    lookTake({ em: 5, cc: 6, lt: t + 1000 });
    return { old, now: [PROG.em, PROG.cc], lt: q.lt === t + 1000 };
  });
  ok(tk.old.join() === '1,3' && tk.now.join() === '5,6' && tk.lt, 'an older pick from the hub is ignored, a newer one is taken', tk);
  await p.evaluate(() => { PROG.em = 1; PROG.cc = 3; lookSave(); });
  await p.reload();
  await sleep(2500);
  ok(await p.evaluate(() => PROG.em === 1 && PROG.cc === 3), 'the pick is still there after a reload');

  console.log('== where it shows');
  await p.evaluate(() => { prgShow(false); showG(true); });
  ok(await until(() => p.evaluate(() => { const rows = [...document.querySelectorAll('#glb .row.gr')].filter((r) => r.querySelector('.gnm')); return rows.length > 0 && rows.every((r) => r.querySelector('.emb')); }), 9000), 'every row on the Global leaderboard has an emblem');
  ok(await p.evaluate(() => /Spark/.test(gRowEl({ id: gMe, nm: myName, txt: '1' }, 0).querySelector('.emb').getAttribute('aria-label')) && /Grid Reaper/.test(gRowEl({ id: 'ffff0000ffff0000', nm: 'Other', txt: '1', em: 3 }, 1).querySelector('.emb').getAttribute('aria-label'))), 'your row has yours, and the row of another rider has theirs');
  await p.evaluate(() => showG(false));
  const fw = await p.evaluate(() => frWho({ nm: 'Pal', lv: 7, em: 3 }).querySelector('.emb').getAttribute('aria-label'));
  ok(/Grid Reaper/.test(fw), 'a friend in the Friends list has theirs', fw);
  await p.route('**/lb?p=*', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: 'abcdef0123456789', nm: 'Rivalrider', lv: 57, c: 0xff2e63, kills: 9000, life: 900, rw: 120, tw: 2, cw: 30, ex: 3, em: 11, cc: 9, since: Date.now() - 9e9 }) }));
  await p.evaluate(() => pfShow('abcdef0123456789', 'Rivalrider'));
  ok(await until(() => p.evaluate(() => { const c = document.querySelector('#pfd .pfcc'); return c && c.title === 'Inferno calling card' && /On Fire/.test(c.querySelector('.emb').getAttribute('aria-label')) && /Rivalrider/.test(c.innerText); })), 'a profile card opens with their calling card, emblem and name');
  await p.evaluate(() => pfHide());

  console.log('== other riders in the arena');
  const two = await open('Watcher');
  await p.evaluate(() => $('go').click());
  await two.p.evaluate(() => $('go').click());
  ok(await until(() => two.p.evaluate(() => [...remotes.values()].some((c) => c.nm === 'Lockerman' && c.em === 1 && c.cc === 3)), 12000), 'another rider sees your emblem and card');
  await two.ctx.close();

  console.log('== phones');
  for (const w of [390, 320]) {
    const ph = await open('Phonelocker', { viewport: { width: w, height: 760 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    const o = await ph.p.evaluate(() => { prgShow(true, 'prog'); const L = $('prg'); const r = []; for (const t of [0, 1]) { document.querySelectorAll('#prg .lkt button')[t].click(); r.push({ side: L.scrollWidth > L.clientWidth + 1, cut: [...L.querySelectorAll('.lk, .ccard')].filter((e) => e.getBoundingClientRect().right > L.getBoundingClientRect().right + 1).length }); } return r; });
    ok(o.every((x) => !x.side && !x.cut), w + 'px: the locker fits, both tabs', o);
    await ph.ctx.close();
  }
  ok(errs.length === 0, 'no page errors', errs);
  await ctx.close();
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nall passed');
  process.exit(fails ? 1 : 0);
})();

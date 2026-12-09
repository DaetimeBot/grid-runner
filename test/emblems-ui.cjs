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
  const open = async (nm, vp, pre) => {
    const ctx = await b.newContext(vp || { viewport: { width: 1100, height: 760 } });
    await ctx.addInitScript((n) => { try { localStorage.setItem('gr-voice', '{"on":0}'); if (!localStorage.getItem('gr-name')) localStorage.setItem('gr-name', n); } catch (e) {} }, nm);
    const p = await ctx.newPage();
    if (pre) await pre(p);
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
  await until(() => p.evaluate(() => $('ltip') && $('ltip').style.display === 'block'));
  const lt = await p.evaluate(() => ({ em: PROG.em, info: $('ltip').innerText, bar: !!$('ltip').querySelector('.ltb i') }));
  ok(lt.em === 0 && /Light Blade/.test(lt.info) && /Locked/i.test(lt.info) && /To unlock: Derez 1,000 riders or bots/.test(lt.info) && /120 \/ 1,000/.test(lt.info) && lt.bar, 'tapping a locked one opens its info box: the goal, a progress bar and how far; it is not worn', lt);
  await p.evaluate(() => { const i = EMB.findIndex((x) => x[0] === 'spark'); document.querySelectorAll('#prg .lkg .lk')[i].click(); });
  await sleep(200);
  const eq = await p.evaluate(() => ({ em: PROG.em, q: PRO.p[PRO.cur].em, lt: PRO.p[PRO.cur].lt, info: $('ltip').style.display === 'block' ? $('ltip').innerText : '', head: document.querySelector('#prg .rtag .emb').getAttribute('aria-label') }));
  ok(eq.em === 1 && eq.q === 1 && eq.lt > 0 && /Equipped/i.test(eq.info) && /How you unlocked it: Derez 100 riders or bots/.test(eq.info) && /120 derezzes so far/.test(eq.info) && /Spark/.test(eq.head), 'tapping an unlocked one wears it, saves it, shows it on the record, and its box says how you unlocked it', eq);
  await p.evaluate(() => { document.querySelectorAll('#prg .lkt button')[1].click(); });
  await p.evaluate(() => { gKills = 600; prgRender(); const i = CARD.findIndex((x) => x[0] === 'circuit'); document.querySelectorAll('#prg .lkc .lk')[i].click(); });
  ok(await p.evaluate(() => PROG.cc === CARD.findIndex((x) => x[0] === 'circuit') && document.querySelector('#prg .rtag .ccard').getAttribute('aria-label') === 'Circuit Board calling card'), 'a calling card the same way, and the record wears it');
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
  ok(await until(() => p.evaluate(() => { const c = document.querySelector('#pfd .pfcc'); return c && c.getAttribute('aria-label') === 'Inferno calling card' && /On Fire/.test(c.querySelector('.emb').getAttribute('aria-label')) && /Rivalrider/.test(c.innerText); })), 'a profile card opens with their calling card, emblem and name');
  await p.evaluate(() => pfHide());

  console.log('== the leaderboard rows (2.63)');
  ok(await p.evaluate(() => {
    gRows = [{ id: 'a100000000000001', nm: 'Xa', kills: 5, life: 9, em: 3, lv: 2 }];
    const k = gList('kills')[0], l = gList('life')[0];
    return k.em === 3 && l.em === 3;
  }), 'the Kills and Game time lists keep each rider\'s emblem (they all showed the first one)');
  const FIX = { rows: [['Cook', 388, 1, 54, 15], ['Pump', 292, 0, 37, 0], ['Est x 99', 277, 1, 43, 0], ['NoobFrmLumbridge', 188, 0, 33, 0], ['XIM', 111, 1, 19, 0], ['EST x 99', 54, 0, 10, 0]].map(([nm, kills, tw, lv, em], i) => ({ id: 'b' + String(i).padStart(15, '0'), nm, kills, life: 100 - i, c: 0x19e6ff, pf: i % 2 ? 'm' : 'd', tw, ac: 1, lv, em })), mine: null, wins: [], champs: [], rws: [{ id: 'b000000000000003', nm: 'NoobFrmLumbridge', pf: 'm', n: 1, ac: 1, lv: 33, em: 4 }], gifts: [] };
  for (const w of [390, 320, 1100]) {
    const ph = await open('Boardlooker', { viewport: { width: w, height: 800 }, ...(w < 500 ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}) }, (q) => q.route(/\/lb(\?.*)?$/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(FIX) })));
    await ph.p.evaluate(() => showG(true));
    await until(() => ph.p.evaluate(() => document.querySelectorAll('#glr .row.gr .gnm').length >= 6), 9000);
    const nm = await ph.p.evaluate(() => [...document.querySelectorAll('#glr .row.gr .gnm')].map((e) => ({ t: e.textContent, w: Math.round(e.getBoundingClientRect().width), full: e.scrollWidth <= e.clientWidth + 1, emb: (e.parentNode.querySelector('.emb') || {}).getAttribute ? e.parentNode.querySelector('.emb').getAttribute('aria-label') : '' })));
    ok(nm.length >= 6 && nm.every((x) => x.full || x.w >= (w < 360 ? 40 : 100)), w + 'px: every name shows (in full, or a long one shortened with plenty showing; none shrinks to "...")', nm);
    if (w === 390) ok(/Rising Star/.test(nm[0].emb), 'and Cook shows his own emblem', nm[0]);
    if (w === 390) {
      await ph.p.evaluate(() => [...document.querySelectorAll('#glb button')].find((b) => b.textContent.trim() === 'Wins').click());
      await sleep(400);
      const rw = await ph.p.evaluate(() => { const e = document.querySelector('#glr .row.gr .gnm'); return { t: e.textContent, w: e.getBoundingClientRect().width, emb: e.parentNode.querySelector('.emb').getAttribute('aria-label') }; });
      ok(rw.t === 'NoobFrmLumbridge' && rw.w >= 40 && /First Contact/.test(rw.emb), 'the Wins tab too: name shown, emblem right', rw);
    }
    await ph.ctx.close();
  }

  console.log('== the info box');
  const bx = await open('Boxlooker');
  await bx.p.evaluate(() => { if ($('evp')) $('evp').style.display = 'none'; const r = gRowEl({ id: 'c000000000000001', nm: 'Tipper', txt: '5', em: 11, lv: 3 }, 0); r.style.cssText = 'position:fixed;top:300px;left:300px;width:380px;z-index:95;display:flex'; document.body.append(r); });
  const e1 = bx.p.locator('body > .row.gr .emb');
  await e1.hover();
  await sleep(250);
  const t1 = await bx.p.evaluate(() => ({ on: $('ltip').style.display === 'block', t: $('ltip').innerText }));
  ok(t1.on && /On Fire/.test(t1.t) && /How it is earned: Get a 15-derez streak in one ride/.test(t1.t) && !/Locked|Unlocked/i.test(t1.t), "pointing at another rider's emblem shows how it is earned", t1);
  await bx.p.mouse.move(5, 5);
  await sleep(200);
  ok(await bx.p.evaluate(() => $('ltip').style.display === 'none'), 'and it goes when the pointer leaves');
  await e1.click();
  await sleep(150);
  await bx.p.mouse.move(5, 5);
  await sleep(150);
  ok(await bx.p.evaluate(() => $('ltip').style.display === 'block'), 'a click pins it');
  await bx.p.keyboard.press('Escape');
  ok(await bx.p.evaluate(() => $('ltip').style.display === 'none'), 'Esc closes it');
  await bx.p.evaluate(() => { const e = document.querySelector('body > .row.gr .emb'); e.blur(); e.focus(); });
  ok(await bx.p.evaluate(() => $('ltip').style.display === 'block' && document.activeElement.getAttribute('aria-describedby') === 'ltip'), 'keyboard focus shows it too, tied to the emblem for screen readers');
  ok(await bx.p.evaluate(() => getComputedStyle($('ltip')).pointerEvents === 'none'), 'the box lets taps through to what is under it');
  await bx.p.evaluate(() => { document.activeElement.blur(); document.querySelector('body > .row.gr').remove(); });

  console.log('== the motion');
  const mo = await bx.p.evaluate(() => {
    prgShow(true, 'prog');
    const run = (e) => e.getAnimations({ subtree: true }).filter((a) => a.playState === 'running').length;
    const out = { emb: EMB.map((x, i) => run(document.body.appendChild(embSvg(i, 30)))), card: CARD.map((x, i) => run(document.body.appendChild(cardEl(i, { em: -1, tip: false })))), claude: (cldNew(7), run(document.body.appendChild(cldEmbEl(30)))) };
    const lockd = document.querySelector('#prg .lk.no svg');
    out.locked = lockd ? lockd.getAnimations({ subtree: true }).every((a) => a.playState === 'paused') : null;
    return out;
  });
  ok(mo.emb.every((n) => n >= 2) && mo.card.every((n) => n >= 2) && mo.claude >= 3, 'every emblem, every calling card and Claude\'s sigil move', mo);
  ok(mo.locked === true, 'locked ones in the locker stand still');
  await bx.ctx.close();
  {
    const ctx = await b.newContext({ reducedMotion: 'reduce' });
    const q = await ctx.newPage();
    await q.goto(BASE + '/');
    await sleep(2500);
    const n = await q.evaluate(() => document.body.appendChild(embSvg(5, 30)).getAnimations({ subtree: true }).length + document.body.appendChild(cardEl(3, { em: -1 })).getAnimations({ subtree: true }).filter((a) => a.playState === 'running').length);
    ok(n === 0, 'with reduced motion turned on in the system, nothing moves', n);
    await ctx.close();
  }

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

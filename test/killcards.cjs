/* Kill cards and Claude's own look (2.61): the calling card of a real rider who derezzes you, a smaller one when you derez a real rider,
   none for bots, and Claude's emblem and calling card, new every duel. Also the emblems in the in-match leaderboard. Needs Playwright with
   Chromium and a dev server with accounts off:
     npx wrangler dev --port 8799 --var HUB_GAP_MS:300 --var ACCT_OFF:1
     SITE=http://localhost:8799 node test/killcards.cjs */
const { chromium } = require('playwright');
const BASE = process.env.SITE || 'http://localhost:8799';
let fails = 0;
const ok = (c, m, x) => { if (!c) { fails++; console.log('  FAIL', m, x !== undefined ? JSON.stringify(x) : ''); } else console.log('  ok  ', m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ARGS = ['--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
async function until(f, ms = 8000, step = 150) { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await f()) return true; } catch (e) {} await sleep(step); } return false; }
const card = (p) => p.evaluate(() => { const k = document.getElementById('kcd'); return k && k.classList.contains('on') ? { mode: k.className, head: k.querySelector('.kch').textContent, name: (k.querySelector('.ccn b') || {}).textContent, sub: (k.querySelector('.ccn small') || {}).textContent, title: k.querySelector('.ccard').title, emb: k.querySelector('.emb').getAttribute('aria-label') } : null; });

(async () => {
  const b = await chromium.launch({ args: ARGS }), errs = [];
  const open = async (nm, setup) => {
    const ctx = await b.newContext({ viewport: { width: 1100, height: 760 } });
    await ctx.addInitScript(([n, s]) => { try { localStorage.setItem('gr-voice', '{"on":0}'); localStorage.setItem('gr-name', n); if (s) localStorage.setItem('gr-set', s); } catch (e) {} }, [nm, setup || '']);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errs.push(nm + ': ' + e.message));
    await p.goto(BASE + '/');
    await sleep(2500);
    await p.evaluate(() => { if ($('evp')) $('evp').style.display = 'none'; });
    return { ctx, p };
  };
  const A = await open('Cardsharp'), B = await open('Targetrider');
  await A.p.evaluate(() => { PROG.em = 5; PROG.cc = 9; lookSave(); });
  await A.p.evaluate(() => $('go').click());
  await B.p.evaluate(() => $('go').click());
  ok(await until(() => B.p.evaluate(() => [...remotes.values()].some((c) => c.nm === 'Cardsharp' && c.em === 5)), 15000) && (await until(() => A.p.evaluate(() => [...remotes.values()].some((c) => c.nm === 'Targetrider')), 15000)), 'two riders in the arena see each other');

  console.log('== a real rider derezzes you');
  await B.p.evaluate(() => kill(P, [...remotes.values()].find((c) => c.nm === 'Cardsharp')));
  const by = await card(B.p);
  ok(by && /by/.test(by.mode) && /Derezzed by/i.test(by.head) && by.name === 'Cardsharp' && /Level \d+/.test(by.sub) && by.title === 'Inferno calling card' && /Hunter/.test(by.emb), 'the one derezzed sees "Derezzed by" with their calling card, emblem, name and level', by);
  ok(await until(async () => { const c = await card(A.p); return c && /you/.test(c.mode) && c.name === 'Targetrider' && /Recruit/.test(c.emb) && c.title === 'Standard Issue calling card'; }, 8000), 'the one who derezzed sees "You derezzed" with theirs (a new rider: the free emblem and card)', await card(A.p));
  ok(await until(async () => !(await card(B.p)), 4000), 'the card goes away by itself');

  console.log('== bots have none');
  await B.p.evaluate(() => { kcHide(); P.alive = true; const bot = AIs.find((c) => !c.off); kill(P, bot); });
  ok(!(await card(B.p)), 'derezzed by a bot: no card');
  await B.p.evaluate(() => { const bot = AIs.find((c) => !c.off); bot.alive = true; kill(bot, P); });
  ok(!(await card(B.p)), 'derezzing a bot: no card');
  await B.p.evaluate(() => kill(P, 'w'));
  ok(!(await card(B.p)), 'hitting a wall: no card');

  console.log('== the in-match leaderboard');
  await A.p.evaluate(() => showLB(true));
  await sleep(500);
  const lb = await A.p.evaluate(() => [...document.querySelectorAll('#lbr .row')].map((r) => ({ t: r.textContent, emb: !!r.querySelector('.emb') })));
  ok(lb.filter((r) => !/\(bot\)/.test(r.t)).every((r) => r.emb) && lb.filter((r) => /\(bot\)/.test(r.t)).every((r) => !r.emb) && lb.some((r) => /\(bot\)/.test(r.t)), 'riders have their emblem, bots none', lb);
  await A.p.evaluate(() => showLB(false));
  await B.ctx.close();

  console.log('== the setting');
  ok(await A.p.evaluate(() => { showSet(true); const r = [...document.querySelectorAll('#stg .row, #stg label, #stg div')].some((e) => /^Kill cards/.test(e.textContent.trim())); showSet(false); return r; }), 'Settings has Kill cards');
  const C = await open('Nocards', JSON.stringify({ kc: false }));
  ok(await C.p.evaluate(() => { kcShow('by', kcOf({ nm: 'X', lv: 2 })); return SET.kc === false && !(document.getElementById('kcd') || { classList: { contains: () => false } }).classList.contains('on'); }), 'with Kill cards off, none show');
  await C.ctx.close();

  console.log("== Claude's own look");
  const cl = await A.p.evaluate(() => {
    const a = cldNew(1234),
      e1 = a.emb,
      t1 = a.title + a.tag;
    const e2 = cldNew(1234).emb;
    const seen = new Set(),
      ts = new Set();
    for (let i = 0; i < 60; i++) {
      const c = cldNew();
      seen.add(c.emb + c.art);
      ts.add(c.title + c.tag);
    }
    return { same: e1 === e2, t1, n: seen.size, t: ts.size };
  });
  ok(cl.same && cl.n === 60 && cl.t >= 58, 'one seed always draws the same Claude; 60 duels, 60 different looks', cl);
  await A.ctx.close();

  console.log('== in a duel');
  const D = await open('Dueler');
  await D.p.evaluate(() => $('duel').click());
  const vs = await (async () => { await until(() => card(D.p)); return card(D.p); })();
  ok(vs && /vs/.test(vs.mode) && /Your opponent/i.test(vs.head) && vs.name === 'Claude' && /^The \w+ \w+ · Sigil [0-9A-F]{4}$/.test(vs.sub) && /^Claude's emblem/.test(vs.emb), 'the duel opens with Claude\'s card: his title and sigil number', vs);
  const s1 = await D.p.evaluate(() => CLK.seed);
  await D.p.evaluate(() => { kcHide(); kill(P, AIs[0]); });
  const cby = await card(D.p);
  ok(cby && /by/.test(cby.mode) && cby.name === 'Claude' && cby.sub === vs.sub, 'Claude derezzes you: his card, the same one all duel', cby);
  await sleep(2600);
  await D.p.evaluate(() => { kcHide(); AIs[0].alive = true; kill(AIs[0], P); });
  const cyou = await card(D.p);
  ok(cyou && /you/.test(cyou.mode) && cyou.name === 'Claude', 'you derez Claude: his card', cyou);
  await D.p.evaluate(() => { duelOver = true; duelNew(); });
  const s2 = await D.p.evaluate(() => CLK.seed);
  const vs2 = await card(D.p);
  ok(s2 !== s1 && vs2 && /vs/.test(vs2.mode) && vs2.sub !== vs.sub, 'a rematch is a new duel: a new Claude', [s1, s2, vs2 && vs2.sub]);
  await D.ctx.close();

  ok(errs.length === 0, 'no page errors', errs);
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nall passed');
  process.exit(fails ? 1 : 0);
})();

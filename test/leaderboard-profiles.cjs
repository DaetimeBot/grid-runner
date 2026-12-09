/* 2.48: levels on the Global leaderboard, and profiles for riders with an account. Seeds its own riders, so use a fresh state folder:
     npx wrangler dev --port 8799 --var LB_CACHE_MS:0 --var LB_MIN_MS:300 --var HUB_GAP_MS:300 --persist-to <new folder>
     SITE=http://localhost:8799 node test/leaderboard-profiles.cjs */
const { chromium } = require('playwright');
const crypto = require('crypto');
const SITE = process.env.SITE || 'http://localhost:8799', D = require('os').tmpdir() + '/';
let n = 0, f = 0;
const ok = (c, m, x) => { n++; if (!c) f++; console.log((c ? 'ok   ' : 'FAIL ') + m + (c || x === undefined ? '' : ' ' + JSON.stringify(x))); };
const w = (ms) => new Promise((r) => setTimeout(r, ms));
const rnd = (k) => Array.from({ length: k }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join('');
const idOf = (k) => crypto.createHash('sha256').update('gr1:' + k).digest('hex').slice(0, 16);
const post = (p, b) => fetch(SITE + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
(async () => {
  /* riders: [name, kills, xp, account?, Claude wins] */
  const R = [['ProfAlpha', 412, 28000, true, 7], ['ProfBeta', 300, 14000, false, 0], ['ProfGamma', 250, 3000, true, 0], ['ProfDelta', 100, 400, false, 0]];
  const K = {};
  for (const [nm, kills, xp, acc, cw] of R) {
    const k = rnd(32); K[nm] = k;
    await post('/fr', { k, a: 'hb', nm, xp, c: 0x19e6ff, room: '', cw });
    await post('/lb', { k, kills, life: kills * 2, nm, c: 0x19e6ff, pf: 'd' });
    if (acc) ok((await post('/acct', { a: 'new', u: nm, k, p: 'Test-' + rnd(10) })).ok, 'made an account for ' + nm);
  }
  const j = await (await fetch(SITE + '/lb')).json();
  const row = (nm) => j.rows.find((r) => r.nm === nm);
  ok(R.every(([nm]) => row(nm) && row(nm).lv > 0), 'every row has the rider level', j.rows.map((r) => [r.nm, r.lv]));
  ok(row('ProfAlpha').lv === 39 && row('ProfDelta').lv === 3, 'and it is the level from their progress', [row('ProfAlpha').lv, row('ProfDelta').lv]);
  ok(row('ProfAlpha').ac === 1 && row('ProfGamma').ac === 1 && !row('ProfBeta').ac && !row('ProfDelta').ac, 'only riders with an account are marked');
  const pa = await fetch(SITE + '/lb?p=' + idOf(K.ProfAlpha));
  const p = await pa.json();
  ok(pa.status === 200 && p.nm === 'ProfAlpha' && p.lv === 39 && p.cw === 7 && p.kills === 412 && p.since > Date.now() - 600000, 'the profile of a rider with an account', p);
  ok(!['k', 'ph', 'code', 'key', 'u', 'xp'].some((x) => x in p), 'it carries nothing private (no key, password hash, friend code)', Object.keys(p));
  ok((await fetch(SITE + '/lb?p=' + idOf(K.ProfBeta))).status === 404, 'a rider without an account has no profile');
  ok((await fetch(SITE + '/lb?p=nothex')).status === 400, 'a malformed id is refused');

  /* the game */
  const b = await chromium.launch();
  const errs = [];
  const c = await b.newContext({ viewport: { width: 1280, height: 850 } });
  const pg = await c.newPage();
  pg.on('pageerror', (e) => errs.push(e.message));
  await pg.goto(SITE + '/');
  await w(3000);
  await pg.evaluate(() => { document.querySelectorAll('#acg').forEach((e) => (e.style.display = 'none')); showG(true); });
  await w(2500);
  const ui = await pg.evaluate(() => {
    const rows = [...document.querySelectorAll('#glr .row.gr')].filter((r) => /Prof/.test(r.textContent));
    return rows.map((r) => ({ t: r.querySelector('.gnm').textContent, btn: r.querySelector('.gnm').tagName === 'BUTTON', lv: (r.querySelector('.lvb') || {}).textContent }));
  });
  ok(ui.length === 4 && ui.every((r) => +r.lv > 0), 'every rider on the board shows a level badge', ui);
  ok(ui.filter((r) => r.btn).map((r) => r.t).sort().join() === 'ProfAlpha,ProfGamma', 'only the names of riders with an account can be opened', ui);
  ok(await pg.evaluate(() => document.querySelector('#glr .row.gr').classList.contains('r1')), 'the top row is marked first');
  await pg.evaluate(() => [...document.querySelectorAll('#glr .gpl')].find((x) => x.textContent === 'ProfAlpha').click());
  await w(1500);
  const card = await pg.evaluate(() => ({ vis: $('pfd').style.display === 'block', t: $('pfd').innerText, top: getComputedStyle($('pfd')).zIndex > getComputedStyle($('glb')).zIndex }));
  ok(card.vis && card.top, 'clicking the name opens the profile card above the leaderboard', card);
  ok(/Level 39/.test(card.t) && /Member since/.test(card.t) && /Beat Claude 7 times/.test(card.t) && /412/.test(card.t) && /Claude wins/i.test(card.t), 'it shows the level, member since, badges and stats', card.t);
  ok(/Add friend/.test(card.t), 'and an Add friend button');
  await pg.screenshot({ path: D + 'profile-card.png' });
  await pg.keyboard.press('Escape');
  await w(200);
  ok(await pg.evaluate(() => $('pfd').style.display === 'none' && $('glb').style.display === 'block'), 'Escape closes it, and the leaderboard stays open');
  const open = async () => { await pg.evaluate(() => [...document.querySelectorAll('#glr .gpl')].find((x) => x.textContent === 'ProfAlpha').click()); await w(1200); };
  await open();
  const bx = await pg.evaluate(() => { const r = $('pfd').getBoundingClientRect(); return { x: r.x + 20, y: r.y + 20 }; });
  await pg.mouse.click(bx.x, bx.y); /* a tap inside the card */
  await w(200);
  ok(await pg.evaluate(() => $('pfd').style.display === 'block'), 'a tap inside the card keeps it open');
  const gb = await pg.evaluate(() => { const r = $('glb').getBoundingClientRect(); return { x: r.x + 20, y: r.y + 20 }; });
  await pg.mouse.click(gb.x, gb.y); /* outside the card, on the leaderboard */
  await w(200);
  ok(await pg.evaluate(() => $('pfd').style.display === 'none' && $('glb').style.display === 'block'), 'a tap outside closes only the card', await pg.evaluate(() => [$('pfd').style.display, $('glb').style.display]));
  await open();
  await pg.click('#pfd >> text=Close');
  await w(200);
  ok(await pg.evaluate(() => $('pfd').style.display === 'none' && $('glb').style.display === 'block'), 'its Close button works and leaves the leaderboard open');
  await open();
  await pg.click('#pfd >> text=Add friend');
  await w(800);
  ok(await pg.evaluate(() => $('pfd').style.display === 'none'), 'Add friend in the card works (the card closes)');
  ok(errs.length === 0, 'no page errors', errs);
  console.log(f ? 'FAILED ' + f : 'ALL OK ' + n);
  await b.close();
  process.exit(f ? 1 : 0);
})();

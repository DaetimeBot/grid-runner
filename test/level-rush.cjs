/* 2.49 Level Rush: the event on the server (start level, a reward per 15 levels, redeemed once, the /ev report) and in the game (the
   banner, the announcement card, redeeming for tokens or credits). Needs Playwright and a FRESH dev server with the event on now:
     npx wrangler dev --port 8799 --var ACCT_OFF:1 --var HUB_GAP_MS:300 --var EV_START:<now in ms minus a minute> --persist-to <new folder>
   (bash: --var EV_START:$(( $(date +%s) * 1000 - 60000 )) )
   Run: SITE=http://localhost:8799 node test/level-rush.cjs */
const { chromium } = require('playwright');
const SITE = process.env.SITE || 'http://localhost:8799';
let n = 0, f = 0;
const ok = (c, m, x) => { n++; if (!c) f++; console.log((c ? 'ok   ' : 'FAIL ') + m + (c || x === undefined ? '' : ' ' + JSON.stringify(x))); };
const w = (ms) => new Promise((r) => setTimeout(r, ms));
const rnd = (k) => Array.from({ length: k }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join('');
const fr = (b) => fetch(SITE + '/fr', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then((r) => r.json());
const need = (l) => 120 + 30 * l, xpAt = (l) => { let x = 0; for (let i = 1; i < l; i++) x += need(i); return x; };
async function climb(k, nm, lv) { /* check in with more XP until the server has the rider at level lv (the server takes about 600 XP per check-in) */
  let j;
  for (let i = 0; i < 200; i++) { j = await fr({ k, a: 'hb', nm, xp: xpAt(lv), c: 0x19e6ff, room: '' }); if (j.me && j.me.lv >= lv) return j; await w(320); }
  return j;
}
(async () => {
  const k = rnd(32);
  let j = await fr({ k, a: 'hb', nm: 'RushOne', xp: 0, c: 0x19e6ff, room: '' });
  const ev = j.me && j.me.ev;
  ok(ev && ev.s <= Date.now() && ev.e - ev.s === 72 * 3600000 && ev.st === 15 && ev.tk === 20 && ev.cr === 80, 'the check-in carries the event: 3 days, every 15 levels, 2.0 tokens or 80 credits', ev);
  ok(ev && ev.b === 1 && ev.n === 0, 'a new rider starts counting from their level', ev);
  j = await fr({ k, a: 'evc', c: 'tk' });
  ok(j.ok === false && j.err === 'none', 'nothing to redeem before 15 levels', j.err);
  await w(320);
  j = await climb(k, 'RushOne', 16);
  ok(j.me.ev.l === 16 && j.me.ev.b === 1, '15 levels later the server has the gain', j.me.ev);
  await w(320);
  j = await fr({ k, a: 'evc', c: 'tk' });
  ok(j.ok && j.evg && j.evg.c === 'tk' && j.evg.v === 20, 'redeeming gives 2.0 tokens', j.evg);
  ok(j.me.ev.n === 1, 'and counts it as redeemed', j.me.ev);
  j = await fr({ k, a: 'evc', c: 'cr' });
  ok(j.ok === false && j.err === 'none', 'the same reward cannot be redeemed twice', j.err);
  j = await fr({ k, a: 'evc', c: 'gold' });
  ok(j.ok === false && j.err === 'bad', 'only tokens or credits');
  await w(320);
  j = await climb(k, 'RushOne', 31);
  await w(320);
  j = await fr({ k, a: 'evc', c: 'cr' });
  ok(j.ok && j.evg && j.evg.c === 'cr' && j.evg.v === 80, 'another 15 levels: 80 credits', j.evg);
  const rep = await (await fetch(SITE + '/ev?f=json')).json();
  const me = rep.riders.find((r) => r.nm === 'RushOne');
  ok(me && me.earned === 2 && me.redeemed === 2 && me.tk === 1 && me.cr === 1 && me.from === 1 && me.to >= 31, 'the report has the rider: levels, earned, redeemed, which rewards', me);
  ok(rep.log.length === 2 && rep.log[0].c === 'cr' && rep.log[1].c === 'tk' && rep.redeemed.tk === 1 && rep.redeemed.cr === 1, 'and every redemption, newest first', rep.log);
  ok(!JSON.stringify(rep).includes(k) && !rep.riders.some((r) => 'id' in r), 'the report has no keys or ids');
  const html = await (await fetch(SITE + '/ev')).text();
  ok(/Level Rush/.test(html) && /RushOne/.test(html) && /2\.0 tokens/.test(html), 'the /ev page shows it');

  /* the game */
  const b = await chromium.launch();
  const errs = [];
  for (const [nm, vp] of [['computer', { width: 1280, height: 850 }], ['phone', { width: 390, height: 844 }]]) {
    const c = await b.newContext({ viewport: vp, isMobile: nm === 'phone', hasTouch: nm === 'phone' });
    const pg = await c.newPage();
    pg.on('pageerror', (e) => errs.push(e.message));
    await pg.goto(SITE + '/');
    await w(2500);
    await pg.evaluate(() => document.querySelectorAll('#acg').forEach((e) => (e.style.display = 'none')));
    await w(5000);
    ok(await pg.evaluate(() => PROG.xp === 0 && (!$('evp') || $('evp').style.display !== 'block')), nm + ': no card for a rider who has not ridden yet (2.65.1)');
    await pg.evaluate(() => { PROG.xp = 200; PROG.lv = lvOf(PROG.xp); });
    await w(3600);
    const s = await pg.evaluate(() => ({ card: $('evp') && $('evp').style.display === 'block', t: $('evp') ? $('evp').innerText : '' }));
    ok(s.card && /LEVEL RUSH/.test(s.t) && /LIVE NOW/.test(s.t) && /Every 15 levels/.test(s.t), nm + ': once they have ridden, the announcement card opens by itself on the menu', s);
    await pg.screenshot({ path: require('os').tmpdir() + '/level-rush-' + nm + '.png' });
    if (nm === 'computer') {
      /* 2.65.1: one click on Play, outside the card, closes it and starts the ride (it used to only close the card) */
      const g = await pg.evaluate(() => { const r = $('go').getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2; return { x, y, top: document.elementFromPoint(x, y).id }; });
      await pg.mouse.click(g.x, g.y);
      await w(600);
      const pl = await pg.evaluate(() => ({ card: $('evp').style.display, run }));
      ok(g.top === 'go' && pl.card === 'none' && pl.run, 'computer: one click on Play closes the card that opened by itself and starts the ride', [g, pl]);
    } else {
      await pg.keyboard.press('Escape');
      await w(300);
      const bn = await pg.evaluate(() => ({ card: $('evp').style.display, vis: !$('evb').hidden && $('evb').getBoundingClientRect().height > 0, t: $('evb').innerText }));
      ok(bn.card === 'none' && bn.vis && /LEVEL RUSH/.test(bn.t) && /ENDS IN/.test(bn.t), nm + ': Escape closes it, and the banner stays on the menu', bn);
    }
    await pg.reload();
    await w(2500);
    await pg.evaluate(() => { PROG.xp = Math.max(PROG.xp, 200); PROG.lv = lvOf(PROG.xp); });
    await w(4500);
    ok(await pg.evaluate(() => !$('evp') || $('evp').style.display !== 'block'), nm + ': the card shows only once on a device');
    if (nm === 'computer') {
      /* the card opened from the menu (How it works) still keeps a click outside it from pressing what is underneath */
      await pg.evaluate(() => evOpen());
      await w(200);
      const g = await pg.evaluate(() => { const r = $('go').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
      await pg.mouse.click(g.x, g.y);
      await w(600);
      const pl = await pg.evaluate(() => ({ card: $('evp').style.display, run }));
      ok(pl.card === 'none' && !pl.run, 'computer: when the rider opened the card, a click outside only closes it', pl);
    }
    if (nm === 'computer') {
      /* earn a reward in the game and redeem it */
      await pg.evaluate(async () => {
        for (let i = 0; i < 80 && evReady() < 1; i++) {
          PROG.xp += 600;
          PROG.lv = lvOf(PROG.xp);
          FR.busy = false;
          await frSync(true);
          await new Promise((r) => setTimeout(r, 330));
        }
      });
      ok(await pg.evaluate(() => evReady() === 1 && /Redeem 1/.test($('evb').innerText)), 'gaining 15 levels makes a reward ready, and the banner says so', await pg.evaluate(() => [evReady(), $('evb').innerText]));
      await pg.click('#evb >> text=Redeem 1');
      await w(400);
      const t0 = await pg.evaluate(() => TK.b);
      await pg.click('#evp >> text=Take 2.0 tokens');
      await w(1500);
      ok(await pg.evaluate((t) => TK.b === t + 20 && evReady() === 0, t0), 'Take 2.0 tokens adds 2.0 to the token balance', await pg.evaluate(() => [TK.b, evReady()]));
      await pg.evaluate(() => { evClose(); prgShow(true, 'win'); });
      await w(400);
      ok(await pg.evaluate(() => /tokens/.test($('prg').innerText)), 'Winnings shows the token balance', await pg.evaluate(() => $('prg').innerText.slice(0, 200)));
    }
    await c.close();
  }
  ok(errs.length === 0, 'no page errors', errs);
  await b.close();
  console.log(f ? 'FAILED ' + f : 'ALL OK ' + n);
  process.exit(f ? 1 : 0);
})();

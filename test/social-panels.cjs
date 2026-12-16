/* Local-only test. Start a fresh wrangler dev with --var ACCT_OFF:1 --var HUB_GAP_MS:300 --var LB_CACHE_MS:0.
   SITE=http://localhost:8877 node test/social-panels.cjs. Optional SHOTS saves dummy profiles only. */
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { randomBytes, createHash } = require('node:crypto');
const { join } = require('node:path');
const site = process.env.SITE || 'http://localhost:8877';
assert(['localhost', '127.0.0.1'].includes(new URL(site).hostname));
const errors = [];
const rider = nm => {
  const k = randomBytes(16).toString('hex');
  return {
    nm,
    k,
    id: createHash('sha256')
      .update('gr1:' + k)
      .digest('hex')
      .slice(0, 16)
  };
};
const pilot = rider('Pilot'),
  ray = rider('Ray'),
  other = rider('Blaze');
const request = (route, body) =>
  fetch(site + route, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const fr = async (r, a, d = {}) => (await request('/fr', { a, k: r.k, ...d })).json();
const button = (p, name) => p.getByRole('button', { name, exact: true });
async function shot(p, name) {
  if (process.env.SHOTS) await p.screenshot({ path: join(process.env.SHOTS, 'social-' + name + '.png') });
}
async function open(browser, r, phone) {
  const p = await browser.newPage({
    viewport: phone ? { width: 390, height: 844 } : { width: 1366, height: 820 },
    hasTouch: phone,
    isMobile: phone,
    serviceWorkers: 'block'
  });
  p.setDefaultTimeout(15000);
  p.on('pageerror', e => errors.push(e.message));
  await p.addInitScript(r => {
    localStorage.setItem('gr-name', r.nm);
    localStorage.setItem('gr-lbk', r.k);
    localStorage.setItem('gr-voice', '{"on":0}');
    localStorage.setItem('gr-gfx', '{"v":2,"cap":30,"q":0,"bl":0,"rf":0}');
    localStorage.setItem('gr-acask', String(Date.now()));
    localStorage.setItem('gr-vinfo-x', '1');
    localStorage.setItem('gr-ex', JSON.stringify({ [r.nm.toLowerCase()]: 1 }));
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        async writeText(text) {
          if (!window.allowCopy) throw Error('denied');
          window.copied = text;
        }
      }
    });
  }, r);
  if (!phone) {
    /* Synthetic larger global boards. Leave the friend list and /fr board reads on the real local worker. */
    await p.route(/\/lb\?me=/, async route => {
      const rows = Array.from({ length: 100 }, (_, i) => ({
        id: String(i + 1).padStart(16, '0'),
        nm: 'Rider ' + (i + 1),
        kills: 120 - i,
        life: 240 - i,
        kr: i + 1,
        lr: i + 1,
        n: 100 - i,
        pf: 'd'
      }));
      const mine = { id: r.id, nm: r.nm, kills: 1, life: 10, rw: 1 };
      await route.fulfill({ json: { rows, mine, champs: rows.slice(0, 50), rws: rows.slice(0, 50) } });
    });
  }
  await p.goto(site);
  await p.waitForFunction(() => rootRoom?.open() && gState === 'ok');
  await p.evaluate(() => frSync());
  await p.waitForFunction(() => FR.snap?.friends.length === 1);
  return p;
}
async function ranks(p) {
  await p.click('#glm');
  assert.equal(await p.locator('#grules').isVisible(), false);
  for (const tab of ['kills', 'life', 'rw', 'tw']) {
    await p.click('#glb [data-t=' + tab + ']');
    assert.match(await p.innerText('.gpin'), /Outside top 15/);
    assert.equal(await p.locator('#glr .row.gr').count(), 15);
  }
  await p.click('#glb [data-t=kills]');
  await p.click('#ginfo');
  assert.match(await p.innerText('#grules'), /honor system/);
  await p.click('#ginfo');
  await p.click('#gscope button:nth-child(2)');
  await p.waitForFunction(() => gCircle?.rows?.length === 2);
  assert.deepEqual(await p.locator('#glr .gnm').allInnerTexts(), ['Ray', 'Pilot']);
  assert.match(await p.innerText('.gpin'), /#2/);
  await shot(p, 'leaderboard-desktop');
  await p.click('#glb [data-t=life]');
  assert.match(await p.innerText('.gpin'), /#1/);
  await p.click('#glb [data-t=rw]');
  assert.match(await p.innerText('.gpin'), /#2/);
  await p.click('#glb [data-t=tw]');
  assert.match(await p.innerText('.gpin'), /No score yet/);
  assert.equal(await p.locator('#glr .row.gr').count(), 0);
  await p.evaluate(async () => {
    gScope(false);
    const call = GR_FR.call;
    let finish;
    GR_FR.call = () =>
      new Promise(resolve => {
        finish = resolve;
      });
    gScope(true);
    gScope(false);
    finish({ ok: true, self: 'old', friends: [], board: [{ id: 'old' }] });
    await Promise.resolve();
    GR_FR.call = call;
  });
  assert.match(await p.innerText('.gpin'), /Global/);
  await p.keyboard.press('Escape');
  console.log('ok  complete friends ranks, global caps, no empty rows and late responses on all four boards');
}
(async () => {
  for (const [r, kills, life, rw] of [
    [pilot, 1, 10, 1],
    [ray, 9, 8, 2],
    [other, 50, 30, 3]
  ]) {
    assert.equal((await request('/lb', { k: r.k, nm: r.nm, kills, life, rw, pf: 'd' })).status, 204);
    assert((await fr(r, 'hb', { nm: r.nm })).ok);
  }
  assert.equal((await fr(other, 'invite', { to: ray.id, code: 'ABCDE' })).err, 'nofriend');
  assert((await fr(pilot, 'addid', { id: ray.id })).ok);
  assert((await fr(ray, 'acc', { id: pilot.id })).ok);
  assert.equal((await fr(pilot, 'invite', { to: ray.id, code: 'ABCDE' })).err, 'nohost');
  assert.deepEqual((await fr(pilot, 'board')).board.map(x => x.id).sort(), [ray.id, pilot.id].sort());
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const a = await open(b, pilot, false);
    await ranks(a);
    const p = await open(b, ray, true);
    await p.click('#glm');
    await p.waitForFunction(() => document.querySelector('.gpin')?.textContent.includes('#'));
    assert.equal(await p.locator('#glr [aria-label="Friends: Pilot"]').count(), 1);
    assert.equal(await p.locator('#glr [aria-label="Add friend: Pilot"]').count(), 0);
    assert.equal(await p.locator('#glr [aria-label="Add friend: Blaze"]').count(), 1);
    await shot(p, 'leaderboard-phone');
    await p.setViewportSize({ width: 844, height: 390 });
    await shot(p, 'leaderboard-landscape');
    assert(
      await p.evaluate(() => {
        const e = $('glb'),
          b = e.getBoundingClientRect();
        return b.y >= 0 && b.bottom <= innerHeight && e.scrollWidth <= e.clientWidth + 1;
      })
    );
    await p.keyboard.press('Escape');
    await p.setViewportSize({ width: 390, height: 844 });
    await a.click('#frm');
    assert.equal(await a.locator('.fri').count(), 0);
    await a.click('#frd .frcp');
    await a.waitForSelector('#frd .frmanual input');
    assert.equal(await a.inputValue('#frd .frmanual input'), await a.innerText('#frcode'));
    assert.equal(await a.locator('.frcp.did').count(), 0);
    await a.evaluate(() => {
      window.allowCopy = true;
    });
    await a.click('#frd .frcp');
    await a.waitForSelector('.frcp.did');
    await a.click('#frd .frplay');
    await button(a, 'Create match').click();
    await a.waitForFunction(() => frHosting());
    const code = await a.evaluate(() => lob.code);
    await a.evaluate(() => {
      window.allowCopy = false;
    });
    for (const [name, text] of [
      ['Copy', code],
      ['Copy link', site + '/?m=' + code]
    ]) {
      await button(a, name).click();
      await a.waitForFunction(text => document.querySelector('#lobby .frmanual input')?.value === text, text);
      assert(!/Copied/.test(await a.innerText('#lobby')));
    }
    console.log('ok  friend code, match code and link retain selectable text on clipboard rejection');
    await a.click('#lobby .frpick');
    await a.waitForSelector('#frd .fri');
    await shot(a, 'host-desktop');
    await a.setViewportSize({ width: 320, height: 568 });
    await a.evaluate(() => {
      const f = FR.snap.friends[0];
      f.room = 'main-2';
      frList();
    });
    assert.equal(await a.locator('.frhost .frj').count(), 1);
    assert(await a.evaluate(() => $('frd').scrollWidth <= $('frd').clientWidth + 1));
    await shot(a, 'host-narrow');
    await a.setViewportSize({ width: 1366, height: 820 });
    await a.locator('#frd .fri').evaluate(b => {
      b.click();
      b.click();
    });
    await a.waitForFunction(() => document.getElementById('frsend').innerText.includes('Invite sent'));
    assert.equal((await fr(pilot, 'invite', { to: ray.id, code })).err, 'invited');
    await p.evaluate(() => {
      dmnShow(false);
      frShow(true);
    });
    await p.waitForFunction(() => FR.snap?.unread === 1);
    await p.click('#frd .frmain');
    await p.waitForSelector('#frth .dmm .lbtn');
    assert.equal(await p.locator('#frth .dmm').count(), 1);
    await shot(p, 'invite-phone');
    await p.click('#frth .dmm .lbtn');
    await p.waitForFunction(() => lob.members.length === 2);
    assert.equal(await p.evaluate(() => lob.code), code);
    assert.equal(await p.locator('.frpick').count(), 0);
    assert.equal((await fr(ray, 'invite', { to: pilot.id, code })).err, 'nohost');
    assert((await fr(ray, 'msg', { to: pilot.id, tx: '\u001fPrivate match invite: ' + code })).ok);
    const fake = (await fr(pilot, 'th', { id: ray.id })).th.msgs.at(-1);
    assert.equal(fake.tx, 'Private match invite: ' + code);
    assert(!fake.inv);
    await a.evaluate(() => {
      frThread(FR.snap.friends[0]);
    });
    await a.waitForFunction(() => FR.th?.msgs?.length === 2);
    assert.equal(await a.locator('#frth .dmm .lbtn').count(), 0);
    console.log('ok  nonhosts refused, typed invite text remains inert');
    console.log('ok  one online host invite reaches a friend once, Join match opens the same lobby');
    await p.evaluate(async () => {
      await leaveLobby();
      await enterLobby(genCode(), true);
      lobHide();
      frShow(true);
      frThread(FR.snap.friends[0]);
    });
    const saved = await p.evaluate(() => lob.code);
    await p.click('#frth .dmm .lbtn');
    assert.match(await p.innerText('#frtm'), /Leave your current/);
    assert.equal(await p.evaluate(() => lob.code), saved);
    console.log('ok  a different invitation never displaces an existing lobby');
    await p.evaluate(() => leaveLobby());
    await p.waitForSelector('#frth .dmm .lbtn');
    await a.evaluate(() => leaveLobby());
    await p.click('#frth .dmm .lbtn');
    await p.waitForSelector('#lobby .warn');
    assert.match(await p.innerText('#lobby .warn'), /invite has ended/);
    assert(await p.evaluate(() => !lob.r && !run));
    assert(
      await p.evaluate(async () => {
        const join = rootRoom.join;
        let left = false;
        rootRoom.join = async () => {
          lobHide();
          return {
            leave: async () => {
              left = true;
            }
          };
        };
        await enterLobby('K7M2Q', false, false, true);
        rootRoom.join = join;
        return left && !lob.r && !run;
      })
    );
    console.log('ok  stale invite cannot start an empty lobby');
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})().catch(e => {
  console.error(e);
  process.exitCode = 1;
});

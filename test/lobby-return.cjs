/* A local Worker with --var ACCT_OFF:1. SITE=http://localhost:8877 node test/lobby-return.cjs */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const site = process.env.SITE || 'http://localhost:8877';
assert(['localhost', '127.0.0.1'].includes(new URL(site).hostname));
const button = (p, name) => p.locator('#lobby').getByText(name, { exact: true });
const errors = [];
async function open(browser, phone) {
  const p = await browser.newPage({
    viewport: phone ? { width: 390, height: 844 } : { width: 1366, height: 820 },
    isMobile: phone,
    hasTouch: phone,
    serviceWorkers: 'block'
  });
  p.on('pageerror', e => errors.push(e.message));
  await p.addInitScript(
    nm => {
      localStorage.setItem('gr-name', nm);
      localStorage.setItem('gr-voice', '{"on":0}');
      localStorage.setItem('gr-gfx', '{"v":2,"cap":30,"q":0,"bl":0,"rf":0}');
      localStorage.setItem('gr-vinfo-x', '1');
    },
    phone ? 'Guest' : 'Host'
  );
  await p.goto(site);
  await p.waitForFunction(() => rootRoom?.open() && $('frm').offsetWidth);
  assert(await p.isHidden('#mprivate'));
  return p;
}
async function same(p, expectedCode, host) {
  await p.waitForFunction(() => lob.members.length === 2 && lob.r?.open());
  const details = await p.evaluate(() => [
    lob.code,
    lob.r === window.savedRoom,
    frHosting(),
    lob.r.myId === window.savedPeer,
    rootRoom.kids.size,
    run
  ]);
  assert.deepEqual(details, [expectedCode, true, host, true, 1, false]);
}
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const a = await open(browser, false),
      b = await open(browser, true);
    await a.route('**/arena?*', r =>
      r.fulfill({ json: { now: Date.now(), rooms: [{ room: 'main-1', riders: [{ nm: 'Local', k: 8 }], win: 30 }] } })
    );
    await a.evaluate(() => alPoll());
    await a.click('#alQueue');
    assert(await a.evaluate(() => AL.q));
    await a.click('#frm');
    assert.equal(await a.innerText('#frd .frplay'), 'Private match');
    await a.click('#frd .frplay');
    assert(await a.isHidden('#mprivate'));
    await button(a, 'Create match').click();
    await a.waitForFunction(() => frHosting() && !AL.q && $('alQueue').disabled);
    const code = await a.evaluate(() => lob.code);
    await b.tap('#frm');
    await b.tap('#frd .frplay');
    await b.getByRole('textbox', { name: 'Match code' }).fill(code);
    await button(b, 'Join by code').tap();
    await button(b, 'Ready').tap();
    for (const p of [a, b]) {
      await p.waitForFunction(() => lob.members.length === 2 && lob.members.some(m => m.presence.rd));
      await p.evaluate(() => {
        window.savedRoom = lob.r;
        window.savedPeer = lob.r.myId;
      });
      await p.keyboard.press('Escape');
      await p.waitForFunction(() => $('frd').contains(document.activeElement));
      await p.keyboard.press('Escape');
      await p.waitForFunction(() => $('mprivate').offsetWidth && !menuPanel());
      assert.equal(await p.innerText('#mprivate'), 'Return to lobby');
      await p.click('#mprivate');
      await same(p, code, p === a);
      assert(await p.isVisible('#lobby .lcode'));
      await button(p, 'Close').click();
      await p.click('#frm');
      assert.equal(await p.innerText('#frd .frplay'), 'Return to lobby');
      await p.click('#frd .frplay');
      await same(p, code, p === a);
      await p.keyboard.press('Escape');
      await p.waitForFunction(() => $('frd').contains(document.activeElement));
      await p.evaluate(() => frJoin({ room: 'lb-abcde' }));
      await same(p, code, p === a);
      await p.keyboard.press('Escape');
    }
    assert(await b.evaluate(() => lob.rd));
    console.log('ok  desktop and touch return from both routes preserves host, ready state and both peers, cancels queued public play');
    await a.click('#tnm');
    assert(await a.isVisible('#lobby .lcode'));
    assert(!/queue/i.test(await a.innerText('#tnm')));
    await a.click('#lobby .frpick');
    await a.keyboard.press('Escape');
    await a.waitForSelector('#lobby .lcode');
    await same(a, code, true);
    await a.keyboard.press('Escape');
    await a.click('#frm');
    assert(
      await a.evaluate(async () => {
        const r = lob.r;
        r.lost(r.ws, 1006);
        await Promise.resolve();
        clearTimeout(r.rt);
        return (
          lob.r === r &&
          $('mprivate').textContent.includes('Reconnect') &&
          $('frd').querySelector('.frplay').textContent.includes('Reconnect')
        );
      })
    );
    await a.click('.frplay');
    assert.match(await a.innerText('#lobby'), /Reconnecting/);
    assert.equal(await button(a, 'Ready').count(), 0);
    await a.evaluate(() => lob.r.wake());
    await a.waitForFunction(() => lob.r === window.savedRoom && frHosting() && lob.members.length === 2);
    assert.equal(await a.innerText('#mprivate'), 'Return to lobby');
    assert(await a.isVisible('.frpick'));
    console.log('ok  Invite friends and Back return to the same host, temporary loss recovers without a second connection');
    await b.click('#mprivate');
    await button(b, 'Leave match').tap();
    await b.waitForFunction(() => !lob.r && $('mprivate').hidden);
    await b.keyboard.press('Escape');
    await a.evaluate(() => lob.r.lost(lob.r.ws, 4001));
    await a.waitForFunction(() => !lob.r && $('mprivate').hidden && !$('alQueue').disabled);
    assert.equal(await a.evaluate(() => rootRoom.kids.size), 0);
    await a.keyboard.press('Escape');
    await a.keyboard.press('Escape');
    await a.click('#tnm');
    await button(a, 'Host a tournament').click();
    await a.waitForFunction(() => !!TN && !!TS && lob.r?.open());
    const id = await a.evaluate(() => lob.code);
    await a.keyboard.press('Escape');
    assert(await a.isHidden('#mprivate'));
    await a.click('#tnm');
    await a.evaluate(() => enterLobby('Z9J2K', false, false, true));
    assert.deepEqual(await a.evaluate(() => [lob.code, !!TS, !!TN, rootRoom.kids.size]), [id, true, true, 1]);
    console.log('ok  explicit leave and terminal loss clear the room, tournament state survives return and a stale invite');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})().catch(e => {
  console.error(e);
  process.exitCode = 1;
});

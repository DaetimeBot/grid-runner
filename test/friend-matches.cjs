/* Local build, --var ACCT_OFF:1. SITE=http://localhost:8796 node test/friend-matches.cjs */
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const site = process.env.SITE || 'http://localhost:8796';
assert(['localhost', '127.0.0.1'].includes(new URL(site).hostname));
const errors = [];
const button = (p, name) => p.getByRole('button', { name, exact: true });

async function open(browser, phone, code = '') {
  const p = await browser.newPage({
    viewport: phone ? { width: 360, height: 740 } : { width: 1100, height: 740 },
    isMobile: phone, hasTouch: phone
  });
  p.on('pageerror', e => errors.push(e.message));
  await p.addInitScript(name => {
    localStorage.setItem('gr-name', name);
    localStorage.setItem('gr-wn', '9.9.9');
    localStorage.setItem('gr-voice', '{"on":0}');
    Object.defineProperty(navigator, 'clipboard', { value: { async writeText(text) { window.copied = text; } } });
  }, code ? 'ViaLink' : phone ? 'Phone' : 'Desktop');
  await p.goto(site + '/' + (code ? '?m=' + code : ''));
  await p.waitForFunction(() => rootRoom && rootRoom.open());
  return p;
}
async function fits(p, selector) {
  const fits = await p.locator(selector).evaluate(e => {
    const b = e.getBoundingClientRect();
    return b.x >= -1 && b.y >= -1 && b.right <= innerWidth + 1 && b.bottom <= innerHeight + 1 && e.scrollWidth <= e.clientWidth + 1;
  });
  assert(fits, selector + ' fits on screen');
}
async function friends(p) {
  if (!await p.isVisible('#frd')) await p.click('#frm');
  await fits(p, '#frd');
  await p.locator('#frd .frplay').click();
  await fits(p, '#lobby');
  assert.equal(await p.isVisible('#frd'), false);
}
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const a = await open(b, false), p = await open(b, true);
    await friends(a);
    await button(a, 'Create match').click();
    await a.waitForFunction(() => lob.r && lob.members.length === 1 && lob.r.open());
    const code = await a.locator('#lobby .lcode b').innerText();
    assert.match(code, /^[A-HJ-NP-Z2-9]{5}$/);
    await button(a, 'Copy link').click();
    assert.equal(await a.evaluate(() => window.copied), site + '/?m=' + code);
    await a.locator('#lobby').getByText('Close', { exact: true }).click();
    await a.locator('#frd .frplay').waitFor();
    assert.equal(await a.innerText('#frd .frplay'), 'Return to lobby');
    await friends(a);
    assert.equal(await a.evaluate(() => lob.code), code);
    console.log('ok  desktop created a match, copied its link and reopened the same lobby');
    await friends(p);
    await p.locator('#lobby').getByText('Join by code').waitFor();
    const input = p.getByRole('textbox', { name: 'Match code' });
    await input.fill('1');
    await button(p, 'Join by code').click();
    await p.locator('#lobby .warn').waitFor();
    await input.fill(code.toLowerCase());
    await input.press('Enter');
    await p.locator('#lobby .lcode').waitFor();
    await a.waitForFunction(() => lob.members.length === 2);
    assert.equal(await p.evaluate(() => lob.code), code);
    await fits(p, '#lobby');
    console.log('ok  phone handled invalid input, joined by code and displayed the lobby');
    const link = await open(b, true, code);
    await a.waitForFunction(() => lob.members.length === 3);
    await link.waitForFunction(() => lob.members.length === 3);
    await fits(link, '#lobby');
    await link.close();
    await a.waitForFunction(() => lob.members.length === 2);
    await button(p, 'Ready').click();
    await a.locator('#lobby').getByRole('button', { name: /Start match .*1\/2/ }).click();
    for (const tab of [a, p]) {
      await tab.waitForFunction(() => run && lob.started && room === lob.r && remotes.size === 1);
      assert.equal(await tab.evaluate(() => WIN), 30);
    }
    console.log('ok  invite link opened the lobby, then the original two riders started together');
    await a.evaluate(() => toMenu());
    await a.click('#tnm');
    await button(a, 'Host a tournament').click();
    await a.waitForFunction(() => !!TN && !!TS && !!lob.r);
    const tournament = await a.evaluate(() => lob.code);
    await a.locator('#lobby').getByText('Close', { exact: true }).click();
    await friends(a);
    assert.deepEqual(await a.evaluate(() => [lob.code, !!TN, !!TS]), [tournament, true, true]);
    assert.equal(await button(a, 'Create match').count(), 0);
    console.log('ok  opening from Friends preserves the existing tournament and its host');
    assert.deepEqual(errors, []);
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });

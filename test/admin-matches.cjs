/* Fresh local wrangler dev --local --port 8796 --var ACCT_OFF:1 --var OWNER_IDS:d5177b09dd3971a1 --var DAILY:0
   SITE=http://localhost:8796 node test/admin-matches.cjs. Optional SHOTS=<folder>. Local synthetic riders & reports only. */
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { setTimeout: wait } = require('node:timers/promises');
const site = process.env.SITE || 'http://localhost:8796';
assert(['localhost', '127.0.0.1'].includes(new URL(site).hostname));
const owner = 'dailyowner0000000000000000',
  one = 'main-1',
  two = 'main-2';
const errors = [],
  sockets = [];
const post = (path, body) =>
  fetch(site + path, { method: 'POST', headers: { Origin: site, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
async function admin(body, status = 200) {
  const res = await post('/admin', { k: owner, ...body });
  assert.equal(res.status, status, body.a);
  const json = await res.json();
  if (status === 200) assert.equal(json.ok, 1, JSON.stringify(json));
  return json;
}
const roomState = async room => (await admin({ a: 'rulesState', room })).states[0];
const summary = async room => (await fetch(site + '/arena?room=' + room)).json();
const queue = (room, w, b = 1, i = 1) => admin({ a: 'queueRules', room, w, b, i });
async function until(fn) {
  for (let i = 0; i < 100; i++) {
    if (await fn()) return;
    await wait(80);
  }
  assert.fail(fn.toString());
}
async function peer(room, name) {
  const ws = new WebSocket(site.replace('http', 'ws') + '/ws?r=' + room);
  sockets.push(ws);
  const me = score => [70, 70, 0, 0, 1, score, 0];
  const p = { u: 'local' + name, rounds: [], push: [], send: m => ws.send(JSON.stringify(m)) };
  ws.onopen = () => p.send({ t: 'h', u: p.u, p: { nm: name, me: me(0) } });
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.t === 'w') p.w = m;
    if (m.t === 'round') p.rounds.push(m.d);
    if (m.t === 'e' && m.k === 'adm') p.push.push(m.d);
  };
  await until(() => p.w);
  p.score = (n, round = p.w.round.id) => p.send({ t: 'p', round, d: { me: me(n) } });
  p.score(0);
  return p;
}
async function open(browser, phone) {
  const page = await browser.newPage(
    phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: 1366, height: 820 } }
  );
  page.setDefaultTimeout(13000);
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => {
    localStorage.setItem('gr-name', 'Pilot');
    localStorage.setItem('gr-wn', '9.9.9');
    localStorage.setItem('gr-voice', '{"on":0}');
    localStorage.setItem('gr-gfx', '{"v":2,"cap":30,"q":0,"bl":0,"rf":0}');
  });
  await page.goto(site);
  await page.waitForFunction(() => mainRoom?.open() && ADM.seen);
  assert(await page.evaluate(() => !$('tadm') && !$('admb')));
  await page.evaluate(k => {
    GR_OWN.me = () => true;
    GR_OWN.call = body =>
      fetch('/admin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ k, ...body }) }).then(r =>
        r.json().then(j => ({ s: r.status, j }))
      );
    admEntry();
  }, owner);
  return page;
}
async function shot(p, name) {
  const fit = await p.evaluate(() => {
    const el = $('adp'),
      r = el.getBoundingClientRect();
    return {
      left: r.left,
      top: r.top,
      right: innerWidth - r.right,
      bottom: innerHeight - r.bottom,
      overflow: el.scrollWidth - el.clientWidth
    };
  });
  assert(
    Object.values(fit)
      .slice(0, 4)
      .every(x => x >= -1) && fit.overflow <= 1,
    JSON.stringify(fit)
  );
  if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/admin-' + name + '.png' });
}
const click = (p, label) => p.locator('#adp').getByRole('button', { name: label, exact: true }).click();
const idle = p =>
  p.evaluate(async () => {
    await ADM.q;
  });
const score = (p, n) =>
  p.evaluate(k => {
    P.score = k;
    $('k').textContent = k;
    lastSend = -10;
    netSend(true);
  }, n);
const select = (p, n) => p.selectOption('#adRules [data-k="w"]', String(n));
async function ride(p, phone) {
  await p.evaluate(() => $('go').click());
  await p.waitForFunction(() => mainRoom.pres.me && remotes.size);
  if (phone) await p.tap('#hbt');
  await p.locator('#admb').click();
  await p.waitForSelector('#adp.adquick #adRules select');
  await p.waitForFunction(() => ADM.cfg && document.querySelector('.adlocal select'));
}
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  let p;
  try {
    for (const a of ['health', 'rulesState', 'queueRules', 'cancelRules'])
      await admin({ a, room: one, k: 'unknownowner00000000000000' }, 403);
    for (const bad of [{ room: 'lb-test' }, { room: 'main-7' }, { room: one, w: 9 }, { room: one, b: '0' }])
      await admin({ a: 'queueRules', ...bad }, 400);
    await admin({ a: 'health', versions: ['invalid'] }, 400);
    const { v } = await (await fetch(site + '/build.json')).json();
    p = await open(b, false);
    const prior = await p.evaluate(() => CHANGES[1][0]),
      versions = [v, prior];
    const health = async () => (await admin({ a: 'health', versions })).rows;
    const blank = { crashes: 0, votes: { n: 0, laggy: 0, reports: 0 }, perf: { n: 0, fps: null, ping: null } };
    assert.deepEqual(
      await health(),
      versions.map(v => ({ v, ...blank }))
    );
    await p.click('#tadm');
    await p.waitForFunction(() => ADM.health?.rows && ADM.states.length && ADM.stats);
    assert.match(await p.innerText('.adhealth'), /No votes/);
    assert.match(await p.innerText('.adhealth'), /No samples/);
    assert(!(await p.innerText('.adhealth')).includes(prior));
    await p.keyboard.press('Escape');
    assert(await p.isHidden('#adp'));
    const seed = async (path, body) => assert.equal((await post(path, { v, ...body })).status, 204);
    await seed('/err', { m: 'private error detail' });
    await seed('/err', { m: 'private error detail' });
    await seed('/bugs', { t: 'r', r: 'laggy' });
    await seed('/bugs', { t: 'r', r: 'smooth' });
    await seed('/bugs', { t: 'b', r: 'laggy', c: 'lag', m: 'private bug detail' });
    await seed('/perf', { sec: 60, f: 58, p: 48 });
    const older = await p.evaluate(() => CHANGES[2][0]);
    await seed('/perf', { v: older, sec: 60, f: 42, p: 65 });
    await p.click('#tadm');
    await p.waitForFunction(() => ADM.health?.rows);
    assert((await p.innerText('.adhealth')).includes(older), 'skip the version with no reports');
    assert(!(await p.innerText('.adhealth')).includes(prior));
    await p.keyboard.press('Escape');
    await seed('/perf', { v: prior, sec: 60, f: 44, p: 82 });
    await seed('/bugs', { v: prior, t: 'r', r: 'laggy' });
    const rows = await health();
    assert.deepEqual(rows[0], { v, crashes: 2, votes: { n: 2, laggy: 1, reports: 1 }, perf: { n: 1, fps: 58, ping: 48 } });
    assert.deepEqual(rows[1], { v: prior, crashes: 0, votes: { n: 1, laggy: 1, reports: 0 }, perf: { n: 1, fps: 44, ping: 82 } });
    console.log('ok  owner checks, invalid rooms and rules, empty health, real aggregate counts and version separation');
    const rider = await peer(one, 'Nova'),
      other = await peer(two, 'Echo');
    other.score(18);
    await p.click('#tadm');
    await p.waitForFunction(() => ADM.health?.rows && ADM.states.length);
    assert((await p.innerText('.adhealth')).includes(prior));
    assert(!(await p.innerText('.adhealth')).includes(older), 'only show the most recent comparison');
    await select(p, 10);
    await p.uncheck('#adRules [data-c="b"]');
    await p.uncheck('#adRules [data-c="i"]');
    await click(p, 'Queue next round');
    await idle(p);
    const next = { w: 10, b: 0, i: 0 };
    assert((await admin({ a: 'rulesState', room: 'all' })).states.every(s => s.pending?.w === 10 && !s.active));
    await shot(p, 'menu-desktop');
    await p.selectOption('[aria-label="Public arenas"]', two);
    await click(p, 'Cancel queue');
    await idle(p);
    assert.equal((await roomState(two)).pending, null);
    assert.deepEqual((await roomState(one)).pending, next);
    await queue(two, 10, 0, 0);
    await click(p, 'Close');
    await ride(p, false);
    await score(p, 18);
    await p.waitForFunction(() => document.querySelector('.adscore').textContent.includes('18'));
    await select(p, 20);
    await click(p, 'Replace queue');
    await idle(p);
    assert.equal((await roomState(one)).pending.w, 20);
    await select(p, 10);
    await click(p, 'Replace queue');
    await idle(p);
    await p.selectOption('.adlocal select', rider.u);
    assert(!(await p.innerText('.adlocal')).includes('Echo'));
    await shot(p, 'ride-desktop');
    p.once('dialog', d => d.accept('Please keep it friendly.'));
    await click(p, 'Warn');
    await idle(p);
    await until(() => rider.push.some(d => d.w));
    assert(!other.push.some(d => d.w));
    await click(p, 'Mute');
    await idle(p);
    assert((await admin({ a: 'cfg' })).cfg.mutes[rider.u]);
    await click(p, 'Unmute');
    await idle(p);
    assert(!(await admin({ a: 'cfg' })).cfg.mutes[rider.u]);
    assert.deepEqual(await roomState(one), { room: one, active: null, pending: next });
    assert.equal((await summary(two)).win, 30);
    assert.equal((await summary(one)).win, 30);
    assert(await p.evaluate(() => WIN === 30 && !over && P.score >= 18 && !admNoItems() && aiM !== 0));
    await p.locator('#adRules select').press('ArrowDown');
    assert(await p.evaluate(() => turnQ.length === 0 && !keys.ArrowDown));
    await click(p, 'Full panel');
    await p.waitForSelector('.adhealth table');
    await click(p, 'Compact');
    await p.keyboard.press('Escape');
    assert(await p.isHidden('#adp'));
    console.log('ok  queue, replace, cancel, isolated rider list, warn, mute and unmute, keyboard and compact/full switch at 18 of 30');
    await score(p, 30);
    await p.waitForFunction(() => over && WIN === 30 && $('nextRules')?.textContent.includes('First to 10') && admNoItems());
    assert(await p.evaluate(() => document.querySelector('#kills small').firstChild.textContent === 'Derezzes, first to 30'));
    assert(await p.evaluate(() => $('wr').firstChild.textContent.includes('30 / 30') && admNoItems() && aiM === 0 && !aiCtl()));
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/admin-break.png' });
    assert.deepEqual(await roomState(one), { room: one, active: next, pending: null });
    assert.deepEqual(await roomState(two), { room: two, active: null, pending: next });
    assert.equal(other.rounds.length, 0);
    assert.equal((await summary(one)).win, 10);
    const late = await peer(one, 'Late');
    assert.deepEqual(late.w.adm.ru, next);
    await admin({ a: 'mute', by: rider.u, nm: 'Nova', on: 1 });
    assert.deepEqual((await roomState(one)).active, next);
    other.send({ t: 'p', round: other.w.round.id, d: { an: 1, ai: [1, 1, 0, 50, 1, 30, 0] } });
    await until(() => other.rounds.length === 1);
    assert.equal(other.rounds[0].bot, 0);
    assert.equal(other.rounds[0].win, 30);
    assert.equal((await summary(two)).win, 10);
    await queue(two, 50);
    other.score(30);
    assert.equal((await roomState(two)).pending.w, 50);
    await queue(one, 0);
    await p.waitForFunction(() => !over && P.score === 0 && !$('nextRules') && WIN === 10);
    assert(
      await p.evaluate(
        () =>
          document.querySelector('#kills small').firstChild.textContent === 'Derezzes, first to 10' &&
          $('lb').innerText.includes('Bots off') &&
          $('lb').innerText.includes('Items off')
      )
    );
    await score(p, 10);
    await p.waitForFunction(() => over && WIN === 10 && aiM === 15 && !admNoItems());
    assert(await p.evaluate(() => $('wr').firstChild.textContent.includes('10 / 10') && $('nextRules').innerText.includes('First to 30')));
    assert.equal((await summary(two)).win, 10);
    other.score(0, other.rounds[0].id);
    await p.evaluate(() => {
      toMenu();
      mainRoom.hop(2);
    });
    await p.waitForFunction(
      () => GR_NET.shard === 2 && WIN === 10 && [...document.querySelectorAll('.arenaTarget')].every(el => el.textContent === '10')
    );
    await p.waitForFunction(() => alRoom()?.room === 'main-2' && $('alive').textContent.includes('bots off'));
    await p.evaluate(() => mainRoom.hop(1));
    await p.waitForFunction(
      () => GR_NET.shard === 1 && WIN === 30 && [...document.querySelectorAll('.arenaTarget')].every(el => el.textContent === '30')
    );
    await admin({ a: 'rules', rules: null });
    assert((await admin({ a: 'rulesState', room: 'all' })).states.every(s => !s.active && !s.pending));
    console.log(
      'ok  independent finishes, old result and new notice, joining late, bot finish, stale packet, queued normal and immediate global reset'
    );
    await p.close();
    p = await open(b, true);
    await p.tap('#tadm');
    await p.waitForFunction(() => ADM.health?.rows && ADM.states.length && ADM.stats);
    for (const width of [320, 390]) {
      await p.setViewportSize({ width, height: 844 });
      await p.evaluate(() => document.fonts.ready);
      assert(
        await p.evaluate(() => {
          const parts = [...document.querySelectorAll('.adhealth th, .adhealth td span')];
          return (
            parts.length === 9 &&
            parts.every(el => {
              const text = el.firstChild,
                range = document.createRange();
              for (const m of text.data.matchAll(el.tagName === 'TH' ? /\S+/g : /.+/g)) {
                range.setStart(text, m.index);
                range.setEnd(text, m.index + m[0].length);
                if (range.getClientRects().length !== 1) return false;
              }
              return true;
            })
          );
        }),
        'whole health headings and FPS/ping pairs at ' + width
      );
      await shot(p, width === 320 ? 'menu-narrow' : 'menu-phone');
    }
    await click(p, 'Close');
    await ride(p, true);
    await select(p, 20);
    await click(p, 'Queue next round');
    await idle(p);
    await p.selectOption('.adlocal select', rider.u);
    await shot(p, 'ride-phone');
    await p.setViewportSize({ width: 844, height: 390 });
    assert(
      await p.evaluate(() => {
        const buttons = [...document.querySelectorAll('.adlocal button')];
        return buttons.length === 2 && buttons.every(b => b.getBoundingClientRect().bottom <= $('adp').getBoundingClientRect().bottom);
      })
    );
    await p.evaluate(() => document.body.classList.remove('lb2'));
    assert((await p.isHidden('#bst')) && (await p.isVisible('#bst2')));
    assert(
      await p.evaluate(() => {
        const r = $('bst2').getBoundingClientRect();
        return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === $('bst2');
      })
    );
    await shot(p, 'ride-landscape');
    await click(p, 'Close');
    assert((await p.isVisible('#bst')) && (await p.isHidden('#bst2')));
    await p.evaluate(() => {
      toMenu();
      GR_OWN.call = async () => ({ j: { e: 'down' } });
      admShow(true);
    });
    await p.waitForFunction(() => document.querySelector('.adhealth').innerText.includes('Reports unavailable'));
    await p.evaluate(() => {
      GR_OWN.me = () => false;
      admEntry();
    });
    assert(await p.isHidden('#adp'));
    assert.deepEqual(errors, []);
    console.log('ok  phone menu and ride, landscape, unavailable reports, owner removal, no browser errors');
  } catch (e) {
    if (p && !p.isClosed())
      console.log(
        await p
          .evaluate(() => ({ panel: $('adp')?.innerText.slice(0, 620), score: P.score, over, WIN, aiM, err: ADM.msg }))
          .catch(() => null),
        errors
      );
    throw e;
  } finally {
    for (const ws of sockets) ws.close();
    await b.close();
  }
})();

/* Two browsers and a fresh local relay, --var ACCT_OFF:1 --var OWNER_IDS:d5177b09dd3971a1
   SITE=http://localhost:8796 node test/arena-matches.cjs. Only /chal prize payments are stubbed. */
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const site = process.env.SITE || 'http://localhost:8796';
assert(['localhost', '127.0.0.1'].includes(new URL(site).hostname));
const errors = [];
async function rules(w) {
  const r = await fetch(site + '/admin', {
    method: 'POST', headers: { Origin: site, 'Content-Type': 'application/json' },
    body: JSON.stringify({ k: 'dailyowner0000000000000000', a: 'rules', ...(w ? { w } : { rules: null }) })
  });
  assert.equal((await r.json()).ok, 1, 'test owner rules');
  const summary = await (await fetch(site + '/arena')).json();
  assert.equal(summary.win, w || 30);
  assert(summary.rooms.every(x => x.win === (w || 30)));
}
async function open(b, name) {
  const p = await b.newPage({ viewport: { width: 900, height: 650 } });
  p.on('pageerror', e => errors.push(e.message));
  await p.addInitScript(n => {
    localStorage.setItem('gr-name', n);
    localStorage.setItem('gr-wn', '9.9.9');
    localStorage.setItem('gr-voice', '{"on":0}');
  }, name);
  await p.goto(site);
  await p.waitForFunction(() => mainRoom?.open() && ADM.seen);
  await p.evaluate(() => {
    window.awards = [];
    window.claims = [];
    const add = xpAdd, call = chCall;
    xpAdd = (n, why) => {
      if (why === 'match win') awards.push(n);
      return add(n, why);
    };
    chCall = async body => {
      if (body.a === 'round') {
        claims.push(body.tok === GR_NET.tok);
        return { ok: 1, coins: 500 };
      }
      return call(body);
    };
    const rx = mainRoom.rx;
    mainRoom.rx = function (data) {
      if (JSON.parse(data).t === 'round') {
        window.lastResult = data;
        if (window.holdResult) return;
      }
      return rx.call(this, data);
    };
  });
  return p;
}
const target = (p, n) => p.waitForFunction(w => WIN === w &&
  document.querySelector('#kills small').firstChild.textContent === 'Derezzes, first to ' + w &&
  $('lb').querySelector('p').textContent.includes('First to ' + w + ' derezzes') &&
  ($('lb').style.display !== 'block' || $('lbr').innerText.includes(' / ' + w)), n);
const start = p => p.evaluate(() => $('go').click());
const score = (p, n) => p.evaluate(k => {
  P.score = k;
  lastSend = -10;
  netSend(true);
}, n);
async function view(p) {
  await p.waitForFunction(() => over && $('win').style.display === 'block');
  return p.evaluate(() => ({
    title: $('wt').textContent, first: $('wr').firstChild.textContent, awards, wins: gRW, prize: !$('rpz').hidden,
    secret: !!RP && RP.tok === GR_NET.tok, id: mainRoom.round
  }));
}
const next = p => p.waitForFunction(() => !over && P.score === 0 && AIs.every(x => x.score === 0), null, { timeout: 13000 });

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const a = await open(b, 'Atlas'), z = await open(b, 'Zora');
    const both = fn => Promise.all([a, z].map(fn));
    await rules(10);
    await both(p => p.waitForFunction(() => [...document.querySelectorAll('.arenaTarget')].every(x => x.textContent === '10')));
    await start(a);
    await a.waitForFunction(() => mainRoom.pres.me);
    await z.evaluate(() => alPoll());
    await z.waitForFunction(() => /first to 10 .*leader \d+\/10/.test($('alive').textContent));
    await start(z);
    await both(p => p.waitForFunction(() => remotes.size === 1));
    await both(p => p.evaluate(() => showLB(true)));
    await both(p => target(p, 10));
    await rules(0);
    await both(p => target(p, 30));
    console.log('ok  first to 10 in summary, menu, live preview, HUD and open leaderboard, then back to 30');

    /* Both local boards rank themselves first. Delay the second screen's delivery and report both scores to the real relay. */
    await both(p => p.evaluate(() => {
      paused = true;
      window.holdResult = true;
      Object.assign(CHL.srv, { on: true, rp: 500, linked: true });
      P.score = 30;
      [...remotes.values()][0].kills = 30;
      checkWin();
      if (over || gRW || awards.length) throw Error('awarded a local tie');
    }));
    const old = await a.evaluate(() => mainRoom.round);
    await score(a, 30);
    await both(p => p.waitForFunction(() => window.lastResult));
    await score(z, 30);
    await both(p => p.evaluate(() => {
      window.holdResult = false;
      mainRoom.rx(lastResult);
      mainRoom.rx(lastResult);
    }));
    let [x, y] = await both(view);
    assert.equal(x.title, 'You win the match');
    assert.equal(y.title, 'Atlas wins the match');
    assert(x.first.includes('Atlas') && y.first.includes('Atlas') && y.first.includes('30 / 30'));
    assert.equal(x.id, y.id);
    assert.deepEqual([x.awards, x.wins, x.prize, x.secret], [[150], 1, true, true]);
    assert.deepEqual([y.awards, y.wins, y.prize], [[], 0, false]);
    console.log('ok  delayed 30-30 finish, one winner in both views, duplicate ignored, only Atlas earns XP and a prize');
    await both(next);
    assert.deepEqual(await both(p => p.evaluate(() => claims)), [[true], []]);
    await z.evaluate(round => {
      mainRoom.rx(lastResult);
      mainRoom.tx({ t: 'p', round, d: { me: [1, 1, 0, 60, 1, 30, 0] } });
    }, old);
    await rules(10);
    await both(p => target(p, 10));
    await score(z, 9);
    await a.waitForFunction(() => [...remotes.values()][0]?.kills === 9);
    assert.deepEqual(await both(p => p.evaluate(() => over)), [false, false]);
    await score(z, 10);
    [x, y] = await both(view);
    assert.equal(x.title, 'Zora wins the match');
    assert.equal(y.title, 'You win the match');
    assert(x.first.includes('10 / 10'));
    assert.deepEqual([x.wins, y.wins, x.awards, y.awards, x.prize, y.prize], [1, 1, [150], [150], false, true]);
    console.log('ok  old score and replay ignored after reset, Zora wins an ordinary first-to-10 match');
    await both(next);
    const host = await a.evaluate(() => myPeer < [...remotes.keys()][0]) ? a : z;
    const guest = host === a ? z : a;
    const bot = p => p.evaluate(() => mainRoom.tx({ t: 'p', round: mainRoom.round, d: { an: 1, ai: [1, 1, 0, 50, 1, 10, 0] } }));
    await bot(guest);
    await guest.waitForTimeout(300);
    assert.equal(await guest.evaluate(() => over), false);
    await bot(host);
    [x, y] = await both(view);
    assert.equal(x.title, y.title);
    assert(x.first.includes('(bot)') && y.first.includes('(bot)'));
    assert.deepEqual([x.wins, y.wins, x.awards, y.awards, x.prize, y.prize], [1, 1, [150], [150], false, false]);
    console.log('ok  only the elected host can report a bot win, neither rider is rewarded');
    await both(next);
    /* Drop the winning connection after the relay has decided but before the game receives its result. */
    await a.evaluate(() => {
      window.lastResult = null;
      window.holdResult = true;
      window.winningToken = GR_NET.tok;
      Object.assign(CHL.srv, { on: true, rp: 500, linked: true });
    });
    await score(a, 10);
    await a.waitForFunction(() => window.lastResult);
    await a.evaluate(() => mainRoom.lost(mainRoom.ws, 0));
    await a.waitForFunction(() => mainRoom.open() && GR_NET.tok !== winningToken);
    assert.equal(await a.evaluate(() => over), true, 'welcome replays the missed finish during the break');
    assert.deepEqual(await a.evaluate(() => [gRW, awards.length, RP?.tok === winningToken]), [2, 2, true]);
    assert.equal((await view(z)).title, 'Atlas wins the match');
    console.log('ok  reconnect recovered the result and original prize token once');
    await both(next);
    await a.evaluate(() => { window.holdResult = false; });
    await z.evaluate(() => {
      window.lastResult = null;
      window.holdResult = true;
      window.winningToken = GR_NET.tok;
      Object.assign(CHL.srv, { on: true, rp: 500, linked: true });
    });
    await score(z, 10);
    await z.waitForFunction(() => window.lastResult);
    await z.waitForTimeout(7300);
    await z.evaluate(() => mainRoom.ws.close());
    await z.waitForFunction(() => mainRoom.open() && GR_NET.tok !== winningToken, null, { timeout: 45000 });
    assert.deepEqual(await z.evaluate(() => [gRW, awards.length, RP?.tok === winningToken, over, P.score]), [2, 2, true, false, 0]);
    console.log('ok  a slow socket close after the break recovers the prize without replaying the match');
    await both(p => p.evaluate(() => toMenu()));
    await a.evaluate(() => $('duel').click());
    await rules(50);
    await a.waitForFunction(() => ADM.ru?.w === 50);
    assert.match(await a.locator('#kills small').innerText(), /first to 5\b/);
    await a.evaluate(() => toMenu());
    await target(a, 50);
    await a.evaluate(async () => { await enterLobby(genCode(), true); beginLobbyGame([0, 1]); });
    await target(a, 30);
    await a.evaluate(() => { P.score = 30; checkWin(); });
    assert.deepEqual(await a.evaluate(() => [over, gRW, awards.length]), [true, 2, 3]);
    await a.evaluate(() => toMenu());
    await target(a, 50);
    await rules(0);
    await both(p => target(p, 30));
    await z.evaluate(() => {
      mainRoom.leave();
      GR_NET.state = 'offline';
      $('go').click();
      P.score = 30;
      checkWin();
    });
    assert.deepEqual(await z.evaluate(() => [over, gRW, awards.length]), [true, 3, 3]);
    assert.deepEqual(errors, []);
    console.log('ok  duel and private targets stay independent, return restores arena rules, offline play still finishes');
  } finally {
    await b.close();
    await rules(0);
  }
})().catch(e => { console.error(e); process.exitCode = 1; });

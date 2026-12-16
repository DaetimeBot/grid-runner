/* A clean start for new riders, the free colors and the coins waiting for the Discord link (2.78).
   Eight free colors (none of them for sale), a new rider's standard bike and free color, a guest made after a logout starting clean,
   Champion only for the rider's own tournament win, the per-name lists moving with a guest who saves their rider under a new name, a new
   automatic name that avoids another rider's leftovers, late server answers that never land on the next rider, and an unlinked match win
   kept and counted for the link (the win screen, the menu card, the Garage, Friends and the Rewards earned box).
   Needs Playwright and a dev server with accounts ON:
     npx wrangler dev --port 8785 --var LB_MIN_MS:300 --var LB_CACHE_MS:0 --var ACCT_RPM:5000 --var ACCT_NEW_DAY:5000 --var HUB_GAP_MS:300
   Run: SITE=http://localhost:8785 node test/new-rider-loadout.cjs   (use a fresh local state) */
const { chromium } = require('playwright');
const SITE = process.env.SITE || 'http://localhost:8785';
let fails = 0;
const ok = (c, m, x) => {
  console.log((c ? 'ok   ' : 'FAIL ') + m + (!c && x !== undefined ? ' ' + JSON.stringify(x) : ''));
  if (!c) fails++;
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function until(f, ms = 8000, step = 100) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    try {
      if (await f()) return true;
    } catch (e) {}
    await sleep(step);
  }
  return false;
}
const ARGS = ['--mute-audio', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
(async () => {
  const b = await chromium.launch({ args: ARGS });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 850 } });
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem('gr-voice', '{"on":0}');
    } catch (e) {}
  });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.route('**/fonts.*/**', r => r.abort());
  await p.goto(SITE + '/');
  const guest = () => p.evaluate(() => /^Rider\d{4}$/.test((PRO.p[PRO.cur] || {}).n || ''));
  ok(await until(guest, 12000), 'a first visit rides as a guest with an automatic name');
  await sleep(800);

  console.log('== the free colors');
  const c = await p.evaluate(() => {
    const L = garItems('paint'),
      free = L.filter(x => x.ok);
    return {
      n: BASEPAL.length,
      names: BASEN.join(),
      first: BASEPAL[0] === 0x19e6ff,
      free: free.map(x => x.n).join(),
      unpriced: free.every(x => !x.price && x.d === 'Free for every rider.'),
      sold: ['lc_electricblue', 'lc_tangerine', 'lc_ghostwhite', 'lc_synthwave', 'lc_toxiclime'].filter(id => SHOPP[id]),
      inX: XCOL.filter(x => BASEPAL.includes(x[1])).map(x => x[2]),
      lv: PROG.lv,
      firstLevel: Math.min(...XCOL.filter(x => x[0] < 999).map(x => x[0])),
      pal: BASEPAL.every(x => PAL.includes(x))
    };
  });
  ok(c.n === 8 && c.first && c.names === 'Neon Cyan,Electric Blue,Synthwave,Laser Red,Tangerine,Toxic Lime,Volt Green,Ghost White', 'eight free colors, Neon Cyan first', c);
  ok(c.lv === 1 && c.free === c.names && c.unpriced, 'a level 1 rider has exactly those eight in the Garage, with no price', c);
  ok(!c.sold.length && !c.inX.length && c.pal, 'none of them is sold or listed as a level reward any more, and all are in the palette', c);
  ok(c.firstLevel === 3, 'the level colors now start at level 3', c.firstLevel);
  const tip = await p.evaluate(() => {
    const t = TIPS.find(x => x[0] === 'Your color'),
      r = TIPS.find(x => x[0] === 'Rewards');
    return { t: t && t[1], b: t && t[2][0], rb: r && r[2][0] };
  });
  ok(tip.t === '8 colors are free for every rider. Pick yours in the Garage, then earn more as you level up.' && tip.b === 'Garage' && tip.rb === 'Garage', 'a tip says so and opens the Garage', tip);

  console.log('== the standard bike');
  const look = () =>
    p.evaluate(() => ({
      col: myCol,
      rc: (PRO.p[PRO.cur] || {}).c,
      sty: PROG.sty,
      gfx: PROG.gfx,
      bfx: PROG.bfx,
      wh: whEq(),
      bd: bdEq(),
      own: shCur().o.length,
      champ: exHas('champ'),
      xp: PROG.xp,
      key: exKey()
    }));
  const L0 = await look();
  ok(
    BASEPAL_ok(L0) && L0.sty === 0 && L0.gfx === 0 && L0.bfx === 0 && L0.wh === 'ring' && L0.bd === 'classic' && !L0.own && !L0.champ,
    'a new rider: a free color, Solid trail, no glow, the standard burst, Light Rings, the Classic body, nothing owned',
    L0
  );
  function BASEPAL_ok(l) {
    return [0x19e6ff, 0x1478ff, 0xff2bd6, 0xff3b4e, 0xff6a1a, 0xc8ff1e, 0x39ff7a, 0xf6fbff].includes(l.col) && l.rc === l.col;
  }

  console.log('== Champion is for the rider who won');
  const ch = await p.evaluate(() => {
    WNG.l.unshift({ i: 'old', t: Date.now(), p: 'A prize', k: 'w', n: 'Host', c: 0, v: 0, cv: 0, r: '' });
    WNG.l.unshift({ i: 'other', t: Date.now(), p: 'A prize', k: 'w', n: 'Host', c: 0, v: 0, cv: 0, r: 'somebodyelse' });
    exCheck();
    const before = exHas('champ');
    wngAdd('mine', 'w', 'My prize', 'Host', 0);
    const saved = JSON.parse(localStorage.getItem('gr-win'))[0].r;
    exCheck();
    return { before, after: exHas('champ'), saved, key: exKey() };
  });
  ok(!ch.before, "another rider's win on this device, or one from before 2.78, gives no Champion", ch);
  ok(ch.after && ch.saved === ch.key, "the rider's own win does, and the entry names them", ch);

  console.log('== a guest after a logout starts clean');
  await p.evaluate(() => {
    shCur().o = ['b_phantom', 'w_plasma'];
    SH.m.b = 'b_phantom';
    shSave();
    setCol(0xff3b4e);
    PROG.sty = 0;
    xpAdd(500, 'test');
    proSave();
    chMine().dc.kill = 3;
    orwSave([Date.now() - 5000]);
  });
  const k1 = await p.evaluate(() => exKey());
  await p.evaluate(() => acLogout());
  ok(await until(async () => (await guest()) && (await p.evaluate(k => exKey() !== k && exKey() !== '_', k1))), 'logging out makes a new guest');
  await sleep(600);
  const L1 = await look();
  ok(BASEPAL_ok(L1) && L1.wh === 'ring' && L1.bd === 'classic' && !L1.own && !L1.champ && L1.xp === 0, 'the new guest has the standard bike, a free color of their own, no Champion and no XP', L1);
  const lft = await p.evaluate(() => ({ orw: orwLoad().length, ch: !!(CHS[exKey()] && CHS[exKey()].dc && CHS[exKey()].dc.kill), coins: $('mcoin').hidden }));
  ok(!lft.orw && !lft.ch && lft.coins, "and none of the last rider's waiting wins, challenges or coins", lft);

  console.log('== a guest saving their rider takes everything along');
  const mv = await p.evaluate(() => {
    const q = PRO.p[PRO.cur],
      old = exKey();
    shCur().o = ['b_wedge'];
    SH.m.b = 'b_wedge';
    shSave();
    chMine().dc.kill = 4;
    CHL.dirty = true;
    orwSave([Date.now() - 3000]);
    nwAdd(['Seafoam color']);
    acAdopt('Moveme', q.key, q);
    const box = id => JSON.parse(localStorage.getItem(id) || '{}');
    return {
      old,
      key: exKey(),
      orw: orwLoad().length,
      ch: (CHS.moveme && CHS.moveme.dc.kill) | 0,
      chOld: !!CHS[old],
      bd: bdEq(),
      nw: nwHas('Seafoam color'),
      left: ['gr-whl', 'gr-orw', 'gr-newr'].filter(id => old in box(id)),
      saved: (box('gr-ch').moveme || { dc: {} }).dc.kill | 0
    };
  });
  ok(mv.key === 'moveme' && mv.orw === 1 && mv.ch === 4 && mv.saved === 4 && mv.bd === 'b_wedge' && mv.nw, 'the waiting win, challenges, body and new-reward marks move to the new name', mv);
  ok(!mv.chOld && !mv.left.length, 'and nothing is left under the automatic name', mv);

  console.log('== a new automatic name avoids leftovers');
  const rn = await p.evaluate(() => {
    const o = JSON.parse(localStorage.getItem('gr-whl') || '{}');
    o.rider1234 = { e: 'ring', b: 'b_tank', o: ['b_tank'] };
    localStorage.setItem('gr-whl', JSON.stringify(o));
    const has = acBoxHas('rider1234'),
      seq = [234.5 / 9000, 4680.5 / 9000],
      R = Math.random;
    let i = 0;
    Math.random = () => (i < seq.length ? seq[i++] : R());
    const q = PRO.p[PRO.cur];
    q.a = 0;
    acRename(q);
    Math.random = R;
    return { has, name: q.n, key: exKey(), bd: bdEq(), orw: orwLoad().length };
  });
  ok(rn.has && rn.name === 'Rider5680' && rn.key === 'rider5680', 'Rider1234 has leftovers on this device, so the guest becomes Rider5680', rn);
  ok(rn.bd === 'b_wedge' && rn.orw === 1, 'and keeps their own body and waiting win', rn);

  console.log('== late answers never land on the next rider');
  await p.evaluate(() => {
    window.__old = PRO.p[PRO.cur].key;
    const of = window.fetch;
    window.fetch = async (u, o) => {
      const s = String(u),
        d = o && o.body ? JSON.parse(o.body) : {};
      if (d.k === window.__old && (s.includes('/shop') || s.includes('/dlink'))) {
        await new Promise(r => setTimeout(r, 700));
        if (s.includes('/shop'))
          return new Response(JSON.stringify({ on: true, linked: true, own: ['b_phantom', 'b_crystal'], cash: 90000, bank: 0 }));
        return new Response(JSON.stringify({ linked: true, name: 'OldOwner', bst: [1, 11, 5000] }));
      }
      return of(u, o);
    };
    SH.at = 0;
    shWallet(true);
    DL.busy = false;
    dlState();
    acLogout();
  });
  await sleep(2500);
  const late = await p.evaluate(() => ({
    own: shCur().o,
    coins: shCoins(),
    mc: $('mcoin').hidden,
    linked: DL.linked,
    name: DL.name,
    blurple: exHas('discord'),
    xp: PROG.xp,
    key: PRO.p[PRO.cur].key !== window.__old
  }));
  ok(late.key && !late.own.length && late.coins < 0 && late.mc, "the last rider's wallet answer gives the new rider no items and no coins", late);
  ok(late.linked !== true && late.name !== 'OldOwner' && !late.blurple && late.xp < 5000, "and their link answer gives no Discord link, Blurple or level bonus", late);

  console.log('== an unlinked match win waits for the link');
  await until(guest, 6000);
  await p.evaluate(() => {
    CHL.srv = { on: true, rp: 500, linked: false, daily: [], weekly: [], claimed: [] };
    DL.linked = false;
    orwSave([]);
    if (window.GR_NET) {
      GR_NET.state = 'online';
      GR_NET.tok = GR_NET.tok || 'abcdef0123456789';
    }
  });
  const w1 = await p.evaluate(() => {
    rpOffer();
    return { txt: $('rpz').innerText, orw: orwLoad().length, cw: coinsWaiting(), btn: $('rpz').querySelectorAll('button').length };
  });
  ok(/MATCH PRIZE: 500 COINS SAVED/.test(w1.txt) && /Link Discord in Friends to collect them and spend them in the Garage shop\. Kept for 7 days\./.test(w1.txt), 'the win screen says the 500 coins are kept for the link', w1);
  ok(w1.orw === 1 && w1.cw.n === 500 && w1.cw.w === 1 && !w1.btn, 'the win is kept on the device and counted as 500 coins waiting', w1);
  const w2 = await p.evaluate(() => {
    rpOffer();
    return { txt: $('rpz').innerText, cw: coinsWaiting() };
  });
  ok(!/SAVED/.test(w2.txt) && w2.cw.n === 500, 'a second win within 2 minutes is not promised (the server would not pay it)', w2);
  const w3 = await p.evaluate(() => {
    orwSave([Date.now() - 6e5, Date.now() - 3e5]);
    rpOffer();
    return { txt: $('rpz').innerText, cw: coinsWaiting() };
  });
  ok(/COINS SAVED/.test(w3.txt) && /collect your 1,500 waiting coins/.test(w3.txt) && w3.cw.n === 1500, 'with more waiting, the win screen gives the total', w3);
  const card = await p.evaluate(() => {
    dlBanner();
    const e = $('dlk');
    return { hidden: e.hidden, cls: e.className, txt: e.innerText, rank: fdRank(e), btn: e.querySelector('button').textContent };
  });
  ok(!card.hidden && /\bcw\b/.test(card.cls) && /1,500 COINS WAITING/.test(card.txt) && card.rank <= 3 && card.btn === 'Collect', 'the menu card says 1,500 coins are waiting and comes to the front', card);
  ok(/Collect.*Friends/.test(card.txt), 'the card points to Friends for collection', card.txt);
  await p.evaluate(() => $('dlk').querySelector('button').click());
  const st = await p.evaluate(() => {
    const body = $('frLink');
    return !!body && !body.hidden && /1,500 casino coins are waiting for this rider/.test(body.innerText) && /spend them in the Garage shop/.test(body.innerText);
  });
  ok(st, 'Collect opens the linking section in Friends with the waiting amount');
  await p.evaluate(() => frShow(false));
  const rw = await p.evaluate(() => {
    rwdShow({ xp: 50, lv0: 1, lv: 1, k: 1, nw: [], ch: [], claim: [], hint: coinsWaiting().n });
    const t = $('rwd').innerText;
    rwdShow(null);
    return t;
  });
  ok(/1,500 casino coins are waiting for you\. Link Discord in Friends to collect them and spend them in the Garage shop\./.test(rw), 'and the Rewards earned box after a ride', rw);
  await p.evaluate(() => {
    const of = window.fetch;
    window.fetch = async (u, o) =>
      String(u).includes('/shop') ? new Response(JSON.stringify({ on: true, linked: false, own: [], cash: null, bank: null })) : of(u, o);
    SH.at = 0; /* the wallet was just asked for (after the late answer above): ask again now, with this answer */
    garShow(true);
  });
  ok(await until(() => p.evaluate(() => GAR.on && !!$('gar').querySelector('.glnk'))), 'the Garage opens');
  const gl = await p.evaluate(() => {
    const x = $('gar').querySelector('.glnk');
    return { t: x.textContent, gc: !!$('gar').querySelector('.gcoin') };
  });
  ok(gl.t === '🪙 1,500 coins waiting · Collect in Friends' && !gl.gc, 'the Garage shows the coins waiting with a Collect in Friends button', gl);
  await p.evaluate(() => $('gar').querySelector('.glnk').click());
  ok(await until(() => p.evaluate(() => !GAR.on && $('frd').style.display === 'block' && !$('frLink').hidden)), 'which leaves the Garage for the Discord link in Friends');
  const nolink = await p.evaluate(() => {
    orwSave([]);
    frShow(false);
    dlBanner();
    garShow(true);
    return coinsWaiting().n === 0 && $('dlk').hidden && !$('gar').querySelector('.glnk');
  });
  ok(nolink, 'with nothing waiting there is no collection prompt in the Garage or on the menu');

  ok(!errs.length, 'no page errors', errs);
  await b.close();
  console.log(fails ? 'FAILED ' + fails : 'ALL OK');
  process.exit(fails ? 1 : 0);
})();

/* Name tags and far-rider dots (2.71; bigger far dots on phones in 2.71.1, bigger tags on phones in 2.71.2): names in the rider's color with a dot like the minimap's under them, and a dot of one size on
   the screen over riders far away (gold ring for the streak leader, as on the minimap). Runs on the game file, no server:
     node test/tags.cjs [path to grid-runner.html]      (needs Playwright) */
const { chromium, devices } = require('playwright');
const fs = require('fs');
const path = require('path');
const THREE = fs.readFileSync(path.join(__dirname, '..', 'public', 'vendor', 'three.min.js'), 'utf8');
const FILE = process.argv[2] || path.join(__dirname, '..', 'game', 'grid-runner.html');
let fails = 0;
const ok = (c, m, x) => {
  console.log((c ? 'ok   ' : 'FAIL ') + m + (!c && x !== undefined ? ' ' + JSON.stringify(x) : ''));
  if (!c) fails++;
};
(async () => {
  const b = await chromium.launch({ args: ['--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.route('**/three.min.js', r => r.fulfill({ contentType: 'application/javascript', body: THREE }));
  await p.route('**/fonts.*/**', r => r.abort());
  await p.goto('file://' + FILE);
  await p.waitForTimeout(700);
  await p.click('#go');
  await p.waitForTimeout(700);
  const R = await p.evaluate(() => {
    const o = {};
    run = true; paused = false; duel = false; SET.nt = true; spawn(P, true); P.alive = true; P.g.visible = true; invT = now + 99; P.streak = 0;
    AIs.forEach(a => { a.off = true; a.alive = false; a.g.visible = false; clearTrail(a); });
    const bot = AIs[1];
    bot.off = false; bot.alive = true; bot.g.visible = true; bot.inv = now + 99; bot.streak = 0;
    /* a person, as the network code makes one */
    const h = mk(0x7f5cff, false, 'Rider');
    h.kind = 'remote'; h.peer = 'zz'; h.nm = 'Nova'; h.lv = 12; h.alive = true; h.g.visible = true;
    remotes.set('zz', h);
    o.inC = C.includes(h);
    const at = (c, d) => { c.p.set(cam.position.x, 0, cam.position.z + d); c.g.position.copy(c.p); };
    const px = (c, d) => { at(c, d); tagsUpdate(); return c; };
    const st = c => ({ tag: !!c.tag && c.tag.visible ? Math.round(c.tag.material.opacity * 100) / 100 : 0, fd: !!c.fd && c.fd.visible ? Math.round(c.fd.material.opacity * 100) / 100 : 0 });
    const k = (2 * Math.tan((cam.fov * Math.PI) / 360)) / (rsH || innerHeight);
    const onScreen = (c, d) => Math.round((c.fd.scale.y / (d * k)) * 10) / 10;
    /* the bot at three distances; nobody else in the way */
    h.alive = false;
    px(bot, 60); o.bNear = st(bot);
    const lined = c => Math.abs(c.fd.position.y - (c.tag.position.y + (c.tag.scale.y * 22) / 96)) < 0.01;
    px(bot, 60); o.bNearY = bot.tag.position.y; o.bNearPx = Math.round((bot.tag.scale.y / (60 * k)) * 10) / 10;
    px(bot, 160); o.bMid = st(bot); o.bMidLined = lined(bot);
    px(bot, 300); o.bFar = st(bot); o.bFarPx = onScreen(bot, 300);
    px(bot, 600); o.bFarPx2 = onScreen(bot, 600);
    o.floor = [300, 600, 1000].map(d => { px(bot, d); return Math.round((bot.fd.position.y - bot.fd.scale.y / 2) * 100) / 100; });
    o.bDotY = Math.round((bot.fd.position.y - 3) * 100) / 100 > 0;
    /* the tag's colors: the name in the bot's color made lighter, a dot in its color under it */
    const px1 = (cv, x, y) => Array.from(cv.getContext('2d').getImageData(x, y, 1, 1).data.slice(0, 3));
    const hexA = n => [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    const near = (a, b, t = 12) => a.every((v, i) => Math.abs(v - b[i]) <= t);
    const lt = n => hexA(n).map(v => Math.round(v + (255 - v) * 0.35));
    const cvb = bot.tag.userData.cv;
    o.bDot = near(px1(cvb, 128, 74), hexA(bot.col));
    let nameHit = 0;
    const want = lt(bot.col);
    const img = cvb.getContext('2d').getImageData(0, 14, 256, 30).data;
    for (let i = 0; i < img.length; i += 4) if (img[i + 3] > 240 && near([img[i], img[i + 1], img[i + 2]], want, 6)) nameHit++;
    o.bName = nameHit;
    /* the person: tag until 300, then it fades to half while the dot comes in */
    bot.alive = false; h.alive = true;
    px(h, 200); o.hNear = st(h);
    px(h, 400); o.hMid = st(h); o.hLined = [lined(h)];
    px(h, 700); o.hFar = st(h); o.hLined.push(lined(h));
    const cvh = h.tag.userData.cv;
    o.hDot = near(px1(cvh, 128, 74), hexA(h.col));
    let hn = 0;
    const hw = lt(h.col), im2 = cvh.getContext('2d').getImageData(0, 10, 256, 40).data;
    for (let i = 0; i < im2.length; i += 4) if (im2[i + 3] > 240 && near([im2[i], im2[i + 1], im2[i + 2]], hw, 6)) hn++;
    o.hName = hn;
    /* the streak leader's dot has a gold ring */
    h.streak = 5;
    px(h, 700);
    o.leadKey = h.fd.userData.key;
    o.gold = near(px1(h.fd.userData.cv, 32 + 26, 32), [255, 210, 63], 30);
    h.streak = 0;
    px(h, 700);
    o.plainKey = h.fd.userData.key;
    o.noGold = !near(px1(h.fd.userData.cv, 32 + 26, 32), [255, 210, 63], 30);
    /* off with name tags off, in a duel, or when the rider is derezzed */
    SET.nt = false; px(h, 700); o.ntOff = st(h); SET.nt = true;
    duel = true; px(h, 700); o.duel = st(h); duel = false;
    h.alive = false; px(h, 700); o.dead = st(h); h.alive = true;
    /* a person who leaves takes the dot with them */
    px(h, 700);
    const fd = h.fd;
    dropRemote('zz');
    o.dropped = [h.fd === null, !h.g.children.includes(fd)];
    return o;
  });
  console.log(JSON.stringify(R));
  ok(R.inC, 'a person made the way the network code makes one is in the ride');
  ok(R.bNear.tag === 1 && R.bNear.fd === 0, 'a bot close by: its name tag, no far dot', R.bNear);
  ok(R.bMid.tag > 0.3 && R.bMid.tag < 0.6 && R.bMid.fd > 0.4 && R.bMid.fd < 0.7, 'at 160 the tag fades out as the far dot comes in', R.bMid);
  ok(R.bFar.tag === 0 && R.bFar.fd === 1, 'at 300 only the far dot shows (the bot\'s tag used to vanish with nothing in its place)', R.bFar);
  ok(R.bFarPx === R.bFarPx2 && R.bFarPx === 18, 'the far dot is 18 px on a computer screen, near and far', [R.bFarPx, R.bFarPx2]);
  ok(R.bDotY, 'it sits above the bike, where the tag\'s dot is');
  ok(R.bMidLined && R.hLined.every(Boolean), 'while both show, the far dot covers the tag\'s own dot exactly (no double dot)', [R.bMidLined, R.hLined]);
  ok(R.bNearY === 3, 'a tag close by sits right on its bike, as before', R.bNearY);
  ok(R.bNearPx === 46, 'a bot\'s tag close by is 46 px tall on a computer, as before', R.bNearPx);
  ok(R.floor.every(y => y >= 3), 'and its bottom stays above the bike, so the floor never hides part of it', R.floor);
  ok(R.bDot && R.bName > 80, 'the bot\'s tag: its name in its color (it was grey) and a dot in its color', [R.bDot, R.bName]);
  ok(R.hNear.tag === 1 && R.hNear.fd === 0 && R.hMid.tag > 0.55 && R.hMid.fd > 0.6 && R.hFar.tag === 0.45 && R.hFar.fd === 1, 'a person: the tag to 300, then it fades to half while the far dot comes in', [R.hNear, R.hMid, R.hFar]);
  ok(R.hDot && R.hName > 80, 'a person\'s tag: the name in their color (it was white) and a dot in place of the arrow', [R.hDot, R.hName]);
  ok(/L$/.test(R.leadKey) && R.gold && !/L$/.test(R.plainKey) && R.noGold, 'the streak leader\'s far dot has a gold ring, as on the minimap', R);
  ok(R.ntOff.fd === 0 && R.ntOff.tag === 0 && R.duel.fd === 0 && R.dead.fd === 0, 'no dots with name tags off, in a duel, or for a derezzed rider', [R.ntOff, R.duel, R.dead]);
  ok(R.dropped.every(Boolean), 'a person who leaves takes their dot with them', R.dropped);
  ok(!errs.length, 'no page errors', errs);
  /* ---- phones (2.71.1): the far dot is 22 px, upright and sideways ---- */
  for (const dev of ['iPhone 13', 'iPhone 13 landscape']) {
    const ctx = await b.newContext({ ...devices[dev] });
    const q = await ctx.newPage();
    const pe = [];
    q.on('pageerror', e => pe.push(e.message));
    await q.route('**/three.min.js', r => r.fulfill({ contentType: 'application/javascript', body: THREE }));
    await q.route('**/fonts.*/**', r => r.abort());
    await q.goto('file://' + FILE);
    await q.waitForTimeout(700);
    await q.evaluate(() => $('go').onclick());
    await q.waitForTimeout(700);
    const m = await q.evaluate(() => {
      run = true; paused = false; duel = false; SET.nt = true; invT = now + 99;
      AIs.forEach(a => { a.off = true; a.alive = false; a.g.visible = false; });
      const bot = AIs[2];
      bot.off = false; bot.alive = true; bot.g.visible = true; bot.inv = now + 99;
      const k = (2 * Math.tan((cam.fov * Math.PI) / 360)) / (rsH || innerHeight);
      const px = d => { bot.p.set(cam.position.x, 0, cam.position.z + d); bot.g.position.copy(bot.p); tagsUpdate(); return bot.fd ? Math.round((bot.fd.scale.y / (d * k)) * 10) / 10 : 0; }; /* close by, a bot that was never far has no far dot yet (this test crashed now and then, by where the bot started) */
      const low = d => (px(d), Math.round((bot.fd.position.y - bot.fd.scale.y / 2) * 100) / 100);
      const tagPx = d => (px(d), Math.round((bot.tag.scale.y / (d * k)) * 10) / 10);
      const near = tagPx(60);
      const h = mk(0x7f5cff, false, 'Rider');
      h.kind = 'remote'; h.peer = 'zz'; h.nm = 'Nova'; h.alive = true; h.g.visible = true;
      remotes.set('zz', h);
      h.p.set(cam.position.x + 20, 0, cam.position.z + 60); h.g.position.copy(h.p); tagsUpdate();
      const hNear = Math.round((h.tag.scale.y / (Math.hypot(20, 60) * k)) * 10) / 10;
      dropRemote('zz');
      px(150);
      const lined = Math.abs(bot.fd.position.y - (bot.tag.position.y + (bot.tag.scale.y * 22) / 96)) < 0.01;
      return { mob: IS_MOBILE, at300: px(300), at700: px(700), vis: bot.fd.visible, floor: [low(200), low(336), low(1000)], lined, near, hNear, was: Math.max(0.7, Math.min(1, Math.min(rsW || innerWidth, (rsH || innerHeight) * 1.5) / 720)) };
    });
    ok(m.mob && m.at300 === 22 && m.at700 === 22 && m.vis, dev + ': the far dot is 22 px (it was about 13 upright)', m);
    ok(m.floor.every(y => y >= 3), dev + ': its bottom stays above the bike, clear of the floor', m.floor);
    ok(m.lined, dev + ': while the tag fades, the far dot covers the tag\'s own dot exactly');
    /* the tag scale for this screen before 2.71.2 (0.7 upright, 0.71 to 0.81 sideways) is now a quarter bigger, at most 1 */
    const want = Math.min(1, 1.25 * m.was);
    ok(Math.abs(m.near - 46 * want) < 0.2 && Math.abs(m.hNear - 56 * want) < 0.2, dev + ': name tags are a quarter bigger (' + Math.round(46 * want) + ' px for a bot close by, ' + Math.round(56 * want) + ' for a person)', m);
    ok(!pe.length, dev + ': no page errors', pe);
    await ctx.close();
  }
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL OK');
  process.exit(fails ? 1 : 0);
})();

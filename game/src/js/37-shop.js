/* ===== The Garage shop (2.53, 2.54): bodies, wheels, paint, trails, glows and derez bursts bought with casino coins in the Discord server.
   src/shop.js takes the coins (cash first, then bank) and remembers what each Discord member owns, so a rider has to be linked. Prices are
   in SHOPP (05-reward-tables.js); what this rider owns is SH (10-progress.js). The Garage (33-garage.js) shows prices and asks before
   buying; a bought item is equipped right away. ===== */
async function shCall(o) {
  const q = PRO.p[PRO.cur];
  if (!q || !q.key) return { e: 'nokey' };
  try {
    const r = await fetch('/shop', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...o, k: q.key })
    });
    return await r.json();
  } catch (e) {
    return { e: 'down' };
  }
}
/* the rider's casino coins and what their Discord member owns (the server's list wins when linked). At most every 8 seconds unless forced. */
async function shWallet(force) {
  if (!LIVE || SH.busy || !PRO.p[PRO.cur]) return;
  if (!force && SH.at && performance.now() - SH.at < 8000) return;
  SH.busy = true;
  SH.at = performance.now();
  const cur = proKey(),
    j = await shCall({ a: 'wallet' });
  SH.busy = false;
  if (cur !== proKey()) {
    /* 2.78: the answer was for the rider before: never handed to this one, who is asked for instead */
    SH.at = 0;
    return void setTimeout(shWallet, 0);
  }
  if (!j || j.e || typeof j.linked !== 'boolean') return;
  SH.srv = j;
  if (j.linked && Array.isArray(j.own)) {
    shCur().o = j.own.filter(x => SHOPP[x]);
    shSave();
  }
  mcoinShow();
  profileBike();
  if (GAR.on) garRender();
}
/* the rider's casino coins, cash and bank together (2.56), or -1 when not known (not linked, offline, or the casino did not answer).
   Shown only on this rider's own screen (the menu card and the Garage), and never sent to other riders. */
function shCoins() {
  shCur();
  const w = SH.srv;
  return LIVE && w && w.linked && typeof w.cash === 'number' && typeof w.bank === 'number' ? Math.max(0, w.cash + w.bank) : -1;
}
function mcoinShow() {
  const b = $('mcoin'),
    n = shCoins();
  if (!b) return;
  b.hidden = n < 0;
  if (n < 0) return;
  b.textContent = '';
  b.append(mkEl('span', 'mci', '🪙'), mkEl('span', '', n.toLocaleString() + ' casino coins'));
}
const SHERR = {
  link: 'Link your Discord first: the coins come from your casino balance.',
  done: 'You already own this.',
  off: 'The shop is closed right now. Try again later.',
  pay: 'The casino bot did not answer. Try again in a moment.',
  slow: 'One moment, then try again.',
  down: 'Could not reach the server. Try again in a moment.',
  nokey: 'Buying needs a rider profile. Ride once, then try again.'
};
const SHWORD = { paint: 'paint', body: 'body', wheels: 'wheels', trail: 'trail', glow: 'glow', derez: 'derez burst' };
/* buy item s (from garItems) of a Garage tab, then put it on */
async function shBuy(tab, s) {
  if (!s || !s.sid || shOwn(s.sid) || SH.buy) return;
  SH.buy = s.sid;
  SH.msg = '';
  garRender();
  const cur = proKey(),
    j = await shCall({ a: 'buy', id: s.sid });
  SH.buy = '';
  SH.ask = '';
  if (cur !== proKey()) return; /* 2.78: bought for the rider before; it stays theirs (their Discord member owns it on the server) */
  if (j && Array.isArray(j.own)) {
    shCur().o = j.own.filter(x => SHOPP[x]);
    shSave();
  }
  if (j && SH.srv && j.cash !== undefined && j.cash !== null) Object.assign(SH.srv, { cash: j.cash, bank: j.bank, own: j.own });
  mcoinShow();
  if (j && j.ok) {
    if (GAR.on) {
      GAR.pv[garKey[tab]] = s.v;
      garApply();
    }
    garEquip(tab, s.v);
    banner(
      (tab === 'wheels' ? s.n + ' are yours: ' : 'The ' + s.n + ' ' + SHWORD[tab] + ' is yours: ') +
        s.price.toLocaleString() +
        ' casino coins spent. Equipped!',
      4200
    );
    try {
      SND.play('perk');
    } catch (e) {}
  } else {
    const e = (j && j.e) || 'down';
    SH.msg =
      e === 'poor'
        ? 'Not enough casino coins: you have ' +
          Math.max(0, (+j.cash || 0) + (+j.bank || 0)).toLocaleString() +
          ', this costs ' +
          s.price.toLocaleString() +
          '.'
        : SHERR[e] || SHERR.down;
    try {
      SND.play('empty');
    } catch (x) {}
  }
  garRender();
}
/* animated paints (2.54): the bike's colored parts (not its glow, and not the dark panels) change color every frame. The rider's color stays
   the paint's base color everywhere else (other riders' screens on older versions, name tags, the minimap, styled trails). */
const _pa = new T.Color(),
  _pb = new T.Color();
const pfMix = (a, b, f) => _pa.setHex(a).lerp(_pb.setHex(b), f).getHex();
const pfHash = n => (Math.imul(n | 0, 2654435761) >>> 0) % 1000;
const PFX = new Map([
  [0xf3e6ff, t => _pa.setHSL((0.62 + 0.12 * Math.sin(t * 0.8)) % 1, 0.9, 0.86).getHex()] /* Pearl: pastel pink, white and blue */,
  [0xff5a2a, t => pfMix(0xff2200, 0xffb000, 0.5 + 0.5 * Math.sin(t * 2.4))] /* Ember: deep red to glowing orange */,
  [0x1aa3c8, t => pfMix(0x0a5cff, 0x00e0c0, 0.5 + 0.5 * Math.sin(t * 1.2))] /* Deep Sea: ocean blue to teal */,
  [0xff40a0, (t, k) => _pa.setHSL((t * 0.18 + k) % 1, 1, 0.56).getHex()] /* Prism: every color in turn */,
  [
    0x00ffe1,
    (t, k) => {
      const h = pfHash(Math.floor(t * 12) + k * 977);
      return h < 140 ? 0xff2bd6 : h < 190 ? 0xffffff : 0x00ffe1;
    }
  ] /* Glitch: cyan that flickers to magenta and white */,
  [
    0x4d7cff,
    (t, k) => {
      const h = pfHash(Math.floor(t * 14) + k * 541);
      return h < 45 ? 0xffffff : h < 90 ? 0xbfe0ff : pfMix(0x3a5cff, 0x6a9dff, 0.5 + 0.5 * Math.sin(t * 3));
    }
  ] /* Storm: electric blue with flashes of lightning */,
  [0xc8d6e5, t => pfMix(0x8fa3b8, 0xffffff, 0.5 + 0.5 * Math.sin(t * 2.6))] /* Chrome (2.55): polished silver that catches the light */,
  [
    0xffbe3b,
    (t, k) => (pfHash(Math.floor(t * 10) + k * 313) < 60 ? 0xffffff : pfMix(0xd9930f, 0xfff0a0, 0.5 + 0.5 * Math.sin(t * 3)))
  ] /* Gold Rush: shining gold that glints white */,
  [0xff2e63, t => (Math.floor(t * 2.5) % 2 ? 0xff2040 : 0x2a5bff)] /* Siren: flashes red and blue */,
  [
    0x7a3cff,
    (t, k) => (pfHash(Math.floor(t * 9) + k * 733) < 50 ? 0xffffff : _pa.setHSL(0.72 + 0.08 * Math.sin(t * 0.9), 1, 0.55).getHex())
  ] /* Cosmic: deep space purple and blue, with stars that flash */
]);
function paintTick(c, t) {
  const f = PFX.get(c.col);
  if (!f || !c.g.visible) return;
  const h = f(t, c.k || 0);
  c.inner.traverse(o => {
    const m = o.material;
    if (m && m.color && !o.isSprite && !o.userData.fx && m.color.getHex() !== BD_DARK) m.color.setHex(h);
  });
  if (!c.sty) c.tm.material.color.setHex(h);
}
/* the wheels and body this rider rides on, put on the bike (at start, and when the rider changes) */
function shLook() {
  whSet(P, GAR.on && GAR.pv ? whIdx(GAR.pv.wh) : whIdx(whEq()));
  bdSet(P, GAR.on && GAR.pv ? bdIdx(GAR.pv.bd) : bdIdx(bdEq()));
}
/* what the shop's paints and trails are like (glows and bursts say it in their tables), and a picture of the colors for paints that change */
const SHOPD = {
  c_cobalt: 'A bright sky blue.',
  c_lemon: 'A sunny lemon yellow.',
  c_orchid: 'A rich orchid purple.',
  c_pearl: 'Shimmers softly between pink, white and blue as you ride.',
  c_ember: 'Glows from deep red to orange, like hot coals.',
  c_deepsea: 'Drifts between ocean blue and teal.',
  c_prism: 'Runs through every color of the rainbow.',
  c_glitch: 'Cyan that flickers to magenta and white.',
  c_storm: 'Electric blue with flashes of lightning.',
  t_duotone: 'Your color along the bottom, the opposite color along the top.',
  t_magma: 'Molten bands flow along the wall under a dark crust.',
  t_nebula: 'Violet, pink and blue clouds drift along the wall, with stars that twinkle.',
  c_mint: 'A cool, fresh mint green.',
  c_peri: 'A soft periwinkle blue.',
  c_chrome: 'Polished silver that catches the light as you ride.',
  c_gold: 'Shining gold that glints as you ride.',
  c_siren: 'Flashes red and blue, like a siren.',
  c_cosmic: 'Deep space purple, with stars that flash.',
  t_sunset: 'Warm orange along the bottom, fading to purple at the top.',
  t_candy: 'Candy stripes of pink, blue and white.',
  t_arctic: 'Ice blue that shimmers, with glints of white.',
  t_ocean: 'Deep blue water, with white foam where the waves crest.',
  t_venom: 'Dark purple below, acid green above that bubbles.',
  t_borealis: 'Green curtains of the northern lights fold and drift along the wall.'
};
const SHOPG = {
  c_pearl: 'linear-gradient(135deg, #ffd6f0, #ffffff 50%, #cfe3ff)',
  c_ember: 'linear-gradient(135deg, #ff2200, #ffb000)',
  c_deepsea: 'linear-gradient(135deg, #0a5cff, #00e0c0)',
  c_prism: 'linear-gradient(135deg, #ff3b4e, #ffd23f, #39ff7a, #19e6ff, #9b4dff, #ff40a0)',
  c_glitch: 'linear-gradient(135deg, #00ffe1 45%, #ff2bd6 45%, #ff2bd6 58%, #00ffe1 58%)',
  c_storm: 'linear-gradient(135deg, #3a5cff, #6a9dff 45%, #ffffff 50%, #6a9dff 55%, #3a5cff)',
  c_chrome: 'linear-gradient(135deg, #8fa3b8, #ffffff 50%, #8fa3b8)',
  c_gold: 'linear-gradient(135deg, #d9930f, #fff0a0 50%, #d9930f)',
  c_siren: 'linear-gradient(90deg, #ff2040 50%, #2a5bff 50%)',
  c_cosmic: 'radial-gradient(circle at 35% 35%, #ffffff 0 6%, transparent 7%), linear-gradient(135deg, #3a1aa8, #a040ff)'
};
if ($('mcoin')) {
  $('mcoin').onclick = () => garShow(true);
  $('mcoin').title = 'Your casino coins (cash and bank). Only you can see this. Tap to spend them in the Garage.';
}
var SH_READY = true;
shCur();
shLook();

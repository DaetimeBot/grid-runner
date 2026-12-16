/* ===== the Garage (2.50): one place to customize your bike. Your bike is parked in the middle of the arena with a stretch of light wall
   behind it, and the camera circles it (garCam, from the main loop) while a panel shows the tabs: Paint, Body (2.54), Wheels (2.53), Trail,
   Glow and Derez. Tapping an item shows it on the bike right away, even a locked one; Equip keeps it. Some items in every tab are bought
   with casino coins instead of unlocked (the shop: 37-shop.js, prices in SHOPP). The color, trail style, glow, derez burst, wheels and body
   all reach other riders through presence. GAR.pv is what the bike shows while the Garage is open. ===== */
var GAR = {
  on: false,
  tab: 'paint',
  filter: 'all',
  notice: '',
  pv: null,
  a: 0,
  bt: 0,
  pt: 0.26,
  zm: 1,
  av: 0,
  drag: 0,
  spin: 1,
  z: 1,
  dn: 0,
  aim: null
};
/* 2.52 camera: a close-up lens (vertical field of view in degrees) and the bike's size, so the camera can stand at the distance where the
   bike fills the open part of the screen (GAR_FILL of its smaller side) on any screen. a = turn, pt = height (radians above level),
   zm = zoom (drag, wheel, pinch), av = spin left over from a drag, spin = how much of the slow turn is on. */
const GAR_FOV = 40,
  GAR_R = 1.8 /* the bike fits in a ball this big */,
  GAR_Y = 1 /* a little above the middle of the bike, to leave room for glows over it */,
  GAR_FILL = 0.6,
  GAR_MAXPX = 380; /* on big screens the bike stops growing here, so glows and bursts still fit */
const GX = 0,
  GZ = 0; /* the middle of the arena never has a tower */
const GTABS = [
  ['paint', 'Paint'],
  ['body', 'Body'],
  ['wheels', 'Wheels'],
  ['trail', 'Trail'],
  ['glow', 'Glow'],
  ['derez', 'Derez']
];
const exHow = k =>
  EX_RETIRED.has(k) ? 'Exclusive: no longer available' : 'Exclusive: ' + ((EXR.find(e => e[0] === k) || [])[2] || 'a special reward');
/* for sale in the shop (2.53): the shop id, the price, and the price as lk. Free items (Light Rings, Classic body) have price 0. */
const garSale = sid =>
  SHOPP[sid] ? { sid, price: SHOPP[sid], lk: '🪙 ' + SHOPP[sid].toLocaleString() + ' casino coins' } : { sid: '', price: 0, lk: '' };
/* how a table entry (level l, ex) is had: ex '$' and a shop id = only from the shop (2.54); '~' and a shop id = free at level l or bought
   sooner (2.55; lv says the level); any other ex = an exclusive reward's key (earned only, never sold); none = by level */
function garHow(l, ex) {
  if (ex && (ex[0] === '$' || ex[0] === '~')) {
    const s = garSale(ex.slice(1));
    if (ex[0] === '~') Object.assign(s, { lv: l, lk: s.lk + ', or free at level ' + l });
    else s.only = true;
    return s;
  }
  return { lk: ex ? exHow(ex) : 'Reach level ' + l };
}
/* paint order: starter colors, then by level, then the shop's, then exclusives */
const garOrd = x => (x[3] && x[3][0] !== '~' ? (x[3][0] === '$' ? 500 : 999) : x[0]);
/* every item of a tab: n = name, ok = unlocked or owned, lk = how to get it, d = description, nw = marked NEW; shop items also have sid and
   price, and paints that change color have g (a picture of their colors for the swatch) */
function garItems(tab) {
  if (tab === 'paint')
    return BASEPAL.concat(
      XCOL.slice()
        .sort((a, b) => garOrd(a) - garOrd(b))
        .map(x => x[1])
    ).map(c => {
      const x = XCOL.find(y => y[1] === c),
        n = x ? x[2] : BASEN[BASEPAL.indexOf(c)],
        h = x ? garHow(x[0], x[3]) : { lk: '' };
      return {
        v: c,
        n,
        ok: colOK(c),
        ...h,
        g: h.only ? SHOPG[h.sid] : '',
        d: !x
          ? 'Free for every rider.'
          : h.only
            ? SHOPD[h.sid]
            : h.lv
              ? 'Unlocks at level ' + h.lv + ', or buy it now.'
              : x[3]
                ? 'An exclusive color.'
                : 'Unlocks at level ' + x[0] + '.',
        nw: !h.only && nwHas(n + ' color')
      };
    });
  if (tab === 'wheels' || tab === 'body')
    return (tab === 'body' ? BODY : WHL).map(([v, n, d]) => ({ v, n, d, ...garSale(v), ok: shOwn(v), nw: false }));
  if (tab === 'trail')
    return STY.map(([n, l, ex], k) => {
      const h = garHow(l, ex);
      return {
        v: k,
        n,
        ok: okL(l, ex),
        ...h,
        d: h.only ? SHOPD[h.sid] : k ? 'Watch it run along the light wall behind your bike.' : 'One clean line of your color.',
        nw: !h.only && nwHas(n + ' trail')
      };
    });
  const T = tab === 'glow' ? GLOW : DBR;
  return T.map(([n, l, d, ex], k) => {
    const h = garHow(l, ex);
    return {
      v: k,
      n,
      ok: okL(l, ex),
      ...h,
      d,
      nw: !h.only && nwHas(n + (tab === 'glow' ? ' glow' : ' derez burst'))
    };
  });
}
const garKey = { paint: 'col', body: 'bd', wheels: 'wh', trail: 'sty', glow: 'gfx', derez: 'bfx' };
const garEq = tab =>
  tab === 'paint'
    ? myCol
    : tab === 'body'
      ? bdEq()
      : tab === 'wheels'
        ? whEq()
        : tab === 'trail'
          ? PROG.sty
          : tab === 'glow'
            ? PROG.gfx
            : PROG.bfx;
/* Reward names use the same suffixes as levelUp and exRewards, including older saved colors. */
function garRewardName(tab, x) {
  return x.n + (tab === 'paint' ? ' color' : tab === 'derez' ? ' derez burst' : ' ' + tab);
}
function garReward(name) {
  if (!nwCosmetic(name)) return null;
  const tab = name.endsWith(' color') ? 'paint' : name.endsWith(' trail') ? 'trail' : name.endsWith(' glow') ? 'glow' : 'derez';
  const x = garItems(tab).find(x => x.ok && garRewardName(tab, x) === name);
  return x ? { tab, v: x.v } : null;
}
profileBike();
function garOpenReward(name) {
  const item = garReward(name);
  if (!item || run || !document.body.classList.contains('inmenu')) return false;
  garShow(true, item);
  return GAR.on;
}
/* Return from the linking panel to the same preview, never to a pending purchase.
   Read available items again in case the rider's wallet changed while away. */
function garResume(state) {
  garShow(true);
  if (!GAR.on || !state || !GTABS.some(([k]) => k === state.tab)) return;
  GAR.tab = state.tab;
  GAR.filter = ['new', 'owned'].includes(state.filter) ? state.filter : 'all';
  for (const [k] of GTABS) {
    const key = garKey[k],
      item = garItems(k).find(x => x.v === state.pv?.[key]);
    if (item && (GAR.filter === 'all' || item.ok)) {
      GAR.pv[key] = item.v;
      if (k === GAR.tab && item.ok && state.notice === garRewardName(k, item)) GAR.notice = state.notice;
    }
  }
  garApply();
  garRender();
}
function garShow(on, item) {
  if (on === GAR.on) return;
  if (on && (run || !document.body.classList.contains('inmenu'))) return;
  if (on) {
    menuVisit('gar');
    rwdShow(null);
    ['prg', 'glb', 'frd', 'stg', 'pfd', 'evp'].forEach(id => $(id) && $(id).style.display === 'block' && (PNL[id] || (() => {}))());
    if ($('evp')) $('evp').style.display = 'none';
    GAR.on = true;
    GAR.filter = 'all';
    GAR.notice = '';
    if (item) GAR.tab = item.tab;
    GAR.pv = { col: myCol, sty: PROG.sty, gfx: PROG.gfx, bfx: PROG.bfx, wh: whEq(), bd: bdEq() };
    SH.msg = SH.ask = '';
    shWallet();
    Object.assign(GAR, { a: 0.6, pt: 0.26, zm: 1, av: 0, drag: 0, spin: 1, z: 1, dn: 0, aim: null });
    garBuild();
    garMin(false);
    $('gar')
      .querySelector('.ghint')
      .classList.toggle('on', ld('gr-garh') !== '1');
    garStage(true);
    garRender();
    document.body.classList.add('garage');
    $('gar').style.display = 'flex';
    if (item) garPick(item.tab, item.v);
    const f = $('gar').querySelector(item ? '.gEquip' : '.gtab.on') || $('gar').querySelector('.gi.sel');
    f?.focus({ preventScroll: true });
  } else {
    GAR.on = false;
    document.body.classList.remove('garage');
    if ($('gar')) $('gar').style.display = 'none';
    garStage(false);
    cam.clearViewOffset();
    progUI();
    if ($('garm')) $('garm').focus({ preventScroll: true });
  }
}
/* the bike on its stand, with a gentle S of light wall behind it */
function garStage(on) {
  clearTimeout(GAR.bt);
  if (!on && run) {
    /* a ride started while the Garage was open: the ride has already placed the bike, so only put the real look back */
    recolor(P, myCol);
    setSty(P, PROG.sty);
    shLook();
    return;
  }
  clearTrail(P);
  if (on) {
    P.p.set(GX, 0, GZ);
    P.a = P.va = 0;
    P.lean = 0;
    P.v = 0;
    P.g.position.copy(P.p);
    P.g.rotation.y = 0;
    P.inner.rotation.z = 0;
    P.g.visible = true;
    for (let z = -46; z <= -0.5; z += 1) addPt(P, GX + Math.sin((z + 46) / 9) * 2.2 * Math.min(1, -z / 12), GZ + z);
    garApply();
  } else {
    P.g.visible = false;
    P.v = 52;
    recolor(P, myCol);
    setSty(P, PROG.sty);
    shLook();
  }
}
function garApply() {
  whSet(P, whIdx(GAR.pv.wh));
  bdSet(P, bdIdx(GAR.pv.bd));
  recolor(P, GAR.pv.col);
  setSty(P, GAR.pv.sty);
  trailFill(P);
}
/* the camera circles the bike, or goes where the rider drags it. It stands where the bike fills the open part of the screen (beside the
   panel on wide screens, between the title and the panel on phones), and the picture is shifted so the bike sits in the middle of it. */
function garCam(dt) {
  /* only your bike on the stand: the computer riders' bikes wait at the same spot between rounds (spawning shows them again), and a rider
     passing by would get in the way (2.53) */
  for (const c of C) if (c !== P && c.g.visible) c.g.visible = false;
  const now = performance.now(),
    idle = now - GAR.drag > 2500 && Math.abs(GAR.av) < 0.05;
  if (!GAR.dn) {
    /* let go after a flick: it keeps turning a little, then slows down (not while a finger or the button is still down) */
    GAR.a += GAR.av * dt;
    GAR.av *= Math.exp(-dt * 3.5);
  }
  if (GAR.aim !== null && !GAR.dn) {
    /* swinging round to the side to show the wheels (2.53); the slow turn waits a moment once it gets there */
    const d = Math.atan2(Math.sin(GAR.aim - GAR.a), Math.cos(GAR.aim - GAR.a));
    GAR.a += d * Math.min(1, dt * 4);
    GAR.spin = 0;
    GAR.drag = now;
    if (Math.abs(d) < 0.01) GAR.aim = null;
  }
  GAR.spin = Math.max(0, Math.min(1, GAR.spin + dt * (idle ? 0.5 : -8))); /* the slow turn fades back in after a drag */
  GAR.a += dt * 0.32 * GAR.spin;
  const W = innerWidth,
    H = innerHeight,
    g = $('gar'),
    pn = g && g.querySelector('.gpan'),
    tp = g && g.querySelector('.gtop'),
    side = (W >= H * 1.05 && W > 700) || (W >= 540 && H <= 440);
  let x0 = 0,
    x1 = W,
    y0 = 0,
    y1 = H;
  if (pn && pn.offsetParent) {
    const r = pn.getBoundingClientRect();
    if (side) x1 = r.left;
    else y1 = r.top;
    /* below the title on phones held upright, and on short screens (phones on their side) */
    if (tp && (!side || H < 600)) y0 = tp.getBoundingClientRect().bottom + 6;
  }
  const k = Math.max(80, Math.min(x1 - x0, y1 - y0)),
    far = now < (GAR.far || 0); /* a derez burst is playing: step back so it fits */
  GAR.z += ((far ? 3.6 * GAR.zm : 1) - GAR.z) * Math.min(1, dt * 4); /* the same step back however far you zoomed in */
  const d = ((GAR_R * H) / (Math.min(GAR_FILL * k, GAR_MAXPX) * Math.tan((GAR_FOV * Math.PI) / 360)) / GAR.zm) * GAR.z,
    ce = Math.cos(GAR.pt);
  cam.position.set(GX + Math.sin(GAR.a) * ce * d, GAR_Y + Math.sin(GAR.pt) * d, GZ + Math.cos(GAR.a) * ce * d);
  cam.lookAt(GX, GAR_Y, GZ);
  cam.setViewOffset(W, H, Math.round(W / 2 - (x0 + x1) / 2), Math.round(H / 2 - (y0 + y1) / 2), W, H);
}
/* drag to look around (mouse or finger), the wheel or a pinch to zoom, a double click or tap to go back to the first view */
const garClamp = (v, a, b) => Math.max(a, Math.min(b, v));
function garHint() {
  const h = $('gar') && $('gar').querySelector('.ghint.on');
  if (h) h.classList.remove('on');
  sv('gr-garh', '1');
}
function garDrag(el) {
  const pts = new Map();
  let pd = 0,
    lt = 0;
  const pinch = () => {
    const [a, b] = [...pts.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  el.addEventListener('pointerdown', e => {
    if (!GAR.on) return;
    try {
      el.setPointerCapture(e.pointerId);
    } catch (x) {}
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    GAR.dn = pts.size;
    GAR.aim = null;
    if (pts.size === 2) pd = pinch();
    GAR.drag = performance.now();
    GAR.av = 0;
    lt = performance.now();
    el.classList.add('dn');
  });
  el.addEventListener('pointermove', e => {
    const q = pts.get(e.pointerId);
    if (!q || !GAR.on) return;
    const dx = e.clientX - q.x,
      dy = e.clientY - q.y,
      t = performance.now();
    q.x = e.clientX;
    q.y = e.clientY;
    if (pts.size === 1) {
      const da = -dx * 0.009;
      GAR.a += da;
      GAR.pt = garClamp(GAR.pt + dy * 0.006, 0.03, 1.25);
      GAR.av = GAR.av * 0.5 + (da / Math.max(0.008, (t - lt) / 1000)) * 0.5;
    } else if (pts.size === 2) {
      const pp = pinch();
      if (pd > 0) GAR.zm = garClamp((GAR.zm * pp) / pd, 0.6, 2.4);
      pd = pp;
    }
    lt = t;
    GAR.drag = t;
    if (Math.abs(dx) + Math.abs(dy) > 4) garHint();
  });
  const up = e => {
    pts.delete(e.pointerId);
    GAR.dn = pts.size;
    if (pts.size < 2) pd = 0;
    if (!pts.size) el.classList.remove('dn');
    if (performance.now() - lt > 80) GAR.av = 0; /* held still before letting go: no flick */
    GAR.av = garClamp(GAR.av, -6, 6);
  };
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  el.addEventListener(
    'wheel',
    e => {
      if (!GAR.on) return;
      e.preventDefault();
      GAR.zm = garClamp(GAR.zm * Math.exp(-e.deltaY * 0.0015), 0.6, 2.4);
      GAR.drag = performance.now();
      garHint();
    },
    { passive: false }
  );
  el.addEventListener('dblclick', () => {
    GAR.pt = 0.26;
    GAR.zm = 1;
    GAR.av = 0;
  });
}
/* phones: the panel folds down to its last line, so the bike gets most of the screen */
function garMin(on) {
  const g = $('gar');
  if (!g) return;
  g.classList.toggle('gmin', on);
  const h = g.querySelector('.ghandle');
  if (h) {
    h.setAttribute('aria-expanded', on ? 'false' : 'true');
    h.setAttribute('aria-label', on ? 'Show the panel' : 'Hide the panel');
    h.title = on ? 'Show the panel' : 'Hide the panel';
  }
}
function garBuild() {
  if ($('gar')) return;
  const g = mkEl('div', 'ui');
  g.id = 'gar';
  g.setAttribute('role', 'dialog');
  g.setAttribute('aria-modal', 'true');
  g.setAttribute('aria-label', 'Garage');
  const top = mkEl('div', 'gtop');
  top.append(
    btn(
      '← Back',
      () => {
        if (!menuBack('gar')) garShow(false);
      },
      'lbtn gback'
    ),
    mkEl('div', 'gttl')
  );
  const stage = mkEl('div', 'gstage');
  stage.setAttribute('aria-hidden', 'true');
  garDrag(stage);
  const pan = mkEl('div', 'gpan'),
    tabs = mkEl('div', 'gtabs');
  tabs.setAttribute('role', 'tablist');
  tabs.setAttribute('aria-label', 'What to customize');
  GTABS.forEach(([k, n]) => {
    const b = btn(n, () => garTab(k), 'gtab');
    b.dataset.k = k;
    b.setAttribute('role', 'tab');
    tabs.append(b);
  });
  const items = mkEl('div', 'gitems'),
    foot = mkEl('div', 'gfoot');
  const hd = btn('', () => garMin(!$('gar').classList.contains('gmin')), 'ghandle'),
    hint = mkEl(
      'div',
      'ghint',
      matchMedia('(pointer: coarse)').matches ? 'Drag to look around · pinch to zoom' : 'Drag to look around · scroll to zoom'
    );
  const filters = mkEl('div', 'gfilters');
  filters.setAttribute('role', 'group');
  filters.setAttribute('aria-label', 'Show items');
  for (const label of ['All', 'Owned', 'New']) {
    const k = label.toLowerCase();
    const b = btn(label, () => garFilter(k), 'gfilter');
    b.dataset.filter = k;
    filters.append(b);
  }
  pan.append(hd, tabs, filters, items, foot, hint);
  g.append(stage, top, pan);
  document.body.append(g);
}
/* turn the camera to whichever side of the bike is nearer, where the wheels and the body's shape show best */
function garSide() {
  GAR.aim = Math.PI / 2 + Math.PI * Math.round((GAR.a - Math.PI / 2) / Math.PI);
}
function garTab(k) {
  if (GAR.tab !== k) GAR.notice = '';
  GAR.tab = k;
  SH.ask = SH.msg = '';
  shWallet();
  if (k === 'wheels' || k === 'body') garSide();
  garRender();
  const it = $('gar').querySelector('.gitems');
  if (it) it.scrollTop = 0;
}
/* New follows the first marked tab when the current tab has no new items. Only a deliberate preview retires a mark. */
function garFilter(mode) {
  GAR.filter = mode;
  GAR.notice = '';
  let tab = GAR.tab;
  if (mode === 'new') {
    const fresh = k => garItems(k).some(x => x.ok && x.nw);
    if (!fresh(tab)) tab = GTABS.find(([k]) => fresh(k))?.[0] || tab;
  }
  if (mode !== 'all') {
    for (const [k] of GTABS) {
      const key = garKey[k];
      if (!garItems(k).some(x => x.v === GAR.pv[key] && x.ok && (mode === 'owned' || x.nw))) GAR.pv[key] = garEq(k);
    }
    garApply();
  }
  garTab(tab);
}
/* tapping an item: show it on the bike */
function garPick(tab, v) {
  if (!GAR.on || GAR.tab !== tab) return;
  const x = garItems(tab).find(x => x.v === v);
  if (!x) return;
  GAR.pv[garKey[tab]] = v;
  SH.ask = SH.msg = '';
  if (tab === 'paint' || tab === 'trail' || tab === 'wheels' || tab === 'body') garApply();
  if (tab === 'wheels' || tab === 'body') garSide();
  if (tab === 'derez') garBoom();
  if (x.ok && x.nw) {
    GAR.notice = garRewardName(tab, x);
    nwClear(GAR.notice);
  }
  garRender();
  const selected = $('gar').querySelector('.gi.sel');
  selected?.scrollIntoView({ block: 'nearest' });
  selected?.focus({ preventScroll: true });
}
function garBoom() {
  if (!GAR.on) return;
  clearTimeout(GAR.bt);
  P.g.visible = true;
  const k = GAR.pv.bfx;
  GAR.far = performance.now() + 3000;
  /* the camera steps back first, then the bike blows up, then it is rebuilt */
  GAR.bt = setTimeout(() => {
    if (!GAR.on) return;
    burst(P.p, GAR.pv.col, tix(PROG.lv), k);
    P.g.visible = false;
    GAR.bt = setTimeout(() => {
      if (GAR.on) P.g.visible = true;
    }, 1600);
  }, 450);
}
function garEquip(tab, v) {
  if (!garItems(tab).some(x => x.ok && x.v === v)) return;
  if (tab === 'paint') setCol(v);
  else if (tab === 'wheels' || tab === 'body') {
    shCur()[tab === 'body' ? 'b' : 'e'] = v;
    shSave();
  } else if (tab === 'trail') PROG.sty = v;
  else if (tab === 'glow') PROG.gfx = v;
  else PROG.bfx = v;
  if (LIVE) proSave();
  SND.play('ding');
  refreshSw();
  garRender();
}
/* the small line on an item's card (not equipped): owned, free or unlocked; else its price, level or "Exclusive" */
function garSmall(x) {
  if (x.ok) {
    if (x.lv) return PROG.lv < x.lv ? 'Owned' : x.nw ? 'New' : 'Unlocked'; /* bought before its level, or reached it */
    if (x.price !== undefined) return x.price ? 'Owned' : 'Free';
    return x.nw ? 'New' : 'Unlocked';
  }
  /* a level reward: on a narrow card the line breaks after the level, never between the coin and its price */
  if (x.price) return x.lv ? 'Level ' + x.lv + ' · 🪙 ' + x.price.toLocaleString() : '🪙 ' + x.price.toLocaleString();
  return x.lk.replace('Reach level ', 'Level ').replace(/^Exclusive:.*/, 'Exclusive');
}
function garRender() {
  const g = $('gar');
  if (!g || !GAR.on) return;
  const tab = GAR.tab,
    L = garItems(tab).filter(
      x => GAR.filter === 'all' || (x.ok && (GAR.filter === 'owned' || x.nw || GAR.notice === garRewardName(tab, x)))
    ),
    eq = garEq(tab),
    pv = GAR.pv[garKey[tab]];
  const active = document.activeElement,
    refocus = active.closest('#gar .gi,#gar .gfoot,#gar .glnk');
  const t = g.querySelector('.gttl');
  t.textContent = '';
  t.append(mkEl('b', '', 'GARAGE'), mkEl('span', '', (clean(gDisp || myName) || 'Rider') + ' · Level ' + PROG.lv));
  const coins = shCoins(); /* 2.56: the rider's casino coins, always in view (only on their own screen) */
  if (coins >= 0) t.append(mkEl('i', 'gcoin', '🪙 ' + coins.toLocaleString() + ' casino coins'));
  else if (LIVE && SH.srv && SH.srv.on && !SH.srv.linked && coinsWaiting().n > 0) {
    /* 2.78: a rider not linked to Discord: where the coins would be, how to get them (with the coins already waiting for the link) */
    const w = coinsWaiting(),
      b = btn(
        '🪙 ' + w.n.toLocaleString() + ' coins waiting · Collect in Friends',
        () => {
          menuVisit('frd');
          garShow(false);
          acctGo(true);
        },
        'glnk'
      );
    b.title = 'Link this rider to Discord to collect the casino coins you earn and spend them here';
    t.append(b);
  }
  g.querySelectorAll('.gtab').forEach(b => {
    const on = b.dataset.k === tab;
    b.classList.toggle('on', on);
    b.setAttribute('aria-selected', on);
    b.classList.toggle(
      'nwt',
      garItems(b.dataset.k).some(x => x.nw)
    );
  });
  g.querySelectorAll('.gfilter').forEach(b => b.setAttribute('aria-pressed', b.dataset.filter === GAR.filter));
  const it = g.querySelector('.gitems');
  it.textContent = '';
  it.className = 'gitems ' + (tab === 'paint' ? 'gsw' : 'gcards');
  it.setAttribute('role', 'tabpanel');
  for (const x of L) {
    const b = mkEl(
      'button',
      'gi' + (x.v === pv ? ' sel' : '') + (x.v === eq ? ' eq' : '') + (x.ok ? '' : x.price ? ' shp' : ' lk') + (x.nw ? ' nw' : '')
    );
    b.type = 'button';
    b.setAttribute('aria-pressed', x.v === pv);
    b.setAttribute(
      'aria-label',
      x.n + (x.v === eq ? ', equipped' : '') + (x.ok ? '' : (x.price ? ', for sale: ' : ', locked. ') + x.lk) + (x.nw ? ', new' : '')
    );
    b.title = x.n + (x.ok ? '' : ' (' + x.lk + ')');
    if (tab === 'paint') {
      b.style.setProperty('--c', hx(x.v));
      if (x.g) b.style.backgroundImage = x.g;
      if (!x.ok) b.append(mkEl('span', 'glk', x.price ? '🪙' : '\u{1F512}'));
    } else {
      b.append(mkEl('b', '', x.n), mkEl('small', '', x.v === eq ? 'Equipped' : garSmall(x)));
    }
    b.onclick = () => garPick(tab, x.v);
    it.append(b);
  }
  const s = L.find(x => x.v === pv),
    f = g.querySelector('.gfoot');
  f.textContent = '';
  if (!s) {
    const more = GTABS.find(([k]) => k !== tab && garItems(k).some(x => x.nw && x.ok));
    if (!L.length) {
      const empty = mkEl('div', 'gemptyView', 'Nothing new in ' + GTABS.find(([k]) => k === tab)[1] + '.');
      it.append(empty);
      const label = more ? 'See new ' + more[1].toLowerCase() : 'Show all items';
      f.append(
        btn(
          label,
          () => {
            if (more) garTab(more[0]);
            else garFilter('all');
            g.querySelector('.gtab.on')?.focus({ preventScroll: true });
          },
          'lbtn sm'
        )
      );
    } else f.append(mkEl('p', 'gfd', 'Pick an item to preview it on your bike.'));
    return;
  }
  const nm = mkEl('div', 'gfn');
  if (tab === 'paint') {
    const sw = mkEl('span', 'gfc');
    sw.style.background = hx(s.v);
    if (s.g) sw.style.backgroundImage = s.g;
    nm.append(sw);
  }
  nm.append(
    mkEl(
      'b',
      '',
      s.n + (tab === 'body' ? ' body' : tab === 'trail' ? ' trail' : tab === 'glow' ? ' glow' : tab === 'derez' ? ' derez burst' : '')
    )
  );
  f.append(nm, mkEl('p', 'gfd', s.d));
  const row = mkEl('div', 'lrow gfb');
  if (s.v === eq) row.append(mkEl('span', 'geq', '✓ Equipped'));
  else if (s.ok) row.append(btn('Equip', () => garEquip(tab, s.v), 'lbtn go gEquip'));
  else if (s.price) garShop(tab, row, s);
  else row.append(mkEl('span', 'glkt', '\u{1F512} ' + s.lk + (GAR.pv[garKey[tab]] !== eq ? '. Preview only.' : '')));
  if (tab === 'derez') row.append(btn('Play again', garBoom, 'lbtn'));
  if (SH.msg) f.append(mkEl('p', 'gfd gerr', SH.msg));
  if (tab === 'glow' && !SET.fx) f.append(mkEl('p', 'gfd', 'Rider effects are off in Settings, so glows are hidden.'));
  f.append(row);
  if (refocus) {
    const same = [...g.querySelectorAll('.gfoot button,.glnk')].find(b => b.textContent === active.textContent && !b.disabled);
    const target = same || it.querySelector('.gi.sel') || g.querySelector('.gtab.on');
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: 'nearest' });
  }
}
/* the footer for an item from the shop this rider does not own yet: the price, then Buy (two taps, so coins are never spent by accident),
   or what stands in the way (not linked to Discord, not enough coins, the shop closed) */
function garShop(tab, row, s) {
  const w = SH.srv,
    have = w && w.linked && w.cash !== null ? Math.max(0, w.cash + w.bank) : -1;
  row.append(mkEl('span', 'glkt gprice', s.lk));
  if (!LIVE) row.append(mkEl('span', 'glkt', 'Buying needs the online game.'));
  else if (SH.buy === s.sid) {
    const b = btn('Buying...', () => {}, 'lbtn');
    b.disabled = true;
    row.append(b);
  } else if (w && !w.on) row.append(mkEl('span', 'glkt', 'The shop is closed right now.'));
  else if (w && !w.linked)
    row.append(
      btn(
        'Link Discord to buy',
        () => {
          menuVisit('frd');
          garShow(false);
          acctGo(true);
        },
        'lbtn go'
      )
    );
  else if (have >= 0 && have < s.price) row.append(mkEl('span', 'glkt', 'You have ' + have.toLocaleString() + '.'));
  else if (SH.ask === s.sid)
    row.append(
      btn('Yes, buy for ' + s.price.toLocaleString(), () => shBuy(tab, s), 'lbtn go gbuy'),
      btn(
        'Cancel',
        () => {
          SH.ask = '';
          garRender();
        },
        'lbtn'
      )
    );
  else
    row.append(
      btn(
        'Buy',
        () => {
          SH.ask = s.sid;
          SH.msg = '';
          garRender();
          const y = $('gar').querySelector('.gbuy');
          if (y) y.focus({ preventScroll: true });
        },
        'lbtn go'
      )
    );
}

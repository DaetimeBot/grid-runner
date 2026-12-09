/* ===== the Garage (2.50): one place to customize your bike. Your bike is parked in the middle of the arena with a stretch of light wall
   behind it, and the camera circles it (garCam, from the main loop) while a panel shows the tabs: Paint, Trail, Glow and Derez. Tapping
   an item shows it on the bike right away, even a locked one; Equip keeps it. Nothing new goes over the network: the color, trail style,
   glow and derez burst already reach other riders when you ride. GAR.pv is what the bike shows while the Garage is open. ===== */
var GAR = { on: false, tab: 'paint', pv: null, a: 0, bt: 0, seen: false };
const GX = 0,
  GZ = 0; /* the middle of the arena never has a tower */
const GTABS = [
  ['paint', 'Paint'],
  ['trail', 'Trail'],
  ['glow', 'Glow'],
  ['derez', 'Derez']
];
const exHow = k =>
  EX_RETIRED.has(k) ? 'Exclusive: no longer available' : 'Exclusive: ' + ((EXR.find(e => e[0] === k) || [])[2] || 'a special reward');
/* every item of a tab: n = name, ok = unlocked, lk = how to unlock it, d = description, nw = marked NEW */
function garItems(tab) {
  if (tab === 'paint')
    return BASEPAL.concat(
      XCOL.slice()
        .sort((a, b) => a[0] - b[0])
        .map(x => x[1])
    ).map(c => {
      const x = XCOL.find(y => y[1] === c),
        n = x ? x[2] : BASEN[BASEPAL.indexOf(c)];
      return {
        v: c,
        n,
        ok: colOK(c),
        lk: !x ? '' : x[3] ? exHow(x[3]) : 'Reach level ' + x[0],
        d: x ? (x[3] ? 'An exclusive color.' : 'Unlocks at level ' + x[0] + '.') : 'A starter color.',
        nw: !!x && nwHas(x[2] + ' color')
      };
    });
  if (tab === 'trail')
    return STY.map(([n, l, ex], k) => ({
      v: k,
      n,
      ok: okL(l, ex),
      lk: ex ? exHow(ex) : 'Reach level ' + l,
      d: k ? 'Watch it run along the light wall behind your bike.' : 'One clean line of your color.',
      nw: nwHas(n + ' trail')
    }));
  const T = tab === 'glow' ? GLOW : DBR;
  return T.map(([n, l, d, ex], k) => ({
    v: k,
    n,
    ok: okL(l, ex),
    lk: ex ? exHow(ex) : 'Reach level ' + l,
    d,
    nw: nwHas(n + (tab === 'glow' ? ' glow' : ' derez burst'))
  }));
}
const garKey = { paint: 'col', trail: 'sty', glow: 'gfx', derez: 'bfx' };
const garEq = tab => (tab === 'paint' ? myCol : tab === 'trail' ? PROG.sty : tab === 'glow' ? PROG.gfx : PROG.bfx);
function garShow(on) {
  if (on === GAR.on) return;
  if (on && (run || !document.body.classList.contains('inmenu'))) return;
  if (on) {
    ['prg', 'glb', 'frd', 'stg', 'pfd', 'evp'].forEach(id => $(id) && $(id).style.display === 'block' && (PNL[id] || (() => {}))());
    if ($('evp')) $('evp').style.display = 'none';
    GAR.on = true;
    GAR.pv = { col: myCol, sty: PROG.sty, gfx: PROG.gfx, bfx: PROG.bfx };
    GAR.a = 0.6;
    garBuild();
    garStage(true);
    garRender();
    document.body.classList.add('garage');
    $('gar').style.display = 'flex';
    const f = $('gar').querySelector('.gtab.on');
    if (f) f.focus({ preventScroll: true });
  } else {
    GAR.on = false;
    document.body.classList.remove('garage');
    if ($('gar')) $('gar').style.display = 'none';
    garStage(false);
    cam.clearViewOffset();
    if (NWS) {
      NWS = false;
      nwClear();
    }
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
  }
}
function garApply() {
  recolor(P, GAR.pv.col);
  setSty(P, GAR.pv.sty);
  trailFill(P);
}
/* the camera circles the bike; the panel covers part of the screen, so the picture is shifted to keep the bike in the open part */
function garCam(dt) {
  GAR.a += dt * 0.32;
  const W = innerWidth,
    H = innerHeight,
    pn = $('gar') && $('gar').querySelector('.gpan'),
    r = pn ? pn.getBoundingClientRect() : { width: 0, height: 0 },
    side = W > H * 1.05 && W > 700,
    far = performance.now() < (GAR.far || 0); /* a derez burst is playing: step back so it fits */
  GAR.z = (GAR.z || 1) + ((far ? 2.4 : 1) - (GAR.z || 1)) * Math.min(1, dt * 4);
  const d = (side ? 7.6 : 6.8) * GAR.z;
  cam.position.set(GX + Math.sin(GAR.a) * d, (side ? 2.9 : 2.7) * GAR.z, GZ + Math.cos(GAR.a) * d);
  cam.lookAt(GX, 0.95, GZ);
  if (side) cam.setViewOffset(W, H, Math.round(r.width / 2), 0, W, H);
  else cam.setViewOffset(W, H, 0, Math.round(Math.min(r.height, H * 0.62) / 2) - 10, W, H);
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
    btn('← Back', () => garShow(false), 'lbtn gback'),
    mkEl('div', 'gttl')
  );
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
  pan.append(tabs, items, foot);
  g.append(top, pan);
  document.body.append(g);
}
function garTab(k) {
  GAR.tab = k;
  garRender();
  const it = $('gar').querySelector('.gitems');
  if (it) it.scrollTop = 0;
}
/* tapping an item: show it on the bike */
function garPick(tab, v) {
  GAR.pv[garKey[tab]] = v;
  if (tab === 'paint' || tab === 'trail') garApply();
  if (tab === 'derez') garBoom();
  garRender();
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
  if (tab === 'paint') setCol(v);
  else if (tab === 'trail') PROG.sty = v;
  else if (tab === 'glow') PROG.gfx = v;
  else PROG.bfx = v;
  SND.play('ding');
  refreshSw();
  garRender();
}
function garRender() {
  const g = $('gar');
  if (!g || !GAR.on) return;
  const tab = GAR.tab,
    L = garItems(tab),
    eq = garEq(tab),
    pv = GAR.pv[garKey[tab]];
  if (L.some(x => x.nw)) NWS = true;
  const t = g.querySelector('.gttl');
  t.textContent = '';
  t.append(mkEl('b', '', 'GARAGE'), mkEl('span', '', (clean(gDisp || myName) || 'Rider') + ' · Level ' + PROG.lv));
  g.querySelectorAll('.gtab').forEach(b => {
    const on = b.dataset.k === tab;
    b.classList.toggle('on', on);
    b.setAttribute('aria-selected', on);
    b.classList.toggle(
      'nwt',
      garItems(b.dataset.k).some(x => x.nw)
    );
  });
  const it = g.querySelector('.gitems');
  it.textContent = '';
  it.className = 'gitems ' + (tab === 'paint' ? 'gsw' : 'gcards');
  it.setAttribute('role', 'tabpanel');
  for (const x of L) {
    const b = mkEl('button', 'gi' + (x.v === pv ? ' sel' : '') + (x.v === eq ? ' eq' : '') + (x.ok ? '' : ' lk') + (x.nw ? ' nw' : ''));
    b.type = 'button';
    b.setAttribute('aria-pressed', x.v === pv);
    b.setAttribute('aria-label', x.n + (x.v === eq ? ', equipped' : '') + (x.ok ? '' : ', locked. ' + x.lk) + (x.nw ? ', new' : ''));
    b.title = x.n + (x.ok ? '' : ' (' + x.lk + ')');
    if (tab === 'paint') {
      b.style.setProperty('--c', hx(x.v));
      if (!x.ok) b.append(mkEl('span', 'glk', '\u{1F512}'));
    } else {
      b.append(
        mkEl('b', '', x.n),
        mkEl(
          'small',
          '',
          x.v === eq
            ? 'Equipped'
            : x.ok
              ? x.nw
                ? 'New'
                : 'Unlocked'
              : x.lk.replace('Reach level ', 'Level ').replace(/^Exclusive:.*/, 'Exclusive')
        )
      );
    }
    b.onclick = () => garPick(tab, x.v);
    it.append(b);
  }
  const s = L.find(x => x.v === pv) || L[0],
    f = g.querySelector('.gfoot');
  f.textContent = '';
  const nm = mkEl('div', 'gfn');
  if (tab === 'paint') {
    const sw = mkEl('span', 'gfc');
    sw.style.background = hx(s.v);
    nm.append(sw);
  }
  nm.append(mkEl('b', '', s.n + (tab === 'trail' ? ' trail' : tab === 'glow' ? ' glow' : tab === 'derez' ? ' derez burst' : '')));
  f.append(nm, mkEl('p', 'gfd', s.d));
  const row = mkEl('div', 'lrow gfb');
  if (s.v === eq) row.append(mkEl('span', 'geq', '✓ Equipped'));
  else if (s.ok) row.append(btn('Equip', () => garEquip(tab, s.v), 'lbtn go'));
  else row.append(mkEl('span', 'glkt', '\u{1F512} ' + s.lk + (GAR.pv[garKey[tab]] !== eq ? '. Preview only.' : '')));
  if (tab === 'derez') row.append(btn('Play again', garBoom, 'lbtn'));
  if (tab === 'glow' && !SET.fx) f.append(mkEl('p', 'gfd', 'Rider effects are off in Settings, so glows are hidden.'));
  f.append(row);
}

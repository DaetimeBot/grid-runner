/* ===== Rewards earned (2.33): what a ride paid, shown when the rider is back in the main menu. A ride starts a session (the Play button,
   a duel, a tournament match); going back to the menu ends it, unless another ride starts right away (from a lobby, for example).
   Challenges finished during the ride (or earlier, and not paid yet) pay their XP now, and for a rider linked to Discord the casino coins of
   every finished challenge not yet claimed are claimed one after another (the server allows one claim every 3 seconds). ===== */
var SES = null;
function sesBegin() {
  if (SES) return;
  try {
    nwLoad();
  } catch (e) {}
  SES = { xp: PROG.xp, lv: PROG.lv, k: gKills, nw: nwList().slice(), ch: [] };
}
function sesEnd() {
  if (run || !SES) return;
  try {
    if (CHL.srv) chList().filter(chDone).forEach(chPay);
  } catch (e) {}
  const S = SES;
  SES = null;
  try {
    nwLoad();
  } catch (e) {}
  const s = CHL.srv,
    claim = LIVE && s && s.linked && s.on ? chList().filter(c => chDone(c) && !s.claimed.includes(c.id)) : [];
  const R = {
    xp: Math.max(0, PROG.xp - S.xp),
    lv0: S.lv,
    lv: PROG.lv,
    k: Math.max(0, gKills - S.k),
    nw: nwList().filter(x => !S.nw.includes(x)),
    ch: S.ch,
    claim,
    hint: LIVE && s && !s.linked ? coinsWaiting().n : 0 /* 2.78: the coins waiting for a Discord link */
  };
  if (!R.xp && !R.nw.length && !R.ch.length && !R.claim.length) return;
  rwdShow(R);
  if (claim.length) rwdClaim(claim);
}
function rwdShow(R) {
  const L = $('rwd');
  if (!L) return;
  L.style.display = R ? 'block' : 'none';
  if (!R) return;
  L.textContent = '';
  L.style.setProperty('--playTop', $('go').getBoundingClientRect().top + 'px');
  L.scrollTop = 0;
  L.append(mkEl('h2', '', 'Rewards earned'));
  const coins = R.claim.reduce((a, c) => a + c.r, 0),
    x = mkEl('div', 'rwx', R.xp ? '+' + R.xp.toLocaleString() + ' XP' : '+' + coins.toLocaleString() + ' coins');
  if (xpMul() > 1 && R.xp) x.append(mkEl('small', '', xpMul() === 2 ? 'Double XP' : xpMul() + 'x XP'));
  else if (!R.xp) x.append(mkEl('small', '', 'casino coins'));
  L.append(x);
  if (R.k) L.append(mkEl('p', 'rws', R.k + (R.k === 1 ? ' derez' : ' derezzes') + ' this ride'));
  if (R.lv > R.lv0) L.append(mkEl('div', 'rwlv', 'Level up! ' + R.lv0 + '  >  ' + R.lv + '   ' + lvRank(R.lv)));
  const i = lvInfo(PROG.xp),
    bar = mkEl('div', 'xpbar'),
    f = mkEl('i');
  f.style.width = (i.need ? (i.into / i.need) * 100 : 100) + '%';
  bar.append(f);
  L.append(bar);
  const nr = nextRew(PROG.lv);
  L.append(
    mkEl(
      'p',
      'rws',
      (i.need ? i.into + ' / ' + i.need + ' XP to level ' + (i.lv + 1) : 'Max level') +
        (nr ? '. Next at level ' + nr[0] + ': ' + nr[1] : '')
    )
  );
  if (R.nw.length) {
    L.append(mkEl('h3', '', 'Unlocked'));
    R.nw.forEach(name => L.append(nwRow(name)));
  }
  if (R.ch.length || R.claim.length) {
    L.append(mkEl('h3', '', 'Challenges'));
    R.ch.forEach(c => {
      const r = mkEl('div', 'rwr');
      r.append(mkEl('b', '', c.txt), mkEl('span', '', '+' + c.xp + ' XP'));
      L.append(r);
    });
    R.claim.forEach(c => {
      const r = mkEl('div', 'rwr'),
        st = mkEl('i', '', 'Waiting...');
      st.id = 'rwc-' + c.id;
      r.append(mkEl('b', '', c.txt), mkEl('span', '', '+' + c.r.toLocaleString() + ' coins'), st);
      L.append(r);
    });
  }
  if (R.hint)
    L.append(
      mkEl(
        'p',
        'rws',
        '🪙 ' +
          (+R.hint).toLocaleString() +
          ' casino coins are waiting for you. Link Discord in Friends to collect them and spend them in the Garage shop.'
      )
    );
  const row = mkEl('div', 'lrow'),
    ok = btn('Nice', () => rwdShow(null), 'lbtn go');
  row.append(ok);
  if (R.nw.length)
    row.append(
      btn(
        'See them in Progress',
        () => {
          rwdShow(null);
          prgShow(true);
        },
        'lbtn'
      )
    );
  L.append(row);
  try {
    SND.play('perk');
  } catch (e) {}
  setTimeout(() => {
    try {
      if (L.style.display === 'block' && ok.isConnected && !L.contains(document.activeElement)) ok.focus({ preventScroll: true });
    } catch (e) {}
  }, 60);
}
async function rwdClaim(list) {
  const s = CHL.srv;
  let first = true;
  for (const c of list) {
    if (!first) await new Promise(r => setTimeout(r, 3300));
    first = false;
    const set = (t, k) => {
      const e = document.getElementById('rwc-' + c.id);
      if (e) {
        e.textContent = t;
        e.className = k || '';
      }
    };
    set('Claiming...');
    let j = await chCall({ a: 'claim', id: c.id, v: chVal(c) });
    if (j && j.e === 'slow') {
      await new Promise(r => setTimeout(r, 3300));
      j = await chCall({ a: 'claim', id: c.id, v: chVal(c) });
    }
    if (j && j.ok) {
      if (s && !s.claimed.includes(c.id)) s.claimed.push(c.id);
      set('Sent to Discord', 'ok');
    } else if (j && j.e === 'done') {
      if (s && !s.claimed.includes(c.id)) s.claimed.push(c.id);
      set('Already claimed', 'ok');
    } else set(j && j.e === 'old' ? 'That one has reset' : 'Not sent. Claim it in Progress', 'bad');
  }
  try {
    dlBanner();
    prgRender();
  } catch (e) {}
}
/* 2.32: the next thing a level unlocks: colors, trails, glows, bursts, tiers and titles. [level, what] or null at the top */
function nextRew(lv) {
  const c = [];
  XCOL.forEach(x => {
    if (x[0] <= MAXLV && !shEarly(x[3])) c.push([x[0], x[2] + ' color']);
  });
  STY.forEach(x => {
    if (x[1] <= MAXLV && !shEarly(x[2])) c.push([x[1], x[0] + ' trail']);
  });
  GLOW.forEach(x => {
    if (x[1] <= MAXLV && !shEarly(x[3])) c.push([x[1], x[0] + ' glow']);
  });
  DBR.forEach(x => {
    if (x[1] <= MAXLV && !shEarly(x[3])) c.push([x[1], x[0] + ' derez burst']);
  });
  TIER.forEach(x => c.push([x[0], x[1] + ' tier']));
  RANK.forEach(x => c.push([x[0], 'the ' + x[1] + ' title']));
  const up = c.filter(x => x[0] > lv);
  if (!up.length) return null;
  const l = Math.min(...up.map(x => x[0]));
  return [
    l,
    up
      .filter(x => x[0] === l)
      .map(x => x[1])
      .join(', ')
  ];
}
/* 2.34: how many tournaments this rider has won, from their own board row (or the winners list, whichever is higher). Gifts do not count */
function myTw() {
  if (!LIVE) return 0;
  if (!gMe) {
    try {
      return FR.twS | 0;
    } catch (e) {
      return 0;
    }
  }
  let n = 0;
  try {
    const r = gRows.find(x => x.id === gMe);
    if (r) n = r.tw | 0;
    if (window.GR_LB && GR_LB.wins) n = Math.max(n, GR_LB.wins().filter(w => w && w.id === gMe && !w.g).length);
  } catch (e) {}
  try {
    n = Math.max(n, FR.twS | 0);
  } catch (e) {}
  return n;
}
/* ===== Profile badges (2.35): a row of small badges on a rider's profile card and under each friend in Friends.
   Tournament wins, Season Champion (or Season Podium), the daily challenge streak, and Claude Slayer (duels won against Claude).
   The server keeps them with the rest of the profile (src/hub.js), so friends see them too. ===== */
function chDayN(t) {
  return Math.floor(((t || Date.now()) - 9 * 36e5) / 864e5);
}
/* the daily challenge streak: days in a row with at least one daily challenge finished (challenge days start at 09:00 UTC) */
var STK = { d: 0, n: 0 };
function stkLoad() {
  try {
    const o = JSON.parse(ld('gr-stk') || '{}'),
      v = o && o[exKey()];
    STK = v && typeof v === 'object' ? { d: v.d | 0, n: v.n | 0 } : { d: 0, n: 0 };
  } catch (e) {
    STK = { d: 0, n: 0 };
  }
  return STK;
}
function stkSave() {
  try {
    let o = {};
    try {
      o = JSON.parse(ld('gr-stk') || '{}') || {};
    } catch (e) {}
    o[exKey()] = STK;
    sv('gr-stk', JSON.stringify(o));
  } catch (e) {}
}
function stkHit() {
  stkLoad();
  const t = chDayN();
  if (STK.d === t) return;
  STK = { d: t, n: STK.d === t - 1 ? STK.n + 1 : 1 };
  stkSave();
  try {
    progUI();
  } catch (e) {}
}
function stkNow() {
  stkLoad();
  return STK.d >= chDayN() - 1 ? STK.n : 0;
}
function stkMerge(ds, dd) {
  stkLoad();
  if (dd > STK.d || (dd === STK.d && ds > STK.n)) {
    STK = { d: dd, n: ds };
    stkSave();
  }
}
function bdSvg(d) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 12 12');
  s.setAttribute('aria-hidden', 'true');
  const q = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  q.setAttribute('d', d);
  s.append(q);
  return s;
}
const BDI = {
  crown: 'M1 10h10l.6-6.5L8.6 6 6 1.5 3.4 6 .4 3.5z',
  flame: 'M6 .5C7 3 10 4.6 10 7.6a4 4 0 0 1-8 0C2 5.6 3.4 4.6 4 3c.6 1.4 1.3 2 2 2 .6-1.2.6-2.7 0-4.5z',
  spark: 'M6 0l1.4 4.6L12 6 7.4 7.4 6 12 4.6 7.4 0 6l4.6-1.4z'
};
const bdEx = (ex, k) => {
  const i = EXR.findIndex(e => e[0] === k);
  return i >= 0 && !!((ex | 0) & (1 << i));
};
/* o = { tw, ex, cw, ds }; full: longer words (the rider's own card) */
function bdList(o) {
  const L = [],
    tw = o.tw | 0,
    cw = o.cw | 0,
    ds = o.ds | 0;
  if (o.ch)
    L.push({
      k: 'ch',
      i: bdSvg(BDI.crown),
      t: 'Reigning champion',
      s: 'Champion',
      h: 'Won the latest tournament. The crown moves to the next winner'
    });
  if (tw > 0)
    L.push({ k: 'tw', i: trophy(), t: tw === 1 ? '1 tournament win' : tw + ' tournament wins', s: tw === 1 ? '1 win' : tw + ' wins' });
  if (bdEx(o.ex, 'sw1'))
    L.push({ k: 'ss', i: bdSvg(BDI.crown), t: 'Season Champion', s: 'Champion', h: 'Finished first in a monthly season' });
  else if (bdEx(o.ex, 'sw3'))
    L.push({ k: 'sp', i: bdSvg(BDI.crown), t: 'Season Podium', s: 'Podium', h: 'Finished in the top 3 of a monthly season' });
  if (ds >= 2)
    L.push({
      k: 'ds' + (ds >= 100 ? ' t3' : ds >= 30 ? ' t2' : ds >= 7 ? ' t1' : ''),
      i: bdSvg(BDI.flame),
      t: ds + '-day streak',
      s: ds + ' days',
      h: ds + ' days in a row with a daily challenge finished'
    });
  if (cw > 0)
    L.push({
      k: 'cw' + (cw >= 100 ? ' t3' : cw >= 25 ? ' t2' : cw >= 5 ? ' t1' : ''),
      i: bdSvg(BDI.spark),
      t: cw === 1 ? 'Beat Claude once' : 'Beat Claude ' + cw + ' times',
      s: cw + 'x Claude',
      h: 'Claude Slayer: duels won against Claude on Normal or Hard'
    });
  return L;
}
function bdRow(o, full) {
  if (!LIVE) return null;
  const L = bdList(o || {});
  if (!L.length) return null;
  const r = mkEl('div', 'bdr');
  r.setAttribute('aria-label', 'Badges');
  L.forEach(b => {
    const c = mkEl('span', 'bdc ' + b.k),
      t = full ? b.t : b.s;
    c.append(b.i, mkEl('span', '', t));
    c.title = b.h ? b.t + '. ' + b.h : b.t;
    r.append(c);
  });
  return r;
}
function myBd() {
  return { tw: myTw(), ex: EXS, cw: CWN, ds: stkNow() };
}
function plvFill(pc, i) {
  const bd = myBd(),
    k = PROG.lv + ':' + i.into + ':' + (gDisp || myName || '') + ':' + JSON.stringify(bd);
  if (pc.dataset.k === k) return;
  pc.dataset.k = k;
  pc.textContent = '';
  pc.className = tix(PROG.lv) >= 0 ? 't' + tix(PROG.lv) : '';
  const a = mkEl('div', 'p1');
  a.append('LEVEL ', mkEl('b', '', String(PROG.lv)), '   ' + lvRank(PROG.lv));
  const bar = mkEl('div', 'xpbar'),
    f = mkEl('i');
  f.style.width = (i.need ? (i.into / i.need) * 100 : 100) + '%';
  bar.append(f);
  const sm = mkEl('small', '', i.need ? i.into + ' / ' + i.need + ' XP' : 'Max level');
  sm.append(mkEl('span', 'tp', '   -   tap for rewards and colors'));
  pc.append(a, bar, sm);
  const nr = nextRew(PROG.lv);
  if (nr) pc.append(mkEl('div', 'nxr', 'Next at level ' + nr[0] + ': ' + nr[1]));
  {
    const br = bdRow(Object.assign({}, bd, { ch: champIs(myName) }), true);
    if (br) pc.append(br);
  }
}
/* A single still of the equipped bike. Defer until after startup, and never draw during a ride
   or from the Garage's temporary preview. The existing color chip remains the fallback. */
function profileBike() {
  if (!GAR || run || GAR.on || profileBike.pending) return;
  profileBike.pending = true;
  const paint = () => {
    profileBike.pending = false;
    const av = $('mav');
    if (!av || run || GAR.on) return;
    try {
      const col = colOK(myCol) ? myCol : BASEPAL[0],
        body = bdIdx(bdEq()),
        wheels = whIdx(whEq()),
        fx = GLOW[PROG.gfx],
        glow = fx && okL(fx[1], fx[3]) ? PROG.gfx : 0,
        key = [col, body, wheels, glow].join('/');
      if (key === av.dataset.bike) return;
      const image = bikePortrait(col, body, wheels, glow);
      av.replaceChildren(image);
      av.dataset.bike = key;
      av.title = [BODY[body][1], WHL[wheels][1], GLOW[glow][0] + ' glow'].join(' · ');
    } catch {
      av.replaceChildren();
      delete av.dataset.bike;
      av.removeAttribute('title');
    }
  };
  if (window.requestIdleCallback) requestIdleCallback(paint, { timeout: 450 });
  else setTimeout(paint, 0);
}
/* Project the game's actual meshes in bike-local space. One small 2D canvas, with no
   animation loop or GPU readback. Use the canonical parts if ownership changed since the last ride. */
function bikePortrait(col, body, wheels, glow) {
  const canvas = document.createElement('canvas');
  canvas.width = 216;
  canvas.height = 152;
  const ctx = canvas.getContext('2d'),
    color = hx(col),
    accent =
      [
        color,
        color,
        '#ff6a1a',
        '#4fd8ff',
        '#bfeaff',
        '#ffd86b',
        '#ff4cad',
        '#4affab',
        '#995aff',
        '#ffc94a',
        '#d97757',
        '#ffb084',
        color,
        '#ff52ac',
        '#8a5cff',
        '#b8ff4a',
        '#5fd7ff',
        '#dff6ff',
        '#00ff41',
        '#9db6ff',
        color
      ][glow] || color;
  ctx.fillStyle = '#030913';
  ctx.fillRect(0, 0, 216, 152);
  const aura = ctx.createRadialGradient(96, glow ? 104 : 72, 4, 96, glow ? 104 : 72, 122);
  aura.addColorStop(0, accent + (glow ? 'ad' : '42'));
  aura.addColorStop(1, accent + '00');
  ctx.fillStyle = aura;
  ctx.fillRect(0, 0, 216, 152);
  ctx.translate(110, 78);
  ctx.rotate(-0.15);
  ctx.scale(55, 55);
  ctx.shadowColor = color;
  ctx.shadowBlur = 8;
  ctx.fillStyle = color;
  ctx.fillRect(-2.2, -0.05, 1.45, 0.055);
  ctx.fillRect(-2.2, 0.14, 1.1, 0.025);
  if (glow) {
    ctx.shadowColor = accent;
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.ellipse(0, 0.72, 1.47, 0.05, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const draw = (mesh, parent) => {
    const transform = new T.Matrix4().compose(mesh.position, mesh.quaternion, mesh.scale);
    if (parent) transform.premultiply(parent);
    if (mesh.geometry) {
      const geom = mesh.geometry,
        pos = geom.attributes.position,
        path = new Path2D(),
        v = new T.Vector3(),
        pts = Array.from({ length: pos.count }, (_, i) => {
          v.fromBufferAttribute(pos, i).applyMatrix4(transform);
          return [v.z * 0.98 + v.x * 0.2, 0.72 - v.y + v.x * 0.18];
        });
      const edge = mesh.isLineSegments;
      if (edge) {
        for (let i = 0; i < pts.length; i += 2) {
          path.moveTo(...pts[i]);
          path.lineTo(...pts[i + 1]);
        }
        ctx.shadowColor = color;
        ctx.shadowBlur = 4;
        ctx.strokeStyle = color;
        ctx.lineWidth = 0.042;
        ctx.stroke(path);
      } else {
        const indices = geom.index?.array,
          point = i => pts[indices ? indices[i] : i];
        for (let i = 0; i < (indices?.length || pts.length); i += 3) {
          const a = point(i),
            b = point(i + 1),
            c = point(i + 2);
          /* A single winding fills the whole projected silhouette without seams. */
          if ((b[0] - a[0]) * (c[1] - a[1]) < (c[0] - a[0]) * (b[1] - a[1])) continue;
          path.moveTo(...a);
          path.lineTo(...b);
          path.lineTo(...c);
          path.closePath();
        }
        const dark = mesh.material.color.getHex() === BD_DARK;
        ctx.globalAlpha = mesh.material.opacity;
        ctx.fillStyle = dark ? '#071527' : color;
        ctx.shadowColor = color;
        ctx.shadowBlur = dark ? 0 : 8;
        ctx.fill(path);
        ctx.globalAlpha = 1;
      }
    }
    for (const child of mesh.children) draw(child, transform);
  };
  const rims = P.whi === wheels ? P.wl : whPut(new T.Group(), wheels, P.wmat);
  for (const rim of rims) draw(rim);
  const shell = P.bdi === body ? P.bl : bodyMake(body, col);
  for (const part of shell) draw(part);
  return canvas;
}
function progUI() {
  profileBike();
  try {
    nwLoad();
    nwUI();
  } catch (e) {}
  auraSet(P, tix(PROG.lv));
  const i = lvInfo(PROG.xp),
    e = $('lvl');
  if (e && !e.classList.contains('g')) {
    const t = i.need
      ? 'LV ' + i.lv + ' \u00b7 ' + i.into + ' / ' + i.need + ' XP'
      : 'LV ' + i.lv + ' \u00b7 MAX'; /* 2.66.3: the dot, as "LV 1 0 / 150" read like level 10 */
    if (e.textContent !== t) e.textContent = t;
  }
  const pc = $('plv');
  if (pc) plvFill(pc, i);
  const f = $('prgf');
  if (f) {
    f.style.width = (i.need ? (i.into / i.need) * 100 : 100) + '%';
    const t = $('prgx');
    if (t)
      t.textContent =
        (i.need ? i.into + ' / ' + i.need + ' XP to level ' + (PROG.lv + 1) + '. ' : 'Max level reached. ') +
        'Total ' +
        PROG.xp.toLocaleString() +
        ' XP.';
  }
}
/* progress panel */
function rewardMap() {
  const m = new Map(),
    add = (l, t) => {
      if (!m.has(l)) m.set(l, []);
      m.get(l).push(t);
    };
  XCOL.forEach(([l, c, n]) => add(l, n + ' color'));
  STY.slice(1).forEach(([n, l]) => add(l, n + ' trail'));
  GLOW.slice(1).forEach(([n, l]) => add(l, n + ' glow'));
  DBR.slice(1).forEach(([n, l]) => add(l, n + ' derez burst'));
  TIER.forEach(([l, n], k) => add(l, n + ' tier: name tag, ' + TIERFX[k]));
  RANK.slice(1).forEach(([l, n]) => add(l, 'Title: ' + n));
  return [...m.entries()].filter(e => e[0] <= MAXLV).sort((a, b) => a[0] - b[0]);
}
function prgShow(on, tab, preview) {
  const panel = $('prg');
  panel._preview = preview;
  panel.style.display = on ? 'block' : 'none';
  if (on) {
    PTAB = tab || 'home';
    nwLoad();
    panel.scrollTop = 0;
    prgRender();
    panel.querySelector('.tl .go')?.focus({ preventScroll: true });
  } else if (panel.contains(document.activeElement) && !run) {
    $('prgm')?.focus({ preventScroll: true });
  }
}
/* The saved names are the original per-rider gr-newr list, in unlock order. A preview retires just its own mark. */
var NWR = {};
function nwLoad() {
  try {
    NWR = JSON.parse(ld('gr-newr') || '{}') || {};
  } catch (e) {
    NWR = {};
  }
}
function nwList() {
  const a = NWR[exKey()];
  return Array.isArray(a) ? a : [];
}
function nwHas(x) {
  return nwList().includes(x);
}
function nwAdd(a) {
  if (!a || !a.length) return;
  nwLoad();
  const l = nwList().slice();
  a.forEach(x => {
    if (!l.includes(x)) l.push(x);
  });
  NWR[exKey()] = l;
  sv('gr-newr', JSON.stringify(NWR));
  nwRemember(a);
  nwUI();
}
function nwRemember(names) {
  const record = svc();
  record.lastUnlock = names.slice().reverse().find(nwCosmetic) || names[names.length - 1];
  SVC.dirty = true;
  svcFlush();
}
function nwClear(name) {
  nwLoad();
  if (!nwHas(name)) return;
  if (!svc().lastUnlock) nwRemember(nwList());
  const rest = nwList().filter(n => n !== name);
  if (rest.length) NWR[exKey()] = rest;
  else delete NWR[exKey()];
  sv('gr-newr', JSON.stringify(NWR));
  nwUI();
}
function nwCosmetic(name) {
  return / (color|trail|glow|derez burst)$/.test(name) && !name.includes(' tier: ');
}
/* Resolve the name in the current rider's inventory. A stale mark never turns into a Buy button. */
function nwRow(name) {
  const row = mkEl('div', 'rewardRow'),
    item = garReward(name);
  row.append(mkEl('b', '', name));
  if (nwHas(name)) row.append(mkEl('small', 'rewardNew', 'NEW'));
  if (item) {
    if (run) row.append(mkEl('span', '', 'Try on from the main menu'));
    else {
      const b = btn('Try on', () => garOpenReward(name), 'lbtn sm go');
      b.dataset.reward = name;
      b.setAttribute('aria-label', 'Try on ' + name + ' in Garage');
      row.append(b);
    }
  } else {
    const note = nwCosmetic(name) ? 'Unavailable for this rider' : 'Applied automatically';
    if (nwHas(name)) {
      const b = btn(
        'View',
        () => {
          nwClear(name);
          row.querySelector('.rewardNew')?.remove();
          b.replaceWith(mkEl('span', '', note));
          row.tabIndex = -1;
          row.focus({ preventScroll: true });
        },
        'lbtn sm'
      );
      b.setAttribute('aria-label', 'View ' + name);
      row.append(b);
    } else row.append(mkEl('span', '', note));
  }
  return row;
}
function nwUI() {
  const l = nwList(),
    wear = l.filter(nwCosmetic),
    n = wear.length,
    b = $('garm'); /* 2.50: new rewards are equipped in the Garage */
  if (b) {
    b.classList.toggle('nw', n > 0);
    const t = b.querySelector('.mnl');
    if (t) t.textContent = 'Garage' + (n ? ' (' + n + ')' : '');
    b.setAttribute('aria-label', n ? 'Garage, ' + n + ' new ' + (n === 1 ? 'reward' : 'rewards') : 'Garage');
  }
  const e = $('nwr');
  if (!e) return;
  if (!l.length) {
    e.hidden = true;
    return;
  }
  e.hidden = false;
  e.textContent = '';
  e.append(
    mkEl('b', '', l.length === 1 ? 'NEW REWARD UNLOCKED' : l.length + ' NEW REWARDS UNLOCKED'),
    mkEl('small', '', (wear.at(-1) || l.at(-1)) + (l.length > 1 ? ' and ' + (l.length - 1) + ' more' : '')),
    btn(
      n ? 'Open the Garage' : 'View progress',
      () => {
        if (!n || !garOpenReward(wear.at(-1))) prgShow(true);
      },
      'lbtn sm go'
    )
  );
}
/* winnings (2.13): the prize a tournament host typed goes on the winner's list, and on the host's list as something owed. Each entry: i = id, t = time, p = prize, k = w (won) or o (owe), n = the other rider, c = collected or paid, r = the rider it came to (exKey, 2.78). Kept on this device. */
const WNG = { l: [] };
try {
  const j = JSON.parse(ld('gr-win') || '[]');
  if (Array.isArray(j))
    WNG.l = j
      .filter(e => e && typeof e.p === 'string' && (e.k === 'w' || e.k === 'o'))
      .slice(0, 100)
      .map(e => ({
        i: String(e.i || '').slice(0, 60),
        t: +e.t || 0,
        p: String(e.p).slice(0, 40),
        k: e.k,
        n: String(e.n || 'a rider').slice(0, 30),
        c: e.c ? 1 : 0,
        v: Math.max(0, Math.min(1000, e.v | 0)),
        cv: e.cv ? 1 : 0,
        r: typeof e.r === 'string' ? e.r.slice(0, 40) : ''
      }));
} catch (e) {}
function wngSave() {
  sv('gr-win', JSON.stringify(WNG.l.slice(0, 100)));
}
function wngAdd(i, k, p, n, v) {
  if (!p || WNG.l.some(e => e.i === i && e.k === k)) return false;
  WNG.l.unshift({
    i,
    t: Date.now(),
    p: String(p).slice(0, 40),
    k,
    n: String(n || 'a rider').slice(0, 30),
    c: 0,
    v: Math.max(0, Math.min(1000, v | 0)),
    cv: 0,
    r: exKey()
  });
  if (WNG.l.length > 100) WNG.l.length = 100;
  wngSave();
  if ($('prg').style.display === 'block') prgRender();
  return true;
}
function wngOpen() {
  return WNG.l.filter(e => !e.c).length;
}
/* credits (2.14): play money with no cash value, kept on this device. b = balance, x = my pledge to the tournament lobby I am in (c = lobby code, a = amount, s = 1 once the host started and counted it, t = time), p = tournaments already paid out.
   Credits come from only two places: the pool of a tournament you win, and cashing in a prize from the Winnings list. */
const CR = { b: 0, x: null, p: [] };
try {
  const j = JSON.parse(ld('gr-crd') || '{}');
  if (j && typeof j === 'object') {
    CR.b = Math.max(0, Math.min(1e9, j.b | 0));
    if (j.x && typeof j.x.c === 'string' && (j.x.a | 0) > 0)
      CR.x = { c: j.x.c.slice(0, 8), a: Math.min(1e6, j.x.a | 0), s: j.x.s ? 1 : 0, t: +j.x.t || 0 };
    if (Array.isArray(j.p))
      CR.p = j.p
        .filter(q => typeof q === 'string')
        .slice(0, 30)
        .map(q => q.slice(0, 60));
  }
} catch (e) {}
/* a pledge left over from an earlier visit: before the start it goes back to the balance (the host cannot count it any more), after the start it stays in the pool for a few hours so a rider who reloads can rejoin */
if (CR.x && (!CR.x.s || Date.now() - CR.x.t > 3 * 3600 * 1000)) {
  if (!CR.x.s) CR.b = Math.min(1e9, CR.b + CR.x.a);
  CR.x = null;
}
/* tokens (2.49): a second play-money balance, counted in tenths (20 = 2.0), kept on this device like credits. They come from Level Rush
   rewards and from tournaments whose host added a token prize (1.0 to 28.0). p = tournaments already paid out. */
const TK = { b: 0, p: [] };
try {
  const j = JSON.parse(ld('gr-tok') || '{}');
  if (j && typeof j === 'object') {
    TK.b = Math.max(0, Math.min(1e7, j.b | 0));
    if (Array.isArray(j.p))
      TK.p = j.p
        .filter(q => typeof q === 'string')
        .slice(0, 30)
        .map(q => q.slice(0, 60));
  }
} catch (e) {}
const tkFmt = n => ((n | 0) / 10).toFixed(1);
function tkAdd(n) {
  TK.b = Math.max(0, Math.min(1e7, TK.b + (n | 0)));
  sv('gr-tok', JSON.stringify({ b: TK.b, p: TK.p }));
  if ($('prg') && $('prg').style.display === 'block') prgRender();
}
function crSave() {
  sv('gr-crd', JSON.stringify({ b: CR.b, x: CR.x, p: CR.p }));
}
const crMine = () => (CR.x && lob.r && CR.x.c === lob.code ? CR.x.a : 0);
const crOpen = () => !!lob.r && !!lob.code && !lob.started && !tcdAt && (TS ? TS.st === 0 : !!TN && TN.st === 0);
function crPush() {
  try {
    if (lob.r) lob.r.presence({ cp: crMine() }).catch(() => {});
  } catch (e) {}
}
function crUi() {
  if ($('prg').style.display === 'block') prgRender();
  if ($('lobby').style.display === 'block') renderLobby();
}
function crPledge(n) {
  n = Math.floor(+n);
  if (!(n >= 1) || !crOpen() || n > CR.b) return false;
  if (CR.x && CR.x.c !== lob.code) {
    if (!CR.x.s) CR.b += CR.x.a;
    CR.x = null;
  }
  if (CR.x && CR.x.a + n > 1e6) return false;
  CR.b -= n;
  if (CR.x) CR.x.a += n;
  else CR.x = { c: lob.code, a: n, s: 0, t: Date.now() };
  crSave();
  crPush();
  crUi();
  return true;
}
function crTake() {
  if (!CR.x || CR.x.s || CR.x.c !== lob.code || !crOpen()) return false;
  CR.b = Math.min(1e9, CR.b + CR.x.a);
  CR.x = null;
  crSave();
  crPush();
  crUi();
  return true;
}
/* the host's screen, at Start: who pledged what, for the riders who are in */
function crSnap(ids) {
  const me = myUid(),
    j = [];
  let q = 0;
  for (const u of ids) {
    let a = 0;
    if (u === me) a = crMine();
    else {
      const m = lob.members.find(p => (p.by || p.peer) === u);
      a = Math.max(0, Math.min(1e6, (m && m.presence && m.presence.cp) | 0));
    }
    if (a > 0) {
      j.push([u, a]);
      q += a;
    }
  }
  if (CR.x && CR.x.c === lob.code && ids.includes(me)) {
    CR.x.s = 1;
    CR.x.t = Date.now();
    crSave();
  }
  return { j, q };
}
/* the pledges as they stand: live in the lobby, or the host's list once it started */
function crList() {
  if (TN && TN.st >= 1) return TN.j;
  const me = myUid(),
    r = TN ? TN.r : [],
    out = [];
  for (const m of lob.members) {
    const u = m.by || m.peer;
    if (!u || (r.length && !r.includes(u))) continue;
    const a = u === me ? crMine() : Math.max(0, Math.min(1e6, (m.presence && m.presence.cp) | 0));
    if (a > 0) out.push([u, a]);
  }
  return out;
}
/* a screen sees that the tournament started: my pledge counts as far as the host counted it, the rest goes back, and a rider the host left out gets everything back */
function crSeen(t) {
  if (!CR.x || CR.x.s || CR.x.c !== lob.code) return;
  const u = myUid(),
    mine = t.j.find(x => x[0] === u),
    got = mine ? mine[1] : 0;
  if (got < CR.x.a) {
    CR.b = Math.min(1e9, CR.b + CR.x.a - got);
    CR.x.a = got;
  }
  if (CR.x.a <= 0) CR.x = null;
  else {
    CR.x.s = 1;
    CR.x.t = Date.now();
  }
  crSave();
}
/* the final result: the champion takes the pool (once per tournament), and every pledge is spent */
function crFinal(t) {
  if (!t || t.st !== 3 || !t.w) return;
  const id = tnWid(t);
  if (t.w === myUid() && t.q > 0 && !CR.p.includes(id)) {
    CR.p.unshift(id);
    CR.p.length = Math.min(CR.p.length, 30);
    CR.b = Math.min(1e9, CR.b + t.q);
    say('You won the prize pool: ' + t.q + ' credits');
  }
  if (t.w === myUid() && t.tk > 0 && !TK.p.includes(id)) {
    TK.p.unshift(id);
    TK.p.length = Math.min(TK.p.length, 30);
    tkAdd(t.tk);
    setTimeout(() => say('You won ' + tkFmt(t.tk) + ' tokens'), 1500);
  }
  if (CR.x && CR.x.c === lob.code) CR.x = null;
  crSave();
}
/* the host left before the end: nobody won, so the pledge goes back */
function crRefund() {
  if (CR.x && CR.x.c === lob.code) {
    CR.b = Math.min(1e9, CR.b + CR.x.a);
    CR.x = null;
    crSave();
  }
}
/* leaving the lobby: before the start the pledge goes back, after it stays in the pool */
function crLeft() {
  if (!CR.x || CR.x.c !== lob.code) return;
  const a = CR.x.a,
    st = CR.x.s;
  if (!st) CR.b = Math.min(1e9, CR.b + a);
  CR.x = null;
  crSave();
  if (st) say('You left the tournament, so your ' + a + ' credits stay in the pool.');
}
function crCash(e) {
  if (!e || e.k !== 'w' || e.cv || !(e.v > 0)) return false;
  e.cv = 1;
  e.c = 1;
  CR.b = Math.min(1e9, CR.b + e.v);
  crSave();
  wngSave();
  say('Cashed in: ' + e.v + ' credits');
  prgRender();
  return true;
}
function wngBody(L) {
  L.append(mkEl('h2', '', 'Winnings'));
  const cb0 = mkEl('div', 'crd');
  cb0.append(mkEl('b', '', CR.b + ' credits'));
  cb0.append(mkEl('b', 'tkb', tkFmt(TK.b) + ' tokens'));
  cb0.append(mkEl('span', '', CR.x && CR.x.a ? CR.x.a + ' in the prize pool' : ''));
  L.append(cb0);
  L.append(
    mkEl(
      'p',
      '',
      'Credits and tokens are play money with no cash value. You earn credits by winning a tournament (the winner takes the prize pool) or by cashing in a prize below, and tokens from tournaments with a token prize and from events like Level Rush. Put credits in the prize pool of the next tournament to win more.'
    )
  );
  const w = WNG.l.filter(e => e.k === 'w' && !e.c).length,
    o = WNG.l.filter(e => e.k === 'o' && !e.c).length;
  L.append(
    mkEl(
      'p',
      '',
      WNG.l.length
        ? (w ? w + ' to collect. ' : '') +
            (o ? o + ' to pay. ' : '') +
            (w || o ? '' : 'Everything is settled. ') +
            'Tick an entry when it has been collected or paid. This list is kept on this device.'
        : 'Nothing yet. When a tournament host types a prize and someone wins, it is added here for the winner, and the host gets a reminder that it is owed. This list is kept on this device.'
    )
  );
  for (const e of WNG.l) {
    const row = mkEl('div', 'winr' + (e.c ? ' done' : '')),
      won = e.k === 'w',
      lab = mkEl('label'),
      cb = mkEl('input');
    cb.type = 'checkbox';
    cb.checked = !!e.c;
    cb.setAttribute('aria-label', (won ? 'Collected: ' : 'Paid: ') + e.p);
    cb.onchange = () => {
      e.c = cb.checked ? 1 : 0;
      wngSave();
      prgRender();
    };
    lab.append(cb, mkEl('span', '', won ? 'Collected' : 'Paid'));
    const d = e.t ? new Date(e.t).toLocaleDateString() : '';
    row.append(
      mkEl(
        'span',
        'wt',
        (won ? 'Won ' : 'Owe ') +
          e.p +
          (won ? ' from ' : ' to ') +
          e.n +
          (d ? ' (' + d + ')' : '') +
          (e.v ? (e.cv ? ', cashed in for ' + e.v + ' credits' : ', worth ' + e.v + ' credits') : '')
      ),
      lab,
      ...(won && e.v > 0 && !e.cv ? [btn('Cash in for ' + e.v + ' credits', () => crCash(e), 'lbtn sm')] : []),
      btn(
        'Remove',
        () => {
          const q = WNG.l.indexOf(e);
          if (q >= 0) WNG.l.splice(q, 1);
          wngSave();
          prgRender();
        },
        'lbtn sm'
      )
    );
    L.append(row);
  }
}
function b64e(s) {
  return btoa(unescape(encodeURIComponent(s)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}
function b64d(s) {
  s = s.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  return decodeURIComponent(escape(atob(s)));
}
function recCode() {
  const q = LIVE && PRO.p[PRO.cur];
  return q ? 'GRK1.' + b64e(JSON.stringify([q.n, q.key])) : '';
}
function useName(n) {
  myName = clean(n);
  sv('gr-name', myName);
  syncProf();
  gSync(true);
  try {
    if (lob.r) lob.r.presence({ nm: myName }).catch(() => {});
  } catch (e) {}
}

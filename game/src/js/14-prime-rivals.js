/* ===== Nightly prime time (2.37): every day 02:00 to 03:00 UTC (5 PM Alaska, 6 PM Pacific, 9 PM Eastern) all XP is doubled on the live site,
   and Discord is told 15 minutes before and when it starts, so riders come online together. src/rally.js has the same hours (test/rally.mjs
   checks they agree). It adds to Double XP week: 3x while both are on. ===== */
const PRIME_H = 2,
  PRIME_MIN = 60;
function primeWin(t) {
  t = t || Date.now();
  let s = Math.floor(t / 864e5) * 864e5 + PRIME_H * 36e5;
  if (t >= s + PRIME_MIN * 6e4) s += 864e5;
  return { s, e: s + PRIME_MIN * 6e4 };
}
const primeOn = () => LIVE && !window.GR_NOPRIME && Date.now() >= primeWin().s;
/* every XP gain is multiplied by this: 1, 2 with Double XP week or prime time, 3 with both */
const xpMul = () => 1 + (dxpOn() ? 1 : 0) + (primeOn() ? 1 : 0);
function dxpUi() {
  const e = $('dxp');
  if (!e) return;
  if (!dxpOn()) {
    e.remove();
    const o = $('ov');
    if (o) o.classList.remove('dx');
    return;
  }
  const ms = DXP_END - Date.now(),
    d = Math.floor(ms / 864e5),
    h = Math.floor((ms % 864e5) / 36e5),
    m = Math.floor((ms % 36e5) / 6e4);
  $('dxpt').textContent = 'Ends in ' + (d ? d + (d === 1 ? ' day ' : ' days ') : '') + (d || h ? h + ' h ' : '') + m + ' min';
}
setTimeout(dxpUi, 0);
setInterval(dxpUi, 30000);
let prmWas = null;
function prmUi() {
  const e = $('prm');
  if (!e) return;
  if (!LIVE) {
    e.hidden = true;
    return;
  }
  const t = Date.now(),
    w = primeWin(t),
    on = t >= w.s;
  const left = ms => {
    const h = Math.floor(ms / 36e5),
      m = Math.max(1, Math.ceil((ms % 36e5) / 6e4));
    return (h ? h + ' h ' : '') + m + ' min';
  };
  const at = new Date(w.s).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  e.textContent = '';
  e.className = on ? 'on' : '';
  e.hidden = false;
  e.append(
    mkEl('b', '', on ? 'PRIME TIME' : 'NIGHTLY PRIME TIME'),
    mkEl(
      'small',
      '',
      on
        ? 'Double XP for everyone' + (dxpOn() ? ' (3x with Double XP week)' : '') + '. Ends in ' + left(w.e - t) + '.'
        : 'Every day at ' +
            at +
            ' your time: Double XP for an hour, when everyone rides together.' +
            (w.s - t < 3 * 36e5 ? ' Starts in ' + left(w.s - t) + '.' : '')
    )
  );
  if (prmWas === false && on && run) banner('Prime time! Double XP for the next hour.', 5000);
  prmWas = on;
}
setTimeout(prmUi, 0);
setInterval(prmUi, 20000);
function xpTick(dt) {
  if (lifeT > XPV.lifeCap) return;
  progAcc += dt * XPV.sec;
  if (progAcc >= 1) {
    const n = Math.floor(progAcc);
    progAcc -= n;
    xpAdd(n, '');
  }
}
/* ===== rivals (2.30): your head-to-head record against every real rider you meet, saved per rider name on this device and keyed by
   their friend code (or their name when they have none). A win is counted when a rider's game says you derezzed them, a loss when you
   crash into a rider's wall. RVT counts since the page opened ("tonight"), for the nemesis and revenge calls. Bots and duels do not count. ===== */
var RV = {},
  RVT = {},
  RVA = null,
  RVN = '';
function rvId(c) {
  return c && c.fc ? c.fc : 'n:' + nmKey((c && c.nm) || '');
}
function rvMine() {
  const k = exKey();
  if (RVA !== k) {
    RVA = k;
    RVT = {};
    RVN = '';
    try {
      const o = JSON.parse(ld('gr-rv') || '{}');
      RV = o && o[k] && typeof o[k] === 'object' ? o[k] : {};
    } catch (e) {
      RV = {};
    }
  }
  return RV;
}
function rvSave() {
  let o = {};
  try {
    o = JSON.parse(ld('gr-rv') || '{}') || {};
  } catch (e) {}
  const ks = Object.keys(RV);
  if (ks.length > 60)
    ks.sort((a, b) => (RV[a].t || 0) - (RV[b].t || 0))
      .slice(0, ks.length - 60)
      .forEach(k => delete RV[k]);
  o[RVA] = RV;
  sv('gr-rv', JSON.stringify(o));
}
function rvOf(code) {
  if (!code) return null;
  const r = rvMine()[code];
  return r && (r.w || r.l) ? r : null;
}
function rvFor(c) {
  const r = rvMine()[rvId(c)];
  return r && (r.w || r.l) ? r : null;
}
function rvTxt(r) {
  return r.w + '-' + r.l;
}
/* 2.32.1: a derez message comes from the screen that saw the crash. The host also sends one for each of its bots (under the bot's name),
   which used to count as derezzing a real rider (60 XP and the "real riders" challenges). It is a rider when the name is the sender's own,
   a bot when it is one of the bot names, and a rider otherwise (a rider with no name sends "a rider"). */
function derezHuman(peer, n) {
  const c = remotes.get(peer),
    nm = clean(n);
  if (c && clean(c.nm) && clean(c.nm) === nm) return true;
  if (nm && AIs.some(a => clean(a.name) === nm)) return false;
  return true;
}
/* the host also reports derezzes of its bots under the bot's name; only the rider's own name counts here */
function rvWon(peer, n) {
  const c = remotes.get(peer);
  if (c && clean(c.nm) && clean(c.nm) === clean(n)) rvHit(c, true);
}
function rvHit(c, win) {
  try {
    if (duel || !c || c.kind !== 'remote') return;
    const nm = clean(c.nm);
    if (!nm) return;
    const R = rvMine(),
      id = rvId(c),
      r = R[id] || (R[id] = { w: 0, l: 0 });
    r.n = nm;
    r.t = Date.now();
    if (c.fc) r.fc = c.fc;
    r[win ? 'w' : 'l']++;
    const s = RVT[id] || (RVT[id] = { w: 0, l: 0 });
    s[win ? 'w' : 'l']++;
    rvSave();
    if (win) {
      if (RVN === id) {
        RVN = '';
        xpAdd(XPV.rev, 'revenge');
        banner('REVENGE on ' + nm + '  -  tonight ' + s.w + '-' + s.l, 3600);
        try {
          SND.play('perk');
        } catch (e) {}
      }
    } else if (s.l >= 3 && s.l >= s.w + 2 && RVN !== id) {
      RVN = id;
      banner(nm + ' is your NEMESIS tonight (' + s.w + '-' + s.l + '). Derez them for revenge', 4200);
    }
  } catch (e) {}
}
/* the Rivals list in Friends: the riders you have met most, with your record and an Add friend button */
function rvList(e) {
  const R = rvMine(),
    L = Object.values(R)
      .filter(r => r.w + r.l > 0)
      .sort((a, b) => b.w + b.l - (a.w + a.l) || (b.t || 0) - (a.t || 0))
      .slice(0, 8);
  if (!L.length) return;
  e.append(
    mkEl('h2', 'sub', 'Rivals'),
    mkEl('p', 'frnote', 'Your record against the riders you meet most: how often you derezzed them, then how often they derezzed you.')
  );
  L.forEach(r => {
    const d = mkEl('div', 'row fr rvr'),
      l = mkEl('div', 'frl1'),
      w = mkEl('span', 'frwho');
    w.append(mkEl('span', 'frnm', r.n || 'Rider'));
    const t = mkEl('span', 'rvs' + (r.w > r.l ? ' up' : r.w < r.l ? ' dn' : ''), rvTxt(r));
    t.title = 'You derezzed ' + (r.n || 'them') + ' ' + r.w + (r.w === 1 ? ' time' : ' times') + ', they derezzed you ' + r.l;
    l.append(w, t);
    if (FR.on && r.fc && !frKnown(r.fc) && r.fc !== FR.code)
      l.append(
        btn(
          'Add friend',
          async () => {
            say(await frAdd(r.fc));
            frList();
          },
          'lbtn sm'
        )
      );
    d.append(l);
    e.append(d);
  });
}
function xpFlash(n, why) {
  const e = $('lvl');
  if (!e) return;
  e.textContent = '+' + n + ' XP' + (xpMul() > 1 ? ' (' + xpMul() + 'x) ' : ' ') + why;
  e.classList.add('g');
  clearTimeout(xpFT);
  xpFT = setTimeout(() => {
    e.classList.remove('g');
    progUI();
  }, 1400);
}
function xpbShow(on) {
  const e = $('xpb');
  if (e) e.style.display = on ? 'block' : 'none';
}
function levelUp(o, n) {
  const un = [];
  for (let l = o + 1; l <= n; l++) {
    /* (not what the rider already bought before reaching the level, 2.55) */
    XCOL.forEach(x => {
      if (x[0] === l && !shEarly(x[3])) un.push(x[2] + ' color');
    });
    STY.forEach(s => {
      if (s[1] === l && l > 1 && !shEarly(s[2])) un.push(s[0] + ' trail');
    });
    GLOW.forEach(s => {
      if (s[1] === l && l > 1 && !shEarly(s[3])) un.push(s[0] + ' glow');
    });
    DBR.forEach(s => {
      if (s[1] === l && l > 1 && !shEarly(s[3])) un.push(s[0] + ' derez burst');
    });
    TIER.forEach((t, k) => {
      if (t[0] === l) un.push(t[1] + ' tier: ' + TIERFX[k]);
    });
    RANK.forEach(r => {
      if (r[0] === l && l > 1) un.push('Title: ' + r[1]);
    });
  }
  nwAdd(un);
  refreshSw();
  if ($('prg').style.display === 'block') prgRender();
  frSoon(500);
  if (!run) return;
  const tn = tix(n),
    up = tn > tix(o),
    b = $('lvup');
  b.textContent = '';
  lvCelebrate(P, tn >= 0 ? parseInt(TIER[tn][2].slice(1), 16) : 0xffd23f, up);
  b.append(
    mkEl('div', '', up ? TIER[tn][1].toUpperCase() + ' TIER' : 'LEVEL ' + n),
    mkEl('small', '', (up ? 'Level ' + n + '   -   ' : '') + lvRank(n) + (un.length ? '   -   Unlocked: ' + un.join(', ') : ''))
  );
  b.style.setProperty('--tc', tn >= 0 ? TIER[tn][2] : '#ffd23f');
  b.className = up && tn === 5 ? 'god' : '';
  void b.offsetWidth;
  b.classList.add('show');
  clearTimeout(lvT);
  lvT = setTimeout(() => b.classList.remove('show'), up && tn === 5 ? 6000 : 3800);
  if (up && SET.fx) {
    const f = $('flash');
    f.style.setProperty('--fc', TIER[tn][2]);
    f.className = '';
    void f.offsetWidth;
    f.className = 'show' + (tn === 5 ? ' god' : '');
  }
  try {
    SND.play('perk');
  } catch (e) {}
}

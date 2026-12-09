/* ===== a newer build is live: everyone still on this page gets a large banner telling them to refresh (live site only).
   The build id is what scripts/build.mjs writes into /build.json on every deploy, and the page carries its own as GR_BUILD. ===== */
let updOn = false,
  updHide = 0,
  updB = ''; /* the build the banner is about: a newer one after that replaces it (2.45.1; before, Later stopped the checks) */
function updGo() {
  try {
    if (lob.r && lob.code && !TS) sv('gr-join', lob.code);
  } catch (e) {}
  location.reload();
}
function updShow(j) {
  updOn = true;
  updB = j && typeof j.b === 'string' ? j.b : '';
  clearTimeout(updHide);
  etaHide();
  const E = $('upd');
  if (!E) return;
  E.textContent = '';
  const t = mkEl('div', 'ut'),
    h = mkEl('b', '', 'New update is live'),
    ver = j && typeof j.v === 'string' && /^[0-9.]{1,12}$/.test(j.v) ? j.v : '',
    ttl =
      j && typeof j.t === 'string'
        ? j.t
            .replace(/[^\p{L}\p{N} ,.'+-]/gu, '')
            .trim()
            .slice(0, 40)
        : '';
  let line = 'Refresh the page to play the latest version' + (ver ? ' (v' + ver + (ttl ? ', ' + ttl : '') + ')' : '') + '.';
  if (TS) line = 'You are hosting a tournament. Refreshing ends it for everyone, so refresh after the last match.';
  else if (tnOn() && TN.st >= 1 && TN.st < 3)
    line = 'Finish your match first. After you refresh, use the Rejoin button in the tournament lobby.';
  else if (run && P.alive) line += ' You can finish this ride first.';
  t.append(h, mkEl('small', '', line));
  const go = btn('Refresh now', updGo, 'go'),
    later = btn(
      'Later',
      () => {
        E.classList.remove('on');
        clearTimeout(updHide);
        updHide = setTimeout(() => {
          E.classList.add('on');
          SND.play('perk');
        }, 120000);
      },
      'later'
    );
  E.append(t, go, later);
  E.classList.add('on');
  try {
    SND.play('perk');
  } catch (e) {}
}
async function updCheck() {
  if (!LIVE || document.hidden || !window.GR_BUILD) return;
  try {
    const r = await fetch('/build.json?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) return;
    const j = await r.json();
    if (j && typeof j.b === 'string' && /^[0-9a-f]{6,16}$/.test(j.b) && j.b !== String(window.GR_BUILD) && j.b !== updB) updShow(j);
  } catch (e) {}
}
if (LIVE) {
  setTimeout(updCheck, 15000);
  setInterval(updCheck, 60000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) updCheck();
  });
  addEventListener('online', updCheck);
}
/* ===== an update is coming: /eta.json holds the time it goes live ({at: epoch ms, note, v: the version it brings}); scripts/eta.mjs writes it.
   Every open page then shows a large countdown, timed by the server's clock (the Date header), so a wrong clock on a player's device does not matter.
   It goes away on its own when the page runs version v, or two minutes after the time. When the new build is live, the refresh banner above takes over. ===== */
let etaAt = 0,
  etaOff = 0,
  etaOn = false,
  etaTimer = 0,
  etaChk = 0,
  etaBeep = false,
  etaPolls = 0,
  etaEl = null,
  etaNote = '',
  etaV = '';
function etaClean(t) {
  return typeof t === 'string'
    ? t
        .replace(/[^\p{L}\p{N} ,.'!:-]/gu, '')
        .trim()
        .slice(0, 80)
    : '';
}
function vNewer(a, b) {
  const x = String(a)
      .split('.')
      .map(n => parseInt(n, 10) || 0),
    y = String(b)
      .split('.')
      .map(n => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  }
  return false;
}
function etaFmt(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000)),
    h = Math.floor(s / 3600),
    m = Math.floor((s % 3600) / 60),
    r = s % 60;
  return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(r).padStart(2, '0');
}
function etaNow() {
  return Date.now() + etaOff;
}
function etaHide() {
  etaOn = false;
  etaAt = 0;
  etaBeep = false;
  clearInterval(etaTimer);
  etaTimer = 0;
  const E = $('eta');
  if (E) E.classList.remove('on', 'soon');
}
function etaDraw() {
  const E = $('eta');
  if (!E || !etaOn) return;
  if (updOn) {
    etaHide();
    return;
  }
  const left = etaAt - etaNow();
  if (left < -120000) {
    etaHide();
    return;
  }
  if (!etaEl) {
    E.textContent = '';
    etaEl = { l: mkEl('span', 'el'), t: mkEl('span', 'et'), s: mkEl('small') };
    E.append(etaEl.l, etaEl.t, etaEl.s);
  }
  const adv = TS
    ? 'You are hosting a tournament. Refreshing ends it for everyone, so refresh after the last match.'
    : tnOn() && TN.st >= 1 && TN.st < 3
      ? 'Finish your match first. After you refresh, use the Rejoin button in the tournament lobby.'
      : '';
  const a = left > 0 ? 'New update in' : 'New update going live',
    b = left > 0 ? etaFmt(left) : 'Now',
    c =
      (left > 0
        ? etaNote || 'Keep playing. The game will tell you when to refresh.'
        : 'A refresh button appears here as soon as it is ready.') + (adv ? ' ' + adv : '');
  if (etaEl.l.textContent !== a) etaEl.l.textContent = a;
  if (etaEl.t.textContent !== b) etaEl.t.textContent = b;
  if (etaEl.s.textContent !== c) etaEl.s.textContent = c;
  E.classList.toggle('soon', left <= 60000);
  E.classList.add('on');
  if (left <= 60000 && !etaBeep) {
    etaBeep = true;
    try {
      SND.play('perk');
    } catch (e) {}
  }
  if (left <= 60000 && Date.now() - etaChk > 10000) {
    etaChk = Date.now();
    updCheck();
  }
}
async function etaPoll() {
  if (!LIVE || document.hidden || updOn) return;
  try {
    const r = await fetch('/eta.json?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) return;
    const d = Date.parse(r.headers.get('date') || '');
    etaOff = d ? d + 500 - Date.now() : 0;
    const j = await r.json();
    etaPolls++;
    const at = j && typeof j.at === 'number' && isFinite(j.at) ? j.at : 0,
      v = j && typeof j.v === 'string' && /^\d{1,3}(\.\d{1,3}){0,2}$/.test(j.v) ? j.v : '',
      left = at - etaNow();
    if (at > 0 && left < 86400000 && left > -120000 && (!v || vNewer(v, VER))) {
      const was = etaOn;
      etaAt = at;
      etaNote = etaClean(j.note);
      etaV = v;
      etaOn = true;
      if (left > 60000) etaBeep = false;
      etaDraw();
      if (!etaTimer) etaTimer = setInterval(etaDraw, 250);
      if (!was && etaPolls > 1) {
        try {
          SND.play('perk');
        } catch (e) {}
      }
    } else if (etaOn) etaHide();
  } catch (e) {}
}
if (LIVE) {
  setTimeout(etaPoll, 4000);
  setInterval(etaPoll, 30000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) etaPoll();
  });
  addEventListener('online', etaPoll);
}
/* killfeed: the rider who owns the cycle that died announces it, and everyone in the room shows it */
let myProf = '';
const KFC = [...PAL, 0xff7a18, 0xff2d95, 0xffd23f, 0xa56bff];
(async () => {
  try {
    const u = await claude.use('user');
    if (u) {
      const m = await u.me();
      myProf = m.name || '';
    }
  } catch (e) {}
})();
function feedName(c) {
  return c === P ? myName || myProf || (room ? 'Rider' : 'You') : c.kind === 'remote' ? c.nm || 'Rider' : c.name;
}
function feedPost(c, by) {
  const e = { v: feedName(c), vc: c.col, vp: c === P ? myPeer : c.peer || null, t: 'wall' };
  const vd = c === P ? PF : c.kind === 'remote' ? c.pf : '';
  if (vd) e.vd = vd;
  if (by && by !== 'w') {
    if (by === c) e.t = 'self';
    else {
      e.t = 'k';
      e.k = feedName(by);
      e.kc = by.col;
      e.kp = by === P ? myPeer : by.peer || null;
      const kd = by === P ? PF : by.kind === 'remote' ? by.pf : '';
      if (kd) e.kd = kd;
    }
  }
  if (room && !duel) room.emit('kf', e).catch(() => addFeed(e));
  else addFeed(e);
}
function addFeed(e) {
  if (!run || !e || typeof e !== 'object') return;
  const col = n => (KFC.includes(colMig(n)) ? hx(colMig(n)) : '#ffffff'),
    nm = s => clean(s) || 'Rider',
    f = $('kf'),
    r = mkEl('div', 'kfr');
  const mine = e.t === 'k' && e.kp && e.kp === myPeer,
    dead = e.vp && e.vp === myPeer;
  if (mine) r.classList.add('gold');
  else if (dead) r.classList.add('red');
  if (e.t === 'k') {
    const ki = pfIcon(e.kd);
    if (ki) r.append(ki);
    const a = mkEl('span', 'kfn', nm(e.k));
    a.style.color = col(e.kc);
    r.append(a, mkEl('span', 'kfi'));
  }
  const vi = pfIcon(e.vd);
  if (vi) r.append(vi);
  const v = mkEl('span', 'kfn', nm(e.v));
  v.style.color = col(e.vc);
  r.append(v);
  if (e.t !== 'k') r.append(mkEl('span', 'kfx', e.t === 'self' ? 'hit own wall' : 'crashed'));
  const mx = (innerWidth <= 640 && innerHeight >= innerWidth) || innerHeight <= 520 ? 3 : 5;
  while (f.children.length >= mx) f.removeChild(f.firstChild);
  f.append(r);
  fitCol();
  setTimeout(() => {
    r.classList.add('out');
    setTimeout(() => {
      if (r.parentNode) r.parentNode.removeChild(r);
    }, 450);
  }, 7000);
}
/* streak calls: everyone sees when a rider reaches a streak of 3, 5, 7, 8, 9, 10 and every kill after that (bots only from 5, so they do not fill the screen) */
function streakCall(c, s0, s1) {
  if (!run || duel || menuOpen || !(s1 > s0)) return;
  let m = 0;
  for (let v = s0 + 1; v <= s1; v++) if (v === 3 || v === 5 || v >= 7) m = v;
  if (!m || (c.kind === 'ai' && m < 5)) return;
  const el = $('sc'),
    me = c === P,
    nm = me ? 'You' : clean(c.kind === 'remote' ? c.nm : c.name) || 'Rider',
    sc = hx(STK_COL[Math.max(1, stkK(s1))]);
  const r = mkEl('div', 'scr' + (m >= 7 ? ' big' : '')),
    a = mkEl('b', 'scn', nm);
  r.style.setProperty('--sc', sc);
  a.style.color = KFC.includes(c.col) ? hx(c.col) : '#fff';
  r.append(a, (me ? ' are' : ' is') + ' on a ', mkEl('b', '', String(s1)), ' kill streak');
  while (el.children.length >= 2) el.removeChild(el.firstChild);
  el.append(r);
  setTimeout(() => {
    r.classList.add('out');
    setTimeout(() => {
      if (r.parentNode) r.parentNode.removeChild(r);
    }, 450);
  }, 3800);
}

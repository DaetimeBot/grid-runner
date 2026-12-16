/* leaderboard + free-for-all matches */
/* TN is the tournament state a queued rider reads from the host, even while riding the main arena. tnOn() is true only while this screen is inside a tournament match room. */
let WIN = 30;
let TN = null,
  TS = null,
  tnSeq = -1,
  tnHold = false,
  tnMiss = 0,
  tnHb = 0,
  tnPT = 0,
  lobTour = false,
  LB0 = null; /* tournament state, see tnRead() */
const tnOn = () => !!TN && lob.started;
let userCap = null,
  over = false,
  grace = 0;
const names = new Map();
(async () => {
  try {
    if (window.claude) userCap = await claude.use('user');
  } catch (e) {}
})();
function rows() {
  const r = [
    {
      n: myName ? myName + ' (you)' : 'You',
      k: P.score,
      peer: myPeer,
      me: 1,
      s: P.streak | 0,
      pf: PF,
      lv: PROG.lv,
      em: PROG.em | 0,
      ms: LIVE ? pingMs() : 0
    }
  ];
  for (const c of remotes.values())
    r.push({
      n: c.nm || 'Rider',
      k: c.kills | 0,
      peer: c.peer,
      s: c.streak | 0,
      pf: c.pf,
      by: c.by || c.peer,
      lv: c.lv || 1,
      em: c.em | 0,
      ms: c.pg | 0,
      fc: c.fc || '',
      rv: rvFor(c),
      ow: c.ow
    });
  AIs.forEach((c, bot) => {
    if (!c.off) r.push({ n: c.name, k: c.score | 0, ai: 1, bot, s: c.streak | 0 });
  });
  if (tnOn() && TN.st >= 1) return r.filter(x => !x.ai && tnIn(x.me ? myUid() : x.by)).sort((a, b) => b.k - a.k);
  return r.sort((a, b) => b.k - a.k);
}
function fillRows(el, rs, den = WIN) {
  el.textContent = '';
  const mutable = LIVE && el.id === 'lbr';
  if (mutable) {
    const hs = rs.filter(r => r.by);
    if (hs.length) {
      const all = hs.every(r => muted.has(r.by)),
        h = mkEl('button', 'lmb lma', all ? 'Unmute all' : 'Mute all');
      h.type = 'button';
      h.dataset.all = all ? '0' : '1';
      el.append(h);
    }
  }
  rs.forEach((r, i) => {
    const d = document.createElement('div');
    d.className = 'row' + (r.me ? ' me' : '') + (mutable && r.by && muted.has(r.by) ? ' mt' : '');
    const a = document.createElement('span'),
      b = document.createElement('span'),
      bar = document.createElement('i');
    a.append(i + 1 + '. ');
    const ic = pfIcon(r.pf);
    if (ic) a.append(ic);
    if (r.lv) a.append(lvBadge(r.lv));
    if (r.em !== undefined && !r.ai) a.append(embEl(r.em, 16, { tip: false })); /* 2.60: riders have emblems, bots do not */
    a.append(r.n + (r.ai ? ' (bot)' : ''));
    if (r.ow || (r.me && ownMe())) a.append(ownTag()); /* 2.73 */
    if (r.rv) {
      const t = mkEl('span', 'rvs' + (r.rv.w > r.rv.l ? ' up' : r.rv.w < r.rv.l ? ' dn' : ''), rvTxt(r.rv));
      t.title = 'Your record against ' + r.n;
      a.append(t);
    }
    b.textContent = r.k + ' / ' + den + (r.s >= 3 ? ' - streak ' + r.s : '');
    bar.style.width = Math.min(100, (r.k / den) * 100) + '%';
    const pe = LIVE && r.lv && !r.ai ? pingEl(r.ms | 0, !!r.me) : null;
    if (mutable && r.by) {
      const m = mkEl('button', 'lmb', muted.has(r.by) ? 'Unmute' : 'Mute');
      m.type = 'button';
      m.dataset.by = r.by;
      d.append(a);
      if (pe) d.append(pe);
      d.append(b);
      if (FR.on && r.fc && !frKnown(r.fc)) {
        const f = mkEl('button', 'lmb', '+ Friend');
        f.type = 'button';
        f.dataset.fc = r.fc;
        f.dataset.nm = r.n;
        f.title = 'Add ' + r.n + ' as a friend';
        d.append(f);
      }
      d.append(m, bar);
    } else {
      d.append(a);
      if (pe) d.append(pe);
      d.append(b, bar);
    }
    el.append(d);
  });
}
let lbT = 0;
function showLB(on) {
  $('lb').style.display = on ? 'block' : 'none';
  if (!on && LNED) LNED.close(); /* 2.64.2: the name editor in it */
  clearInterval(lbT);
  if (on) {
    fillRows($('lbr'), rows());
    lbT = setInterval(() => fillRows($('lbr'), rows()), 400);
  }
}
const toggleLB = () => showLB($('lb').style.display !== 'block');
function matchTarget(win) {
  if (duel || tnOn()) return;
  const changed = WIN !== win;
  WIN = win;
  const hud = document.querySelector('#kills small').firstChild,
    lb = $('lb').querySelector('p'),
    label = 'Derezzes, first to ' + win,
    note =
      'Free for all. First to ' +
      win +
      ' derezzes wins the match.' +
      (admNoBots() ? ' Bots off.' : '') +
      (admNoItems() ? ' Items off.' : '') +
      (LIVE ? " Mute silences a rider's chat and voice." : '');
  if (hud.textContent !== label) hud.textContent = label;
  if (lb.textContent !== note) lb.textContent = note;
  if (changed && $('lb').style.display === 'block') fillRows($('lbr'), rows());
}
/* mute buttons in the leaderboard (live site): act on pointer-down, because the rows are redrawn every 0.4 s and a slow click would miss */
if (LIVE) {
  $('lbr').addEventListener('pointerdown', e => {
    const b = e.target.closest && e.target.closest('button.lmb');
    if (!b) return;
    e.preventDefault();
    e.stopPropagation();
    if (b.dataset.fc) {
      frAddUI(b.dataset.fc, b.dataset.nm);
      fillRows($('lbr'), rows());
      return;
    }
    const all = b.dataset.all !== undefined,
      ids = all
        ? rows()
            .filter(r => r.by)
            .map(r => r.by)
        : [b.dataset.by],
      on = all ? b.dataset.all === '1' : !muted.has(b.dataset.by);
    for (const id of ids) {
      if (on) muted.add(id);
      else muted.delete(id);
    }
    saveMuted();
    fillRows($('lbr'), rows());
  });
}
$('lbr').before(pfLegend());
$('glr').before(pfLegend());
$('lbb').onclick = toggleLB;
$('lbx').onclick = () => showLB(false);
addEventListener('keydown', e => {
  if (!run || kCap || KM[nk(e.code)] !== 'LB' || e.metaKey || kTyping(e) || kPanel(e) || menuOpen) return;
  e.preventDefault();
  if (!duel && !e.repeat) showLB(true);
});
addEventListener('keyup', e => {
  if (!run || kCap || KM[nk(e.code)] !== 'LB' || kTyping(e)) return;
  e.preventDefault();
  showLB(false);
});
function checkWin() {
  if (duel || over || tnOn() || now < grace) return;
  /* While connected (including a short reconnect), only the relay can finish this public match. */
  if (LIVE && room && room === mainRoom && !lob.started && window.GR_NET && !['offline', 'removed', 'full', 'busy'].includes(GR_NET.state))
    return;
  const rs = rows(),
    w = rs[0];
  if (!w || w.k < WIN) return;
  /* Private matches decide locally. Flush the winning human or bot score
     even when the regular send interval has not elapsed before the break. */
  if (room && lob.started && room === lob.r) netSend(true);
  finishMatch(rs, WIN, 7000);
}
/* Late joins receive a snapshot from the active room. Normal pickups still
   arrive through presence, and never shorten an already known cooldown. */
function arenaBoxSync(r, m) {
  if (r !== room || m.peer !== 'srv' || !run || duel || tnOn() || over || admNoItems() || !Array.isArray(m.data)) return;
  for (const [id, ms] of m.data) {
    const b = BX[id];
    if (!b || !(ms > 0 && ms <= 10000)) continue;
    b.until = Math.max(b.gone ? b.until : 0, now + ms / 1000);
    b.gone = true;
  }
}
function arenaRestart(welcomed = false) {
  resetScores();
  itemReset();
  if (!lob.started) arenaLayout(LIVE && room === mainRoom ? mainRoom?.layout || 0 : (arenaLayoutId + 1) % 3);
  admRuleTick();
  grace = now + 3;
  invT = 0;
  /* Old paths must never span the new geometry, even if the previous bot host left. */
  for (const c of C) {
    clearTrail(c);
    c.wp.length = 0;
    c.tcs = undefined;
    c.net = null;
    c.alive = c.g.visible = false;
    c.inv = 0;
    c.t = 0;
  }
  if (welcomed && room?.peers) ingest({ peers: room.peers() });
  spawn(P, true);
  for (const c of AIs) if (isHost && !c.off) spawn(c, false);
}
/* The shim delivers each public result once. A reconnect can recover it during the break using the original connection. */
function arenaResult(m) {
  if (!LIVE || m.peer !== 'srv' || !run || duel || room !== mainRoom || lob.started || tnOn()) return;
  const d = m.data;
  if (over) return;
  if (!m.previous) {
    /* Joining a friend can start the ride while the new socket is still opening. */
    if (arenaLayoutId !== mainRoom.layout || m.hopped) arenaRestart(true);
    return;
  }
  if (!d.left) {
    /* Catch up after a longer outage without replaying the old podium over a new match. */
    if (d.peer === m.previous.id) {
      rewardMatch(m.previous.tok);
      rpAuto();
    }
    arenaRestart(true);
    return;
  }
  const rs = rows(),
    bot = d.bot >= 0,
    mine = !bot && m.previous.id === d.peer,
    index = rs.findIndex(x => (bot ? x.bot === d.bot : mine ? x.me : !x.me && x.peer === d.peer)),
    w = index < 0 ? {} : rs.splice(index, 1)[0];
  /* The final position may be missing or behind, and two riders can even have the same name. */
  if (!mine) w.n = bot ? AIN[d.bot] : d.nm;
  w.ai = bot;
  w.me = !!mine;
  w.k = d.score;
  rs.unshift(w);
  finishMatch(rs, d.win, d.left, mine ? m.previous.tok : null);
  if ('next' in d) admNotice(d.next);
}
function rewardMatch(tok) {
  xpAdd(XPV.round, 'match win');
  if (room === mainRoom && !lob.started) {
    gRW++;
    gDirty = true;
    rpOffer(tok);
  }
}
function finishMatch(rs, win, delay, tok) {
  $('nextRules')?.remove();
  const w = rs[0];
  over = true;
  showLB(false);
  if (admPub()) matchTarget(win); /* A reconnect may have received the next rules before this result. */
  SND.play(w.me ? 'win' : 'lose');
  if (w.me) rewardMatch(tok);
  $('wb').textContent = '';
  $('wt').textContent = w.me ? 'You win the match' : w.n + ' wins the match';
  fillRows($('wr'), rs, win);
  $('win').style.display = 'block';
  fbAsk(); /* 2.40: now and then, how did that ride feel? */
  winT = setTimeout(() => {
    $('nextRules')?.remove();
    rpAuto();
    over = false;
    arenaRestart();
    $('win').style.display = 'none';
    say('New match');
  }, delay);
}
function resetScores() {
  P.score = 0;
  P.streak = 0;
  shield = false;
  for (const c of remotes.values()) c.kills = c.streak = 0;
  AIs.forEach(c => {
    c.score = 0;
    c.streak = 0;
    c.sh = false;
    c.stun = 0;
  });
  $('k').textContent = 0;
}
/* rider profile: name and color, saved in this browser and shown to other riders */
function sv(k, v) {
  try {
    localStorage.setItem(k, v);
  } catch (e) {}
}
function ld(k) {
  try {
    return localStorage.getItem(k);
  } catch (e) {
    return null;
  }
}
function recolor(c, col) {
  c.col = col;
  c.g.traverse(o => {
    if (!o.isSprite && o.material && o.material.color && !o.userData.fx && o.material.color.getHex() !== 0x050b12)
      o.material.color.setHex(col);
  });
  c.tm.material.color.setHex(c.sty ? 0xffffff : col);
  if (c.sty) restyle(c);
}
myName = clean(ld('gr-name'));
{
  const sc = colMig(ld('gr-col'));
  if (PAL.includes(sc)) myCol = sc;
}
recolor(P, myCol);
function syncProf() {
  const av = $('mav');
  if (av) {
    const h = '#' + (myCol >>> 0).toString(16).padStart(6, '0');
    av.style.background = h;
    av.style.boxShadow = '0 0 14px ' + h + '99';
  }
  document.querySelectorAll('.lnn').forEach(e => (e.textContent = myName || 'Rider'));
  document.querySelectorAll('.prof').forEach(w => {
    const i = w.querySelector('input');
    if (document.activeElement !== i) i.value = myName;
    w.querySelectorAll('button').forEach(b => b.classList.toggle('on', +b.dataset.c === myCol));
  });
  if (typeof mnFit === 'function') mnFit();
}
function profileUI() {
  const w = document.createElement('div');
  w.className = 'prof ui';
  const inp = document.createElement('input');
  inp.maxLength = 16;
  inp.placeholder = 'Rider name';
  inp.setAttribute('aria-label', 'Rider name');
  inp.value = myName;
  inp.addEventListener('input', () => {
    myName = clean(inp.value);
    sv('gr-name', myName);
    gDirty = true;
    if (lob.r) lob.r.presence({ nm: myName }).catch(() => {});
  });
  inp.addEventListener('blur', () => gSync(true));
  inp.addEventListener('change', () => gSync(true));
  inp.addEventListener('keydown', e => e.stopPropagation());
  inp.addEventListener('keyup', e => e.stopPropagation());
  const h = document.createElement('small');
  h.textContent = LIVE
    ? 'Other riders see this name. Your name is an account: kills, best ride and level are saved for each name. Typing a new name makes a new account. Pick your color in the Garage.'
    : 'Other riders see this name. Pick your color in the Garage.';
  w.append(inp, h);
  return w;
}
$('mrow').insertBefore(profileUI(), $('mpen'));
/* 2.71.3: the name on the menu card gets smaller to fit (down to 13 px) before it is cut short with "...". On a computer the card is
   narrow, and even a starting name like Rider7897 lost its last letters ("Rider7..."). */
function mnFit() {
  profileBike();
  const i = $('mrow').querySelector('.prof input');
  if (!i || !i.clientWidth) return;
  i.style.fontSize = '';
  const cs = getComputedStyle(i),
    room = i.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 2,
    t = i.value || i.placeholder,
    g = mnFit.g || (mnFit.g = document.createElement('canvas').getContext('2d'));
  let f = parseFloat(cs.fontSize);
  for (; f > 13; f--) {
    g.font = cs.fontWeight + ' ' + f + 'px ' + cs.fontFamily;
    if (g.measureText(t).width <= room) break;
  }
  i.style.fontSize = f + 'px';
}
addEventListener('resize', mnFit);
$('mrow').querySelector('.prof input').addEventListener('input', mnFit);
try {
  document.fonts.ready.then(mnFit);
} catch (e) {}
/* The name editor (2.64.1, the leaderboard's in 2.64.2): a box with the name, a short note, Save and Cancel, opened by a button. One sits under
   the name on the menu card (the pencil, #ned) and one in the Leaderboard panel (Change, #lned). Before, the name itself was a text box whose
   note squeezed in beside the color square on PC and ran under the pencil on phones, and in the Leaderboard every letter typed went to the
   other riders straight away. Save (or Enter) changes the name the way typing it did (a new name goes through the account screen); Cancel
   or Esc keeps the old one and goes back to the button. */
function nedMake(id, pen, place) {
  const w = mkEl('div', 'ned ui'),
    l = mkEl('label', '', 'Rider name'),
    i = mkEl('input'),
    e = mkEl('p', 'nee'),
    bs = mkEl('div', 'neb');
  w.id = id;
  w.hidden = true;
  w.setAttribute('role', 'group');
  w.setAttribute('aria-label', 'Change rider name');
  i.id = id + 'i';
  l.htmlFor = i.id;
  i.maxLength = 16;
  i.autocomplete = 'off';
  i.spellcheck = false;
  i.setAttribute('autocapitalize', 'off');
  i.setAttribute('enterkeyhint', 'done');
  e.setAttribute('role', 'alert');
  const E = {
    w,
    i,
    open() {
      if (!w.hidden) return i.focus();
      if (place) place(w);
      w.hidden = false;
      i.value = myName;
      e.textContent = '';
      pen.setAttribute('aria-expanded', 'true');
      i.focus({ preventScroll: true });
      i.select();
      try {
        w.scrollIntoView({ block: 'nearest' }); /* Save and Cancel too, in a short panel that scrolls (a phone on its side) */
      } catch (x) {}
    },
    close(back) {
      if (w.hidden) return;
      w.hidden = true;
      pen.setAttribute('aria-expanded', 'false');
      if (back)
        try {
          pen.focus({ preventScroll: true });
        } catch (x) {}
    },
    save() {
      const raw = i.value.trim(),
        v = clean(raw);
      if (!v) {
        e.textContent = raw ? 'That name cannot be used. Use letters and numbers.' : 'Type a name.';
        i.focus();
        return;
      }
      E.close(true);
      if (v === myName) return;
      myName = v;
      sv('gr-name', myName);
      gDirty = true;
      if (lob.r) lob.r.presence({ nm: myName }).catch(() => {});
      syncProf();
      gSync(true);
    }
  };
  i.addEventListener('keydown', x => {
    if (x.key === 'Enter') {
      x.preventDefault();
      E.save();
    } else if (x.key === 'Escape') {
      x.preventDefault();
      E.close(true);
    }
    x.stopPropagation();
  });
  i.addEventListener('keyup', x => x.stopPropagation());
  i.addEventListener('input', () => {
    e.textContent = '';
  });
  bs.append(
    btn('Save', E.save, 'lbtn go'),
    btn('Cancel', () => E.close(true), 'lbtn')
  );
  w.append(
    l,
    i,
    mkEl(
      'p',
      'neh',
      LIVE
        ? 'Other riders see this name. Each name is its own account with its own level and records, so a new name starts a new account.'
        : 'Other riders see this name.'
    ),
    e,
    bs
  );
  pen.setAttribute('aria-controls', id);
  pen.setAttribute('aria-expanded', 'false');
  pen.addEventListener('click', () => (w.hidden ? E.open() : E.close(true)));
  return E;
}
/* the menu card: the pencil, and a tap on the name; the editor goes right under the name (the level lines are put after the name row later) */
const NED = nedMake('ned', $('mpen'), w => $('mrow').after(w));
{
  const row = $('mrow').querySelector('.prof input');
  row.readOnly = true;
  row.tabIndex = -1;
  row.addEventListener('click', () => NED.open());
  $('mrow').after(NED.w);
}
/* the Leaderboard panel (2.64.2): "Your name" with a Change button above Close; the editor opens under it. var: showLB() can run before this line. */
var LNED = null;
{
  const r = mkEl('div', 'lnm'),
    b = mkEl('button', 'lbtn lnp');
  b.type = 'button';
  b.innerHTML =
    '<svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 19l1-4 9-9 3 3-9 9z"/></svg><span>Change</span>';
  b.setAttribute('aria-label', 'Change rider name');
  r.append(mkEl('span', 'lnl', 'Your name'), mkEl('b', 'lnn'), b);
  LNED = nedMake('lned', b);
  $('lb').insertBefore(r, $('lbx'));
  $('lb').insertBefore(LNED.w, $('lbx'));
}
syncProf();
/* killstreak perks: reset on death */
P.streak = 0;
AIs.forEach(c => (c.streak = 0));
let shield = false,
  shieldT = 0,
  invT = 0,
  hudS = '';
/* shieldT: when an item Shield runs out (0 = the streak shield, which stays until it blocks a hit) */ let itm = 0,
  itmPend = 0,
  dzIt = 0 /* 2.77: the item that is about to derez someone (itDz sets it, kill reads and clears it) */,
  itmRoll = 0,
  turboT = 0,
  phaseT = 0,
  bxSeq = 0,
  bxId = 0,
  mnSeq = 0,
  puSeq = 0,
  pux = 0,
  puz = 0,
  lzSeq = 0,
  lzx = 0,
  lzz = 0,
  lza = 0,
  wiSeq = 0,
  szx = 0,
  szz = 0,
  szT = 0,
  inZ = 0,
  hudI = '',
  bxPx = 0,
  bxPz = 0;
P.mines = [];
P.stun = 0;
const KBOOST = 0.4; /* every derez refills this share of the boost bar, for riders and bots alike */
function boostFlash() {
  const b = $('bar');
  if (!b) return;
  b.classList.remove('bk');
  void b.offsetWidth;
  b.classList.add('bk');
}
const PERKS = { 3: 'Longer boost', 5: 'Faster boost recharge', 8: 'Faster cruising speed', 12: 'Shield, blocks one light-wall hit' };
function streakLeader() {
  let b = null;
  for (const c of C) if (c !== P && c.alive && (c.streak | 0) >= 3 && (!b || c.streak > b.streak)) b = c;
  return b && P.streak >= b.streak ? null : b;
}
let pkKey = '',
  pkT = 0;
function banner(t, ms) {
  $('hint').style.opacity = 0;
  const b = $('pk');
  b.textContent = t;
  pkAt(b);
  b.style.opacity = 1;
  clearTimeout(pkT);
  pkT = setTimeout(() => {
    b.style.opacity = 0;
  }, ms || 2600);
}
/* 2.71.4: on the menu a banner sits on the news card's dots, between the news and the ride cards (at the top it covered the news card on
   a computer and your rider card on a phone, as "Exclusive unlocked" did on a first visit). With the dots not on screen (scrolled
   away, or a single news card), at the bottom: over the key hints, and on phones just above the tab bar. */
function pkAt(b) {
  const n = document.body.classList.contains('inmenu') && document.querySelector('#mfeed .fnav'),
    r = n && n.getBoundingClientRect(),
    at = !!(r && r.height && r.top >= 0 && r.bottom <= innerHeight - 90);
  b.classList.toggle('at', at);
  if (!at) return;
  const w = b.offsetWidth / 2 + 8;
  b.style.setProperty('--pky', Math.round(r.top + r.height / 2 - b.offsetHeight / 2) + 'px');
  b.style.setProperty('--pkx', Math.round(Math.min(innerWidth - w, Math.max(w, r.left + r.width / 2))) + 'px');
}
function perkBanner(t) {
  SND.play('perk', { dly: 0.32 });
  banner('Perk unlocked: ' + t);
}
function perksPanel() {
  const el = $('perks');
  if (!run || duel) {
    if (el.style.display !== 'none') el.style.display = 'none';
    return;
  }
  const s = P.streak | 0,
    key = s + ':' + (shield ? 1 : 0);
  if (key === pkKey && el.style.display === 'flex') return;
  pkKey = key;
  el.style.display = 'flex';
  el.textContent = '';
  const PKL = [
    [3, 'Longer boost'],
    [5, 'Faster recharge'],
    [8, 'Cruise speed'],
    [12, 'Shield']
  ];
  if (IS_MOBILE) {
    const nx = PKL.find(p => s < p[0]),
      d = mkEl('div', 'pkc' + (nx ? '' : ' on'));
    d.append(mkEl('span', '', nx ? nx[1] : 'Shield'), mkEl('small', '', nx ? nx[0] - s + ' to go' : shield ? 'ready' : 'used'));
    el.append(d);
    return;
  }
  /* 2.66.3: PC shows the perks you have and the next one to earn (all four were always on screen), with the kills still to go */
  let nx = false;
  PKL.forEach(([n, t]) => {
    const on = s >= n;
    if (!on && nx) return;
    if (!on) nx = true;
    const d = mkEl('div', 'pkc' + (on ? ' on' : '')),
      b = mkEl(
        'small',
        '',
        on ? (n === 12 ? (shield ? 'ready' : 'used') : 'active') : n - s + (n - s === 1 ? ' kill to go' : ' kills to go')
      );
    d.append(mkEl('span', '', t), b);
    el.append(d);
  });
}
function hudStreak() {
  hvSet();
  perksPanel();
  if (shield && shieldT && now >= shieldT) {
    shield = false;
    shieldT = 0;
    say('Your shield ran out');
    SND.play('tick');
  }
  const s = P.streak | 0,
    n = [3, 5, 8, 12].filter(v => s >= v).length,
    /* 2.66.6: the time left can come out a hair over 8 (floating point), which showed "Shield 9s" for a frame */
    sl = shield && shieldT ? Math.max(1, Math.min(SHIELD_S, Math.ceil(shieldT - now - 1e-6))) : 0,
    t = s
      ? 'Streak ' +
        s +
        (n ? ' - ' + n + (n === 1 ? ' perk' : ' perks') : '') +
        (shield ? (sl ? ', shield ' + sl + 's' : ', shield ready') : '')
      : sl
        ? 'Shield ' + sl + 's'
        : '';
  if (t !== hudS) {
    hudS = t;
    $('stk').textContent = t;
  }
}
function addKill(name, human) {
  if (duel) return;
  P.streak++;
  try {
    SET.vib && navigator.vibrate && navigator.vibrate(18);
  } catch (e) {}
  padRumble(90, 0.2, 0.7); /* 2.65: and gives a short buzz for each derez of yours */
  gKills++;
  gDirty = true;
  const s = P.streak;
  if (human) svcAdd('hk', 1);
  svcAdd('bs', s, true);
  streakCall(P, s - 1, s);
  chAdd('streak', s, true);
  if (s >= 15) exGrant('streak15');
  xpAdd((human ? XPV.human : XPV.bot) + Math.min(XPV.sMax, (s - 1) * XPV.s), human ? 'derez' : 'bot');
  P.e = Math.min(1, P.e + KBOOST);
  boostFlash();
  if (s >= 12 && (s - 12) % 6 === 0) {
    shield = true;
    shieldT = 0;
  }
  const pk = PERKS[s] || (s > 12 && (s - 12) % 6 === 0 ? 'Shield ready' : null);
  /* 2.64.3: multi-kill medals count on the real clock, and only while you ride with the game on screen. They used the game clock (now),
     which stops while the page is in the background or paused, so derezzes that came in then (bots hitting the wall you left behind)
     all landed at one moment and were called out as Double Kill, Triple Kill, Overkill out of nowhere. Those derezzes still count. */
  const rt = performance.now() / 1000,
    onRide = run && !paused && !menuOpen && P.alive && !document.hidden;
  if (onRide) {
    mkN = rt - mkT <= 4.5 ? mkN + 1 : 1;
    mkT = rt;
  } else mkN = 0;
  const md = onRide && mkN >= 2 ? MEDAL[Math.min(mkN, 6)] : '';
  say(pk ? 'Streak ' + s + ': ' + pk : 'Derezzed ' + name + ' - streak ' + s + ', boost +' + Math.round(KBOOST * 100) + '%');
  if (pk) perkBanner(pk);
  $('k').textContent = P.score;
  hudStreak();
  hvPulse();
  if (md) {
    SND.play('medal', { n: Math.min(mkN, 6) });
    showMedal(md);
  } else SND.play('ding');
  if (human) {
    const v = [...remotes.values()].find(r => (r.nm || 'Rider') === name);
    if (v && v.p) shock(v.p, STK_COL[Math.max(1, stkK(s))], 16 + Math.min(s, 12) * 2);
  }
}

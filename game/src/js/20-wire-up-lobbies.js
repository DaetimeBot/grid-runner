/* ===== wire up ===== */
$('prgm').onclick = () => prgShow(true, 'home');
$('garm').onclick = () => garShow(true);
if (FR.on) $('frm').onclick = () => frShow(true);
else $('frm').style.display = 'none';
$('mprivate').onclick = openFriendMatch;
{
  const desktop = matchMedia('(min-width: 861px) and (min-height: 521px)');
  const place = () => $(desktop.matches ? 'modeHead' : 'rideActions').append($('mprivate'));
  place();
  desktop.addEventListener('change', place);
}
$('ver').textContent = "What's new · v" + VER;
$('ver').title = verText();
$('ver').onclick = () => wnShow(true);
{
  const pc = mkEl('button', '');
  pc.id = 'plv';
  pc.type = 'button';
  pc.setAttribute('aria-label', 'Open progress and rewards');
  pc.onclick = () => prgShow(true, 'home');
  $('mrow').after(pc);
}
addEventListener(
  'keydown',
  e => {
    if (e.code !== 'Escape') return;
    if (!kCap && menuBack()) {
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    if (GAR.on) {
      e.preventDefault();
      e.stopImmediatePropagation();
      garShow(false);
      return;
    }
    const cl = {
      adp: () => admShow(false),
      itg: () => itgShow(false) /* 2.77: the Item guide can sit over the pause menu, so it closes first */,
      pfd: () => pfHide() /* 2.48: the profile card sits above the leaderboard, so it closes first */,
      evp: () => evClose(),
      dmn: () => dmnShow(false),

      wn: () => wnShow(false),
      prg: () => prgShow(false),
      frd: () => frShow(false),
      dci: () => dcShow(false),
      rwd: () => rwdShow(null),
      lobby: () => lobHide(),
      glb: () => showG(false),
      lb: () => showLB(false)
    };
    for (const id in cl) {
      if ($(id) && $(id).style.display === 'block') {
        e.preventDefault();
        e.stopImmediatePropagation();
        cl[id]();
        return;
      }
    }
  },
  true
);
/* the tournament and private match screen: hidden, not left (the rider stays in a lobby they joined; Leave does that) */
function lobHide() {
  lobJoin = null;
  $('lobby').style.display = 'none';
  if (!lob.r) lobTour = false;
}
/* panels: tap or click outside to close, and a corner x (2.19.1). Settings has its own Done button in its header. 2.56.1: also the Discord
   box, the Rewards earned box and the tournament screen, which used to stay open under whatever was opened next. */
const PNL = {
    lb: () => showLB(false),
    glb: () => showG(false),
    stg: () => showSet(false),
    prg: () => prgShow(false),
    frd: () => frShow(false),
    dci: () => dcShow(false),
    rwd: () => rwdShow(null),
    lobby: () => lobHide(),
    wn: () => wnShow(false),

    evp: () => evClose(),
    itg: () => itgShow(false),
    pfd: () => pfHide() /* 2.48: last, so a tap outside the profile card closes the card before the leaderboard under it */
  },
  PNL_KEEP = '#acg,#upd,#tnp,#win,#chf,#qc,#dmn';
let pnlDn = null;
const pnlOpen = () =>
  Object.keys(PNL).filter(id => {
    const e = $(id);
    return e && getComputedStyle(e).display !== 'none';
  });
const pnlIn = (ids, t) => ids.filter(id => $(id).contains(t));
addEventListener(
  'pointerdown',
  e => {
    const o = pnlOpen();
    pnlDn =
      o.length && e.target instanceof Element
        ? { o, inn: pnlIn(o, e.target).length > 0 || !!e.target.closest(PNL_KEEP), t: e.timeStamp }
        : null;
  },
  true
);
addEventListener(
  'click',
  e => {
    const d = pnlDn;
    pnlDn = null;
    if (!d || d.inn || e.timeStamp - d.t > 2500) return;
    const t = e.target;
    if (!(t instanceof Element) || !t.isConnected || t.closest(PNL_KEEP)) return;
    const o = pnlOpen().filter(id => d.o.includes(id));
    if (!o.length || pnlIn(o, t).length) return;
    const top = o[o.length - 1];
    /* 2.65.1: the Level Rush box can open by itself while the rider is reaching for Play: a click outside it then closes it and still
       does what was clicked (it used to only close the box, so Play needed a second click) */
    if (top === 'evp' && $('evp').dataset.auto) return PNL.evp();
    /* 2.66.7: so can Rewards earned, which only ever opens by itself when a ride ends: a click outside it (Play, most often) closes it
       and still does what was clicked (since 2.56.1 Play needed a second click after every ride that earned something) */
    if (top === 'rwd') return PNL.rwd();
    e.preventDefault();
    e.stopPropagation();
    if (!menuBack(top)) PNL[top]();
  },
  true
);
function pnlX(id) {
  const el = $(id);
  if (!el || id === 'stg') return;
  const add = () => {
    if (el.firstElementChild && el.firstElementChild.classList.contains('pnxw')) return;
    const w = mkEl('div', 'pnxw'),
      b = mkEl('button', 'pnx');
    b.type = 'button';
    b.setAttribute('aria-label', 'Close');
    b.title = 'Close';
    b.innerHTML =
      '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13"/></svg>';
    b.onclick = e => {
      e.stopPropagation();
      if (!menuBack(id)) PNL[id]();
    };
    w.append(b);
    el.prepend(w);
  };
  add();
  new MutationObserver(add).observe(el, { childList: true });
}
['lb', 'glb', 'prg', 'frd', 'wn', 'dci', 'rwd', 'lobby', 'itg'].forEach(pnlX);
/* tap or click outside an open panel (patch notes, update box, progress, friends) closes it; that click is swallowed so it cannot also press a menu button underneath */
addEventListener(
  'pointerdown',
  e => {
    const t = e.target;
    if (!t || !t.closest || t.closest('#ver,#prgm,#frm,#plv')) return;
    const open = [
      ['dmn', () => dmnShow(false)],

      ['wn', () => wnShow(false)],
      ['prg', () => prgShow(false)],
      ['frd', () => frShow(false)]
    ].filter(o => $(o[0]).style.display === 'block');
    if (!open.length || open.some(o => t.closest('#' + o[0]))) return;
    for (const o of open) if (!menuBack(o[0])) o[1]();
    const sw = ev => {
        ev.stopPropagation();
        ev.preventDefault();
        removeEventListener('click', sw, true);
        clearTimeout(tm);
      },
      tm = setTimeout(() => removeEventListener('click', sw, true), 500);
    addEventListener('click', sw, true);
  },
  true
);
if (!LIVE) progLocalInit();
progUI();
frBadge();
applyPing();
setInterval(pingUI, 1000);
if (FR.on) {
  setInterval(() => {
    if (!document.hidden && Date.now() - FR.last >= (run ? 30000 : 15000) - 600) frSync();
  }, 5000);
  setTimeout(frSync, 1500);
  addEventListener('visibilitychange', () => {
    if (document.hidden) frSync(true);
  });
  addEventListener('pagehide', () => frSync(true));
}
/* The version badge stays marked until the rider opens the notes. The live refresh alert is separate. */
if (ld('gr-ver') !== VER) sv('gr-ver', VER);
$('ver').classList.toggle('nw', ld('gr-notes') !== VER);
/* friends + private lobbies: a lobby is a named room; the host's start signal begins the match for everyone in it */
const ALPH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789',
  CODE_RE = /^[A-HJ-NP-Z2-9]{4,8}$/;
const lobNew = () => ({ r: null, code: null, rd: 0, members: [], started: false, unsubs: [], inv: new Set(), sending: new Set() });
let lob = lobNew(),
  lobJoin = null,
  friends = [],
  fDoc = null,
  rootRoom = null,
  lobMsgT = '',
  invTm = 0,
  lastInv = null,
  ft = 0,
  mt2 = 0,
  onKey = '';
function genCode() {
  let s = '';
  for (let i = 0; i < 5; i++) s += ALPH[Math.floor(Math.random() * ALPH.length)];
  return s;
}
function mkEl(tag, cls, txt) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (txt != null) e.textContent = txt;
  return e;
}
function btn(txt, fn, cls) {
  const b = mkEl('button', cls || 'lbtn', txt);
  b.type = 'button';
  b.onclick = fn;
  return b;
}
function nmOf(id) {
  return names.get(id) || 'Rider';
}
function need(ids) {
  const m = ids.filter(i => i && !names.has(i));
  if (!m.length || !userCap || !userCap.profiles) return;
  m.forEach(i => names.set(i, ''));
  userCap
    .profiles(m)
    .then(ps => {
      m.forEach(i => names.set(i, (ps[i] && ps[i].name) || 'Rider'));
      renderLobby();
      if (lastInv && $('inv').style.display === 'flex') showInvite(lastInv.c, lastInv.f);
    })
    .catch(() => m.forEach(i => names.set(i, 'Rider')));
}
function lobMsg(t) {
  lobMsgT = t;
  renderLobby();
  clearTimeout(mt2);
  mt2 = setTimeout(() => {
    lobMsgT = '';
    renderLobby();
  }, 4000);
}
function cleanCfg(a) {
  return Array.isArray(a) && a.length >= 2 ? [Math.max(0, Math.min(4, a[0] | 0)), Math.max(0, Math.min(2, a[1] | 0))] : null;
}
function lobCfg() {
  const hm = lob.members.find(p => p.peer === lobHost());
  return cleanCfg(hm && hm.presence && hm.presence.cfg) || [0, 1];
}
function seg(label, opts, cur, fn) {
  const w = mkEl('div', 'tabs');
  w.setAttribute('role', 'group');
  w.setAttribute('aria-label', label);
  opts.forEach(([t, v]) => {
    const b = mkEl('button', v === cur ? 'on' : '', t);
    b.type = 'button';
    b.setAttribute('aria-pressed', v === cur);
    b.onclick = () => fn(v);
    w.append(b);
  });
  return w;
}
/* 2.42: a tournament can change hands (tnTakeover): among riders flagged as host, the highest tournament generation (tn[4]) wins, then the lowest peer id */
const lobEp = p => (p && p.presence && Array.isArray(p.presence.tn) ? p.presence.tn[4] | 0 : 0);
function lobHost() {
  const ms = lob.members,
    hs = ms.filter(p => p.presence && p.presence.hs);
  if (hs.length) return hs.sort((a, b) => lobEp(b) - lobEp(a) || (a.peer < b.peer ? -1 : 1))[0].peer;
  return ms.map(p => p.peer).sort()[0] || null;
}
function saveFriends() {
  clearTimeout(ft);
  ft = setTimeout(() => {
    if (fDoc) fDoc.set({ ids: friends.slice(0, 100) }).catch(() => {});
  }, 600);
}
function addFriend(id) {
  if (!id || friends.includes(id)) return;
  friends.push(id);
  saveFriends();
  renderLobby();
}
function removeFriend(id) {
  friends = friends.filter(x => x !== id);
  saveFriends();
  renderLobby();
}
function invite(ids) {
  ids = ids.filter(Boolean).slice(0, 20);
  if (!rootRoom || !lob.code || !ids.length) return;
  rootRoom
    .emit('invite', { to: ids, c: lob.code })
    .then(() => {
      ids.forEach(i => lob.inv.add(i));
      lobMsg('Invite sent to ' + (ids.length === 1 ? nmOf(ids[0]) : ids.length + ' friends'));
    })
    .catch(() => lobMsg('Could not send the invite. Contributor access is needed.'));
}
function derezH(m) {
  const d = m.data;
  if (d && d.to === myPeer && !m.isMe) {
    P.score++;
    addKill(clean(d.n) || 'a rider', derezHuman(m.peer, d.n));
    rvWon(m.peer, d.n);
  }
}
function beginLobbyGame(g) {
  if (!lob.r || lob.started) return;
  tcdStop();
  if (run) toMenu(true);
  /* riding the main arena or a duel: leave it first */ lob.started = true;
  room = lob.r;
  const cf = cleanCfg(g) || lobCfg();
  aiM = (1 << cf[0]) - 1;
  aiSeen = false;
  annGrace = performance.now() + 5000; /* everyone starts at once: no join banners for the riders already in this match */
  AIs.forEach((c, i) => {
    if (i < cf[0]) c.off = false;
    else {
      c.off = true;
      c.alive = false;
      c.g.visible = false;
      clearTrail(c);
    }
  });
  dname = ['easy', 'normal', 'hard'][cf[1]];
  D = DIFFS[dname];
  lob.r.presence({ pl: 1 }).catch(() => {});
  lob.unsubs.push(lob.r.onPeers(ingest));
  try {
    ingest({ peers: lob.r.peers() });
  } catch (e) {}
  $('lobby').style.display = 'none';
  $('inv').style.display = 'none';
  $('go').onclick();
  tourSync();
}
function startMatch(sec) {
  lob.r
    .emit('go', { c: lob.code, g: lobCfg(), s: typeof sec === 'number' ? sec | 0 : 0 })
    .catch(() => lobMsg('Only contributors can start a private match.'));
}
async function enterLobby(code, host, tour, fromInvite = false, fromFriend = false) {
  code = String(code || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8);
  if (!CODE_RE.test(code)) {
    lobMsg('Enter a match code like K7M2Q.');
    return;
  }
  if (!rootRoom) {
    lobMsg('Private matches need the live room feature, which is not available here.');
    return;
  }
  /* Return is a view change, never a second connection. A delayed invitation
     or scheduled callback cannot replace a lobby the rider has already joined. */
  if (lob.r) {
    if (lob.code !== code) lobMsg('Leave your current lobby before joining another.');
    else renderLobby();
    return;
  }
  if (lobJoin || ((fromInvite || fromFriend) && run)) return;
  const attempt = (lobJoin = {}),
    rider = PRO.cur;
  try {
    const nr = await rootRoom.join('lb-' + code.toLowerCase());
    if (lobJoin !== attempt || lob.r || PRO.cur !== rider) {
      await nr.leave();
      return;
    }
    /* An old invitation must not create a new empty lobby or replace a match the
       rider entered while the handshake was in flight. Manual codes keep their old behavior. */
    if (fromInvite || fromFriend) {
      if (run || $('lobby').style.display !== 'block') {
        await nr.leave();
        return;
      }
      if (!nr.peers().some(p => !p.isMe && (fromFriend ? p.presence?.pl : p.presence?.hs && !p.presence.tn && !p.presence.pl))) {
        lobMsg(fromFriend ? 'Your friend’s match has ended.' : 'This invite has ended. Ask your friend for a new one.');
        await nr.leave();
        return;
      }
    }
    lob = lobNew();
    lob.r = nr;
    lob.code = code;
    lobMsgT = '';
    nr.presence({
      nm: myName,
      col: myCol,
      hs: host ? 1 : 0,
      rd: 0,
      pl: 0,
      cfg: [0, 1],
      pf: PF,
      gu: acGuestNow() ? 1 : 0,
      nd: dlMissing() ? 1 : 0
    }).catch(() => {});
    lob.unsubs = [
      nr.on('roomClosed', () => {
        if (lob.r !== nr) return;
        if (run && lob.started) toMenu();
        else leaveLobby();
        lobMsg('Disconnected from the lobby. Use its code to rejoin.');
      }),
      nr.onPeers(ch => {
        if (lob.r !== nr) return;
        lob.members = ch.peers.filter(p => p.kind === 'viewer');
        if (!lobReconnecting()) tourSync();
        renderLobby();
      }),
      nr.on('go', m => {
        const d = m.data;
        if (d && d.c === lob.code && m.peer === lobHost()) {
          if ((d.s | 0) > 0) tnCount(d.s, d.g);
          else beginLobbyGame(d.g);
        }
      }),
      nr.on('boxes', m => arenaBoxSync(nr, m)),
      nr.on('derez', m => {
        if (room === nr) derezH(m);
      }),
      nr.on('kf', m => {
        if (room === nr) addFeed(m.data);
      }),
      nr.on('chat', m => {
        if (room === nr) recvChat(m);
      })
    ];
    if (host && tour) tnNew();
    renderLobby();
  } catch (e) {
    if (lobJoin === attempt) lobMsg('Could not open that match. Try again.');
  } finally {
    if (lobJoin === attempt) lobJoin = null;
  }
}
async function leaveLobby() {
  lobJoin = null;
  if (!lob.r) return;
  tcdStop();
  crLeft();
  lob.unsubs.forEach(f => {
    try {
      f();
    } catch (e) {}
  });
  const r = lob.r;
  lob = lobNew();
  tnReset();
  lobEntrySync();
  try {
    await r.leave();
  } catch (e) {}
  renderLobby();
}
function onlineIds() {
  if (!rootRoom) return [];
  const s = new Set();
  for (const p of rootRoom.peers()) if (p.kind === 'viewer' && !p.isMe && p.by) s.add(p.by);
  return [...s];
}
function lobReconnecting() {
  return !!(LIVE && lob.r && lob.r.open && !lob.r.open());
}
function lobEntryLabel() {
  if (!lob.r || !lob.code) return 'Private match';
  if (TN || TS) return 'Return to tournament';
  return lobReconnecting() ? 'Reconnecting…' : 'Return to lobby';
}
/* Keep the button and its SVG in place so a peer refresh cannot steal focus. */
let lobEntryState = '';
function lobEntrySync() {
  const label = lobEntryLabel(),
    state = (lob.code || '') + '/' + label;
  if (state === lobEntryState) return;
  lobEntryState = state;
  const shortcut = $('mprivate');
  shortcut.hidden = !lob.r || !lob.code || !!TN || !!TS;
  if (!shortcut.hidden) shortcut.lastChild.textContent = label;
  else if (document.activeElement === shortcut) $('go').focus({ preventScroll: true });
  const play = $('frd').querySelector('.frplay');
  if (play) {
    play.textContent = label;
    $('frsend').textContent = frHosting() ? 'Hosting match ' + lob.code + ' · Invite an online friend.' : '';
    frList();
  }
  if (ovOn()) alRender();
}
function openFriendMatch(restoring) {
  if (restoring !== true) menuVisit('lobby');
  frShow(false);
  prgShow(false);
  showSet(false);
  if (!lob.r) {
    lobTour = false;
    lobMsgT = '';
  }
  $('lobby').style.display = 'block';
  renderLobby();
  $('lobby').scrollTop = 0;
}
function renderLobby() {
  lobEntrySync();
  tqUi();
  const L = $('lobby');
  if (!L || L.style.display !== 'block') return;
  if (document.activeElement && document.activeElement.tagName === 'INPUT' && L.contains(document.activeElement)) return;
  const tour = lob.r ? !!TN : lobTour;
  L.textContent = '';
  const tsx = lob.r && typeof TSC !== 'undefined' ? TSC.L.find(x => x.id === lob.code) : null;
  L.append(mkEl('h2', '', tsx ? tsx.t : tour ? 'Tournament' : 'Private match'));
  if (tsx && !tsx.op) L.append(mkEl('p', '', 'Scheduled for ' + tsWhen(tsx.at) + '. ' + tsx.n + ' signed up.'));
  if (lobMsgT) L.append(mkEl('p', 'warn', lobMsgT));
  if (lobReconnecting()) {
    const actions = mkEl('div', 'lrow');
    if (!lob.started) actions.append(btn(tour ? 'Leave tournament' : 'Leave match', leaveLobby));
    actions.append(btn('Close', () => menuBack('lobby') || lobHide(), 'lbtn go'));
    L.append(mkEl('p', 'warn', 'Reconnecting to lobby ' + lob.code + '…'), actions);
    return;
  }
  const on = new Set(onlineIds()),
    inM = new Set(lob.members.map(p => p.by).filter(Boolean)),
    ids = [];
  if (!lob.r && lobTour) {
    L.append(
      mkEl(
        'p',
        '',
        'Host a tournament: riders queue in your lobby, and can keep riding the main arena while they wait. You start each match when you are ready, and the bracket fits the number of riders (2 to 8). The last rider standing wins the prize. Or enter a code to join one.'
      )
    );
    if (dlMissing()) {
      /* 2.66.2 */
      const w = mkEl('div', 'chlk');
      w.append(
        mkEl('b', '', 'Link Discord to ride in tournaments'),
        mkEl(
          'span',
          '',
          'Hosting, joining, signing up for or scheduling a tournament needs an account and a linked Discord. Without it you can still watch.'
        ),
        btn('Link Discord', () => acctGo(true), 'lbtn sm go')
      );
      L.append(w);
    }
    const row = mkEl('div', 'lrow');
    row.append(btn('Host a tournament', () => tnMay() && enterLobby(genCode(), true, true), 'lbtn go'));
    L.append(row);
    L.append(mkEl('h2', 'sub', 'Join with a code'));
    const jr = mkEl('div', 'lrow'),
      inp = mkEl('input');
    inp.placeholder = 'Tournament code';
    inp.maxLength = 8;
    inp.setAttribute('aria-label', 'Tournament code');
    inp.addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.key === 'Enter') enterLobby(inp.value, false);
    });
    inp.addEventListener('keyup', e => e.stopPropagation());
    jr.append(
      inp,
      btn(dlMissing() ? 'Watch' : 'Join', () => enterLobby(inp.value, false)) /* 2.66.2: without Discord, a tournament is watched */
    );
    L.append(jr);
    tsSection(L);
  } else if (!lob.r) {
    L.append(
      mkEl(
        'p',
        '',
        LIVE
          ? 'Create a lobby to invite friends, or enter a match code from your host.'
          : 'Play only with the people you invite. Create a private match, then invite friends with a code or from your friends list. Or enter a code to join one.'
      )
    );
    const row = mkEl('div', 'lrow');
    row.append(btn('Create match', () => enterLobby(genCode(), true), 'lbtn go'));
    L.append(row);
    const jr = mkEl('div', 'lrow'),
      inp = mkEl('input');
    inp.placeholder = 'Match code';
    inp.maxLength = 8;
    inp.setAttribute('aria-label', 'Match code');
    const join = () => {
      inp.blur();
      enterLobby(inp.value, false);
    };
    inp.addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.key === 'Enter') join();
    });
    inp.addEventListener('keyup', e => e.stopPropagation());
    jr.append(inp, btn('Join by code', join));
    L.append(jr);
  } else {
    const hp = lobHost(),
      me = lob.members.find(p => p.isMe && p.sameTab),
      imHost = !!me && me.peer === hp,
      riding = lob.members.some(p => p.presence && p.presence.pl);
    L.append(mkEl('h2', 'sub', tour ? 'Tournament code' : 'Match code'));
    const c = mkEl('div', 'lcode'),
      code = mkEl('b', '', lob.code);
    code.style.userSelect = 'text';
    code.style.webkitUserSelect = 'text';
    const cp = btn('Copy', () => frCopy(cp, code.textContent, tour ? 'tournament code' : 'match code', c), 'lbtn sm');
    c.append(code, cp);
    if (LIVE) {
      const url = location.origin + location.pathname + '?m=' + lob.code,
        lk = btn('Copy link', () => frCopy(lk, url, 'invite link', c), 'lbtn sm');
      c.append(lk);
      if (navigator.share)
        c.append(
          btn(
            'Share',
            () => {
              navigator.share({ title: 'Grid Runner', text: 'Join my Grid Runner match', url }).catch(() => {});
            },
            'lbtn sm'
          )
        );
    }
    L.append(c, mkEl('p', '', LIVE ? 'Friends can open the link to join.' : 'Friends can join from their friends list or with the code.'));
    if (LIVE && FR.on && imHost && !tour && !lob.started)
      L.append(
        btn(
          'Invite friends',
          () => {
            menuVisit('frd');
            lobHide();
            frShow(true);
          },
          'lbtn go frpick'
        )
      );
    L.append(mkEl('h2', 'sub', tour ? 'Riders in the queue' : 'Riders in this match'));
    const list = mkEl('div');
    lob.members.forEach(p => {
      const pr = p.presence || {},
        own = clean(pr.nm),
        d = mkEl('div', 'row' + (p.isMe ? ' me' : ''));
      if (!own && p.by) ids.push(p.by);
      const sw = mkEl('span', 'sw1');
      sw.style.background = PAL.includes(colMig(pr.col)) ? hx(colMig(pr.col)) : '#fff';
      const a = mkEl('span', '', (own || (p.by && nmOf(p.by)) || 'Rider') + (p.peer === hp ? ' (host)' : '') + (p.isMe ? ' (you)' : ''));
      a.style.flex = '1';
      const pi = pfIcon(pr.pf);
      pi && (pi.style.margin = '0');
      d.append(...(pi ? [sw, pi] : [sw]), a, mkEl('span', '', tour ? tnStat(p) : pr.pl ? 'riding' : pr.rd ? 'ready' : 'not ready'));
      if (tour && imHost && TS && TS.st === 0) {
        const u = p.by || p.peer;
        d.append(
          btn(
            TS.bench.has(u) ? 'Unbench' : 'Bench',
            () => {
              if (TS.bench.has(u)) TS.bench.delete(u);
              else TS.bench.add(u);
              tnPlan();
              renderLobby();
            },
            'lbtn sm'
          )
        );
      }
      if (!LIVE && !p.isMe && p.by && !friends.includes(p.by)) d.append(btn('Add friend', () => addFriend(p.by), 'lbtn sm'));
      list.append(d);
    });
    L.append(list);
    need(ids);
    if (!LIVE) {
      L.append(mkEl('h2', 'sub', 'Invite from your friends list'));
      const todo = friends.filter(id => on.has(id) && !inM.has(id) && !lob.inv.has(id));
      if (todo.length) L.append(btn('Invite all online friends (' + todo.length + ')', () => invite(todo), 'lbtn'));
      friendRows(L, on, inM, true);
    }
    if (tour) tnLobbyBox(L, imHost, riding);
    else {
      const cf = lobCfg(),
        setCf = (n, d) => {
          lob.r.presence({ cfg: [n, d] }).catch(() => {});
        },
        box = mkEl('div');
      box.append(mkEl('h2', 'sub', 'AI riders'));
      if (imHost && !riding) {
        box.append(
          seg(
            'AI riders',
            [
              ['Off', 0],
              ['On', 1]
            ],
            cf[0] ? 1 : 0,
            v => setCf(v ? cf[0] || 2 : 0, cf[1])
          )
        );
        if (cf[0])
          box.append(
            mkEl('p', '', 'How many AI riders'),
            seg(
              'Number of AI riders',
              [
                ['1', 1],
                ['2', 2],
                ['3', 3],
                ['4', 4]
              ],
              cf[0],
              v => setCf(v, cf[1])
            ),
            mkEl('p', '', 'AI difficulty'),
            seg(
              'AI difficulty',
              [
                ['Easy', 0],
                ['Normal', 1],
                ['Hard', 2]
              ],
              cf[1],
              v => setCf(cf[0], v)
            )
          );
      } else
        box.append(
          mkEl(
            'p',
            '',
            cf[0]
              ? cf[0] + ' AI ' + (cf[0] === 1 ? 'rider' : 'riders') + ', ' + ['easy', 'normal', 'hard'][cf[1]] + ' difficulty'
              : 'AI riders are off'
          )
        );
      L.append(box);
      const act = mkEl('div', 'lrow');
      act.append(
        btn(lob.rd ? 'Not ready' : 'Ready', () => {
          lob.rd = lob.rd ? 0 : 1;
          lob.r.presence({ rd: lob.rd }).catch(() => {});
          renderLobby();
        })
      );
      if (imHost && !riding) {
        const rdy = lob.members.filter(p => p.presence && p.presence.rd).length;
        act.append(btn('Start match (' + rdy + '/' + lob.members.length + ' ready)', startMatch, 'lbtn go'));
      } else if (riding) act.append(btn('Join match', beginLobbyGame, 'lbtn go'));
      else act.append(mkEl('span', '', 'Waiting for the host to start'));
      L.append(act);
    }
  }
  if (!lob.r && !LIVE) {
    L.append(mkEl('h2', 'sub', 'Friends'));
    friendRows(L, on, inM, false);
  }
  const s = mkEl('input'),
    res = mkEl('div');
  s.placeholder = 'Find people to add as friends';
  s.setAttribute('aria-label', 'Search people');
  s.addEventListener('keydown', e => e.stopPropagation());
  s.addEventListener('keyup', e => e.stopPropagation());
  s.oninput = async () => {
    const q = s.value.trim();
    res.textContent = '';
    if (!q || !userCap || !userCap.search) return;
    const hits = await userCap.search(q);
    res.textContent = '';
    hits
      .filter(h => !h.isMe && h.id && !friends.includes(h.id))
      .forEach(h => {
        names.set(h.id, h.name || 'Rider');
        const d = mkEl('div', 'row'),
          a = mkEl('span', '', h.name || 'Rider');
        a.style.flex = '1';
        d.append(
          a,
          btn('Add friend', () => addFriend(h.id), 'lbtn sm')
        );
        res.append(d);
      });
    if (!res.childNodes.length) res.append(mkEl('p', '', 'No matches. Search only finds people in your organization.'));
  };
  if (!LIVE) L.append(s, res);
  const foot = mkEl('div', 'lrow');
  if (lob.r && !lob.started) foot.append(btn(tour ? 'Leave tournament' : 'Leave match', leaveLobby));
  foot.append(btn('Close', () => menuBack('lobby') || lobHide(), 'lbtn go'));
  L.append(foot);
}
function friendRows(L, on, inM, canInvite) {
  need(friends);
  const fl = mkEl('div');
  if (!friends.length) fl.append(mkEl('p', '', 'No friends yet. Search for people below, or press Add friend next to a rider in a match.'));
  friends.forEach(id => {
    const d = mkEl('div', 'row'),
      sw = mkEl('span', 'sw1'),
      a = mkEl('span', '', nmOf(id)),
      bt = mkEl('span', 'lb2'),
      isIn = inM.has(id),
      isOn = on.has(id);
    sw.style.background = isIn || isOn ? '#57ff7a' : '#35505c';
    a.style.flex = '1';
    if (canInvite && lob.r && !isIn) {
      const iv = btn(lob.inv.has(id) ? 'Invite again' : 'Invite', () => invite([id]), 'lbtn sm');
      iv.disabled = !isOn;
      if (!isOn) iv.title = 'Friends can only be invited while they have this page open';
      bt.append(iv);
    }
    bt.append(btn('Remove', () => removeFriend(id), 'lbtn sm'));
    d.append(sw, a, mkEl('span', '', isIn ? 'in match' : isOn ? 'online' : 'offline'), bt);
    fl.append(d);
  });
  L.append(fl);
}

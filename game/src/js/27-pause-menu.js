/* pause menu: Resume / Settings / Leave to main menu. Solo, duels and empty arenas freeze completely. While other people are riding, the menu opens
   but the game keeps running (no pausing to dodge a crash). Backgrounding the tab is the one exception: you sit out and respawn when you return. */
const PZ_SVG =
    '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6.5" y="5" width="4" height="14" rx="1"/><rect x="13.5" y="5" width="4" height="14" rx="1"/></svg>',
  MENU_SVG =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M5 7h14M5 12h14M5 17h14"/></svg>';
const AIN = AIs.map(c => c.name),
  W0 = $('win').querySelector('p').textContent;
let pzOth = false;
const humansIn = () => !!room && !duel && remotes.size > 0;
const clearInput = () => {
  for (const k in keys) keys[k] = 0;
  bps.clear();
  turnQ.length = 0;
};
function pzIcon() {
  const b = $('pzb'),
    h = humansIn(),
    k = h ? 'm' : 'p';
  if (b.dataset.k !== k) {
    b.dataset.k = k;
    b.innerHTML = h ? MENU_SVG : PZ_SVG;
  }
  if (!menuOpen) {
    const t = h ? 'Menu' : 'Pause';
    b.setAttribute('aria-label', t);
    b.title = t + ' (Esc)';
  }
}
$('pzb').onclick = e => {
  menuOpen ? closeMenu() : openMenu();
  try {
    e.currentTarget.blur();
  } catch (x) {}
};
pzIcon();
function pzShow() {
  const p = $('pz');
  p.textContent = '';
  const c = mkEl('div', 'pzc'),
    live = !paused;
  c.setAttribute('role', 'dialog');
  c.setAttribute('aria-modal', 'true');
  c.setAttribute('aria-labelledby', 'pzh');
  const h = mkEl('h2', '', live ? 'Menu' : 'Paused');
  h.id = 'pzh';
  const note = live
    ? 'The game keeps running while this menu is open, and other riders are still riding.'
    : duel
      ? 'The duel is frozen until you resume.'
      : pzMode === 'away'
        ? 'Other riders keep riding. You sit out until you resume, then respawn with your streak reset.'
        : 'The game is frozen until you resume.';
  c.append(
    h,
    mkEl('p', '', note),
    btn(live ? 'Back to game' : 'Resume', closeMenu, 'lbtn go pzbt'),
    btn('Progress', () => prgShow(true), 'lbtn pzbt'),
    /* 2.77: the Item guide, open on the item you hold (or the last one you had) */
    ...(!duel && !tnOn() && !admNoItems() ? [btn('Item guide', () => itgShow(true, itm || itgLast), 'lbtn pzbt itgp')] : []),
    ...(FR.on ? [btn('Friends' + frCnt(), () => frShow(true), 'lbtn pzbt frb')] : []),
    btn('Settings', () => showSet(true), 'lbtn pzbt'),
    ...(rootRoom && !lob.started
      ? [
          btn(
            'Tournament',
            () => {
              closeMenu();
              tqOpen();
            },
            'lbtn pzbt'
          )
        ]
      : []),
    ...(LIVE ? [btn('Report a bug', () => fbForm('game'), 'lbtn pzbt')] : []),
    btn('Leave to main menu', toMenu, 'lbtn pzbt pzlv')
  );
  pzAI(c);
  if (LIVE) pzMutes(c);
  pzRide(c);
  p.append(c);
  itcPauseButton();
  p.style.display = 'flex';
  const t = live ? 'Close menu' : 'Resume';
  $('pzb').setAttribute('aria-label', t);
  $('pzb').title = t + ' (Esc)';
  try {
    c.querySelector('.go').focus({ preventScroll: true });
  } catch (e) {}
}
function pzMutes(c) {
  const seen = new Set(),
    rs = [];
  for (const r of remotes.values()) {
    const id = r.by || r.peer;
    if (!id || seen.has(id)) continue;
    seen.add(id);
    rs.push([id, r]);
  }
  if (!rs.length) return;
  const w = mkEl('div', 'pzm');
  w.append(mkEl('h3', '', 'Riders: level, ping' + (FR.on ? ', friends' : '') + ' and mute'));
  rs.forEach(([id, r]) => {
    const row = mkEl('div', 'pzr'),
      b = btn(
        muted.has(id) ? 'Unmute' : 'Mute',
        () => {
          if (muted.has(id)) muted.delete(id);
          else muted.add(id);
          saveMuted();
          b.textContent = muted.has(id) ? 'Unmute' : 'Mute';
        },
        'lbtn sm'
      ),
      nm = mkEl('span', '', r.nm || 'Rider');
    nm.prepend(lvBadge(r.lv || 1));
    nm.style.flex = '1';
    row.append(nm, pingEl(r.pg | 0));
    if (FR.on && r.fc && !frKnown(r.fc)) {
      const f = btn(
        '+ Friend',
        () => {
          f.disabled = true;
          f.textContent = 'Sent';
          frAddUI(r.fc, r.nm);
        },
        'lbtn sm'
      );
      row.append(f);
    }
    row.append(b);
    w.append(row);
  });
  c.append(w);
}
/* join banners: everyone already riding sees when another person joins. Riders who were here before you start, and reconnects, stay quiet. */
function annPost(parts, kind) {
  const box = $('ann');
  if (!box) return;
  const d = mkEl('div', 'an' + (kind ? ' ' + kind : ''));
  d.append(...parts);
  box.append(d);
  while (box.childElementCount > 3) box.firstElementChild.remove();
  setTimeout(() => d.classList.add('out'), 4200);
  setTimeout(() => d.remove(), 4800);
}
function annJoin(ids) {
  if (!run || duel || performance.now() < annGrace) return;
  for (const id of ids)
    setTimeout(() => {
      const c = remotes.get(id);
      if (!c || !run || duel) return;
      const key = c.by || id,
        t = performance.now();
      if (t - (annT.get(key) || -1e9) < 20000) return;
      annT.set(key, t);
      const n = mkEl('b', '', c.nm || 'Rider'),
        i = pfIcon(c.pf);
      n.style.color = hx(c.col);
      annPost([
        ...(i ? [i] : []),
        n,
        document.createTextNode(' joined the ' + (lob.started ? 'match' : 'arena') + (c.lv >= 100 ? ' - God Tier' : ''))
      ]);
      SND.play('ding');
    }, 700);
}
addEventListener('grnet', () => {
  if (run && window.GR_NET && window.GR_NET.state === 'online') annGrace = performance.now() + 4000;
});
/* ===== the Owner (2.73): Cook, the game's owner, has an Owner tag on the leaderboards, the in-match board and the name tag, and everyone
   riding sees a banner when the owner joins or leaves the server. The tag on a live rider (ow) is set only by the arena, after the owner's
   browser proved it (client/shim.js GR_OWN, src/worker.js ownSet); a leaderboard row is the owner's when its id is the owner's id. ===== */
const ownRow = id => !!id && LIVE && !!window.GR_OWN && (id === gMe ? GR_OWN.me() : GR_OWN.ids.includes(id));
const ownMe = () => LIVE && !!window.GR_OWN && GR_OWN.me();
function ownTag() {
  const t = mkEl('span', 'own', 'Owner');
  t.title = "The game's owner";
  return t;
}
/* owners in the room (by device, with their name), and owners who just went: their "left" waits a moment in case it is a reconnect */
const OWNB = { seen: null, gone: new Map() };
function ownAnn(nm, joined) {
  const n = mkEl('b', '', nm);
  n.style.color = '#ffd23f';
  const s = mkEl('span', ''); /* one span, so the banner's gap does not split the sentence */
  s.append('The owner, ', n, joined ? ', joined the server' : ', left the server');
  annPost([ownTag(), s], 'ow');
  if (joined) SND.play('ding');
}
function ownWatch(ps) {
  const cur = new Map();
  for (const p of ps) if (!p.isMe && p.presence && p.presence.ow === 1) cur.set(p.by || p.peer, clean(p.presence.nm) || 'Rider');
  if (OWNB.seen && run && !duel && performance.now() >= annGrace) {
    for (const [k, nm] of cur)
      if (!OWNB.seen.has(k)) {
        if (OWNB.gone.has(k)) {
          clearTimeout(OWNB.gone.get(k));
          OWNB.gone.delete(k);
        } else {
          ownAnn(nm, true);
          annT.set(k, performance.now() + 40000); /* no second "joined the arena" banner when they start riding */
        }
      }
    for (const [k, nm] of OWNB.seen)
      if (!cur.has(k) && !OWNB.gone.has(k))
        OWNB.gone.set(
          k,
          setTimeout(() => {
            OWNB.gone.delete(k);
            if (run && !duel) ownAnn(nm, false);
          }, 4000)
        );
  }
  OWNB.seen = cur;
}
/* AI riders: aiM has one bit per bot (Ember, Pulse, Volt, Haze). Only the host changes it; every other rider copies the host's value from its presence. */
function applyAI(m) {
  m &= 15;
  aiM = m;
  AIs.forEach((c, i) => {
    const on = (m >> i) & 1;
    if (on && c.off) {
      c.off = false;
      c.alive = false;
      c.g.visible = false;
      c.t = 0.4 + Math.random() * 0.6;
      c.score = 0;
      c.streak = 0;
      c.sh = false;
      c.inv = 0;
      c.net = null;
      clearTrail(c);
    } else if (!on && !c.off) {
      aiItemClear(c);
      c.off = true;
      c.alive = false;
      c.g.visible = false;
      c.net = null;
      clearTrail(c);
    }
  });
  if (menuOpen && $('pzai')) pzAIFill();
}
function aiAnn(o, m, cp) {
  if (!run || duel) return;
  const ad = [],
    rm = [];
  AIs.forEach((c, i) => {
    const a = (m >> i) & 1,
      b = (o >> i) & 1;
    if (a && !b) ad.push(c.name);
    else if (!a && b) rm.push(c.name);
  });
  const who = cp ? clean(cp.presence.nm) || names.get(cp.by) || 'The host' : 'You',
    fmt = l => 'AI rider' + (l.length > 1 ? 's ' : ' ') + l.join(', ');
  if (ad.length) annPost([document.createTextNode(who + ' added ' + fmt(ad))], 'ai');
  if (rm.length) annPost([document.createTextNode(who + ' removed ' + fmt(rm))], 'ai');
}
function aiCtl() {
  if (!run || duel || admNoBots()) return false;
  if (paused) return !remotes.size;
  return lob.started && lob.r && room === lob.r ? lobHost() === myPeer : isHost;
}
function toggleAI(i) {
  if (!aiCtl()) return;
  const o = aiM;
  applyAI(aiM ^ (1 << i));
  aiAnn(o, aiM, null);
}
const pzAIKey = () => (aiCtl() ? 1 : 0) + ':' + aiM;
/* 2.37: "Call riders on Discord": posts in the Grid Runner Discord that this rider is in this public arena and wants company (src/rally.js).
   Once an hour per rider; the server also checks the rider really is in that arena. */
const rideMins = sec => {
  const m = Math.max(1, Math.ceil(sec / 60));
  return m + (m === 1 ? ' minute' : ' minutes');
};
function pzRide(c) {
  if (!LIVE || duel) return;
  const rm = curRoom();
  if (!/^main-/.test(rm)) return;
  const w = mkEl('div', 'pzm');
  w.id = 'pzride';
  const last = +(ld('gr-ride') || 0),
    wait = 36e5 - (Date.now() - last);
  const n = mkEl(
    'p',
    'pzrn',
    wait > 0
      ? 'You called riders recently. You can call again in ' + rideMins(wait / 1000) + '.'
      : 'Posts in the Grid Runner Discord that you are riding here and want company.' +
          (primeOn() ? ' It is prime time, so the post says Double XP is on.' : '')
  );
  const b = btn(
    'Call riders on Discord',
    async () => {
      b.disabled = true;
      b.textContent = 'Posting...';
      let j = null;
      try {
        const r = await fetch('/ride', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ nm: myName || 'Rider', room: curRoom() })
        });
        j = await r.json();
      } catch (e) {}
      if (j && j.ok) {
        sv('gr-ride', String(Date.now()));
        b.textContent = 'Posted in Discord';
        n.textContent = 'Done. Riders on Discord can see you are here.';
        return;
      }
      b.disabled = false;
      b.textContent = 'Call riders on Discord';
      if (j && j.e === 'wait') sv('gr-ride', String(Date.now() - 36e5 + j.s * 1000));
      n.textContent =
        j && j.e === 'wait'
          ? 'You can call again in ' + rideMins(j.s) + '.'
          : j && j.e === 'busy'
            ? 'Someone else called riders a moment ago. Try again in ' + rideMins(j.s) + '.'
            : j && j.e === 'notin'
              ? 'Ride for a few seconds first, then call.'
              : j && j.e === 'off'
                ? 'Discord posts are switched off right now.'
                : 'Could not reach Discord. Try again in a minute.';
    },
    'lbtn sm go'
  );
  if (wait > 0) b.disabled = true;
  w.append(mkEl('h3', '', 'Want company?'), b, n);
  c.append(w);
}
function pzAI(c) {
  if (duel) return;
  const w = mkEl('div', 'pzm');
  w.id = 'pzai';
  c.append(w);
  pzAIFill(w);
}
function pzAIFill(w) {
  w = w || $('pzai');
  if (!w) return;
  pzKey = pzAIKey();
  w.textContent = '';
  const ctl = aiCtl();
  w.append(mkEl('h3', '', ctl ? 'AI riders (you are the host)' : 'AI riders'));
  AIs.forEach((a, i) => {
    const on = !a.off,
      row = mkEl('div', 'pzr'),
      sw = mkEl('span', 'sw1'),
      nm = mkEl('span', '', a.name + (on ? '' : ' (out)'));
    sw.style.background = hx(a.col);
    nm.style.flex = '1';
    nm.style.textAlign = 'left';
    row.append(sw, nm);
    if (ctl) {
      const b = btn(on ? 'Remove' : 'Add', () => toggleAI(i), 'lbtn sm');
      b.setAttribute('aria-label', (on ? 'Remove ' : 'Add ') + a.name);
      row.append(b);
    } else row.append(mkEl('span', '', on ? 'riding' : 'out'));
    w.append(row);
  });
  if (!ctl) w.append(mkEl('p', 'pzn', admNoBots() ? 'Bots are off in this arena.' : 'Only the host can add or remove AI riders.'));
}
function openMenu() {
  if (!run || menuOpen) return;
  qcClose();
  if (!humansIn()) {
    pauseGame();
    return;
  }
  menuOpen = true;
  document.body.classList.add('paused');
  closeChat();
  showLB(false);
  showG(false);
  clearInput();
  pzShow();
}
function pauseGame() {
  if (!run || paused) return;
  pzOth = humansIn();
  pzMode = pzOth ? 'away' : 'freeze';
  paused = true;
  menuOpen = true;
  document.body.classList.add('paused');
  closeChat();
  showLB(false);
  showG(false);
  clearInput();
  if (room && !duel) {
    try {
      room.presence(VC ? { me: 0, ai: 0, vc: 0 } : { me: 0, ai: 0 }).catch(() => {});
    } catch (e) {}
  }
  elect();
  pzShow();
}
function closeMenu() {
  if (!menuOpen) return;
  if (paused) {
    resumeGame();
    return;
  }
  menuOpen = false;
  document.body.classList.remove('paused');
  showSet(false);
  itgShow(false);
  $('pz').style.display = 'none';
  clearInput();
  pzIcon();
}
function goLive() {
  paused = false;
  pzMode = '';
  last = performance.now();
  invT = Math.max(invT, now + 2);
  say('A rider joined, the game is running');
  elect();
  if (menuOpen) pzShow();
  if (itgVis()) itgShow(true, itgOpen); /* 2.77: rebuilt with its "the game is still running" warning */
}
function resumeGame() {
  if (!paused) return;
  const live = !!room && !duel && (pzOth || remotes.size > 0);
  paused = false;
  pzMode = '';
  menuOpen = false;
  document.body.classList.remove('paused');
  showSet(false);
  itgShow(false);
  $('pz').style.display = 'none';
  clearInput();
  if (live) {
    P.streak = 0;
    shield = false;
    lifeT = 0;
    mkN = 0;
    spawn(P, false);
    hudStreak();
    say('Back in the arena');
  }
  if (live) for (const c of AIs) if (c.net && !c.off) netStep(c, 0.5); /* catch the bots up with where the host has them now */
  last = performance.now();
  elect();
  pzIcon();
}
function toMenu(keep) {
  if (!run) return;
  itcDismiss();
  if (ADM?.open) admShow(false);
  $('nextRules')?.remove();
  setTimeout(sesEnd, 80); /* 2.33: the Rewards earned box, unless another ride starts at once */
  if (typeof rpAuto === 'function') rpAuto();
  clearTimeout(winT);
  clearTimeout(duelWT);
  const lr = lob.r && lob.started && keep !== true ? lob.r : null;
  if (!lob.r) tnReset(); /* a rider who is only queued for a tournament stays queued */
  if (room && !duel && !lr) {
    try {
      room.presence(VC ? { me: 0, ai: 0, vc: 0 } : { me: 0, ai: 0 }).catch(() => {});
    } catch (e) {}
  }
  itemReset();
  run = false;
  paused = false;
  menuOpen = false;
  pzMode = '';
  document.body.classList.remove('paused');
  closeChat();
  $('chl').textContent = '';
  showLB(false);
  showG(false);
  showSet(false);
  $('pz').style.display = 'none';
  $('win').style.display = 'none';
  $('inv').style.display = 'none';
  if (lr) {
    leaveLobby();
    room = mainRoom;
  }
  duel = false;
  if (HALF !== 450) setArena(450);
  aiM = 15;
  aiSeen = false;
  $('ann').textContent = '';
  duelLook(false);
  AIs.forEach((c, i) => {
    c.off = false;
    c.name = AIN[i];
    c.score = 0;
    c.streak = 0;
    c.sh = false;
    c.inv = 0;
    c.alive = false;
    c.g.visible = false;
    c.t = 0;
    c.net = null;
    clearTrail(c);
  });
  clearTrail(P);
  P.alive = false;
  P.g.visible = false;
  P.score = 0;
  P.streak = 0;
  P.e = 1;
  P.slip = 0;
  P.slipT = 0;
  P.v = 52;
  P.t = 0;
  over = false;
  grace = 0;
  shield = false;
  invT = 0;
  lifeT = 0;
  mkN = 0;
  mkT = -1e9;
  duelRound = null;
  duelOver = false;
  dw.me = dw.bot = 0;
  duelT = 0;
  turnQ.length = 0;
  for (const k in keys) keys[k] = 0;
  bps.clear();
  boPrev = bkPrev = false;
  dname = ld('gr-diff');
  if (!DIFFS[dname]) dname = 'normal';
  D = DIFFS[dname];
  syncDiff();
  for (const id of [...remotes.keys()]) dropRemote(id);
  isHost = true;
  $('k').textContent = 0;
  $('stk').textContent = '';
  hudS = '';
  pkKey = '';
  hudSp = hudBe = hudSl = -1;
  admRuleTick();
  $('win').querySelector('p').textContent = W0;
  $('lbb').style.display = '';
  $('kf').textContent = '';
  $('hint').style.opacity = 0;
  $('msg').style.opacity = 0;
  $('md').className = '';
  perksPanel();
  $('hb').style.display = 'none';
  hbOpen(false);
  $('lvup').classList.remove('show');
  frSoon(1500);
  setTimeout(() => shWallet(), 2500); /* 2.56: the coins on the menu card, after any round prize was paid */
  $('ov').style.display = '';
  $('ov').scrollTop = 0;
  applyMm();
  chatBtn();
  try {
    window.speechSynthesis && window.speechSynthesis.cancel();
  } catch (e) {}
  SND.tick(false, 0, false, 0, 1);
  rdKey = '';
  setRd(new Set());
  if (room) {
    try {
      ingest({ peers: room.peers() });
    } catch (e) {}
  }
  chunks();
}
applyGfx();
applyMm();
applyLb();
(async () => {
  try {
    if (!window.claude) return;
    rootRoom = await claude.use('room');
    if (!rootRoom) return;
    admHook(rootRoom); /* 2.74: the owner's announcements, Double XP and rules */
    tnmShow(true);
    rootRoom.onPeers(() => {
      if ($('lobby').style.display !== 'block') return;
      const k = onlineIds().sort().join();
      if (k !== onKey) {
        onKey = k;
        renderLobby();
      }
    });
    rootRoom.on('kf', m => {
      if (room === rootRoom) addFeed(m.data);
    });
    rootRoom.on('invite', m => {
      const d = m.data;
      if (m.isMe || !m.by || !gMe || !d || !Array.isArray(d.to) || !d.to.includes(gMe) || typeof d.c !== 'string' || !CODE_RE.test(d.c))
        return;
      lastInv = { c: d.c, f: m.by };
      showInvite(d.c, m.by);
    });
    const pj = ld('gr-join');
    if (pj) {
      sv('gr-join', '');
      if (CODE_RE.test(pj)) {
        $('lobby').style.display = 'block';
        enterLobby(pj, false);
      }
    }
    const pq = ld('gr-tq');
    if (pq) {
      sv('gr-tq', '');
      if (/^[A-HJ-NP-Z2-9]{5}$/.test(pq)) {
        TSC.focus = pq;
        tqOpen();
      }
    }
  } catch (e) {}
})();
(async () => {
  try {
    const u = await claude.use('user'),
      d = await claude.use('db');
    if (!u || !d) return;
    const id = await u.id();
    if (!id) return;
    fDoc = d.doc('data/users/' + id + '/friends');
    const s = await fDoc.get();
    if (s.exists) {
      const v = s.data() || {};
      if (Array.isArray(v.ids)) friends = [...new Set([...friends, ...v.ids.filter(x => typeof x === 'string')])].slice(0, 100);
      renderLobby();
    }
  } catch (e) {}
})();
const tp = new T.Vector3();
let lastDraw = 0,
  fpsN = 0,
  fpsT = 0,
  fpsW = 0,
  hudSp = -1,
  hudBe = -1,
  hudSl = -1,
  mmLast = 0;
const mmIv = IS_MOBILE ? 0.045 : 0.0155;
let acN = 0,
  acT = 0,
  acLow = 0,
  acHigh = 0,
  acHold = 0,
  acBack = 15e3,
  acRaised = -1e9;
function autoTick(t) {
  acN++;
  if (!acT) {
    acT = t;
    acN = 0;
    return;
  }
  const el = t - acT;
  if (el < 1e3) return;
  const f = (acN * 1e3) / el;
  acN = 0;
  acT = t;
  if (el > 2500) {
    acLow = acHigh = 0;
    return;
  }
  const lo = GFX.cap ? GFX.cap * 0.75 : 45,
    hi = GFX.cap ? GFX.cap * 0.9 : 55;
  if (f < lo) {
    acHigh = 0;
    if (++acLow >= 2 && autoK > 0.5) {
      acLow = 0;
      if (t - acRaised < 2e4) acBack = Math.min(12e4, acBack * 2);
      autoK = Math.max(0.5, Math.round((autoK - 0.1) * 10) / 10);
      acHold = t + acBack;
      applyGfx();
    }
  } else if (f >= hi) {
    acLow = 0;
    if (++acHigh >= 6 && autoK < 1 && t > acHold) {
      acHigh = 0;
      autoK = Math.min(1, Math.round((autoK + 0.1) * 10) / 10);
      acRaised = t;
      applyGfx();
    }
  } else {
    acLow = acHigh = 0;
  }
}
/* 2.71.8: a phone on a fixed graphics setting (everyone starts on Ultra, which never lowers itself) that keeps drawing fewer than 45
   frames a second while riding (fewer than 75% of its frame cap, if that is lower) has its floor reflection switched off for the rest
   of the visit: after the glow, the costliest extra, a whole second drawing of the scene. Phones that keep up never notice. Auto quality
   has its own way down (autoTick). The saved setting is not changed.
   rfHist: one bit a second, set when that second was slow; 6 slow of the last 8 switch it off for a 5-second try (rfChk). If most of
   the try is smooth, or its slow seconds are clearly faster than the slow seconds before (by a tenth and at least 3 frames; slow
   against slow, so a few fast seconds either side cannot tip it), it stays off and a note says so. If not, the reflection was not
   what held the phone back (an iPhone in Low Power Mode is held at 30 by the system), so it comes back and is not tried again this
   visit (rfOwn). A graphics change during the try gives it up. Choosing On under Floor reflections in Settings also brings it back
   and keeps it this visit. */
const RF_CHK = 5;
let rfDrop = false,
  rfOwn = false,
  rfN = 0,
  rfT = 0,
  rfHist = 0,
  rfChk = 0 /* seconds of the try left */,
  rfF0 = 0 /* the slow seconds' frame rate, before */,
  rfF1 = 0 /* the slow seconds' frame rates added up during the try */,
  rfM1 = 0; /* and how many there were */
const rfFs = []; /* the last 8 seconds' frame rates */
function rfTick(t) {
  if (!IS_MOBILE || GFX.q === 4 || !GFX.rf || rfOwn) {
    if (rfChk) rfUndo(false); /* the settings changed under a try */
    return;
  }
  if (rfDrop && !rfChk) return;
  rfN++;
  if (!rfT) {
    rfT = t;
    rfN = 0;
    return;
  }
  const el = t - rfT;
  if (el < 1e3) return;
  const f = (rfN * 1e3) / el,
    lo = Math.min(45, GFX.cap ? GFX.cap * 0.75 : 45);
  rfN = 0;
  rfT = t;
  if (rfChk) {
    if (el > 2500) return rfUndo(false); /* the try was interrupted: back on, another time */
    if (f < lo) {
      rfF1 += f;
      rfM1++;
    }
    if (--rfChk) return;
    if (rfM1 < 3 || rfF1 / rfM1 >= rfF0 + Math.max(3, rfF0 * 0.1)) {
      banner('Floor reflections are off to keep the game smooth on this phone. Settings, Graphics brings them back.', 5000);
      rfShow();
    } else rfUndo(true);
    return;
  }
  if (el > 2500) {
    rfHist = 0; /* a long gap (a hidden page, a hitch while loading): start again */
    rfFs.length = 0;
    return;
  }
  rfHist = ((rfHist << 1) | (f < lo ? 1 : 0)) & 255;
  rfFs.push(f);
  if (rfFs.length > 8) rfFs.shift();
  let n = 0;
  for (let b = rfHist; b; b >>= 1) n += b & 1;
  if (n < 6) return;
  let a = 0,
    m = 0;
  for (const x of rfFs)
    if (x < lo) {
      a += x;
      m++;
    }
  rfF0 = m ? a / m : f;
  rfF1 = 0;
  rfM1 = 0;
  rfChk = RF_CHK;
  rfDrop = true;
  rfHist = 0;
  rfFs.length = 0;
  rfShow();
}
/* the reflection back on; own: and not tried again this visit */
function rfUndo(own) {
  rfDrop = false;
  rfChk = 0;
  rfT = 0; /* the next second starts afresh, not half before the change */
  if (own) rfOwn = true;
  rfHist = 0;
  rfFs.length = 0;
  rfShow();
}
/* an open Settings panel shows the change, unless the rider is typing in it (a password, a code) */
function rfShow() {
  const L = $('stg'),
    a = document.activeElement;
  if (L.style.display === 'block' && !(a && a.tagName === 'INPUT' && L.contains(a))) renderSet();
}
/* not riding (menus, pause): the next ride starts its count afresh, and a try under way is given up */
function rfRest() {
  if (rfChk) rfUndo(false);
  rfT = 0;
  rfHist = 0;
  rfFs.length = 0;
}

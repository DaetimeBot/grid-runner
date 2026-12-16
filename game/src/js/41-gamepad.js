/* ===== controllers (2.65): Xbox, PlayStation and other pads, through the browser's Gamepad API =====
   Riding: the D-pad, the bumpers or a flick of the left stick turn; A, RT or LT boost; A also rides again while you watch a rider;
   X uses your item; Y watches a rider; hold View to see the leaderboard; Menu pauses and resumes.
   Menus: the D-pad or left stick moves between buttons (left and right move a slider), A presses, B goes back, Menu starts a ride.
   Browsers only report a controller after a button is pressed on it. It is read once a frame, and a turn keeps the moment the
   controller reported it (gp.timestamp), the way a key press keeps its own, so the corner lands where the bike really was.
   var, not const: kHow() (04) calls padHow() while the page loads, before this file has run. */
/* act (2.77): the controller is what the rider used last, so the item slot and the Item guide say X */
var PAD = { on: false, nm: '', ps: false, prev: [], sx: 0, sy: 0, used: new Set(), rep: 0, repD: '', lb: false, boost: false, act: false };
const PB = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, VIEW: 8, MENU: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
function padGet() {
  let ps = [];
  try {
    ps = navigator.getGamepads ? [...navigator.getGamepads()] : [];
  } catch (e) {}
  return ps.find(p => p && p.connected && p.buttons && p.buttons.length >= 10) || null;
}
/* "Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)" -> "Xbox Wireless Controller" */
const padName = g =>
  (
    String((g && g.id) || '')
      .replace(/\s*\(.*$/, '')
      .trim() || 'Controller'
  ).slice(0, 40);
/* menus and the end-of-match card take the controller; riding takes it everywhere else */
function padRiding() {
  return run && !menuOpen && !paused && !GAR.on && !kDialog() && $('win').style.display !== 'block' && !padShown('acg') && !padShown('upd');
}
const padShown = id => {
  const e = $(id);
  return !!e && getComputedStyle(e).display !== 'none';
};
function padKey(code) {
  const a = document.activeElement,
    t = a && a !== document.body ? a : document.body,
    o = { code, key: code, bubbles: true, cancelable: true };
  t.dispatchEvent(new KeyboardEvent('keydown', o));
  t.dispatchEvent(new KeyboardEvent('keyup', o));
}
function padRumble(ms, strong, weak) {
  if (!PAD.on || !SET.vib) return;
  const g = padGet(),
    v = g && g.vibrationActuator;
  try {
    if (v && v.playEffect) {
      const p = v.playEffect('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak });
      if (p && p.catch) p.catch(() => {});
    }
  } catch (e) {}
}
/* ---- menus: move between whatever can be pressed and is not covered by something on top ---- */
function padScroller(e) {
  for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) {
    const s = getComputedStyle(p);
    if (/(auto|scroll)/.test(s.overflowY + s.overflowX) && (p.scrollHeight > p.clientHeight + 2 || p.scrollWidth > p.clientWidth + 2))
      return p;
  }
  return null;
}
function padTop(e) {
  const r = e.getBoundingClientRect();
  let x = r.left + r.width / 2,
    y = r.top + r.height / 2,
    host = e;
  const sc = padScroller(e);
  if (sc) {
    const s = sc.getBoundingClientRect();
    /* Portrait mode keeps its navigation bar fixed over the lower edge of
       the scrolling menu. Include controls we can scroll clear of it. */
    const bar = sc.id === 'ov' && !e.closest('#mnav') && getComputedStyle($('mnav')).position === 'fixed';
    if (y < s.top || y > s.bottom || x < s.left || x > s.right || (bar && y >= $('mnav').getBoundingClientRect().top)) {
      /* scrolled out of its panel: it counts if the panel itself is not covered */
      host = sc;
      x = (Math.max(s.left, 0) + Math.min(s.right, innerWidth)) / 2;
      y = (Math.max(s.top, 0) + Math.min(s.bottom, innerHeight)) / 2;
    }
  }
  if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return false;
  const t = document.elementFromPoint(x, y);
  return !!t && (host.contains(t) || t.contains(host) || (!!t.closest('#itg .igliv') && $('itg').contains(e)));
}
/* Back remembers the panel that actually launched the next one. Keep only UI
   selections and scroll offsets, never form values or account credentials. */
const menuPanels = ['acg', 'pfd', 'itg', 'adp', 'dci', 'stg', 'frd', 'wn', 'prg', 'glb', 'lobby', 'rwd', 'gar'];
const menuTrail = [],
  menuMarks = new Map();
const menuButtons = 'button, a[href], input, select, textarea, [tabindex]';
let menuPressed = null;
function menuPanel() {
  if (GAR.on) return $('gar');
  if (padShown('dmn') || padShown('tnp') || padShown('evp')) return null;
  const id = menuPanels.find(padShown);
  return id ? $(id) : null;
}
function menuTarget(e) {
  if (!e) return '';
  if (e.id) return '#' + e.id;
  const rider = e.closest('[data-rider]')?.dataset.rider;
  if (rider) return 'rider:' + rider + ':' + e.classList[0];
  const group = e.closest('[role="group"]')?.getAttribute('aria-label') || '';
  return (
    group + '|' + (e.getAttribute('aria-label') || e.title || (e.tagName === 'BUTTON' ? e.textContent.trim().slice(0, 100) : e.className))
  );
}
function menuSnapshot(el, button = menuPressed || document.activeElement) {
  const e = button && el.contains(button) ? button : null;
  const scroll = [el, ...el.querySelectorAll('[id],.gitems,.glist')].filter(p => p === el || p.scrollTop || p.scrollLeft);
  return { id: el.id, key: menuTarget(e), scroll: scroll.map(p => [p.id, p.classList[0], p.scrollLeft, p.scrollTop]) };
}
function menuRestore(s) {
  const el = $(s.id);
  if (!el || !padShown(s.id)) return;
  for (const [id, cls, x, y] of s.scroll) {
    const sc = id ? $(id) : cls && el.getElementsByClassName(cls)[0];
    if (sc && el.contains(sc)) sc.scrollTo(x, y);
  }
  const list = [...el.querySelectorAll(menuButtons)];
  const e = list.find(n => !n.disabled && menuTarget(n) === s.key && n.getClientRects().length);
  if (e) e.focus({ preventScroll: true });
}
function menuRemember() {
  const panel = menuPanel();
  if (panel) menuMarks.set(panel.id, menuSnapshot(panel));
}
function menuResume() {
  const panel = menuPanel(),
    mark = menuMarks.get(panel?.id);
  if (mark) {
    menuMarks.delete(panel.id);
    menuRestore(mark);
  }
}
function menuVisit(child) {
  if (run) return;
  const origin = menuPanel();
  if (!origin || origin.id === child || !['frd', 'prg', 'lobby', 'gar'].includes(origin.id)) return;
  const saved = menuSnapshot(origin);
  if (saved.id === 'frd') saved.link = !!$('frLink') && !$('frLink').hidden;
  if (saved.id === 'lobby') saved.tour = lobTour;
  if (saved.id === 'prg') {
    saved.tab = PTAB;
    const name = (menuPressed || document.activeElement)?.dataset.reward;
    if (name && PTAB === 'home') saved.preview = { name, index: Math.max(0, nwList().slice().reverse().indexOf(name)) };
  }
  if (saved.id === 'gar') saved.gar = { tab: GAR.tab, filter: GAR.filter, pv: { ...GAR.pv }, notice: GAR.notice };
  /* Friends and the lobby link to each other. Re-entering a parent unwinds that step. */
  const prev = menuTrail.findIndex(frame => frame.id === child);
  if (prev >= 0) menuTrail.length = prev;
  else menuTrail.push({ ...saved, child });
}
function menuBack(id) {
  const active = menuPanel();
  if (!active || (id && id !== active.id)) return false;
  if (active.id === 'frd' && FR.view === 'th') {
    frBack();
    return true;
  }
  if (active.id === 'stg' && !kCap) {
    showSet(false);
    return true;
  }
  const top = menuTrail.at(-1);
  if (!top || top.child !== active.id || run) return false;
  menuTrail.pop();
  if (active.id === 'gar') garShow(false);
  else PNL[active.id]();
  if (top.id === 'prg') prgShow(true, top.tab, top.preview);
  if (top.id === 'frd') {
    frShow(true);
    if (top.link) frLinkOpen();
  }
  if (top.id === 'gar') garResume(top.gar);
  if (top.id === 'lobby') {
    if (top.tour && !lob.r) {
      lobTour = true;
      $('lobby').style.display = 'block';
      renderLobby();
    } else openFriendMatch(true);
  }
  menuRestore(top);
  return true;
}
{
  let last = null,
    opener = null,
    tracked = null;
  /* Tapping a button needn't focus it (notably on iOS). Remember the actual
     control for this activation, including calls to click() from a gamepad. */
  addEventListener(
    'click',
    e => {
      menuPressed = e.target.closest?.(menuButtons);
      setTimeout(() => {
        menuPressed = null;
      }, 0);
      if (!menuPanel() && menuPressed?.closest('#ov,#pz,#hb')) opener = menuPressed;
    },
    true
  );
  addEventListener('focusin', e => {
    if (last?.contains(e.target)) tracked = { el: e.target, key: menuTarget(e.target) };
  });
  /* Only watch the open panel for content changes. A refresh of scores,
     invites or a lobby can replace the focused button without user input. */
  const live = new MutationObserver(() => {
    if (!last || !padShown(last.id) || document.activeElement !== document.body || !tracked || tracked.el.isConnected) return;
    const key = tracked.key;
    tracked = null;
    if (key) menuRestore({ id: last.id, key, scroll: [] });
  });
  const sync = () => {
    const active = menuPanel();
    if (active === last) return;
    live.disconnect();
    const cur = document.activeElement;
    if (active) {
      if (!last && cur?.closest('#ov,#pz,#hb')) opener = cur;
      if (!active.contains(cur) && !padShown('upd') && ['glb', 'frd', 'stg', 'lobby', 'wn', 'dci'].includes(active.id)) {
        const first = active.querySelector('.stChoice[aria-pressed="true"],#gscope button,.frplay,.lbtn:not([disabled])');
        const target = active.id === 'wn' ? active.querySelector('.pnx') : first;
        if (target?.getClientRects().length) target.focus({ preventScroll: true });
      }
      live.observe(active, { childList: true, subtree: true });
    } else {
      if (
        opener?.getClientRects().length &&
        !padShown('upd') &&
        !padShown('evp') &&
        (cur === document.body || last?.contains(cur) || cur.closest('#ov,#hb,#pz'))
      )
        opener.focus({ preventScroll: true });
      opener = null;
      menuMarks.clear();
      menuTrail.length = 0;
    }
    last = active;
    const el = document.activeElement;
    tracked = active?.contains(el) ? { el, key: menuTarget(el) } : null;
  };
  const panels = new MutationObserver(sync);
  const watch = el => panels.observe(el, { attributes: true, attributeFilter: ['style'] });
  for (const id of menuPanels) if ($(id)) watch($(id));
  /* Garage, profiles and admin can be created on first use. */
  new MutationObserver(changes => {
    for (const change of changes)
      for (const el of change.addedNodes) {
        if (menuPanels.includes(el.id)) {
          watch(el);
          sync();
        }
      }
  }).observe(document.body, { childList: true });
  addEventListener('keydown', e => {
    if (e.code !== 'Tab' || kCap || padShown('upd')) return;
    const el = menuPanel();
    if (!el || ['acg', 'itg'].includes(el.id)) return;
    const controls = [...el.querySelectorAll(menuButtons)].filter(c => !c.disabled && c.tabIndex >= 0 && c.getClientRects().length);
    if (!controls.length) return;
    const first = controls[0],
      end = controls[controls.length - 1];
    if (!controls.includes(document.activeElement) || document.activeElement === (e.shiftKey ? first : end)) {
      e.preventDefault();
      (e.shiftKey ? end : first).focus();
    }
  });
}
function padCands() {
  const out = [];
  for (const e of document.querySelectorAll('button,a[href],input:not([type="hidden"]),select,textarea,[tabindex]')) {
    if (e.disabled || e.tabIndex < 0) continue;
    const r = e.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) continue;
    if (
      e.checkVisibility
        ? !e.checkVisibility({ checkOpacity: true, visibilityProperty: true })
        : !e.offsetParent && getComputedStyle(e).position !== 'fixed'
    )
      continue;
    if (padTop(e)) out.push(e);
  }
  const dialog = menuPanel();
  if (dialog) return out.filter(e => dialog.contains(e) || e.closest('#upd'));
  return out;
}
function padFocus(e) {
  document.body.classList.add('padnav');
  try {
    e.focus({ preventScroll: true });
    if (!e.closest('#stg .sthd')) e.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  } catch (x) {}
}
function padStart(cs) {
  const pz = $('pz');
  /* 2.77: the Item guide on top: its open item, else its first */
  if ($('itg').style.display === 'block') {
    const g = cs.filter(e => $('itg').contains(e) && e.classList.contains('igi'));
    if (g.length) return g.find(e => e.getAttribute('aria-expanded') === 'true') || g[0];
  }
  return (
    (cs.includes($('go')) && $('go')) ||
    (menuOpen && cs.find(e => pz.contains(e))) ||
    ($('win').style.display === 'block' && cs.find(e => $('win').contains(e))) ||
    cs.slice().sort((a, b) => {
      const p = a.getBoundingClientRect(),
        q = b.getBoundingClientRect();
      return p.top - q.top || p.left - q.left;
    })[0]
  );
}
function padMove(d, kb) {
  const cur = document.activeElement;
  if (
    cur?.id === 'alRows' &&
    !menuPanel() &&
    ((d === 'u' && cur.scrollTop > 0) || (d === 'd' && cur.scrollHeight > cur.clientHeight + cur.scrollTop + 1))
  ) {
    cur.scrollBy(0, d === 'u' ? -52 : 52);
    return;
  }
  if (cur && cur.type === 'range' && (d === 'l' || d === 'r') && document.body.classList.contains('padnav')) {
    d === 'r' ? cur.stepUp() : cur.stepDown();
    cur.dispatchEvent(new Event('input', { bubbles: true }));
    cur.dispatchEvent(new Event('change', { bubbles: true }));
    return;
  }
  const cs = padCands();
  if (!cs.length) return;
  if (!cur || cur === document.body || !cs.includes(cur) || !document.body.classList.contains('padnav')) {
    /* the keyboard (2.69): a button the mouse or Tab already picked just gets the ring, so the next press moves on from there */
    padFocus(kb && cur && cs.includes(cur) ? cur : padStart(cs));
    return;
  }
  /* A live score row or a taller description must not redirect a move between
     ride tiles onto a difficulty button. Vertical moves stay within the tile. */
  if (cur.closest('#mtiles') && $('tdu').getBoundingClientRect().left > $('tgo').getBoundingClientRect().left) {
    const neighbor =
      (cur === $('go') || cur === $('itgb')) && d === 'r'
        ? $('duel')
        : cur === $('duel') && d === 'l'
          ? $('itgb')
          : cur === $('duel') && d === 'u'
            ? document.querySelector('#tdu .diff [aria-pressed=true]')
            : null;
    if (neighbor && cs.includes(neighbor)) return padFocus(neighbor);
  }
  /* like a console menu: the nearest button straight that way (overlapping across), else the nearest within 45 degrees, else stay */
  const a = cur.getBoundingClientRect(),
    ax = a.left + a.width / 2,
    ay = a.top + a.height / 2,
    hz = d === 'l' || d === 'r';
  let best = null,
    bs = 1e9,
    beam = false;
  for (const e of cs) {
    if (e === cur) continue;
    const r = e.getBoundingClientRect(),
      dx = r.left + r.width / 2 - ax,
      dy = r.top + r.height / 2 - ay,
      along = d === 'r' ? dx : d === 'l' ? -dx : d === 'd' ? dy : -dy,
      side = hz ? Math.abs(dy) : Math.abs(dx),
      inBeam = hz ? r.top < a.bottom - 1 && r.bottom > a.top + 1 : r.left < a.right - 1 && r.right > a.left + 1;
    if (along <= 2 || (!inBeam && side > along)) continue;
    if (beam && !inBeam) continue;
    const s = along + side * (inBeam ? 0.5 : 2.5);
    if ((inBeam && !beam) || s < bs) {
      bs = s;
      best = e;
      beam = beam || inBeam;
    }
  }
  /* 2.71.3: inside a panel (the pause menu, Settings, the leaderboards...), when nothing is within 45 degrees, the nearest button that
     way at all, so none is out of reach: the pause menu's Call riders on Discord sat below and to the left of the last Remove, and no
     press led to it. The main menu keeps "else stay" (down from Play does not jump across the screen). */
  const box = !best && cur.closest(['#pz', '#win', '#tnp', ...Object.keys(PNL)].map(k => '#' + k.replace(/^#/, '')).join(','));
  if (box)
    for (const e of cs) {
      if (e === cur || !box.contains(e)) continue;
      const r = e.getBoundingClientRect(),
        dx = r.left + r.width / 2 - ax,
        dy = r.top + r.height / 2 - ay,
        along = d === 'r' ? dx : d === 'l' ? -dx : d === 'd' ? dy : -dy,
        side = hz ? Math.abs(dy) : Math.abs(dx);
      if (along > 2 && along + side < bs) {
        bs = along + side;
        best = e;
      }
    }
  if (best) padFocus(best);
}
function padPress() {
  const cur = document.activeElement;
  if (!cur || cur === document.body || !document.body.classList.contains('padnav') || !padCands().includes(cur)) {
    padMove('d');
    return;
  }
  if (cur.tagName === 'INPUT' && /^(text|search|password|email|number)$/.test(cur.type)) return;
  cur.click();
}
/* ---- the keyboard in menus (2.69), the same way: the arrow keys or W A S D move between buttons (left and right move a slider),
   Enter or Space presses the one with the ring. The first press shows the ring on Play (or on the button already picked). While you
   ride the keys stay with the bike; a key set in Settings for something that works in menus (chat, mute...) keeps doing that. ---- */
const KNAV = { ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r' };
const kText = t =>
  !!t &&
  (t.isContentEditable ||
    t.tagName === 'TEXTAREA' ||
    t.tagName === 'SELECT' ||
    (t.tagName === 'INPUT' && !/^(range|checkbox|radio|button|submit|reset|color)$/.test(t.type)));
/* the end-of-match card stays up for 7 seconds while the bikes ride on, so a living bike keeps the keys */
const kRiding = () =>
  padRiding() || (run && P.alive && !menuOpen && !paused && !GAR.on && !kDialog() && !padShown('acg') && !padShown('upd'));
addEventListener('keydown', e => {
  if (kCap || e.metaKey || e.ctrlKey || e.altKey || kText(e.target) || kRiding()) return;
  if (e.code !== 'Escape') menuInputSet('keys');
  const d = KNAV[e.code],
    a = KM[nk(e.code)],
    cur = document.activeElement,
    ring = document.body.classList.contains('padnav');
  if (e.repeat && (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space')) {
    e.preventDefault();
    return;
  }
  if (d) {
    if (a && !/^(L|R|B|IT)$/.test(a)) return;
    /* a slider the mouse picked keeps the arrows for itself; the news box's dots flip its cards */
    if ((d === 'l' || d === 'r') && cur && (cur.type === 'range' ? !ring : !!(cur.closest && cur.closest('.fnav')))) return;
    e.preventDefault();
    padMove(d, true);
  } else if (
    (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') &&
    ring &&
    !e.repeat &&
    cur &&
    cur !== document.body &&
    padCands().includes(cur)
  ) {
    e.preventDefault();
    padPress();
  }
});
/* ---- the poll, once a frame from loop() ---- */
function padPoll() {
  const g = padGet();
  if (!g) {
    if (PAD.on) padLost();
    return;
  }
  if (!PAD.on) padFound(g);
  const b = g.buttons,
    dn = i => !!b[i] && (b[i].pressed || b[i].value > (i === PB.LT || i === PB.RT ? 0.3 : 0.5)),
    now_ = performance.now(),
    st = { x: +g.axes[0] || 0, y: +g.axes[1] || 0 },
    hit = i => dn(i) && !PAD.prev[i];
  /* the left stick works as a D-pad: past 0.6 it is pressed, back under 0.35 it lets go */
  const stick = (v, was) => (was && Math.sign(v) === was && Math.abs(v) > 0.35 ? was : Math.abs(v) > 0.6 ? Math.sign(v) : 0);
  const sx = stick(st.x, PAD.sx),
    sy = stick(st.y, PAD.sy),
    sxHit = sx && sx !== PAD.sx,
    syHit = sy && sy !== PAD.sy;
  for (const i of [...PAD.used]) if (!dn(i)) PAD.used.delete(i);
  if (sxHit || syHit || b.some((x, i) => dn(i) && !PAD.prev[i])) menuInputSet('pad');
  if (padRiding()) {
    const ts0 = g.timestamp,
      ts = ts0 > 0 && ts0 <= now_ + 5 && now_ - ts0 < 500 ? ts0 : now_;
    if (hit(PB.LEFT) || hit(PB.LB) || (sxHit && sx < 0)) qTurn(1, ts);
    if (hit(PB.RIGHT) || hit(PB.RB) || (sxHit && sx > 0)) qTurn(-1, ts);
    PAD.boost = [PB.A, PB.RT, PB.LT].some(i => dn(i) && !PAD.used.has(i));
    if (hit(PB.A) && !PAD.used.has(PB.A)) {
      if (duel && duelOver) duelNew();
      else if (specOn && !P.alive && !duel) specStop();
    }
    if (hit(PB.X) || hit(PB.DOWN)) itemUse(); /* 2.69: D-pad down too, like the down arrow */
    if (hit(PB.Y) && !P.alive && !duel) specOn ? specStep(1) : specStart();
    if (hit(PB.VIEW) && !duel) {
      showLB(true);
      PAD.lb = true;
    }
    if (hit(PB.MENU)) padKey('Escape');
    if (hit(PB.B) && pnlOpen().some(id => id !== 'lb')) padKey('Escape');
  } else {
    PAD.boost = false;
    let d = '';
    if (dn(PB.UP) || sy < 0) d = 'u';
    else if (dn(PB.DOWN) || sy > 0) d = 'd';
    else if (dn(PB.LEFT) || sx < 0) d = 'l';
    else if (dn(PB.RIGHT) || sx > 0) d = 'r';
    if (!d) PAD.repD = '';
    else if (d !== PAD.repD) {
      PAD.repD = d;
      PAD.rep = now_ + 380;
      padMove(d);
    } else if (now_ >= PAD.rep) {
      PAD.rep = now_ + 120;
      padMove(d);
    }
    if (hit(PB.A) && !hit(PB.B) && !hit(PB.MENU)) {
      PAD.used.add(PB.A);
      padPress();
    }
    if (hit(PB.B)) {
      PAD.used.add(PB.B);
      padKey('Escape');
    }
    if (hit(PB.MENU) && !hit(PB.B)) {
      PAD.used.add(PB.MENU);
      if (!run && !pnlOpen().length && padShown('ov') && $('go') && padCands().includes($('go'))) $('go').click();
      else padKey('Escape');
    }
  }
  if (PAD.lb && !dn(PB.VIEW)) {
    PAD.lb = false;
    showLB(false);
  }
  for (let i = 0; i < b.length; i++) PAD.prev[i] = dn(i);
  PAD.sx = sx;
  PAD.sy = sy;
}
function padFound(g) {
  PAD.on = true;
  PAD.nm = padName(g);
  /* 2.77: a PlayStation pad (Sony's vendor id 054c): its bottom button (Cross, the game's A) boosts and Square uses the item */
  PAD.ps = /054c|dualsense|dualshock|playstation/i.test(String((g && g.id) || ''));
  PAD.prev = [];
  menuInputSet('pad');
  banner(
    'Controller connected: ' + PAD.nm + '. Settings lists its buttons.',
    3500
  ); /* 2.65.1: a banner, as say() cannot be seen on the menu */
  kHow();
  if (padShown('stg') && stTab === 'controls') renderSet();
}
function padLost() {
  PAD.on = false;
  PAD.boost = false;
  PAD.act = false;
  if (menuInput === 'pad') menuInputSet(IS_MOBILE ? 'touch' : 'keys');
  if (PAD.lb) {
    PAD.lb = false;
    showLB(false);
  }
  banner('Controller disconnected', 2600);
  kHow();
  if (padShown('stg') && stTab === 'controls') renderSet();
}
/* the mouse or a key takes over again: the controller's focus ring goes */
['pointerdown', 'mousemove'].forEach(n =>
  addEventListener(
    n,
    e => {
      if (n === 'mousemove' && !(e.movementX || e.movementY)) return;
      if (n === 'pointerdown') menuInputSet(e.pointerType === 'touch' ? 'touch' : 'keys');
      document.body.classList.remove('padnav');
    },
    { passive: true, capture: true }
  )
);
/* Show the active device's controls, including PlayStation button names. */
function padHow(h) {
  if (!PAD || !PAD.on) return;
  for (const [key, action] of [
    ['D-pad', 'turn'],
    [PAD.ps ? 'Cross' : 'A', 'boost'],
    [PAD.ps ? 'Square' : 'X', 'use item'],
    [PAD.ps ? 'Circle' : 'B', 'back']
  ]) {
    const group = mkEl('span', 'kg');
    group.append(mkEl('kbd', '', key), mkEl('i', '', action));
    h.append(group);
  }
}
/* Settings, under Controls */
const PAD_MAP = [
  ['Turn left / right', 'D-pad, LB / RB (L1 / R1) or the left stick'],
  ['Boost', 'A (Cross), RT or LT (R2 or L2)'],
  ['Use item', 'X (Square) or D-pad down. Press again to cancel Turbo.'],
  ['Watch a rider', 'Y (Triangle) after a derez'],
  ['Ride again', 'A while watching'],
  ['Leaderboard', 'hold View (Share)'],
  ['Pause, resume', 'Menu (Options)'],
  ['In menus', 'D-pad or stick to move, A to press, B (Circle) to go back']
];
function padSettings() {
  const w = mkEl('div', 'padset');
  w.append(
    mkEl('h2', 'sub', 'Controller'),
    mkEl(
      'p',
      '',
      PAD.on
        ? 'Connected: ' + PAD.nm + '.'
        : 'Plug in or pair a controller (Xbox, PlayStation and most others), then press any button on it.'
    )
  );
  const t = mkEl('div', 'padmap');
  for (const [a, k] of PAD_MAP) t.append(mkEl('span', '', a), mkEl('b', '', k));
  w.append(t);
  return w;
}

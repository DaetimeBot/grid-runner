/* ===== the menu card box (2.51): the info cards on the main menu (Level Rush, Double XP week, prime time, coins, new rewards,
   tournaments starting, tips) share one box and show one at a time, with dots and arrows, a swipe on phones, and a slow
   turn on their own. Each card keeps its own code and its hidden attribute; this only picks which one is on top. The others stay in place,
   see-through and inert, so the box is as tall as its tallest card and the Play button under it never jumps. ===== */
var FD = { i: '', ids: [], urg: [], key: '', at: 0, hold: 0, menu: false, sx: null, sy: 0 };
const FD_MS = 9000; /* each card stays this long before the next one */
/* a card's text in two lengths: the long one on computers, the short one on small screens (see .flg / .fsm in menus.css) */
function fdTx(long, short) {
  const s = mkEl('small');
  s.append(mkEl('span', 'flg', long), mkEl('span', 'fsm', short));
  return s;
}
/* which card comes first, lowest first. Urgent ones (3 or less) also come to the front the moment they appear. */
function fdRank(e) {
  switch (e.id) {
    case 'tsa':
      return 0; /* a tournament you are in starts soon */
    case 'evb':
      return e.classList.contains('rdy') ? 1 : 4; /* Level Rush: a reward to redeem, or the event */
    case 'prm':
      return e.classList.contains('on') ? 1.5 : 8; /* prime time now, or when it is */
    case 'nwr':
      return 3; /* new rewards */
    case 'dlk':
      return e.classList.contains('cw') ? 2.5 : 5; /* link Discord (2.78: urgent while coins wait for the link), or challenges */
    case 'dxp':
      return 7;
    default:
      return 9; /* tips */
  }
}
const fdCards = () => {
  const f = $('mfeed');
  return f ? [...f.children].filter(e => !e.classList.contains('fnav')) : [];
};
const fdList = () =>
  fdCards()
    .filter(e => !e.hidden && getComputedStyle(e).display !== 'none')
    .sort((a, b) => fdRank(a) - fdRank(b));
const fdName = e => {
  const b = e.querySelector('b');
  const t = ((b || e).textContent || '').trim().toLowerCase();
  return t ? t[0].toUpperCase() + t.slice(1) : 'Card';
};
/* put a card on top: only it can be seen, tapped or read by a screen reader */
function fdMark(id) {
  for (const e of fdCards()) {
    const on = e.id === id;
    e.toggleAttribute('data-fon', on);
    e.inert = !on;
  }
  const f = $('mfeed');
  if (f)
    f.querySelectorAll('.fdot').forEach(d => {
      const on = d.dataset.k === id;
      d.classList.toggle('on', on);
      d.setAttribute('aria-current', on ? 'true' : 'false');
    });
}
function fdShow(id) {
  if (id && !FD.ids.includes(id)) return; /* not in the box (hidden, or the tip on a phone) */
  FD.i = id;
  FD.at = Date.now();
  fdMark(id);
}
function fdGo(step, user) {
  const n = FD.ids.length;
  if (n < 2) return;
  const k = Math.max(0, FD.ids.indexOf(FD.i));
  fdShow(FD.ids[(k + step + n) % n]);
  if (user) FD.hold = Date.now() + 30000; /* someone flipping by hand: no turning on its own for a while */
}
const FD_ARW = d =>
  '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
  d +
  '"/></svg>';
/* refresh after a card shows, hides or changes. top: start again from the most important card (the menu just came back). */
function fdSync(top) {
  const f = $('mfeed');
  if (!f) return;
  const L = fdList(),
    ids = L.map(e => e.id),
    urg = L.filter(e => fdRank(e) <= 3).map(e => e.id),
    nu = urg.find(id => !FD.urg.includes(id));
  let cur = FD.i;
  if (top || !ids.includes(cur)) cur = ids[0] || '';
  else if (nu) cur = nu;
  FD.urg = urg;
  FD.ids = ids;
  f.hidden = !ids.length;
  f.classList.toggle('one', ids.length < 2);
  const nav = f.querySelector('.fnav'),
    key = ids.join();
  if (nav && key !== FD.key) {
    FD.key = key;
    nav.textContent = '';
    const pv = btn('', () => fdGo(-1, true), 'fpv'),
      nx = btn('', () => fdGo(1, true), 'fnx'),
      dots = mkEl('span', 'fdots');
    pv.setAttribute('aria-label', 'Previous card');
    nx.setAttribute('aria-label', 'Next card');
    pv.innerHTML = FD_ARW('M10 3L5 8l5 5');
    nx.innerHTML = FD_ARW('M6 3l5 5-5 5');
    for (const e of L) {
      const d = btn(
        '',
        () => {
          fdShow(e.id);
          FD.hold = Date.now() + 30000;
        },
        'fdot'
      );
      d.dataset.k = e.id;
      d.setAttribute('aria-label', fdName(e));
      d.title = fdName(e);
      dots.append(d);
    }
    nav.append(pv, dots, nx);
  }
  if (cur !== FD.i) fdShow(cur);
  else fdMark(cur);
  /* 2.71.4: a banner already up moves onto the dots (a first visit's "Exclusive unlocked" comes before the cards are made) */
  if ($('pk').style.opacity === '1') pkAt($('pk'));
}
/* phones held upright: the tip stays under the ride cards (as in 2.46), out of the box. Tips change length every few seconds, and on a
   small phone the longest is the tallest card, so in the box it would make Play move. */
const FD_PH = matchMedia('(max-width: 860px) and (min-height: 521px)');
function fdLayout() {
  const t = $('tip'),
    f = $('mfeed'),
    h = $('modeHead');
  if (!t || !f || !h) return;
  if (FD_PH.matches && t.parentElement === f) {
    /* Match tab order to the phone layout. New events, coin balances and
       guest prompts can now appear without moving any of the game modes. */
    $('mtiles').after($('mgst'), $('mcoin'), f, t);
    $('rideActions').before($('itgb'));
    t.inert = false;
    t.removeAttribute('data-fon');
  } else if (!FD_PH.matches && t.parentElement !== f) {
    $('mcard').append($('mgst'), $('mcoin'));
    $('alive').after($('itgb'));
    h.before(f);
    f.insertBefore(t, f.querySelector('.fnav'));
  }
}
{
  const f = $('mfeed');
  if (f) {
    /* a card shown, hidden, restyled, added or removed: refresh (changes inside a card or to the dots do not count) */
    new MutationObserver(ms => {
      if (ms.some(m => (m.type === 'childList' ? m.target === f : m.target.parentElement === f && !m.target.classList.contains('fnav'))))
        fdSync();
    }).observe(f, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'class'] });
    /* a sideways swipe flips cards on phones; an up or down swipe still scrolls the menu */
    f.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse') return;
      FD.sx = e.clientX;
      FD.sy = e.clientY;
      FD.hold = Date.now() + 30000;
    });
    f.addEventListener('pointerup', e => {
      if (FD.sx == null) return;
      const dx = e.clientX - FD.sx,
        dy = e.clientY - FD.sy;
      FD.sx = null;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) fdGo(dx < 0 ? 1 : -1, true);
    });
    f.addEventListener('pointercancel', () => (FD.sx = null));
    f.querySelector('.fnav').addEventListener('keydown', e => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      fdGo(e.key === 'ArrowLeft' ? -1 : 1, true);
    });
    /* turn to the next card now and then, but not while the pointer is on the box, a key has focus in it, someone just flipped it,
       the menu is not showing, or the rider asked for less motion */
    setInterval(() => {
      const ov = $('ov'),
        on = !!ov && ov.style.display !== 'none' && !run,
        now = Date.now();
      if (on && !FD.menu) fdSync(true);
      FD.menu = on;
      if (f.matches(':hover') || f.querySelector(':focus-visible')) {
        FD.at = now;
        return;
      }
      if (!on || document.hidden || FD.ids.length < 2 || now < FD.hold) return;
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      if (now - FD.at >= FD_MS) fdGo(1);
    }, 1000);
    FD_PH.addEventListener('change', () => {
      fdLayout();
      fdSync();
    });
    fdLayout();
    fdSync(true);
  }
}

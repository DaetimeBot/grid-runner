/* Reach and duration constants are shared with the game. The quick card always uses ITM. */
const ITG_MPH = v => Math.round(v * 2.23694);
const ITG = [
  null,
  {
    c: ['2.5 s top speed', 'Full boost bar', 'Use again to cancel'],
    l:
      'Turbo refills your boost bar and takes you to ' +
      ITG_MPH(BST) +
      ' mph for up to 2.5 seconds without draining it. A Pulse can still slow you.',
    t: 'Use the item again to end Turbo before a turn or to pick up another box. On a phone, tap Cancel.'
  },
  {
    c: [SHIELD_S + ' seconds', 'Blocks 1 hit', 'Avoid towers and edges'],
    l:
      'Your next light wall, Mine, Laser or Pulse hit consumes the shield. Even a Pulse at the edge of its ' +
      PULR +
      '-unit range can spend it. Towers and the arena edge are still fatal.',
    t: 'Check the timer under your score before crossing a trail. A shield from a streak lasts until it blocks a hit.'
  },
  {
    c: ['3 seconds', 'Through light walls', 'Avoid towers and edges'],
    l: 'Cross any light wall for 3 seconds. Mines, Lasers and Pulse blasts cannot hit you. Towers and the arena edge are still fatal.',
    t: 'Watch the Phase timer under your score. When it turns orange, you have one second or less to reach open ground.'
  },
  {
    c: ['Lands ' + MINED + ' ahead', 'Lasts ' + MINEL + ' s', 'Up to 3 out', 'Safe for you'],
    l:
      'The white ring marks the landing spot ' +
      MINED +
      ' units ahead, pulled back near a tower or edge. Your white Mines are safe for you. Red Mines belong to rivals. A fourth Mine replaces your oldest.',
    t: 'Drop one in a gap as a rider follows you through. Shield and Phase let you cross a rival’s Mine.'
  },
  {
    c: ['Derez within ' + PULK, 'Slow within ' + PULR, 'Field ' + PZT + ' s'],
    l:
      'Riders within ' +
      PULK +
      ' units are derezzed. Up to ' +
      PULR +
      ' units away, the Pulse slows them, blocks boost for ' +
      PULS +
      ' seconds and drains ' +
      PULD * 100 +
      '% of a boost bar. A Shield or Phase blocks the blast.',
    t:
      'Fire as a rival closes in. Your blue field slows other riders within ' +
      SZR +
      ' units for another ' +
      PZT +
      ' seconds. You can ride through it freely.'
  },
  {
    c: [LZL + ' ahead', 'Blocked by towers', 'First rider only'],
    l:
      'The beam travels up to ' +
      LZL +
      ' units through light walls. It stops at a tower or the first rider in its path. A Shield, Phase or spawn protection can save that rider.',
    t: 'Line up behind your rival and wait until you have a clear lane. A second rider behind them is safe.'
  },
  {
    c: ['Erase your trail', 'Cross trails for 1 s'],
    l: 'Clear your whole trail and cross any light wall for one second. Other riders keep their walls. Mines, towers and edges are still dangerous.',
    t: 'Use it just before a crossing. Erasing your wall can also free a rival you had boxed in.'
  },
  {
    c: ['Half speed', AIR_BRAKE_S + ' second'],
    l: 'Slow to half speed for one second while you steer. Your bike keeps moving and every obstacle still counts.',
    t: 'Tap it before a tight turn to line up the exit, or let a rider alongside you move ahead.'
  },
  {
    c: [BLINK_D + ' ahead', 'Safe landing only'],
    l:
      'Jump ' +
      BLINK_D +
      ' units straight ahead, crossing light walls and clearing your old trail. Towers block the jump. If the landing is unsafe, you keep Blink.',
    t: 'Face the open lane beyond a wall first. You keep your heading after you land.'
  },
  {
    c: ['1 rescue', CHANCE_S + ' seconds'],
    l:
      'Use the item to arm a rescue for ' +
      CHANCE_S +
      ' seconds. A fatal hit during that time moves you to a clear spot. The rescue is then spent.',
    t: 'Arm it before you enter traffic. Watch its timer under your score so you know how long you have cover.'
  },
  {
    c: ['Reach ' + BREAK_D, 'Radius ' + BREAK_R, BREAK_S + ' seconds'],
    l:
      'Open a gap in a light wall up to ' +
      BREAK_D +
      ' units ahead. The gap lasts ' +
      BREAK_S +
      ' seconds. If there is no trail in range, you keep the item.',
    t: 'Aim at the trail you want to cross and turn clear before the gap closes. Other riders can use the gap too.'
  },
  {
    c: [CHARGE_S + ' seconds', 'Free boost'],
    l:
      'Overcharge refills your bar. Use your usual boost control for ' +
      CHARGE_S +
      ' seconds without spending energy. You choose when to speed up and when to coast.',
    t: 'Boost across open lanes, release for turns, then boost again while the timer is running.'
  }
];
const ITG_INTRO = 'Ride through a rainbow ? box. One of 12 items lands in your slot after a 0.35-second roll.',
  ITG_DZ = 'Derez means knocked out. You return to the grid a moment later.',
  ITG_GOOD = [
    'You hold one item at a time. You lose it when you are derezzed or the match ends.',
    BXN +
      ' boxes share the grid. Some move between rounds. White squares on the minimap mark nearby boxes. A taken box normally returns in ' +
      BXR +
      ' seconds.',
    'Bots can pick up and use items too. No items in Claude duels, tournaments or arenas with items switched off.',
    'The chances below each item are estimates. Your position and score gap both affect the roll. You cannot roll the same item three times in a row.',
    'To hide pickup notices, switch off Item pickup pop-ups under Gameplay in Settings. You can still open this guide from Pause.'
  ],
  ITG_FOOT = 'Towers and the arena edge always stop your bike, even during Phase.',
  ITG_LIVE = 'The game is still running. Your bike keeps riding while this is open.';
/* small top-down pictures for the three items where distance matters, drawn to scale from the constants */
function itgDg(i) {
  const f = 'font-family="Orbitron,Segoe UI,Arial,sans-serif" font-size="10"';
  if (i === 4)
    return `<svg class="dg" viewBox="0 0 300 96" aria-hidden="true" ${f}>
<path d="M6 72H64V22" fill="none" stroke="#19e6ff" stroke-width="3" stroke-linejoin="round"/><path d="M64 10l-6 11h12z" fill="#fff"/>
<path d="M70 72H138" stroke="#dfeaf2" stroke-width="1.5" stroke-dasharray="4 4"/><text x="102" y="64" fill="#dfeaf2" text-anchor="middle">${MINED} units</text>
<circle cx="160" cy="72" r="20" fill="rgba(191,230,255,.14)" stroke="#fff" stroke-width="2.5"/><path d="M160 63l6 9-6 9-6-9z" fill="#dfeaf2" stroke="#fff" stroke-width="1"/>
<path d="M292 72H190" stroke="#ff7a18" stroke-width="3"/><path d="M184 72l11-6v12z" fill="#ff7a18"/>
<text x="8" y="91" fill="#cfeefa">1. drop it</text><text x="72" y="26" fill="#cfeefa">2. turn away</text>
<text x="160" y="45" fill="#dfeaf2" text-anchor="middle">lasts ${MINEL} s</text><text x="241" y="62" fill="#ffc48f" text-anchor="middle">rival: derezzed</text></svg>`;
  if (i === 5) {
    /* the two rings use the same scale */
    const r1 = 40,
      r0 = Math.round((r1 * PULK) / PULR);
    return `<svg class="dg" viewBox="0 0 300 96" aria-hidden="true" ${f}>
<circle cx="62" cy="48" r="${r1}" fill="rgba(92,242,255,.08)" stroke="#5cf2ff" stroke-width="2"/>
<circle cx="62" cy="48" r="${r0}" fill="rgba(255,77,109,.28)" stroke="#ff4d6d" stroke-width="2"/><path d="M62 41l-5 9h10z" fill="#fff"/>
<circle cx="73" cy="38" r="3.5" fill="#ff7a18"/><path d="M69 34l8 8M77 34l-8 8" stroke="#fff" stroke-width="1.4"/><circle cx="92" cy="70" r="3.5" fill="#ff7a18"/>
<rect x="128" y="14" width="12" height="12" rx="2" fill="rgba(255,77,109,.35)" stroke="#ff4d6d"/><text x="148" y="24" fill="#ffb3c0">${PULK} units: derezzed</text>
<rect x="128" y="40" width="12" height="12" rx="6" fill="rgba(92,242,255,.15)" stroke="#5cf2ff"/><text x="148" y="50" fill="#bff8ff">${PULR} units: slowed ${PULS} s</text>
<rect x="128" y="66" width="12" height="12" rx="6" fill="rgba(60,120,255,.35)" stroke="#6c9bff"/><text x="148" y="76" fill="#c9d8ff">field: slows for ${PZT} s</text></svg>`;
  }
  if (i === 6)
    return `<svg class="dg" viewBox="0 0 300 84" aria-hidden="true" ${f}>
<path d="M8 38v12l13-6z" fill="#fff"/><path d="M23 44H151" stroke="#ff3df2" stroke-width="4"/>
<path d="M80 28V60" stroke="#ff7a18" stroke-width="3"/>
<path d="M152 44l13-6v12z" fill="#ff7a18"/><path d="M152 35l13 18M163 35l-13 18" stroke="#fff" stroke-width="1.5"/>
<path d="M244 44l13-6v12z" fill="#ff7a18" opacity=".8"/>
<text x="8" y="16" fill="#ffb3f9">Reach up to ${LZL} units</text><text x="80" y="76" fill="#cfeefa" text-anchor="middle">light wall</text>
<text x="158" y="76" fill="#ffb3f9" text-anchor="middle">derezzed</text>
<text x="250" y="76" fill="#cfeefa" text-anchor="middle">safe</text></svg>`;
  return '';
}
const itgCol = i => hx(ITM[i][1]);
const itgIc = i =>
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  ITI[i] +
  '</svg>';
const ITG_CV =
  '<svg class="igcv" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M3 6l5 5 5-5"/></svg>';
/* the chance of each item from a box, from the real roll weights (ITW: [leader, last place]) */
function itgPct(i, b) {
  let t = 0;
  for (let j = 1; j < ITW.length; j++) t += ITW[j] ? ITW[j][b] : 0;
  return Math.round((ITW[i][b] * 100) / t);
}
/* the controller's item button: Square on a PlayStation pad (where X, the bottom button, boosts), else X */
const itPadBtn = () => (PAD && PAD.ps ? 'Square' : 'X');
/* the label the item slot shows: X (SQUARE on a PlayStation pad) for a rider on a controller, TAP on a phone, else the item key (F, or the down arrow) */
function itLbl() {
  if (PAD && PAD.act) return PAD.ps ? 'SQUARE' : 'X';
  if (IS_MOBILE) return 'TAP';
  const k = itKey();
  return k ? kLabel(k) : '';
}
/* how to use an item, for the device in use */
function itgHow() {
  if (PAD && PAD.act) return 'Use it: press ' + itPadBtn() + ' or D-pad ↓';
  if (IS_MOBILE) return 'Use it: tap the item button (it says TAP)';
  const l = KB.IT.filter(Boolean).map(kLabel);
  if (!l.length) return 'Use it: set a key in Settings, Controls' + (PAD && PAD.on ? ', or press ' + itPadBtn() + ' on a controller' : '');
  return (
    'Use it: press ' +
    (l.length > 1 ? l.slice(0, -1).join(', ') + ' or ' + l[l.length - 1] : l[0]) +
    (PAD && PAD.on ? ', or ' + itPadBtn() + ' on a controller' : '')
  );
}
let itgOpen = 0,
  itgBack = null,
  itgLast = 0;
const itgVis = () => $('itg').style.display === 'block';
function itgShow(on, id) {
  const L = $('itg');
  if (!on) {
    if (!itgVis()) return;
    L.style.display = 'none';
    itgOpen = 0;
    let b = itgBack;
    itgBack = null;
    /* the button that opened it may be gone (a menu tip that rotated): the guide's own menu button then */
    if (!b || !b.isConnected || !b.getClientRects().length || b.closest('[inert]'))
      b = run
        ? [...$('pz').querySelectorAll('button')].find(x => x.textContent === 'Item guide' && x.getClientRects().length) || null
        : $('itgb');
    try {
      if (b) b.focus({ preventScroll: true });
    } catch (e) {}
    return;
  }
  if (!run) {
    prgShow(false);
    frShow(false);
    wnShow(false);
  }
  if (!itgVis()) itgBack = document.activeElement;
  sv('gr-itg', '1');
  itgBadge();
  /* built fresh every time: the keys, the device and whether the game runs on can all change */
  const keep = L.querySelector('.pnxw');
  L.textContent = '';
  if (keep) L.append(keep);
  const h = mkEl('h2', '', 'Item boxes');
  h.id = 'itgh';
  L.append(h);
  /* with other riders in, the game runs on: the warning sits under the heading and stays in view while the guide scrolls */
  if (run && menuOpen && !paused) L.append(mkEl('p', 'nx igliv', ITG_LIVE));
  const top = mkEl('div', 'igtop'),
    cube = mkEl('span', 'igcube', '?'),
    tx = mkEl('div');
  cube.setAttribute('aria-hidden', 'true');
  tx.append(mkEl('p', '', ITG_INTRO), mkEl('p', 'iguse', itgHow()));
  top.append(cube, tx);
  L.append(
    top,
    mkEl('p', 'igdz', ITG_DZ),
    mkEl('p', 'iglead', (IS_MOBILE ? 'Tap' : 'Choose') + ' an item to see what it does and how to use it well.')
  );
  const list = mkEl('div', 'igl');
  for (let i = 1; i < ITM.length; i++) list.append(...itgRow(i));
  L.append(list);
  L.append(mkEl('h3', 'igh3', 'Good to know'));
  const ul = mkEl('ul', 'igg');
  for (const t of ITG_GOOD) ul.append(mkEl('li', '', t));
  L.append(ul, mkEl('p', 'ign', ITG_FOOT));
  const r = mkEl('div', 'lrow');
  r.append(btn('Close', () => itgShow(false), 'lbtn'));
  L.append(r);
  L.style.display = 'block';
  const sticky = L.querySelector('.igliv') || h;
  L.style.scrollPaddingTop = Math.round(parseFloat(getComputedStyle(L).paddingTop) + sticky.offsetHeight + 8) + 'px';
  L.scrollTop = 0;
  itgSet(id > 0 && id < ITM.length ? id : 0, true);
  setTimeout(() => {
    if (!itgVis()) return;
    try {
      const f = $('igi' + (itgOpen || 1));
      f && f.focus({ preventScroll: true });
    } catch (e) {}
  }, 60);
}
function itgRow(i) {
  const b = mkEl('button', 'igi');
  b.type = 'button';
  b.id = 'igi' + i;
  b.style.setProperty('--ic', itgCol(i));
  b.setAttribute('aria-expanded', 'false');
  b.setAttribute('aria-controls', 'igd' + i);
  const ic = mkEl('span', 'igic'),
    tx = mkEl('span', 'igt');
  ic.innerHTML = itgIc(i);
  tx.append(mkEl('b', '', ITM[i][0]), mkEl('span', '', ITM[i][2]));
  b.append(ic, tx);
  b.insertAdjacentHTML('beforeend', ITG_CV);
  b.onclick = () => itgSet(itgOpen === i ? 0 : i);
  const d = mkEl('div', 'igd'),
    g = ITG[i];
  d.id = 'igd' + i;
  d.hidden = true;
  d.style.setProperty('--ic', itgCol(i));
  const ch = mkEl('div', 'igch');
  for (const c of g.c) ch.append(mkEl('span', '', c));
  d.append(ch);
  const dg = itgDg(i);
  if (dg) d.insertAdjacentHTML('beforeend', dg);
  d.append(mkEl('p', '', g.l));
  const tp = mkEl('p', 'tp');
  tp.append(mkEl('b', '', 'USE IT WELL'), g.t);
  d.append(tp, mkEl('p', 'od', 'Base odds · ' + itgPct(i, 0) + '% leading · ' + itgPct(i, 1) + '% far behind'));
  return [b, d];
}
/* one item open at a time; opening the guide on an item puts that row at the top of the box */
function itgSet(i, first) {
  itgOpen = i;
  for (let j = 1; j < ITM.length; j++) {
    const b = $('igi' + j),
      d = $('igd' + j);
    if (!b || !d) continue;
    b.setAttribute('aria-expanded', j === i ? 'true' : 'false');
    d.hidden = j !== i;
  }
  const b = i && $('igi' + i);
  if (!b) return;
  const L = $('itg'),
    /* room at the top for the corner x and the live warning, which stay in view, so they never sit on the row's arrow */
    x = L.querySelector('.pnx'),
    gap = Math.max(x ? x.offsetHeight + 12 : 0, parseFloat(L.style.scrollPaddingTop));
  if (first) L.scrollTop = Math.max(0, b.offsetTop - gap);
  else {
    /* the open card fits under its row where it can */
    const lr = L.getBoundingClientRect(),
      d = $('igd' + i).getBoundingClientRect(),
      bt = b.getBoundingClientRect().top - lr.top;
    if (d.bottom > lr.bottom) L.scrollTop += Math.min(d.bottom - lr.bottom + 12, bt - gap);
    else if (bt < gap) L.scrollTop -= gap - bt;
  }
}
/* the NEW badge on the main menu button, until the guide has been opened once */
function itgBadge() {
  const n = $('itgb') && $('itgb').querySelector('.nw');
  if (n) n.hidden = ld('gr-itg') === '1';
}
$('itgb').onclick = () => itgShow(true);
itgBadge();
addEventListener(
  'keydown',
  e => {
    if (e.key !== 'Tab' || !itgVis()) return;
    const L = $('itg'),
      f = [...$('upd').querySelectorAll('button'), ...L.querySelectorAll('button')].filter(b => b.getClientRects().length);
    if (!f.length) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    const k = f.indexOf(document.activeElement),
      n = k < 0 ? (e.shiftKey ? f.length - 1 : 0) : (k + (e.shiftKey ? -1 : 1) + f.length) % f.length;
    f[n].focus();
  },
  true
);
/* the guide belongs to the menu it was opened from: when the ride carries on (Resume, a match starting...), it closes */
setInterval(() => {
  if (run && !menuOpen && itgVis()) itgShow(false);
}, 400);
/* ===== in a ride: the note beside the item slot, the first ITC_N times each item comes up (Tips in Settings turns it off) ===== */
const ITC_N = 3,
  ITC_S = 5;
let itcId = 0,
  itcT = 0,
  itcUp = false,
  itcN = false /* this note has been counted (gr-its): only once it is really seen */,
  itcSky = 0; /* upright phones: -1 above the slot, 1 in the sky, 0 not picked yet */
/* Older riders have seven digits. Keep those counters and start the new ones at zero. */
const itcSeen = () =>
  String(ld('gr-its') || '')
    .replace(/\D/g, '0')
    .padEnd(ITM.length - 1, '0')
    .slice(0, ITM.length - 1);
/* gr-its counts detailed cards per item. gr-itn also counts short notices, only up to the first three in total. */
let itcHits = Math.min(
  ITC_N,
  Math.max(
    +ld('gr-itn') || 0,
    [...itcSeen()].reduce((sum, n) => sum + +n, 0)
  )
);
function itcRecord() {
  if (itcHits >= ITC_N) return;
  itcHits++;
  sv('gr-itn', String(itcHits));
}
function itcDismiss() {
  itcHide();
  itcId = 0;
  const m = $('msg');
  if (m.hasAttribute('data-pickup')) {
    clearTimeout(mt);
    m.removeAttribute('data-pickup');
    m.textContent = '';
    m.style.opacity = 0;
  }
}
function itcDisable() {
  SET.pickups = false;
  sv('gr-set', JSON.stringify(SET));
  itcDismiss();
}
/* A rider can take their time in the pause menu. Gamepad directions and buttons stay with the bike during a ride. */
function itcPauseButton() {
  const guide = $('pz').querySelector('.itgp');
  $('pz').querySelector('.itcPause')?.remove();
  if (guide && SET.pickups && itcHits >= ITC_N) {
    guide.after(
      btn(
        'Hide pickup pop-ups',
        () => {
          itcDisable();
          itcPauseButton();
          guide.focus({ preventScroll: true });
        },
        'lbtn pzbt itcPause'
      )
    );
  }
}
/* Share one control between the card and the message. The rest of the note still lets taps turn the bike. */
const itcOff = btn('Hide pickup pop-ups', itcDisable, 'ui');
itcOff.id = 'itcOff';
itcOff.onpointerdown = e => e.preventDefault();
function itcMessage(text, ms, counted = false) {
  if (!SET.pickups) return;
  if (!counted && !menuOpen) itcRecord();
  say(text, ms, true);
  if (itcHits >= ITC_N) $('msgArea').append(itcOff);
}
/* called when a roll ends (itemStep): true if the note shows, so the short message is not needed */
function itcStart(i) {
  if (!SET.pickups || !i) return false;
  itcDismiss();
  if (!SET.tips) return false;
  if (+itcSeen()[i - 1] >= ITC_N) return false;
  itcN = false;
  itcId = i;
  itcT = now + ITC_S;
  return true;
}
const itcAct = () => {
  const k = itLbl();
  return PAD && PAD.act ? 'press ' + itPadBtn() : k === 'TAP' ? 'tap it' : k ? 'press ' + k : '';
};
const itcMore = () =>
  PAD && PAD.act
    ? 'More: press ' + (PAD.ps ? 'Options' : 'Menu') + ', then Item guide'
    : IS_MOBILE
      ? 'More: tap the ' + (humansIn() ? 'menu' : 'pause') + ' button at top right, then Item guide'
      : 'More: press Esc, then Item guide';
function itcCount() {
  if (itcN || !itcId) return;
  itcN = true;
  itcRecord();
  const s = itcSeen().split('');
  s[itcId - 1] = String(Math.min(9, +s[itcId - 1] + 1));
  sv('gr-its', s.join(''));
}
function itcHide() {
  const x = $('itc');
  if (x && !x.hidden) x.hidden = true;
  if (x) x.classList.remove('sky');
  itcUp = false;
  itcSky = 0;
}
/* every frame, from itmUi(), with the slot's own test for showing */
function itcTick(show) {
  const x = $('itc');
  if (!x || !itcId) return;
  if (!SET.pickups || !SET.tips) {
    itcHide();
    itcId = 0;
    return;
  }
  if (menuOpen || paused) {
    /* a menu is open (with other riders in, the game runs on under it): the note waits, and gets its full time once the menu closes */
    if (itcUp) itcHide();
    itcT = now + ITC_S;
    if (itm !== itcId) itcId = 0;
    return;
  }
  if (!show || itm !== itcId || now >= itcT) {
    itcHide();
    itcId = 0;
    return;
  }
  if (!itcUp) {
    itcUp = true;
    const i = itcId;
    x.style.setProperty('--ic', itgCol(i));
    x.textContent = '';
    const h = mkEl('span', 'ich');
    h.append(mkEl('b', '', ITM[i][0].toUpperCase()));
    const a = itcAct();
    if (a) h.append(mkEl('i', '', a));
    x.append(h, mkEl('span', 'icl', ITM[i][2]));
    if (ld('gr-itg') !== '1') x.append(mkEl('small', '', itcMore()));
    x.hidden = false;
    itcCount();
    if (itcHits >= ITC_N) x.append(itcOff);
  }
  if (!itcPlace(x)) {
    /* no room above the slot (a short phone held upright): the same words as a message instead */
    itcHide();
    itcCount();
    const a = itcAct().replace('tap it', 'tap the item');
    itcMessage(ITM[itcId][0] + ': ' + ITM[itcId][2] + (a ? '. ' + a[0].toUpperCase() + a.slice(1) : ''), 4000, true);
    itcId = 0;
  }
}
const itcKf = q =>
  [...$('kf').children].some(e => {
    const o = e.getBoundingClientRect();
    return o.width && o.right > q.left && o.left < q.right && o.bottom > q.top && o.top < q.bottom;
  });
/* beside the slot on computers and sideways phones. On upright phones above the slot when that stays below the bike (tall phones),
   else up in the sky under the message line: on most phones the slot sits close under the bike, and the note must not hide it. Never
   over the minimap or the killstreak perks. The upright spot is picked when the note appears, so it does not jump about. */
function itcPlace(x) {
  const r = $('itm').getBoundingClientRect(),
    W = document.documentElement.clientWidth,
    up = innerHeight > innerWidth && W <= 640;
  x.classList.toggle('up', up);
  x.classList.toggle('rt', !up);
  if (!up) {
    x.classList.remove('sky');
    itcSky = 0;
  }
  if (up) {
    /* the camera keeps your bike at 53-54% of the height on every upright phone measured (2.77): 55% leaves its wheels clear */
    const bike = innerHeight * 0.55;
    if (!itcSky) {
      let rt = W - 12;
      const pk = $('perks').getBoundingClientRect();
      if (pk.width && pk.bottom > r.top - 90 && pk.top < r.top) rt = Math.min(rt, pk.left - 8);
      x.style.maxWidth = Math.max(150, Math.min(230, rt - 12)) + 'px';
      x.style.top = 'auto';
      x.style.bottom = Math.round(innerHeight - r.top + 10) + 'px';
      const q = x.getBoundingClientRect();
      if (q.top >= bike + 24 && !itcKf(q)) {
        const lf = Math.round(Math.max(12, Math.min(rt - q.width, r.left + r.width / 2 - q.width / 2)));
        x.style.left = lf + 'px';
        x.style.setProperty('--ax', Math.round(r.left + r.width / 2 - lf - 5) + 'px');
        itcSky = -1;
        return true;
      }
      itcSky = 1;
    }
    /* a kill feed line that comes in under the note sends it up to the sky */
    if (itcSky < 0 && !itcKf(x.getBoundingClientRect())) return true;
    itcSky = 1;
    /* the sky: under the message line (and under a message that is up), centered */
    x.classList.add('sky');
    x.style.maxWidth = Math.min(300, W - 24) + 'px';
    x.style.bottom = 'auto';
    let top = innerHeight * 0.3;
    const m = $('msg');
    if (m.textContent && +getComputedStyle(m).opacity > 0.05) top = Math.max(top, m.getBoundingClientRect().bottom + 8);
    x.style.top = Math.round(top) + 'px';
    let q = x.getBoundingClientRect();
    const sm = x.querySelector('small');
    if (q.bottom > bike - 24 && sm) {
      sm.remove();
      q = x.getBoundingClientRect();
    }
    if (q.bottom > bike - 24) return false;
    x.style.left = Math.round((W - q.width) / 2) + 'px';
  } else {
    let lim = W - 12;
    for (const id of ['mm', 'perks']) {
      const o = $(id).getBoundingClientRect();
      if (o.width && o.left > r.right && o.bottom > r.top - 30 && o.top < r.bottom + 30) lim = Math.min(lim, o.left - 12);
    }
    const room = Math.round(lim - r.right - 12);
    if (room < 140) return false;
    x.style.maxWidth = Math.min(250, room) + 'px';
    x.style.bottom = 'auto';
    x.style.left = Math.round(r.right + 12) + 'px';
    x.style.top = Math.round(r.top + r.height / 2) + 'px';
  }
  return true;
}
/* ===== the white ring on the floor where a Mine you hold will land (mineSpot, so it is pulled back from towers and the edge too) ===== */
let MNP = null;
function mnpMk() {
  MNP = new T.Group();
  const m = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75, depthWrite: false, side: T.DoubleSide }),
    n = 16,
    a = (Math.PI * 2) / n;
  for (let k = 0; k < n; k++) {
    const g = new T.Mesh(new T.RingGeometry(MINER - 0.5, MINER, 6, 1, k * a, a * 0.55), m);
    g.rotation.x = -Math.PI / 2;
    MNP.add(g);
  }
  const dot = new T.Mesh(new T.CircleGeometry(0.8, 16), m);
  dot.rotation.x = -Math.PI / 2;
  MNP.add(dot);
  MNP.visible = false;
  S.add(MNP);
}
function mnpTick(show) {
  const on = show && itm === 4 && !itmPend && now >= itmRoll && P.alive;
  if (!on) {
    if (MNP) MNP.visible = false;
    return;
  }
  if (!MNP) mnpMk();
  const s = mineSpot(P.p.x, P.p.z, P.a);
  MNP.position.set(s[0], 0.15, s[1]);
  MNP.visible = true;
}

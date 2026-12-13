/* ===== Tips on the main menu (2.46): one tip at a time, a new one every 15 seconds (paused while the pointer is on it), and Next tip to skip.
   Tips that do not fit the rider are left out (Discord only for riders not linked, prime time only on the live site), and a tip can carry a
   button that opens the right place. TIPS is the list: [short label, text (a string or a function), optional [button text, action], optional
   test for whether it shows]. ===== */
const TIP_MS = 15000;
const primeAt = () => {
  try {
    return new Date(primeWin().s).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  } catch (e) {
    return '';
  }
};
const TIPS = [
  [
    'Link Discord',
    () =>
      'Link your rider in Settings to collect the casino coins you earn and spend them in the Garage shop' +
      (CHL.srv && CHL.srv.rp > 0 ? ' (every Public Arena match you win pays ' + (CHL.srv.rp | 0).toLocaleString() + ')' : '') +
      ', and jump up 10 levels right away.',
    ['Link now', () => acctGo(true)],
    () => LIVE && typeof DL !== 'undefined' && DL.linked === false
  ],
  [
    'Prime time',
    () =>
      'Every day at ' +
      (primeAt() || 'prime time') +
      ' your time, all XP is doubled for an hour (tripled during Double XP Week). That is when most riders are on.',
    null,
    () => LIVE
  ],
  ['Slipstream', "Ride close beside a rival's light wall to slipstream for a speed boost, then cut in front of them."],
  ['Boxing in', 'Turns are always 90 degrees. Think two turns ahead and trap riders against walls, towers and the edge.'],
  ['Boost', 'Save your boost for the moment it counts: cutting off a rival or getting out of a box before it closes.'],
  ['Streaks', 'Derez riders in a row for streak XP: each derez in a streak is worth more, up to +30 XP extra.'],
  ['XP', 'A human rider is worth 60 XP, a bot 25. Winning a match (first to 30 derezzes) gives 150 XP.'],
  ['Nemesis', 'A rider who keeps beating you becomes your Nemesis for the night. Derez them back for bonus revenge XP.'],
  /* 2.77: every item tip opens the Item guide on its item */
  [
    'Items',
    'Ride through a rainbow ? box for an item. Riders further behind get more Pulses, Phases and Lasers.',
    ['Item guide', () => itgShow(true)]
  ],
  ['Items', 'Boxed in? The Trail Wipe item erases your own wall behind you, so you can ride out.', ['Item guide', () => itgShow(true, 7)]],
  [
    'Items',
    'Phase lets you ride through light walls for 3 seconds, but not through towers or the edge of the grid.',
    ['Item guide', () => itgShow(true, 3)]
  ],
  [
    'Items',
    'A Shield blocks the next hit for ' + SHIELD_S + ' seconds: a light wall, Mine, Laser or Pulse. Use it right before a risky move.',
    ['Item guide', () => itgShow(true, 2)]
  ],
  [
    'Items',
    'A Pulse leaves a field behind that slows other riders for a few seconds. Fire it when someone is chasing you close.',
    ['Item guide', () => itgShow(true, 5)]
  ],
  [
    'Items',
    "Holding a Mine? The white ring shows where it lands. Your own Mines can't hurt you; red ones are other riders'.",
    ['Item guide', () => itgShow(true, 4)]
  ],
  [
    'Items',
    'A Laser fires ' + LZL + ' units straight ahead, through walls and towers. Line up behind a rival first.',
    ['Item guide', () => itgShow(true, 6)]
  ],
  [
    'Items',
    'Turbo fills your boost bar and gives 2.5 seconds of free top speed. Use it to cut in front of a rival.',
    ['Item guide', () => itgShow(true, 1)]
  ],
  ['Claude duel', 'Beat Claude on Hard in a 1v1 duel to unlock the Neural glow.'],
  [
    'Challenges',
    'Daily and weekly challenges give XP to everyone' + (LIVE ? ', and casino coins once you have linked Discord' : '') + '.',
    ['Challenges', () => prgShow(true, 'ch')],
    () => LIVE
  ],
  [
    'Your color',
    BASEPAL.length + ' colors are free for every rider. Pick yours in the Garage, then earn more as you level up.',
    ['Garage', () => garShow(true)]
  ],
  [
    'Rewards',
    'New colors, trails, glows and derez bursts unlock as you level up. Put them on in the Garage.',
    ['Garage', () => garShow(true)]
  ],
  [
    'Friends',
    'Add friends with their friend code to see when they are riding and send them messages.',
    ['Friends', () => frShow(true)],
    () => FR.on
  ],
  [
    'Tournaments',
    'Host a tournament or schedule one for later from the Tournament card. The champion wears a gold crown until the next winner.'
  ],
  ['On a phone', 'Turn your phone sideways for the widest view of the grid.', null, () => IS_MOBILE]
];
let tipI = -1,
  tipT = 0,
  tipHold = false;
const tipOk = t => {
  try {
    return !t[3] || !!t[3]();
  } catch (e) {
    return false;
  }
};
function tipShow(step) {
  const e = $('tip');
  if (!e) return;
  const L = TIPS.map((t, i) => i).filter(i => tipOk(TIPS[i]));
  if (!L.length) {
    e.hidden = true;
    return;
  }
  let k = L.indexOf(tipI);
  k = k < 0 ? Math.floor(Math.random() * L.length) : (k + (step || 0) + L.length) % L.length;
  tipI = L[k];
  const t = TIPS[tipI];
  let tx = '';
  try {
    tx = typeof t[1] === 'function' ? t[1]() : t[1];
  } catch (x) {}
  e.hidden = false;
  e.textContent = '';
  const s = mkEl('small', '');
  s.append(mkEl('i', '', t[0] + ': '), document.createTextNode(tx));
  e.append(mkEl('b', '', 'TIP'), s);
  const r = mkEl('span', 'tipb');
  if (t[2]) r.append(btn(t[2][0], t[2][1], 'lbtn sm go'));
  const nx = btn('Next tip', () => tipNext(1), 'lbtn sm');
  nx.setAttribute('aria-label', 'Next tip');
  r.append(nx);
  e.append(r);
}
function tipNext(step) {
  tipShow(step);
  clearInterval(tipT);
  tipT = setInterval(() => {
    if (!tipHold && !document.hidden && $('ov').style.display !== 'none') tipShow(1);
  }, TIP_MS);
}
{
  const e = $('tip');
  if (e) {
    e.addEventListener('pointerenter', () => (tipHold = true));
    e.addEventListener('pointerleave', () => (tipHold = false));
    e.addEventListener('focusin', () => (tipHold = true));
    e.addEventListener('focusout', () => (tipHold = false));
    tipNext(0);
  }
}

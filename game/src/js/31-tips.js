/* ===== Tips on the main menu (2.46): one tip at a time, a new one every 15 seconds (paused while the pointer is on it), and Next tip to skip.
   Tips that do not fit the rider are left out (prime time only on the live site), and a tip can carry a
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
  ['XP', 'A human rider is worth 60 XP, a bot 25. Winning a match gives 150 XP.'],
  ['Nemesis', 'A rider who keeps beating you becomes your Nemesis for the night. Derez them back for bonus revenge XP.'],
  /* 2.77: every item tip opens the Item guide on its item */
  [
    'Items',
    'Ride through a rainbow ? box. Your position and the gap to the leader both affect the roll.',
    ['Item guide', () => itgShow(true)]
  ],
  ['Items', 'Trail Wipe erases your wall and gives you one second to cross other trails.', ['Item guide', () => itgShow(true, 7)]],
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
  ['Items', 'A Laser fires up to ' + LZL + ' units through light walls. Towers stop it.', ['Item guide', () => itgShow(true, 6)]],
  [
    'Items',
    'Turbo fills your bar and gives you 2.5 seconds of boost. Use the item control again to cancel.',
    ['Item guide', () => itgShow(true, 1)]
  ],
  ['Items', 'Air Brake cuts your speed in half for a second to help you line up your exit.', ['Item guide', () => itgShow(true, 8)]],
  ['Items', 'Aim Blink at open ground across a light wall. You keep it if the landing is unsafe.', ['Item guide', () => itgShow(true, 9)]],
  [
    'Items',
    'Arm Second Chance before entering traffic to survive one fatal hit within ' + CHANCE_S + ' seconds.',
    ['Item guide', () => itgShow(true, 10)]
  ],
  [
    'Items',
    'Trail Breaker opens a gap for ' + BREAK_S + ' seconds. Cross the trail before the gap closes.',
    ['Item guide', () => itgShow(true, 11)]
  ],
  [
    'Items',
    'With Overcharge, boost as often as you want for ' + CHARGE_S + ' seconds. Release for corners.',
    ['Item guide', () => itgShow(true, 12)]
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

/* ===== Level Rush (2.49): a 3-day event. Every 15 levels a rider gains during it earns one reward, redeemed for 2.0 tokens or 80 credits.
   The server (src/event.js, src/hub.js) keeps the event times, each rider's starting level and how many rewards they redeemed, and sends
   them with every friends check-in (j.me.ev), so a reward is redeemed only once on any device. Here: the main-menu banner (#evb), the big
   announcement card (#evp, shown once per phase on each device, and from the banner), and redeeming. ===== */
var EVS = null,
  evRdy0 = -1,
  evBusy = false;
function evSet(e) {
  EVS =
    e && typeof e === 'object' && e.s > 0 && e.e > e.s
      ? {
          k: e.k | 0,
          s: +e.s,
          e: +e.e,
          r: +e.r,
          st: Math.max(1, e.st | 0),
          tk: e.tk | 0,
          cr: e.cr | 0,
          b: e.b | 0,
          l: e.l | 0,
          n: e.n | 0,
          off: e.now > 0 ? e.now - Date.now() : 0
        }
      : null;
  const r = evReady();
  if (evRdy0 >= 0 && r > evRdy0) {
    say('LEVEL RUSH: a reward is ready! Redeem it from the main menu.', 6000);
    try {
      SND.play('ding');
    } catch (e) {}
  }
  evRdy0 = r;
  evUi();
}
const evNow = () => Date.now() + (EVS ? EVS.off : 0);
function evPhase() {
  if (!EVS) return '';
  const t = evNow();
  return t < EVS.s ? 'soon' : t < EVS.e ? 'on' : t < EVS.r ? 'redeem' : '';
}
/* levels gained: the server's count, or this screen's level when it is ahead between check-ins (only while the event is on) */
const evGain = () => (EVS && EVS.b > 0 ? Math.max(0, (evPhase() === 'on' ? Math.max(EVS.l, PROG.lv) : EVS.l) - EVS.b) : 0);
const evReady = () => (EVS && EVS.b > 0 ? Math.max(0, Math.floor((EVS.l - EVS.b) / EVS.st) - EVS.n) : 0);
function evLeft(ms) {
  ms = Math.max(0, ms);
  const d = Math.floor(ms / 864e5),
    h = Math.floor((ms % 864e5) / 36e5),
    m = Math.floor((ms % 36e5) / 6e4);
  return (d ? d + 'd ' : '') + (d || h ? h + 'h ' : '') + m + 'm';
}
const evPrize = () => tkFmt(EVS.tk) + ' tokens or ' + EVS.cr + ' credits';
function evUi() {
  const e = $('evb');
  if (!e) return;
  const ph = evPhase(),
    rdy = evReady();
  if (!ph || ph === 'soon' || (ph === 'redeem' && !rdy)) {
    e.hidden = true;
    return;
  }
  e.hidden = false;
  e.textContent = '';
  const g = evGain(),
    nx = EVS.st - (g % EVS.st);
  const tt = mkEl('b', '', ph === 'on' ? 'LEVEL RUSH' : 'LEVEL RUSH IS OVER');
  /* 2.50.1: the .evx parts are hidden on phones, so the banner takes two short lines and Play stays above the bottom bar */
  const tg = mkEl('span', 'evtag');
  if (ph === 'on') tg.append(mkEl('span', 'evx', '3-DAY EVENT · '), 'ENDS IN ' + evLeft(EVS.e - evNow()));
  else tg.textContent = 'REDEEM BY ' + new Date(EVS.r).toLocaleDateString();
  const sm = mkEl('small');
  if (ph === 'on')
    sm.append(
      mkEl('span', 'evx', 'Every ' + EVS.st + ' levels you gain earns ' + evPrize() + '. '),
      'You: +' + g + ' level' + (g === 1 ? '' : 's') + ', next reward in ' + nx + '.'
    );
  else sm.textContent = 'You have ' + rdy + ' reward' + (rdy === 1 ? '' : 's') + ' to redeem: ' + evPrize() + ' each.';
  e.append(
    tt,
    tg,
    sm,
    btn(rdy ? 'Redeem ' + rdy : 'How it works', () => evOpen(), 'lbtn sm go')
  );
  e.classList.toggle('rdy', rdy > 0);
}
setInterval(evUi, 30000);
/* the big card: what the event is, the rider's progress, and a redeem choice for each reward ready */
function evOpen() {
  if (!EVS) return;
  let L = $('evp');
  if (!L) {
    L = mkEl('div', 'ui');
    L.id = 'evp';
    L.setAttribute('role', 'dialog');
    L.setAttribute('aria-modal', 'true');
    L.setAttribute('aria-label', 'Level Rush event');
    document.body.append(L);
  }
  evFill(L);
  L.dataset.auto = '';
  L.style.display = 'block';
}
function evClose() {
  if ($('evp')) $('evp').style.display = 'none';
}
function evFill(L) {
  const ph = evPhase(),
    g = evGain(),
    rdy = evReady(),
    got = Math.floor(g / EVS.st);
  L.textContent = '';
  const hd = mkEl('div', 'evhd');
  hd.append(
    mkEl('span', 'evk', ph === 'on' ? 'LIVE NOW · 3-DAY EVENT' : ph === 'soon' ? 'COMING SOON' : 'EVENT OVER'),
    mkEl('h2', '', 'LEVEL RUSH'),
    mkEl(
      'p',
      'evt',
      ph === 'on'
        ? 'Ends in ' + evLeft(EVS.e - evNow())
        : ph === 'soon'
          ? 'Starts in ' + evLeft(EVS.s - evNow())
          : 'Redeem your rewards by ' +
            new Date(EVS.r).toLocaleString([], { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })
    )
  );
  L.append(hd);
  const st = mkEl('div', 'evst');
  [
    ['1', 'Ride and level up', 'Public Arena, duels, tournaments: all XP counts. Double XP week stacks with it.'],
    ['2', 'Every ' + EVS.st + ' levels = 1 reward', 'Gain 30 levels, get 2 rewards, and so on.'],
    ['3', 'Pick your prize', tkFmt(EVS.tk) + ' tokens or ' + EVS.cr + ' credits for each reward.']
  ].forEach(x => {
    const c = mkEl('div', 'evs');
    c.append(mkEl('b', '', x[0]), mkEl('strong', '', x[1]), mkEl('span', '', x[2]));
    st.append(c);
  });
  L.append(st);
  if (EVS.b > 0) {
    const pr = mkEl('div', 'evpr'),
      bar = mkEl('div', 'xpbar'),
      f = mkEl('i');
    f.style.width = ((g % EVS.st) / EVS.st) * 100 + '%';
    bar.append(f);
    pr.append(
      mkEl('div', 'evpl', 'Your Level Rush: level ' + EVS.b + ' → ' + Math.max(EVS.b, EVS.b + g) + '  (+' + g + ')'),
      bar,
      mkEl(
        'small',
        '',
        (ph === 'on' ? EVS.st - (g % EVS.st) + ' more level' + (EVS.st - (g % EVS.st) === 1 ? '' : 's') + ' to the next reward · ' : '') +
          got +
          ' earned · ' +
          EVS.n +
          ' redeemed'
      )
    );
    L.append(pr);
  } else if (ph === 'on') L.append(mkEl('p', 'evw', 'Ride once and your Level Rush starts counting from the level you are at.'));
  if (rdy > 0) {
    const r = mkEl('div', 'evrd');
    r.append(mkEl('h3', '', rdy === 1 ? '1 reward ready' : rdy + ' rewards ready'));
    const row = mkEl('div', 'lrow');
    row.append(
      btn('Take ' + tkFmt(EVS.tk) + ' tokens', () => evClaim('tk'), 'lbtn go'),
      btn('Take ' + EVS.cr + ' credits', () => evClaim('cr'), 'lbtn go')
    );
    r.append(row);
    L.append(r);
  }
  L.append(
    mkEl(
      'p',
      'evbal',
      'You have ' + tkFmt(TK.b) + ' tokens and ' + CR.b + ' credits. Tokens and credits are play money with no cash value.'
    )
  );
  const b = mkEl('div', 'lrow evbt');
  if (ph === 'on' && !run)
    b.append(
      btn(
        "Let's ride",
        () => {
          evClose();
          if ($('go')) $('go').click();
        },
        'lbtn go'
      )
    );
  b.append(btn('Close', evClose, 'lbtn'));
  L.append(b);
}
async function evClaim(c) {
  if (evBusy || !window.GR_FR || !FR.on) return;
  evBusy = true;
  try {
    const j = await GR_FR.call({ a: 'evc', c });
    if (j && j.evg && j.evg.v > 0) {
      if (j.evg.c === 'tk') tkAdd(j.evg.v);
      else {
        CR.b = Math.min(1e9, CR.b + (j.evg.v | 0));
        crSave();
        crUi();
      }
      say('Level Rush reward: +' + (j.evg.c === 'tk' ? tkFmt(j.evg.v) + ' tokens' : j.evg.v + ' credits'));
      try {
        SND.play('ding');
      } catch (e) {}
    } else say(j && j.err === 'noev' ? 'Level Rush is over.' : 'That reward was already redeemed.');
    if (j) frApply(j);
  } catch (e) {
    say('Cannot reach the site right now. Try again in a moment.');
  } finally {
    evBusy = false;
    if ($('evp') && $('evp').style.display === 'block') evFill($('evp'));
  }
}
/* the announcement: once per event and phase on this device, when the main menu is showing and nothing else is open.
   2.65.1: never before the rider's first ride (no XP yet): a first-time visitor is on the way to Play, and the menu's own card shows the
   event already. It is marked as opened by itself (data-auto), so a click outside it closes it and still does what was clicked
   (the panel click handler in js/20). window.GR_NOEV (tests) keeps it closed, so a card popping up cannot take a tap meant for something else. */
function evAuto() {
  if (window.GR_NOEV || PROG.xp <= 0 || Date.now() - AC.shut < 60000) return;
  const ph = evPhase();
  if (!ph || (ph === 'redeem' && !evReady())) return;
  const k = EVS.k + ':' + ph;
  if (ld('gr-ev') === k || run || GAR.on || !document.body.classList.contains('inmenu')) return;
  if (($('acg') && getComputedStyle($('acg')).display !== 'none') || pnlOpen().length) return;
  sv('gr-ev', k);
  evOpen();
  $('evp').dataset.auto = '1';
}
setInterval(evAuto, 3000);

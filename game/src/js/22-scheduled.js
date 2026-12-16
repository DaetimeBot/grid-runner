/* ===== scheduled tournaments (2.26): plan a tournament for later, sign up for as many as you like, get pulled in when one starts. Server: src/tsched.js ===== */
var TSC = { L: [], off: 0, busy: false, t: 0, f: { t: '', w: 10, dt: '', mx: 0, p: '', v: '' }, msg: '', done: {}, told: {}, dc: {} };
async function tsCall(o) {
  const q = LIVE && PRO.p[PRO.cur];
  try {
    const r = await fetch('/tsched', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...o, k: (q && q.key) || undefined, n: clean(myName) || undefined })
    });
    return await r.json();
  } catch (e) {
    return { e: 'down' };
  }
}
async function tsLoad() {
  if (!LIVE || TSC.busy) return;
  TSC.busy = true;
  const j = await tsCall({ a: 'list' });
  TSC.busy = false;
  TSC.t = Date.now();
  if (j && Array.isArray(j.list)) {
    /* 2.38.2: my own tournament with nobody else signed up is called off at its start time: say so once */
    for (const x of TSC.L)
      if (x.host && !x.op && x.n < 2 && j.now >= x.at && !j.list.some(y => y.id === x.id) && !TSC.told['off' + x.id]) {
        TSC.told['off' + x.id] = 1;
        banner('"' + x.t + '" was called off: nobody else signed up.', 6000);
      }
    TSC.L = j.list;
    for (const x of j.list) if (x.d) TSC.dc[x.id] = 1; /* 2.72: lobbies that are a Daily Tournament, remembered after it leaves the list */
    TSC.off = Date.now() - j.now;
    if (TSC.focus && !TSC.L.some(x => x.id === TSC.focus)) {
      TSC.focus = 0;
      TSC.msg = TSERR.gone;
      setTimeout(() => {
        TSC.msg = '';
        renderLobby();
      }, 5000);
    }
  }
  tsUi();
  if (DLY.p.length) dlyClaim();
}
const tsNow = () => Date.now() - TSC.off;
/* ===== the Daily Tournament (2.72): the server makes one every day at 6 PM Alaska time and pays casino coins for it (src/tsched.js).
   When the final is over, every rider of the roster claims with the secret of its lobby connection (lob.r.tok, which the arena saw);
   a claim the server cannot answer yet is kept (gr-dly) and tried again each time the list loads. ===== */
const DLY_PRIZE = 'Prize: 10,000 casino coins to the champion, 2,500 to every rider who plays';
var DLY = { p: [], msg: {}, busy: false };
try {
  const j = JSON.parse(ld('gr-dly') || '[]');
  if (Array.isArray(j))
    DLY.p = j
      .filter(x => x && /^[A-Z0-9]{5}$/.test(x.c) && /^[a-f0-9]{16,64}$/.test(x.k))
      .slice(0, 5)
      .map(x => ({ c: x.c, k: x.k, t: +x.t || Date.now() }));
} catch (e) {}
const dlyIs = c => !!c && (!!TSC.dc[c] || TSC.L.some(x => x.d && x.id === c));
/* the final is over (tnEnd): a rider of the roster asks for the coins */
function dlyFinal(t) {
  const c = lob.code,
    k = lob.r && lob.r.tok;
  if (!LIVE || !k || !dlyIs(c) || !t.r.includes(myUid())) return;
  if (!DLY.p.some(x => x.c === c)) {
    DLY.p.push({ c, k, t: Date.now() });
    sv('gr-dly', JSON.stringify(DLY.p));
  }
  DLY.msg[c] = 'Tournament coins: on their way...';
  setTimeout(dlyClaim, 2000); /* the arena saves the result as the final arrives; give it a moment */
}
async function dlyClaim() {
  if (DLY.busy || !DLY.p.length) return;
  DLY.busy = true;
  for (const x of DLY.p.slice()) {
    const j = await tsCall({ a: 'dclaim', id: x.c, tok: x.k });
    let drop = Date.now() - x.t > 2 * 86400000;
    if (j && j.ok) {
      drop = true;
      DLY.msg[x.c] = (j.win ? 'Tournament champion: +' : 'Tournament coins: +') + (j.coins | 0).toLocaleString('en-US') + ' casino coins';
      banner(DLY.msg[x.c], 6000);
      try {
        SND.play('perk');
      } catch (e) {}
    } else if (j && ['done', 'notyou', 'late', 'gone', 'notin', 'bad'].includes(j.e)) {
      drop = true;
      DLY.msg[x.c] = j.e === 'done' ? 'Tournament coins: already paid' : 'No tournament coins for this one';
    } else if (j && j.e === 'link') DLY.msg[x.c] = 'Link your Discord to get the tournament coins (Friends, Link Discord).';
    if (drop) DLY.p = DLY.p.filter(y => y !== x);
    await new Promise(r => setTimeout(r, 1700)); /* the server takes one request every 1.5 s from a rider */
  }
  sv('gr-dly', JSON.stringify(DLY.p));
  DLY.busy = false;
  if (typeof tnHold !== 'undefined' && tnHold) tnPanel(true);
}
function tsWhen(at) {
  const d = new Date(at),
    n = new Date(),
    same = d.toDateString() === n.toDateString(),
    tm = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const tm2 =
    new Date(n.getTime() + 86400000).toDateString() === d.toDateString()
      ? 'Tomorrow ' + tm
      : same
        ? 'Today ' + tm
        : d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }) + ' ' + tm;
  return tm2;
}
function tsLeft(ms) {
  if (ms <= 0) return 'now';
  const s = Math.ceil(ms / 1000),
    d = Math.floor(s / 86400),
    h = Math.floor((s % 86400) / 3600),
    m = Math.floor((s % 3600) / 60),
    x = s % 60;
  return d ? d + 'd ' + h + 'h' : h ? h + 'h ' + m + 'm' : m + ':' + String(x).padStart(2, '0');
}
const TSERR = {
  alone: 'Nobody else has signed up yet. If nobody does by the start time, the tournament is called off.',
  when: 'Pick a start time at least 5 minutes from now and within 14 days.',
  full: 'That one is full.',
  many: 'You already have 4 tournaments scheduled. Cancel one first.',
  late: 'That tournament is too far along to join.',
  gone: 'That tournament is no longer on the list.',
  nothost: 'Only the host can do that.',
  early: 'You can open the lobby up to 15 minutes before the start.',
  key: 'Pick a rider name first.',
  slow: 'One moment, try again.',
  acct: 'Tournaments are for riders with an account. Save your rider first (the Guest button on the menu card).',
  discord: 'Link your Discord to sign up for tournaments: Friends, Link Discord.',
  daily: 'The Daily Tournament cannot be cancelled. Leave it instead.',
  down: 'Could not reach the server. Try again.'
};
/* 2.66: signing up for a tournament, or scheduling one (which signs you up), needs an account and a linked Discord. The server checks
   both; this only spares a guest the round trip and points them the right way. */
function tsMay() {
  if (acNeed('ts')) return false;
  if (dlMissing()) {
    TSC.msg = TSERR.discord;
    renderLobby();
    setTimeout(() => {
      TSC.msg = '';
      renderLobby();
    }, 6000);
    return false;
  }
  return true;
}
async function tsDo(o, ok) {
  if ((o.a === 'join' || o.a === 'make') && !tsMay()) return null;
  const j = await tsCall(o);
  if (j && j.e === 'discord') {
    DL.linked = false;
    DL.req = true;
  }
  if (j && j.ok) {
    if (ok) say(ok);
    await tsLoad();
    return j;
  }
  TSC.msg = TSERR[j && j.e] || 'Something went wrong. Try again.';
  renderLobby();
  setTimeout(() => {
    TSC.msg = '';
    renderLobby();
  }, 5000);
  return null;
}
async function tsOpen(x) {
  const j = await tsDo({ a: 'open', id: x.id });
  if (!j) return;
  if (x.p) {
    /* the lobby (tnNew) starts with the prize set when it was scheduled */
    sv('gr-tprize', tnTxt(x.p));
    sv('gr-tval', String(Math.max(0, Math.min(1000, x.v | 0))));
  }
  TSC.done[x.id] = 1;
  lobTour = true;
  $('lobby').style.display = 'block';
  await enterLobby(x.id, true, true);
}
async function tsJoin(x) {
  TSC.done[x.id] = 1;
  lobTour = true;
  $('lobby').style.display = 'block';
  await enterLobby(x.id, false);
}
function tsMake() {
  const f = TSC.f;
  let at;
  if (f.w === 'pick') {
    at = f.dt ? new Date(f.dt).getTime() : NaN;
    if (!(at > 0)) {
      TSC.msg = 'Pick a date and time.';
      renderLobby();
      return;
    }
  } else at = tsNow() + f.w * 60000;
  const v = Math.max(0, Math.min(1000, Math.floor(+f.v || 0)));
  tsDo({ a: 'make', t: f.t, at, mx: f.mx, p: f.p, v }, 'Tournament scheduled').then(j => {
    if (j) {
      f.t = '';
      f.dt = '';
      f.p = '';
      f.v = '';
      renderLobby();
    }
  });
}
function tsSection(L) {
  if (!LIVE) return;
  L.append(
    mkEl('h2', 'sub', 'Schedule a tournament'),
    mkEl(
      'p',
      '',
      'Pick a start time and riders sign up from the main menu. When it starts, you get the lobby and everyone who signed up is pulled in.'
    )
  );
  if (TSC.msg) L.append(mkEl('p', 'warn', TSC.msg));
  const f = TSC.f,
    ti = mkEl('input');
  ti.placeholder = 'Name (optional), like Friday Night Finals';
  ti.maxLength = 40;
  ti.value = f.t;
  ti.setAttribute('aria-label', 'Tournament name');
  ti.oninput = () => {
    f.t = ti.value;
  };
  ti.addEventListener('keydown', e => e.stopPropagation());
  ti.addEventListener('keyup', e => e.stopPropagation());
  const r1 = mkEl('div', 'lrow');
  r1.append(ti);
  L.append(r1, mkEl('p', '', 'Starts in'));
  L.append(
    seg(
      'Start time',
      [
        ['10 min', 10],
        ['15 min', 15],
        ['30 min', 30],
        ['1 hour', 60],
        ['Pick a date', 'pick']
      ],
      f.w,
      v => {
        f.w = v;
        renderLobby();
      }
    )
  );
  if (f.w === 'pick') {
    const di = mkEl('input');
    di.type = 'datetime-local';
    di.value = f.dt;
    di.setAttribute('aria-label', 'Start date and time');
    const pad = n => String(n).padStart(2, '0'),
      tl = t => {
        const d = new Date(t);
        return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes());
      };
    di.min = tl(Date.now() + 5 * 60000);
    di.max = tl(Date.now() + 14 * 86400000);
    di.onchange = di.oninput = () => {
      f.dt = di.value;
    };
    di.addEventListener('keydown', e => e.stopPropagation());
    di.addEventListener('keyup', e => e.stopPropagation());
    const r2 = mkEl('div', 'lrow');
    r2.append(di);
    L.append(r2);
  }
  L.append(
    mkEl('p', '', 'Riders'),
    seg(
      'Most riders',
      [
        ['No limit', 0],
        ['8', 8],
        ['16', 16],
        ['32', 32]
      ],
      f.mx,
      v => {
        f.mx = v;
        renderLobby();
      }
    )
  );
  /* 2.42.1: the prize and what it is worth, set when scheduling (the lobby starts with them filled in) */
  const pi = mkEl('input'),
    vi = mkEl('input');
  pi.placeholder = 'Prize (optional), like $300';
  pi.maxLength = 40;
  pi.value = f.p;
  pi.setAttribute('aria-label', 'Prize for the scheduled tournament');
  pi.oninput = () => {
    f.p = pi.value;
  };
  vi.type = 'number';
  vi.min = '0';
  vi.max = '1000';
  vi.step = '1';
  vi.placeholder = '0';
  vi.value = f.v;
  vi.setAttribute('aria-label', 'What the scheduled prize is worth in credits');
  vi.oninput = () => {
    f.v = vi.value;
  };
  for (const e of [pi, vi]) {
    e.addEventListener('keydown', x => x.stopPropagation());
    e.addEventListener('keyup', x => x.stopPropagation());
  }
  const rp = mkEl('div', 'lrow'),
    rv = mkEl('div', 'pool');
  rp.append(pi);
  rv.append(mkEl('span', '', 'Prize is worth'), vi, mkEl('span', '', 'credits'));
  L.append(
    mkEl('p', '', 'Prize'),
    rp,
    rv,
    mkEl('p', 'nx', 'The winner gets the prize in their Winnings, and can cash it in for this many credits (0 to 1000).')
  );
  const r3 = mkEl('div', 'lrow');
  r3.append(btn('Schedule it', tsMake, 'lbtn go'));
  L.append(r3);
  L.append(mkEl('h2', 'sub', 'Upcoming tournaments'));
  if (!TSC.L.length) {
    L.append(mkEl('p', '', TSC.t ? 'Nothing scheduled yet. Schedule the first one above.' : 'Loading...'));
    return;
  }
  const now = tsNow();
  TSC.L.forEach(x => {
    const d = mkEl('div', 'tsr' + (x.in ? ' in' : '') + (TSC.focus === x.id ? ' foc' : '')),
      h = mkEl('div', 'tsh');
    h.append(mkEl('b', '', x.t), mkEl('span', 'tscd', x.op ? 'Live now' : tsLeft(x.at - now)));
    h.lastChild.dataset.at = x.op ? 0 : x.at;
    d.append(h);
    if (x.p) d.append(mkEl('div', 'tspz', 'Prize: ' + x.p + (x.v > 0 ? ' (worth ' + x.v + ' credits)' : '')));
    if (x.d)
      d.append(
        mkEl(
          'div',
          'tspz',
          x.cup /* 2.76: an Owner's Cup, with the prize the owner set */
            ? 'Prize: ' +
                (x.pw | 0).toLocaleString('en-US') +
                ' casino coins to the champion' +
                (x.pr > 0 ? ', ' + (x.pr | 0).toLocaleString('en-US') + ' to every rider who plays' : '')
            : DLY_PRIZE
        )
      );
    d.append(
      mkEl(
        'small',
        '',
        tsWhen(x.at) +
          '  -  hosted by ' +
          (x.hn || 'the first rider to sign up') +
          '  -  ' +
          (x.mx ? x.n + '/' + x.mx : x.n) +
          ' signed up' +
          (x.n < 2 && !x.op ? '. Needs one more rider by the start, or it is called off' : '') +
          (x.who.length ? ': ' + x.who.join(', ') : '')
      )
    );
    const a = mkEl('div', 'lrow');
    if (x.host) {
      if (!x.op && x.at - now <= 15 * 60000) a.append(btn('Open lobby', () => tsOpen(x), 'lbtn sm go'));
      else if (x.op) a.append(btn('Back to lobby', () => tsOpen(x), 'lbtn sm go'));
      a.append(mkEl('span', 'tsy', 'You are hosting'));
      /* 2.72: nobody cancels the daily; its host can leave, and the next rider who signed up hosts */
      if (!x.op && x.d) a.append(btn('Leave', () => tsDo({ a: 'leave', id: x.id }, 'Left the sign-up list'), 'lbtn sm'));
      else if (!x.op)
        a.append(
          btn(
            'Cancel',
            () => {
              if (confirmTs(x)) tsDo({ a: 'cancel', id: x.id }, 'Tournament cancelled');
            },
            'lbtn sm'
          )
        );
    } else if (x.in) {
      if (x.op) a.append(btn('Join now', () => tsJoin(x), 'lbtn sm go'));
      else if (x.take) a.append(btn('Host it', () => tsOpen(x), 'lbtn sm go'));
      a.append(mkEl('span', 'tsy', '✓ Signed up'));
      a.append(btn('Leave', () => tsDo({ a: 'leave', id: x.id }, 'Left the sign-up list'), 'lbtn sm'));
    } else {
      if (x.mx && x.n >= x.mx) a.append(mkEl('span', '', 'Full'));
      else a.append(btn('Sign up', () => tsDo({ a: 'join', id: x.id }, 'Signed up for ' + x.t), 'lbtn sm go'));
      if (x.op) a.append(btn('Watch', () => tsJoin(x), 'lbtn sm'));
    }
    d.append(a);
    L.append(d);
  });
  const fe = TSC.focus ? L.querySelector('.tsr.foc') : null;
  if (fe && TSC.sc !== TSC.focus) {
    TSC.sc = TSC.focus;
    setTimeout(() => {
      try {
        fe.scrollIntoView({ block: 'center' });
      } catch (e) {}
    }, 60);
  }
}
let tsCx = null;
function confirmTs(x) {
  if (tsCx === x.id) {
    tsCx = null;
    return true;
  }
  tsCx = x.id;
  TSC.msg = 'Press Cancel again to cancel ' + x.t + '.';
  renderLobby();
  setTimeout(() => {
    if (tsCx === x.id) {
      tsCx = null;
      TSC.msg = '';
      renderLobby();
    }
  }, 4000);
  return false;
}
/* the menu: an alert for tournaments you are in that start within the hour, and the pull into the lobby when one starts */
function tsUi() {
  const e = $('tsa');
  if (!e) return;
  const now = tsNow(),
    mine = TSC.L.filter(x => (x.in || x.host) && (x.op || x.at - now < 60 * 60000));
  const lb = $('lobby');
  if (lb && lb.style.display === 'block' && !lob.r && lobTour) renderLobby();
  const tm = $('tsn');
  if (tm) {
    const up = TSC.L.filter(x => !x.op);
    tm.textContent = up.length ? up.length + ' scheduled  -  next: ' + up[0].t + ' ' + tsWhen(up[0].at).replace(/^Today /, 'at ') : '';
    tm.hidden = !up.length;
  }
  if (!mine.length || lob.r) {
    e.hidden = true;
    return;
  }
  const x = mine[0];
  e.hidden = false;
  e.textContent = '';
  const live = !!x.op || x.at <= now;
  e.append(
    mkEl('b', '', live ? 'TOURNAMENT STARTING' : 'TOURNAMENT IN '),
    mkEl(
      'small',
      '',
      x.t +
        (live
          ? x.host && !x.op
            ? '  -  open the lobby to start it'
            : x.op
              ? '  -  the lobby is open'
              : '  -  waiting for ' + x.hn + ' to open the lobby'
          : '  -  ' + tsWhen(x.at) + ', ' + (x.mx ? x.n + '/' + x.mx : x.n) + ' signed up') +
        (mine.length > 1 ? '  (+' + (mine.length - 1) + ' more)' : '')
    )
  );
  if (!live) {
    const c = mkEl('span', 'tscd', tsLeft(x.at - now));
    c.dataset.at = x.at;
    e.firstChild.append(c);
  }
  e.append(
    x.host && !x.op && x.at - now <= 15 * 60000
      ? btn('Open lobby', () => tsOpen(x), 'lbtn sm go')
      : x.op && !x.host
        ? btn('Join now', () => tsJoin(x), 'lbtn sm go')
        : x.take
          ? btn('Host it', () => tsOpen(x), 'lbtn sm go')
          : btn('View', tqOpen, 'lbtn sm go')
  );
}
let tsPT = 0;
function tsTick() {
  if (!LIVE) return;
  const now = tsNow();
  document.querySelectorAll('.tscd').forEach(c => {
    const at = +c.dataset.at;
    if (at) c.textContent = tsLeft(at - now);
  });
  const near = TSC.L.some(x => (x.in || x.host) && !TSC.done[x.id] && Math.abs(x.at - now) < 4 * 60000),
    gap = near ? 5000 : document.hidden ? 120000 : ovOn() || $('lobby').style.display === 'block' ? 25000 : 60000;
  if (Date.now() - tsPT > gap) {
    tsPT = Date.now();
    tsLoad();
  }
  for (const x of TSC.L) {
    if (TSC.done[x.id] || lob.r || !(x.in || x.host)) continue;
    const go = x.host ? !x.op && now >= x.at : !!x.op && now >= x.at - 60000;
    if (!go) continue;
    if (run || duel) {
      if (!TSC.told[x.id]) {
        TSC.told[x.id] = 1;
        say(
          x.host
            ? 'Your tournament ' + x.t + ' is starting. Finish up and go to the menu to open it.'
            : x.t + ' is starting. Go to the menu to join it.',
          6000
        );
        try {
          SND.play('perk');
        } catch (e) {}
      }
      continue;
    }
    if (ovOn()) {
      x.host ? tsOpen(x) : tsJoin(x);
      break;
    }
  }
}
if (LIVE) {
  setTimeout(tsLoad, 3000);
  setInterval(tsTick, 1000);
}
function toMain() {
  toMenu();
  $('go').onclick();
}
/* the Tournament button in a ride, and its label while you are queued */
let tqK = '';
function tqUi() {
  const b = $('tqb'),
    m = $('tnm');
  if (!b || !m) return;
  const q = !!lob.r && !lob.started && (!!TN || lobTour),
    n = TN && TN.r.length ? TN.r.length : lob.r ? lob.members.length : 0,
    show = !!rootRoom && run && !duel && !lob.started,
    k = (show ? 1 : 0) + '|' + (q ? n : -1);
  if (k === tqK) return;
  tqK = k;
  b.style.display = show ? 'block' : 'none';
  b.textContent = q ? 'Tournament queue: ' + n : 'Tournament';
  b.classList.toggle('on', q);
  m.textContent = q ? 'Tournament queue (' + n + ')' : 'Host or sign up';
}
function tnmShow(on) {
  $('mprivate').hidden = !on;
  $('tnm').style.display = on ? '' : 'none';
  $('tnt').style.display = on ? '' : 'none';
}
/* the host pressed Start: everyone queued sees a countdown, then the riders in the tournament are moved into it, out of the main arena if they were riding there */
let tcdAt = 0,
  tcdT = 0,
  tcdG = null,
  tcdL = -1;
function tcdUi() {
  const E = $('tcd');
  if (!E) return;
  if (!tcdAt) {
    E.classList.remove('on');
    return;
  }
  const left = Math.max(0, Math.ceil((tcdAt - performance.now()) / 1000)),
    inT = !(TN && TN.st >= 1 && !tnIn(myUid()));
  if (left !== tcdL) {
    tcdL = left;
    E.textContent = '';
    E.append(
      mkEl('span', 'el', 'Tournament starts in'),
      mkEl('span', 'et', String(left)),
      mkEl(
        'small',
        '',
        inT
          ? run
            ? 'You will be moved out of the main arena into the tournament.'
            : 'Get ready to ride.'
          : 'You are not in this tournament, so you stay here. Open Tournament to watch it.'
      )
    );
    if (left > 0 && left <= 5) SND.play('tick');
    if ($('lobby').style.display === 'block') renderLobby();
  }
  E.classList.add('on');
  E.classList.toggle('soon', left <= 3);
}
function tcdStop() {
  tcdAt = 0;
  tcdL = -1;
  clearInterval(tcdT);
  tcdT = 0;
  const E = $('tcd');
  if (E) E.classList.remove('on', 'soon');
}
function tnCount(sec, g) {
  if (tcdAt || lob.started || !lob.r) return;
  tcdAt = performance.now() + Math.max(1, Math.min(30, sec | 0)) * 1000;
  tcdG = g;
  tcdL = -1;
  tcdUi();
  try {
    SND.play('perk');
  } catch (e) {}
  clearInterval(tcdT);
  tcdT = setInterval(() => {
    if (!tcdAt || !lob.r) {
      tcdStop();
      return;
    }
    if (performance.now() >= tcdAt) {
      const g = tcdG;
      tcdStop();
      tnPull(g);
      return;
    }
    tcdUi();
  }, 250);
}
function tnPull(g) {
  tourSync();
  if (TN && TN.st >= 1 && !tnIn(myUid())) {
    say('The tournament started without you. Open Tournament to watch it.');
    renderLobby();
    return;
  }
  beginLobbyGame(g);
}

/* ===== the Public Arena live card on the main menu (2.24): who is riding, the round scores, a countdown to the next round, and a queue for it ===== */
var AL = { d: null, q: false, re0: 0, t: 0, busy: false };
const ovOn = () => {
  const o = $('ov');
  return !!o && getComputedStyle(o).display !== 'none' && !run;
};
async function alPoll() {
  if (!LIVE || AL.busy || document.hidden || !ovOn()) return;
  AL.busy = true;
  try {
    const shard = window.GR_NET?.shard || 1;
    const r = await fetch('/arena?room=main-' + shard, { cache: 'no-store' });
    const j = await r.json();
    j.off = Date.now() - j.now;
    if (shard === (window.GR_NET?.shard || 1)) AL.d = j;
  } catch (e) {}
  AL.busy = false;
  alRender();
}
function alRoom() {
  const d = AL.d;
  if (!d || !d.rooms || !d.rooms.length) return null;
  return d.rooms.find(r => r.room === 'main-' + (window.GR_NET?.shard || 1));
}
function alNext(r) {
  if (!r || !r.re) return 0;
  const t = r.re + AL.d.gap - (Date.now() - AL.d.off);
  return t > 0 && t < AL.d.gap + 3000 ? t : 0;
}
/* Keep the action buttons mounted across live updates. Only the rows change, so
   holding a finger down, tabbing or reading a list survives the next poll. */
function alExpand(open) {
  $('alDetails').hidden = !open;
  $('alToggle').setAttribute('aria-expanded', String(open));
}
{
  const compact = matchMedia('(max-width: 860px), (max-height: 720px), (pointer: coarse)');
  alExpand(!compact.matches);
  compact.addEventListener('change', () => {
    alExpand(!compact.matches);
    alRender();
  });
  $('alToggle').onclick = () => {
    alExpand($('alDetails').hidden);
    alRender();
  };
  $('alQueue').onclick = () => {
    const r = alRoom();
    if (run || lob.r || !r?.riders.length) return;
    AL.q = !AL.q;
    AL.queuedRoom = r.room;
    AL.re0 = r.re || 0;
    alRender();
  };
}
function alRender() {
  const e = $('alive');
  if (!e) return;
  const r = alRoom(),
    win = arenaTarget();
  document.querySelectorAll('.arenaTarget').forEach(el => {
    if (el.textContent !== String(win)) el.textContent = win;
  });
  if (!LIVE || !r?.riders.length) {
    if (e.contains(document.activeElement) && ovOn()) $('go').focus({ preventScroll: true });
    e.hidden = true;
    AL.q = false;
    return;
  }
  e.hidden = false;
  const nx = alNext(r),
    lead = r.riders[0],
    seconds = Math.ceil(nx / 1000),
    rules = ADM.seen ? ADM.ru : r.ru,
    score = lead.k + '/' + win,
    label = nx ? 'Next in ' + seconds + 's' : lead.nm,
    queue = $('alQueue');
  if (run || lob.r || AL.queuedRoom !== r.room) AL.q = false;
  const start = AL.q && ((nx && nx < 1200) || (!nx && r.re && r.re !== AL.re0));
  if (start) AL.q = false;
  const put = (node, text) => {
    if (node.textContent !== text) node.textContent = text;
  };
  e.classList.toggle('break', !!nx);
  put($('alFlag'), nx ? 'BREAK' : 'LIVE');
  put($('alLead'), label);
  put($('alScore'), nx ? 'First to ' + win : score);
  $('alToggle').setAttribute(
    'aria-label',
    'Standings, ' + (nx ? label + ', first to ' + win : lead.nm + ' leads with ' + lead.k + ' of ' + win)
  );
  $('alToggle').title = 'Match standings';
  queue.disabled = !!lob.r;
  put(queue, lob.r ? 'Leave lobby to queue' : AL.q ? 'Queued · Cancel' : 'Queue for next match');
  queue.setAttribute('aria-pressed', String(AL.q));

  const details = $('alDetails');
  put(
    details.querySelector('.als'),
    nx ? 'Match over · next match starts in ' + seconds + 's' : 'Match in progress · first to ' + win + ' · leader ' + score
  );
  put(
    details.querySelector('.alh'),
    r.riders.length +
      ' riding' +
      (r.watch ? ' · ' + r.watch + ' on the menu' : '') +
      (rules?.b === 0 ? ' · bots off' : ' · plus bots') +
      (rules?.i === 0 ? ' · items off' : '')
  );
  if (!details.hidden) {
    const L = $('alRows');
    const rows = document.createDocumentFragment();
    r.riders.forEach((p, i) => {
      const d = mkEl('div', 'alr'),
        n = mkEl('span', ''),
        sw = mkEl('i', 'alc');
      sw.style.background = hx(colMig(p.c || 0x19e6ff));
      n.append(mkEl('em', '', i + 1 + '.'), sw, mkEl('span', 'alName', p.nm));
      if (p.lv) n.append(lvBadge(p.lv));
      d.append(n, mkEl('b', '', String(p.k)));
      rows.append(d);
    });
    L.replaceChildren(rows);
    L.tabIndex = L.scrollHeight > L.clientHeight ? 0 : -1;
  }
  if (start && ovOn()) {
    banner('The new match is starting. Good luck!', 2600);
    try {
      SND.play('perk');
    } catch (x) {}
    $('go').click();
  }
}
setInterval(() => {
  if (!LIVE) return;
  const r = alRoom();
  if (AL.q || alNext(r)) {
    if (Date.now() - AL.t > 1000) {
      AL.t = Date.now();
      alPoll();
    } else alRender();
  } else if (Date.now() - AL.t > 4000) {
    AL.t = Date.now();
    alPoll();
  }
}, 500);
/* ===== friends (live site): every rider name has a friend code; requests are accepted by the other side ===== */
const FRERR = {
  invited: 'An invite was sent recently. Wait a minute before inviting again.',
  nohost: 'You need to be hosting a private lobby. Try again when it connects.',
  offline: 'That friend is no longer online.',
  bad: 'That message was not sent: the language filter blocked it.',
  empty: 'Write something first.',
  nofriend: 'You can only message friends.',
  notfound: 'No rider has that friend code.',
  self: 'That is your own code.',
  already: 'You are already friends.',
  many: 'You have too many requests waiting.',
  busy: 'That rider has too many requests waiting.',
  full: 'A friend list is full, or this friend has too many unread messages from you. Wait until they read them.',
  slow: 'Slow down a moment, then try again.',
  nohb: 'Not connected yet. Try again in a moment.'
};
function frKnown(code) {
  const s = FR.snap;
  return (
    code === FR.code ||
    FR.sent.has(code) ||
    (!!s && (s.friends.some(f => f.code === code) || s.reqs.some(f => f.code === code) || s.out.some(f => f.code === code)))
  );
}
function curRoom() {
  try {
    if (lob.r && lob.code && lob.started) return 'lb-' + lob.code.toLowerCase();
  } catch (e) {}
  if (run && !duel && room && room === mainRoom && window.GR_NET) return 'main-' + (GR_NET.shard || 1);
  return '';
}
function frSoon(ms) {
  if (!FR.on) return;
  clearTimeout(FR.t);
  FR.t = setTimeout(frSync, ms || 1500);
}
async function frSync(keep) {
  if (!FR.on) return;
  if (FR.busy) {
    if (keep !== true) frSoon(700);
    return;
  }
  FR.busy = true;
  FR.last = Date.now();
  const cur = PRO.cur;
  try {
    const j = await GR_FR.call(
      {
        a: 'hb',
        nm: gDisp || myName || 'Rider',
        xp: PROG.xp,
        c: myCol,
        room: curRoom(),
        hide: PROG.hide,
        ex: EXS,
        cw: CWN,
        tw: myTw(),
        dd: stkLoad().d,
        ds: STK.n /* 2.57: the streak, so days played offline count on the server too */,
        ...lookMine()
      },
      keep === true
    );
    if (cur === PRO.cur) frApply(j);
  } catch (e) {
    FR.err = 'offline';
    frList();
  } finally {
    FR.busy = false;
  }
}
function frApply(j) {
  if (!j || typeof j !== 'object' || !Array.isArray(j.friends)) return;
  FR.err = '';
  if (j.me) {
    FR.code = j.me.code || FR.code;
    lookTake(j.me);
    const sx = +j.me.xp | 0;
    if (sx > PROG.xp) {
      const o = PROG.lv;
      PROG.xp = Math.min(MAXXP, sx);
      PROG.lv = lvOf(PROG.xp);
      progUI();
      if (PROG.lv !== o) {
        refreshSw();
        prgRender();
      }
    }
    exMerge(+j.me.ex | 0, +j.me.cw | 0);
    FR.twS = Math.max(0, +j.me.tw | 0);
    stkMerge(Math.max(0, +j.me.ds | 0), Math.max(0, +j.me.dd | 0));
    evSet(j.me.ev || null);
    try {
      progUI();
    } catch (e) {}
  }
  FR.snap = {
    friends: j.friends,
    reqs: Array.isArray(j.reqs) ? j.reqs : [],
    out: Array.isArray(j.out) ? j.out : [],
    unread: Math.max(0, +j.unread | 0)
  };
  {
    const q = LIVE && PRO.p[PRO.cur];
    if (q && (FR.snap.friends.length || FR.snap.reqs.length || FR.snap.out.length)) q.f = 1;
  }
  const ids = new Set(FR.snap.reqs.map(r => r.id));
  if (FR.seen && run)
    for (const r of FR.snap.reqs)
      if (!FR.seen.has(r.id))
        annPost([document.createTextNode((r.nm || 'A rider') + ' sent you a friend request. Open the menu, then Friends.')], '');
  FR.seen = ids;
  frSave();
  dmAnn();
  frBadge();
  frList();
  frThStatus();
  if ($('glb').style.display === 'block') gRender();
}
function frCnt() {
  const n = FR.snap ? FR.snap.reqs.length + (FR.snap.unread | 0) : 0;
  return n ? ' (' + n + ')' : '';
}
function frBadge() {
  document.querySelectorAll('.frb').forEach(b => {
    (b.querySelector('.mnl') || b).textContent = 'Friends' + frCnt();
  });
}
async function frAdd(code) {
  code = String(code || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  if (!/^[A-HJ-NP-Z2-9]{6}$/.test(code)) return 'A friend code is 6 letters and numbers.';
  try {
    const j = await GR_FR.call({ a: 'add', to: code });
    frApply(j);
    if (!j.ok) return FRERR[j.err] || 'Could not send that request.';
    return j.friends.some(f => f.code === code) ? 'You are now friends.' : 'Request sent.';
  } catch (e) {
    return e && e.status === 429 ? FRERR.slow : 'Could not reach the friends service.';
  }
}
const FRIDERR = Object.assign({}, FRERR, {
  notfound: 'That rider is not on the friends service yet. They need to open the latest version first.'
});
function frRel(id) {
  const s = FR.snap;
  if (s) {
    if (s.friends.some(f => f.id === id)) return 'friend';
    if (s.reqs.some(f => f.id === id)) return 'in';
    if (s.out.some(f => f.id === id)) return 'out';
  }
  return FR.sentId.has(id) ? 'out' : '';
}
async function frAddId(id, nm) {
  FR.sentId.add(id);
  gMsgSet('Sending...');
  gRender();
  try {
    const j = await GR_FR.call({ a: 'addid', id });
    frApply(j);
    if (!j.ok) {
      FR.sentId.delete(id);
      gMsgSet(FRIDERR[j.err] || 'Could not send that request.');
    } else gMsgSet(j.friends.some(f => f.id === id) ? 'You are now friends with ' + nm + '.' : 'Friend request sent to ' + nm + '.');
  } catch (e) {
    FR.sentId.delete(id);
    gMsgSet(e && e.status === 429 ? FRERR.slow : 'Could not reach the friends service.');
  }
  gRender();
}
async function frAddUI(code, nm) {
  FR.sent.add(code);
  const r = await frAdd(code);
  if (r !== 'Request sent.' && r !== 'You are now friends.') FR.sent.delete(code);
  say(r === 'Request sent.' ? 'Friend request sent to ' + (nm || 'that rider') : r);
}
function frAct(a, id) {
  GR_FR.call({ a, id })
    .then(frApply)
    .catch(() => {});
}
function frJoin(f) {
  const r = String(f.room || '');
  if (!r) return;
  if (lob.r && r === 'lb-' + lob.code.toLowerCase()) return openFriendMatch();
  if (lob.r || (run && r.startsWith('lb-'))) {
    const msg = $('frsend');
    if (msg) msg.textContent = 'Leave your current ride or lobby first.';
    return;
  }
  if (/^lb-[a-z0-9]{4,8}$/.test(r)) {
    openFriendMatch();
    enterLobby(r.slice(3).toUpperCase(), false, false, false, true);
    return;
  }
  frShow(false);
  prgShow(false);
  if (run) toMenu();
  if (/^main-[1-9]$/.test(r) && window.GR_ROOT && GR_ROOT.hop) {
    GR_ROOT.hop(+r.slice(5));
    $('go').onclick();
  }
}
function frShow(on) {
  const L = $('frd');
  L.style.display = on ? 'block' : 'none';
  clearInterval(FR.poll);
  clearInterval(FR.thPoll);
  FR.th = null;
  FR.view = 'list';
  FR.menu = '';
  FR.addOpen = 0;
  if (on) {
    frBuild();
    frSync();
    FR.poll = setInterval(() => {
      if (!document.hidden) frSync();
    }, 8000);
  }
}
/* 2.20.0 friends list: one slim line per friend. Icons are fixed markup, never built from names. */
const FRI = {
  x: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 4l8 8M12 4L4 12"/></svg>',
  ok: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8.5l3.2 3L13 4.5"/></svg>',
  more: '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><circle cx="3" cy="8" r="1.5"/><circle cx="8" cy="8" r="1.5"/><circle cx="13" cy="8" r="1.5"/></svg>',
  cp: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><rect x="5.5" y="5.5" width="8" height="8" rx="1.5"/><path d="M10.5 3.5v-.5a1 1 0 0 0-1-1H4a1.5 1.5 0 0 0-1.5 1.5v5.5a1 1 0 0 0 1 1h.5"/></svg>',
  bk: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 3L5 8l5 5"/></svg>'
};
function frIc(cls, svg, label, fn) {
  const b = mkEl('button', cls);
  b.type = 'button';
  b.innerHTML = svg;
  b.setAttribute('aria-label', label);
  b.title = label;
  b.onclick = e => {
    e.stopPropagation();
    fn(e);
  };
  return b;
}
const frHex = c => {
  const n = Number(c);
  return '#' + ((Number.isFinite(n) && c != null ? n >>> 0 : 0x19e6ff) & 0xffffff).toString(16).padStart(6, '0');
};
function frAddShown() {
  const s = FR.snap;
  return FR.addOpen === 1 || (FR.addOpen === 0 && !!s && !s.friends.length && !s.reqs.length && !s.out.length);
}
function frAddVis(focus) {
  const w = $('fradw'),
    b = $('fradd');
  if (!w || !b) return;
  const on = frAddShown();
  w.classList.toggle('on', on);
  b.setAttribute('aria-expanded', on ? 'true' : 'false');
  b.hidden = on && FR.addOpen === 0;
  if (focus && on) {
    const i = w.querySelector('input');
    if (i) i.focus();
  }
}
/* Clipboard access may be unavailable or denied. Keep the exact value selectable
   without leaving the panel, including the full link on small screens. */
async function frCopy(button, value, label, box) {
  if (!value || button.dataset.copying) return;
  const old = button.innerHTML,
    title = button.title,
    aria = button.getAttribute('aria-label');
  button.dataset.copying = '1';
  box.querySelector('.frmanual')?.remove();
  try {
    await navigator.clipboard.writeText(value);
  } catch (e) {
    delete button.dataset.copying;
    const fallback = mkEl('label', 'frmanual', 'Select and copy the ' + label + ' below.');
    const inp = mkEl('input');
    inp.readOnly = true;
    inp.value = value;
    inp.onfocus = () => inp.select();
    fallback.append(inp);
    box.append(fallback);
    inp.focus();
    inp.select();
    return;
  }
  if (button.classList.contains('frcp')) button.innerHTML = FRI.ok;
  else button.textContent = 'Copied';
  button.title = 'Copied';
  button.setAttribute('aria-label', 'Copied');
  button.classList.add('did');
  setTimeout(() => {
    delete button.dataset.copying;
    button.innerHTML = old;
    button.title = title;
    if (aria) button.setAttribute('aria-label', aria);
    else button.removeAttribute('aria-label');
    button.classList.remove('did');
  }, 1600);
}
function frHosting() {
  return LIVE && !!lob.r && !TN && !lob.started && lob.r.open() && lob.members.some(p => p.isMe && p.sameTab && p.peer === lobHost());
}
async function frInvite(f) {
  const session = lob,
    key = proKey(),
    msg = $('frsend');
  if (!frHosting() || !FR.snap?.friends.some(x => x.id === f.id && x.on) || session.inv.has(f.id) || session.sending.has(f.id)) return;
  session.sending.add(f.id);
  msg.textContent = 'Sending invite…';
  frList();
  let sent = false;
  try {
    const j = await GR_FR.call({ a: 'invite', to: f.id, code: session.code });
    if (key !== proKey() || session !== lob) return;
    sent = !!j.ok;
    msg.textContent = sent ? 'Invite sent to ' + (f.nm || 'your friend') + '.' : FRERR[j.err] || 'Could not send that invite.';
    frApply(j);
  } catch (e) {
    msg.textContent = e?.status === 429 ? FRERR.slow : 'Could not reach the friends service.';
  } finally {
    session.sending.delete(f.id);
    if (sent) session.inv.add(f.id);
    if (session === lob) frList();
  }
}
function frBuild() {
  const L = $('frd');
  L.textContent = '';
  const h = mkEl('h2', 'frh'),
    n = mkEl('small', 'frn', '');
  n.id = 'frn';
  h.append(mkEl('span', '', 'Friends'), n);
  L.append(h);
  if (rootRoom) {
    const play = btn(lobEntryLabel(), openFriendMatch, 'lbtn frplay');
    play.setAttribute('aria-controls', 'lobby');
    L.append(play);
    const msg = mkEl('p', 'frnote', frHosting() ? 'Hosting match ' + lob.code + ' · Invite an online friend.' : '');
    msg.id = 'frsend';
    msg.setAttribute('role', 'status');
    L.append(msg);
  }
  const list = mkEl('div');
  list.id = 'frl';
  L.append(list);
  const ft = mkEl('div', 'frft'),
    r1 = mkEl('div', 'frf1');
  const add = btn(
    '+ Add friend',
    () => {
      FR.addOpen = frAddShown() ? -1 : 1;
      frAddVis(true);
    },
    'lbtn sm'
  );
  add.id = 'fradd';
  add.setAttribute('aria-controls', 'fradw');
  add.setAttribute('aria-expanded', 'false');
  const c = mkEl('span', 'frcd'),
    code = mkEl('b', '', FR.code || '......');
  code.id = 'frcode';
  code.style.userSelect = 'text';
  code.style.webkitUserSelect = 'text';
  const cp = frIc('frcp', FRI.cp, 'Copy friend code', () => frCopy(cp, FR.code, 'friend code', ft));
  cp.disabled = !FR.code;
  c.append(mkEl('span', '', 'Your friend code'), code, cp);
  r1.append(add, c);
  ft.append(r1);
  const aw = mkEl('div', 'fradw'),
    row = mkEl('div', 'lrow'),
    inp = mkEl('input'),
    msg = mkEl('p', '');
  aw.id = 'fradw';
  inp.placeholder = 'Friend code · 6 characters';
  inp.maxLength = 8;
  inp.autocomplete = 'off';
  inp.setAttribute('aria-label', 'Friend code to add');
  msg.id = 'frmsg';
  msg.setAttribute('aria-live', 'polite');
  const go = async () => {
    msg.textContent = 'Sending...';
    const r = await frAdd(inp.value);
    msg.textContent = r;
    if (r === 'Request sent.' || r === 'You are now friends.') inp.value = '';
  };
  inp.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Enter') go();
  });
  inp.addEventListener('keyup', e => e.stopPropagation());
  row.append(inp, btn('Add', go, 'lbtn go'));
  aw.append(row, mkEl('p', 'frhint', 'You can also add a rider from the leaderboard.'));
  ft.append(aw, msg);
  const vis = mkEl('button', 'frvis');
  vis.type = 'button';
  vis.setAttribute('role', 'switch');
  vis.title = 'Choose whether friends can see you are online';
  const vt = () => {
    vis.textContent = '';
    vis.append(mkEl('i'), document.createTextNode(PROG.hide ? 'Hidden from friends' : 'Visible to friends'));
    vis.classList.toggle('off', !!PROG.hide);
    vis.setAttribute('aria-checked', PROG.hide ? 'false' : 'true');
  };
  vis.onclick = () => {
    PROG.hide = PROG.hide ? 0 : 1;
    vt();
    frSoon(100);
  };
  vt();
  ft.append(vis);
  L.append(ft);
  frCommunity(L);
  frList();
}
/* the friends list is saved on this device (names and levels only) so it still shows when the service cannot be reached */
function frCk() {
  return 'gr-frc-' + (PRO.cur || '');
}
function frSave() {
  try {
    const s = FR.snap;
    if (!s || !PRO.cur || !s.friends) return;
    sv(frCk(), JSON.stringify({ f: s.friends.map(f => ({ id: f.id, code: f.code, nm: f.nm, lv: f.lv, c: f.c })) }));
  } catch (e) {}
}
function frLoad() {
  try {
    const o = JSON.parse(ld(frCk()) || 'null');
    if (o && Array.isArray(o.f))
      return o.f
        .filter(f => f && /^[a-f0-9]{16}$/.test(f.id))
        .map(f => ({
          id: f.id,
          code: f.code,
          nm: String(f.nm || 'Rider').slice(0, 16),
          lv: Math.max(1, Math.min(MAXLV, +f.lv | 0 || 1)),
          c: f.c,
          on: 0,
          room: '',
          saved: 1
        }));
  } catch (e) {}
  return null;
}
function frWho(f, extra) {
  const w = mkEl('span', 'frwho');
  w.append(embEl(f.em | 0, 18), mkEl('span', 'frnm', f.nm || 'Rider'), lvBadge(f.lv || 1));
  if (extra) w.append(extra);
  return w;
}
function frSw(c, off) {
  const s = mkEl('span', 'frsw' + (off ? ' off' : ''));
  s.style.setProperty('--fc', frHex(c));
  return s;
}
function frStat(f) {
  return f.saved ? '' : !f.on ? 'offline' : !f.room ? 'online' : f.room.indexOf('lb-') === 0 ? 'private' : 'arena ' + f.room.slice(5);
}
function frList() {
  const e = $('frl');
  if (!e || $('frd').style.display !== 'block') return;
  const focus = document.activeElement;
  const activeFriend = e.contains(focus) && focus.closest('.fr')?.dataset.rider;
  const cd = $('frcode');
  if (cd && FR.code) {
    cd.textContent = FR.code;
    cd.nextElementSibling.disabled = false;
  }
  e.textContent = '';
  let s = FR.snap;
  const hn = $('frn');
  if (!s) {
    if (hn) hn.textContent = '';
    const sv0 = frLoad();
    if (!sv0 || !sv0.length) {
      e.append(mkEl('p', 'frnote', FR.err ? 'Cannot reach the friends service right now. It will keep trying.' : 'Loading...'));
      frAddVis();
      return;
    }
    s = { friends: sv0, reqs: [], out: [], unread: 0 };
    e.append(
      mkEl(
        'p',
        'frnote',
        FR.err ? 'Cannot reach the friends service, so this is your last saved list.' : 'Showing your last saved list while it loads...'
      )
    );
  } else if (hn) {
    const on = s.friends.filter(f => f.on).length;
    hn.textContent = on ? '· ' + on + ' online' : '';
  }
  s.reqs.forEach(r => {
    const d = mkEl('div', 'row fr rq'),
      l = mkEl('div', 'frl1'),
      w = frWho(r),
      nm = r.nm || 'Rider';
    l.append(
      frSw(r.c, false),
      w,
      mkEl('span', 'frs1', 'request'),
      frIc('lbtn sm go frab', FRI.ok, 'Accept ' + nm, () => frAct('acc', r.id)),
      frIc('lbtn sm frab', FRI.x, 'Decline ' + nm, () => frAct('dec', r.id))
    );
    d.append(l);
    e.append(d);
  });
  if (!s.friends.length && !s.reqs.length) e.append(mkEl('p', 'frnote', 'No friends yet. Share your friend code or enter theirs.'));
  const hosting = frHosting();
  [...s.friends]
    .sort((a, b) => (b.un | 0) - (a.un | 0) || (b.on | 0) - (a.on | 0) || String(a.nm).localeCompare(String(b.nm)))
    .forEach(f => {
      const off = !f.on && !f.saved,
        nm = f.nm || 'Rider',
        d = mkEl('div', 'row fr' + (f.un ? ' unr' : '') + (off ? ' off' : '')),
        l = mkEl('div', 'frl1');
      d.dataset.rider = f.id;
      const m = mkEl('button', 'frmain');
      m.type = 'button';
      m.setAttribute('aria-label', 'Message ' + nm + (f.un ? ', ' + (f.un | 0) + ' new' : ''));
      m.onclick = ev => {
        ev.stopPropagation();
        frThread(f);
      };
      const st = frStat(f),
        ss = mkEl('span', 'frs1' + (f.on && !f.saved ? ' on' : ''), st);
      m.append(frSw(f.c, off), frWho(f, f.un ? mkEl('span', 'dmb', String(f.un | 0)) : null));
      if (st) m.append(ss);
      {
        const rv = rvOf(f.code);
        if (rv) {
          const t = mkEl('span', 'rvs' + (rv.w > rv.l ? ' up' : rv.w < rv.l ? ' dn' : ''), rvTxt(rv));
          t.title = 'Your record against ' + nm + ': you ' + rv.w + ', ' + nm + ' ' + rv.l;
          m.append(t);
        }
      }
      l.append(m);
      if (f.on && f.room) l.append(btn('Join', () => frJoin(f), 'lbtn sm go frj'));
      if (hosting && f.on && f.room !== 'lb-' + lob.code.toLowerCase()) {
        const sent = lob.inv.has(f.id),
          busy = lob.sending.has(f.id),
          invite = btn(sent ? 'Invited' : busy ? 'Sending…' : 'Invite', () => frInvite(f), 'lbtn sm fri');
        invite.disabled = sent || busy;
        invite.title = (sent ? 'Invited ' : 'Invite ') + nm;
        l.classList.add('frhost');
        l.append(invite);
      }
      const mo = frIc('frmo', FRI.more, 'More for ' + nm, () => {
        FR.menu = FR.menu === f.id ? '' : f.id;
        frList();
      });
      mo.setAttribute('aria-expanded', FR.menu === f.id ? 'true' : 'false');
      l.append(mo);
      d.append(l);
      {
        const br = bdRow(Object.assign({}, f, { ch: champIs(f.nm) }), false);
        if (br) d.append(br);
      }
      if (f.un && f.lm) d.append(mkEl('div', 'dmp', '"' + f.lm + '"'));
      if (FR.menu === f.id) {
        const x = mkEl('div', 'frst');
        x.append(
          btn(
            'Remove friend',
            () => {
              FR.menu = '';
              frAct('rm', f.id);
            },
            'lbtn sm frrm'
          )
        );
        d.append(x);
      }
      d.onclick = ev => {
        if (!ev.target.closest('button')) frThread(f);
      };
      e.append(d);
      if (activeFriend === f.id) {
        const next = [...d.querySelectorAll('button')].find(b => !b.disabled && b.className === focus.className);
        (next || m).focus({ preventScroll: true });
      }
    });
  if (s.out.length) {
    const w = mkEl('div', 'frwt');
    w.append(mkEl('span', '', 'Waiting:'));
    s.out.forEach(o => {
      const c = mkEl('span', 'frchip');
      c.append(
        document.createTextNode(o.nm || 'Rider'),
        frIc('frcx', FRI.x, 'Cancel request to ' + (o.nm || 'Rider'), () => frAct('rm', o.id))
      );
      w.append(c);
    });
    e.append(w);
  }
  rvList(e);
  frAddVis();
}
/* ===== direct messages: friends write to each other, online or not; unread ones wait on the server ===== */
function dmTime(t) {
  const d = new Date(t),
    n = new Date(),
    hm = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return d.toDateString() === n.toDateString() ? hm : d.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ' ' + hm;
}
function frThread(f) {
  if (FR.view === 'list') menuRemember();
  clearInterval(FR.thPoll);
  FR.view = 'th';
  FR.th = { id: f.id, nm: f.nm || 'Rider', lv: f.lv || 1, last: 0, msgs: [], loaded: false };
  frThBuild();
  frThLoad(true);
  FR.thPoll = setInterval(() => {
    if (!document.hidden) frThLoad();
  }, 5000);
}
function frBack() {
  clearInterval(FR.thPoll);
  FR.th = null;
  FR.view = 'list';
  frBuild();
  frSync();
  menuResume();
}
function frThBuild() {
  const L = $('frd'),
    T = FR.th;
  L.textContent = '';
  const h = mkEl('h2', 'frh frhth');
  h.append(frIc('frbk', FRI.bk, 'Back to friends', frBack), mkEl('span', 'frnm', T.nm), lvBadge(T.lv || 1));
  L.append(h);
  const st = mkEl('p', 'frts');
  st.id = 'frts';
  L.append(st);
  const box = mkEl('div');
  box.id = 'frth';
  box.setAttribute('aria-live', 'polite');
  L.append(box);
  const row = mkEl('div', 'lrow'),
    inp = mkEl('input');
  inp.id = 'frti';
  inp.placeholder = 'Write a message';
  inp.maxLength = 200;
  inp.autocomplete = 'off';
  inp.setAttribute('aria-label', 'Message to ' + T.nm);
  const go = () => frThSend(inp);
  inp.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Enter') go();
  });
  inp.addEventListener('keyup', e => e.stopPropagation());
  row.append(inp, btn('Send', go, 'lbtn go'));
  L.append(row);
  const m = mkEl('p', 'frtm');
  m.id = 'frtm';
  m.setAttribute('aria-live', 'polite');
  L.append(m);
  frThStatus();
  frThDraw();
}
function frThStatus() {
  const e = $('frts'),
    T = FR.th;
  if (!e || !T) return;
  const f = FR.snap && FR.snap.friends.find(x => x.id === T.id);
  e.textContent = !f ? '' : !f.on ? 'Offline right now. They will see your messages when they log in.' : 'Online now.';
}
function frThDraw() {
  const b = $('frth'),
    T = FR.th;
  if (!b || !T) return;
  const stick = !b.childElementCount || b.scrollHeight - b.scrollTop - b.clientHeight < 40;
  b.textContent = '';
  if (!T.msgs.length) b.append(mkEl('p', '', T.loaded ? 'No messages yet. Say hi.' : 'Loading...'));
  for (const m of T.msgs) {
    const d = mkEl('div', 'dmm ' + (m.me ? 'me' : 'th'));
    d.append(document.createTextNode(m.tx), mkEl('small', '', dmTime(m.t)));
    const match = m.inv && !m.me && /^Private match invite: ([A-HJ-NP-Z2-9]{4,8})$/.exec(m.tx);
    if (match && Date.now() - m.t < 300000) {
      const code = match[1];
      d.append(
        btn(
          'Join match',
          () => {
            if (Date.now() - m.t >= 300000) {
              $('frtm').textContent = 'Ask for a new invite.';
              return;
            }
            if (run || (lob.r && lob.code !== code)) {
              $('frtm').textContent = 'Leave your current ride or lobby first.';
              return;
            }
            openFriendMatch();
            if (!lob.r) enterLobby(code, false, false, true);
          },
          'lbtn sm go'
        )
      );
    }
    b.append(d);
  }
  if (stick) b.scrollTop = b.scrollHeight;
}
async function frThLoad(first) {
  const T = FR.th;
  if (!T || FR.thBusy) return;
  FR.thBusy = true;
  try {
    const j = await GR_FR.call({ a: 'th', id: T.id, since: first ? 0 : T.last });
    if (FR.th !== T) return;
    if (j && j.th && Array.isArray(j.th.msgs)) {
      T.loaded = true;
      let add = 0;
      for (const m of j.th.msgs) {
        if (!(m.n > T.last)) continue;
        T.last = m.n;
        T.msgs.push({ n: m.n, me: m.me ? 1 : 0, inv: m.inv === 1, t: +m.t || 0, tx: String(m.tx || '') });
        add++;
      }
      if (T.msgs.length > 100) T.msgs.splice(0, T.msgs.length - 100);
      if (add || first) frThDraw();
    } else if (j && j.err === 'nofriend') {
      const m = $('frtm');
      if (m) m.textContent = 'You are not friends with ' + T.nm + ' any more.';
    }
    frApply(j);
    if (FR.snap) FR.noted = Math.max(FR.noted, ...FR.snap.friends.map(f => f.ux | 0), 0);
  } catch (e) {
    const m = $('frtm');
    if (m && FR.th === T) m.textContent = 'Cannot reach the friends service right now.';
  } finally {
    FR.thBusy = false;
  }
}
async function frThSend(inp) {
  const T = FR.th,
    m = $('frtm');
  if (!T) return;
  const tx = inp.value.replace(/\s+/g, ' ').trim();
  if (!tx) {
    if (m) m.textContent = FRERR.empty;
    return;
  }
  if (m) m.textContent = 'Sending...';
  try {
    const j = await GR_FR.call({ a: 'msg', to: T.id, tx });
    if (FR.th !== T) return;
    if (j.ok) {
      inp.value = '';
      if (m) m.textContent = '';
      FR.thBusy = false;
      frThLoad();
    } else if (m) m.textContent = FRERR[j.err] || 'Could not send that message.';
    frApply(j);
  } catch (e) {
    if (m && FR.th === T) m.textContent = e && e.status === 429 ? FRERR.slow : 'Could not reach the friends service.';
  }
}
/* when new messages arrive while riding, a line in the corner; when you are in the menu, a big box (once per new message, and not while another panel is open) */
function dmAnn() {
  const s = FR.snap;
  if (!s) return;
  const mx = Math.max(0, ...s.friends.map(f => f.ux | 0));
  if (FR.annMax === null) {
    FR.annMax = mx;
    return;
  }
  if (mx > FR.annMax) {
    if (run) {
      for (const f of s.friends)
        if ((f.ux | 0) > FR.annMax)
          annPost([document.createTextNode((f.nm || 'A friend') + ' sent you a message. Open the menu, then Friends.')], '');
      SND.play('chat');
    }
    FR.annMax = mx;
  }
}
function dmNotify() {
  const s = FR.snap;
  if (!s || !(s.unread > 0) || run || $('dmn').style.display === 'block') return;
  const mx = Math.max(0, ...s.friends.map(f => f.ux | 0));
  if (mx <= FR.noted) return;
  if (FR.noted > 0 && Date.now() - FR.dmnT < 45000) return;
  if (
    ['prg', 'frd', 'wn', 'dci', 'glb', 'lobby', 'stg', 'pz', 'win', 'lb', 'inv', 'itg'].some(id => {
      const e = $(id);
      return e && getComputedStyle(e).display !== 'none';
    })
  )
    return;
  FR.noted = mx;
  FR.dmnT = Date.now();
  dmnShow(true);
}
function dmnShow(on) {
  const L = $('dmn');
  L.style.display = on ? 'block' : 'none';
  if (!on) return;
  L.textContent = '';
  const s = FR.snap,
    fs = s ? s.friends.filter(f => (f.un | 0) > 0).sort((a, b) => (b.ux | 0) - (a.ux | 0)) : [],
    n = fs.reduce((t, f) => t + (f.un | 0), 0);
  L.append(mkEl('h2', '', n === 1 ? '1 new message' : n + ' new messages'), mkEl('p', '', 'Your friends wrote to you.'));
  fs.slice(0, 4).forEach(f => {
    const d = mkEl('div', 'row'),
      a = mkEl('span', '', f.nm || 'Rider');
    a.style.flex = '1';
    a.prepend(lvBadge(f.lv || 1));
    a.append(mkEl('span', 'dmb', String(f.un | 0)));
    d.append(
      a,
      btn(
        'Read',
        () => {
          dmnShow(false);
          frShow(true);
          frThread(f);
        },
        'lbtn sm go'
      )
    );
    if (f.lm) d.append(mkEl('div', 'dmp', '"' + f.lm + '"'));
    L.append(d);
  });
  if (fs.length > 4) L.append(mkEl('p', '', 'and ' + (fs.length - 4) + ' more friends.'));
  const r = mkEl('div', 'lrow');
  r.append(
    btn(
      'Open Friends',
      () => {
        dmnShow(false);
        frShow(true);
      },
      'lbtn go'
    ),
    btn('Later', () => dmnShow(false))
  );
  L.append(r);
  try {
    SND.play('chat');
  } catch (e) {}
}

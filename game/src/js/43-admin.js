/* ===== The owner's Admin panel (2.74). Only the owner (Cook; client/shim.js GR_OWN.me) sees it: an entry in the main menu navigation and an Admin
   button in the ride's top bar. Every action goes to POST /admin (src/admin.js), which checks the owner's private key, so the page only
   hides the panel from everyone else; it cannot be used by them.
   Every rider's game also takes what the owner sets, from the server only ('adm' events from peer 'srv', and GR_NET.adm on connecting):
   ADM.bx  Double XP until then (xpMul adds 1)
   ADM.ru  public arena rules: w first to w derezzes, b: 0 no bots, i: 0 no items (admRuleTick applies them in the public arena only)
   and the owner's announcements (admAnnounce).
   2.75: a warning to one rider (w, admWarn) and a name the owner reset (nh). The panel adds live stats, the chat log, rider cards
   (admCard), and bans that follow the rider (id) as well as the device (by).
   2.76: ADM.ev, an arena event in the public arena: storm (item boxes come back 4 times as fast, admStorm in js/12-items.js), speed (25%
   faster, admSpd in step()), bounty (every derez of that device pays ADM_BOUNTY XP, admBountyHit in js/06-network.js). The panel adds
   scheduled Double XP, events, the Owner's Cup, gifts to everyone online and Discord posts. ===== */
var ADM = {
  bx: 0,
  ru: null,
  seen: 0,
  bSet: 0,
  cfg: null,
  log: [],
  who: [],
  found: [],
  msg: '',
  busy: false,
  open: false,
  quick: false,
  states: [],
  scope: 'all',
  poll: 0,
  draft: null,
  stats: null,
  chat: null,
  card: null,
  cardOpen: 0,
  ev: null
};
const admMe = () => LIVE && !!window.GR_OWN && GR_OWN.me();
const admBx = () => !!ADM && Date.now() < ADM.bx;
const admPub = () => LIVE && !duel && !tnOn() && /^main-/.test(curRoom());
const admNoItems = () => !!ADM && !!ADM.ru && ADM.ru.i === 0 && admPub();
const admNoBots = () => ADM?.ru?.b === 0 && admPub();
const admRuleText = ru =>
  'First to ' + (ru?.w || 30) + ' · Bots ' + (ru?.b === 0 ? 'off' : 'on') + ' · Items ' + (ru?.i === 0 ? 'off' : 'on');
function admNotice(rules = ADM.ru) {
  if (!over || !admPub()) return;
  let e = $('nextRules');
  if (!e) {
    e = mkEl('div', '');
    e.id = 'nextRules';
    e.setAttribute('role', 'status');
    $('wt').after(e);
  }
  e.textContent = 'Next match · ' + admRuleText(rules);
}

/* what the server says the owner set */
function admTake(d) {
  if (!d || typeof d !== 'object') return;
  if (typeof d.m === 'string') return admAnnounce(d.m);
  if (typeof d.w === 'string') return admWarn(d.w);
  if ('nh' in d)
    return admAnnounce(
      d.nh
        ? 'The owner reset your name: other riders see you as Rider. Pick a new rider name (Settings, Account) to be seen again.'
        : 'The owner gave you your name back.'
    );
  if ('bx' in d) {
    const was = admBx();
    ADM.bx = Date.now() + Math.max(0, Math.min(4 * 36e5, +d.bx || 0));
    if (!was && admBx() && ADM.seen) admAnnounce('Double XP is on for ' + admLeft(ADM.bx - Date.now()) + '!', true);
  }
  if ('ru' in d) ADM.ru = d.ru && typeof d.ru === 'object' ? d.ru : null;
  if ('bx' in d) admEvTake(d.ev); /* the public part always comes whole: no ev means none */
  ADM.seen = 1;
  admRuleTick();
  if (ovOn()) alRender();
  if ('ru' in d && $('nextRules')) admNotice();
  if (ADM.open && 'ru' in d) admLoadRules();
}
/* ===== 2.76: arena events ===== */
const ADM_BOUNTY = 300;
/* this device's id (client/shim.js keeps it; the arena knows riders by it). myUid() only knows it inside a private lobby. */
const admUid = () => {
  try {
    return localStorage.getItem('gr-uid') || '';
  } catch (e) {
    return '';
  }
};
const ADM_EVN = { storm: 'Item storm', speed: 'Speed round', bounty: 'Bounty' };
function admEvTake(v) {
  const was = ADM.ev;
  ADM.ev =
    v && typeof v === 'object' && ADM_EVN[v.k]
      ? { k: v.k, u: Date.now() + Math.max(0, Math.min(18e5, +v.ms || 0)), by: String(v.by || ''), nm: clean(v.nm) || 'Rider' }
      : null;
  const e = ADM.ev;
  if (!e || (was && was.k === e.k && was.by === e.by && Math.abs(was.u - e.u) < 5000)) return;
  const left = admLeft(e.u - Date.now());
  const mine = e.k === 'bounty' && e.by === admUid();
  admAnnounce(
    e.k === 'storm'
      ? 'Item storm for ' + left + ': item boxes come back 4 times as fast!'
      : e.k === 'speed'
        ? 'Speed round for ' + left + ': everyone rides 25% faster!'
        : mine
          ? 'There is a bounty on you for ' + left + ': every rider who derezzes you gets bonus XP!'
          : 'Bounty on ' + e.nm + ' for ' + left + ': +' + ADM_BOUNTY + ' XP for every derez of them!'
  );
}
/* function declarations: step() and bxTick() in earlier files call these on every frame, so they must exist before this file runs */
function admEv(k) {
  return typeof ADM === 'object' && !!ADM && !!ADM.ev && ADM.ev.k === k && Date.now() < ADM.ev.u && admPub();
}
function admSpd() {
  return admEv('speed') ? 1.25 : 1;
}
function admStorm() {
  return admEv('storm');
}
function admBountyHit(peer) {
  if (!admEv('bounty')) return;
  const c = remotes.get(peer);
  if (!c || !c.by || c.by !== ADM.ev.by) return;
  xpAdd(ADM_BOUNTY, 'bounty');
  banner('Bounty! +' + Math.round(ADM_BOUNTY * xpMul()) + ' XP for derezzing ' + ADM.ev.nm, 3500);
}
const admLeft = ms => {
  const m = Math.max(1, Math.round(ms / 6e4));
  return m >= 60 ? Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : '') : m + ' min';
};
/* a gold message at the top of every screen, menus included */
function admAnnounce(m, xp) {
  let e = $('admA');
  if (!e) {
    e = mkEl('div', '');
    e.id = 'admA';
    e.setAttribute('role', 'status');
    document.body.append(e);
  }
  e.textContent = '';
  e.append(ownTag(), mkEl('span', '', String(m).slice(0, 160))); /* the server already filtered it; clean() is for names (16 letters) */
  e.className = 'on';
  clearTimeout(ADM.annT);
  ADM.annT = setTimeout(() => (e.className = ''), 9000);
  try {
    SND.play('ding');
  } catch (er) {}
}
/* A rule push takes precedence over a menu poll that may still be in flight. */
function arenaTarget() {
  if (ADM && ADM.seen) return ADM.ru?.w || 30;
  return alRoom()?.win || AL.d?.win || 30;
}
/* the owner's rules, in the public arena only (tournaments, private matches and duels keep their own) */
function admRuleTick() {
  if (!ADM) return;
  const ru = ADM.ru,
    pub = admPub();
  const noItems = admNoItems();
  if (noItems && !ADM.itemsOff) itemReset();
  ADM.itemsOff = noItems;
  /* Keep the finished score and its denominator together until resetScores runs. */
  if (!pub || !over) matchTarget(pub || !run ? arenaTarget() : 30);
  const nob = pub && !!ru && ru.b === 0;
  if (nob && aiM !== 0) {
    ADM.bSet = 1;
    applyAI(0);
  } else if (!nob && ADM.bSet && pub) {
    ADM.bSet = 0;
    applyAI(15);
  }
}
setInterval(() => {
  const n = window.GR_NET;
  if (n && n.adm && n.admT !== ADM.netT) {
    ADM.netT = n.admT;
    admTake(n.adm);
  }
  admRuleTick();
  admEntry();
}, 1000);
function admHook(r) {
  if (r && r.on)
    r.on('adm', m => {
      if (!m || m.peer !== 'srv') return;
      if (window.GR_NET) ADM.netT = GR_NET.admT;
      admTake(m.data);
    });
}

/* ===== the panel (the owner only) ===== */
function admEntry() {
  const me = admMe();
  if (ADM.open && !me) admShow(false);
  let b = $('admb');
  if (!b && me && $('hb')) {
    b = btn('Admin', () => admShow(!ADM.open), 'ui');
    b.id = 'admb';
    $('hb').insertBefore(b, $('pzb'));
  }
  if (b) b.style.display = me ? '' : 'none';
  let t = $('tadm');
  if (!t && me && $('mnav')) {
    t = btn('', () => admShow(true), '');
    t.id = 'tadm';
    t.setAttribute('aria-label', 'Admin panel');
    t.title = 'Admin panel';
    t.innerHTML =
      '<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m12 2 8 3v6q0 6-8 11-8-5-8-11V5zM8 11l3 3 5-5"/></svg>';
    t.append(mkEl('span', 'mnl', 'Admin'));
    $('mnav').append(t);
  }
  if (t) t.style.display = me ? '' : 'none';
}
async function admCall(body) {
  if (!admMe()) return { e: 'owner' };
  try {
    return (await GR_OWN.call(body)).j || {};
  } catch (e) {
    return { e: 'down' };
  }
}
const ADM_ERR = {
  partial: 'Some arenas could not be reached. Check each queue before retrying.',
  owner: 'Only the owner can do that (sign in as Cook).',
  down: 'Could not reach the server. Try again.',
  bad: 'That did not look right.',
  empty: 'Type a message first.',
  rider: 'No rider with that name.',
  link: 'That rider has not linked Discord, so coins cannot be sent.',
  pay: 'The casino did not take the payment. Try again in a minute.',
  off: 'Casino payments are not set up on the server.',
  many: 'There are already 6 scheduled. Drop one first.',
  full: 'The tournament list is full right now.',
  nobody: 'Nobody else is online right now.',
  gone: 'That rider is not online any more.',
  self: 'You cannot do that to the owner.'
};
/* actions run one after another: a second tap while one is on its way waits its turn instead of being lost */
function admDo(body, okMsg) {
  const p = (ADM.q || Promise.resolve()).then(async () => {
    ADM.msg = 'Working...';
    admRender();
    const j = await admCall(body);
    ADM.msg = j.ok ? (typeof okMsg === 'function' ? okMsg(j) : okMsg) : ADM_ERR[j.e] || 'That did not work (' + (j.e || 'error') + ').';
    if (j.cfg) ADM.cfg = j.cfg;
    if (['rules', 'queueRules', 'cancelRules'].includes(body.a)) {
      if (j.ok) ADM.draft = null;
      await admLoadRules();
    }
    await admRefresh(['ban', 'unban', 'mute', 'name', 'gift'].includes(body.a));
    return j;
  });
  ADM.q = p.catch(() => {});
  return p;
}
async function admRefresh(who) {
  const j = await admCall({ a: 'cfg' });
  if (j.ok) {
    ADM.cfg = j.cfg;
    ADM.log = j.log || [];
    ADM.off = Date.now() - j.now;
  }
  if (who && !ADM.quick) {
    const [w, s] = await Promise.all([admCall({ a: 'who' }), admCall({ a: 'stats' })]);
    if (w.ok) ADM.who = w.list || [];
    if (s.ok) ADM.stats = s;
  }
  admRender();
}
function admShow(on, quick = run) {
  let P = $('adp');
  if (on && !admMe()) return;
  if (!P) {
    P = mkEl('div', 'ui');
    P.id = 'adp';
    P.setAttribute('role', 'dialog');
    P.setAttribute('aria-label', 'Admin panel');
    P.addEventListener('keydown', e => e.stopPropagation());
    document.body.append(P);
    PNL.adp = () => admShow(false);
    pnlX('adp');
  }
  ADM.open = !!on;
  document.body.classList.toggle('adRiding', !!on && quick);
  clearInterval(ADM.tick);
  ADM.poll++;
  P.style.display = on ? 'block' : 'none';
  if (on) {
    clearInput();
    hbOpen(false);
    ADM.quick = quick;
    ADM.scope = quick ? curRoom() : 'all';
    ADM.states = [];
    ADM.draft = ADM.rider = ADM.health = null;
    P.classList.toggle('adquick', quick);
    P.scrollTop = 0;
    ADM.msg = '';
    admRender();
    if (!run) P.querySelector('.pnx')?.focus({ preventScroll: true });
    admRefresh(true);
    admLoadRules();
    if (!quick) admLoadHealth();
    let lastPoll = Date.now();
    ADM.tick = setInterval(() => {
      if (ADM.quick) {
        if (ADM.scope !== curRoom()) return admShow(false);
        admRideTick();
      }
      if (Date.now() - lastPoll >= 10000 && !document.hidden) {
        lastPoll = Date.now();
        admLoadRules();
      }
    }, 400);
  } else if (!run) $('tadm')?.focus({ preventScroll: true });
}
/* Refresh only the rules section when another arena finishes. Leave the other inputs alone. */
async function admLoadRules() {
  if (!ADM.open || (ADM.quick && !admPub())) return;
  const seq = ++ADM.poll;
  const j = await admCall({ a: 'rulesState', room: ADM.quick ? ADM.scope : 'all' });
  if (seq !== ADM.poll || !ADM.open) return;
  const states = j.states || [{ room: ADM.scope, unavailable: true }];
  if (JSON.stringify(ADM.states) === JSON.stringify(states)) return;
  ADM.states = states;
  $('adRules')?.refresh();
}
function admRulesView(row) {
  const box = mkEl('div', 'adrules');
  box.id = 'adRules';
  const select = (label, options, value) => {
    const s = document.createElement('select');
    s.setAttribute('aria-label', label);
    for (const [v, text] of options) {
      const o = mkEl('option', '', text);
      o.value = v;
      s.append(o);
    }
    s.value = value;
    return s;
  };
  box.refresh = () => {
    box.textContent = '';
    const room = ADM.scope,
      all = room === 'all';
    if (!ADM.quick) {
      const scope = select(
        'Public arenas',
        [['all', 'All public arenas'], ...Array.from({ length: 6 }, (_, i) => ['main-' + (i + 1), 'Arena ' + (i + 1)])],
        room
      );
      scope.onchange = () => {
        ADM.scope = scope.value;
        ADM.draft = null;
        ADM.msg = $('adp').querySelector('.admsg').textContent = '';
        box.refresh();
      };
      box.append(row(scope, mkEl('span', 'adnote', 'At each arena’s next finish')));
    }
    const states = ADM.states.filter(s => all || s.room === room);
    if (!states.length) {
      box.append(mkEl('p', 'adnote', ADM.states.length ? 'Rules unavailable' : 'Checking rules…'));
      return;
    }
    const live = states.filter(s => !s.unavailable);
    const summary = (key, label) => {
      const groups = new Map();
      for (const s of states) {
        const value = s.unavailable ? 'Unavailable' : key === 'pending' && !s.pending ? 'Nothing queued' : admRuleText(s[key]);
        if (!groups.has(value)) groups.set(value, []);
        groups.get(value).push(s.room.slice(5));
      }
      const line = mkEl('div', 'adsummary ' + key);
      line.append(mkEl('b', '', label));
      const list = mkEl('div', '');
      for (const [text, ids] of groups) list.append(mkEl('div', '', (groups.size > 1 ? 'A' + ids.join(', ') + ' · ' : '') + text));
      line.append(list);
      box.append(line);
    };
    if (!ADM.quick) summary('active', 'Now');
    summary('pending', 'Next');
    if (!live.length) return;
    const pending = live.some(s => s.pending);
    const ru = ADM.draft || live[0].pending || live[0].active || {};
    const options = [0, 10, 20, 50, 100];
    if (ru.w && !options.includes(ru.w)) options.push(ru.w);
    const w = select(
      'Score target',
      options.map(n => [n, 'First to ' + (n || 30)]),
      ru.w || 0
    );
    w.dataset.k = 'w';
    const toggle = (k, label) => {
      const l = mkEl('label', 'adchk'),
        x = document.createElement('input');
      x.type = 'checkbox';
      x.dataset.c = k;
      x.checked = ru[k] !== 0;
      l.append(x, ' ' + label);
      return l;
    };
    const bots = toggle('b', 'Bots'),
      items = toggle('i', 'Items');
    const read = () => ({ w: +w.value, b: +bots.firstChild.checked, i: +items.firstChild.checked });
    const editor = row(w, bots, items);
    editor.onchange = () => (ADM.draft = read());
    const actions = row(
      btn(
        pending ? 'Replace queue' : 'Queue next round',
        () =>
          admDo(
            { a: 'queueRules', room, ...read() },
            all ? 'Queued for each arena’s next finish.' : 'Queued for Arena ' + room.slice(5) + '.'
          ),
        'lbtn sm go'
      )
    );
    if (pending) actions.append(btn('Cancel queue', () => admDo({ a: 'cancelRules', room }, 'Queue cancelled.'), 'lbtn sm'));
    box.append(editor, actions);
    if (all) {
      const now = mkEl('div', 'adnow');
      now.append(
        mkEl('p', 'adnote', 'Apply immediately · changes live matches and clears all queues'),
        row(
          btn('Apply to all arenas', () => admDo({ a: 'rules', ...read() }, 'Applied now to every public arena.'), 'lbtn sm'),
          btn('Reset all arenas now', () => admDo({ a: 'rules', rules: null }, 'All arenas back to normal.'), 'lbtn sm')
        )
      );
      box.append(now);
    }
  };
  box.refresh();
  return box;
}

/* The live score and rider picker never rebuild the rules form. Require an explicit rider selection, even after one leaves. */
function admRideTick() {
  const score = $('adp').querySelector('.adscore');
  if (!score) return;
  const text = admPub()
    ? over
      ? 'Up next · ' + admRuleText(ADM.ru)
      : 'Score ' + P.score + ' / ' + WIN + ' · Bots ' + (admNoBots() ? 'off' : 'on') + ' · Items ' + (admNoItems() ? 'off' : 'on')
    : 'Score ' + P.score;
  if (score.textContent !== text) score.textContent = text;
  const area = $('adp').querySelector('.adlocal');
  if (!area) return;
  const me = admUid(),
    riders = [...remotes.values()].filter(r => r.by && !r.ow && r.by !== me);
  const key = JSON.stringify(riders.map(r => [r.by, r.nm]));
  if (area.dataset.key === key) return;
  area.dataset.key = key;
  area.textContent = '';
  if (!riders.some(r => r.by === ADM.rider)) ADM.rider = null;
  if (!riders.length) return area.append(mkEl('p', 'adnote', 'No other riders here.'));
  const select = document.createElement('select'),
    actions = mkEl('div', 'adrow');
  select.setAttribute('aria-label', 'Rider in this arena');
  select.add(new Option('Select a rider', ''));
  for (const r of riders) select.add(new Option(r.nm, r.by));
  select.value = ADM.rider || '';
  select.onchange = () => {
    ADM.rider = select.value;
    actions.textContent = '';
    const r = riders.find(r => r.by === select.value);
    if (r && ADM.cfg) actions.append(...admModBtns(r.by, '', r.nm, ADM.cfg).slice(0, 2));
  };
  select.onchange();
  area.append(select, actions);
}

/* The running tab may predate the served build. Only compare releases we can identify. */
async function admLoadHealth() {
  const request = (ADM.healthRequest || 0) + 1;
  ADM.healthRequest = request;
  let data = {};
  try {
    const res = await fetch('/build.json', { cache: 'no-store' });
    if (!res.ok) throw Error('No build');
    const { v, b } = await res.json();
    if (typeof v !== 'string' || !v) throw Error('No version');
    data = { v, b };
    const i = CHANGES.findIndex(change => change[0] === v);
    /* Two local changes can ship together. Skip a version that never received reports. */
    const versions = i < 0 ? [v] : CHANGES.slice(i, i + 3).map(change => change[0]);
    const j = await admCall({ a: 'health', versions });
    if (j.ok) data.rows = j.rows;
  } catch {}
  if (request !== ADM.healthRequest || !ADM.open || ADM.quick) return;
  ADM.health = data;
  $('adp').querySelector('.adhealth')?.replaceWith(admHealthView());
}
function admHealthView() {
  const d = ADM.health,
    box = mkEl('div', 'adhealth');
  if (!d || !d.v) {
    box.append(mkEl('p', 'adnote', d ? 'Served build unavailable' : 'Checking served build…'));
    return box;
  }
  box.append(mkEl('p', 'adnote', 'Serving v' + d.v + (d.b ? ' · ' + d.b : '')));
  if (!d.rows?.length) {
    box.append(mkEl('p', 'adnote', 'Reports unavailable'));
    return box;
  }
  const table = mkEl('table', '');
  const head = table.insertRow();
  for (const label of ['Version', 'Crashes', 'Lag reports', 'Lag votes', 'Median']) head.append(mkEl('th', '', label));
  for (const r of d.rows) {
    if (r.v !== d.v && !r.crashes && !r.votes?.n && !r.votes?.reports && !r.perf?.n) continue;
    const row = table.insertRow(),
      p = r.perf,
      votes = r.votes;
    row.insertCell().textContent = r.v;
    row.insertCell().textContent = r.crashes ?? 'Unavailable';
    row.insertCell().textContent = votes?.reports ?? 'Unavailable';
    row.insertCell().textContent = !votes ? 'Unavailable' : votes.n ? votes.laggy + ' / ' + votes.n : 'No votes';
    const median = row.insertCell();
    if (!p || !p.n) median.textContent = p ? 'No samples' : 'Unavailable';
    else {
      median.append(mkEl('span', '', p.fps + ' fps'));
      if (p.ping) median.append(mkEl('span', '', p.ping + ' ms'));
    }
    if (r.v !== d.v) break;
  }
  box.append(
    table,
    mkEl('p', 'adnote', 'Crashes count errors last seen within 14 days. Lag reports, Laggy votes / all votes and performance cover 7 days.')
  );
  return box;
}

function admRender() {
  const P = $('adp');
  if (!P || !ADM.open) return;
  const keep = P.querySelector('.pnxw'),
    vals = {};
  P.querySelectorAll('input[data-k],select[data-k]').forEach(e => (vals[e.dataset.k] = e.value));
  P.textContent = '';
  if (keep) P.append(keep);
  const c = ADM.cfg || { boost: 0, mutes: {}, bans: {}, rbans: {}, names: {}, rules: null },
    t = Date.now() - (ADM.off || 0);
  const sec = (title, ...kids) => {
    const s = mkEl('section', 'adsec');
    s.append(mkEl('h3', '', title), ...kids);
    P.append(s);
    return s;
  };
  const inp = (k, ph, max, type) => {
    const i = document.createElement('input');
    i.dataset.k = k;
    i.placeholder = ph;
    if (max) i.maxLength = max;
    if (type) i.type = type;
    i.value = vals[k] || '';
    return i;
  };
  const row = (...kids) => {
    const r = mkEl('div', 'adrow');
    r.append(...kids);
    return r;
  };
  const h = mkEl('h2', '');
  h.append(
    ownTag(),
    document.createTextNode(
      ADM.quick
        ? ' ' + (admPub() ? 'Arena ' + ADM.scope.slice(5) : duel ? 'Duel' : tnOn() ? 'Tournament' : 'Private match')
        : ' Admin panel'
    )
  );
  P.append(h);
  const st = mkEl('p', 'admsg', ADM.msg || '');
  st.setAttribute('aria-live', 'polite');
  P.append(st);

  if (ADM.quick) {
    P.append(mkEl('div', 'adscore'));
    if (admPub()) {
      sec('Next round', admRulesView(row));
      sec('Riders here', mkEl('div', 'adlocal'));
    } else P.append(mkEl('p', 'adnote', 'Public arena rules do not apply here.'));
    h.append(btn('Full panel', () => admShow(true, false), 'lbtn sm adfull'));
    admRideTick();
    return;
  }
  if (run) h.append(btn('Compact', () => admShow(true, true), 'lbtn sm'));
  sec('Release health', admHealthView());
  sec('Public arena rules', admRulesView(row));

  /* 2.75: live stats */
  sec('Live stats', admStatsView());

  /* announcement */
  const am = inp('ann', 'Message for every rider (160 letters)', 160);
  const chk = (k, l) => {
    const lb = mkEl('label', 'adchk'),
      x = document.createElement('input');
    x.type = 'checkbox';
    x.dataset.c = k;
    x.checked = !!ADM[k];
    x.onchange = () => (ADM[k] = x.checked);
    lb.append(x, document.createTextNode(' ' + l));
    return lb;
  };
  const send = () => {
    const v = am.value.trim();
    if (!v) return;
    const dc = ADM.annDc ? 1 : 0,
      ev = dc && ADM.annEv ? 1 : 0;
    admDo({ a: 'ann', m: v, dc, ev }, j =>
      dc
        ? j.dc
          ? 'Sent to every arena and posted in Discord.'
          : 'Sent to every arena; Discord did not take it.'
        : 'Announcement sent to every arena.'
    ).then(j => j && j.ok && ((am.value = ''), delete vals.ann));
  };
  am.onkeydown = e => e.key === 'Enter' && send();
  sec('Announcement', row(am, btn('Send', send, 'lbtn sm go')), row(chk('annDc', 'Also post in Discord'), chk('annEv', '@everyone')));

  /* Double XP */
  const bOn = c.boost > t;
  sec(
    'Double XP',
    mkEl(
      'p',
      'adnote',
      bOn ? 'On for ' + admLeft(c.boost - t) + ' more (on top of prime time and events).' : 'Off. It adds to prime time and Double XP week.'
    ),
    row(
      ...[
        [30, '30 min'],
        [60, '1 hour'],
        [120, '2 hours']
      ].map(([m, l]) => btn(l, () => admDo({ a: 'boost', min: m }, 'Double XP is on for ' + l + '.'), 'lbtn sm' + (bOn ? '' : ' go'))),
      ...(bOn ? [btn('Stop', () => admDo({ a: 'boost', min: 0 }, 'Double XP stopped.'), 'lbtn sm')] : [])
    ),
    ...admSchedView(c, t, inp, row)
  );

  /* 2.76: arena events and the Owner's Cup */
  sec('Arena events', ...admEvView(c, t, row));
  sec("Owner's Cup", ...admCupView(inp, row));
  sec('Gift everyone online', ...admGiftView(inp, row));

  /* riders online */
  const myBy = admUid();
  const list = mkEl('div', 'adlist');
  const seenBy = new Set();
  for (const r of ADM.who) {
    if (!r.by || r.by === myBy || r.ow || seenBy.has(r.by)) continue;
    seenBy.add(r.by);
    const nm = clean(r.nm) || 'Rider';
    const d = mkEl('div', 'adr');
    d.append(
      mkEl(
        'span',
        'adn',
        nm +
          (r.nh ? ' (shown as Rider)' : '') +
          (r.lv ? ' · LV ' + r.lv : '') +
          ' · ' +
          (r.room === 'main-1' ? 'arena 1' : 'arena ' + r.room.slice(5)) +
          (r.on ? '' : ' (menu)')
      )
    );
    d.append(...admModBtns(r.by, r.rid, nm, c));
    if (r.rid) d.append(btn('Card', () => admCard(r.rid), 'lbtn sm'));
    d.append(
      btn('Bounty', () => admDo({ a: 'ev', kind: 'bounty', min: 10, by: r.by, nm }, 'Bounty on ' + nm + ' for 10 minutes.'), 'lbtn sm')
    );
    list.append(d);
  }
  if (!list.childElementCount) list.append(mkEl('p', 'adnote', 'Nobody else is online right now.'));
  sec('Riders online', row(btn('Refresh', () => ((ADM.msg = ''), admRefresh(true)), 'lbtn sm')), list);

  /* 2.75: the chat log (every public arena, newest first) */
  const cl = mkEl('div', 'adlist adchat');
  if (ADM.chat)
    for (const x of ADM.chat.slice(0, 40)) {
      const d = mkEl('div', 'adr'),
        nm = clean(x.nm) || 'Rider';
      const tx = mkEl('span', 'adn adcm');
      tx.append(
        mkEl('b', '', admClock(x.t) + ' ' + nm + (x.mu ? ' (muted)' : '') + ': '),
        document.createTextNode(String(x.m || '').slice(0, 120))
      );
      d.append(tx);
      if (x.by && x.by !== myBy) {
        d.append(btn('Warn', () => admWarnAsk(x.by, nm), 'lbtn sm'));
        if (!c.mutes[x.by])
          d.append(btn('Mute', () => admDo({ a: 'mute', by: x.by, id: x.id, nm, on: 1 }, 'Muted ' + nm + '.'), 'lbtn sm'));
        if (x.id) d.append(btn('Card', () => admCard(x.id), 'lbtn sm'));
      }
      cl.append(d);
    }
  if (ADM.chat && !cl.childElementCount) cl.append(mkEl('p', 'adnote', 'No chat yet.'));
  sec(
    'Chat log',
    row(
      btn(
        ADM.chat ? 'Refresh' : 'Show chat',
        async () => {
          const j = await admCall({ a: 'chat' });
          ADM.chat = (j && j.list) || [];
          admRender();
        },
        'lbtn sm'
      )
    ),
    cl
  );

  /* muted and banned */
  const ml = Object.entries(c.mutes),
    bl = Object.entries(c.bans).filter(([, v]) => v.u === -1 || v.u > t),
    rl = Object.entries(c.rbans || {}).filter(([id, v]) => (v.u === -1 || v.u > t) && !bl.some(([, b]) => b.id === id));
  if (ml.length || bl.length || rl.length) {
    const L = mkEl('div', 'adlist');
    for (const [by, v] of ml) {
      const d = mkEl('div', 'adr');
      d.append(
        mkEl('span', 'adn', v.nm + ' · muted'),
        btn('Unmute', () => admDo({ a: 'mute', by, nm: v.nm, on: 0 }, 'Unmuted ' + v.nm + '.'), 'lbtn sm')
      );
      L.append(d);
    }
    for (const [key, v, isRid] of bl.map(x => [...x, 0]).concat(rl.map(x => [...x, 1]))) {
      const d = mkEl('div', 'adr');
      d.append(
        mkEl(
          'span',
          'adn',
          v.nm + ' · ' + (v.u === -1 ? 'banned' : 'out for ' + admLeft(v.u - t)) + (v.id || isRid ? ' (rider)' : ' (device)')
        ),
        btn('Unban', () => admDo(isRid ? { a: 'unban', id: key } : { a: 'unban', by: key }, 'Unbanned ' + v.nm + '.'), 'lbtn sm')
      );
      L.append(d);
    }
    sec('Muted and banned', L);
  }

  /* find a rider: their card has XP, coins, name reset and bans */
  const fn = inp('find', 'Rider name', 16);
  const find = async () => {
    const v = fn.value.trim();
    if (!v) return;
    const j = await admCall({ a: 'find', nm: v });
    ADM.found = (j && j.list) || [];
    ADM.msg = ADM.found.length ? '' : ADM_ERR.rider;
    admRender();
  };
  fn.onkeydown = e => e.key === 'Enter' && find();
  const gl = mkEl('div', 'adlist');
  for (const r of ADM.found) {
    const d = mkEl('div', 'adr');
    d.append(
      mkEl('span', 'adn', r.nm + ' · LV ' + r.lv),
      btn('Open card', () => admCard(r.id), 'lbtn sm go')
    );
    gl.append(d);
  }
  sec(
    'Find a rider',
    mkEl('p', 'adnote', 'Give XP or coins, reset a name or ban a rider from their card.'),
    row(fn, btn('Find', find, 'lbtn sm')),
    gl
  );

  /* what was done */
  if (ADM.log.length) {
    const L = mkEl('div', 'adlog');
    for (const x of ADM.log.slice(0, 12)) L.append(mkEl('div', '', admClock(x.t, 1) + '  ' + x.line));
    sec('Recent', L);
  }
  if (ADM.cardOpen) admCardView(P, sec, row, inp, c, t);
}
/* ===== 2.76: the panel's event sections ===== */
function admSchedView(c, t, inp, row) {
  const out = [];
  for (const s of c.sched || []) {
    const run = s.a <= t;
    const d = mkEl('div', 'adr');
    d.append(
      mkEl(
        'span',
        'adn',
        (run ? 'Running now, ' : admClock(s.a, 1) + ', ') + admLeft(s.min * 6e4) + (run ? '' : ' (Discord gets @everyone when it starts)')
      ),
      btn('Drop', () => admDo({ a: 'unsched', at: s.a }, 'Dropped.'), 'lbtn sm')
    );
    out.push(d);
  }
  const when = inp('schAt', '', 0, 'datetime-local'),
    dur = document.createElement('select');
  dur.dataset.k = 'schMin';
  for (const [v, l] of [
    ['60', '1 hour'],
    ['30', '30 min'],
    ['120', '2 hours'],
    ['180', '3 hours']
  ]) {
    const o = mkEl('option', '', l);
    o.value = v;
    dur.append(o);
  }
  if (ADM.schMin) dur.value = ADM.schMin;
  dur.onchange = () => (ADM.schMin = dur.value);
  out.push(
    row(
      mkEl('span', 'adnote', 'Schedule:'),
      when,
      dur,
      btn(
        'Schedule',
        () => {
          const at = new Date(when.value).getTime() + (ADM.off || 0);
          if (!(at > Date.now() + 4 * 6e4)) return ((ADM.msg = 'Pick a time at least 5 minutes from now.'), admRender());
          admDo({ a: 'sched', at, min: +dur.value }, 'Double XP scheduled; posted in Discord.').then(
            j => j && j.ok && ((when.value = ''), delete ADM.schAt)
          );
        },
        'lbtn sm'
      )
    )
  );
  return out;
}
function admEvView(c, t, row) {
  const v = c.ev && c.ev.u > t ? c.ev : null;
  return [
    mkEl(
      'p',
      'adnote',
      v
        ? (v.k === 'bounty' ? 'Bounty on ' + v.nm : ADM_EVN[v.k]) + ' for ' + admLeft(v.u - t) + ' more.'
        : 'Public arenas only. Put a bounty on a rider from Riders online.'
    ),
    row(
      btn(
        'Item storm (10 min)',
        () => admDo({ a: 'ev', kind: 'storm', min: 10 }, 'Item storm for 10 minutes.'),
        'lbtn sm' + (v ? '' : ' go')
      ),
      btn(
        'Speed round (10 min)',
        () => admDo({ a: 'ev', kind: 'speed', min: 10 }, 'Speed round for 10 minutes.'),
        'lbtn sm' + (v ? '' : ' go')
      ),
      ...(v ? [btn('Stop', () => admDo({ a: 'ev', kind: '' }, 'Event stopped.'), 'lbtn sm')] : [])
    )
  ];
}
function admCupView(inp, row) {
  const ti = inp('cupT', "Owner's Cup", 40),
    pw = inp('cupW', 'Champion coins', 6, 'number'),
    pr = inp('cupR', 'Every rider', 5, 'number'),
    when = document.createElement('select');
  if (!pw.value) pw.value = '10000';
  if (!pr.value) pr.value = '2500';
  when.dataset.k = 'cupMin';
  for (const m of [10, 5, 15, 30, 60]) {
    const o = mkEl('option', '', 'in ' + m + ' min');
    o.value = m;
    when.append(o);
  }
  if (ADM.cupMin) when.value = ADM.cupMin;
  when.onchange = () => (ADM.cupMin = when.value);
  const go = () => {
    const w = Math.round(+pw.value || 0),
      r = Math.round(+pr.value || 0),
      min = +when.value;
    if (w < 1000 || w > 100000) return ((ADM.msg = 'Champion coins: 1,000 to 100,000.'), admRender());
    if (r < 0 || r > 25000) return ((ADM.msg = 'Every rider: 0 to 25,000 coins.'), admRender());
    if (!confirm('Start ' + (ti.value.trim() || "Owner's Cup") + ' in ' + min + ' minutes? Discord gets @everyone.')) return;
    admDo(
      { a: 'cup', min, pw: w, pr: r, t: ti.value.trim() },
      j => 'Tournament ' + j.id + ' is on the list; you host it. Discord was pinged.'
    );
  };
  return [
    mkEl('p', 'adnote', 'A tournament on the spot: it shows in Upcoming, riders sign up, and the server pays the coins like the daily.'),
    row(ti, when),
    row(mkEl('span', 'adnote', 'Champion'), pw, mkEl('span', 'adnote', 'every rider'), pr, btn('Start', go, 'lbtn sm go'))
  ];
}
function admGiftView(inp, row) {
  const n = ADM.who.filter(r => r.rid && !r.ow).length,
    gi = inp('giftN', 'Coins each', 5, 'number');
  const give = (body, what) =>
    confirm('Give ' + what + ' to everyone online (' + n + ' riders)?') &&
    admDo(
      body,
      j => 'Gift sent to ' + j.riders + ' riders' + (body.n ? ': ' + j.paid + ' got coins, ' + j.nolink + ' not linked to Discord.' : '.')
    );
  return [
    mkEl('p', 'adnote', n ? n + ' riders online now (you are left out).' : 'Nobody else is online right now.'),
    row(
      btn('+1 LV each', () => give({ a: 'gift', lv: 1 }, '1 level'), 'lbtn sm'),
      btn('+2 LV each', () => give({ a: 'gift', lv: 2 }, '2 levels'), 'lbtn sm'),
      gi,
      btn(
        'Give coins',
        () => {
          const v = Math.round(+gi.value || 0);
          if (v < 1 || v > 10000) return ((ADM.msg = 'Coins each: 1 to 10,000.'), admRender());
          give({ a: 'gift', n: v }, v.toLocaleString('en-US') + ' casino coins each');
        },
        'lbtn sm go'
      )
    )
  ];
}
const admClock = (t, day) =>
  new Date(t).toLocaleString(
    [],
    day ? { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' } : { hour: 'numeric', minute: '2-digit' }
  );
/* the moderation buttons for one device (by) and, when the arena knows it, its rider (rid): a ban covers both */
function admModBtns(by, rid, nm, c) {
  const muted = !!c.mutes[by],
    ban = (min, msg) => admDo({ a: 'ban', by, id: rid || '', nm, min }, msg);
  return [
    btn('Warn', () => admWarnAsk(by, nm), 'lbtn sm'),
    btn(
      muted ? 'Unmute' : 'Mute',
      () => admDo({ a: 'mute', by, id: rid || '', nm, on: muted ? 0 : 1 }, (muted ? 'Unmuted ' : 'Muted ') + nm + '.'),
      'lbtn sm'
    ),
    btn('Kick', () => ban(0, nm + ' was kicked (out for 2 minutes).'), 'lbtn sm'),
    btn('Ban 1 day', () => confirm('Ban ' + nm + ' for a day?') && ban(1440, nm + ' is banned for a day.'), 'lbtn sm'),
    btn('Ban', () => confirm('Ban ' + nm + ' until you unban them?') && ban(-1, nm + ' is banned.'), 'lbtn sm bad')
  ];
}
function admWarnAsk(by, nm) {
  const m = prompt('Warning for ' + nm + ' (only they see it):', 'Please keep it friendly, or you will be muted.');
  if (m && m.trim()) admDo({ a: 'warn', by, nm, m: m.trim() }, nm + ' got your warning.');
}

/* ===== 2.75: a warning from the owner (only this rider sees it; it stays until OK) ===== */
function admWarn(m) {
  let e = $('admW');
  if (!e) {
    e = mkEl('div', '');
    e.id = 'admW';
    e.setAttribute('role', 'alertdialog');
    e.setAttribute('aria-label', 'Warning from the owner');
    document.body.append(e);
  }
  e.textContent = '';
  const h = mkEl('h3', '');
  h.append(ownTag(), document.createTextNode(' Warning from the owner'));
  const ok = btn('OK', () => (e.style.display = 'none'), 'lbtn go');
  e.append(h, mkEl('p', '', String(m).slice(0, 160)), ok);
  e.style.display = 'block';
  try {
    SND.play('ding');
  } catch (er) {}
}

/* ===== 2.75: live stats, at the top of the panel ===== */
function admStatsView() {
  const s = ADM.stats,
    box = mkEl('div', 'adstats');
  if (!s) {
    box.append(mkEl('p', 'adnote', 'Loading...'));
    return box;
  }
  for (const [n, l] of [
    [s.on, 'online now'],
    [s.riding, 'riding'],
    [s.peak, "today's peak"],
    [s.today, 'today'],
    [s.week, 'this week'],
    [s.fresh, 'new accounts (7 days)']
  ]) {
    const d = mkEl('div', 'adst');
    d.append(mkEl('b', '', String(n | 0)), mkEl('span', '', l));
    box.append(d);
  }
  if (s.top && s.top.length) {
    const p = mkEl('p', 'adnote', 'Top riders this week: ');
    s.top.forEach((r, i) => {
      const a = btn(r.nm + ' (LV ' + r.lv + ')', () => admCard(r.id), 'adlink');
      p.append(a, document.createTextNode(i < s.top.length - 1 ? ', ' : ''));
    });
    box.append(p);
  }
  return box;
}

/* ===== 2.75: a rider's card ===== */
async function admCard(id) {
  ADM.cardOpen = 1;
  ADM.card = { id, wait: 1 };
  admRender();
  const j = await admCall({ a: 'card', id });
  ADM.card = j.ok ? j : { id, e: j.e };
  admRender();
  const el = $('adcard');
  if (el && el.scrollIntoView) el.scrollIntoView({ block: 'start' });
}
function admCardView(P, sec, row, inp, c, t) {
  const r = ADM.card || {},
    close = btn('Close', () => ((ADM.cardOpen = 0), (ADM.card = null), admRender()), 'lbtn sm');
  let s;
  if (r.wait) s = sec('Rider card', mkEl('p', 'adnote', 'Loading...'), row(close));
  else if (!r.ok) s = sec('Rider card', mkEl('p', 'adnote', ADM_ERR[r.e] || 'Could not load that rider.'), row(close));
  else {
    const nm = r.nm,
      ago = r.seen ? admLeft(Date.now() - r.seen) + ' ago' : 'never';
    const info = mkEl('div', 'adlog');
    const line = x => info.append(mkEl('div', '', x));
    line(
      'Level ' +
        r.lv +
        ' · ' +
        Number(r.xp).toLocaleString('en-US') +
        ' XP · last seen ' +
        (r.online.length ? 'now' : ago) +
        (r.hidden ? ' · name reset (shown as Rider)' : '')
    );
    line(
      'Best ' + r.kills + ' derezzes, longest life ' + Math.round(r.life) + ' s · ' + r.rw + ' round wins · ' + r.tw + ' tournament wins'
    );
    line(
      (r.acct ? 'Account since ' + new Date(r.since).toLocaleDateString() : 'No account') +
        ' · Discord ' +
        (r.discord ? 'linked' : 'not linked')
    );
    if (r.online.length)
      line(
        'Online: ' + r.online.map(o => (o.room === 'main-1' ? 'arena 1' : 'arena ' + o.room.slice(5)) + (o.on ? '' : ' (menu)')).join(', ')
      );
    if (r.ban) line('Banned ' + (r.ban.u === -1 ? 'until unbanned' : 'for ' + admLeft(r.ban.u - t) + ' more'));
    if (r.mutes.length) line('Muted');
    const acts = [];
    if (!r.owner) {
      const dev = r.online[0] && r.online[0].by;
      if (dev) acts.push(...admModBtns(dev, r.id, nm, c));
      else if (!r.ban) {
        acts.push(
          btn(
            'Ban 1 day',
            () =>
              confirm('Ban ' + nm + ' for a day?') &&
              admDo({ a: 'ban', id: r.id, nm, min: 1440 }, nm + ' is banned for a day.').then(() => admCard(r.id)),
            'lbtn sm'
          ),
          btn(
            'Ban',
            () =>
              confirm('Ban ' + nm + ' until you unban them?') &&
              admDo({ a: 'ban', id: r.id, nm, min: -1 }, nm + ' is banned.').then(() => admCard(r.id)),
            'lbtn sm bad'
          )
        );
      }
      if (r.ban)
        acts.push(btn('Unban', () => admDo({ a: 'unban', id: r.id }, 'Unbanned ' + nm + '.').then(() => admCard(r.id)), 'lbtn sm'));
      acts.push(
        btn(
          r.hidden ? 'Give name back' : 'Reset name',
          () =>
            (r.hidden ||
              confirm('Reset ' + nm + "'s name? Everyone will see them as Rider until they pick a new name or you give it back.")) &&
            admDo({ a: 'name', id: r.id, on: r.hidden ? 0 : 1 }, r.hidden ? nm + ' has their name back.' : nm + "'s name was reset.").then(
              () => admCard(r.id)
            ),
          'lbtn sm'
        )
      );
    }
    const ci = inp('coins-' + r.id, 'Coins', 6, 'number');
    ci.min = 1;
    ci.max = 100000;
    const give = row(
      ...[1, 5, 10].map(n =>
        btn(
          '+' + n + ' LV',
          () => admDo({ a: 'xp', id: r.id, lv: n }, j => nm + ' is now level ' + j.to + '.').then(() => admCard(r.id)),
          'lbtn sm'
        )
      ),
      ci,
      btn(
        'Give coins',
        () => {
          const n = Math.round(+ci.value || 0);
          if (n < 1 || n > 100000) return ((ADM.msg = 'Coins: 1 to 100,000.'), admRender());
          if (confirm('Send ' + n.toLocaleString('en-US') + ' casino coins to ' + nm + '?'))
            admDo({ a: 'coins', id: r.id, n }, j => j.n.toLocaleString('en-US') + ' casino coins sent to ' + j.nm + '.');
        },
        'lbtn sm go'
      )
    );
    const log = mkEl('div', 'adlog');
    for (const x of r.log || []) log.append(mkEl('div', '', admClock(x.t, 1) + '  ' + x.line));
    s = sec(
      'Rider card: ' + nm + (r.owner ? ' (Owner)' : ''),
      info,
      ...(acts.length ? [row(...acts)] : []),
      give,
      ...(r.log && r.log.length ? [log] : []),
      row(close)
    );
  }
  s.id = 'adcard';
  s.classList.add('adcard');
  /* the card goes right under the status line, so it is what the owner sees first */
  const st = P.querySelector('.admsg');
  if (st && st.nextSibling) P.insertBefore(s, st.nextSibling);
}

/* 2.75: the bits of the panel that are new (kept here instead of css/base.css) */
(() => {
  const css = document.createElement('style');
  css.textContent = `
#adp .adstats{display:flex;flex-wrap:wrap;gap:6px}
#adp .adst{flex:1 1 80px;background:rgba(255,210,63,.08);border-radius:4px;padding:6px 8px;text-align:center}
#adp .adst b{display:block;font:700 18px Orbitron,sans-serif;color:#ffd23f}
#adp .adst span{font-size:11px;color:#d8cba0}
#adp .adstats .adnote{flex:1 1 100%;margin:4px 0 0}
#adp .adlink{background:none;border:0;padding:0;color:#ffe28a;text-decoration:underline;font:inherit;cursor:pointer}
#adp .adchat{max-height:260px;overflow:auto}
#adp .adcm{white-space:normal;flex-basis:100%}
#adp .adcm b{color:#ffe28a;font-weight:600}
#adp .adcard{border:1px solid #ffd23f;border-radius:5px;padding:10px;margin:6px 0;background:rgba(255,210,63,.06)}
#admW{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:70;display:none;box-sizing:border-box;width:min(420px,92vw);
padding:16px 18px;background:rgba(14,4,4,.97);border:1px solid #ff7a59;border-radius:6px;box-shadow:0 0 30px rgba(255,122,89,.4);color:#fff;text-align:center}
#admW h3{display:flex;align-items:center;justify-content:center;gap:8px;margin:0 0 8px;font:700 14px Orbitron,sans-serif;color:#ffb199}
#admW p{margin:0 0 12px;font-size:15px;line-height:1.4}`;
  document.head.append(css);
})();

/* ===== The owner's Admin panel (2.74). Only the owner (Cook; client/shim.js GR_OWN.me) sees it: a tile on the main menu and an Admin
   button in the ride's top bar. Every action goes to POST /admin (src/admin.js), which checks the owner's private key, so the page only
   hides the panel from everyone else; it cannot be used by them.
   Every rider's game also takes what the owner sets, from the server only ('adm' events from peer 'srv', and GR_NET.adm on connecting):
   ADM.bx  Double XP until then (xpMul adds 1)
   ADM.ru  public arena rules: w first to w derezzes, b: 0 no bots, i: 0 no items (admRuleTick applies them in the public arena only)
   and the owner's announcements (admAnnounce). ===== */
var ADM = { bx: 0, ru: null, seen: 0, wSet: 0, bSet: 0, cfg: null, log: [], who: [], found: [], msg: '', busy: false, open: false };
const admMe = () => LIVE && !!window.GR_OWN && GR_OWN.me();
const admBx = () => !!ADM && Date.now() < ADM.bx;
const admPub = () => LIVE && !duel && !tnOn() && /^main-/.test(curRoom());
const admNoItems = () => !!ADM && !!ADM.ru && ADM.ru.i === 0 && admPub();

/* what the server says the owner set */
function admTake(d) {
  if (!d || typeof d !== 'object') return;
  if (typeof d.m === 'string') return admAnnounce(d.m);
  if ('bx' in d) {
    const was = admBx();
    ADM.bx = Date.now() + Math.max(0, Math.min(4 * 36e5, +d.bx || 0));
    if (!was && admBx() && ADM.seen) admAnnounce('Double XP is on for ' + admLeft(ADM.bx - Date.now()) + '!', true);
  }
  if ('ru' in d) ADM.ru = d.ru && typeof d.ru === 'object' ? d.ru : null;
  ADM.seen = 1;
  admRuleTick();
  if (ADM.open) admRender();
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
/* the owner's rules, in the public arena only (tournaments, private matches and duels keep their own) */
function admRuleTick() {
  if (!ADM) return;
  const ru = ADM.ru,
    pub = admPub(),
    w = pub && ru && ru.w ? ru.w | 0 : 0;
  if (w && WIN !== w) {
    ADM.wSet = 1;
    WIN = w;
  } else if (!w && ADM.wSet && !tnOn()) {
    ADM.wSet = 0;
    WIN = 30;
  }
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
  if (r && r.on) r.on('adm', m => m && m.peer === 'srv' && admTake(m.data));
}

/* ===== the panel (the owner only) ===== */
function admEntry() {
  const me = admMe();
  let b = $('admb');
  if (!b && me && $('hb')) {
    b = btn('Admin', () => admShow(!ADM.open), 'ui');
    b.id = 'admb';
    $('hb').insertBefore(b, $('pzb'));
  }
  if (b) b.style.display = me ? '' : 'none';
  let t = $('tadm');
  if (!t && me && $('mtiles')) {
    t = mkEl('section', 'mtile madm');
    t.id = 'tadm';
    const body = mkEl('div', 'mbody');
    body.append(
      mkEl('span', 'mk', 'Owner only'),
      mkEl('h3', '', 'Admin panel'),
      mkEl('p', '', 'Announce, Double XP, arena rules, mute, kick and ban riders, give XP or coins.')
    );
    t.append(body);
    t.tabIndex = 0;
    t.onclick = () => admShow(true);
    t.onkeydown = e => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), admShow(true));
    $('mtiles').append(t);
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
  owner: 'Only the owner can do that (sign in as Cook).',
  down: 'Could not reach the server. Try again.',
  bad: 'That did not look right.',
  empty: 'Type a message first.',
  rider: 'No rider with that name.',
  link: 'That rider has not linked Discord, so coins cannot be sent.',
  pay: 'The casino did not take the payment. Try again in a minute.',
  off: 'Casino payments are not set up on the server.'
};
/* actions run one after another: a second tap while one is on its way waits its turn instead of being lost */
function admDo(body, okMsg) {
  const p = (ADM.q || Promise.resolve()).then(async () => {
    ADM.msg = 'Working...';
    admRender();
    const j = await admCall(body);
    ADM.msg = j.ok ? (typeof okMsg === 'function' ? okMsg(j) : okMsg) : ADM_ERR[j.e] || 'That did not work (' + (j.e || 'error') + ').';
    if (j.cfg) ADM.cfg = j.cfg;
    await admRefresh(body.a === 'ban' || body.a === 'unban' || body.a === 'mute');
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
  if (who) {
    const w = await admCall({ a: 'who' });
    if (w.ok) ADM.who = w.list || [];
  }
  admRender();
}
function admShow(on) {
  let P = $('adp');
  if (on && !admMe()) return;
  if (!P) {
    P = mkEl('div', 'ui');
    P.id = 'adp';
    P.setAttribute('role', 'dialog');
    P.setAttribute('aria-label', 'Admin panel');
    document.body.append(P);
    PNL.adp = () => admShow(false);
    pnlX('adp');
  }
  ADM.open = !!on;
  P.style.display = on ? 'block' : 'none';
  if (on) {
    ADM.msg = '';
    admRender();
    admRefresh(true);
  }
}
function admRender() {
  const P = $('adp');
  if (!P || !ADM.open) return;
  const keep = P.querySelector('.pnxw'),
    vals = {};
  P.querySelectorAll('input[data-k],select[data-k]').forEach(e => (vals[e.dataset.k] = e.value));
  P.textContent = '';
  if (keep) P.append(keep);
  const c = ADM.cfg || { boost: 0, mutes: {}, bans: {}, rules: null },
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
  h.append(ownTag(), document.createTextNode(' Admin panel'));
  P.append(h);
  const st = mkEl('p', 'admsg', ADM.msg || '');
  st.setAttribute('aria-live', 'polite');
  P.append(st);

  /* announcement */
  const am = inp('ann', 'Message for every rider (160 letters)', 160);
  const send = () => {
    const v = am.value.trim();
    if (!v) return;
    admDo({ a: 'ann', m: v }, 'Announcement sent to every arena.').then(j => j && j.ok && ((am.value = ''), delete vals.ann));
  };
  am.onkeydown = e => e.key === 'Enter' && send();
  sec('Announcement', row(am, btn('Send', send, 'lbtn sm go')));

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
    )
  );

  /* arena rules */
  const ru = c.rules || {},
    sel = document.createElement('select');
  sel.dataset.k = 'w';
  for (const [v, l] of [
    ['0', 'First to 30 (normal)'],
    ['10', 'First to 10'],
    ['20', 'First to 20'],
    ['50', 'First to 50'],
    ['100', 'First to 100']
  ]) {
    const o = mkEl('option', '', l);
    o.value = v;
    sel.append(o);
  }
  sel.value = vals.w || String(ru.w || 0);
  const tog = (k, l, off) => {
    const lb = mkEl('label', 'adchk'),
      x = document.createElement('input');
    x.type = 'checkbox';
    x.checked = !off;
    x.dataset.c = k;
    lb.append(x, document.createTextNode(' ' + l));
    return lb;
  };
  const tb = tog('b', 'Bots', ru.b === 0),
    ti = tog('i', 'Items', ru.i === 0);
  sec(
    'Public arena rules',
    mkEl(
      'p',
      'adnote',
      c.rules ? 'Custom rules are on for every public arena.' : 'Normal rules. Tournaments, private matches and duels are never changed.'
    ),
    row(sel, tb, ti),
    row(
      btn(
        'Apply to all arenas',
        () => {
          const b = tb.querySelector('input').checked ? 1 : 0,
            i = ti.querySelector('input').checked ? 1 : 0;
          admDo({ a: 'rules', w: +sel.value, b, i }, 'Rules applied to every public arena.');
        },
        'lbtn sm go'
      ),
      ...(c.rules ? [btn('Back to normal', () => admDo({ a: 'rules', rules: null }, 'Rules back to normal.'), 'lbtn sm')] : [])
    )
  );

  /* riders online */
  const myBy = typeof myUid === 'function' ? myUid() : '';
  const list = mkEl('div', 'adlist');
  const seenBy = new Set();
  for (const r of ADM.who) {
    if (!r.by || r.by === myBy || r.ow || seenBy.has(r.by)) continue;
    seenBy.add(r.by);
    const muted = !!c.mutes[r.by],
      nm = clean(r.nm) || 'Rider';
    const d = mkEl('div', 'adr');
    d.append(
      mkEl(
        'span',
        'adn',
        nm +
          (r.lv ? ' · LV ' + r.lv : '') +
          ' · ' +
          (r.room === 'main-1' ? 'arena 1' : 'arena ' + r.room.slice(5)) +
          (r.on ? '' : ' (menu)')
      )
    );
    d.append(
      btn(
        muted ? 'Unmute' : 'Mute',
        () => admDo({ a: 'mute', by: r.by, nm, on: muted ? 0 : 1 }, (muted ? 'Unmuted ' : 'Muted ') + nm + '.'),
        'lbtn sm'
      ),
      btn('Kick', () => admDo({ a: 'ban', by: r.by, nm, min: 0 }, nm + ' was kicked (out for 2 minutes).'), 'lbtn sm'),
      btn(
        'Ban 1 day',
        () => confirm('Ban ' + nm + ' for a day?') && admDo({ a: 'ban', by: r.by, nm, min: 1440 }, nm + ' is banned for a day.'),
        'lbtn sm'
      ),
      btn(
        'Ban',
        () => confirm('Ban ' + nm + ' until you unban them?') && admDo({ a: 'ban', by: r.by, nm, min: -1 }, nm + ' is banned.'),
        'lbtn sm bad'
      )
    );
    list.append(d);
  }
  if (!list.childElementCount) list.append(mkEl('p', 'adnote', 'Nobody else is online right now.'));
  sec('Riders online', row(btn('Refresh', () => ((ADM.msg = ''), admRefresh(true)), 'lbtn sm')), list);

  /* muted and banned */
  const ml = Object.entries(c.mutes),
    bl = Object.entries(c.bans).filter(([, v]) => v.u === -1 || v.u > t);
  if (ml.length || bl.length) {
    const L = mkEl('div', 'adlist');
    for (const [by, v] of ml) {
      const d = mkEl('div', 'adr');
      d.append(
        mkEl('span', 'adn', v.nm + ' · muted'),
        btn('Unmute', () => admDo({ a: 'mute', by, nm: v.nm, on: 0 }, 'Unmuted ' + v.nm + '.'), 'lbtn sm')
      );
      L.append(d);
    }
    for (const [by, v] of bl) {
      const d = mkEl('div', 'adr');
      d.append(
        mkEl('span', 'adn', v.nm + ' · ' + (v.u === -1 ? 'banned' : 'out for ' + admLeft(v.u - t))),
        btn('Unban', () => admDo({ a: 'unban', by }, 'Unbanned ' + v.nm + '.'), 'lbtn sm')
      );
      L.append(d);
    }
    sec('Muted and banned', L);
  }

  /* give XP or coins */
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
    const d = mkEl('div', 'adr'),
      ci = inp('coins-' + r.id, 'Coins', 6, 'number');
    ci.min = 1;
    ci.max = 100000;
    d.append(mkEl('span', 'adn', r.nm + ' · LV ' + r.lv));
    for (const n of [1, 5, 10])
      d.append(btn('+' + n + ' LV', () => admDo({ a: 'xp', id: r.id, lv: n }, j => r.nm + ' is now level ' + j.to + '.'), 'lbtn sm'));
    d.append(
      ci,
      btn(
        'Give coins',
        () => {
          const n = Math.round(+ci.value || 0);
          if (n < 1 || n > 100000) return ((ADM.msg = 'Coins: 1 to 100,000.'), admRender());
          if (confirm('Send ' + n.toLocaleString('en-US') + ' casino coins to ' + r.nm + '?'))
            admDo({ a: 'coins', id: r.id, n }, j => j.n.toLocaleString('en-US') + ' casino coins sent to ' + j.nm + '.');
        },
        'lbtn sm go'
      )
    );
    gl.append(d);
  }
  sec('Give XP or coins', row(fn, btn('Find', find, 'lbtn sm')), gl);

  /* what was done */
  if (ADM.log.length) {
    const L = mkEl('div', 'adlog');
    for (const x of ADM.log.slice(0, 12))
      L.append(
        mkEl(
          'div',
          '',
          new Date(x.t).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + '  ' + x.line
        )
      );
    sec('Recent', L);
  }
}

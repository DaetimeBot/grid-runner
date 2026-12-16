/* ===== Discord link (live site): a code from here, typed as /gridlink CODE in the Discord server, gives the Grid Rider role (one role for
   every linked rider since 2.77.1; before, it climbed with the rider's level from Copper to God) ===== */
var DL = { code: '', exp: 0, err: '', busy: false, linked: null, name: '', req: false, nd: 0 }; /* req, nd: 2.66.2, see dlMissing */
async function dlCall(a) {
  const q = PRO.p[PRO.cur];
  if (!q || !q.key) return { e: 'nokey' };
  try {
    const r = await fetch('/dlink', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ a, k: q.key })
    });
    return await r.json();
  } catch (e) {
    return { e: 'down' };
  }
}
/* the link state: asked at start, when the tab comes back, and every 4 s while a code is waiting, so the menu shows the link the moment /gridlink runs */
/* 2.45: the server gave this rider the Discord link bonus (+10 levels, once): [from level, to level, new XP] */
function dlBoost(b) {
  const xp = Math.min(MAXXP, Math.max(0, +b[2] | 0)),
    up = (b[1] | 0) - (b[0] | 0);
  if (up > 0) {
    setTimeout(() => {
      banner('Discord bonus: +' + up + ' levels for linking! Welcome to level ' + (b[1] | 0) + '.', 6000);
      try {
        SND.play('perk');
      } catch (e) {}
    }, 1200);
  }
  if (xp > PROG.xp) {
    const o = PROG.lv;
    PROG.xp = xp;
    PROG.lv = lvOf(PROG.xp);
    progUI();
    refreshSw();
    if (PROG.lv > o) levelUp(o, PROG.lv);
  }
  if (FR.on) frSoon(500);
}
async function dlState() {
  if (!LIVE || DL.busy || !PRO.p[PRO.cur]) return;
  DL.busy = true;
  const cur = proKey(),
    j = await dlCall('state');
  DL.busy = false;
  if (cur !== proKey()) return void setTimeout(dlState, 0); /* 2.78: the rider changed while asking: this answer was for the last one */
  if (!j || j.e || j.off) return;
  const was = DL.linked;
  DL.linked = !!j.linked;
  DL.name = j.name || '';
  dlBadge();
  if (DL.linked) shWallet(); /* 2.56: the coins on the menu card (at most every 8 s) */
  else mcoinShow();
  if (DL.linked && was === false) {
    DL.code = '';
    banner('Discord linked' + (DL.name ? ' as ' + DL.name : '') + '. Your Grid Rider role is on its way.', 4200);
    try {
      SND.play('perk');
    } catch (e) {}
    exGrant('discord');
    if (typeof CHL !== 'undefined') {
      CHL.srv = null;
      chLoad();
    }
  }
  if (Array.isArray(j.bst)) dlBoost(j.bst);
  if (was !== DL.linked) acRefresh();
  DL.req = !!j.tr;
  const nd = dlMissing() ? 1 : 0;
  if (nd !== DL.nd) {
    DL.nd = nd;
    if (lob.r) lob.r.presence({ nd }).catch(() => {}); /* a tournament lobby leaves riders without Discord out of the bracket */
    renderLobby();
  }
  if (typeof dlBanner === 'function') dlBanner();
}
function dlBadge() {
  const b = $('mdl');
  if (!b) return;
  if (!LIVE || !PRO.p[PRO.cur] || DL.linked === null) {
    b.hidden = true;
    return;
  }
  b.hidden = false;
  b.textContent = '';
  const ic = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  ic.setAttribute('viewBox', '0 0 24 24');
  ic.setAttribute('aria-hidden', 'true');
  const pa = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  pa.setAttribute(
    'd',
    'M19 5.6A16 16 0 0 0 15 4.4l-.5 1a14.6 14.6 0 0 0-5 0l-.5-1A16 16 0 0 0 5 5.6 16.8 16.8 0 0 0 2 17a16 16 0 0 0 4.9 2.5l1-1.6a10 10 0 0 1-1.6-.8l.4-.3a11.4 11.4 0 0 0 10.6 0l.4.3a10 10 0 0 1-1.6.8l1 1.6A16 16 0 0 0 22 17a16.8 16.8 0 0 0-3-11.4zM8.8 14.6a1.9 1.9 0 1 1 1.7-1.9 1.8 1.8 0 0 1-1.7 1.9zm6.4 0a1.9 1.9 0 1 1 1.7-1.9 1.8 1.8 0 0 1-1.7 1.9z'
  );
  ic.append(pa);
  b.className = DL.linked ? 'on' : 'off';
  b.append(ic, mkEl('span', '', DL.linked ? 'Discord linked' + (DL.name ? ' \u00b7 ' + DL.name : '') : 'Discord not linked \u00b7 Link'));
  b.title = DL.linked
    ? 'This rider is linked to Discord' + (DL.name ? ' as ' + DL.name : '')
    : 'Link this rider to Discord for the Grid Rider role and casino coins';
  b.onclick = () => acctGo(true);
}
/* 2.66.2: riding in a tournament (hosting, joining, signing up or scheduling) needs a linked Discord, where the server can link one */
function dlMissing() {
  return !!(LIVE && DL.req && !DL.linked);
}
setTimeout(dlState, 1800);
addEventListener('visibilitychange', () => {
  if (!document.hidden) dlState();
});
addEventListener('focus', () => dlState());
setInterval(() => {
  if (DL.code && Date.now() < DL.exp && !DL.linked && !document.hidden) dlState();
}, 4000);
function dlSection(L) {
  if (!PRO.p[PRO.cur]) return;
  L.append(
    mkEl('h2', 'sub', 'Discord role'),
    mkEl(
      'p',
      '',
      "Link this rider to Discord and you jump up 10 levels right away (once per rider). The bot also gives you the Grid Rider role in Daetimeboy's Club." +
        (LIVE && CHL.srv && CHL.srv.on
          ? ' The casino coins you earn go to your Discord balance, and you spend them in the Garage shop on wheels, bodies, paint and more.'
          : '')
    )
  );
  const cw = DL.linked ? null : coinsWaiting(); /* 2.78 */
  if (cw && cw.n > 0)
    L.append(
      mkEl(
        'p',
        'dlcw',
        '🪙 ' +
          cw.n.toLocaleString() +
          ' casino coins are waiting for this rider. Link now to collect them (they are kept for up to 7 days).'
      )
    );
  if (DL.linked === null && !DL.busy) dlState();
  if (DL.linked) {
    const k = mkEl('div', 'dlok');
    k.append(
      mkEl('b', '', '\u2714 Linked to Discord' + (DL.name ? ' as ' + DL.name : '')),
      mkEl('span', '', 'Type /gridunlink in Discord to undo it.')
    );
    L.append(k);
  }
  const live = DL.code && Date.now() < DL.exp;
  if (live) {
    const r = mkEl('div', 'lrow'),
      c = mkEl('input');
    c.readOnly = true;
    c.value = DL.code;
    c.setAttribute('aria-label', 'Your link code');
    c.onfocus = () => c.select();
    c.addEventListener('keydown', e => e.stopPropagation());
    const cb = btn(
      'Copy',
      () => {
        try {
          navigator.clipboard.writeText(DL.code);
        } catch (e) {}
        cb.textContent = 'Copied';
        setTimeout(() => {
          cb.textContent = 'Copy';
        }, 1500);
      },
      'lbtn sm'
    );
    r.append(c, cb);
    L.append(
      r,
      mkEl(
        'p',
        '',
        "In Daetimeboy's Club, type /gridlink in any channel, pick the Grid Runner command, paste this code into the code box and press Enter. The code works for 15 minutes."
      )
    );
  }
  if (DL.err) L.append(mkEl('p', 'nx', DL.err));
  const b = btn(
    live ? 'New code' : DL.linked ? 'Link again' : 'Link Discord',
    async () => {
      b.disabled = true;
      DL.err = '';
      const j = await dlCall('code');
      if (j && j.code) {
        DL.code = j.code;
        DL.exp = Date.now() + (j.ttl || 900) * 1000;
      } else
        DL.err =
          j && j.e === 'norider'
            ? 'Play a match first so the server knows this rider, then try again.'
            : j && j.e === 'slow'
              ? 'Wait a few seconds, then try again.'
              : j && j.off
                ? 'Discord linking is switched off right now.'
                : 'Could not get a code. Try again in a moment.';
      acRefresh();
    },
    'lbtn sm go'
  );
  L.append(b);
}
/* ===== daily and weekly challenges (2.23): they pay casino coins in the Discord server once the rider is linked (src/chal.js picks them and pays).
   Progress is counted here, per rider name, on the honor system like XP. ===== */
var CHL = { srv: null, busy: false, msg: '', t: 0, dirty: false },
  CHS = {};
try {
  CHS = JSON.parse(ld('gr-ch') || '{}') || {};
} catch (e) {
  CHS = {};
}
function chPer() {
  const ak = new Date(Date.now() - 9 * 36e5),
    day = ak.toISOString().slice(0, 10),
    dow = (ak.getUTCDay() + 6) % 7,
    mon = new Date(Date.UTC(ak.getUTCFullYear(), ak.getUTCMonth(), ak.getUTCDate() - dow));
  return { day, week: mon.toISOString().slice(0, 10) };
}
function chMine() {
  const k = exKey(),
    p = chPer();
  let q = CHS[k];
  if (!q || typeof q !== 'object') q = CHS[k] = { day: p.day, week: p.week, dc: {}, wc: {} };
  if (!Array.isArray(q.xp)) q.xp = [];
  for (const b of ['hd', 'hw']) if (!q[b] || typeof q[b] !== 'object') q[b] = {};
  /* 2.57: a day or week that ends keeps its counts (hd, hw: what was done, which paid XP, which coins are settled) for chSettle, so
     challenges finished offline still pay once the server can be reached: daily ones for 7 days, weekly ones the week after */
  const keep = (box, per, c, pre) => {
    if (!per || !Object.keys(c).length) return;
    const s = CHL.srv;
    box[per] = {
      c,
      x: q.xp.filter(i => i[0] === pre),
      k: s && (s.day === per || s.week === per) ? s.claimed.filter(i => i[0] === pre) : []
    };
  };
  if (q.day !== p.day) {
    keep(q.hd, q.day, q.dc, 'd');
    for (const d in q.hd) if (d < chAgo(p.day, 8)) delete q.hd[d];
    q.day = p.day;
    q.dc = {};
    q.xp = q.xp.filter(i => i[0] !== 'd');
  }
  if (q.week !== p.week) {
    keep(q.hw, q.week, q.wc, 'w');
    for (const w in q.hw) if (w < chAgo(p.week, 14)) delete q.hw[w];
    q.week = p.week;
    q.wc = {};
    q.xp = q.xp.filter(i => i[0] !== 'w');
  }
  return q;
}
/* the date n days before day (YYYY-MM-DD) */
function chAgo(day, n) {
  return new Date(Date.parse(day + 'T00:00:00Z') - n * 864e5).toISOString().slice(0, 10);
}
/* 2.57: the server's list says which challenges run on each day from 7 days back to 7 days ahead (ad) and in the weeks around (aw), with the
   pool. Kept on the device (gr-chs), so a game started offline, or still open when the day turns, knows the challenges of today. */
function chCache() {
  try {
    const o = JSON.parse(ld('gr-chs') || '{}');
    return o && typeof o === 'object' && o.pool ? o : null;
  } catch (e) {
    return null;
  }
}
function chRebase() {
  const s = CHL.srv,
    p = chPer();
  if (!s || (s.day === p.day && s.week === p.week)) return;
  const of = ids => (Array.isArray(ids) && Array.isArray(s.pool) ? ids.map(i => s.pool.find(c => c.id === i)).filter(Boolean) : []);
  s.claimed = (s.claimed || []).filter(i => i[0] === 'w' && s.week === p.week);
  s.daily = of(s.ad && s.ad[p.day]);
  if (s.week !== p.week) s.weekly = of(s.aw && s.aw[p.week]);
  s.day = p.day;
  s.week = p.week;
  s.ends = { d: Date.parse(p.day + 'T00:00:00Z') + 864e5 + 9 * 36e5, w: Date.parse(p.week + 'T00:00:00Z') + 7 * 864e5 + 9 * 36e5 };
}
/* 2.32: every finished challenge also gives XP, for every rider (no Discord needed). q.xp lists the ones already paid this day and week. */
const CHXP = { d: 150, w: 600 };
function chXpOf(c) {
  return c.id[0] === 'd' ? CHXP.d : CHXP.w;
}
function chPay(c) {
  try {
    if (!LIVE) return 0;
    const q = chMine();
    if (q.xp.includes(c.id)) return 0;
    q.xp.push(c.id);
    svcAdd('cd', 1);
    if (c.id[0] === 'd') stkHit();
    CHL.dirty = true;
    xpAdd(chXpOf(c), 'challenge');
    if (SES) SES.ch.push({ txt: c.txt, xp: Math.round(chXpOf(c) * xpMul()) });
    return 1;
  } catch (e) {
    return 0;
  }
}
function chVal(ch) {
  const q = chMine(),
    m = ch.id[0] === 'd' ? q.dc : q.wc;
  return +m[ch.t] || 0;
}
function chDone(ch) {
  return chVal(ch) >= ch.n;
}
function chList() {
  chRebase();
  const s = CHL.srv;
  return s ? [...s.daily, ...s.weekly] : [];
}
function chReady() {
  const s = CHL.srv;
  if (!s || !s.linked || !s.on) return 0;
  return chList().filter(c => chDone(c) && !s.claimed.includes(c.id)).length;
}
function chAdd(t, v, max) {
  if (!LIVE) return;
  try {
    const q = chMine(),
      before = chList().filter(c => c.t === t && !chDone(c));
    for (const m of [q.dc, q.wc]) m[t] = max ? Math.max(+m[t] || 0, v) : (+m[t] || 0) + v;
    CHL.dirty = true;
    for (const c of before)
      if (chDone(c)) {
        const x = chPay(c) ? Math.round(chXpOf(c) * xpMul()) : 0;
        banner(
          'Challenge done: ' +
            c.txt +
            '  -  ' +
            (x ? '+' + x + ' XP' : '') +
            (CHL.srv && CHL.srv.on
              ? (x ? ', and ' : '') +
                (CHL.srv.linked
                  ? 'claim +' + c.r + ' casino coins in Progress, Challenges'
                  : 'link Discord in Settings to claim +' + c.r + ' casino coins')
              : ''),
          4200
        );
        try {
          SND.play('perk');
        } catch (e) {}
        dlBanner();
      }
  } catch (e) {}
}
setInterval(() => {
  if (CHL.dirty) {
    CHL.dirty = false;
    sv('gr-ch', JSON.stringify(CHS));
  }
}, 4000);
addEventListener('pagehide', () => {
  if (CHL.dirty) sv('gr-ch', JSON.stringify(CHS));
});
async function chCall(o) {
  const q = PRO.p[PRO.cur];
  if (!q || !q.key) return { e: 'nokey' };
  try {
    const r = await fetch('/chal', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...o, k: q.key })
    });
    return await r.json();
  } catch (e) {
    return { e: 'down' };
  }
}
async function chLoad() {
  if (!LIVE || CHL.busy || !PRO.p[PRO.cur]) return;
  CHL.busy = true;
  const cur = proKey(),
    j = await chCall({ a: 'list' });
  CHL.busy = false;
  if (cur !== proKey()) return void setTimeout(chLoad, 0); /* 2.78: the answer was for the rider before */
  CHL.fail = !(j && Array.isArray(j.daily));
  if (j && Array.isArray(j.daily)) {
    CHL.srv = j;
    DL.linked = !!j.linked;
    dlBadge();
    if (j.linked) exGrant('discord');
    chList().filter(chDone).forEach(chPay);
    if (j.pool) {
      const c = chCache() || {},
        lk = c.lk && typeof c.lk === 'object' ? c.lk : {};
      lk[exKey()] = j.linked ? 1 : 0;
      sv('gr-chs', JSON.stringify({ ad: j.ad, aw: j.aw, pool: j.pool, on: j.on, rp: j.rp, lk }));
    }
    chSettle();
  } else if (!CHL.srv) {
    /* 2.57: no server (offline): the challenges come from the list kept on the device */
    const c = chCache();
    if (c) {
      CHL.srv = {
        day: '',
        week: '',
        daily: [],
        weekly: [],
        claimed: [],
        linked: !!(c.lk && c.lk[exKey()]),
        on: !!c.on,
        rp: c.rp | 0,
        ad: c.ad,
        aw: c.aw,
        pool: c.pool,
        off: 1
      };
      chList().filter(chDone).forEach(chPay);
      chSettle();
    }
  }
  dlBanner();
  if ($('prg').style.display === 'block') prgRender();
}
/* ===== 2.57: nothing earned offline is lost. chSettle pays the XP of challenges finished on a day or week that ended before the game knew
   them, then (online and linked) claims the coins of every finished challenge not claimed yet, today's and those of the last 7 days and of
   last week, and the round prizes of Public Arena rounds won without a connection (kept in gr-orw, per rider, for 7 days). ===== */
const ORW_DAYS = 7;
function orwLoad() {
  try {
    const o = JSON.parse(ld('gr-orw') || '{}'),
      v = o && o[exKey()];
    return Array.isArray(v) ? v.filter(t => typeof t === 'number' && t > Date.now() - ORW_DAYS * 864e5) : [];
  } catch (e) {
    return [];
  }
}
function orwSave(l) {
  try {
    let o = {};
    try {
      o = JSON.parse(ld('gr-orw') || '{}') || {};
    } catch (e) {}
    if (l.length) o[exKey()] = l.slice(-280); /* 2.78: 7 days of 40 (the most the server pays), now that wins wait for the link too */
    else delete o[exKey()];
    sv('gr-orw', JSON.stringify(o));
  } catch (e) {}
}
/* 2.78: the casino coins this rider earned before linking Discord, waiting on this device for the link: Public Arena matches won (gr-orw,
   7 days, counted the way the server pays them: ORW_GAPMS apart and at most ORW_MAXDAY a day) and finished challenges whose coins were not
   claimed (today's and this week's, and those of the last 7 days and of last week, as the server allows). w = matches, c = challenges,
   n = coins. Nothing while linked (chSettle claims them then) or before the challenge list has come. */
const ORW_GAPMS = 12e4,
  ORW_MAXDAY = 40;
function coinsWaiting() {
  const s = CHL.srv,
    r = { n: 0, w: 0, c: 0 };
  if (!LIVE || !s || s.linked) return r;
  try {
    if (s.rp > 0) {
      let last = 0;
      const days = {};
      for (const t of orwLoad().sort((a, b) => a - b)) {
        const d = new Date(t - 9 * 36e5).toISOString().slice(0, 10);
        if (t < last + ORW_GAPMS || (days[d] | 0) >= ORW_MAXDAY) continue;
        last = t;
        days[d] = (days[d] | 0) + 1;
        r.w++;
      }
      r.n += r.w * (s.rp | 0);
    }
    if (s.on) {
      for (const c of chList())
        if (chDone(c) && !(s.claimed || []).includes(c.id)) {
          r.c++;
          r.n += c.r | 0;
        }
      const q = chMine(),
        p = chPer();
      for (const [box, ids, daily] of [
        [q.hd, s.ad, 1],
        [q.hw, s.aw, 0]
      ])
        for (const per of Object.keys(box || {})) {
          const h = box[per],
            list = ids && ids[per],
            back = (Date.parse((daily ? p.day : p.week) + 'T00:00:00Z') - Date.parse(per + 'T00:00:00Z')) / 864e5;
          if (!h || !h.c || !Array.isArray(list) || !(daily ? back >= 1 && back <= 7 : back === 7)) continue;
          for (const id of list) {
            const c = (s.pool || []).find(x => x.id === id);
            if (c && (+h.c[c.t] || 0) >= c.n && !(h.k || []).includes(id)) {
              r.c++;
              r.n += c.r | 0;
            }
          }
        }
    }
  } catch (e) {}
  return r;
}
function stkAt(dn) {
  stkLoad();
  if (dn <= STK.d) return;
  STK = { d: dn, n: STK.d === dn - 1 ? STK.n + 1 : 1 };
  stkSave();
}
async function chSettle() {
  const s = CHL.srv;
  if (!LIVE || !s || !Array.isArray(s.pool) || CHL.settle) return;
  const q = chMine(),
    due = [];
  let xp = 0,
    n = 0;
  for (const [box, ids] of [
    [q.hd, s.ad],
    [q.hw, s.aw]
  ])
    for (const per of Object.keys(box).sort()) {
      const h = box[per],
        list = ids && ids[per];
      if (!h || !h.c || !Array.isArray(list)) continue;
      if (!Array.isArray(h.x)) h.x = [];
      if (!Array.isArray(h.k)) h.k = [];
      for (const id of list) {
        const c = s.pool.find(x => x.id === id);
        if (!c || !((+h.c[c.t] || 0) >= c.n)) continue;
        if (!h.x.includes(id)) {
          h.x.push(id);
          xp += chXpOf(c);
          n++;
          if (id[0] === 'd') stkAt(Date.parse(per + 'T00:00:00Z') / 864e5);
        }
        if (!h.k.includes(id)) due.push({ c, p: per, h, v: +h.c[c.t] });
      }
    }
  if (n) {
    CHL.dirty = true;
    svcAdd('cd', n);
    xpAdd(xp, 'challenge');
    banner(n + (n > 1 ? ' challenges' : ' challenge') + ' finished offline: +' + Math.round(xp * xpMul()) + ' XP', 4200);
  }
  if (s.off || !s.linked) return;
  if (s.on)
    for (const c of chList())
      if (chDone(c) && !s.claimed.includes(c.id)) due.push({ c, p: c.id[0] === 'd' ? s.day : s.week, v: chVal(c), cur: 1 });
  if (!s.on) due.length = 0;
  let wins = s.rp > 0 ? orwLoad() : [];
  if (!due.length && !wins.length) return;
  CHL.settle = true;
  const cur = proKey(); /* 2.78: a rider change stops the claims: the next ones would go out under the new rider */
  const wait = () => new Promise(r => setTimeout(r, 3300)),
    call = async o => {
      let j = await chCall(o);
      if (j && j.e === 'slow') {
        await wait();
        if (cur !== proKey()) return null;
        j = await chCall(o);
      }
      return j;
    };
  let coins = 0,
    rc = 0,
    rn = 0,
    rx = 0,
    first = true;
  try {
    for (const d of due) {
      if (!first) await wait();
      first = false;
      if (cur !== proKey()) break;
      const j = await call({ a: 'claim', id: d.c.id, v: d.v, p: d.p });
      if (j && j.ok) coins += +j.coins || d.c.r;
      if (j && (j.ok || j.e === 'done' || (!d.cur && (j.e === 'old' || j.e === 'goal')))) {
        if (d.h) d.h.k.push(d.c.id);
        else if (!s.claimed.includes(d.c.id)) s.claimed.push(d.c.id);
        CHL.dirty = true;
      } else if (j && (j.e === 'link' || j.e === 'off')) break;
    }
    while (wins.length && cur === proKey()) {
      if (!first) await wait();
      first = false;
      if (cur !== proKey()) break;
      const ts = wins.slice(0, 16),
        j = await call({ a: 'orw', ts });
      if (!j || !j.ok || cur !== proKey()) break;
      rc += +j.coins || 0;
      rn += +j.n || 0;
      rx += Math.max(0, ts.length - (+j.n || 0) - (+j.dup || 0)); /* 2.78.1: refused for good (too close to a paid win, or a full day) */
      wins = orwLoad().filter(t => !ts.includes(t));
      orwSave(wins);
    }
  } finally {
    CHL.settle = false;
  }
  /* 2.78.1: say so when some kept wins could not be paid, instead of them just going */
  const why = ' could not be paid: at most ' + ORW_MAXDAY + ' a day, at least 2 minutes apart, for each Discord account',
    lost = rx + (rx > 1 ? ' matches' : ' match') + ' won earlier' + why;
  if (coins || rc) {
    banner(
      '+' +
        (coins + rc).toLocaleString() +
        ' casino coins sent to your Discord balance' +
        (rn
          ? ' (' + rn + (rn > 1 ? ' matches' : ' match') + ' won earlier' + (coins ? ', and finished challenges)' : ')')
          : ' for finished challenges') +
        (rx ? '. ' + (rn ? rx + ' more' + why : lost) : ''),
      rx ? 7000 : 4800
    );
    try {
      SND.play('perk');
    } catch (e) {}
    shWallet();
  } else if (rx) banner(lost + '.', 5600);
  dlBanner();
  if ($('prg').style.display === 'block') prgRender();
}
addEventListener('grnet', () => {
  const s = CHL.srv;
  if (window.GR_NET && GR_NET.state === 'online' && (CHL.fail || (s && s.off) || orwLoad().length)) setTimeout(chLoad, 1500);
});
/* ===== Public Arena round prizes (2.29): win a public round, pick your prize on the win screen before the next round starts (or it is
   taken for you when it starts). The server (src/chal.js) pays only the connection the arena saw reach 30 first. For now the only prize is
   casino coins; RPK lists the kinds so sportsbook units can be added once The Bookie can be paid by a bot. ===== */
const RPK = [['c', 'casino coins']];
var RP = null;
const RPERR = {
  link: 'Link Discord in Settings to collect.',
  notyou: 'The server saw another rider reach 30 first, so no prize this match.',
  late: "Too late to collect this match's prize.",
  done: 'Already collected.',
  off: 'Match prizes are switched off right now.',
  pay: 'The casino bot did not answer. Trying again...',
  down: 'Could not reach the server. Trying again...'
};
function rpCoins() {
  const s = CHL.srv;
  return LIVE && s && s.on && s.rp > 0 ? s.rp | 0 : 0;
}
function rpOffer(tok) {
  const n = rpCoins(),
    e = $('rpz'),
    net = window.GR_NET,
    off = LIVE && !(net && net.state === 'online' && net.tok),
    w0 = coinsWaiting().w; /* 2.78: the wins kept for the link before this one */
  RP = null;
  if (off) orwSave([...orwLoad(), Date.now()]); /* 2.57: the arena could not see this win: paid once back online (chSettle) */
  if (!e) return;
  e.textContent = '';
  e.hidden = !n;
  if (!n) return;
  if (!CHL.srv.linked) {
    /* 2.78: a rider who has not linked Discord yet keeps the prize too: the win waits on this device for 7 days, like one won offline, and
       chSettle pays it once they link. Said only when the server would pay it (wins less than 2 minutes apart are not). */
    if (!off) orwSave([...orwLoad(), Date.now()]);
    const w = coinsWaiting(),
      kept = w.w > w0;
    e.append(
      mkEl('b', '', kept ? 'MATCH PRIZE: ' + n.toLocaleString() + ' COINS SAVED' : 'MATCH PRIZE'),
      mkEl(
        'small',
        '',
        kept
          ? 'Link Discord in Settings to collect ' +
              (w.n > n ? 'your ' + w.n.toLocaleString() + ' waiting coins' : 'them') +
              ' and spend them in the Garage shop. Kept for 7 days.'
          : 'Link Discord in Settings to collect ' + n.toLocaleString() + ' casino coins for every Public Arena match you win.'
      )
    );
    dlBanner();
    return;
  }
  if (off) {
    e.append(
      mkEl('b', '', 'MATCH PRIZE'),
      mkEl('small', '', 'Won offline: ' + n.toLocaleString() + ' casino coins go to your Discord balance once you are back online.')
    );
    return;
  }
  RP = {
    st: 'offer',
    r: 'main-' + ((window.GR_NET && GR_NET.shard) || 1),
    tok: tok || (window.GR_NET && GR_NET.tok) || '',
    n,
    tries: 0,
    msg: ''
  };
  rpRender();
}
function rpRender() {
  const e = $('rpz');
  if (!e || !RP || RP.closed) return;
  e.textContent = '';
  e.hidden = false;
  e.append(mkEl('b', '', 'MATCH PRIZE'));
  if (RP.st === 'offer') {
    const r = mkEl('div', 'lrow');
    for (const [k, l] of RPK)
      r.append(btn((RPK.length > 1 ? '' : 'Collect ') + RP.n.toLocaleString() + ' ' + l, () => rpClaim(k), 'lbtn go'));
    e.append(r, mkEl('small', '', 'Pick before the next match starts, or it is collected for you.'));
  } else e.append(mkEl('small', '', RP.st === 'busy' ? 'Sending...' : RP.msg));
}
async function rpClaim(kind, auto) {
  if (!RP || (RP.st !== 'offer' && RP.st !== 'retry')) return;
  const R = RP;
  R.st = 'busy';
  rpRender();
  const j = await chCall({ a: 'round', p: kind || 'c', r: R.r, tok: R.tok });
  if (j && j.ok) {
    R.st = 'done';
    R.msg = '+' + (+j.coins || R.n).toLocaleString() + ' casino coins sent to your Discord balance.';
    try {
      SND.play('perk');
    } catch (x) {}
    if (auto || $('win').style.display !== 'block') banner(R.msg, 3600);
  } else {
    const e = j && j.e;
    if ((e === 'pay' || e === 'down' || e === 'nokey') && R.tries < 3) {
      R.tries++;
      R.st = 'retry';
      R.msg = RPERR[e === 'nokey' ? 'down' : e];
      rpRender();
      setTimeout(() => {
        if (RP === R) rpClaim(kind, true);
      }, 3000 * R.tries);
      return;
    }
    R.st = 'done';
    R.msg = RPERR[e] || 'The prize could not be sent.';
    if (auto || $('win').style.display !== 'block') banner(R.msg, 3600);
  }
  rpRender();
}
function rpAuto() {
  const e = $('rpz');
  if (RP) RP.closed = true; /* a late payment or retry must not reopen this card on the next result */
  if (RP && RP.st === 'offer') rpClaim('c', true);
  if (e) e.hidden = true;
}
function chLeft(t) {
  const ms = Math.max(0, t - Date.now()),
    d = Math.floor(ms / 864e5),
    h = Math.floor((ms % 864e5) / 36e5),
    m = Math.floor((ms % 36e5) / 6e4);
  return d ? d + 'd ' + h + 'h' : h ? h + 'h ' + m + 'm' : m + 'm';
}
function chRender(L) {
  L.append(mkEl('h2', '', 'Challenges'));
  const s = CHL.srv;
  if (!s) {
    L.append(mkEl('p', '', CHL.busy ? 'Loading...' : 'Could not load the challenges. Try again in a moment.'));
    if (!CHL.busy) chLoad();
    return;
  }
  L.append(
    mkEl(
      'p',
      '',
      'Every challenge gives XP the moment you finish it: ' +
        CHXP.d +
        ' for a daily, ' +
        CHXP.w +
        ' for a weekly.' +
        (s.on
          ? " Link Discord to also claim casino coins in Daetimeboy's Club (spend them on /blackjack, /roulette, the shop and VIP roles)."
          : '') +
        ' New daily challenges every day and weekly ones every Monday, Alaska time.'
    )
  );
  if (!s.linked && s.on) {
    const w = mkEl('div', 'chlk');
    w.append(
      mkEl('b', '', 'Link Discord for casino coins too'),
      mkEl('span', '', 'You get the XP either way. Link this rider to Discord to also claim the coins.'),
      btn('Link Discord', () => acctGo(true), 'lbtn sm go')
    );
    L.append(w);
  }
  if (CHL.msg) L.append(mkEl('p', 'nx', CHL.msg));
  const sec = (title, arr, end) => {
    L.append(mkEl('h2', 'sub', title + '  -  resets in ' + chLeft(end)));
    arr.forEach(c => {
      const v = chVal(c),
        dn = v >= c.n,
        cl = s.claimed.includes(c.id),
        d = mkEl('div', 'chc' + (cl ? ' cl' : dn ? ' dn' : ''));
      const sh =
          c.t === 'time'
            ? Math.floor(Math.min(v, c.n) / 60) + ' / ' + Math.round(c.n / 60) + ' min'
            : Math.min(Math.floor(v), c.n) + ' / ' + c.n,
        bar = mkEl('div', 'xpbar'),
        f = mkEl('i');
      f.style.width = Math.min(100, (v / c.n) * 100) + '%';
      bar.append(f);
      const top = mkEl('div', 'cht');
      top.append(mkEl('b', '', c.txt), mkEl('span', 'chr chx', '+' + chXpOf(c) + ' XP'));
      if (s.on) top.append(mkEl('span', 'chr', '+' + c.r.toLocaleString() + ' coins'));
      d.append(top, bar);
      const row = mkEl('div', 'chb');
      row.append(mkEl('small', '', sh));
      if (cl) row.append(mkEl('span', 'chok', 'Claimed'));
      else if (dn && s.linked && s.on) {
        const b = btn(
          'Claim',
          async () => {
            b.disabled = true;
            CHL.msg = '';
            const j = await chCall({ a: 'claim', id: c.id, v });
            if (j && j.ok) {
              s.claimed.push(c.id);
              CHL.msg = '+' + j.coins.toLocaleString() + ' casino coins sent to your Discord balance.';
              try {
                SND.play('perk');
                lvCelebrate(P, 0xffd23f, false);
              } catch (e) {}
            } else
              CHL.msg =
                j && j.e === 'done'
                  ? 'Already claimed.'
                  : j && j.e === 'link'
                    ? 'Link Discord first.'
                    : j && j.e === 'old'
                      ? 'That one has reset. Here are the new ones.'
                      : j && j.e === 'pay'
                        ? 'The casino bot did not answer. Try again in a minute.'
                        : 'Could not claim right now. Try again in a moment.';
            if (j && j.e === 'old') CHL.srv = null;
            dlBanner();
            prgRender();
            if (!CHL.srv) chLoad();
          },
          'lbtn sm go'
        );
        row.append(b);
      } else if (dn) row.append(mkEl('span', 'chok', s.linked || !s.on ? 'Done, XP earned' : 'XP earned. Link Discord to claim the coins'));
      d.append(row);
      L.append(d);
    });
  };
  sec('Daily', s.daily, s.ends.d);
  sec('Weekly', s.weekly, s.ends.w);
}
/* the main menu alert: link Discord (and what it gives), or, once linked, how many challenges are ready to claim. Since 2.44 it leads with
   the Public Arena round prize (CHL.srv.rp coins per round win, no daily limit) when the server pays one. */
function dlBanner() {
  const e = $('dlk');
  if (!e) return;
  if (!LIVE || !PRO.p[PRO.cur] || !CHL.srv) {
    e.hidden = true;
    return;
  }
  e.hidden = false;
  e.textContent = '';
  const s = CHL.srv,
    rp = s.on && s.rp > 0 ? (s.rp | 0).toLocaleString() : '';
  if (!s.linked) {
    /* 2.78: what linking is for: collecting the coins you earn and spending them in the Garage shop. With coins already waiting the card
       says how many, and comes to the front of the menu cards (fdRank). */
    const w = coinsWaiting(),
      wn = w.n.toLocaleString();
    e.className = 'lk' + (w.n > 0 ? ' cw' : '');
    e.append(
      mkEl('b', '', w.n > 0 ? '🪙 ' + wn + ' COINS WAITING' : rp ? rp + ' COINS PER MATCH WIN' : 'LINK YOUR DISCORD'),
      /* 2.51: the long text on computers (.flg), a short one on small screens (.fsm), so the menu card box stays low and Play stays in view */
      fdTx(
        (w.n > 0
          ? 'You have ' + wn + ' casino coins waiting. Link your Discord to collect them'
          : rp
            ? 'Every Public Arena match you win pays ' + rp + ' casino coins. Link your Discord to collect them'
            : 'Daily and weekly challenges pay casino coins. Link your Discord to collect them') +
          " and spend them in the Garage shop on wheels, bodies, paint and more. You also jump up 10 levels and get the Grid Rider role in Daetimeboy's Club.",
        /* short: at most about 85 characters, so the card stays two lines on a 360 x 640 phone and Play stays in view */
        w.n > 0
          ? 'Link your Discord to collect them for the Garage shop, plus the Grid Rider role.'
          : rp
            ? 'Each Public Arena win pays ' + rp + ' coins. Link Discord to spend them in the Garage.'
            : 'Coins for challenges to spend in the Garage shop, plus the Grid Rider role.'
      ),
      btn(w.n > 0 ? 'Collect' : 'Link now', () => acctGo(true), 'lbtn sm go')
    );
  } else {
    const r = chReady(),
      dd = s.daily.filter(c => s.claimed.includes(c.id) || chDone(c)).length;
    e.className = 'ok';
    e.append(
      mkEl('b', '', r ? 'CHALLENGES' : rp ? 'CASINO COINS' : 'CHALLENGES'),
      mkEl(
        'small',
        '',
        r
          ? r + ' finished ' + (r === 1 ? 'challenge is' : 'challenges are') + ' ready to claim for casino coins.'
          : (rp ? 'Every Public Arena match you win pays ' + rp + ' casino coins, no daily limit. ' : '') +
              dd +
              ' of 3 daily challenges done. Each one pays casino coins in Discord.'
      ),
      btn(r ? 'Claim' : 'Open', () => prgShow(true, 'ch'), 'lbtn sm go')
    );
  }
}
setTimeout(chLoad, 2500);
setInterval(() => {
  if (!document.hidden && $('ov') && getComputedStyle($('ov')).display !== 'none') chLoad();
}, 120000);

/* ===== 2.43: the Discord invite. The Discord button on the main menu is always there (live site), opens what the server offers and the
   invite link (DC_INV). A new rider who came in on a friend's match or sign-up link (client/shim.js sets gr-dcw) also gets a welcome card
   on the menu until they join or close it. ===== */
const DC_INV = 'https://discord.gg/vQZ5Vnk9sD';
const DC_ON = LIVE; /* a permanent invite (never expires, no use limit), checked 2026-12-08 */
const DC_WHAT = [
  ['+10 levels', 'Link your rider from Settings, Account and jump up 10 levels right away.'],
  ['Grid Rider role', 'Linked riders get the Grid Rider role, so everyone in the club can see who rides.'],
  [
    'Casino coins',
    'Every Public Arena match you win pays 500 casino coins, with no daily limit, and daily and weekly challenges pay too. Link your rider to collect them and spend them in the Garage shop.'
  ],
  ['Tournaments', 'Sign-up links before they start, live match results, and who took the crown.'],
  ['Ride together', 'See who is riding right now and get a ping for prime time, so the grid is never empty.'],
  ['First to know', 'New versions and what changed, and a place to report bugs and share ideas.'],
  ['Blurple color', 'Linking also unlocks the exclusive Blurple color for your bike.']
];
function dcOpen() {
  sv('gr-dcw', '0');
  dcCard();
  window.open(DC_INV, '_blank', 'noopener');
}
function dcShow(on) {
  const L = $('dci');
  L.style.display = on ? 'block' : 'none';
  if (!on) return;
  L.textContent = '';
  L.append(mkEl('h2', '', "Daetimeboy's Club on Discord"), mkEl('p', '', 'The home of Grid Runner riders. Here is what you can do there:'));
  const ul = mkEl('ul', 'dcl');
  for (const [t, d] of DC_WHAT) {
    const li = mkEl('li');
    li.append(mkEl('b', '', t), mkEl('span', '', d));
    ul.append(li);
  }
  L.append(ul);
  const r = mkEl('div', 'lrow');
  r.append(
    btn('Join the Discord', dcOpen, 'lbtn go'),
    btn('Close', () => dcShow(false), 'lbtn')
  );
  L.append(r);
}
function dcCard() {
  const e = $('dcw');
  if (!e) return;
  e.hidden = !(DC_ON && ld('gr-dcw') === '1');
  if (e.hidden) return;
  e.textContent = '';
  const x = btn(
    '',
    () => {
      sv('gr-dcw', '0');
      dcCard();
    },
    'dcx'
  );
  x.setAttribute('aria-label', 'Close');
  x.textContent = '\u00d7';
  e.append(
    mkEl('b', '', 'WELCOME TO THE GRID'),
    mkEl(
      'small',
      '',
      "A friend brought you here. Join the riders in Daetimeboy's Club on Discord: the Grid Rider role, casino coins, tournaments and people to ride with."
    ),
    btn('Join the Discord', dcOpen, 'lbtn sm go'),
    btn('What is there?', () => dcShow(true), 'lbtn sm'),
    x
  );
}
if (DC_ON) {
  $('dcm').hidden = false;
  $('dcm').onclick = () => dcShow($('dci').style.display !== 'block'); /* Esc and a click outside close it (20-wire-up-lobbies.js) */
}
dcCard();

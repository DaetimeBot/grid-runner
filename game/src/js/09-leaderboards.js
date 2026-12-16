/* global leaderboard (humans only): one db doc per rider, saved when it changes */
let gRW = 0,
  gKills = 0,
  gBest = 0,
  lifeT = 0,
  gDirty = false,
  gDoc = null,
  gRows = [],
  gTab = 'kills',
  gState = 'loading',
  gMe = null,
  gBusy = false,
  gDisp = '',
  gNT = 0;
function fmtT(s) {
  s = Math.max(0, Math.round(s));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}
function gSet() {
  const o = { rw: gRW, kills: gKills, life: Math.round(gBest * 10) / 10, nm: gDisp || myName, c: myCol, pf: PF };
  if (!LIVE) o.xp = PROG.xp;
  return o;
}
function gFlush() {
  if (!gDoc || !gDirty || gBusy) return;
  gBusy = true;
  gDirty = false;
  gDoc
    .set(gSet())
    .catch(e => {
      if (e && e.code === 'invalid_argument') gDoc = null;
      else gDirty = true;
    })
    .finally(() => {
      gBusy = false;
    });
}
/* Career records on the live site: one record per rider name on this device. Switching to another name switches to that name's
   kills and longest ride, and switching back resumes the first name where it was left. Each name also has its own global leaderboard row. */
const AC = {
  on: 0,
  off: 0,
  open: 0,
  hold: 0,
  busy: 0,
  swb: 0,
  pass: '',
  pend: null,
  t: null,
  cancel: null,
  urg: 0,
  mode: '',
  err: '',
  show: 0,
  f: {},
  retry: 0,
  rode: 0 /* 2.66: a ride was on since the menu last showed (acAsk) */,
  ask: 0 /* 2.66: offer the account screen right after the next check (after logging out) */,
  shut: 0 /* 2.66: when the account screen last closed (the Level Rush box waits a minute after it) */
}; /* accounts: see the section further down */
const PROK = 'gr-pro';
let PRO = { cur: '', p: {} },
  proLast = '';
const nmKey = n => clean(n).toLowerCase();
/* 2.78: the private key of the rider in use: which rider it is (the name key can change while the rider stays the same) */
const proKey = () => (PRO.p[PRO.cur] || {}).key || '';
function proInit() {
  let o = null;
  try {
    o = JSON.parse(ld(PROK) || 'null');
  } catch (e) {}
  if (o && typeof o === 'object' && o.p && typeof o.p === 'object' && !Array.isArray(o.p)) {
    PRO = { cur: '', p: {} };
    for (const k in o.p) {
      const q = o.p[k];
      if (q && typeof q === 'object' && /^[a-z0-9]{24,32}$/.test(q.key || ''))
        PRO.p[k] = {
          n: clean(q.n),
          k: Math.max(0, Math.floor(+q.k || 0)),
          b: Math.max(0, +q.b || 0),
          key: q.key,
          x: Math.max(0, Math.min(MAXXP, Math.floor(+q.x || 0))),
          s: q.s | 0,
          w: Math.max(0, q.w | 0),
          gf: q.gf | 0,
          bf: q.bf | 0,
          h: q.h ? 1 : 0,
          d: q.d ? 1 : 0,
          f: q.f ? 1 : 0,
          a: q.a ? 1 : 0,
          c: +q.c || 0
        };
    }
  } else {
    /* first run with per-name records: the career saved so far belongs to the name in use now, and keeps its leaderboard row */
    let lg = {};
    try {
      lg = JSON.parse(ld('gr-career') || '{}');
    } catch (e) {}
    PRO = { cur: '', p: {} };
    PRO.p[nmKey(myName)] = {
      n: clean(myName),
      k: Math.max(0, Math.floor(+lg.k || 0)),
      b: Math.max(0, +lg.b || 0),
      key: GR_LB.legacy(),
      x: 0,
      s: 0,
      h: 0,
      d: 0,
      f: 0,
      c: myCol
    };
  }
  proUse(myName);
  proSave();
}
function proUse(name) {
  const kk = nmKey(name);
  let q = PRO.p[kk];
  /* 2.78: a new rider starts with the standard bike (Solid trail, no glow, the standard burst, Light Rings and the Classic body come with a
     record that has none) and a free color of their own */
  if (!q) q = PRO.p[kk] = { n: clean(name), k: 0, b: 0, key: GR_LB.newKey(), x: 0, s: 0, h: 0, d: 0, f: 0, c: freeCol() };
  PRO.cur = kk;
  q.n = clean(name) || q.n;
  gKills = q.k;
  gBest = q.b;
  gRW = q.w | 0;
  gDisp = q.n;
  lifeT = 0;
  GR_LB.use(q.key);
  progBind(q);
}
function proSave() {
  const q = PRO.p[PRO.cur];
  if (q) {
    q.k = gKills;
    q.w = gRW;
    q.b = Math.round(gBest * 10) / 10;
    if (gDisp) q.n = gDisp;
    q.x = PROG.xp;
    q.s = PROG.sty;
    q.gf = PROG.gfx;
    q.bf = PROG.bfx;
    q.em = PROG.em | 0;
    q.cc = PROG.cc | 0;
    q.h = PROG.hide;
    q.c = myCol;
  }
  for (const k in PRO.p)
    if (k !== PRO.cur && !(PRO.p[k].k > 0 || PRO.p[k].b > 0 || PRO.p[k].x > 0 || PRO.p[k].f))
      delete PRO.p[k]; /* names that were only typed past, never played */
  const ks = Object.keys(PRO.p);
  if (ks.length > 40)
    ks.filter(k => k !== PRO.cur)
      .sort((a, b) => PRO.p[a].k - PRO.p[b].k)
      .slice(0, ks.length - 40)
      .forEach(k => delete PRO.p[k]);
  const j = JSON.stringify(PRO);
  if (j !== proLast) {
    proLast = j;
    sv(PROK, j);
  }
}
/* called when the name box is left or Enter is pressed (not on every keystroke): move to the record of the name now in the box */
function gSync(force) {
  if (!LIVE || !window.GR_LB || (!PRO.cur && !Object.keys(PRO.p).length)) return;
  const a = document.activeElement;
  if (!force && a && a.closest && a.closest('.prof')) return;
  if (AC.hold || AC.swb) return; /* a new name is waiting for the account screen */
  if (nmKey(myName) === PRO.cur) {
    const n = clean(myName);
    if (n && n !== gDisp) {
      gDisp = n;
      gDirty = true;
    }
    return;
  }
  if (AC.on) {
    const tk = nmKey(myName);
    if (AC.pass === tk) AC.pass = '';
    else {
      const tq = PRO.p[tk];
      if (!clean(myName)) {
        acRevert();
        return;
      }
      if (!(tq && tq.a)) {
        acSwitch(myName, tq);
        return;
      }
    }
  }
  if (gDoc && gDirty) {
    gDirty = false;
    gDoc.set(gSet()).catch(() => {});
  } /* the old name's latest score is sent first */
  proSave();
  proUse(myName);
  proSave();
  gDirty = true;
  if (window.GR_LB) GR_LB.refresh();
  gLoad();
  mstUpdate();
}
if (LIVE && window.GR_LB) {
  proInit();
  setInterval(() => {
    gSync();
    proSave();
  }, 5000);
  setTimeout(acCheck, 400);
  addEventListener('gr-taken', () => {
    const q = PRO.p[PRO.cur];
    if (q && q.a) {
      q.a = 0;
      proSave();
    }
    acCheck();
  });
}
async function gLoad() {
  if (!gDoc) return;
  const cur = PRO.cur;
  try {
    const s = await gDoc.get();
    if (cur !== PRO.cur) return;
    if (s.exists) {
      const v = s.data() || {};
      gKills = Math.max(gKills, +v.kills || 0);
      gBest = Math.max(gBest, +v.life || 0);
      gRW = Math.max(gRW, +v.rw || 0);
      if (v.pf !== PF || gRW > (+v.rw || 0) || gKills > (+v.kills || 0) || gBest > (+v.life || 0)) gDirty = true;
      mstUpdate();
      progDoc(v);
    } else progDoc({});
  } catch (e) {}
}
setInterval(gFlush, 5000);
addEventListener('visibilitychange', () => {
  if (document.hidden) {
    gSync(true);
    gFlush();
    if (LIVE) proSave();
  }
});
addEventListener('pagehide', () => {
  if (LIVE) {
    gSync(true);
    proSave();
  }
});
/* tournament winners (2.16): the list of previous winners and what they won, a trophy badge under riders who have won, and prizes the host gave by hand */
function trophy() {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 12 12');
  s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute(
    'd',
    'M3 1h6v3.4A3 3 0 0 1 3 4.4zM3 2H1.2v1A1.8 1.8 0 0 0 3 4.8M9 2h1.8v1A1.8 1.8 0 0 1 9 4.8M5.2 7.4h1.6V9H8.2v1.6H3.8V9h1.4z'
  );
  p.setAttribute('stroke-width', '.7');
  p.setAttribute('stroke-linejoin', 'round');
  s.append(p);
  return s;
}
function gBadge(r) {
  const n = r.tw | 0,
    t = n === 1 ? '1 tournament win' : n + ' tournament wins',
    b = mkEl('span', 'wbd'),
    sp = mkEl('span', '', String(n));
  b.append(trophy(), sp); /* 2.41: a small chip beside the name (the trophy and the number), so the row keeps its height */
  b.title = t;
  b.setAttribute('aria-label', t);
  return b;
}
function gWinRender(el) {
  const L = window.GR_LB && GR_LB.wins ? GR_LB.wins() : [];
  el.append(mkEl('p', 'wnote', 'Newest first, with the prize each winner took.'));
  if (!L.length) {
    if (gState !== 'ok') el.append(mkEl('p', '', 'Loading...'));
    return;
  }
  for (const w of L) {
    const d = mkEl('div', 'row' + (w.id === gMe ? ' me' : '')),
      a = mkEl('span', 'wnm'),
      b = mkEl('span', 'wpz');
    a.append(clean(w.nm) || 'Rider');
    const bits = [];
    if (w.n > 1) bits.push(w.n + ' riders');
    if (w.q > 0) bits.push((w.p ? 'plus ' : '') + w.q + ' credits from the prize pool');
    bits.push(w.t > 1e12 ? new Date(w.t).toLocaleDateString() : 'earlier tournament');
    a.append(mkEl('small', 'wsub', bits.join(', ')));
    b.textContent = w.p ? w.p : w.q > 0 ? w.q + ' credits' : 'Tournament win';
    d.append(a, b);
    el.append(d);
  }
}
/* The global list is capped. Ask for the entire accepted friend group only when that scope is open. */
const GTAB = {
  kills: {
    col: 'Kills',
    note: 'Career derezzes, riders and bots, since the grid opened.',
    empty: 'No scores yet. Derez a rider or bot to get on the board.'
  },
  life: {
    col: 'Longest ride',
    note: 'Your longest single ride, in minutes and seconds.',
    empty: 'No times yet. Ride to get on the board.'
  },
  rw: {
    col: 'Wins',
    note: 'Public Arena matches won. Bot wins do not count.',
    empty: 'No match wins yet. Win a match in the Public Arena to be first.'
  },
  tw: {
    col: 'Tourney wins',
    note: 'Tournaments won. Host or join one from the main menu.',
    empty: 'No tournament wins yet. Host one from the main menu.'
  }
};
const G_ROWS = 15;
let gRecent = false;
let gCircle = null;
async function gCircleLoad() {
  const group = gCircle;
  if (!group || group.busy) return;
  group.busy = true;
  try {
    const j = await GR_FR.call({ a: 'board' });
    if (group !== gCircle || group.key !== proKey()) return;
    if (!j.ok || !j.self || !Array.isArray(j.board) || !Array.isArray(j.friends)) throw Error('No scores');
    const who = new Map(j.friends.map(f => [f.id, f]));
    if (!j.board.some(r => r.id === j.self) || j.board.length !== who.size + 1) throw Error('Incomplete group');
    group.rows = j.board.map(r => {
      const me = r.id === j.self,
        f = me ? j.me : who.get(r.id);
      return { ...r, me, nm: r.nm || (me ? myName : f.nm), lv: f.lv, em: f.em };
    });
    group.err = false;
    frApply(j);
  } catch (e) {
    group.err = true;
  } finally {
    group.busy = false;
    if (group === gCircle) gRender();
  }
}
function gScope(friends) {
  gCircle = friends ? { key: proKey() } : null;
  [...$('gscope').children].slice(0, 2).forEach((b, i) => {
    b.classList.toggle('go', Boolean(i) === friends);
    b.setAttribute('aria-pressed', Boolean(i) === friends);
  });
  $('glb').scrollTop = 0;
  gRender();
  if (friends) gCircleLoad();
}
/* the rows of a tab, best first: { id, nm, pf, txt, tw (tournament wins, for the trophy), p (last prize) } */
function gList(tab) {
  if (gCircle) {
    return (gCircle.rows || [])
      .filter(r => r[tab] > 0)
      .sort((a, b) => b[tab] - a[tab] || a.id.localeCompare(b.id))
      .map(r => ({ ...r, id: r.me ? gMe : r.id, txt: tab === 'life' ? fmtT(r.life) : String(r[tab]), tw: tab === 'tw' ? 0 : r.tw }));
  }
  const byId = id => gRows.find(r => r.id === id);
  const twOf = id => {
    const r = byId(id);
    return r ? r.tw | 0 : 0;
  };
  if (tab === 'rw') {
    const L = window.GR_LB && GR_LB.rws ? GR_LB.rws() : [];
    return L.map(r => ({ id: r.id, nm: r.nm, pf: r.pf, txt: String(r.n | 0), tw: twOf(r.id), lv: r.lv, ac: r.ac, em: r.em }));
  }
  if (tab === 'tw') {
    const L = window.GR_LB && GR_LB.champs ? GR_LB.champs() : [];
    return L.map(r => ({
      id: r.id,
      nm: r.nm,
      pf: (byId(r.id) || {}).pf || r.pf || '',
      txt: String(r.n | 0),
      tw: 0,
      p: r.p || '',
      lv: r.lv,
      ac: r.ac,
      em: (byId(r.id) || {}).em || r.em
    }));
  }
  const key = tab === 'life' ? 'life' : 'kills',
    pos = tab === 'life' ? 'lr' : 'kr';
  return gRows
    .filter(r => (+r[key] || 0) > 0 && r[pos] !== 0)
    .sort((a, b) => a[pos] - b[pos] || (+b[key] || 0) - (+a[key] || 0))
    .map(r => ({
      id: r.id,
      nm: r.nm,
      pf: r.pf,
      txt: key === 'life' ? fmtT(r.life) : String(r.kills | 0),
      tw: r.tw | 0,
      lv: r.lv,
      ac: r.ac,
      em: r.em /* 2.63: the emblem was left out here, so every row showed the first one */
    }));
}
function gRowEl(r, i) {
  const d = mkEl('div', 'row gr' + (r.id === gMe ? ' me' : '') + (FR.on ? '' : ' na') + (i < 3 ? ' r' + (i + 1) : '')),
    a = mkEl('span', 'gn'),
    b = mkEl('span', 'gv', r.txt);
  a.append(mkEl('span', 'gk', i + 1 + '. '));
  a.append(pfIcon(r.pf) || mkEl('span', 'pf pfx')); /* an empty slot keeps the names lined up */
  /* 2.48: every rider's level, and riders with an account have a name you can open for their profile */
  const lv = r.id === gMe && LIVE ? PROG.lv : r.lv | 0;
  a.append(lv > 0 ? lvBadge(lv) : mkEl('span', 'lvb lvx'));
  a.append(embEl(r.id === gMe && LIVE ? PROG.em : r.em | 0, 18, { mine: r.id === gMe && LIVE })); /* 2.60: the rider's emblem */
  const shown = clean(r.nm) || names.get(r.id) || 'Rider';
  if (r.ac && LIVE && window.GR_LB && GR_LB.profile) {
    const nb = mkEl('button', 'gnm gpl', shown);
    nb.type = 'button';
    nb.dataset.rider = r.id;
    nb.title = 'Open the profile of ' + shown;
    nb.onclick = () => pfShow(r.id, shown);
    a.append(nb);
  } else {
    const ns = mkEl('span', 'gnm', shown);
    ns.title = shown;
    a.append(ns);
  }
  if (champIs(r.nm)) {
    const k = mkEl('span', 'gch');
    k.append(bdSvg(BDI.crown));
    k.title = 'Reigning champion: won the latest tournament';
    k.setAttribute('aria-label', 'Reigning champion');
    a.append(k);
  }
  if (ownRow(r.id)) a.append(ownTag()); /* 2.73 */
  if (r.tw > 0) a.append(gBadge(r));
  if (r.p) d.title = 'Last prize: ' + r.p;
  d.append(a, b);
  if (FR.on) {
    const c = mkEl('span', 'ga');
    d.append(c);
    if (r.id && r.id !== gMe) {
      const rel = gCircle ? 'friend' : frRel(r.id),
        nm = clean(r.nm) || 'that rider';
      /* 2.63: a word and an icon; on a phone only the icon shows, so the name has room */
      const ic = (e, w, d) => {
        e.textContent = '';
        const s = document.createElementNS(SVGNS, 'svg');
        s.setAttribute('viewBox', '0 0 24 24');
        s.setAttribute('class', 'gai');
        s.setAttribute('aria-hidden', 'true');
        s.innerHTML = '<path d="' + d + '"/>';
        e.append(s, mkEl('span', 'gal', w));
        e.title = w + ': ' + nm;
        e.setAttribute('aria-label', w + ': ' + nm);
        return e;
      };
      const OK = 'M5 12.5l4.5 4.5L19 7.5',
        ADD = 'M9.5 11a3.5 3.5 0 1 0 0-7a3.5 3.5 0 0 0 0 7zM3 20c0-3.3 2.9-6 6.5-6s6.5 2.7 6.5 6M19 8v6M16 11h6',
        WAIT = 'M12 7.5V12l3 2M20.5 12a8.5 8.5 0 1 1-17 0a8.5 8.5 0 0 1 17 0';
      c.append(
        rel === 'friend'
          ? ic(mkEl('span', 'frs'), 'Friends', OK)
          : rel === 'out'
            ? ic(mkEl('span', 'frs'), 'Requested', WAIT)
            : rel === 'in'
              ? ic(
                  btn('Accept', () => frAct('acc', r.id), 'lbtn sm go'),
                  'Accept',
                  OK
                )
              : ic(
                  btn('Add friend', () => frAddId(r.id, nm), 'lbtn sm'),
                  'Add friend',
                  ADD
                )
      );
    }
  }
  if (!clean(r.nm) && r.id && !names.has(r.id) && userCap && userCap.profiles) {
    names.set(r.id, '');
    userCap
      .profiles([r.id])
      .then(m => {
        const q = m && m[r.id];
        names.set(r.id, (q && q.name) || 'Rider');
        gRender();
      })
      .catch(() => names.set(r.id, 'Rider'));
  }
  return d;
}
function gBoard(el) {
  const T = GTAB[gTab] || GTAB.kills,
    L = gList(gTab);
  const ready = gCircle ? !!gCircle.rows : gState === 'ok';
  const mi = L.findIndex(r => r.id === gMe);
  /* A position within the displayed global 15 is known. Beyond that the global data
     is truncated, while the friend group always includes every eligible rider. */
  const status = !ready
    ? 'Loading…'
    : mi >= 0 && (gCircle || mi < G_ROWS)
      ? '#' + (mi + 1)
      : !gCircle && L.length >= G_ROWS
        ? 'Outside top 15'
        : 'No score yet';
  const me = mkEl('div', 'gpin');
  me.setAttribute('role', 'status');
  me.append(mkEl('span', '', gCircle ? 'You · Friends' : 'You · Global'), mkEl('b', '', status));
  if (mi >= 0) me.append(mkEl('span', '', L[mi].txt));
  el.append(me);
  if (gMsg) {
    const note = mkEl('p', 'gmsg', gMsg);
    note.setAttribute('role', 'status');
    el.append(note);
  }
  if (gCircle && gCircle.rows?.length === 1) el.append(mkEl('p', 'gnotice', 'Add friends to compare scores with them.'));
  const hd = mkEl('div', 'row ghd' + (FR.on ? '' : ' na'));
  hd.append(mkEl('span', 'gn', 'Rider'), mkEl('span', 'gv', gTab === 'life' ? 'Time' : gTab === 'tw' ? 'Wins' : T.col));
  if (FR.on) hd.append(mkEl('span', 'ga'));
  hd.setAttribute('aria-hidden', 'true');
  el.append(hd);
  const show = L.slice(0, G_ROWS);
  show.forEach((r, i) => el.append(gRowEl(r, i)));
  if (!show.length) el.append(mkEl('p', 'gnotice', ready ? T.empty : gState === 'slow' ? 'Cannot reach the leaderboard yet.' : 'Loading…'));
  if (gCircle) return;
  el.append(
    btn(
      gRecent ? 'Hide recent tournament wins' : 'Recent tournament wins and prizes',
      () => {
        gRecent = !gRecent;
        gRender();
      },
      'lbtn sm grec'
    )
  );
  if (gRecent) {
    const w = mkEl('div', 'grecl');
    gWinRender(w);
    el.append(w);
  }
}
/* a prize the host gave a rider by hand arrives with the next look at the board: it goes into Winnings, and the site is told so it is not offered twice */
function gGifts() {
  if (!LIVE || !window.GR_LB || !GR_LB.gifts) return;
  for (const g of GR_LB.gifts()) {
    if (!g || typeof g.w !== 'string' || typeof g.p !== 'string') continue;
    const id = 'srv:' + g.w;
    const added = wngAdd(id, 'w', g.p, 'Grid Runner', g.v | 0);
    if (added) say('Added to your winnings: ' + g.p + ((g.v | 0) > 0 ? ' (worth ' + (g.v | 0) + ' credits)' : ''));
    if (added || WNG.l.some(e => e.i === id && e.k === 'w')) GR_LB.claim(g.w);
  }
}
let gMsg = '',
  gMsgT = 0;
function gMsgSet(t) {
  gMsg = t;
  clearTimeout(gMsgT);
  if (t && t !== 'Sending...')
    gMsgT = setTimeout(() => {
      gMsg = '';
      gRender();
    }, 5000);
  gRender();
}
function gRender() {
  const el = $('glr');
  if (!el || $('glb').style.display !== 'block') return;
  el.textContent = '';
  if (gCircle && gCircle.key !== proKey()) return gScope(true);
  $('grules').querySelector('p').textContent =
    (gCircle ? 'You and your accepted friends. ' : 'Human riders only. ') +
    'Top 15 per board. Each rider name has a separate record. Scores are reported by the game on the honor system. ' +
    GTAB[gTab].note;
  if (gCircle?.err) {
    el.append(
      mkEl('p', 'gnotice', 'Could not load friend scores.'),
      btn('Try again', () => gScope(true))
    );
    return;
  }
  if (!gCircle && gState === 'off') {
    el.textContent = LIVE
      ? 'Cannot reach the global leaderboard right now. Try again in a moment.'
      : 'The global leaderboard is not available here.';
    return;
  }
  gBoard(el);
}
let gPoll = 0;
function showG(on) {
  $('glb').style.display = on ? 'block' : 'none';
  clearInterval(gPoll);
  if (on) {
    gMsg = '';
    gScope(false);
    if (FR.on) frSync();
    if (window.GR_LB) {
      GR_LB.refresh();
      gPoll = setInterval(() => (gCircle ? gCircleLoad() : GR_LB.refresh()), 20000);
    }
  } else gCircle = null;
}
$('gscope').children[0].onclick = () => gScope(false);
$('gscope').children[1].onclick = () => gScope(true);
$('gscope').children[1].hidden = !FR.on;
$('grules').append(mkEl('p'), $('glb').querySelector('.pfl'));
$('ginfo').onclick = () => {
  $('grules').hidden = !$('grules').hidden;
  $('ginfo').setAttribute('aria-expanded', !$('grules').hidden);
};
$('glbb').onclick = () => showG($('glb').style.display !== 'block');
$('glx').onclick = () => showG(false);
$('glm').onclick = () => showG(true);
document.querySelectorAll('#glb .tabs button').forEach(
  b =>
    (b.onclick = () => {
      gTab = b.dataset.t;
      document.querySelectorAll('#glb .tabs button').forEach(x => {
        x.classList.toggle('on', x === b);
        x.setAttribute('aria-pressed', x === b);
      });
      gRender();
    })
);

/* 2.42: the reigning champion is whoever won the newest real tournament (a gift is not a win). The crown moves to each new winner: it shows on
   their name tag in the arena, beside their name on the leaderboard and as a badge on their profile. Matched by rider name (one account per name). */
let CHAMP = '';
const champIs = nm => !!CHAMP && !!nm && String(clean(nm)).toLowerCase() === CHAMP;
function champUp() {
  let n = '';
  try {
    const w = window.GR_LB && GR_LB.wins ? GR_LB.wins().find(x => x && !x.g && x.nm) : null;
    n = w ? String(clean(w.nm)).toLowerCase() : '';
  } catch (e) {}
  if (n === CHAMP) return;
  CHAMP = n;
  try {
    progUI();
  } catch (e) {}
}
const champSoon = () => [8000, 25000, 60000].forEach(ms => setTimeout(() => window.GR_LB && GR_LB.refresh(), ms)); /* after a final */
if (LIVE) setInterval(() => window.GR_LB && GR_LB.refresh(), 120000);
addEventListener('gr-wins', () => {
  champUp();
  gGifts();
  try {
    progUI();
  } catch (e) {}
  if ($('glb').style.display === 'block' && (gTab === 'win' || gTab === 'tw' || gTab === 'rw' || gRows.some(r => r.tw > 0))) gRender();
});
(async () => {
  try {
    if (!window.claude) {
      gState = 'off';
      return;
    }
    const u = await claude.use('user'),
      d = await claude.use('db');
    if (!u || !d) {
      gState = 'off';
      return;
    }
    gMe = await u.id();
    if (!gMe) {
      gState = 'off';
      return;
    }
    gDoc = d.doc('lb/' + gMe);
    await gLoad();
    const t = setTimeout(() => {
      if (gState === 'loading') {
        gState = 'slow';
        gRender();
      }
    }, 10000);
    d.collection('lb')
      .limit(300)
      .onSnapshot(
        sn => {
          clearTimeout(t);
          gState = 'ok';
          gRows = sn.docs.map(x => Object.assign({ id: x.id }, x.data()));
          gRender();
          try {
            progUI();
          } catch (e) {}
        },
        () => {
          clearTimeout(t);
          gState = 'off';
          gRender();
        }
      );
  } catch (e) {
    gState = 'off';
  }
})();

/* ===== 2.48: a rider's profile, opened from their name on the Global leaderboard (riders with an account only). The server (/lb?p=) gives
   the account name, when the account was made, the board numbers, and from the friends hub the level, badges and Claude wins. ===== */
let pfFor = '';
function pfShow(id, nm) {
  menuRemember();
  let L = $('pfd');
  if (!L) {
    L = mkEl('div', 'ui');
    L.id = 'pfd';
    L.setAttribute('role', 'dialog');
    L.setAttribute('aria-modal', 'true');
    L.setAttribute('aria-label', 'Rider profile');
    document.body.append(L);
  }
  pfFor = id;
  L.textContent = '';
  L.append(mkEl('h2', '', clean(nm) || 'Rider'), mkEl('p', 'pfw', 'Loading the profile...'));
  L.style.display = 'block';
  L.tabIndex = -1;
  L.focus({ preventScroll: true });
  GR_LB.profile(id)
    .then(j => {
      if (pfFor !== id || L.style.display !== 'block') return;
      if (!j || !j.nm) {
        L.textContent = '';
        L.append(mkEl('h2', '', clean(nm) || 'Rider'), mkEl('p', 'pfw', 'This profile cannot be shown right now.'), pfBtns(id, nm));
        return;
      }
      pfFill(L, id, j);
    })
    .catch(() => {
      if (pfFor === id && L.querySelector('.pfw')) {
        L.querySelector('.pfw').textContent = 'Cannot reach the site right now. Try again in a moment.';
        L.append(pfBtns(id, nm));
      }
    })
    .finally(() => {
      if (pfFor === id && document.activeElement === L) L.querySelector('.pfbt button:last-child')?.focus({ preventScroll: true });
    });
}
function pfHide() {
  pfFor = '';
  if ($('pfd')) $('pfd').style.display = 'none';
  menuResume();
}
function pfBtns(id, nm) {
  const r = mkEl('div', 'lrow pfbt');
  if (FR.on && id !== gMe) {
    const rel = frRel(id);
    if (rel === 'friend') r.append(mkEl('span', 'frs', 'Friends'));
    else if (rel === 'out') r.append(mkEl('span', 'frs', 'Friend request sent'));
    else if (rel === 'in') r.append(btn('Accept friend request', () => (frAct('acc', id), pfHide()), 'lbtn go'));
    else r.append(btn('Add friend', () => (frAddId(id, clean(nm) || 'that rider'), pfHide()), 'lbtn go'));
  }
  r.append(btn('Close', pfHide, 'lbtn'));
  return r;
}
function pfFill(L, id, j) {
  const nm = clean(j.nm) || 'Rider',
    lv = Math.max(1, Math.min(MAXLV, j.lv | 0 || 1)),
    t = tierOf(lv);
  L.textContent = '';
  /* 2.60: the rider's calling card, with their emblem and name, heads the card */
  const cd = cardEl(j.cc | 0, { nm, em: j.em | 0, big: 1, mine: id === gMe });
  cd.classList.add('pfcc');
  L.append(cd);
  const hd = mkEl('div', 'pfh'),
    av = mkEl('span', 'pfav');
  av.style.background = '#' + (j.c | 0 || 0x19e6ff).toString(16).padStart(6, '0');
  const nb = mkEl('div', 'pfn');
  const h = mkEl('h2', 'pfnh', nm);
  if (champIs(nm)) {
    const k = mkEl('span', 'gch');
    k.append(bdSvg(BDI.crown));
    k.title = 'Reigning champion: won the latest tournament';
    h.append(k);
  }
  const lvl = mkEl('div', 'pflv');
  lvl.append(lvBadge(lv), mkEl('span', '', 'Level ' + lv + '  ' + lvRank(lv) + (t ? '  -  ' + t[1] + ' tier' : '')));
  nb.append(h, lvl);
  if (j.since > 0) {
    let d = '';
    try {
      d = new Date(j.since).toLocaleDateString([], { year: 'numeric', month: 'long', day: 'numeric' });
    } catch (e) {}
    if (d) nb.append(mkEl('small', 'pfs', 'Member since ' + d));
  }
  hd.append(av, nb);
  L.append(hd);
  const br = bdRow({ tw: j.tw | 0, ex: j.ex | 0, cw: j.cw | 0, ds: j.ds | 0, ch: champIs(nm) }, true);
  if (br) L.append(br);
  const st = mkEl('div', 'pfst'),
    cell = (k, v) => {
      const c = mkEl('div', 'pfc');
      c.append(mkEl('b', '', v), mkEl('span', '', k));
      st.append(c);
    };
  cell('Derezzes', String(j.kills | 0));
  cell('Longest life', j.life > 0 ? fmtT(j.life) : '-');
  cell('Match wins', String(j.rw | 0));
  cell('Tourney wins', String(j.tw | 0));
  cell('Claude wins', String(j.cw | 0));
  L.append(st, pfBtns(id, nm));
}

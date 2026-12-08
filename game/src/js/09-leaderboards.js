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
  retry: 0
}; /* accounts: see the section further down */
const PROK = 'gr-pro';
let PRO = { cur: '', p: {} },
  proLast = '';
const nmKey = n => clean(n).toLowerCase();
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
  if (!q) q = PRO.p[kk] = { n: clean(name), k: 0, b: 0, key: GR_LB.newKey(), x: 0, s: 0, h: 0, d: 0, f: 0, c: 0 };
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
    b = mkEl('div', 'wbd'),
    sp = mkEl('span', '', t);
  b.append(trophy(), sp);
  b.title = t;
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
/* Wins board (2.24): Public Arena rounds won by human riders (counted from 2.24 on) */
function gRwRender(el) {
  const L = window.GR_LB && GR_LB.rws ? GR_LB.rws() : [];
  el.append(
    mkEl('p', 'wnote', 'Public Arena rounds won. Every round you win in the public arena counts (first to 30 derezzes). Bots do not count.')
  );
  if (!L.length) {
    el.append(mkEl('p', '', gState === 'ok' ? 'No round wins yet. Win a round in the Public Arena to be first.' : 'Loading...'));
    return;
  }
  const show = L.slice(0, 25),
    mi = L.findIndex(r => r.id === gMe);
  if (mi >= 25) show.push(L[mi]);
  show.forEach(r => {
    const d = mkEl('div', 'row gr' + (r.id === gMe ? ' me' : '') + ' na'),
      a = mkEl('span', 'gn'),
      b = mkEl('span', 'gv');
    a.append(mkEl('span', 'gk', L.indexOf(r) + 1 + '. '));
    const ic = pfIcon(r.pf);
    if (ic) a.append(ic);
    a.append(clean(r.nm) || 'Rider');
    b.textContent = (r.n | 0) + ((r.n | 0) === 1 ? ' win' : ' wins');
    d.append(a, b);
    el.append(d);
  });
}
/* Tourney wins board (2.22): riders ranked by tournaments won */
function gChampRender(el) {
  const L = window.GR_LB && GR_LB.champs ? GR_LB.champs() : [];
  el.append(mkEl('p', 'wnote', 'Most tournaments won. Win a tournament to get on this board.'));
  if (!L.length) el.append(mkEl('p', '', gState === 'ok' ? 'No tournament wins yet. Host one from the main menu.' : 'Loading...'));
  L.slice(0, 25).forEach((r, i) => {
    const d = mkEl('div', 'row gr' + (r.id === gMe ? ' me' : '') + ' na'),
      a = mkEl('span', 'gn'),
      b = mkEl('span', 'gv');
    a.append(mkEl('span', 'gk', i + 1 + '. '), clean(r.nm) || 'Rider');
    if (r.p) a.append(mkEl('small', 'wsub', 'Last prize: ' + r.p));
    b.textContent = (r.n | 0) + ((r.n | 0) === 1 ? ' win' : ' wins');
    d.append(a, b);
    el.append(d);
  });
  el.append(mkEl('h2', 'sub', 'Recent tournament wins'));
  gWinRender(el);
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
/* Monthly seasons (2.31): derezzes this month (Alaska time), counted by the board from each rider's career derezzes. The top 3 when the month
   ends are kept for good; this screen gives Season Champion (1st) and Season Podium (top 3) to a rider it finds among them. */
function ssnName(s) {
  const [y, m] = String(s).split('-').map(Number);
  return y && m ? new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString([], { month: 'long', year: 'numeric', timeZone: 'UTC' }) : String(s);
}
function gSsnRender(el) {
  const S = window.GR_LB && GR_LB.season ? GR_LB.season() : null,
    past = window.GR_LB && GR_LB.past ? GR_LB.past() : [];
  if (!S) {
    el.append(mkEl('p', '', gState === 'ok' ? 'Seasons are not available right now.' : 'Loading...'));
    return;
  }
  el.append(
    mkEl(
      'p',
      'wnote',
      ssnName(S.s) +
        ' season, ends in ' +
        chLeft(S.end) +
        '. Every derez this month counts, riders and bots. When the month ends, 1st place earns Season Champion and the Season Gold color, and the top 3 earn Season Podium and the Podium Bronze color.'
    )
  );
  const L = S.rows || [],
    mi = L.findIndex(r => r.id === gMe),
    me = gRows.find(r => r.id === gMe),
    mk = me ? me.sk | 0 : 0;
  if (!L.length) el.append(mkEl('p', '', gState === 'ok' ? 'No derezzes yet this month. Ride now to take the lead.' : 'Loading...'));
  const show = L.slice(0, 15);
  if (mi >= 15) show.push(L[mi]);
  show.forEach(r => {
    const i = L.indexOf(r),
      d = mkEl('div', 'row gr' + (r.id === gMe ? ' me' : '') + ' na' + (i < 3 ? ' ssp' : '')),
      a = mkEl('span', 'gn'),
      b = mkEl('span', 'gv');
    a.append(mkEl('span', 'gk', i + 1 + '. '));
    const ic = pfIcon(r.pf);
    if (ic) a.append(ic);
    a.append(clean(r.nm) || 'Rider');
    b.textContent = String(r.k | 0);
    d.append(a, b);
    el.append(d);
  });
  if (mi < 0 && mk > 0) el.append(mkEl('p', 'wnote', 'You have ' + mk + ' this month. The top 25 are listed.'));
  if (past.length) {
    el.append(mkEl('h2', 'sub', 'Past seasons'));
    const by = {};
    past.forEach(w => {
      (by[w.s] = by[w.s] || []).push(w);
    });
    Object.keys(by)
      .sort()
      .reverse()
      .forEach(k => {
        const d = mkEl('div', 'row ssw');
        d.append(mkEl('b', '', ssnName(k)));
        by[k]
          .sort((a, b) => a.rk - b.rk)
          .forEach(w => {
            const t = mkEl('span', 'sswn' + (w.id === gMe ? ' me' : ''), w.rk + '. ' + (clean(w.nm) || 'Rider') + ' (' + (w.k | 0) + ')');
            d.append(t);
          });
        el.append(d);
      });
  }
}
function ssnCheck() {
  try {
    if (!LIVE || !window.GR_LB || !GR_LB.past || !gMe) return;
    for (const w of GR_LB.past())
      if (w && w.id === gMe) {
        exGrant('sw3');
        if (w.rk === 1) exGrant('sw1');
      }
  } catch (e) {}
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
  const lg = el.previousElementSibling;
  if (lg && lg.classList.contains('pfl')) lg.style.display = gTab === 'win' || gTab === 'tw' || gTab === 'rw' ? 'none' : '';
  if (gMsg) {
    const m = mkEl('p', 'gmsg', gMsg);
    m.setAttribute('role', 'status');
    el.append(m);
  }
  if (gState === 'off') {
    el.textContent = LIVE
      ? 'Cannot reach the global leaderboard right now. Try again in a moment.'
      : 'The global leaderboard is not available here.';
    return;
  }
  if (gTab === 'tw') {
    gChampRender(el);
    return;
  }
  if (gTab === 'rw') {
    gRwRender(el);
    return;
  }
  if (gTab === 'ssn') {
    gSsnRender(el);
    return;
  }
  if (!gRows.length) {
    el.textContent =
      gState === 'ok'
        ? 'No scores yet. Derez a rider or bot to get on the board.'
        : gState === 'slow'
          ? 'Cannot reach the leaderboard yet.'
          : 'Loading...';
    return;
  }
  const key = gTab,
    rs = gRows.filter(r => (+r[key] || 0) > 0).sort((a, b) => (+b[key] || 0) - (+a[key] || 0));
  if (!rs.length) {
    el.textContent = 'No scores yet.';
    return;
  }
  const show = rs.slice(0, 15),
    mi = rs.findIndex(r => r.id === gMe);
  if (mi >= 15) show.push(rs[mi]);
  show.forEach(r => {
    const d = document.createElement('div');
    d.className = 'row gr' + (r.id === gMe ? ' me' : '') + (FR.on ? '' : ' na');
    const a = document.createElement('span'),
      b = document.createElement('span');
    a.className = 'gn';
    b.className = 'gv';
    a.append(mkEl('span', 'gk', rs.indexOf(r) + 1 + '. '));
    const ic = pfIcon(r.pf);
    if (ic) a.append(ic);
    a.append(clean(r.nm) || names.get(r.id) || 'Rider');
    b.textContent = key === 'life' ? fmtT(r.life) : String(r.kills | 0);
    d.append(a, b);
    if (FR.on) {
      const c = mkEl('span', 'ga');
      d.append(c);
      if (r.id && r.id !== gMe) {
        const rel = frRel(r.id),
          nm = clean(r.nm) || 'that rider';
        c.append(
          rel === 'friend'
            ? mkEl('span', 'frs', 'Friends')
            : rel === 'out'
              ? mkEl('span', 'frs', 'Requested')
              : rel === 'in'
                ? btn('Accept', () => frAct('acc', r.id), 'lbtn sm go')
                : btn('Add friend', () => frAddId(r.id, nm), 'lbtn sm')
        );
      }
    }
    el.append(d);
    if (r.tw > 0) el.append(gBadge(r));
    if (!clean(r.nm) && !names.has(r.id) && userCap && userCap.profiles) {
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
  });
}
let gPoll = 0;
function showG(on) {
  $('glb').style.display = on ? 'block' : 'none';
  clearInterval(gPoll);
  if (on) {
    gMsg = '';
    gRender();
    if (FR.on) frSync();
    if (window.GR_LB) {
      GR_LB.refresh();
      gPoll = setInterval(() => GR_LB.refresh(), 20000);
    }
  }
}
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

addEventListener('gr-wins', () => {
  gGifts();
  ssnCheck();
  try {
    progUI();
  } catch (e) {}
  if (
    $('glb').style.display === 'block' &&
    (gTab === 'win' || gTab === 'tw' || gTab === 'rw' || gTab === 'ssn' || gRows.some(r => r.tw > 0))
  )
    gRender();
});
if (LIVE)
  $('glb').querySelector('p').textContent =
    "Human riders only. Kills are career derezzes; Season is derezzes this month, and the top 3 earn rewards; game time is your longest single life. Each rider name is an account with its own record. Scores and tournament wins are reported by each rider's game, so this board runs on the honor system.";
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

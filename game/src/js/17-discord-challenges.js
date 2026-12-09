/* ===== Discord level roles (live site): a code from here, typed as /link CODE in the Discord server, gives a level role that moves up as you level ===== */
var DL = { code: '', exp: 0, err: '', busy: false, linked: null, name: '' };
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
  const j = await dlCall('state');
  DL.busy = false;
  if (!j || j.e || j.off) return;
  const was = DL.linked;
  DL.linked = !!j.linked;
  DL.name = j.name || '';
  dlBadge();
  if (DL.linked) shWallet(); /* 2.56: the coins on the menu card (at most every 8 s) */
  else mcoinShow();
  if (DL.linked && was === false) {
    DL.code = '';
    banner('Discord linked' + (DL.name ? ' as ' + DL.name : '') + '. Your level role is on its way.', 4200);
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
  if (was !== DL.linked && $('prg').style.display === 'block') prgRender();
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
    : 'Link this rider to Discord for your level role and casino coins';
  b.onclick = () => {
    prgShow(true, 'prog');
    setTimeout(() => {
      if (typeof dlScroll === 'function') dlScroll();
    }, 60);
  };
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
    mkEl('h2', 'sub', 'Discord level role'),
    mkEl(
      'p',
      '',
      "Link this rider to Discord and you jump up 10 levels right away (once per rider). The bot also gives you a role for your level in Daetimeboy's Club: Grid Rider, then Copper at 10, Silver 25, Gold 40, Platinum 60, Diamond 80 and God at 100. It moves up by itself as you level."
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
            ? 'Play a round first so the server knows this rider, then try again.'
            : j && j.e === 'slow'
              ? 'Wait a few seconds, then try again.'
              : j && j.off
                ? 'Discord linking is switched off right now.'
                : 'Could not get a code. Try again in a moment.';
      prgRender();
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
  if (q.day !== p.day) {
    q.day = p.day;
    q.dc = {};
    q.xp = q.xp.filter(i => i[0] !== 'd');
  }
  if (q.week !== p.week) {
    q.week = p.week;
    q.wc = {};
    q.xp = q.xp.filter(i => i[0] !== 'w');
  }
  return q;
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
                  : 'link Discord in Progress to claim +' + c.r + ' casino coins')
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
  const j = await chCall({ a: 'list' });
  CHL.busy = false;
  if (j && Array.isArray(j.daily)) {
    CHL.srv = j;
    DL.linked = !!j.linked;
    dlBadge();
    if (j.linked) exGrant('discord');
    chList().filter(chDone).forEach(chPay);
  }
  dlBanner();
  if ($('prg').style.display === 'block') prgRender();
}
/* ===== Public Arena round prizes (2.29): win a public round, pick your prize on the win screen before the next round starts (or it is
   taken for you when it starts). The server (src/chal.js) pays only the connection the arena saw reach 30 first. For now the only prize is
   casino coins; RPK lists the kinds so sportsbook units can be added once The Bookie can be paid by a bot. ===== */
const RPK = [['c', 'casino coins']];
var RP = null;
const RPERR = {
  link: 'Link Discord in Progress to collect.',
  notyou: 'The server saw another rider reach 30 first, so no prize this round.',
  late: "Too late to collect this round's prize.",
  done: 'Already collected.',
  off: 'Round prizes are switched off right now.',
  pay: 'The casino bot did not answer. Trying again...',
  down: 'Could not reach the server. Trying again...'
};
function rpCoins() {
  const s = CHL.srv;
  return LIVE && s && s.on && s.rp > 0 ? s.rp | 0 : 0;
}
function rpOffer() {
  const n = rpCoins(),
    e = $('rpz');
  RP = null;
  if (!e) return;
  e.textContent = '';
  e.hidden = !n;
  if (!n) return;
  if (!CHL.srv.linked) {
    e.append(
      mkEl('b', '', 'ROUND PRIZE'),
      mkEl('small', '', 'Link Discord in Progress to win ' + n.toLocaleString() + ' casino coins for every Public Arena round.')
    );
    return;
  }
  RP = { st: 'offer', r: 'main-' + ((window.GR_NET && GR_NET.shard) || 1), tok: (window.GR_NET && GR_NET.tok) || '', n, tries: 0, msg: '' };
  rpRender();
}
function rpRender() {
  const e = $('rpz');
  if (!e || !RP) return;
  e.textContent = '';
  e.hidden = false;
  e.append(mkEl('b', '', 'ROUND PRIZE'));
  if (RP.st === 'offer') {
    const r = mkEl('div', 'lrow');
    for (const [k, l] of RPK)
      r.append(btn((RPK.length > 1 ? '' : 'Collect ') + RP.n.toLocaleString() + ' ' + l, () => rpClaim(k), 'lbtn go'));
    e.append(r, mkEl('small', '', 'Pick before the next round starts, or it is collected for you.'));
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
      btn(
        'Link Discord',
        () => {
          PTAB = 'prog';
          prgRender();
          setTimeout(dlScroll, 60);
        },
        'lbtn sm go'
      )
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
function dlScroll() {
  const h = [...document.querySelectorAll('#prg h2')].find(x => /Discord level role/.test(x.textContent));
  if (h) h.scrollIntoView({ block: 'start' });
}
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
    e.className = 'lk';
    e.append(
      mkEl('b', '', rp ? rp + ' COINS PER ROUND WIN' : 'LINK YOUR DISCORD'),
      /* 2.51: the long text on computers (.flg), a short one on small screens (.fsm), so the menu card box stays low and Play stays in view */
      fdTx(
        rp
          ? 'Link your Discord and jump up 10 levels right away, and every Public Arena round you win pays ' +
              rp +
              " casino coins in Daetimeboy's Club, with no daily limit. You also get a level role that climbs with you, the exclusive Blurple color and coins for challenges."
          : "Jump up 10 levels right away, get a level role in Daetimeboy's Club that climbs with you (Copper to God), the exclusive Blurple color, and casino coins for daily and weekly challenges.",
        rp
          ? 'Link your Discord: jump up 10 levels now, and every Public Arena round you win pays ' + rp + ' casino coins.'
          : 'Jump up 10 levels right away, plus a level role, the Blurple color and casino coins.'
      ),
      btn(
        'Link now',
        () => {
          prgShow(true, 'prog');
          setTimeout(dlScroll, 60);
        },
        'lbtn sm go'
      )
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
          : (rp ? 'Every Public Arena round you win pays ' + rp + ' casino coins, no daily limit. ' : '') +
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
  ['+10 levels', 'Link your rider from Progress and jump up 10 levels right away.'],
  ['Level roles', 'Linked riders get a role that climbs with them: Grid Rider, then Copper, Silver, Gold, Platinum, Diamond and God.'],
  [
    'Casino coins',
    'Every Public Arena round you win pays 500 casino coins, with no daily limit, and daily and weekly challenges pay too, once you are linked.'
  ],
  ['Tournaments', 'Sign-up links before they start, live match results, and who took the crown.'],
  ['Ride together', 'See who is riding right now and get a ping for prime time, so the grid is never empty.'],
  ['First to know', 'New versions and what changed, and a place to report bugs and share ideas.'],
  ['Special roles', 'Beat Claude on Hard for the Claude Slayer role, and the exclusive Blurple trail color for linking.']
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
      "A friend brought you here. Join the riders in Daetimeboy's Club on Discord: level roles, casino coins, tournaments and people to ride with."
    ),
    btn('Join the Discord', dcOpen, 'lbtn sm go'),
    btn('What is there?', () => dcShow(true), 'lbtn sm'),
    x
  );
}
if (DC_ON) {
  $('dcm').hidden = false;
  $('dcm').onclick = () => dcShow($('dci').style.display !== 'block');
  addEventListener('keydown', e => {
    if (e.code === 'Escape' && $('dci').style.display === 'block') dcShow(false);
  });
}
dcCard();

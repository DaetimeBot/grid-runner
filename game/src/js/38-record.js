/* ===== 2.59: the Combat Record, the Record tab of Progress: a rider's dog tag (name, rank, level, XP), their service record in numbers,
   their medals (the exclusive rewards), the next promotions, and the rest of what Progress showed before.
   SVC keeps the new service record counters per rider name on this device (gr-svc), counted from 2.59 on: real riders derezzed (hk), the
   best derez streak in one ride (bs), challenges done (cd) and Claude duels won on Hard (ch). ===== */
var SVC = null;
function svc() {
  const k = exKey();
  if (SVC && SVC.k !== k && SVC.dirty) svcFlush();
  if (!SVC || SVC.k !== k) {
    let o = {};
    try {
      o = JSON.parse(ld('gr-svc') || '{}') || {};
    } catch (e) {}
    const v = o[k];
    SVC = { k, v: v && typeof v === 'object' ? v : {}, dirty: false };
  }
  return SVC.v;
}
/* add n to counter f (or, with max, raise it to n) */
function svcAdd(f, n, max) {
  try {
    const v = svc();
    v[f] = max ? Math.max(+v[f] || 0, n) : (+v[f] || 0) + n;
    SVC.dirty = true;
  } catch (e) {}
}
function svcFlush() {
  if (!SVC || !SVC.dirty) return;
  SVC.dirty = false;
  let o = {};
  try {
    o = JSON.parse(ld('gr-svc') || '{}') || {};
  } catch (e) {}
  o[SVC.k] = SVC.v;
  sv('gr-svc', JSON.stringify(o));
}
setInterval(svcFlush, 5000);
addEventListener('pagehide', svcFlush);

/* the numbers on the record: [value, label, note] */
function recStats() {
  const v = svc(),
    n = x => (+x || 0).toLocaleString(),
    ex = EXR.filter(([k]) => exHas(k)).length,
    stk = stkNow();
  return [
    [n(gKills), 'Derezzes', 'riders and bots, every ride'],
    [n(v.hk), 'Real riders derezzed', 'counted from 2.59'],
    [n(gRW), 'Public Arena wins', 'matches won'],
    [fmtT(gBest), 'Longest ride', 'minutes : seconds alive'],
    [n(CWN), 'Claude duels won', 'Normal or Hard' + (v.ch ? ', ' + n(v.ch) + ' on Hard' : '')],
    [n(myTw()), 'Tournaments won', ''],
    [n(stk), 'Daily streak', stk === 1 ? 'day' : 'days in a row'],
    [n(v.bs), 'Best derez streak', 'in one ride, from 2.59'],
    [n(v.cd), 'Challenges done', 'counted from 2.59'],
    [ex + ' / ' + EXR.filter(([k]) => !EX_RETIRED.has(k) || exHas(k)).length, 'Medals', 'exclusive rewards earned']
  ];
}

function recTag(L) {
  const nm = gDisp || myName || 'Rider';
  /* the dog tag */
  {
    const tag = mkEl('div', 'rtag'),
      top = cardEl(PROG.cc, { nm, em: PROG.em, big: 1, mine: 1 }) /* 2.60: the rider's calling card and emblem */,
      bar = mkEl('div', 'xpbar'),
      f = mkEl('i'),
      xt = mkEl('p', 'rxp');
    const nb = top.querySelector('.ccn b');
    nb.classList.add('rnm');
    top.querySelector('.ccn').append(lvBadge(PROG.lv));
    const t = mkEl('div', 'prgt');
    t.append(mkEl('b', '', 'Level ' + PROG.lv), mkEl('span', '', lvRank(PROG.lv)));
    f.id = 'prgf';
    xt.id = 'prgx';
    bar.append(f);
    tag.append(top, t, bar, xt);
    L.append(tag);
  }
}

/* Keep the next two goals on screen even when one level jump earned a long list of rewards. */
function recHome(L) {
  recTag(L);
  const pending = nwList().slice().reverse(),
    seen = L._preview;
  /* Keep the button that led to the Garage until the rider leaves this view.
     The NEW mark itself has been consumed and is never put back. */
  if (seen && !pending.includes(seen.name) && garReward(seen.name)) pending.splice(seen.index, 0, seen.name);
  const pair = mkEl('div', 'recPair'),
    latest = svc().lastUnlock || pending[0],
    lastLevel =
      !latest &&
      rewardMap()
        .filter(([lv]) => lv <= PROG.lv)
        .at(-1),
    shown = latest || lastLevel?.[1][0],
    next = nextRew(PROG.lv),
    block = (label, cls, parent = L) => {
      const d = mkEl('div', 'recGoal ' + cls);
      d.append(mkEl('h3', '', label));
      parent.append(d);
      return d;
    };
  L.append(pair);
  if (shown) block(latest ? 'Latest unlock' : 'Latest level reward', 'recLatest', pair).append(nwRow(shown));
  const up = block('Next reward', 'recNext', pair);
  if (next) {
    const row = mkEl('div', 'recGoalLine');
    row.append(mkEl('b', '', next[1]), mkEl('span', '', 'Level ' + next[0]));
    up.append(row);
  } else up.append(mkEl('b', '', 'All level rewards unlocked'));
  const list = chList(),
    active = list.filter(c => !chDone(c)).sort((a, b) => chVal(b) / b.n - chVal(a) / a.n)[0],
    goal = block(active ? (active.id[0] === 'd' ? 'Daily challenge' : 'Weekly challenge') : 'Challenges', 'recActive');
  if (active) {
    const val = chVal(active),
      bar = mkEl('div', 'xpbar'),
      fill = mkEl('i'),
      line = mkEl('div', 'recGoalLine');
    fill.style.width = (100 * val) / active.n + '%';
    bar.append(fill);
    line.append(
      mkEl('b', '', active.txt),
      mkEl('span', '', active.t === 'time' ? fmtT(val) + ' / ' + fmtT(active.n) : Math.floor(val) + ' / ' + active.n)
    );
    goal.append(line, bar);
  } else
    goal.append(
      mkEl('b', '', list.length ? 'All current challenges complete' : CHL.busy ? 'Loading challenges…' : 'No challenges available')
    );
  const jump = btn(chReady() ? 'Claim rewards' : 'All challenges', () => prgShow(true, 'ch'), 'lbtn sm');
  goal.append(jump);
  const rest = pending.filter(name => name !== shown);
  if (rest.length) {
    const more = block((seen && rest.includes(seen.name) ? 'More rewards · ' : 'More new rewards · ') + rest.length, 'recLatest');
    rest.forEach(name => more.append(nwRow(name)));
    if (!active) L.append(goal);
  }
  const links = mkEl('div', 'recLinks');
  links.append(btn('Stats & medals', () => prgShow(true, 'prog'), 'lbtn'));
  if (!run) links.append(btn('Open Garage', () => garShow(true), 'lbtn'));
  L.append(links);
}

/* Each earned cosmetic in the full record can be previewed without hunting through a Garage tab. */
function recPreviews(row, names) {
  if (run) return;
  const items = names.filter(name => garReward(name));
  if (!items.length) return;
  const actions = mkEl('div', 'recPreviews');
  items.forEach(name => {
    const b = btn(items.length === 1 ? 'Try on' : name, () => garOpenReward(name), 'lbtn sm');
    b.setAttribute('aria-label', 'Try on ' + name + ' in Garage');
    actions.append(b);
  });
  row.append(actions);
}

function recRender(L) {
  L.append(mkEl('h2', 'rech', 'Combat Record'));
  recTag(L);
  const nl = nwList();
  if (nl.length) {
    const b = btn(nl.length === 1 ? '1 new reward' : nl.length + ' new rewards', () => prgShow(true), 'lbtn sm');
    L.append(b);
  }
  /* the service record */
  L.append(mkEl('h2', 'sub', 'Service record'));
  {
    const g = mkEl('div', 'rgrid');
    for (const [v, l, s] of recStats()) {
      const c = mkEl('div', 'rst');
      c.append(mkEl('b', '', v), mkEl('span', '', l));
      if (s) c.append(mkEl('small', '', s));
      g.append(c);
    }
    L.append(g);
  }
  lockerRender(L); /* 2.60: emblems and calling cards (js/39-emblems.js) */
  /* next promotions */
  {
    const up = rewardMap()
      .filter(r => r[0] > PROG.lv)
      .slice(0, 3);
    if (up.length) {
      const w = mkEl('div', 'rtk');
      up.forEach(([l, r]) => {
        const d = mkEl('div', 'rtc');
        d.append(
          mkEl('b', '', 'Lv ' + l),
          mkEl('span', '', r.join(', ')),
          mkEl('small', '', l - PROG.lv + (l - PROG.lv === 1 ? ' level away' : ' levels away'))
        );
        w.append(d);
      });
      L.append(mkEl('h2', 'sub', 'Next promotions'), w);
    }
  }
  /* medals: the exclusive rewards */
  {
    L.append(
      mkEl('h2', 'sub', 'Medals'),
      mkEl('p', '', 'You cannot level into these. Earn them by doing something, and show them off: everyone in the match sees them.')
    );
    const cl = mkEl(
      'p',
      '',
      'Claude duels won on Normal or Hard: ' +
        CWN +
        (cwNext() ? '. Next reward at ' + cwNext() + ' wins.' : '. Every Claude reward is yours.')
    );
    cl.id = 'cld';
    cl.style.color = '#ffb084';
    L.append(cl);
    const box = mkEl('div', 'rmed');
    EXR.forEach(([k, n, how]) => {
      if (EX_RETIRED.has(k) && !exHas(k)) return; /* seasons are over (2.39.1) */
      const on = exHas(k),
        d = mkEl('div', 'rw ex' + (on ? ' on' : '') + (on && exRewards(k).some(nwHas) ? ' nwr' : ''));
      d.append(
        mkEl('b', '', (on ? '★ ' : '☆ ') + n),
        mkEl(
          'span',
          '',
          exRewards(k).join(', ') + (on ? '  -  earned' : '  -  ' + how + (CLN[k] ? ' (' + Math.min(CWN, CLN[k]) + '/' + CLN[k] + ')' : ''))
        )
      );
      if (on) recPreviews(d, exRewards(k));
      box.append(d);
    });
    L.append(box);
  }
  const tk = tix(PROG.lv);
  L.append(
    mkEl(
      'p',
      'rtier',
      tk >= 0
        ? TIER[tk][1] + ' tier: ' + TIERFX[tk] + '. Rider effects can be switched off in Settings.'
        : 'Tier effects start at level ' +
            TIER[0][0] +
            ': a glow around your rider that gets stronger with every tier, up to God Tier at level 100.'
    )
  );
  /* 2.50: paint, trail, glow and derez burst are picked in the Garage */
  if (!run) {
    const gc = mkEl('div', 'pgar');
    gc.append(
      mkEl('b', '', 'Garage'),
      mkEl('span', '', 'Paint, trail style, bike glow and derez burst: try them on your bike and equip them in the Garage.'),
      btn(
        'Open the Garage',
        () => {
          garShow(true);
        },
        'lbtn go'
      )
    );
    L.append(gc);
  }
  L.append(
    mkEl('h2', 'sub', 'Earn XP'),
    mkEl(
      'p',
      '',
      'Derez a rider +' +
        XPV.human +
        ', a bot +' +
        XPV.bot +
        ', and a streak adds up to +' +
        XPV.sMax +
        ' more. Staying alive earns about +20 a minute for the first 5 minutes of a ride. Win a match +' +
        XPV.round +
        '. Win a duel against Claude +' +
        XPV.duel +
        '. Win a tournament for 3x to 5x a match win (more riders, more XP), and every rider who moves on to the next match gets 2x to 3x.' +
        (dxpOn() ? ' Double XP week doubles all of it until the end of December 21.' : '')
    )
  );
  /* every level reward, folded away */
  {
    const d = mkEl('details', 'rall'),
      s = mkEl('summary', '', 'All level rewards');
    d.append(s);
    rewardMap().forEach(([l, r]) => {
      const x = mkEl('div', 'rw' + (PROG.lv >= l ? ' on' : '') + (r.some(nwHas) ? ' nwr' : ''));
      x.append(mkEl('b', '', 'Lv ' + l), mkEl('span', '', r.join(', ')));
      if (PROG.lv >= l) recPreviews(x, r);
      d.append(x);
    });
    s.tabIndex = 0;
    L.append(d);
  }
}

/* ===== accounts (live site): a rider name is claimed with a password, so nobody else can use it or take its progress ===== */
const AC_ERR = {
  short: 'That password is too short. Use at least 8 characters.',
  long: 'That password is too long. Use 64 characters or fewer.',
  weak: 'That password is too easy to guess. Do not use your name or a common password.',
  name: 'That name cannot be used. Use 2 to 16 letters or numbers.',
  reserved: 'That name is kept by the game. Pick another.',
  taken: 'That name was just taken. Pick another name.',
  bound: 'This rider already has an account. Log in instead.',
  key: 'Something is wrong with this browser. Reload the page and try again.',
  login: 'Wrong name or password.',
  locked: 'Too many wrong tries. Wait a few minutes, then try again.',
  slow: 'Slow down a moment, then try again.',
  down: 'The game server is busy. Try again in a moment.'
};
function acMsg(r) {
  const e = r && r.j && r.j.e;
  if (e === 'locked' || e === 'slow') {
    const w = +r.j.wait | 0;
    return AC_ERR[e] + (w > 0 ? ' (about ' + Math.max(1, Math.ceil(w / 60)) + ' min)' : '');
  }
  return AC_ERR[e] || 'Something went wrong. Try again.';
}
/* the game gives a first-time visitor a name like Rider4821; a rider who has ridden under one still has something to protect */
const acAuto = n => /^Rider\d{4}$/.test(n),
  acProg = q => q.k > 0 || q.b > 0 || q.x > 0 || !!q.f;
/* 2.66: a guest rides without an account, under the automatic name (or none, just after logging out). A first-time visitor is one and
   rides at once. Their level and rewards are kept on this device under its private key; an account made later takes that same key
   (acAdopt), so nothing is lost. A name of your own still goes through the account screen. */
const acGuest = q => !!q && !q.a && (!q.n || acAuto(q.n));
function acRevert() {
  const q = PRO.p[PRO.cur];
  if (q) {
    myName = q.n;
    sv('gr-name', myName);
    syncProf();
  }
}
/* asks the server about the rider in use; an unprotected one gets the screen that makes them add a password */
async function acCheck() {
  if (!LIVE || !window.GR_ACCT || AC.open || AC.pend || AC.busy || AC.off) return;
  const cur = PRO.cur,
    q = PRO.p[cur];
  if (!q || (AC.on && q.a)) return;
  AC.busy = 1;
  let r = null;
  try {
    r = await GR_ACCT.call({ a: 'chk', u: q.n || 'Rider', k: q.key });
  } catch (e) {}
  AC.busy = 0;
  if (cur !== PRO.cur) return;
  if (!r || r.s !== 200) {
    clearTimeout(AC.retry);
    AC.retry = setTimeout(acCheck, 30000);
    return;
  }
  if (r.j.off) {
    AC.off = 1;
    AC.on = 0;
    return;
  }
  AC.on = 1;
  if (r.j.s === 'merged') return acMerged(q, r.j);
  if (r.j.s === 'mine') {
    q.a = 1;
    proSave();
    return;
  }
  if (acGuest(q)) {
    /* 2.66: no screen for a guest. If their automatic name has become somebody's account, or they have none (just logged out), they get
       a new automatic name and keep everything else. */
    if (!q.n || r.j.s === 'login') acRename(q);
    if (AC.ask) {
      AC.ask = 0;
      acAsk(true);
    }
    acGstUi();
    return;
  }
  /* a rider with a name of their own and no password (from before accounts): the URGENT screen, as anyone could take that name */
  acOpen({ name: q.n, key: q.key, q, state: r.j.s, urg: true });
}
/* 2.78: what this device keeps for a rider under their name key (exKey: '_' while they have no name): exclusives, Claude wins, shop items
   and the wheels and body on, the service record, the challenge streak, rivals, new-reward marks, matches won before linking (gr-orw) and the
   challenges (CHS, saved as gr-ch). A rider who changes name takes them along (a guest saving their rider under a name of their own, or a new
   automatic name), so nothing is lost and no later rider with the old name starts with them. With no 'to', they are only dropped. */
const AC_BOX = ['gr-ex', 'gr-cw', 'gr-whl', 'gr-svc', 'gr-stk', 'gr-rv', 'gr-newr', 'gr-orw'];
function acBox(from, to) {
  if (from === to) return;
  try {
    svcFlush();
  } catch (e) {}
  for (const id of AC_BOX)
    try {
      const o = JSON.parse(ld(id) || '{}');
      if (!o || typeof o !== 'object' || Array.isArray(o) || (!(from in o) && !(to && to in o))) continue;
      if (to) {
        if (from in o) o[to] = o[from];
        else delete o[to];
      }
      delete o[from];
      sv(id, JSON.stringify(o));
    } catch (e) {}
  if (to) {
    if (CHS[from]) CHS[to] = CHS[from];
    else delete CHS[to];
  }
  delete CHS[from];
  sv('gr-ch', JSON.stringify(CHS));
  SVC = null;
  SH.k = null;
  RVA = null;
  nwLoad();
}
/* anything kept for name key k on this device */
function acBoxHas(k) {
  if (CHS[k]) return true;
  return AC_BOX.some(id => {
    try {
      const o = JSON.parse(ld(id) || '{}');
      return !!o && typeof o === 'object' && k in o;
    } catch (e) {
      return false;
    }
  });
}
/* 2.78: an automatic name that is free on this device: no rider uses it and nothing is kept for it (another rider's leftovers) */
function acAutoName() {
  let nm = '',
    tk = '';
  for (let i = 0; i < 30 && (!tk || PRO.p[tk] || acBoxHas(tk)); i++) {
    nm = 'Rider' + (1000 + Math.floor(Math.random() * 9000));
    tk = nmKey(nm);
  }
  return nm;
}
/* 2.66: a new automatic name for a guest: the same rider (key, level, records), only the name changes. 2.78: a name from acAutoName, and
   what the guest had under the old name goes with them. */
function acRename(q) {
  const nm = acAutoName(),
    tk = nmKey(nm),
    col = q.c || myCol;
  let ok = '';
  for (const k in PRO.p)
    if (PRO.p[k] === q) {
      ok = k;
      delete PRO.p[k];
    }
  acBox(ok || '_', tk);
  PRO.p[tk] = q;
  q.n = nm;
  PRO.cur = '';
  AC.pass = tk; /* gSync moves to it without the account screen */
  useName(nm);
  /* 2.78: a guest with nothing earned yet is made again under the new name (proSave drops a record with no progress that is not in use,
     and proUse makes a new one): it keeps the guest's color, so the bike does not change color a moment after the page opens */
  const nq = PRO.p[PRO.cur];
  if (nq && nq !== q && PAL.includes(col) && colOK(col)) {
    nq.c = col;
    if (col !== myCol) setCol(col, true);
  }
  proSave();
}
/* 2.66: asks the guest in use to save their rider, with Not now. By itself only back on the menu after a ride that earned something,
   and at most once a day; the Guest button on the menu card (force) asks any time. */
function acAsk(force) {
  const q = LIVE && AC.on && PRO.p[PRO.cur];
  if (!acGuest(q) || AC.open || AC.pend) return;
  proSave();
  if (!force && (!acProg(q) || Date.now() - (+ld('gr-acask') || 0) < 864e5)) return;
  sv('gr-acask', String(Date.now()));
  acOpen({ name: '', key: q.key, q, state: 'free', guest: 1 }, () => {});
}
/* 2.66: the Guest button on the menu's profile card (#mgst), shown while the rider in use is a guest */
function acGstUi() {
  const b = $('mgst');
  if (!b) return;
  const on = acGuestNow();
  if (b.hidden !== on) return;
  b.hidden = !on;
  if (lob.r) lob.r.presence({ gu: on ? 1 : 0 }).catch(() => {}); /* a tournament lobby leaves guests out of the bracket */
}
/* 2.66: the rider in use rides as a guest (accounts on, no account) */
function acGuestNow() {
  return !!(LIVE && AC.on && acGuest(PRO.p[PRO.cur]));
}
/* 2.66: tournaments are for riders with an account. A guest who tries to enter one gets the account screen, saying why; once the account
   is made (or they log in), then() carries on where they were going. True when the guest was stopped. */
function acNeed(why, then) {
  if (!acGuestNow()) return false;
  const q = PRO.p[PRO.cur];
  if (!AC.open && !AC.pend) {
    proSave();
    acOpen({ name: '', key: q.key, q, state: 'free', guest: 1, why, then }, () => {});
  }
  return true;
}
/* the name in the box is not the rider in use: a protected rider switches as before, anything else goes through the account screen first */
async function acSwitch(name, tq) {
  AC.swb = 1;
  const key = tq ? tq.key : GR_LB.newKey(),
    tk = nmKey(name);
  let r = null;
  try {
    r = await GR_ACCT.call({ a: 'chk', u: name, k: key });
  } catch (e) {}
  AC.swb = 0;
  if (!r || r.s !== 200 || r.j.off) {
    AC.pass = tk;
    gSync(true);
    return;
  }
  if (r.j.s === 'mine' && tq) {
    tq.a = 1;
    proSave();
    gSync(true);
    return;
  }
  if (r.j.s === 'merged' && tq) return acMerged(tq, r.j);
  acOpen({ name: clean(name), key, q: tq || null, state: r.j.s, urg: !!(tq && acProg(tq)) }, () => acRevert());
}
/* 2.64: this rider was merged into an account (the same person's rider on another device, see src/merge.js). The server hands over that
   account, and this device switches to it: the rider is replaced by the account, and its counters on this device go with it. It waits
   for the menu, so a ride in progress is never switched. Without the account's key (none was given) the rider logs in instead. */
function acMerged(q, j) {
  const nm = clean(j.nm || '');
  if (!nm) return;
  if (!/^[a-z0-9]{24,32}$/.test(j.k || '')) return acOpen({ name: nm, key: q.key, q, state: 'login', urg: true });
  if (run || AC.open || AC.pend) {
    clearTimeout(AC.mvT);
    AC.mvT = setTimeout(() => acMerged(q, j), 2000);
    return;
  }
  const from = q.n || '',
    fk = nmKey(from),
    tk = nmKey(nm);
  svcFlush();
  if (fk && fk !== tk)
    try {
      const o = JSON.parse(ld('gr-svc') || '{}') || {},
        a = o[fk] || {},
        b = (o[tk] = o[tk] || {});
      for (const f in a) b[f] = f === 'bs' ? Math.max(+b[f] || 0, +a[f] || 0) : (+b[f] || 0) + (+a[f] || 0);
      delete o[fk];
      sv('gr-svc', JSON.stringify(o));
      SVC = null;
      /* 2.78: the matches kept for the Discord link (and won offline) and the challenges go to the account too */
      const w = JSON.parse(ld('gr-orw') || '{}') || {};
      if (Array.isArray(w[fk])) {
        w[tk] = [...new Set([...(Array.isArray(w[tk]) ? w[tk] : []), ...w[fk]])].sort((x, y) => x - y).slice(-280);
        delete w[fk];
        sv('gr-orw', JSON.stringify(w));
      }
      if (CHS[fk]) {
        if (!CHS[tk]) CHS[tk] = CHS[fk];
        delete CHS[fk];
        sv('gr-ch', JSON.stringify(CHS));
      }
    } catch (e) {}
  acAdopt(nm, j.k, null);
  if (fk !== tk) {
    for (const k in PRO.p) if (PRO.p[k] === q) delete PRO.p[k];
    proSave();
  }
  if (window.GR_FR && FR.on) {
    FR.snap = null;
    FR.code = '';
  }
  acOpen({ name: nm, from, state: 'merged' });
}
function acOpen(t, cancel) {
  if (AC.open || AC.pend) return;
  AC.pend = { t, cancel: cancel || null };
  acPump();
}
/* the screen waits for the menu: it never covers a ride in progress */
function acPump() {
  const p = AC.pend;
  if (!p || AC.open || run) return;
  AC.pend = null;
  const t = p.t;
  AC.open = 1;
  AC.t = t;
  AC.cancel = p.cancel;
  AC.hold = p.cancel ? 1 : 0;
  AC.urg = !!t.urg;
  AC.mode = t.state === 'login' ? 'login' : t.state === 'merged' ? 'merged' : 'create';
  AC.err = '';
  AC.busy = 0;
  AC.show = 0;
  t.fixed = t.state === 'free' && !!t.name && t.urg && !acAuto(t.name);
  AC.f = { name: t.state === 'free' || t.state === 'login' ? t.name || '' : '', pw: '', pw2: '', code: '' };
  for (const e of document.body.children)
    if (e.id !== 'acg' && e.tagName !== 'SCRIPT' && !e.inert) {
      e.inert = true;
      e.dataset.acin = '1';
    }
  acRender();
  acFocus();
}
function acClose() {
  AC.open = 0;
  AC.shut = Date.now();
  AC.hold = 0;
  AC.t = null;
  AC.cancel = null;
  AC.f = {};
  const g = $('acg');
  g.style.display = 'none';
  g.textContent = '';
  for (const e of document.querySelectorAll('[data-acin]')) {
    e.inert = false;
    delete e.dataset.acin;
  }
  try {
    $('go').focus({ preventScroll: true });
  } catch (e) {}
}
function acFocus() {
  const g = $('acg'),
    i =
      [...g.querySelectorAll('input:not([readonly]):not([type=checkbox]),textarea')].find(x => !x.value) || g.querySelector('input,button');
  if (i)
    setTimeout(() => {
      try {
        i.focus({ preventScroll: true });
      } catch (e) {}
    }, 30);
}
function acErr(m) {
  AC.err = m;
  AC.busy = 0;
  acRender();
  acFocus();
}
function acMode(m) {
  AC.mode = m;
  AC.err = '';
  acRender();
  acFocus();
}
function acField(box, label, key, o) {
  o = o || {};
  const id = 'acf-' + key,
    l = mkEl('label', '', label);
  l.htmlFor = id;
  const i = mkEl('input');
  i.id = id;
  i.name = o.nm || key;
  i.type = o.pw && !AC.show ? 'password' : 'text';
  i.value = AC.f[key] || '';
  i.autocomplete = o.ac || 'off';
  i.spellcheck = false;
  i.autocapitalize = 'off';
  i.setAttribute('autocorrect', 'off');
  if (o.max) i.maxLength = o.max;
  if (o.ro) i.readOnly = true;
  if (o.pw) i.className = 'acpw';
  i.addEventListener('input', () => {
    AC.f[key] = i.value;
  });
  i.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Enter' && o.enter) {
      e.preventDefault();
      o.enter();
    }
  });
  i.addEventListener('keyup', e => e.stopPropagation());
  box.append(l, i);
  return i;
}
function acShow(box) {
  const l = mkEl('label', 'shw'),
    c = mkEl('input');
  c.type = 'checkbox';
  c.checked = !!AC.show;
  c.onchange = () => {
    AC.show = c.checked ? 1 : 0;
    document.querySelectorAll('#acg .acpw').forEach(i => {
      i.type = AC.show ? 'text' : 'password';
    });
  };
  l.append(c, mkEl('span', '', 'Show password'));
  box.append(l);
}
function acLink(box, txt, fn) {
  const b = mkEl('button', 'lnk', txt);
  b.type = 'button';
  b.onclick = fn;
  box.append(b);
}
function acRender() {
  const g = $('acg'),
    t = AC.t;
  if (!t) return;
  g.style.display = 'flex';
  g.className = 'ui' + (AC.urg && AC.mode !== 'done' ? ' urg' : '');
  g.textContent = '';
  const box = mkEl('div', 'box');
  g.append(box);
  const go = () => (AC.mode === 'create' ? acCreate() : AC.mode === 'login' ? acLogin() : acForgot());
  const nm = clean(AC.f.name || '') || t.name || '';
  const sub = txt => {
    const b = btn(AC.busy ? 'Please wait...' : txt, go, 'lbtn go');
    b.disabled = !!AC.busy;
    box.append(b);
  };
  const er = mkEl('p', 'err', AC.err);
  er.setAttribute('role', 'alert');
  if (AC.urg && AC.mode !== 'done') box.append(mkEl('b', 'urgb', 'URGENT'));
  if (AC.mode === 'merged') {
    const two = t.from && nmKey(t.from) !== nmKey(t.name);
    box.append(
      mkEl('h2', '', 'One account now'),
      mkEl(
        'p',
        '',
        (two ? 'Your rider "' + t.from + '" on this device' : 'Your rider on this device') +
          ' was merged into your account "' +
          t.name +
          '". Its XP, derezzes and wins were added to it, and this device now rides as ' +
          t.name +
          '.'
      ),
      mkEl('p', '', 'From now on, everything you earn here or on any other device counts for one account.')
    );
    box.append(
      btn(
        'Start riding',
        () => {
          const th = t.then;
          acClose();
          say('Welcome, ' + t.name);
          if (th) setTimeout(th, 60);
        },
        'lbtn go'
      )
    );
    return;
  }
  if (AC.mode === 'done') {
    box.append(
      mkEl('h2', '', 'You are protected'),
      mkEl('p', '', '"' + PRO.p[PRO.cur].n + '" now belongs to you. Log in with your name and password on any device.'),
      mkEl('h2', 'sub', 'Save your recovery code'),
      mkEl(
        'p',
        '',
        'There is no email on file. If you ever forget your password, this code is the only way back in. Copy it somewhere safe and keep it private: whoever has it can use your name.'
      )
    );
    const rc = recCode(),
      r1 = mkEl('div', 'lrow'),
      ri = mkEl('input');
    ri.readOnly = true;
    ri.value = rc;
    ri.setAttribute('aria-label', 'Your recovery code');
    ri.onfocus = () => ri.select();
    ri.addEventListener('keydown', e => e.stopPropagation());
    ri.addEventListener('keyup', e => e.stopPropagation());
    const cb = btn(
      'Copy',
      () => {
        try {
          navigator.clipboard.writeText(rc);
        } catch (e) {
          try {
            ri.select();
            document.execCommand('copy');
          } catch (x) {}
        }
        cb.textContent = 'Copied';
        setTimeout(() => {
          cb.textContent = 'Copy';
        }, 1500);
      },
      'lbtn sm'
    );
    r1.append(ri, cb);
    box.append(r1);
    const d = btn(
      'Start riding',
      () => {
        const th = AC.t && AC.t.then;
        acClose();
        say('Welcome, ' + PRO.p[PRO.cur].n);
        if (th) setTimeout(th, 60);
      },
      'lbtn go'
    );
    box.append(d);
    return;
  }
  if (AC.mode === 'create') {
    box.append(
      mkEl(
        'h2',
        '',
        t.why
          ? 'Tournaments need an account'
          : t.guest
            ? 'Save your rider'
            : AC.urg && t.name && t.state === 'free'
              ? 'Add a password to your account'
              : 'Create your account'
      )
    );
    if (t.guest)
      box.append(
        mkEl(
          'p',
          '',
          t.why
            ? 'Tournaments are for riders with an account, and you are riding as a guest' +
                (t.q && t.q.n ? ', ' + t.q.n : '') +
                '. Pick a rider name and a password to enter. Your level and rewards come with you. To sign up for scheduled tournaments you also link your Discord (Settings).'
            : 'You are riding as a guest' +
                (t.q && t.q.n ? ', ' + t.q.n : '') +
                '. Pick a rider name and a password to keep your level and rewards and to ride on any device. Nobody else can use your name once it is yours.'
        )
      );
    else if (AC.urg && t.name && t.state === 'free')
      box.append(
        mkEl(
          'p',
          '',
          'Your rider "' +
            t.name +
            '" has no password yet. Until it has one, anyone can type your name and take it, along with your progress. Add a password now to lock it to you. You cannot ride until this is done.'
        )
      );
    else if (t.state === 'login')
      box.append(
        mkEl(
          'p',
          '',
          'The name "' + t.name + '" already belongs to another account. Pick a different name. Your level and records stay with you.'
        )
      );
    else if (t.state === 'held')
      box.append(
        mkEl(
          'p',
          '',
          'The name "' +
            t.name +
            '" is already on the leaderboard under another rider, so it is not free. Pick a different name. Your level and records stay with you.'
        )
      );
    else if (t.state === 'bad')
      box.append(
        mkEl(
          'p',
          '',
          'The name "' + t.name + '" cannot be used for an account. Pick a different name. Your level and records stay with you.'
        )
      );
    else
      box.append(
        mkEl('p', '', 'Pick a rider name and a password. Nobody else can use your name once it is yours, and you can log in on any device.')
      );
    acField(box, 'Rider name', 'name', { ac: 'username', nm: 'username', max: 16, ro: t.fixed, enter: go });
    acField(box, 'Password (8 or more characters)', 'pw', { pw: 1, ac: 'new-password', nm: 'password', enter: go });
    acField(box, 'Type the password again', 'pw2', { pw: 1, ac: 'new-password', nm: 'password2', enter: go });
    acShow(box);
    box.append(er);
    sub(AC.urg && t.name && t.state === 'free' ? 'Protect "' + nm + '" now' : 'Create account');
    const ls = mkEl('div', 'links');
    box.append(ls);
    if (t.fixed)
      acLink(ls, 'Use a different name', () => {
        t.fixed = false;
        AC.f.name = '';
        acRender();
        acFocus();
      });
    acLink(ls, 'I already have an account', () => {
      AC.f.pw = '';
      AC.f.pw2 = '';
      acMode('login');
    });
    if (AC.cancel)
      acLink(ls, t.guest ? 'Not now' : 'Cancel', () => {
        const c = AC.cancel;
        acClose();
        c();
      });
    return;
  }
  if (AC.mode === 'login') {
    box.append(mkEl('h2', '', 'Log in'));
    box.append(
      mkEl(
        'p',
        '',
        t.state === 'login' && t.name
          ? '"' +
              t.name +
              '" already belongs to an account. If it is yours, log in. If not, pick a different name: your level and records stay with you.'
          : 'Type the rider name and password of your account.'
      )
    );
    acField(box, 'Rider name', 'name', { ac: 'username', nm: 'username', max: 16, enter: go });
    acField(box, 'Password', 'pw', { pw: 1, ac: 'current-password', nm: 'password', enter: go });
    acShow(box);
    box.append(er);
    sub('Log in');
    const ls = mkEl('div', 'links');
    box.append(ls);
    acLink(ls, 'Forgot password?', () => {
      AC.f.pw = '';
      AC.f.pw2 = '';
      acMode('forgot');
    });
    acLink(ls, t.state === 'login' ? 'Pick a different name' : 'Create a new account', () => {
      t.fixed = false;
      AC.f.name = '';
      AC.f.pw = '';
      acMode('create');
    });
    if (AC.cancel)
      acLink(ls, t.guest ? 'Not now' : 'Cancel', () => {
        const c = AC.cancel;
        acClose();
        c();
      });
    return;
  }
  box.append(mkEl('h2', '', 'Set a new password'));
  const loc = PRO.p[nmKey(nm)];
  box.append(
    mkEl(
      'p',
      '',
      'There is no email on file, so your recovery code proves the name is yours. Find it in Settings, Account, then "Back up this name", on a device where you are logged in.' +
        (loc ? ' This device has "' + loc.n + '" saved, so you can leave the code empty.' : '')
    )
  );
  acField(box, 'Rider name', 'name', { ac: 'username', nm: 'username', max: 16, enter: go });
  acField(box, 'Recovery code', 'code', { ac: 'off', enter: go });
  acField(box, 'New password (8 or more characters)', 'pw', { pw: 1, ac: 'new-password', nm: 'password', enter: go });
  acField(box, 'Type it again', 'pw2', { pw: 1, ac: 'new-password', nm: 'password2', enter: go });
  acShow(box);
  box.append(er);
  sub('Set new password');
  const ls = mkEl('div', 'links');
  box.append(ls);
  acLink(ls, 'Back to log in', () => {
    AC.f.pw = '';
    AC.f.pw2 = '';
    acMode('login');
  });
}
function acParse(raw) {
  try {
    const t = String(raw || '').trim();
    if (t.indexOf('GRK1.') !== 0) return null;
    const d = JSON.parse(b64d(t.slice(5))),
      n = clean(d && d[0]),
      k = d && d[1];
    return n && typeof k === 'string' && /^[a-z0-9]{24,32}$/.test(k) ? { n, k } : null;
  } catch (e) {
    return null;
  }
}
async function acCreate() {
  if (AC.busy) return;
  const f = AC.f,
    t = AC.t,
    name = clean(f.name || '');
  if (name.length < 2) return acErr(AC_ERR.name);
  if ((f.pw || '').length < 8) return acErr(AC_ERR.short);
  if (f.pw !== f.pw2) return acErr('The two passwords do not match.');
  const key = t.q ? t.q.key : t.key;
  AC.busy = 1;
  AC.err = '';
  acRender();
  let r = null;
  try {
    r = await GR_ACCT.call({ a: 'new', u: name, p: f.pw, k: key });
  } catch (e) {}
  if (!AC.open) return;
  AC.busy = 0;
  if (!r) return acErr(AC_ERR.down);
  if (r.j.ok) {
    acAdopt(r.j.nm || name, key, t.q);
    AC.mode = 'done';
    AC.f = {};
    AC.err = '';
    acRender();
    acFocus();
    return;
  }
  if (r.j.e === 'taken')
    return acErr(
      r.j.s === 'login'
        ? 'That name already has an account. If it is yours, press "I already have an account". Otherwise pick a different name.'
        : 'That name is already on the leaderboard under another rider. Pick a different name.'
    );
  acErr(acMsg(r));
}
async function acLogin() {
  if (AC.busy) return;
  const f = AC.f,
    name = clean(f.name || '');
  if (!name || !f.pw) return acErr('Type your rider name and password.');
  AC.busy = 1;
  AC.err = '';
  acRender();
  let r = null;
  try {
    r = await GR_ACCT.call({ a: 'login', u: name, p: f.pw });
  } catch (e) {}
  if (!AC.open) return;
  AC.busy = 0;
  if (!r) return acErr(AC_ERR.down);
  if (r.j.ok && r.j.k) {
    acAdopt(r.j.nm || name, r.j.k, null);
    acClose();
    say('Logged in as ' + (r.j.nm || name));
    return;
  }
  AC.f.pw = '';
  acErr(acMsg(r));
}
async function acForgot() {
  if (AC.busy) return;
  const f = AC.f,
    name = clean(f.name || ''),
    loc = PRO.p[nmKey(name)];
  if (!name) return acErr('Type your rider name.');
  let key = '';
  if ((f.code || '').trim()) {
    const c = acParse(f.code);
    if (!c) return acErr('That recovery code is not valid. Paste the whole code.');
    if (nmKey(c.n) !== nmKey(name)) return acErr('That recovery code is for "' + c.n + '", not "' + name + '".');
    key = c.k;
  } else if (loc) key = loc.key;
  if (!key) return acErr('Paste your recovery code to prove this name is yours.');
  if ((f.pw || '').length < 8) return acErr(AC_ERR.short);
  if (f.pw !== f.pw2) return acErr('The two passwords do not match.');
  AC.busy = 1;
  AC.err = '';
  acRender();
  let r = null,
    l = null;
  try {
    r = await GR_ACCT.call({ a: 'rst', k: key, np: f.pw });
    if (r.j.ok) l = await GR_ACCT.call({ a: 'login', u: name, p: f.pw });
  } catch (e) {}
  if (!AC.open) return;
  AC.busy = 0;
  if (!r) return acErr(AC_ERR.down);
  if (!r.j.ok) return acErr(r.s === 401 ? 'That recovery code does not belong to an account.' : acMsg(r));
  if (l && l.j.ok && l.j.k) {
    acAdopt(l.j.nm || name, l.j.k, null);
    acClose();
    say('New password set. Logged in as ' + (l.j.nm || name));
    return;
  }
  AC.f.pw = '';
  AC.f.pw2 = '';
  AC.f.code = '';
  AC.err = '';
  acMode('login');
  AC.err = 'Your new password is set. Log in with it.';
  acRender();
}
/* make the rider (name, key) the one in use and mark it protected. `from` is a local rider being protected, which may take a new name. */
function acAdopt(name, key, from) {
  const nm = clean(name),
    nk = nmKey(nm);
  proSave();
  let q = PRO.p[nk];
  if (from && from.key === key) {
    let ok = '';
    for (const k in PRO.p)
      if (PRO.p[k] === from) {
        ok = k;
        delete PRO.p[k];
      }
    acBox(ok || '_', nk || '_'); /* 2.78: the guest's challenges, items, marks and the rest go with them to the new name */
    q = PRO.p[nk] = from;
    q.n = nm;
  } else if (q) {
    q.key = key;
    q.n = nm;
  } else q = PRO.p[nk] = { n: nm, k: 0, b: 0, key, x: 0, s: 0, gf: 0, bf: 0, h: 0, d: 1, f: 1, c: 0 };
  q.a = 1;
  q.f = 1;
  AC.on = 1;
  AC.hold = 0;
  PRO.cur = '';
  useName(nm);
  proSave();
}
function acLogout() {
  proSave();
  const q = PRO.p[PRO.cur];
  if (q) delete PRO.p[PRO.cur];
  PRO.cur = '';
  const alt = Object.keys(PRO.p)
    .map(k => PRO.p[k])
    .filter(p => p.a)
    .sort((a, b) => b.x - a.x)[0];
  if (alt) {
    useName(alt.n);
  } else {
    myName = '';
    sv('gr-name', '');
    syncProf();
    /* 2.78: the new guest starts clean: nothing left from an earlier rider without a name on this device. One who earned something keeps
       it under an automatic name of their own (as acRename would have given them). */
    const old = PRO.p[''];
    if (old && acProg(old)) {
      const nm = acAutoName(),
        tk = nmKey(nm);
      old.n = nm;
      PRO.p[tk] = old;
      acBox('_', tk);
    } else acBox('_');
    delete PRO.p[''];
    proUse('');
    proSave();
    gDirty = false;
    AC.ask = 1; /* 2.66: this device now rides as a guest: offer the account screen at once */
  }
  if (window.GR_FR && FR.on) {
    FR.snap = null;
    FR.code = '';
  }
  prgShow(false);
  showSet(false);
  setTimeout(acCheck, 0);
}
/* Settings, Account (Progress before 2.58): account status, change password, log out */
function acSection(L) {
  const q = LIVE && PRO.p[PRO.cur];
  if (!q || !AC.on) return;
  L.append(mkEl('h2', 'sub', 'Password'));
  if (!q.a) {
    L.append(mkEl('p', '', '"' + q.n + '" has no password yet.'));
    L.append(
      btn(
        'Add a password',
        () => {
          prgShow(false);
          showSet(false);
          acOpen({ name: q.n, key: q.key, q, state: 'free', urg: !!q.n });
        },
        'lbtn sm go'
      )
    );
    return;
  }
  L.append(mkEl('p', '', '"' + q.n + '" is protected by a password. Nobody else can use this name.'));
  const f = { o: '', n: '', n2: '' },
    msg = mkEl('p', '');
  msg.setAttribute('aria-live', 'polite');
  for (const [k, lab, ac] of [
    ['o', 'Current password', 'current-password'],
    ['n', 'New password (8 or more characters)', 'new-password'],
    ['n2', 'Type the new password again', 'new-password']
  ]) {
    const l = mkEl('label', '', lab),
      i = mkEl('input');
    i.type = 'password';
    i.autocomplete = ac;
    i.setAttribute('aria-label', lab);
    i.placeholder = lab;
    i.addEventListener('input', () => {
      f[k] = i.value;
    });
    i.addEventListener('keydown', e => e.stopPropagation());
    i.addEventListener('keyup', e => e.stopPropagation());
    L.append(i);
  }
  let busy = 0;
  const go = async () => {
    if (busy) return;
    if (!f.o) return void (msg.textContent = 'Type your current password.');
    if (f.n.length < 8) return void (msg.textContent = AC_ERR.short);
    if (f.n !== f.n2) return void (msg.textContent = 'The two new passwords do not match.');
    busy = 1;
    msg.textContent = 'Saving...';
    let r = null;
    try {
      r = await GR_ACCT.call({ a: 'pw', u: q.n, p: f.o, np: f.n });
    } catch (e) {}
    busy = 0;
    if (!r) msg.textContent = AC_ERR.down;
    else if (r.j.ok) {
      msg.textContent = 'Password changed.';
      L.querySelectorAll('input[type=password]').forEach(i => {
        i.value = '';
      });
      f.o = f.n = f.n2 = '';
    } else msg.textContent = acMsg(r);
  };
  const row = mkEl('div', 'lrow');
  row.append(btn('Change password', go, 'lbtn sm go'));
  L.append(row, msg);
  let sure = 0;
  const lo = btn(
    'Log out of this device',
    () => {
      if (!sure) {
        sure = 1;
        lo.textContent = 'Press again to log out';
        setTimeout(() => {
          sure = 0;
          lo.textContent = 'Log out of this device';
        }, 4000);
        return;
      }
      acLogout();
    },
    'lbtn sm'
  );
  L.append(mkEl('p', '', 'Logging out removes "' + q.n + '" from this device. Log back in any time with your name and password.'), lo);
}

$('acg').addEventListener('keydown', e => e.stopPropagation());
/* 2.66: Escape is Not now (or Cancel) where the screen offers one, wherever the focus is (the text boxes keep their keys to themselves,
   so it is caught on the way down, before anything else hears it) */
addEventListener(
  'keydown',
  e => {
    if (e.key !== 'Escape' || !AC.open || !AC.cancel || (AC.mode !== 'create' && AC.mode !== 'login')) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    const c = AC.cancel;
    acClose();
    c();
  },
  true
);
$('acg').addEventListener('keyup', e => e.stopPropagation());
setInterval(() => {
  acPump();
  /* 2.66: back on the menu after a ride, a guest may be asked to save their rider */
  if (run) AC.rode = 1;
  else if (AC.rode && document.body.classList.contains('inmenu')) {
    AC.rode = 0;
    acAsk();
  }
  acGstUi();
}, 1000);
{
  const b = $('mgst');
  b.append(mkEl('b', '', 'Guest'), mkEl('span', '', 'Save your rider'));
  b.title = 'You ride as a guest. Make an account to keep your level and rewards and to ride on any device.';
  b.onclick = () => acAsk(true);
}
/* restoring a recovery code brings a rider name (and everything saved under it on the server) back on this device */
function progRestore(raw, force) {
  let d = null;
  const bad = 'That code is not valid. Paste the whole recovery code.';
  try {
    const t = String(raw || '').trim();
    if (t.indexOf('GRK1.') !== 0) return bad;
    d = JSON.parse(b64d(t.slice(5)));
  } catch (e) {
    return bad;
  }
  const n = clean(d && d[0]),
    key = d && d[1];
  if (!n || typeof key !== 'string' || !/^[a-z0-9]{24,32}$/.test(key)) return bad;
  const kk = nmKey(n),
    ex = PRO.p[kk];
  if (ex && ex.key === key) {
    useName(ex.n);
    return 'ok';
  }
  if (ex && (ex.k > 0 || ex.b > 0 || ex.x > 0) && !force) return 'confirm:' + n;
  proSave();
  PRO.p[kk] = { n, k: 0, b: 0, key, x: 0, s: 0, h: 0, d: 1, f: 1, c: 0 };
  PRO.cur = '';
  useName(n);
  return 'ok';
}
/* ===== 2.58: the Account part of Settings (it was at the bottom of Progress): rider names on this device, the Discord link, the password,
   and the recovery code to back up and restore a name ===== */
function acctSet(L) {
  if (!LIVE || !window.GR_LB) return;
  const A = mkEl('div', 'acct');
  A.id = 'stac';
  A.append(mkEl('h2', 'sub', 'Account'));
  acctBody(A);
  L.append(A);
}
function acctBody(L) {
  L.append(
    mkEl('h2', 'sub', 'Your rider names'),
    mkEl(
      'p',
      '',
      'Each rider name is its own account on this device, with its own level, unlocks, friends and leaderboard record. Change your name on the main menu to switch.'
    )
  );
  Object.keys(PRO.p)
    .map(k => PRO.p[k])
    .sort((a, b) => b.x - a.x)
    .forEach(q => {
      const cur = nmKey(q.n) === PRO.cur,
        d = mkEl('div', 'row' + (cur ? ' me' : '')),
        a = mkEl('span', '', q.n + (cur ? ' (in use)' : ''));
      a.style.flex = '1';
      a.prepend(lvBadge(cur ? PROG.lv : lvOf(q.x)));
      d.append(a, mkEl('span', '', (cur ? gKills : q.k) + ' derezzes'));
      if (!cur)
        d.append(
          btn(
            'Use',
            () => {
              useName(q.n);
              prgRender();
            },
            'lbtn sm'
          )
        );
      L.append(d);
    });
  dlSection(L);
  acSection(L);
  L.append(
    mkEl('h2', 'sub', 'Back up this name'),
    mkEl(
      'p',
      '',
      'Progress is kept in this browser and on the game server. If you clear your browser data or play on another device, this recovery code brings the name back with its level and records. Keep it private: whoever has it can use this name.'
    )
  );
  const rc = recCode(),
    r1 = mkEl('div', 'lrow'),
    ri = mkEl('input');
  ri.readOnly = true;
  ri.value = rc;
  ri.setAttribute('aria-label', 'Recovery code for this name');
  ri.onfocus = () => ri.select();
  ri.addEventListener('keydown', e => e.stopPropagation());
  ri.addEventListener('keyup', e => e.stopPropagation());
  const cb = btn(
    'Copy',
    () => {
      try {
        navigator.clipboard.writeText(rc);
      } catch (e) {
        try {
          ri.select();
          document.execCommand('copy');
        } catch (x) {}
      }
      cb.textContent = 'Copied';
      setTimeout(() => {
        cb.textContent = 'Copy';
      }, 1500);
    },
    'lbtn sm'
  );
  r1.append(ri, cb);
  L.append(r1);
  L.append(mkEl('h2', 'sub', 'Restore a name'));
  const r2 = mkEl('div', 'lrow'),
    inp = mkEl('input'),
    msg = mkEl('p', '');
  inp.placeholder = 'Paste a recovery code';
  inp.setAttribute('aria-label', 'Recovery code to restore');
  inp.autocomplete = 'off';
  inp.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Enter') go();
  });
  inp.addEventListener('keyup', e => e.stopPropagation());
  msg.setAttribute('aria-live', 'polite');
  let force = false;
  const go = () => {
    const r = progRestore(inp.value, force);
    if (r === 'ok') {
      msg.textContent = 'Restored. Your level and records are loading.';
      setTimeout(acRefresh, 600);
    } else if (r.indexOf('confirm:') === 0) {
      force = true;
      msg.textContent = 'This device already has a "' + r.slice(8) + '" with progress. Press Restore again to replace it.';
    } else {
      force = false;
      msg.textContent = r;
    }
  };
  r2.append(inp, btn('Restore', go, 'lbtn sm go'));
  L.append(r2, msg);
}
/* redraw whichever panel shows the account parts */
function acRefresh() {
  if ($('stg').style.display === 'block') renderSet();
  prgRender();
}
/* open Settings at the Account part (or, with dl, at its Discord link) */
function acctGo(dl) {
  prgShow(false);
  showSet(true);
  setTimeout(() => {
    const h = dl ? [...document.querySelectorAll('#stg h2')].find(x => /Discord role/.test(x.textContent)) : $('stac');
    if (h) h.scrollIntoView({ block: 'start' });
  }, 60);
}
function prgRender() {
  const L = $('prg');
  if (L.style.display !== 'block') return;
  const top = L.scrollTop;
  L.textContent = '';
  const i = lvInfo(PROG.xp);
  const tb = mkEl('div', 'lrow tl');
  [
    ['prog', 'Record'],
    ['ch', 'Challenges' + (chReady() ? ' ' + chReady() : '')],
    ['win', 'Winnings' + (wngOpen() ? ' ' + wngOpen() : '')]
  ].forEach(([k, n]) => {
    const b = btn(
      n,
      () => {
        PTAB = k;
        prgRender();
      },
      'lbtn sm' + (PTAB === k ? ' go' : '')
    );
    b.setAttribute('aria-pressed', PTAB === k);
    tb.append(b);
  });
  L.append(tb);
  if (PTAB === 'ch') {
    chRender(L);
    const x = mkEl('button', 'lbtn go', 'Close');
    x.type = 'button';
    x.style.marginTop = '14px';
    x.onclick = () => prgShow(false);
    L.append(x);
    L.scrollTop = top;
    return;
  }
  if (PTAB === 'win') {
    wngBody(L);
    const x = mkEl('button', 'lbtn go', 'Close');
    x.type = 'button';
    x.style.marginTop = '14px';
    x.onclick = () => prgShow(false);
    L.append(x);
    L.scrollTop = top;
    return;
  }
  recRender(L); /* 2.59: the Combat Record (js/38-record.js) */
  if (LIVE && window.GR_LB) {
    const ac = mkEl('div', 'pacc');
    ac.append(
      mkEl('span', '', 'Rider names, your backup code, your password and the Discord link are in Settings, under Account.'),
      btn('Open Account', () => acctGo(), 'lbtn sm')
    );
    L.append(ac);
  }
  const x = mkEl('button', 'lbtn go', 'Close');
  x.type = 'button';
  x.style.marginTop = '14px';
  x.onclick = () => prgShow(false);
  L.append(x);
  progUI();
  L.scrollTop = top;
}

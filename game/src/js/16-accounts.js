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
  if (r.j.s === 'mine') {
    q.a = 1;
    proSave();
    return;
  }
  const fresh = !q.n || (acAuto(q.n) && !acProg(q)); /* a visitor who never picked a name and has not ridden: nothing to protect yet */
  acOpen({ name: fresh ? '' : q.n, key: q.key, q, state: fresh ? 'free' : r.j.s, urg: !fresh });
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
  acOpen({ name: clean(name), key, q: tq || null, state: r.j.s, urg: !!(tq && acProg(tq)) }, () => acRevert());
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
  AC.mode = t.state === 'login' ? 'login' : 'create';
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
        acClose();
        say('Welcome, ' + PRO.p[PRO.cur].n);
      },
      'lbtn go'
    );
    box.append(d);
    return;
  }
  if (AC.mode === 'create') {
    box.append(mkEl('h2', '', AC.urg && t.name && t.state === 'free' ? 'Add a password to your account' : 'Create your account'));
    if (AC.urg && t.name && t.state === 'free')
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
      acLink(ls, 'Cancel', () => {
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
      acLink(ls, 'Cancel', () => {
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
      'There is no email on file, so your recovery code proves the name is yours. Find it under Progress, then "Back up this name", on a device where you are logged in.' +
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
    for (const k in PRO.p) if (PRO.p[k] === from) delete PRO.p[k];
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
    proUse('');
    proSave();
    gDirty = false;
  }
  if (window.GR_FR && FR.on) {
    FR.snap = null;
    FR.code = '';
  }
  prgShow(false);
  setTimeout(acCheck, 0);
}
/* Progress screen: account status, change password, log out */
function acSection(L) {
  const q = LIVE && PRO.p[PRO.cur];
  if (!q || !AC.on) return;
  L.append(mkEl('h2', 'sub', 'Account'));
  if (!q.a) {
    L.append(mkEl('p', '', '"' + q.n + '" has no password yet.'));
    L.append(
      btn(
        'Add a password',
        () => {
          prgShow(false);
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
$('acg').addEventListener('keyup', e => e.stopPropagation());
setInterval(acPump, 1000);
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
function prgRender() {
  const L = $('prg');
  if (L.style.display !== 'block') return;
  const top = L.scrollTop;
  L.textContent = '';
  const i = lvInfo(PROG.xp);
  const tb = mkEl('div', 'lrow tl');
  [
    ['prog', 'Progress'],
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
  L.append(mkEl('h2', '', 'Progress' + (LIVE && (gDisp || myName) ? ' - ' + (gDisp || myName) : '')));
  const t = mkEl('div', 'prgt');
  t.append(mkEl('b', '', 'Level ' + PROG.lv), mkEl('span', '', lvRank(PROG.lv)));
  L.append(t);
  {
    const nl = nwList();
    if (nl.length) {
      NWS = true;
      const d = mkEl('div', 'nwbox');
      d.append(
        mkEl('b', '', nl.length === 1 ? 'New reward' : 'New rewards'),
        mkEl('span', '', nl.join(', ')),
        mkEl('small', '', 'Marked NEW below. Pick one to equip it.')
      );
      L.append(d);
    }
  }
  const bar = mkEl('div', 'xpbar'),
    f = mkEl('i');
  f.id = 'prgf';
  bar.append(f);
  L.append(bar);
  const xt = mkEl('p', '');
  xt.id = 'prgx';
  xt.style.marginTop = '6px';
  L.append(xt);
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
      L.append(mkEl('h2', 'sub', 'Coming up'), w);
    }
  }
  {
    L.append(
      mkEl('h2', 'sub', 'Exclusive rewards'),
      mkEl('p', '', 'You cannot level into these. Earn them by doing something, and show them off: everyone in the match sees them.')
    );
    {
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
    }
    EXR.forEach(([k, n, how]) => {
      if (EX_RETIRED.has(k) && !exHas(k)) return; /* seasons are over (2.39.1) */
      const on = exHas(k),
        d = mkEl('div', 'rw ex' + (on ? ' on' : '') + (on && exRewards(k).some(nwHas) ? ' nwr' : ''));
      d.append(
        mkEl('b', '', (on ? '\u2605 ' : '\u2606 ') + n),
        mkEl(
          'span',
          '',
          exRewards(k).join(', ') + (on ? '  -  earned' : '  -  ' + how + (CLN[k] ? ' (' + Math.min(CWN, CLN[k]) + '/' + CLN[k] + ')' : ''))
        )
      );
      L.append(d);
    });
  }
  const tk = tix(PROG.lv);
  L.append(
    mkEl(
      'p',
      '',
      tk >= 0
        ? TIER[tk][1] + ' tier: ' + TIERFX[tk] + '. Rider effects can be switched off in Settings.'
        : 'Tier effects start at level ' +
            TIER[0][0] +
            ': a glow around your rider that gets stronger with every tier, up to God Tier at level 100.'
    )
  );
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
        ' more. Staying alive earns about +20 a minute for the first 5 minutes of a ride. Win a round +' +
        XPV.round +
        '. Win a duel against Claude +' +
        XPV.duel +
        '. Win a tournament for 3x to 5x a round win (more riders, more XP), and every rider who moves on to the next match gets 2x to 3x.' +
        (dxpOn() ? ' Double XP week doubles all of it until the end of December 21.' : '')
    )
  );
  L.append(mkEl('h2', 'sub', 'Trail style'));
  const ts = mkEl('div', 'lrow');
  STY.forEach(([n, l, ex], k) => {
    const ok = okL(l, ex),
      b = btn(
        ok ? n : n + (ex ? ' (Exclusive)' : ' (Lv ' + l + ')'),
        () => {
          PROG.sty = k;
          setSty(P, k);
          prgRender();
        },
        'lbtn sm' + (PROG.sty === k ? ' go' : '') + (ok && nwHas(n + ' trail') ? ' nwb' : '')
      );
    b.disabled = !ok;
    b.setAttribute('aria-pressed', PROG.sty === k);
    ts.append(b);
  });
  L.append(ts);
  L.append(
    mkEl('h2', 'sub', 'Bike glow'),
    mkEl(
      'p',
      '',
      'Glows and sparks around your rider that everyone in the match can see. They unlock as you level up. Rider effects in Settings turns them off.'
    )
  );
  const gr = mkEl('div', 'lrow');
  GLOW.forEach(([n, l, , ex], k) => {
    const ok = okL(l, ex),
      b = btn(
        ok ? n : n + (ex ? ' (Exclusive)' : ' (Lv ' + l + ')'),
        () => {
          PROG.gfx = k;
          prgRender();
        },
        'lbtn sm' + (PROG.gfx === k ? ' go' : '') + (ok && nwHas(n + ' glow') ? ' nwb' : '')
      );
    b.disabled = !ok;
    b.setAttribute('aria-pressed', PROG.gfx === k);
    gr.append(b);
  });
  L.append(gr, mkEl('p', 'nx', GLOW[PROG.gfx][2]));
  L.append(mkEl('h2', 'sub', 'Derez burst'), mkEl('p', '', 'How your rider blows up when you derez.'));
  const br = mkEl('div', 'lrow');
  DBR.forEach(([n, l, , ex], k) => {
    const ok = okL(l, ex),
      b = btn(
        ok ? n : n + (ex ? ' (Exclusive)' : ' (Lv ' + l + ')'),
        () => {
          PROG.bfx = k;
          prgRender();
          burst(P.p, myCol, tix(PROG.lv), k);
        },
        'lbtn sm' + (PROG.bfx === k ? ' go' : '') + (ok && nwHas(n + ' derez burst') ? ' nwb' : '')
      );
    b.disabled = !ok;
    b.setAttribute('aria-pressed', PROG.bfx === k);
    br.append(b);
  });
  L.append(br, mkEl('p', 'nx', DBR[PROG.bfx][2]));
  L.append(
    mkEl('h2', 'sub', 'Your rider color'),
    mkEl(
      'p',
      '',
      'Other riders see this color. Starter colors are free; the rest unlock as you level up. Locked colors show the level they unlock at.'
    )
  );
  const sw = mkEl('div', 'sws');
  BASEPAL.concat(
    XCOL.slice()
      .sort((a, b) => a[0] - b[0])
      .map(x => x[1])
  ).forEach(c => {
    const x = XCOL.find(y => y[1] === c),
      bn = BASEN[BASEPAL.indexOf(c)],
      ok = colOK(c),
      b = document.createElement('button');
    b.type = 'button';
    b.style.background = hx(c);
    b.setAttribute('aria-label', (x ? x[2] + ' ' : bn + ' ') + hx(c) + (ok ? '' : x[3] ? ', exclusive' : ', unlocks at level ' + x[0]));
    b.title = x ? x[2] + (ok ? '' : x[3] ? ', exclusive' : ', level ' + x[0]) : bn + ' (starter)';
    if (!ok) {
      b.classList.add('lk');
      b.textContent = x[3] ? '\u2605' : x[0];
    } else {
      b.onclick = () => {
        setCol(c);
        prgRender();
      };
      if (c === myCol) b.classList.add('on');
      if (x && nwHas(x[2] + ' color')) b.classList.add('nwc');
    }
    sw.append(b);
  });
  L.append(sw);
  L.append(mkEl('h2', 'sub', 'All rewards'));
  rewardMap().forEach(([l, r]) => {
    const d = mkEl('div', 'rw' + (PROG.lv >= l ? ' on' : '') + (r.some(nwHas) ? ' nwr' : ''));
    d.append(mkEl('b', '', 'Lv ' + l), mkEl('span', '', r.join(', ')));
    L.append(d);
  });
  if (LIVE && window.GR_LB) {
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
        setTimeout(prgRender, 600);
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
  const x = mkEl('button', 'lbtn go', 'Close');
  x.type = 'button';
  x.style.marginTop = '14px';
  x.onclick = () => prgShow(false);
  L.append(x);
  progUI();
  L.scrollTop = top;
}

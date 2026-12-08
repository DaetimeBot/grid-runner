/* ===== feedback (2.40): a one-tap question after a round, and a Report a bug form, both sent to /bugs (src/bugs.js) =====
   After a Public Arena round or a duel against Claude, now and then the end-of-round screen asks "How did that ride feel?" with
   Smooth, Laggy and Buggy. One tap sends the answer together with details the game already knows: version, phone or computer,
   browser, graphics setting, what was being played, how many riders, and how that ride ran (frames per second, slow frames, ping),
   plus any error on this page. Laggy or Buggy then offers a short box to say what happened (optional).
   It asks at most once a day, only after 3 minutes of riding on this page, never in a tournament, and "Don't ask again" stops it.
   Report a bug (pause menu and main menu) sends the same details with a type and a description. Never the rider's name, friend
   code or account. Live site only. */
const FB_ASK_GAP = 20 * 3600000,
  FB_ASK_AFTER = +window.GR_FB_AFTER || 180000 /* ms of riding first; tests set it short */,
  FB_MAX = 6;
const FB_TYPES = [
  ['game', 'Gameplay'],
  ['lag', 'Lag or slow'],
  ['look', 'Looks wrong'],
  ['acct', 'Account or progress'],
  ['other', 'Other']
];
const FB = { sent: 0 };
/* what the game knows about this device and this ride */
function fbCtx() {
  let env = { b: '', errs: [] };
  try {
    if (window.GR_ENV) env = window.GR_ENV();
  } catch (e) {}
  return {
    v: VER,
    d: IS_MOBILE ? 'phone' : 'computer',
    b: env.b || '',
    q: GFX.q,
    k: perfKind(),
    n: remotes.size + 1,
    ...perfRide(),
    e: (env.errs || []).slice(-3)
  };
}
function fbSend(o) {
  if (!LIVE || FB.sent >= FB_MAX) return false;
  FB.sent++;
  try {
    fetch('/bugs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...fbCtx(), ...o }),
      keepalive: true
    }).catch(() => {});
  } catch (e) {}
  return true;
}
/* the after-round question: shown on the end-of-round screen (#wb) when it is due */
function fbDue() {
  if (!LIVE || ld('gr-fbno') === '1') return false;
  try {
    if (tnOn()) return false;
  } catch (e) {}
  return PERF.total >= FB_ASK_AFTER && Date.now() - (+ld('gr-fbt') || 0) >= FB_ASK_GAP;
}
function fbAsk() {
  if (!fbDue()) return;
  sv('gr-fbt', String(Date.now())); /* asked: not again for a day, even if it goes unanswered */
  const w = mkEl('div', 'fbq');
  w.setAttribute('role', 'group');
  w.setAttribute('aria-label', 'How did that ride feel?');
  const q = mkEl('p', 'fbqt', 'How did that ride feel?'),
    row = mkEl('div', 'fbqb');
  const ans = (r, label) =>
    btn(
      label,
      () => {
        fbSend({ t: 'r', r });
        row.remove();
        no.remove();
        q.textContent = r === 'smooth' ? 'Thanks, glad to hear it.' : 'Thanks. That helps us find it.';
        if (r !== 'smooth') w.append(btn('Tell us what happened', () => fbForm(r === 'laggy' ? 'lag' : 'game', r), 'lbtn sm'));
      },
      'lbtn sm fb-' + r
    );
  row.append(ans('smooth', 'Smooth'), ans('laggy', 'Laggy'), ans('buggy', 'Buggy'));
  const no = btn(
    "Don't ask again",
    () => {
      sv('gr-fbno', '1');
      w.remove();
    },
    'fbno'
  );
  w.append(q, row, no);
  $('wb').append(w);
}
/* the Report a bug form. type: one of FB_TYPES; r: the after-round answer it follows, if any */
function fbForm(type, r) {
  let f = $('fbk');
  if (f) f.remove();
  f = mkEl('div', 'ui');
  f.id = 'fbk';
  const c = mkEl('div', 'fbc');
  c.setAttribute('role', 'dialog');
  c.setAttribute('aria-modal', 'true');
  c.setAttribute('aria-labelledby', 'fbh');
  const h = mkEl('h2', '', 'Report a bug');
  h.id = 'fbh';
  const sel = document.createElement('select');
  sel.id = 'fbty';
  sel.setAttribute('aria-label', 'What kind of problem');
  FB_TYPES.forEach(([k, n]) => {
    const o = document.createElement('option');
    o.value = k;
    o.textContent = n;
    if (k === type) o.selected = true;
    sel.append(o);
  });
  const ta = document.createElement('textarea');
  ta.id = 'fbtx';
  ta.maxLength = 500;
  ta.rows = 4;
  ta.placeholder = 'What happened? What were you doing just before?';
  ta.setAttribute('aria-label', 'What happened');
  const note = mkEl(
    'p',
    'fbn',
    'Sent with it: the game version, phone or computer, browser, graphics setting, and how smoothly your last ride ran. Not your name.'
  );
  const msg = mkEl('p', 'fbm');
  msg.setAttribute('role', 'status');
  const close = () => f.remove();
  const send = btn(
    'Send',
    () => {
      const m = ta.value.trim();
      if (m.length < 3) {
        msg.textContent = 'Please write a few words about what happened.';
        ta.focus();
        return;
      }
      if (!fbSend({ t: 'b', c: sel.value, m, r: r || '' })) {
        msg.textContent = 'Thanks, but that is enough reports from this page for now.';
        return;
      }
      c.textContent = '';
      c.append(
        mkEl('h2', '', 'Thank you'),
        mkEl('p', '', 'Your report is in. It helps make the game better.'),
        btn('Close', close, 'lbtn go')
      );
      try {
        c.querySelector('.go').focus({ preventScroll: true });
      } catch (e) {}
    },
    'lbtn go'
  );
  const row = mkEl('div', 'fbr');
  row.append(send, btn('Cancel', close, 'lbtn'));
  c.append(h, sel, ta, msg, note, row);
  f.append(c);
  /* typing here must not steer the bike or open other panels; Esc closes the form */
  ['keydown', 'keyup'].forEach(n =>
    f.addEventListener(n, e => {
      e.stopPropagation();
      if (n === 'keydown' && e.key === 'Escape') close();
    })
  );
  f.addEventListener('click', e => {
    if (e.target === f) close();
  });
  document.body.append(f);
  try {
    ta.focus({ preventScroll: true });
  } catch (e) {}
}
/* the main menu's Report a bug button, under the profile card */
if (LIVE) {
  const b = btn('Report a bug', () => fbForm('game'), 'fbmb');
  b.id = 'fbmb';
  const ft = $('mfoot');
  if (ft) ft.parentNode.insertBefore(b, ft);
}

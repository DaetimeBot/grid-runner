/* settings panel */
function applyGfx() {
  R.setPixelRatio(prFor());
  rs();
  blApply();
  fpsEl.style.display = GFX.fps ? 'block' : 'none';
  if (!GFX.fps) fpsEl.textContent = '';
}
function rangeRow(l, aria, min, max, step, val, fmt, fn, done) {
  const d = mkEl('div', 'sr'),
    v = mkEl('span', 'sv', fmt(val)),
    i = document.createElement('input');
  i.type = 'range';
  i.min = min;
  i.max = max;
  i.step = step;
  i.value = val;
  i.setAttribute('aria-label', aria);
  i.oninput = () => {
    v.textContent = fmt(+i.value);
    fn(+i.value);
  };
  if (done) i.onchange = done;
  const w = mkEl('div', 'fv');
  w.append(i, v);
  d.append(mkEl('span', 'sl', l), w);
  return d;
}
function fovRow() {
  return rangeRow(
    'FOV',
    'Field of view in degrees',
    80,
    120,
    5,
    SET.fov,
    v => v + '\u00b0',
    v => {
      SET.fov = v;
      sv('gr-set', JSON.stringify(SET));
    }
  );
}
function volRow() {
  return rangeRow(
    'Volume',
    'Sound volume in percent',
    0,
    100,
    5,
    SNS.vol,
    v => v + '%',
    v => SND.set('vol', v),
    () => SND.play('ding')
  );
}
const MUTE_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" stroke="none"/><g class="mw"><path d="M15.5 9a4 4 0 0 1 0 6"/><path d="M18 6.5a8 8 0 0 1 0 11"/></g><g class="mx"><path d="M16 9.5l5 5M21 9.5l-5 5"/></g></svg>';
function syncMute() {
  const m = !!SNS.mute,
    k = !IS_MOBILE && KB.MU ? KB.MU.find(Boolean) : '',
    t = (m ? 'Unmute' : 'Mute') + (k ? ' (' + kLabel(k) + ')' : '');
  document.querySelectorAll('.mutbtn').forEach(b => {
    b.classList.toggle('muted', m);
    b.title = t;
    b.setAttribute('aria-label', m ? 'Unmute sound' : 'Mute sound');
  });
}
function toggleMute() {
  SND.mute(!SNS.mute);
  if ($('stg').style.display === 'block') renderSet();
}
document.querySelectorAll('.mutbtn').forEach(b => {
  b.type = 'button';
  b.innerHTML = MUTE_SVG;
  b.addEventListener('click', toggleMute);
});
syncMute();
/* Fullscreen (2.71.9): on a computer a round button beside the sound button on the main menu, and the Fullscreen row in Settings
   (phones had the row already). In Chrome and Edge Esc stays the pause key in fullscreen (keyboard lock) and holding Esc leaves it, as
   the browser says; there a short press closes the pause menu when let go, so a hold leaves it open. Where Esc leaves fullscreen at
   once (Firefox, Safari), leaving it while riding opens the pause menu, as Esc would. */
const FS_OK = (() => {
  try {
    const d = document,
      e = d.documentElement;
    return !!((d.fullscreenEnabled && e.requestFullscreen) || (d.webkitFullscreenEnabled && e.webkitRequestFullscreen));
  } catch (x) {
    return false;
  }
})();
const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement || null;
let fsWas = !!fsEl(),
  fsMine = false /* the game is leaving fullscreen itself (a button), so it was not Esc */,
  fsLk = false /* the browser agreed to pass Esc to the game in fullscreen (keyboard lock) */,
  fsEscT = 0; /* when an Esc that is to close the pause menu went down (it does on keyup, after a short press) */
const FS_TAP = 800; /* ms: a longer press is a hold, to leave fullscreen (the browser counts about 1.5 s) */
function fsSet(on) {
  const d = document,
    e = d.documentElement;
  try {
    if (on) {
      if (fsEl()) return;
      const p = e.requestFullscreen ? e.requestFullscreen({ navigationUI: 'hide' }) : e.webkitRequestFullscreen();
      if (p && p.then) p.then(fsLock, fsNo);
    } else if (fsEl()) {
      fsMine = true;
      const p = d.exitFullscreen ? d.exitFullscreen() : d.webkitExitFullscreen();
      if (p && p.catch)
        p.catch(() => {
          fsMine = false;
        });
    }
  } catch (x) {
    fsMine = false;
    if (on) fsNo();
  }
}
/* Chrome and Edge: Esc comes to the game in fullscreen, so it still pauses */
function fsLock() {
  if (IS_MOBILE) return;
  try {
    const k = navigator.keyboard;
    if (k && k.lock)
      k.lock(['Escape']).then(
        () => {
          fsLk = !!fsEl();
        },
        () => {}
      );
  } catch (x) {}
}
/* the browser said no: a controller's press does not count as the player's own click, and some pages in frames may not */
function fsNo() {
  banner('The browser did not allow fullscreen' + (IS_MOBILE ? '.' : '. F11 works too.'), 3500);
}
function fsChange() {
  const on = !!fsEl(),
    mine = fsMine;
  if (on === fsWas) return;
  fsWas = on;
  fsMine = false;
  if (!on) {
    fsLk = false;
    fsEscT = 0;
    try {
      const k = navigator.keyboard;
      if (k && k.unlock) k.unlock();
    } catch (x) {}
    if (!mine && !IS_MOBILE && run && !menuOpen) openMenu();
  }
  fsShow();
}
function fsShow() {
  const on = !!fsEl(),
    b = $('fsm'),
    t = on ? 'Leave fullscreen' : 'Fullscreen';
  b.classList.toggle('on', on);
  b.title = t;
  b.setAttribute('aria-label', t);
  /* Settings' Fullscreen row, changed where it is: redrawing the panel would cut short a slider being dragged or a box being typed in */
  const g = document.querySelector('#stg [aria-label="Fullscreen"]');
  if (g)
    for (const x of g.children) {
      const p = (x.textContent === 'On') === on;
      x.classList.toggle('on', p);
      x.setAttribute('aria-pressed', p);
    }
}
document.addEventListener('onfullscreenchange' in document ? 'fullscreenchange' : 'webkitfullscreenchange', fsChange);
/* Safari before 16.4 says no only with an event */
if (!('onfullscreenchange' in document)) document.addEventListener('webkitfullscreenerror', fsNo);
/* any other key during that short press ends it at once (a turn or boost straight after Esc to resume): the menu closes first, so the
   key counts. A capture listener, so it runs before the riding keys' listener (which ignores keys while the menu is open) */
addEventListener(
  'keydown',
  e => {
    if (!fsEscT || e.code === 'Escape' || e.timeStamp - fsEscT >= FS_TAP) return;
    fsEscT = 0;
    if (menuOpen && run && fsEl()) closeMenu();
  },
  true
);
/* Chrome and Edge in fullscreen: a short press of Esc closes the pause menu when let go; a hold (to leave fullscreen) leaves it open */
addEventListener('keyup', e => {
  if (e.code !== 'Escape' || !fsEscT) return;
  const t = fsEscT;
  fsEscT = 0;
  if (e.timeStamp - t < FS_TAP && menuOpen && run && fsEl()) closeMenu();
});
{
  const b = $('fsm');
  b.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><g class="fi"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/></g><g class="fo"><path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5"/></g></svg>';
  b.onclick = () => fsSet(!fsEl());
  b.hidden = !FS_OK; /* 2.71.11: phones and tablets too, where the browser allows it (Android; not iPhone, whose browser does not) */
  $('ov').classList.toggle('fsb', !b.hidden); /* the menu's footer makes room for it (menus.css) */
  fsShow();
}
function sndPut(k, v) {
  kCap = null;
  SND.set(k, v);
  if (k === 'sfx' && v) SND.play('ding');
  if (k === 'ann' && v) SND.say('Double kill');
  renderSet();
}
function applyLb() {
  document.body.classList.toggle('lb2', !!SET.lb);
}
/* 2.71: Auto (SET.mms 4), the PC default: a fifth of the window's height, at least 150 px and at most 300 (and at most 36% of the width) */
const MMAUTO = 'min(max(150px, 20vh), 300px, 36vw)';
const MMS = [150, 210, 280, 360],
  MMR = [110, 170, 260, 400];
function mmFit() {
  const m = $('mm'),
    w = m.clientWidth,
    px = Math.max(300, Math.min(900, Math.round(w * (window.devicePixelRatio || 1))));
  if (m.width !== px) {
    m.width = px;
    m.height = px;
  }
  mmK = px / 300;
  /* 2.71: on a small map the markers (riders, boxes, your arrow) are drawn bigger so they stay easy to see: normal from 180 px up,
     up to 1.4 times on the smallest (phones) */
  if (w) mmM = Math.max(1, Math.min(1.4, 180 / w));
}
function applyMm() {
  const m = $('mm'),
    b = document.body,
    pc = !IS_MOBILE && !!SET.mm,
    auto = pc && SET.mms === 4,
    sz = pc && !auto ? MMS[SET.mms] : 150;
  m.style.display = run && SET.mm ? 'block' : 'none';
  m.classList.toggle('clear', SET.mm === 2);
  b.classList.toggle('mmoff', !SET.mm);
  b.classList.toggle('mmsz', auto || sz > 150);
  if (auto) b.style.setProperty('--mms', MMAUTO);
  else if (sz > 150) b.style.setProperty('--mms', 'min(' + sz + 'px,40vh,36vw)');
  b.classList.toggle('mmr', pc && SET.mmp === 1);
  RNG = pc ? MMR[SET.mmz] : 170;
  MK = 150 / RNG;
  mmFit();
}
addEventListener('resize', () => {
  if (run && SET.mm) mmFit();
});
function kApply() {
  kHow();
  kLabels();
  syncMute();
}
function kbRow(a) {
  const d = mkEl('div', 'sr kb'),
    w = mkEl('div', 'kbs');
  d.append(mkEl('span', 'sl', KNAME[a]));
  w.setAttribute('role', 'group');
  w.setAttribute('aria-label', KNAME[a] + ' keys');
  KB[a].forEach((c, i) => {
    const on = kCap && kCap.a === a && kCap.i === i,
      b = mkEl('button', 'kcap' + (on ? ' on' : ''), on ? 'Press a key' : kLabel(c));
    b.type = 'button';
    b.setAttribute('aria-label', KNAME[a] + ' key ' + (i + 1) + ': ' + (c ? kLabel(c) : 'not set') + '. Press Enter, then the new key');
    b.onclick = () => {
      kCap = on ? null : { a, i };
      kMsg = '';
      renderSet();
    };
    w.append(b);
  });
  d.append(w);
  return d;
}
function kAssign(code) {
  const { a, i } = kCap;
  kCap = null;
  kMsg = '';
  if (code !== '') {
    for (const o in KB)
      KB[o] = KB[o].map((c, j) => {
        if (c === code && !(o === a && j === i)) {
          if (o !== a) kMsg = 'Moved from ' + KNAME[o];
          return '';
        }
        return c;
      });
  }
  KB[a][i] = code;
  mapKeys();
  sv('gr-keys', JSON.stringify(KB));
  kApply();
  const empty = Object.keys(KB).filter(o => !KB[o].some(Boolean));
  if (empty.length) kMsg = KNAME[empty[0]] + ' has no key set';
  renderSet();
}
addEventListener(
  'keydown',
  e => {
    if (!kCap) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.repeat || e.metaKey) return;
    if (e.code === 'Escape') {
      kCap = null;
      kMsg = '';
      renderSet();
      return;
    }
    if (e.code === 'Backspace' || e.code === 'Delete') {
      kAssign('');
      return;
    }
    const c = nk(e.code);
    if (!KOK(c)) {
      kMsg = 'That key cannot be used';
      renderSet();
      return;
    }
    kAssign(c);
  },
  true
);
addEventListener(
  'keyup',
  e => {
    if (kCap) {
      e.preventDefault();
      e.stopPropagation();
    }
  },
  true
);
/* proximity voice chat (standalone build only): mic button, who is talking, and the Settings section */
let micTalkT = 0;
/* 2.66.6: the mic starts muted. For a rider who has never opened it, a small box by the mic button says it can be turned on: at the start
   of the first ride of a visit, on at most 3 visits, for 7 seconds. Its x closes it for good, and so does opening the mic. While it is up it
   moves the list of who is talking, the ride tip, messages and the scores below itself. */
let vInfoT = 0;
const VXC = ['vox', 'hint', 'pk', 'sc']; /* what the box keeps clear of itself */
function vInfo(s) {
  const x = $('vinfo'),
    tn = performance.now(),
    want = s === 'muted' && !VC.cfg.lc && !paused;
  if (want && !vInfoT) {
    const n = +ld('gr-vinfo') || 0;
    vInfoT = n >= 3 || ld('gr-vinfo-x') ? -1 : tn + 7000;
    if (vInfoT > 0) {
      sv('gr-vinfo', String(n + 1));
      const k = (KB.MC || []).find(Boolean),
        p = x.firstChild;
      p.textContent = '';
      p.append(mkEl('b', '', 'Your mic is off'));
      if (IS_MOBILE) p.append('Tap the mic button to turn it on and talk to riders near you.');
      else {
        if (k) p.append('Press ', mkEl('kbd', '', kLabel(k)), ' or click ');
        else p.append('Click ');
        p.append('Mic muted to turn it on and talk to riders near you.');
      }
    }
  }
  const r = $('micb').getBoundingClientRect(),
    show = want && vInfoT > 0 && tn < vInfoT && r.width > 0;
  if (x.hidden === show) {
    x.hidden = !show;
    if (!show) for (const id of VXC) $(id).style.top = '';
  }
  if (!show) return;
  const W = document.documentElement.clientWidth,
    dn = r.left + r.width / 2 > W / 2;
  x.classList.toggle('dn', dn);
  x.classList.toggle('rt', !dn);
  if (dn) {
    /* clear of the phone Menu button at top left */
    const h = $('hbt').getBoundingClientRect();
    x.style.maxWidth = Math.min(250, Math.round(r.right - (h.width ? h.right + 10 : 12))) + 'px';
    x.style.left = 'auto';
    x.style.right = Math.round(W - r.right) + 'px';
    x.style.top = Math.round(r.bottom + 10) + 'px';
    x.style.setProperty('--ax', Math.round(r.width / 2 - 6) + 'px');
  } else {
    x.style.right = 'auto';
    x.style.left = Math.round(r.right + 12) + 'px';
    x.style.top = Math.round(r.top + r.height / 2) + 'px';
  }
  const q = x.getBoundingClientRect();
  for (const id of VXC) {
    const e = $(id);
    e.style.top = '';
    const o = e.getBoundingClientRect();
    if (o.width && o.left < q.right && o.right > q.left && o.top < q.bottom + 6 && o.bottom > q.top)
      e.style.top = Math.round(q.bottom + 8) + 'px';
  }
}
function micBtn() {
  if (!VC) return;
  const b = $('micb'),
    on = !!VC.cfg.on && run && !duel;
  if (!on) {
    if (b.style.display !== 'none') b.style.display = 'none';
    vInfo('');
    return;
  }
  const s = VC.micState(),
    tn = performance.now(),
    lv = s === 'live' ? VC.level() : 0,
    raw = s === 'muted' ? VC.rawLevel() : 0;
  if (lv > 0.045) micTalkT = tn + 450;
  const talk = s === 'live' && tn < micTalkT,
    warn = s === 'muted' && raw > 0.06,
    k = !IS_MOBILE && KB.MC ? KB.MC.find(Boolean) : '',
    t =
      (s === 'live' ? (talk ? 'Talking' : 'Mic open') : s === 'muted' ? (warn ? 'You are muted' : 'Mic muted') : 'No mic') +
      (k && s !== 'none' ? ' (' + kLabel(k) + ')' : ''),
    cls = 'ui mic-' + s + (talk ? ' talk' : '') + (warn ? ' warn' : '');
  if (!b.firstChild || b.firstChild.nodeType !== 1) {
    b.textContent = '';
    b.append(mkEl('span', 'mt'), mkEl('i', 'mlv'));
  }
  if (b.firstChild.textContent !== t) b.firstChild.textContent = t;
  b.lastChild.style.width = Math.round(Math.min(1, lv * 1.6) * 100) + '%';
  if (b.className !== cls) b.className = cls;
  b.style.display = 'block';
  b.setAttribute(
    'aria-label',
    s === 'live'
      ? 'Microphone open. Press to mute'
      : s === 'muted'
        ? 'Microphone muted. Press to unmute'
        : 'No microphone. Press to open settings'
  );
  b.setAttribute('aria-pressed', String(s === 'live'));
  vInfo(s);
}
function voiceSet(L, row, oo) {
  const c = VCX.cfg;
  L.append(mkEl('h2', 'sub', 'Voice chat'));
  if (!VCX.supported) {
    L.append(
      mkEl(
        'p',
        '',
        VCX.why === 'insecure'
          ? 'Voice chat needs a secure (https) connection and a browser that can use a microphone.'
          : 'This browser does not support voice chat.'
      )
    );
    return;
  }
  L.append(
    mkEl(
      'p',
      '',
      'On for everyone: you hear riders near you, louder the closer they are and from the side they are on, and they hear you while your mic is open. Your mic starts muted: open or mute it any time with the Mic button' +
        (IS_MOBILE ? ' at the top of the screen.' : ' (' + kLabel((KB.MC || []).find(Boolean) || 'KeyV') + ').')
    ),
    row('Voice chat', oo, c.on, v => {
      if (v) VCX.enable();
      else VCX.disable();
      renderSet();
      micBtn();
    })
  );
  if (!c.on) return;
  L.append(
    row(
      'Microphone',
      [
        ['Open', 1],
        ['Muted', 0]
      ],
      c.live,
      v => {
        VCX.set('live', v);
        micBtn();
        renderSet();
      }
    )
  );
  const d = mkEl('div', 'sr'),
    sel = document.createElement('select');
  sel.setAttribute('aria-label', 'Microphone device');
  sel.id = 'vsel';
  sel.append(new Option('Default microphone', ''));
  VCX.devices().then(l => {
    l.forEach(x => sel.append(new Option(x.label, x.id)));
    const m = l.find(x => x.id === c.mic) || (c.lbl && l.find(x => x.label === c.lbl));
    sel.value = m ? m.id : '';
  });
  sel.onchange = () => VCX.set('mic', sel.value);
  d.append(mkEl('span', 'sl', 'Mic device'), sel);
  L.append(d);
  const m = mkEl('div', 'sr'),
    mt = mkEl('div', 'vmt'),
    fl = mkEl('i');
  fl.id = 'vlev';
  mt.append(fl);
  mt.setAttribute('role', 'img');
  mt.setAttribute('aria-label', 'Microphone level');
  m.append(mkEl('span', 'sl', 'Mic level'), mt);
  L.append(m);
  const er = VCX.errText() || VCX.notice;
  if (er) {
    const n = mkEl('p', 'vnote', er);
    n.setAttribute('role', 'status');
    L.append(n);
  }
  L.append(
    rangeRow(
      'Voice volume',
      'Voice volume in percent',
      0,
      100,
      5,
      c.vol,
      v => v + '%',
      v => VCX.set('vol', v)
    ),
    row(
      'Hearing range',
      VCX.rangeNames.map((t, i) => [t, i]),
      c.range,
      v => {
        VCX.set('range', v);
        renderSet();
      }
    ),
    row('Echo cancel', oo, c.ec, v => {
      VCX.set('ec', v);
      renderSet();
    }),
    row('Noise filter', oo, c.ns, v => {
      VCX.set('ns', v);
      renderSet();
    })
  );
  if (VCX.turn())
    L.append(
      row('Hide my address', oo, c.rly, v => {
        VCX.set('rly', v);
        renderSet();
      })
    );
  L.append(
    mkEl(
      'p',
      '',
      "Voice goes straight between players' browsers, so riders you connect to can see your network address. Use headphones to avoid echo. Muting a rider (Tab, or the pause menu) cuts their voice and never connects you."
    )
  );
}
if (VC) {
  $('vinfo').lastChild.onclick = () => {
    sv('gr-vinfo-x', '1');
    vInfoT = -1;
    vInfo('');
  };
  $('micb').onclick = e => {
    if (VC.micState() === 'none') showSet(true, 'audio');
    else VC.toggleMic();
    micBtn();
    try {
      e.currentTarget.blur();
    } catch (x) {}
  };
  VC.onspeak = (names, me) => {
    const v = $('vox');
    v.textContent = '';
    if (me) v.append(mkEl('div', 'vx me', 'You'));
    names.forEach(n => v.append(mkEl('div', 'vx', n)));
  };
  VC.onchange = () => {
    micBtn();
    if ($('stg').style.display === 'block' && stTab === 'audio' && !(document.activeElement && document.activeElement.type === 'range'))
      renderSet();
  };
  setInterval(() => {
    micBtn();
    const e = $('vlev');
    if (e) e.style.width = Math.round(VC.level() * 100) + '%';
  }, 70);
  addEventListener('keydown', e => {
    if (kCap || e.repeat || e.metaKey || e.ctrlKey || e.altKey || KM[nk(e.code)] !== 'MC' || kTyping(e) || !run || duel || !VC.cfg.on)
      return;
    e.preventDefault();
    VC.toggleMic();
    micBtn();
  });
}
/* Measure the actual drawn frames after the FPS limiter, even on the menu or with the HUD counter off. */
const stPositions = new Map();
let stTab = 'gameplay',
  stPerf = null;
function stFrame(ms) {
  const s = stPerf;
  if (!s) return;
  if (document.hidden || !(ms > 0) || ms >= 1000) {
    s.n = s.ms = s.worst = 0;
    return;
  }
  s.n++;
  s.ms += ms;
  s.worst = Math.max(ms, s.worst);
  if (s.ms < 1000) return;
  const relay = LIVE && (room || mainRoom);
  const ping = relay?.rtt > 0 && (!relay.open || relay.open()) ? Math.round(relay.rtt) + ' ms' : '—';
  s.fields[0].textContent = ping;
  s.fields[1].textContent = Math.round((1000 * s.n) / s.ms);
  s.fields[2].textContent = (s.ms / s.n).toFixed(1) + ' ms';
  s.fields[3].textContent = Math.round(s.worst) + ' ms';
  s.n = s.ms = s.worst = 0;
}
function stSelect(name) {
  const host = $('stg');
  if (host.firstChild && stTab === name) return;
  if (host.firstChild) stPositions.set(stTab, host.scrollTop);
  stTab = name;
  kCap = null;
  kMsg = '';
  const key = host.querySelector('[data-panel="' + name + '"]');
  renderSet();
  host.scrollTop = stPositions.get(name) || 0;
  if (key) host.querySelector('[data-panel="' + name + '"]')?.focus({ preventScroll: true });
}
function renderSet() {
  const host = $('stg'),
    top = host.scrollTop,
    a = document.activeElement,
    grp = host.contains(a) && a.parentNode?.getAttribute('aria-label'),
    idx = grp ? [...a.parentNode.children].indexOf(a) : -1;
  host.textContent = '';
  host.setAttribute('role', 'dialog');
  host.setAttribute('aria-label', 'Settings');
  stPerf = null;
  const sections = [
    ['gameplay', 'Gameplay'],
    ['controls', 'Controls'],
    ['audio', 'Audio & Voice', 'Audio'],
    ['display', 'Display & Performance', 'Display'],
    ['account', 'Account']
  ];
  const nav = mkEl('div', 'stNav');
  nav.setAttribute('role', 'group');
  nav.setAttribute('aria-label', 'Settings sections');
  for (const [id, title, compact] of sections) {
    const tab = btn('', () => stSelect(id), 'stChoice');
    tab.dataset.panel = id;
    tab.setAttribute('aria-controls', 'st-' + id);
    tab.setAttribute('aria-pressed', String(stTab === id));
    tab.setAttribute('aria-label', title);
    tab.append(mkEl('span', 'stLong', title), mkEl('span', 'stShort', compact || title));
    nav.append(tab);
  }
  const hd = mkEl('div', 'sthd'),
    xt = mkEl('button', 'stgxt', 'Done');
  xt.type = 'button';
  xt.id = 'stgx';
  xt.onclick = () => showSet(false);
  hd.append(mkEl('h2', '', 'Settings'), mkEl('span', 'stSaved', STO.ok ? 'Saved in this browser' : 'Changes won’t be saved'), xt, nav);
  host.append(hd);
  if (!STO.ok)
    host.append(mkEl('p', 'stWarn', 'Your choices will reset when you reopen the game. Check that your browser allows saved site data.'));
  const panel = id => {
    const e = mkEl('section', 'stSection');
    e.id = 'st-' + id;
    e.hidden = stTab !== id;
    e.setAttribute('aria-label', sections.find(entry => entry[0] === id)[1]);
    host.append(e);
    return e;
  };
  let L = panel('gameplay');
  const put = (k, v) => {
    kCap = null;
    SET[k] = v;
    sv('gr-set', JSON.stringify(SET));
    if (k === 'mm' || k === 'mms' || k === 'mmz' || k === 'mmp') applyMm();
    if (k === 'lb') applyLb();
    if (k === 'png') applyPing();
    if (k === 'fx') fxAll();
    if (k === 'tips' && !v) $('hint').style.opacity = 0;
    if (k === 'pickups') {
      if (!v) itcDismiss();
      if (menuOpen) itcPauseButton();
    }
    if (k === 'vib' && v) {
      try {
        navigator.vibrate && navigator.vibrate(30);
      } catch (e) {}
    }
    renderSet();
  };
  const set = (k, v) => {
    if (rfChk) rfUndo(false); /* 2.71.8: a graphics change during a slow phone's try without the reflection gives the try up */
    kCap = null;
    GFX[k] = v;
    sv('gr-gfx', JSON.stringify(GFX));
    applyGfx();
    renderSet();
  };
  const row = (l, o, c, f) => {
      const d = mkEl('div', 'sr');
      d.append(mkEl('span', 'sl', l), seg(l, o, c, f));
      return d;
    },
    oo = [
      ['On', 1],
      ['Off', 0]
    ];
  L.append(
    mkEl('h2', 'sub', 'Ride'),
    row('Tips', oo, SET.tips ? 1 : 0, v => put('tips', !!v)),
    row('Item pickup pop-ups', oo, SET.pickups ? 1 : 0, v => put('pickups', !!v)),
    row('Name tags', oo, SET.nt ? 1 : 0, v => put('nt', !!v)),
    row('Kill cards', oo, SET.kc ? 1 : 0, v => put('kc', !!v)),
    row('Chat', oo, chatOff ? 0 : 1, v => {
      setChat(!v);
      renderSet();
    }),
    mkEl('h2', 'sub', 'View'),
    row(
      'Camera',
      [
        ['Close', 0],
        ['Normal', 1],
        ['Far', 2]
      ],
      SET.cam,
      v => put('cam', v)
    ),
    fovRow(),
    row(
      'Minimap',
      [
        ['Solid', 1],
        ['Clear', 2],
        ['Off', 0]
      ],
      SET.mm,
      v => put('mm', v)
    ),
    ...(!IS_MOBILE && SET.mm
      ? [
          row(
            'Minimap size',
            [
              ['Auto', 4],
              ['Small', 0],
              ['Medium', 1],
              ['Large', 2],
              ['Huge', 3]
            ],
            SET.mms,
            v => put('mms', v)
          ),
          row(
            'Minimap range',
            [
              ['Close', 0],
              ['Normal', 1],
              ['Wide', 2],
              ['Far', 3]
            ],
            SET.mmz,
            v => put('mmz', v)
          ),
          row(
            'Minimap corner',
            [
              ['Left', 0],
              ['Right', 1]
            ],
            SET.mmp,
            v => put('mmp', v)
          )
        ]
      : [])
  );
  /* 2.71.9: computers too; the row is redrawn when fullscreen starts or ends (fsShow) */
  if (FS_OK) L.append(row('Fullscreen', oo, fsEl() ? 1 : 0, v => fsSet(!!v)));
  L = panel('controls');
  if (IS_MOBILE) {
    L.append(
      mkEl('h2', 'sub', 'Touch controls'),
      mkEl('p', '', 'Tap left or right to turn. Hold Boost to accelerate. Tap the item slot to use what you’re holding.')
    );
    L.append(row('Left boost', oo, SET.lb ? 1 : 0, v => put('lb', !!v)));
    if (navigator.vibrate) L.append(row('Vibration', oo, SET.vib ? 1 : 0, v => put('vib', !!v)));
  }
  if (!IS_MOBILE) {
    L.append(
      mkEl('h2', 'sub', 'Controls'),
      mkEl('p', '', 'Click a key, then press the key you want. Esc cancels and Backspace clears it.')
    );
    for (const a of ['L', 'R', 'B', 'LB', 'CH', 'QC', 'MU', 'SP', 'IT', ...(VC ? ['MC'] : [])]) L.append(kbRow(a));
    const m = mkEl('p', '', kMsg);
    m.id = 'kmsg';
    m.setAttribute('aria-live', 'polite');
    L.append(m);
    const rb = mkEl('button', 'kr', 'Reset keys');
    rb.type = 'button';
    rb.onclick = () => {
      kCap = null;
      KB = {};
      for (const a in KDEF) KB[a] = KDEF[a].slice();
      mapKeys();
      sv('gr-keys', JSON.stringify(KB));
      kMsg = 'Keys reset to default';
      kApply();
      renderSet();
    };
    L.append(
      rb,
      padSettings(),
      row('Controller rumble', oo, SET.vib ? 1 : 0, v => put('vib', !!v))
    );
  }
  L = panel('audio');
  L.append(
    mkEl('h2', 'sub', 'Sound'),
    row('Mute', oo, SNS.mute, v => sndPut('mute', v)),
    volRow(),
    row('Effects', oo, SNS.sfx, v => sndPut('sfx', v)),
    row('Engine hum', oo, SNS.eng, v => sndPut('eng', v)),
    row('Music', oo, SNS.mus, v => sndPut('mus', v)),
    row('Announcer', oo, SNS.ann, v => sndPut('ann', v))
  );
  if (VCX) voiceSet(L, row, oo);
  else L.append(mkEl('h2', 'sub', 'Voice chat'), mkEl('p', '', 'Voice chat is available when playing online.'));
  L = panel('display');
  const readings = mkEl('dl', 'stReadings');
  const fields = ['Ping', 'FPS', 'Avg frame', 'Worst frame'].map(label => {
    const value = mkEl('dd', '', '—');
    const pair = mkEl('div', '');
    pair.append(mkEl('dt', '', label), value);
    readings.append(pair);
    return value;
  });
  if (stTab === 'display') stPerf = { n: 0, ms: 0, worst: 0, fields };
  L.append(
    mkEl('h2', 'sub', 'Performance'),
    readings,
    mkEl('p', '', 'Frame times and FPS update each second. Ping measures a round trip to the relay when connected.')
  );
  if (LIVE) L.append(row('Ping display', oo, SET.png ? 1 : 0, v => put('png', !!v)));
  L.append(
    row('FPS counter', oo, GFX.fps ? 1 : 0, v => set('fps', !!v)),
    mkEl(
      'p',
      '',
      GFX.fps && LIVE
        ? 'Shows FPS, worst frame, ping, ping variation and position updates sent per second.'
        : 'Show FPS and the slowest frame on your screen.'
    )
  );
  L.append(row('Rider effects', oo, SET.fx ? 1 : 0, v => put('fx', !!v)));
  L.append(
    mkEl('h2', 'sub', 'Graphics'),
    mkEl('div', 'sg', 'FPS limit'),
    seg(
      'FPS limit',
      [
        ['Max', 0],
        ['144', 144],
        ['120', 120],
        ['60', 60],
        ['30', 30]
      ],
      GFX.cap,
      v => set('cap', v)
    ),
    mkEl(
      'p',
      '',
      "No page can draw faster than your monitor refreshes, so Max means your display's full refresh rate, such as 144 or 240 Hz."
    ),
    mkEl('div', 'sg', 'Render quality'),
    seg(
      'Render quality',
      [
        ['Auto', 4],
        ['Low', 0],
        ['Medium', 1],
        ['High', 2],
        ['Ultra', 3]
      ],
      GFX.q,
      v => set('q', v)
    ),
    mkEl(
      'p',
      '',
      GFX.q === 4
        ? 'Auto lowers the sharpness a little whenever your frame rate drops and raises it again when there is room. Now at ' +
            Math.round(autoK * 100) +
            '%.'
        : 'Low and Medium take load off a weaker device. Ultra needs a strong graphics card. Auto adjusts for you.'
    ),
    mkEl('div', 'sg', 'Glow'),
    seg(
      'Glow',
      [
        ['Off', 0],
        ['Soft', 1],
        ['Strong', 2]
      ],
      GFX.bl,
      v => set('bl', v)
    ),
    mkEl(
      'p',
      '',
      BL.fail && GFX.bl
        ? 'Glow could not load on this device, so the game is drawn without it.'
        : 'A soft halo of light around walls, riders and effects. Strong is the full neon look. Turn it off if the game runs slowly.'
    ),
    row('Floor reflections', oo, GFX.rf && !rfDrop ? 1 : 0, v => {
      if (v && rfDrop) rfUndo(true); /* 2.71.8: chosen again after it was switched off for a slow phone: back, and kept this visit */
      set('rf', v ? 1 : 0);
    }),
    mkEl(
      'p',
      '',
      GFX.rf && rfDrop
        ? 'Switched off because the game was running slowly on this phone. Choose On to bring it back.'
        : 'The glossy floor mirrors the light walls, bikes and towers. Turn it off if the game runs slowly.'
    ),
    row('Speed streaks', oo, GFX.st ? 1 : 0, v => set('st', v ? 1 : 0)),
    mkEl('p', '', 'Lines of light rush past while you boost.'),
    row('Low latency display', oo, GFX.ll ? 1 : 0, v => set('ll', !!v)),
    mkEl(
      'p',
      '',
      GFX.ll !== LLX.want
        ? 'Takes effect the next time you open the page.'
        : LLX.on
          ? "Active: the game is drawn without waiting for the browser's screen sync, which saves about a frame of delay."
          : GFX.ll
            ? 'On, but this browser or graphics setup does not support it, so nothing changes.'
            : 'Off by default. In Chrome and Edge, turning it on saves about a frame of delay. A few screens or graphics setups may show slight tearing or glitches; turn it off again if you see any. It takes effect the next time you open the page.'
    )
  );
  L = panel('account');
  if (LIVE && window.GR_LB) acctSet(L);
  else
    L.append(
      mkEl('h2', 'sub', 'Account'),
      mkEl('p', '', 'Rider accounts are available in the online game. Offline progress stays in this browser.')
    );
  host.append(mkEl('p', 'stVersion', 'Grid Runner ' + verText()));
  host.scrollTop = top;
  if (grp) {
    const g = host.querySelector('[aria-label="' + grp + '"]');
    if (g && g.children[idx]) g.children[idx].focus({ preventScroll: true });
  }
}
function showSet(on, section = 'gameplay') {
  kCap = null;
  kMsg = '';
  if (on && run) clearInput();
  $('stg').style.display = on ? 'block' : 'none';
  if (VC) VC.preview(!!on);
  if (on) stSelect(section);
  else {
    stPositions.clear();
    stPerf = null;
    $('stg').textContent = '';
  }
}
$('stgb').onclick = $('stgm').onclick = () => showSet($('stg').style.display !== 'block');
addEventListener('keydown', e => {
  if (e.code !== 'Escape') return;
  if ($('stg').style.display === 'block') {
    showSet(false);
    return;
  }
  if (qcOn) {
    qcClose();
    return;
  }
  if (e.repeat || kCap || kTyping(e) || !run) return;
  if (menuOpen) {
    /* 2.71.9: in fullscreen with Esc kept for the game (Chrome, Edge) riders hold Esc to leave fullscreen, so the menu closes when a
       short press is let go (the keyup below), not at once: a hold must not set the ride going while the browser counts */
    if (e.isTrusted && fsLk && fsEl()) fsEscT = e.timeStamp;
    else closeMenu();
    return;
  }
  if ($('glb').style.display === 'block') {
    showG(false);
    return;
  }
  if (chatOpen) {
    closeChat();
    return;
  }
  openMenu();
});
addEventListener('keydown', e => {
  if (e.code !== 'KeyP' || e.repeat || kCap || kDialog() || e.metaKey || e.ctrlKey || e.altKey || kTyping(e) || KM[nk(e.code)] || !run)
    return;
  e.preventDefault();
  menuOpen ? closeMenu() : openMenu();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && run && !paused) pauseGame();
});

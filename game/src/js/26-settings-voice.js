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
}
function applyMm() {
  const m = $('mm'),
    b = document.body,
    pc = !IS_MOBILE && !!SET.mm,
    sz = pc ? MMS[SET.mms] : 150;
  m.style.display = run && SET.mm ? 'block' : 'none';
  m.classList.toggle('clear', SET.mm === 2);
  b.classList.toggle('mmoff', !SET.mm);
  b.classList.toggle('mmsz', sz > 150);
  if (sz > 150) b.style.setProperty('--mms', 'min(' + sz + 'px,40vh,36vw)');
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
let micTalkT = 0,
  vHint = 0;
function micBtn() {
  if (!VC) return;
  const b = $('micb'),
    on = !!VC.cfg.on && run && !duel;
  if (!on) {
    if (b.style.display !== 'none') b.style.display = 'none';
    return;
  }
  const s = VC.micState(),
    tn = performance.now(),
    lv = s === 'live' ? VC.level() : 0,
    raw = s === 'muted' ? VC.rawLevel() : 0;
  if (lv > 0.045) micTalkT = tn + 450;
  if (!vHint && s !== 'none') {
    vHint = 1;
    if (!ld('gr-vhint')) {
      sv('gr-vhint', '1');
      banner(
        'Voice chat is on, mic ' +
          (s === 'live' ? 'open' : 'muted') +
          '. ' +
          (IS_MOBILE ? 'Tap the mic button at top right' : 'Press ' + kLabel((KB.MC || []).find(Boolean) || 'KeyV')) +
          ' to ' +
          (s === 'live' ? 'mute.' : 'open it.'),
        6500
      );
    }
  }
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
      'On for everyone: you hear riders near you, louder the closer they are and from the side they are on, and they hear you while your mic is open. Mute or open your mic any time with the Mic button' +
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
  $('micb').onclick = e => {
    if (VC.micState() === 'none') showSet(true);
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
    if ($('stg').style.display === 'block' && !(document.activeElement && document.activeElement.type === 'range')) renderSet();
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
function renderSet() {
  const L = $('stg'),
    a = document.activeElement,
    grp = a && a.parentNode && a.parentNode.getAttribute ? a.parentNode.getAttribute('aria-label') : null,
    idx = grp ? [...a.parentNode.children].indexOf(a) : -1;
  L.textContent = '';
  const hd = mkEl('div', 'sthd'),
    xt = mkEl('button', 'stgxt', 'Done');
  xt.type = 'button';
  xt.onclick = () => showSet(false);
  hd.append(mkEl('h2', '', 'Settings'), xt);
  L.append(hd, mkEl('p', '', 'Saved in this browser.'));
  const put = (k, v) => {
    kCap = null;
    SET[k] = v;
    sv('gr-set', JSON.stringify(SET));
    if (k === 'mm' || k === 'mms' || k === 'mmz' || k === 'mmp') applyMm();
    if (k === 'lb') applyLb();
    if (k === 'png') applyPing();
    if (k === 'fx') fxAll();
    if (k === 'tips' && !v) $('hint').style.opacity = 0;
    if (k === 'vib' && v) {
      try {
        navigator.vibrate && navigator.vibrate(30);
      } catch (e) {}
    }
    renderSet();
  };
  const set = (k, v) => {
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
      : []),
    row('Chat', oo, chatOff ? 0 : 1, v => {
      setChat(!v);
      renderSet();
    }),
    row('Tips', oo, SET.tips ? 1 : 0, v => put('tips', !!v)),
    row('Name tags', oo, SET.nt ? 1 : 0, v => put('nt', !!v)),
    row('Kill cards', oo, SET.kc ? 1 : 0, v => put('kc', !!v))
  );
  L.append(row('Rider effects', oo, SET.fx ? 1 : 0, v => put('fx', !!v)));
  if (LIVE) L.append(row('Ping display', oo, SET.png ? 1 : 0, v => put('png', !!v)));
  if (IS_MOBILE) L.append(row('Left boost', oo, SET.lb ? 1 : 0, v => put('lb', !!v)));
  if (IS_MOBILE && navigator.vibrate) L.append(row('Vibration', oo, SET.vib ? 1 : 0, v => put('vib', !!v)));
  if (IS_MOBILE && document.fullscreenEnabled && document.documentElement.requestFullscreen)
    L.append(
      row('Fullscreen', oo, document.fullscreenElement ? 1 : 0, v => {
        try {
          if (v) document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
          else if (document.fullscreenElement) document.exitFullscreen();
        } catch (e) {}
        setTimeout(renderSet, 350);
      })
    );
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
        : 'A soft halo of light around walls, riders and effects. Strong is the full light-cycle look. Turn it off if the game runs slowly.'
    ),
    row('FPS counter', oo, GFX.fps ? 1 : 0, v => set('fps', !!v)),
    mkEl(
      'p',
      '',
      GFX.fps
        ? 'The counter also shows your ping to the relay, how much it varies, and how many position updates you send each second.'
        : 'Shows FPS, and on the live site your ping.'
    ),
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
  acctSet(L);
  L.append(mkEl('p', '', 'Grid Runner ' + verText() + '.'));
  const sn = mkEl(
    'p',
    '',
    STO.ok
      ? 'Your settings are saved on this device, in this browser.'
      : 'This browser is not keeping saved settings (a private window, or site data is blocked or cleared). Your choices will reset next time you open the game.'
  );
  if (!STO.ok) sn.style.color = '#ff7a18';
  L.append(sn);
  const x = mkEl('button', '', 'Close');
  x.id = 'stgx';
  x.type = 'button';
  x.onclick = () => showSet(false);
  L.append(x);
  if (grp) {
    const g = L.querySelector('[aria-label="' + grp + '"]');
    if (g && g.children[idx]) g.children[idx].focus();
  }
}
function showSet(on) {
  kCap = null;
  kMsg = '';
  $('stg').style.display = on ? 'block' : 'none';
  if (VC) VC.preview(!!on);
  if (on) renderSet();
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
    closeMenu();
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
  if (e.code !== 'KeyP' || e.repeat || kCap || e.metaKey || e.ctrlKey || e.altKey || kTyping(e) || KM[nk(e.code)] || !run) return;
  e.preventDefault();
  menuOpen ? closeMenu() : openMenu();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && run && !paused) pauseGame();
});

/* ---- sound: everything is synthesized with Web Audio (no audio files). Switches and volume live in Settings ---- */
const SNK = 'gr-snd';
let SNS = { vol: 70, sfx: 1, mus: 1, ann: 1, mute: 0, eng: 1 };
try {
  const o = JSON.parse(ld(SNK));
  if (o && typeof o === 'object') {
    const v = Number(o.vol);
    if (Number.isFinite(v) && v >= 0 && v <= 100) SNS.vol = Math.round(v / 5) * 5;
    for (const k of ['sfx', 'mus', 'ann', 'mute', 'eng']) if (o[k] === 0 || o[k] === 1) SNS[k] = o[k];
  }
} catch (e) {}
const SND = (() => {
  const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
  let ac = null,
    mst = null,
    bS = null,
    bM = null,
    bE = null,
    eng = null,
    hid = false,
    mSt = 0,
    mNx = 0;
  const NB = new WeakMap(),
    vol = () => Math.pow(SNS.vol / 100, 1.6),
    live = () => !!ac && ac.state === 'running';
  const isOff = () => !!SNS.mute || SNS.vol === 0 || (!SNS.sfx && !SNS.mus);
  const noiseBuf = a => {
    let b = NB.get(a);
    if (!b) {
      b = a.createBuffer(1, (a.sampleRate * 1.5) | 0, a.sampleRate);
      const d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      NB.set(a, b);
    }
    return b;
  };
  const ramp = (p, t, v) => p.exponentialRampToValueAtTime(Math.max(v, 1e-4), t);
  function pan(a, o, x) {
    if (x && x.p && a.createStereoPanner) {
      const s = a.createStereoPanner();
      s.pan.value = Math.max(-1, Math.min(1, x.p));
      s.connect(o);
      return s;
    }
    return o;
  }
  function tone(a, o, t, q) {
    const os = a.createOscillator(),
      g = a.createGain(),
      d = q.d || 0.2;
    os.type = q.type || 'sine';
    os.frequency.setValueAtTime(q.f, t);
    if (q.f2) ramp(os.frequency, t + d, q.f2);
    g.gain.setValueAtTime(1e-4, t);
    g.gain.linearRampToValueAtTime(q.g || 0.2, t + (q.a || 0.004));
    ramp(g.gain, t + d, 1e-4);
    let n = os;
    if (q.lp) {
      const f = a.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = q.lp;
      os.connect(f);
      n = f;
    }
    n.connect(g);
    g.connect(o);
    os.start(t);
    os.stop(t + d + 0.05);
  }
  function noise(a, o, t, q) {
    const s = a.createBufferSource(),
      f = a.createBiquadFilter(),
      g = a.createGain(),
      d = q.d || 0.3;
    s.buffer = noiseBuf(a);
    s.loop = true;
    f.type = q.type || 'lowpass';
    f.Q.value = q.q || 0.7;
    f.frequency.setValueAtTime(q.f, t);
    if (q.f2) ramp(f.frequency, t + d, q.f2);
    g.gain.setValueAtTime(1e-4, t);
    g.gain.linearRampToValueAtTime(q.g || 0.2, t + (q.a || 0.005));
    ramp(g.gain, t + d, 1e-4);
    s.connect(f);
    f.connect(g);
    g.connect(o);
    s.start(t, Math.random());
    s.stop(t + d + 0.05);
  }
  const N = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98, 2093];
  const DEF = {
    tick: (a, o, t) => tone(a, o, t, { f: 1800, f2: 1100, d: 0.03, g: 0.05 }),
    turn: (a, o, t, x) => {
      o = pan(a, o, x);
      tone(a, o, t, { f: 560, f2: 300, d: 0.07, g: 0.07, type: 'triangle' });
    },
    spawn: (a, o, t) => {
      tone(a, o, t, { f: 180, f2: 900, d: 0.3, g: 0.12 });
      tone(a, o, t + 0.18, { f: 1400, d: 0.15, g: 0.05, type: 'triangle' });
    },
    boost: (a, o, t) => {
      noise(a, o, t, { type: 'bandpass', f: 700, f2: 5200, q: 1.3, d: 0.5, g: 0.18, a: 0.06 });
      tone(a, o, t, { f: 300, f2: 1300, d: 0.45, g: 0.11, type: 'sine' });
      tone(a, o, t + 0.02, { f: 600, f2: 2600, d: 0.38, g: 0.045, type: 'triangle' });
    },
    empty: (a, o, t) => tone(a, o, t, { f: 170, f2: 120, d: 0.09, g: 0.12, type: 'square', lp: 700 }),
    derez: (a, o, t, x) => {
      const v = x && x.v != null ? x.v : 1;
      noise(a, o, t, { f: 3400, f2: 140, d: 0.6, g: 0.42 * v, q: 0.8 });
      tone(a, o, t, { f: 120, f2: 36, d: 0.5, g: 0.5 * v });
    },
    death: (a, o, t) => {
      noise(a, o, t, { f: 2600, f2: 90, d: 1, g: 0.5, q: 0.8 });
      tone(a, o, t, { f: 100, f2: 28, d: 0.9, g: 0.6 });
      tone(a, o, t, { f: 440, f2: 110, d: 0.6, g: 0.16, type: 'sawtooth', lp: 1200 });
    },
    ding: (a, o, t) => {
      tone(a, o, t, { f: 988, d: 0.22, g: 0.2, type: 'triangle' });
      tone(a, o, t + 0.07, { f: 1319, d: 0.4, g: 0.22, type: 'triangle' });
      tone(a, o, t + 0.07, { f: 2637, d: 0.25, g: 0.05 });
    },
    medal: (a, o, t, x) => {
      const n = Math.max(2, Math.min(6, (x && x.n) || 2));
      for (let i = 0; i < n; i++) {
        const f = N[i],
          last = i === n - 1,
          u = t + i * 0.075;
        tone(a, o, u, { f, d: last ? 0.55 : 0.16, g: last ? 0.2 : 0.14, type: 'square', lp: 3200 });
        tone(a, o, u, { f: f * 2, d: last ? 0.5 : 0.12, g: 0.06, type: 'triangle' });
      }
      noise(a, o, t + (n - 1) * 0.075, { type: 'highpass', f: 5000, d: 0.35, g: 0.04 });
    },
    perk: (a, o, t) => {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
        tone(a, o, t + i * 0.06, { f, d: i === 3 ? 0.5 : 0.14, g: 0.14, type: 'square', lp: 2800 })
      );
      noise(a, o, t + 0.18, { type: 'highpass', f: 6000, d: 0.3, g: 0.035 });
    },
    shield: (a, o, t) => {
      tone(a, o, t, { f: 1200, d: 0.35, g: 0.16, type: 'triangle' });
      tone(a, o, t, { f: 1810, d: 0.25, g: 0.08 });
      noise(a, o, t, { type: 'highpass', f: 3500, d: 0.2, g: 0.2 });
    },
    win: (a, o, t) => {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(a, o, t + i * 0.13, { f, d: 0.25, g: 0.18, type: 'square', lp: 3000 }));
      [523.25, 659.25, 783.99, 1046.5].forEach(f => tone(a, o, t + 0.55, { f, d: 0.9, g: 0.1, type: 'triangle' }));
    },
    lose: (a, o, t) => {
      [392, 349.23, 311.13, 261.63].forEach((f, i) => tone(a, o, t + i * 0.17, { f, d: 0.3, g: 0.16, type: 'sawtooth', lp: 1100 }));
    },
    chat: (a, o, t) => {
      tone(a, o, t, { f: 988, d: 0.1, g: 0.09, type: 'triangle' });
      tone(a, o, t + 0.08, { f: 1319, d: 0.16, g: 0.09, type: 'triangle' });
    },
    box: (a, o, t) => {
      [784, 988, 1175, 1568].forEach((f, i) => tone(a, o, t + i * 0.05, { f, d: 0.16, g: 0.12, type: 'triangle' }));
      noise(a, o, t + 0.12, { type: 'highpass', f: 6500, d: 0.25, g: 0.04 });
    },
    pulse: (a, o, t, x) => {
      const v = x && x.v != null ? x.v : 1;
      tone(a, o, t, { f: 520, f2: 70, d: 0.7, g: 0.3 * v });
      noise(a, o, t, { type: 'lowpass', f: 2400, f2: 200, d: 0.6, g: 0.2 * v, q: 0.8 });
    },
    mine: (a, o, t) => {
      tone(a, o, t, { f: 420, f2: 150, d: 0.14, g: 0.12, type: 'square', lp: 1500 });
      tone(a, o, t + 0.12, { f: 150, d: 0.18, g: 0.1, type: 'square', lp: 600 });
    },
    laser: (a, o, t, x) => {
      const v = x && x.v != null ? x.v : 1;
      tone(a, o, t, { f: 1900, f2: 260, d: 0.35, g: 0.2 * v, type: 'sawtooth', lp: 3500 });
      noise(a, o, t, { type: 'highpass', f: 4000, d: 0.25, g: 0.12 * v });
    },
    wipe: (a, o, t) => {
      noise(a, o, t, { type: 'lowpass', f: 3200, f2: 300, d: 0.35, g: 0.18 });
      tone(a, o, t + 0.05, { f: 600, f2: 1300, d: 0.2, g: 0.08, type: 'triangle' });
    }
  };
  const mf = m => 440 * Math.pow(2, (m - 69) / 12),
    CHD = [
      [57, 60, 64],
      [53, 57, 60],
      [48, 52, 55],
      [55, 59, 62]
    ],
    BAS = [33, 29, 36, 31],
    SD = 60 / 104 / 4;
  function pad(t, len, fr) {
    for (const f of fr) {
      const o = ac.createOscillator(),
        g = ac.createGain(),
        l = ac.createBiquadFilter();
      o.type = 'sawtooth';
      o.frequency.value = f;
      o.detune.value = (Math.random() - 0.5) * 14;
      l.type = 'lowpass';
      l.frequency.value = 700;
      g.gain.setValueAtTime(1e-4, t);
      g.gain.linearRampToValueAtTime(0.03, t + 0.6);
      g.gain.setValueAtTime(0.03, t + len - 0.5);
      ramp(g.gain, t + len, 1e-4);
      o.connect(l);
      l.connect(g);
      g.connect(bM);
      o.start(t);
      o.stop(t + len + 0.05);
    }
  }
  function musStep(t, s) {
    const bar = (s >> 4) & 3,
      st = s & 15,
      ch = CHD[bar];
    if (st === 0)
      pad(
        t,
        SD * 16,
        ch.map(m => mf(m))
      );
    if (st % 4 === 0) tone(ac, bM, t, { f: 135, f2: 44, d: 0.2, g: 0.22 });
    if (st % 4 === 2) noise(ac, bM, t, { type: 'highpass', f: 7500, d: 0.045, g: 0.05 });
    if (st === 4 || st === 12) noise(ac, bM, t, { type: 'bandpass', f: 1800, q: 0.9, d: 0.12, g: 0.07 });
    if (st === 0 || st === 3 || st === 6 || st === 8 || st === 11 || st === 14)
      tone(ac, bM, t, { f: mf(BAS[bar]), d: 0.17, g: 0.14, type: 'sawtooth', lp: 520 });
    tone(ac, bM, t, { f: mf(ch[[0, 1, 2, 1][st & 3]] + 12 + ((st >> 2) & 1 ? 12 : 0)), d: 0.13, g: 0.06, type: 'triangle' });
  }
  function sched() {
    if (!live() || !SNS.mus || SNS.mute || SNS.vol === 0) return;
    const T = ac.currentTime;
    if (mNx < T) mNx = T + 0.06;
    while (mNx < T + 0.35) {
      musStep(mNx, mSt);
      mNx += SD;
      mSt = (mSt + 1) & 63;
    }
  }
  /* electric light-bike motor: smooth sine/triangle hum plus a turbine whine. Every partial is a whole-number multiple of one fundamental,
    so nothing beats or putt-putts (the old saw + detuned square sounded like a small engine). Boost glides the whine up a fourth. */
  function mkEng(a, d) {
    const o1 = a.createOscillator(),
      o2 = a.createOscillator(),
      o3 = a.createOscillator(),
      g1 = a.createGain(),
      g2 = a.createGain(),
      g3 = a.createGain(),
      lp = a.createBiquadFilter(),
      gm = a.createGain(),
      ns = a.createBufferSource(),
      nf = a.createBiquadFilter(),
      ng = a.createGain();
    o1.type = 'sine';
    o2.type = 'triangle';
    o3.type = 'sine';
    g1.gain.value = 0.55;
    g2.gain.value = 0.9;
    g3.gain.value = 0;
    lp.type = 'lowpass';
    lp.frequency.value = 2600;
    lp.Q.value = 0.3;
    gm.gain.value = 0;
    o1.frequency.value = 90;
    o2.frequency.value = 180;
    o3.frequency.value = 540;
    o1.connect(g1);
    g1.connect(lp);
    o2.connect(g2);
    g2.connect(lp);
    o3.connect(g3);
    g3.connect(lp);
    lp.connect(gm);
    gm.connect(d);
    ns.buffer = noiseBuf(a);
    ns.loop = true;
    nf.type = 'bandpass';
    nf.frequency.value = 2200;
    nf.Q.value = 0.7;
    ng.gain.value = 0;
    ns.connect(nf);
    nf.connect(ng);
    ng.connect(d);
    o1.start();
    o2.start();
    o3.start();
    ns.start();
    return { o1, o2, o3, g3, lp, gm, nf, ng, t: 0 };
  }
  function engSet(e, T, on, v, bo, slip) {
    const k = on ? 1 : 0,
      sp = Math.min(1.4, v / 100),
      f0 = 84 + v * 1.1;
    e.gm.gain.setTargetAtTime(k * (0.034 + 0.03 * sp) * (bo ? 1.2 : 1), T, 0.08);
    e.o1.frequency.setTargetAtTime(f0, T, 0.07);
    e.o2.frequency.setTargetAtTime(f0 * 2, T, 0.07);
    e.o3.frequency.setTargetAtTime(f0 * (bo ? 8 : 6), T, 0.14);
    e.g3.gain.setTargetAtTime(0.16 + 0.14 * sp + (bo ? 0.12 : 0), T, 0.1);
    e.lp.frequency.setTargetAtTime(1600 + v * 8 + (bo ? 1200 : 0), T, 0.1);
    e.ng.gain.setTargetAtTime(k * (0.008 * sp + (bo ? 0.035 : 0) + slip * 0.045), T, 0.1);
    e.nf.frequency.setTargetAtTime(1800 + slip * 2200 + v * 8 + (bo ? 1200 : 0), T, 0.1);
  }
  function apply() {
    if (!ac) return;
    const T = ac.currentTime;
    mst.gain.setTargetAtTime(SNS.mute ? 0 : vol() * 1.8, T, 0.03);
    bS.gain.setTargetAtTime(SNS.sfx ? 1 : 0, T, 0.03);
    bE.gain.setTargetAtTime(SNS.sfx && SNS.eng ? 0.65 : 0, T, 0.03);
    bM.gain.setTargetAtTime(SNS.mus ? 1.3 : 0, T, 0.15);
    const off = isOff();
    if (off && ac.state === 'running') {
      if (SNS.mute)
        setTimeout(() => {
          if (isOff() && ac && ac.state === 'running') ac.suspend().catch(() => {});
        }, 220); /* let the fade-out finish so muting never clicks */
      else ac.suspend().catch(() => {});
    } else if (!off && !hid && ac.state === 'suspended') ac.resume().catch(() => {});
  }
  function init() {
    if (ac || !AC) return;
    try {
      ac = new AC({ latencyHint: 'interactive' });
    } catch (e) {
      try {
        ac = new AC();
      } catch (e2) {
        ac = null;
        return;
      }
    }
    try {
      const c = ac.createDynamicsCompressor();
      c.threshold.value = -4;
      c.knee.value = 4;
      c.ratio.value = 14;
      c.attack.value = 0.002;
      c.release.value = 0.12;
      mst = ac.createGain();
      mst.gain.value = 0;
      bS = ac.createGain();
      bE = ac.createGain();
      bM = ac.createGain();
      bS.gain.value = bE.gain.value = bM.gain.value = 0;
      bS.connect(mst);
      bE.connect(mst);
      bM.connect(mst);
      mst.connect(c);
      c.connect(ac.destination);
      eng = mkEng(ac, bE);
      apply();
      setInterval(sched, 60);
    } catch (e) {
      ac = null;
    }
  }
  function unlock() {
    init();
    if (ac && ac.state === 'suspended' && !hid && !SNS.mute && SNS.vol > 0 && (SNS.sfx || SNS.mus)) ac.resume().catch(() => {});
  }
  ['pointerdown', 'touchend', 'keydown', 'click'].forEach(n => addEventListener(n, unlock, { capture: true, passive: true }));
  document.addEventListener('visibilitychange', () => {
    hid = !!document.hidden;
    if (!ac) return;
    if (hid) {
      if (ac.state === 'running') ac.suspend().catch(() => {});
    } else apply();
  });
  /* mute is separate from the volume slider, so unmuting brings back exactly the volume you had */
  function setMute(v) {
    v = v ? 1 : 0;
    if (SNS.mute === v) return;
    SNS.mute = v;
    sv(SNK, JSON.stringify(SNS));
    if (v) {
      try {
        window.speechSynthesis && window.speechSynthesis.cancel();
      } catch (e) {}
    }
    apply();
    if (!v && ac && !hid && SNS.vol > 0 && (SNS.sfx || SNS.mus))
      ac.resume()
        .then(() => {
          if (SNS.sfx && !SNS.mute && live())
            try {
              DEF.ding(ac, bS, ac.currentTime + 0.01, {});
            } catch (e) {}
        })
        .catch(() => {});
    syncMute();
  }
  return {
    init,
    apply,
    mute: setMute,
    set(k, v) {
      if (k === 'mute') return setMute(v);
      SNS[k] = v;
      sv(SNK, JSON.stringify(SNS));
      apply();
    },
    play(n, x) {
      if (!live() || !SNS.sfx || SNS.mute || !DEF[n]) return;
      try {
        x = x || {};
        DEF[n](ac, bS, ac.currentTime + 0.005 + (x.dly || 0), x);
      } catch (e) {}
    },
    tick(on, v, bo, slip, dt) {
      if (!eng || !live()) return;
      eng.t -= dt;
      if (eng.t > 0) return;
      eng.t = 0.06;
      engSet(eng, ac.currentTime, on, v, bo, slip);
    },
    say(t) {
      if (
        !SNS.ann ||
        navigator.webdriver /* 2.64.4: never in a browser run by a test (Playwright): its pages are muted, but the spoken announcer goes through the computer's own voice and was heard out loud on the developer's PC */ ||
        SNS.mute ||
        SNS.vol === 0 ||
        typeof window === 'undefined' ||
        !window.speechSynthesis ||
        typeof SpeechSynthesisUtterance === 'undefined'
      )
        return;
      try {
        const u = new SpeechSynthesisUtterance(t);
        u.rate = 1.05;
        u.pitch = 0.55;
        u.volume = Math.min(1, vol() * 1.3);
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(u);
      } catch (e) {}
    },
    _def: DEF,
    _mkEng: mkEng,
    _engSet: engSet,
    get muted() {
      return !!SNS.mute;
    },
    get _ac() {
      return ac;
    },
    get _mst() {
      return mst;
    },
    get live() {
      return live();
    }
  };
})();
/* multi-kill medals: kills of yours within a few seconds of each other (mkT: real seconds, performance.now, since 2.64.3) */
const MEDAL = ['', '', 'Double Kill', 'Triple Kill', 'Overkill', 'Rampage', 'Unstoppable'];
let mkN = 0,
  mkT = -1e9;
function showMedal(t) {
  const m = $('md');
  m.textContent = t;
  m.className = '';
  void m.offsetWidth;
  m.className = 'show';
  SND.say(t);
}
function sndKill(c, by) {
  if (c === P) {
    SND.play('death');
    mkN = 0;
    return;
  }
  const d = Math.hypot(c.p.x - P.p.x, c.p.z - P.p.z),
    v = Math.max(0, 1 - d / 300);
  if (v > 0.04) SND.play('derez', { v: v * v });
  if (duel && by === P) SND.play('ding');
}
function kill(c, by) {
  /* 2.77: an item's derez names the item ("Derezzed by Ember's Mine"); itDz sets dzIt right before this call */
  const zi = dzIt;
  dzIt = 0;
  if (itemSecondChance(c, zi, by)) return;
  itemDeath(c);
  if (c.kind === 'me') {
    padRumble(280, 0.9, 0.6); /* 2.65: a controller shakes when you are derezzed */
    P.streak = 0;
    shield = false;
    lifeT = 0;
    itm = 0;
    itmPend = 0;
    itmRoll = 0;
    turboT = 0;
    phaseT = 0;
    P.stun = 0;
    hudI = '';
  } else if (c.kind === 'ai') {
    c.streak = 0;
    c.sh = false;
  }
  c.alive = false;
  c.slip = 0;
  c.slipT = 0;
  burst(c.p, c.col, c.fxk, bfxOf(c));
  sndKill(c, by);
  c.g.visible = false;
  clearPts(c);
  c.geo.setDrawRange(0, 0);
  c.t = c.isP ? 2 : 3;
  if (by && by !== 'w' && by !== c) {
    if (by.kind === 'remote') {
      if (c === P) rvHit(by, false);
      emitDerez(by.peer, c.kind === 'me' ? myName || 'a rider' : c.name);
    } else {
      by.score++;
      if (by === P) {
        addKill(c.name);
        if (c.kind === 'ai' && !duel) shock(c.p, STK_COL[Math.max(1, stkK(P.streak | 0))], 16 + Math.min(P.streak | 0, 12) * 2);
      } else if (by.kind === 'ai' && !duel) {
        by.e = Math.min(1, (by.e || 0) + KBOOST);
        by.streak = (by.streak | 0) + 1;
        streakCall(by, by.streak - 1, by.streak);
        if (by.streak >= 12 && (by.streak - 12) % 6 === 0) by.sh = true;
      }
    }
  }
  if (c.isP) {
    say(
      by === 'w'
        ? 'You hit a wall'
        : by === c
          ? 'You hit your own wall'
          : 'Derezzed by ' + (by.nm || by.name) + (zi >= 4 && zi <= 6 ? "'s " + ITM[zi][0] : '')
    );
    try {
      SET.vib && navigator.vibrate && navigator.vibrate(45);
    } catch (e) {}
  }
  if (by === P) $('k').textContent = P.score;
  kcKill(c, by); /* 2.61: the calling card of a real rider who derezzed you, or Claude's (js/40-killcards.js) */
  feedPost(c, by);
  if (duel) duelKill(c);
}
const SPD = 74,
  BST = 124; /* cruise / boost speed in units per second */
/* slipstream: riding close and parallel to someone else's light wall charges a speed bonus (up to +28%, +12% while boosting) */
const SLR = 7.5,
  SLNEAR = 1.7,
  SLB = 0.28,
  SLBB = 0.12;
function slipScan(c) {
  const fx = Math.sin(c.a),
    fz = Math.cos(c.a),
    px = c.p.x,
    pz = c.p.z;
  let best = 0;
  const x0 = Math.floor((px - SLR) / GS),
    x1 = Math.floor((px + SLR) / GS),
    z0 = Math.floor((pz - SLR) / GS),
    z1 = Math.floor((pz + SLR) / GS);
  for (const o of C) {
    if (o === c || !o.cells.size) continue;
    const n = o.pts.length,
      base = o.nid - n;
    for (let ix = x0; ix <= x1; ix++)
      for (let iz = z0; iz <= z1; iz++) {
        const a = o.cells.get(gk(ix, iz));
        if (!a) continue;
        for (let j = 0; j < a.length; j++) {
          const q = a[j],
            dx = q.x - px,
            dz = q.z - pz,
            d2 = dx * dx + dz * dz;
          if (q.cutUntil > now || d2 > SLR * SLR) continue;
          const d = Math.sqrt(d2),
            s = 1 - (d - SLNEAR) / (SLR - SLNEAR);
          if (s <= best) continue;
          const k = q.i - base,
            p0 = o.pts[Math.max(0, k - 2)],
            p1 = o.pts[Math.min(n - 1, k + 2)];
          if (!p0 || !p1) continue;
          const tx = p1.x - p0.x,
            tz = p1.z - p0.z,
            tl = Math.hypot(tx, tz);
          if (tl < 1) continue;
          if (Math.abs(tx * fx + tz * fz) / tl < 0.9) continue; /* only walls we are running alongside, not crossing */
          best = s;
        }
      }
  }
  return Math.max(0, Math.min(1, best));
}
/* every real corner (where a rider turned) is logged and sent with the rider's position, so other screens draw the same square turns */
const KC = 3,
  KA = 2;
function cornerAdd(c) {
  c.tc = ((c.tc | 0) + 1) % 1000;
  const t = c.tcp;
  t.push(Math.round(c.p.x * 10) / 10, Math.round(c.p.z * 10) / 10);
  if (t.length > KC * 2) t.splice(0, 2);
}
function cornerOut(c, k) {
  const t = c.tcp,
    n = k * 2,
    o = [c.tc | 0];
  for (let i = t.length; i < n; i++) o.push(0);
  for (let i = Math.max(0, t.length - n); i < t.length; i++) o.push(t[i]);
  return o;
}
function step(c, dt, tn, bo) {
  if (tn) {
    addPt(c);
    cornerAdd(c);
    c.a += (tn * Math.PI) / 2;
    c.lean = tn;
  }
  c.slip = (c.slip || 0) + ((c.slipT || 0) - (c.slip || 0)) * Math.min(1, dt * 4);
  const sp =
    (bo ? BST : SPD) *
    (c.kind === 'ai' ? D.sp : 1) *
    ((c.streak | 0) >= 8 ? 1.06 : 1) *
    (1 + (bo ? SLBB : SLB) * c.slip) *
    (now < (c.brakeT || 0) ? 0.5 : now < (c.stun || 0) ? 0.55 : 1) *
    admSpd(); /* 2.76: the owner's speed round (js/43-admin.js), public arena only */
  c.v += (sp - c.v) * Math.min(1, dt * 4.5);
  c.p.x += Math.sin(c.a) * c.v * dt;
  c.p.z += Math.cos(c.a) * c.v * dt;
  c.va += Math.atan2(Math.sin(c.a - c.va), Math.cos(c.a - c.va)) * Math.min(1, dt * 26);
  c.lean = (c.lean || 0) * Math.max(0, 1 - dt * 9);
  c.g.position.copy(c.p);
  c.g.rotation.y = c.va;
  c.inner.rotation.z = c.lean * 0.5;
  const l = c.pts[c.pts.length - 1];
  if (!l || (l.x - c.p.x) ** 2 + (l.z - c.p.z) ** 2 > 1) addPt(c);
}

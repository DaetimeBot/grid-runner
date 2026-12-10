/* Grid Runner proximity voice ("Open Mic"): riders who switch it on hear each other, louder the closer they are, panned left or
   right by where they are around you. Audio goes straight between browsers (WebRTC); this site's relay only passes the small
   connection messages (event "rtc") and never sees or stores any audio. On by default (2.19): every rider hears riders near them.
   The microphone starts muted (2.66.6; it started open before) and is only asked for once the rider opens it (the Mic button, V, or
   Settings); after that their choice is kept (cfg.lc = they chose). A rider who turns voice off in Settings stays off. If the
   microphone is blocked or missing the rider still hears everyone.
   The game calls GR_VOICE.tick() every frame and reads a few fields back; everything else lives in here. */
(function () {
  'use strict';
  var W = window, D = document, N = navigator;
  var AC = W.AudioContext || W.webkitAudioContext;
  var RTC = W.RTCPeerConnection || W.webkitRTCPeerConnection;
  var why = '';
  if (!(N.mediaDevices && N.mediaDevices.getUserMedia) || W.isSecureContext === false) why = 'insecure';
  else if (!AC || !RTC) why = 'nortc';
  var supported = !why;

  /* how far a voice carries (arena units; the arena is 900 wide), and the nearest part is full volume */
  var RANGES = [100, 180, 320];
  var DEF = { on: 1, live: 0, lc: 0, mic: '', lbl: '', vol: 100, range: 1, ec: 1, ns: 1, ag: 1, rly: 0 };
  var CONNECT_MS = 15000;

  function ld(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function sv(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function noop() {}
  var now = function () { return Date.now(); };
  function rand(n) {
    var s = 'abcdefghijklmnopqrstuvwxyz0123456789', a = '';
    for (var i = 0; i < n; i++) a += s[Math.floor(Math.random() * 36)];
    return a;
  }

  var cfg = (function () {
    var o = {}, k, j = {};
    try { j = JSON.parse(ld('gr-voice') || '{}') || {}; } catch (e) {}
    for (k in DEF) o[k] = DEF[k];
    for (k in DEF) if (typeof j[k] === typeof DEF[k]) o[k] = j[k];
    o.on = o.on ? 1 : 0;
    /* 2.66.6: open only if the rider opened it themselves (a saved "open" from before was just the old default) */
    o.lc = o.lc ? 1 : 0;
    o.live = o.lc && o.live ? 1 : 0;
    o.vol = Math.max(0, Math.min(100, Math.round(o.vol)));
    o.range = [0, 1, 2].indexOf(o.range) >= 0 ? o.range : 1;
    o.mic = /^[\w\-+=\/.:{}@#%~ ]{0,300}$/.test(o.mic) ? o.mic : '';
    o.lbl = String(o.lbl || '').replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 120);
    return o;
  })();
  function save() { sv('gr-voice', JSON.stringify(cfg)); }

  var V = {
    supported: supported, why: why, cfg: cfg, err: '', notice: '',
    onchange: null, onspeak: null,
    speakers: [], meSpeaking: false
  };

  /* ---- audio context shared by all voices ---- */
  var ctx = null, master = null, comp = null;
  function ensureCtx() {
    if (ctx || !AC) return ctx;
    try {
      ctx = new AC({ latencyHint: 'interactive' });
      master = ctx.createGain();
      master.gain.value = volGain();
      comp = ctx.createDynamicsCompressor();
      master.connect(comp);
      comp.connect(ctx.destination);
    } catch (e) { ctx = null; }
    return ctx;
  }
  function volGain() { return cfg.vol / 100 * 1.4; }
  function unlock() {
    if (!ctx) return;
    if (ctx.state === 'suspended' || ctx.state === 'interrupted') { try { var r = ctx.resume(); if (r && r.catch) r.catch(noop); } catch (e) {} }
  }
  ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'].forEach(function (ev) { addEventListener(ev, unlock, true); });

  function ui() { if (V.onchange) { try { V.onchange(); } catch (e) {} } }

  /* ---- microphone ---- */
  var mic = { stream: null, track: null, src: null, an: null, buf: null, key: '', p: null };
  var prev = false, active = false, activeAt = 0;
  function micKey() { return [cfg.mic, cfg.ec, cfg.ns, cfg.ag].join('|'); }
  function need() { return supported && !!cfg.on && (active || prev); }
  function classify(e) {
    var n = (e && e.name) || '';
    if (n === 'NotAllowedError' || n === 'SecurityError' || n === 'PermissionDeniedError') return 'denied';
    if (n === 'NotFoundError' || n === 'DevicesNotFoundError' || n === 'OverconstrainedError') return 'nomic';
    if (n === 'NotReadableError' || n === 'TrackStartError' || n === 'AbortError') return 'busy';
    return 'fail';
  }
  function release() {
    var m = mic;
    if (m.stream) { try { m.stream.getTracks().forEach(function (t) { t.onended = null; t.stop(); }); } catch (e) {} }
    if (m.src) { try { m.src.disconnect(); } catch (e) {} }
    mic.stream = mic.track = mic.src = mic.an = mic.buf = null;
    mic.key = '';
    V.meSpeaking = false;
    applySend();
  }
  function acquire() {
    if (!supported || !cfg.on) return Promise.resolve(false);
    if (mic.p) return mic.p;
    if (mic.track && mic.track.readyState === 'live' && mic.key === micKey()) return Promise.resolve(true);
    release();
    var base = { echoCancellation: !!cfg.ec, noiseSuppression: !!cfg.ns, autoGainControl: !!cfg.ag, channelCount: 1 };
    function ask(a) { return N.mediaDevices.getUserMedia({ audio: a, video: false }); }
    var first = base;
    if (cfg.mic) { first = {}; for (var k in base) first[k] = base[k]; first.deviceId = { exact: cfg.mic }; }
    var tried = ask(first).catch(function (e) {
      if (cfg.mic && classify(e) === 'nomic') {
        /* the saved microphone id is not there. Some browsers hand out new device ids each session, so look for the same microphone by
           name. If it is really gone, use the default one for now but keep the choice, so it comes back when the device does. */
        var dflt = function () { V.notice = 'Your chosen microphone was not found, so the default one is used.'; return ask(base); };
        return V.devices().then(function (list) {
          var m = cfg.lbl && list.filter(function (d) { return d.label === cfg.lbl && d.id !== cfg.mic; })[0];
          if (!m) return dflt();
          cfg.mic = m.id;
          save();
          var f = {};
          for (var k in base) f[k] = base[k];
          f.deviceId = { exact: m.id };
          return ask(f).catch(dflt);
        });
      }
      throw e;
    });
    mic.p = tried.then(function (st) {
      mic.p = null;
      if (!need()) { try { st.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {} ui(); return false; }
      mic.stream = st;
      mic.track = st.getAudioTracks()[0] || null;
      mic.key = micKey();
      V.err = '';
      if (cfg.mic && mic.track && mic.track.getSettings) {
        var cur = mic.track.getSettings().deviceId || cfg.mic;
        V.devices().then(function (list) { var m = list.filter(function (d) { return d.id === cur; })[0]; if (m && m.label && cfg.lbl !== m.label) { cfg.lbl = m.label; save(); } });
      }
      if (mic.track) {
        mic.track.onended = function () {
          if (mic.track && mic.track.readyState === 'ended') { release(); V.err = 'lost'; ui(); }
        };
        try {
          ensureCtx();
          if (ctx) {
            mic.src = ctx.createMediaStreamSource(st);
            mic.an = ctx.createAnalyser();
            mic.an.fftSize = 512;
            mic.buf = new Uint8Array(mic.an.fftSize);
            mic.src.connect(mic.an);
          }
        } catch (e) {}
      }
      applySend();
      ui();
      return !!mic.track;
    }, function (e) {
      mic.p = null;
      V.err = classify(e);
      ui();
      return false;
    });
    return mic.p;
  }
  function level(an, buf) {
    if (!an || !buf) return 0;
    an.getByteTimeDomainData(buf);
    var s = 0;
    for (var i = 0; i < buf.length; i++) { var v = (buf[i] - 128) / 128; s += v * v; }
    return Math.sqrt(s / buf.length);
  }
  /* 0..1, how loud the microphone is right now (for the level meter in Settings) */
  V.level = function () { return mic.track && cfg.live ? Math.min(1, level(mic.an, mic.buf) * 3) : 0; };
  /* the same, but also while muted (so the game can tell you that you are talking while muted) */
  V.rawLevel = function () { return mic.track ? Math.min(1, level(mic.an, mic.buf) * 3) : 0; };
  V.micState = function () {
    if (!cfg.on) return 'off';
    if (V.err === 'denied' || V.err === 'nomic' || V.err === 'busy' || V.err === 'lost' || V.err === 'fail') return 'none';
    return cfg.live ? 'live' : 'muted';
  };

  /* who the microphone is sent to: nobody while muted or not riding */
  function applySend() {
    var tk = active && cfg.live && mic.track && mic.track.readyState === 'live' ? mic.track : null;
    peers.forEach(function (p) {
      if (p.sender && p.sent !== tk) { p.sent = tk; try { p.sender.replaceTrack(tk).catch(noop); } catch (e) {} }
    });
  }

  /* ---- connection settings: STUN always, plus a relay (TURN) server when this site has one set up ---- */
  var ice = null, iceP = null, iceAt = 0;
  var STUN = [{ urls: 'stun:stun.cloudflare.com:3478' }];
  function getIce() {
    if (ice && now() - iceAt < 20 * 60000) return Promise.resolve(ice);
    if (iceP) return iceP;
    var done = function (v) { ice = v; iceAt = now(); iceP = null; ui(); return v; };
    var fb = { servers: STUN, turn: false };
    iceP = new Promise(function (res) {
      var tm = setTimeout(function () { res(fb); }, 3500);
      try {
        fetch('/turn', { cache: 'no-store' }).then(function (r) { return r.status === 200 ? r.json() : null; }).then(function (j) {
          clearTimeout(tm);
          res(j && Array.isArray(j.iceServers) && j.iceServers.length ? { servers: j.iceServers.slice(0, 6), turn: true } : fb);
        }, function () { clearTimeout(tm); res(fb); });
      } catch (e) { clearTimeout(tm); res(fb); }
    }).then(done);
    return iceP;
  }
  V.turn = function () { return !!(ice && ice.turn); };

  /* ---- per-rider connections ---- */
  var peers = new Map();
  var ch = null, offSig = null, myId = null;
  var logs = [];
  function log(m) { logs.push(((now() % 100000) / 1000).toFixed(1) + ' ' + m); if (logs.length > 60) logs.shift(); }

  function sig(p, body) {
    if (!ch) return;
    body.to = p.id;
    body.g = p.gen;
    log('tx ' + (body.o ? 'offer' : body.a ? 'answer' : body.c ? 'cand' : 'bye') + ' to ' + p.id);
    try { ch.emit('rtc', body).catch(function (e) { log('tx failed ' + (e && e.message)); }); } catch (e) {}
  }
  function mkPeer(id) {
    var p = { id: id, by: '', nm: '', pc: null, gen: '', role: '', sender: null, sent: undefined, cq: [], rd: false, nc: 0, fail: 0, cool: 0,
      ct: 0, dt: 0, at: 0, far: 0, ok: false, pend: null, pendC: null, pendT: 0, why: '', d: 1e9, st: null, el: null, src: null, lp: null, gn: null, pn: null, an: null, buf: null,
      vol: 0, spk: false, spkT: 0, lastAudio: 0, up: false };
    peers.set(id, p);
    return p;
  }
  function dropAudio(p) {
    try { if (p.src) p.src.disconnect(); } catch (e) {}
    try { if (p.pn) p.pn.disconnect(); } catch (e) {}
    try { if (p.gn) p.gn.disconnect(); } catch (e) {}
    try { if (p.lp) p.lp.disconnect(); } catch (e) {}
    if (p.el) { try { p.el.pause(); p.el.srcObject = null; } catch (e) {} }
    p.src = p.lp = p.gn = p.pn = p.an = p.buf = p.el = p.st = null;
    p.spk = false;
  }
  /* end the connection to one rider (bye: tell them, so they stop at once) */
  function closePeer(p, bye) {
    clearTimeout(p.ct);
    clearTimeout(p.dt);
    clearTimeout(p.at);
    var pc = p.pc;
    if (pc && bye && p.gen) sig(p, { b: 1 });
    p.pc = null;
    p.sender = null;
    p.sent = undefined;
    p.cq = [];
    p.rd = false;
    p.nc = 0;
    p.up = false;
    p.far = 0;
    if (pc) {
      pc.onicecandidate = pc.ontrack = pc.onconnectionstatechange = null;
      try { pc.close(); } catch (e) {}
    }
    dropAudio(p);
  }
  function closeAll(bye) {
    peers.forEach(function (p) { closePeer(p, bye); });
    peers.clear();
    V.speakers = [];
  }
  function failPeer(p, why) {
    closePeer(p, true);
    p.why = why || '';
    log('fail ' + p.id + ' ' + p.why);
    p.fail++;
    p.cool = now() + Math.min(60000, 4000 * Math.pow(2, Math.min(p.fail - 1, 4)));
  }

  function mkPc(p) {
    var iceNow = ice || { servers: STUN, turn: false };
    var pc = new RTC({ iceServers: iceNow.servers, iceTransportPolicy: cfg.rly && iceNow.turn ? 'relay' : 'all', bundlePolicy: 'max-bundle' });
    p.pc = pc;
    p.rd = false;
    p.cq = [];
    p.nc = 0;
    p.up = false;
    pc.onicecandidate = function (e) {
      if (p.pc !== pc || !e.candidate) return;
      var c = e.candidate.candidate;
      if (!c || / tcp /i.test(c) || p.nc >= 14) return; /* UDP is enough; keep the messages few */
      p.nc++;
      sig(p, { c: c });
    };
    pc.ontrack = function (e) { if (p.pc === pc) hook(p, e); };
    pc.onconnectionstatechange = function () {
      if (p.pc !== pc) return;
      var s = pc.connectionState;
      if (s === 'connected') { p.up = true; p.fail = 0; clearTimeout(p.ct); clearTimeout(p.dt); ui(); }
      else if (s === 'failed') failPeer(p, 'ice failed');
      else if (s === 'disconnected') {
        clearTimeout(p.dt);
        p.dt = setTimeout(function () { if (p.pc === pc && pc.connectionState !== 'connected') failPeer(p, 'lost'); }, 6000);
      }
    };
    clearTimeout(p.ct);
    p.ct = setTimeout(function () { if (p.pc === pc && !p.up) failPeer(p, 'timeout'); }, CONNECT_MS);
    return pc;
  }
  function flushCands(p, pc) {
    var q = p.cq;
    p.cq = [];
    q.forEach(function (c) { try { pc.addIceCandidate({ candidate: c, sdpMLineIndex: 0 }).catch(noop); } catch (e) {} });
  }
  function sendTrack() { return active && cfg.live && mic.track && mic.track.readyState === 'live' ? mic.track : null; }

  /* the rider with the lower id makes the offer; the other answers (so two riders never offer at once) */
  function startOffer(p) {
    if (p.pc || !ice) return;
    p.gen = rand(8);
    p.role = 'o';
    var pc;
    try { pc = mkPc(p); } catch (e) { p.pc = null; return; }
    var tk = sendTrack(), tr;
    try { tr = tk ? pc.addTransceiver(tk, { direction: 'sendrecv' }) : pc.addTransceiver('audio', { direction: 'sendrecv' }); }
    catch (e) { failPeer(p, 'transceiver'); return; }
    p.sender = tr.sender;
    p.sent = tk;
    clearTimeout(p.at);
    p.at = setTimeout(function () { if (p.pc === pc && !p.rd) failPeer(p, 'no answer'); }, 6000);
    pc.createOffer().then(function (o) { return p.pc === pc ? pc.setLocalDescription(o) : null; }).then(function () {
      if (p.pc === pc && pc.localDescription) sig(p, { o: pc.localDescription.sdp });
    }).catch(function (e) { if (p.pc === pc) failPeer(p, 'offer ' + (e && e.message)); });
  }
  function onOffer(p, d) {
    if (p.pc && p.gen === d.g) { log('dup offer'); return; } /* a repeat */
    var R = RANGES[cfg.range];
    if (p.d > R * 1.8 + 60) { log('decline offer, d=' + Math.round(p.d)); p.gen = d.g; sig(p, { b: 1 }); p.gen = ''; p.cool = now() + 6000; return; } /* too far for me to hear: say so, they try later */
    if (p.pc) closePeer(p, false);
    p.gen = d.g;
    p.role = 'a';
    var pc;
    try { pc = mkPc(p); } catch (e) { p.pc = null; return; }
    if (p.pendC) { p.cq = p.pendC; p.pendC = null; }
    pc.setRemoteDescription({ type: 'offer', sdp: d.o }).then(function () {
      if (p.pc !== pc) return null;
      p.rd = true;
      flushCands(p, pc);
      var tr = pc.getTransceivers()[0];
      if (!tr) throw new Error('no audio');
      try { tr.direction = 'sendrecv'; } catch (e) {}
      p.sender = tr.sender;
      var tk = sendTrack();
      p.sent = tk;
      return tk ? tr.sender.replaceTrack(tk) : null;
    }).then(function () { return p.pc === pc ? pc.createAnswer() : null; })
      .then(function (a) { return a && p.pc === pc ? pc.setLocalDescription(a) : null; })
      .then(function () { if (p.pc === pc && pc.localDescription) sig(p, { a: pc.localDescription.sdp }); })
      .catch(function (e) { if (p.pc === pc) failPeer(p, 'answer ' + (e && e.message)); });
  }
  function onSig(m) {
    if (!m || m.isMe || !m.data || typeof m.data !== 'object') return;
    if (!active) { log('rx while idle'); return; }
    var d = m.data, id = m.peer;
    if (typeof id !== 'string' || typeof d.g !== 'string') return;
    var p = peers.get(id);
    log('rx ' + (d.o ? 'offer' : d.a ? 'answer' : d.c ? 'cand' : 'bye') + ' from ' + id + (p ? ' ok=' + p.ok + ' gen=' + p.gen + '/' + d.g : ' (new)'));
    if (typeof d.o === 'string') {
      if (id > myId) return; /* only the lower id offers; ignore a wrong-way offer */
      if (!p) p = mkPeer(id);
      if (!p.ok) { p.pend = d; p.pendT = now(); log('offer waits'); return; } /* not matched to a riding rider yet; the next tick looks again */
      if (!ice) getIce().then(function () { if (peers.get(id) === p && p.ok) onOffer(p, d); }); else onOffer(p, d);
    } else if (p && p.pend && p.pend.g === d.g && typeof d.c === 'string') {
      if (!p.pendC) p.pendC = [];
      if (p.pendC.length < 24) p.pendC.push(d.c); /* the offer is still waiting for its rider to show up in the list: keep its candidates */
    } else if (!p || p.gen !== d.g) {
      return;
    } else if (typeof d.a === 'string') {
      var pc = p.pc;
      if (p.role === 'o' && pc && pc.signalingState === 'have-local-offer') {
        pc.setRemoteDescription({ type: 'answer', sdp: d.a }).then(function () { if (p.pc === pc) { p.rd = true; flushCands(p, pc); } }).catch(function (e) { if (p.pc === pc) failPeer(p, 'setanswer ' + (e && e.message)); });
      }
    } else if (typeof d.c === 'string') {
      if (!p.pc) return;
      if (!p.rd) { if (p.cq.length < 24) p.cq.push(d.c); }
      else { try { p.pc.addIceCandidate({ candidate: d.c, sdpMLineIndex: 0 }).catch(noop); } catch (e) {} }
    } else if (d.b) {
      closePeer(p, false);
      p.cool = now() + 8000;
    }
  }

  /* a rider's sound arrives: voice -> lowpass (muffled when far) -> volume by distance -> left/right -> master */
  function hook(p, e) {
    var st = e.streams && e.streams[0] ? e.streams[0] : null;
    if (!st) { try { st = new MediaStream([e.track]); } catch (x) { return; } }
    if (p.st === st && p.src) return;
    dropAudio(p);
    p.st = st;
    /* some browsers only feed a remote stream into Web Audio while it is also attached to a (muted) media element */
    try { var a = new Audio(); a.muted = true; a.srcObject = st; var pr = a.play(); if (pr && pr.catch) pr.catch(noop); p.el = a; } catch (x) {}
    ensureCtx();
    if (!ctx) return;
    try {
      p.src = ctx.createMediaStreamSource(st);
      p.lp = ctx.createBiquadFilter();
      p.lp.type = 'lowpass';
      p.lp.frequency.value = 16000;
      p.gn = ctx.createGain();
      p.gn.gain.value = 0;
      p.an = ctx.createAnalyser();
      p.an.fftSize = 512;
      p.buf = new Uint8Array(p.an.fftSize);
      p.src.connect(p.an);
      p.src.connect(p.lp);
      p.lp.connect(p.gn);
      if (ctx.createStereoPanner) { p.pn = ctx.createStereoPanner(); p.gn.connect(p.pn); p.pn.connect(master); } else p.gn.connect(master);
      p.vol = 0;
    } catch (x) { dropAudio(p); }
  }

  /* ---- the channel the game is using (public arena, or a private match) ---- */
  function attach(r) {
    if (offSig) { try { offSig(); } catch (e) {} offSig = null; }
    closeAll(true);
    ch = r || null;
    if (ch && typeof ch.on === 'function') offSig = ch.on('rtc', onSig);
  }
  function activate() {
    active = true;
    activeAt = now();
    ensureCtx();
    unlock();
    getIce();
    if (cfg.live) acquire(); /* 2.66.6: a muted rider is not asked for the microphone */
  }
  function deactivate() {
    active = false;
    closeAll(true);
    applySend();
    if (!prev) release();
    if (V.speakers.length) { V.speakers = []; if (V.onspeak) { try { V.onspeak(V.speakers); } catch (e) {} } }
    ui();
  }

  var lastT = 0, lastSp = 0, spKey = '';
  /* every frame from the game: o = { room, me, run, x, z, va, remotes, muted }  (cheap: real work about 20 times a second) */
  V.tick = function (o) {
    if (!supported) return;
    var want = !!cfg.on && !!o.run && !!o.room && !!o.me, target = want ? o.room : null;
    if (target !== ch) attach(target);
    if (!want) { if (active) deactivate(); return; }
    myId = o.me;
    if (!active) activate();
    var t = now();
    if (t - lastT < 50) return;
    lastT = t;
    var R = RANGES[cfg.range], inner = R * 0.25, ca = Math.cos(o.va), sa = Math.sin(o.va), seen = new Set();
    o.remotes.forEach(function (c) {
      var id = c.peer;
      if (!id || !c.p) return;
      seen.add(id);
      var p = peers.get(id) || mkPeer(id);
      p.by = c.by || '';
      p.nm = c.nm || 'Rider';
      var dx = c.p.x - o.x, dz = c.p.z - o.z, d = Math.sqrt(dx * dx + dz * dz);
      p.d = d;
      p.ok = !!c.vc && !(c.by && o.muted && o.muted.has(c.by));
      if (!p.ok) { p.pend = null; p.pendC = null; if (p.pc) closePeer(p, true); return; }
      if (p.pend && t - p.pendT > 6000) { p.pend = null; p.pendC = null; }
      if (p.pend && !p.pc) { var pd = p.pend; if (ice) { p.pend = null; onOffer(p, pd); } else getIce(); }
      if (p.pc) {
        if (d > R * 1.8 + 60) { if (!p.far) p.far = t; else if (t - p.far > 4000) { closePeer(p, true); p.cool = t + 3000; return; } } else p.far = 0;
      } else if (d < R * 1.25 + 30 && t >= p.cool && myId < id && t - activeAt > 800) startOffer(p); /* wait a moment so our own "voice on" flag reaches the relay before the offer does */
      if (!p.gn) return;
      var g = d <= inner ? 1 : d >= R ? 0 : Math.pow(1 - (d - inner) / (R - inner), 2);
      var lt = dx * ca - dz * sa; /* positive = to the left of where you are looking */
      var pan = d > 1 ? -lt / d * Math.min(1, d / 30) * 0.85 : 0;
      var tc = ctx.currentTime;
      p.gn.gain.setTargetAtTime(g, tc, 0.06);
      p.lp.frequency.setTargetAtTime(600 + 15400 * Math.sqrt(g), tc, 0.1);
      if (p.pn) p.pn.pan.setTargetAtTime(pan, tc, 0.06);
      p.vol = g;
    });
    peers.forEach(function (p, id) { if (!seen.has(id)) { closePeer(p, false); peers.delete(id); } });
    /* who is talking (louder than a whisper and close enough to hear), about 8 times a second */
    if (t - lastSp >= 120) {
      lastSp = t;
      var names = [], me = mic.track && cfg.live && level(mic.an, mic.buf) > 0.015;
      peers.forEach(function (p) {
        if (!p.an) return;
        var l = level(p.an, p.buf);
        if (l > 0.02) { p.spkT = t; }
        p.spk = t - p.spkT < 450 && p.vol > 0.03;
        if (p.spk) names.push(p.nm);
      });
      var key = names.join('|') + (me ? '+' : '');
      V.meSpeaking = !!me;
      if (key !== spKey) { spKey = key; V.speakers = names.slice(0, 5); if (V.onspeak) { try { V.onspeak(V.speakers, !!me); } catch (e) {} } }
    }
  };

  /* ---- what Settings and the HUD button call ---- */
  V.set = function (k, v) {
    if (!(k in DEF) || k === 'on') return;
    cfg[k] = typeof DEF[k] === 'number' && typeof v === 'boolean' ? (v ? 1 : 0) : v;
    if (k === 'live') cfg.lc = 1;
    save();
    if (k === 'vol' && master && ctx) master.gain.setTargetAtTime(volGain(), ctx.currentTime, 0.03);
    else if (k === 'live') { applySend(); if (cfg.live && !mic.track && need()) acquire(); }
    else if (k === 'mic' || k === 'ec' || k === 'ns' || k === 'ag') {
      if (k === 'mic') { cfg.lbl = ''; if (v) V.devices().then(function (list) { var m = list.filter(function (d) { return d.id === cfg.mic; })[0]; if (m && m.label) { cfg.lbl = m.label; save(); } }); }
      if (need()) { release(); if (cfg.live) acquire(); }
    }
    else if (k === 'rly') closeAll(true);
    ui();
  };
  /* turning voice on must happen inside a click or tap, so the browser lets us ask for the microphone and start sound */
  V.enable = function () {
    if (!supported) return Promise.resolve(false);
    cfg.on = 1;
    save();
    ensureCtx();
    unlock();
    getIce();
    var p = cfg.live ? acquire() : Promise.resolve(true);
    ui();
    return p;
  };
  V.disable = function () {
    cfg.on = 0;
    save();
    if (active) deactivate();
    release();
    V.err = '';
    V.notice = '';
    ui();
  };
  V.toggleMic = function () {
    if (!cfg.on) return;
    V.set('live', cfg.live ? 0 : 1);
  };
  /* Settings is open: hold the microphone so the level meter works, even before a ride */
  V.preview = function (on) {
    prev = !!on;
    if (prev && cfg.on) { ensureCtx(); if (cfg.live) acquire(); }
    else if (!prev && !active) release();
  };
  V.devices = function () {
    if (!supported || !N.mediaDevices.enumerateDevices) return Promise.resolve([]);
    return N.mediaDevices.enumerateDevices().then(function (l) {
      var o = [], n = 0;
      l.forEach(function (d) {
        if (d.kind !== 'audioinput' || d.deviceId === 'default' || d.deviceId === 'communications') return;
        n++;
        o.push({ id: d.deviceId, label: d.label || 'Microphone ' + n });
      });
      return o;
    }, function () { return []; });
  };
  /* a plain-data look inside, for the automated tests and for debugging in the browser console */
  V.debug = function () {
    var l = [];
    peers.forEach(function (p) {
      l.push({ id: p.id, nm: p.nm, role: p.role, up: p.up, state: p.pc ? p.pc.connectionState : 'none', d: Math.round(p.d), gain: p.gn ? p.gn.gain.value : null,
        pan: p.pn ? p.pn.pan.value : null, lp: p.lp ? Math.round(p.lp.frequency.value) : null, vol: p.vol, spk: p.spk, sending: !!p.sent, fail: p.fail, why: p.why });
    });
    return { active: active, ctx: ctx ? ctx.state : 'none', ice: ice ? (ice.turn ? 'turn' : 'stun') : 'none', peers: l,
      log: logs.slice(-30), tracks: mic.stream ? mic.stream.getTracks().map(function (t) { return t.readyState + (t.enabled ? '' : ' disabled'); }) : [],
      device: mic.track && mic.track.getSettings ? mic.track.getSettings().deviceId || '' : '' };
  };
  V.active = function () { return active; };
  V.on = function () { return supported && !!cfg.on && active; };
  V.connected = function () { var n = 0; peers.forEach(function (p) { if (p.up) n++; }); return n; };
  V.range = function () { return RANGES[cfg.range]; };
  V.rangeNames = ['Near', 'Normal', 'Far'];
  V.errText = function () {
    return { denied: 'Microphone blocked. Allow it in your browser (the lock icon by the address), then turn voice off and on again. You can still hear others.',
      nomic: 'No microphone found. You can still hear others.', busy: 'The microphone is in use by another app. You can still hear others.',
      lost: 'The microphone was disconnected. Pick it again or plug it back in.', fail: 'Could not start the microphone. You can still hear others.' }[V.err] || '';
  };
  if (supported && N.mediaDevices.addEventListener) N.mediaDevices.addEventListener('devicechange', ui);
  addEventListener('pagehide', function () { closeAll(true); release(); });
  D.addEventListener('visibilitychange', function () {
    if (D.hidden) return;
    unlock();
    if (need() && cfg.live && (!mic.track || mic.track.readyState !== 'live') && !mic.p) acquire();
  });

  W.GR_VOICE = V;
})();

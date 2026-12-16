/* Grid Runner live client: gives the game the same "window.claude" room calls it uses inside Claude, but over a plain
   WebSocket to this site's own relay (src/worker.js). Handles reconnecting, connection status and the private-match rooms.
   The game code is not changed for this: build.mjs puts this script in front of it. */
(function () {
  'use strict';
  var W = window;
  var MIN_GAP = 30; /* presence is sent at most about 33 times a second; the game decides how often it actually sends (every 30 to 50 ms) */
  var URGENT_GAP = 12; /* a turn or a crash may go out this soon after the last presence */
  var SHARDS = 6; /* public arenas main-1 .. main-6; a full one sends newcomers to the next */
  var HELLO_WAIT = 7000;

  function ld(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function sv(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function rand(n) {
    var a = '', s = 'abcdefghijklmnopqrstuvwxyz0123456789';
    try {
      var b = crypto.getRandomValues(new Uint8Array(n));
      for (var i = 0; i < n; i++) a += s[b[i] % 36];
    } catch (e) { for (var j = 0; j < n; j++) a += s[Math.floor(Math.random() * 36)]; }
    return a;
  }

  W.GR_LIVE = true;

  /* who am I: a random id kept in this browser (used for "mute", not a login), and a default rider name */
  var uid = ld('gr-uid');
  if (!/^[a-z0-9]{8,24}$/.test(uid || '')) { uid = rand(16); sv('gr-uid', uid); }
  var fresh = ld('gr-name') === null; /* first visit in this browser */
  if (fresh) sv('gr-name', 'Rider' + (1000 + Math.floor(Math.random() * 9000)));

  /* a shared link like  https://site/?m=K7M2Q  opens that private match's lobby */
  try {
    var q = new URLSearchParams(location.search), mc = (q.get('m') || '').toUpperCase();
    if (/^[A-HJ-NP-Z2-9]{4,8}$/.test(mc)) sv('gr-join', mc);
    /* and  https://site/?s=K7M2Q  opens the scheduled tournaments with that one highlighted (the sign-up link in Discord) */
    var sc = (q.get('s') || '').toUpperCase();
    if (/^[A-HJ-NP-Z2-9]{5}$/.test(sc)) sv('gr-tq', sc);
    if ((q.has('m') || q.has('s')) && history.replaceState) history.replaceState(null, '', location.pathname);
  } catch (e) {}

  /* connection status, shown by the game as a dot and (when not healthy) words */
  var NET = (W.GR_NET = { state: 'connecting', shard: 1 });
  function setNet(st) {
    if (NET.state === st) return;
    NET.state = st;
    try { W.dispatchEvent(new Event('grnet')); } catch (e) {}
  }

  function wsBase() {
    if (W.GR_WS) return W.GR_WS;
    return (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws';
  }
  var now = function () { return Date.now(); };
  /* 2.73: the owner (Cook; the same id as src/owner.js). The id is public. Only the owner's own browser proves it, by sending its private
     key to each room it is in ({ t: 'o', k }); the arena hashes it and puts the Owner tag (ow: 1) on that rider's presence. */
  var OWN = { ids: ['85d4b1887c74fe34'], me: false, k: '' };
  W.GR_OWN = { ids: OWN.ids.slice(), me: function () { return OWN.me; },
    /* 2.74: the Admin panel's calls (src/admin.js); the server checks the key, this only saves a pointless request */
    call: function (body) {
      if (!OWN.me) return Promise.resolve({ s: 403, j: { e: 'owner' } });
      var o = { k: lbCur };
      for (var x in body) o[x] = body[x];
      return fetch('/admin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store', body: JSON.stringify(o) })
        .then(function (r) { return r.json().then(function (j) { return { s: r.status, j: j || {} }; }, function () { return { s: r.status, j: {} }; }); });
    } };

  function Room(name, root) {
    this.name = name;
    this.root = root;
    this.h = {};
    this.subs = new Set();
    this.pres = {};
    this.pend = {};
    this.sent = {};
    this.rem = new Map();
    this.myId = null;
    this.arr = [];
    this.ws = null;
    this.left = false;
    this.fails = 0;
    this.tried = 0;
    this.everOn = false;
    this.shard = 1;
    this.lastPresence = 0;
    this.lastRecv = 0;
    this.ft = 0;
    this.rt = 0;
    this.nq = 0;
    this.t0 = 0;
    this.lastPing = 0;
    this.conns = 0;
    this.kt = setInterval(this.tick.bind(this), 4000);
    this.pt = setInterval(this.pingNow.bind(this), 1500);
    this.pingAt = 0;
    this.rtt = 0; /* smoothed round trip to the relay, in ms (0 until measured) */
    this.jit = 0; /* how much the round trip varies, in ms */
    this.waiters = [];
    this.kids = new Set();
  }
  var R = Room.prototype;
  var rideFields = ['me','ai','mc','ac','jp','br','ib','mn','pu','ph','lz','wi','sz','ax','am','sd'];

  R.open = function () { return !!this.ws && this.ws.readyState === 1 && this.myId !== null; };
  R.target = function () { return this.root ? 'main-' + this.shard : this.name; };

  /* ---- what the game reads ---- */
  R.peers = function () { return this.arr; };
  R.rebuild = function () {
    var a = [];
    if (this.myId !== null) a.push({ peer: this.myId, kind: 'viewer', isMe: true, sameTab: true, by: uid, presence: this.pres });
    this.rem.forEach(function (p) { a.push(p); });
    this.arr = a;
  };
  R.notify = function () {
    var self = this;
    if (self.nq) return;
    self.nq = 1;
    Promise.resolve().then(function () {
      self.nq = 0;
      self.rebuild();
      var ch = { peers: self.arr };
      self.subs.forEach(function (fn) { try { fn(ch); } catch (e) { try { console.error(e); } catch (x) {} } });
    });
  };
  R.onPeers = function (fn) {
    var self = this;
    self.subs.add(fn);
    Promise.resolve().then(function () { if (self.subs.has(fn)) { try { fn({ peers: self.arr }); } catch (e) {} } });
    return function () { self.subs.delete(fn); };
  };
  R.on = function (topic, fn) {
    var set = this.h[topic] || (this.h[topic] = new Set());
    set.add(fn);
    return function () { set.delete(fn); };
  };
  R.fire = function (topic, msg) {
    var set = this.h[topic];
    if (!set) return;
    set.forEach(function (fn) { try { fn(msg); } catch (e) { try { console.error(e); } catch (x) {} } });
  };

  /* ---- what the game does ---- */
  R.presence = function (patch, opts) {
    if (!patch || typeof patch !== 'object') return Promise.resolve();
    var chg = false;
    for (var k in patch) {
      if (k !== 'me' && k !== 'ai' && JSON.stringify(this.pres[k]) !== JSON.stringify(patch[k])) chg = true;
      this.pres[k] = patch[k];
      this.pend[k] = 1;
    }
    if (chg && this.myId !== null) this.notify();
    this.sched(!!(opts && opts.urgent));
    return Promise.resolve();
  };
  /* send now when the last presence is old enough, otherwise on a timer; an urgent update (a turn, a crash) may overtake a timer that is waiting longer */
  R.sched = function (urgent) {
    var self = this;
    if (!self.open()) return;
    var wait = (urgent ? URGENT_GAP : MIN_GAP) - (now() - self.lastPresence);
    if (wait <= 0) {
      if (self.ft) { clearTimeout(self.ft); self.ft = 0; }
      self.flush();
      return;
    }
    if (self.ft) {
      if (!urgent || self.ftDue <= now() + wait) return;
      clearTimeout(self.ft);
    }
    self.ftDue = now() + wait;
    self.ft = setTimeout(function () { self.ft = 0; self.flush(); }, wait);
  };
  R.flush = function () {
    if (!this.open()) return;
    var out = {}, any = false;
    for (var k in this.pend) {
      var s = JSON.stringify(this.pres[k]);
      if (s !== this.sent[k]) { out[k] = this.pres[k] === undefined ? null : this.pres[k]; this.sent[k] = s; any = true; }
    }
    this.pend = {};
    /* The relay budgets positions separately from events and pings. A ping
       just before a turn must not restart the position timer. */
    if (any && this.tx({ t: 'p', d: out, round: this.root && (out.me || out.ai) ? this.round : undefined })) this.lastPresence = now();
  };
  R.tx = function (obj) {
    if (!this.ws || this.ws.readyState !== 1) return false;
    try { this.ws.send(JSON.stringify(obj)); return true; } catch (e) { return false; }
  };
  R.emit = function (topic, data) {
    var self = this;
    if (!self.open()) return Promise.reject(new Error('offline'));
    if (!self.tx({ t: 'e', k: topic, d: data })) return Promise.reject(new Error('offline'));
    /* the game expects to hear its own events too (killfeed, "go") */
    Promise.resolve().then(function () { self.fire(topic, { data: data, peer: self.myId, isMe: true, sameTab: true, by: uid }); });
    return Promise.resolve();
  };
  R.join = function (name) {
    var self = this;
    name = String(name || '').toLowerCase();
    if (!/^lb-[a-z0-9]{4,8}$/.test(name)) return Promise.reject(new Error('bad room'));
    if (W.navigator && navigator.onLine === false) return Promise.reject(new Error('offline'));
    var sub = new Room(name, false);
    self.kids.add(sub);
    var origLeave = sub.leave;
    sub.leave = function () { self.kids.delete(sub); return origLeave.call(sub); };
    sub.connect();
    return new Promise(function (res, rej) {
      var tm = setTimeout(function () { sub.leave(); rej(new Error('timeout')); }, HELLO_WAIT);
      sub.waiters.push({ ok: function () { clearTimeout(tm); res(sub); }, no: function (e) { clearTimeout(tm); sub.leave(); rej(e); } });
    });
  };
  /* move this connection to another public arena (joining a friend); a full arena still sends the rider on to the next one */
  R.hop = function (n) {
    n = n | 0;
    if (!this.root || n < 1 || n > SHARDS || this.left) return;
    if (this.shard === n && this.ws) return;
    this.shard = n;
    this.roundShard = undefined; /* A full destination can route back to the same round. Always read its layout again. */
    this.layout = 0;
    this.rtt = this.jit = this.pingAt = 0; /* a different arena needs its own measurement */
    this.tried = 0;
    clearTimeout(this.rt);
    this.rt = 0;
    var ws = this.ws;
    this.ws = null;
    if (ws) { ws.onopen = ws.onmessage = ws.onclose = ws.onerror = null; try { ws.close(1000); } catch (e) {} }
    clearTimeout(this.ft);
    this.ft = 0;
    var had = this.myId !== null || this.rem.size > 0;
    this.myId = null;
    this.rem.clear();
    if (had) this.notify();
    this.connect();
  };
  R.leave = function () {
    if (this.left) return Promise.resolve();
    this.left = true;
    clearInterval(this.kt);
    clearInterval(this.pt);
    clearTimeout(this.rt);
    clearTimeout(this.ft);
    this.kids.forEach(function (k) { k.leave(); });
    var ws = this.ws;
    this.ws = null;
    if (ws) { ws.onopen = ws.onmessage = ws.onclose = ws.onerror = null; try { ws.close(1000); } catch (e) {} }
    this.rem.clear();
    this.myId = null;
    if (!this.root) this.fire('roomClosed', {});
    this.subs.clear();
    var w = this.waiters;
    this.waiters = [];
    w.forEach(function (x) { x.no(new Error('left')); });
    return Promise.resolve();
  };

  /* round trip to the relay: a small keepalive every few seconds, timed when its answer comes back */
  R.pingNow = function () {
    if (this.left || !this.open() || document.hidden) return;
    var t = now();
    if (this.pingAt && t - this.pingAt < 5000) return;
    this.pingAt = t;
    this.tx({ t: 'k' });
  };

  /* ---- connection ---- */
  R.connect = function () {
    var self = this;
    if (self.left || self.ws) return;
    var ws;
    try { ws = new WebSocket(wsBase() + '?r=' + encodeURIComponent(self.target()) + '&grid=2'); } catch (e) { self.lost(null, 0); return; }
    self.ws = ws;
    self.conns++;
    self.t0 = now();
    ws.onopen = function () {
      if (self.ws !== ws) return;
      self.lastRecv = now();
      self.sent = {};
      var full = {};
      for (var k in self.pres) { if (self.root && rideFields.indexOf(k) >= 0) continue; full[k] = self.pres[k]; self.sent[k] = JSON.stringify(self.pres[k]); }
      self.pend = {};
      try { ws.send(JSON.stringify({ t: 'h', u: uid, p: full })); ws.send(JSON.stringify({ t: 'o', k: lbCur })); self.lastPresence = now(); } catch (e) {}
    };
    ws.onmessage = function (ev) { if (self.ws === ws) self.rx(ev.data); };
    ws.onclose = function (ev) { if (self.ws === ws) self.lost(ws, ev.code); };
    ws.onerror = function () {};
  };
  function mkPeer(id, by, p) { return { peer: id, kind: 'viewer', isMe: false, sameTab: false, by: by || '', presence: p || {} }; }
  /* Public matches use the previous result's timestamp as their id. Never retag queued scores from an earlier match. */
  R.setRound = function (d, welcome) {
    if (!this.root || !d) return;
    var same = this.roundShard === this.shard;
    if (same && d.id <= this.round) return;
    this.roundShard = this.shard;
    this.round = d.id;
    this.layout = d.layout === 1 || d.layout === 2 ? d.layout : 0;
    /* Do not let a buffered position, mine, cut or attack cross the round boundary. */
    for (var i = 0; i < rideFields.length; i++) {
      var k = rideFields[i];
      delete this.pend[k]; delete this.sent[k];
    }
    this.fire('round', { peer: 'srv', data: d, previous: same ? this.roundPeer : null, hopped: !same && !!this.roundPeer });
    if (!welcome) this.rem.forEach(function (p) {
      for (var j = 0; j < rideFields.length; j++) delete p.presence[rideFields[j]];
    });
  };
  R.rx = function (data) {
    this.lastRecv = now();
    if (this.root && this.myId !== null && NET.state !== 'online') setNet('online'); /* hearing from the relay means the line is fine */
    var m;
    try { m = JSON.parse(data); } catch (e) { return; }
    if (!m || typeof m !== 'object') return;
    var i;
    switch (m.t) {
      case 'w':
        /* During a rolling deploy an older relay cannot describe the new layouts. */
        if (m.grid !== 2) { this.lost(this.ws, 0); return; }
        /* 2.74: the owner's Double XP and arena rules come with the welcome (and as 'adm' events later), from the server only */
        if (this.root) { NET.adm = m.adm || { bx: 0, ru: null }; NET.admT = now(); }
        this.myId = String(m.id);
        this.rem.clear();
        for (i = 0; i < (m.peers || []).length; i++) { var q = m.peers[i]; this.rem.set(q.id, mkPeer(q.id, q.by, q.p)); }
        this.fails = 0;
        this.tried = 0;
        this.everOn = true;
        this.tok = typeof m.tok === 'string' ? m.tok : ''; /* 2.72: every room's secret, so a rider can claim the Daily Tournament's coins (lob.r.tok) */
        if (this.root) { NET.shard = this.shard; NET.tok = typeof m.tok === 'string' ? m.tok : ''; setNet('online'); } /* tok: this connection's secret, for claiming a round prize */
        if (this.root) {
          this.fire('adm', { peer: 'srv', data: NET.adm });
          this.rebuild(); /* current traffic for a spawn triggered inside setRound */
          this.setRound(m.round, true);
          this.roundPeer = { id: this.myId, tok: this.tok };
        }
        this.notify();
        var w = this.waiters;
        this.waiters = [];
        w.forEach(function (x) { x.ok(); });
        this.sched();
        break;
      case 'boxes':
        if (!this.root || m.round === this.round) this.fire('boxes', { peer: 'srv', data: m.boxes });
        break;
      case 'round':
        this.setRound(m.d);
        break;
      case 'j':
        this.rem.set(m.id, mkPeer(m.id, m.by, m.p));
        this.notify();
        break;
      case 'l':
        if (this.rem.delete(m.id)) this.notify();
        break;
      case 'u': {
        var u = m.u || [], ch = false;
        for (i = 0; i < u.length; i++) {
          var p = this.rem.get(u[i][0]);
          if (p && u[i][1]) { Object.assign(p.presence, u[i][1]); ch = true; }
        }
        if (ch) this.notify();
        break;
      }
      case 'e': {
        var f = this.rem.get(m.f);
        this.fire(m.k, { data: m.d, peer: m.f, isMe: false, sameTab: false, by: f ? f.by : '' });
        break;
      }
      case 'k':
        if (this.pingAt) {
          var d0 = now() - this.pingAt;
          this.pingAt = 0;
          if (d0 >= 0 && d0 < 5000) {
            var dev = this.rtt ? Math.abs(d0 - this.rtt) : 0;
            this.jit = this.jit ? this.jit * 0.7 + dev * 0.3 : dev;
            this.rtt = this.rtt ? this.rtt * 0.7 + d0 * 0.3 : d0;
          }
        }
        break;
      case 'x': /* the relay turned this connection away (full, busy, slow down); act now, the close code may not arrive */
        this.lost(this.ws, +m.c || 0);
        break;
      default: break;
    }
  };
  /* the connection ended or was found dead: forget the other riders, then try again */
  R.lost = function (ws, code) {
    var self = this;
    if (ws && self.ws !== ws) return;
    var old = self.ws;
    self.ws = null;
    if (old) { old.onopen = old.onmessage = old.onclose = old.onerror = null; try { old.close(); } catch (e) {} }
    clearTimeout(self.ft);
    self.ft = 0;
    var had = self.myId !== null || self.rem.size > 0;
    self.myId = null;
    self.rtt = 0;
    self.jit = 0;
    self.pingAt = 0;
    self.rem.clear();
    if (had) self.notify();
    if (self.left) return;
    var delay;
    if (code === 4001) { /* arena full */
      if (self.root) {
        self.shard = (self.shard % SHARDS) + 1;
        self.tried++;
        if (self.tried >= SHARDS) { self.tried = 0; setNet('full'); delay = 5000; } else delay = 120;
      } else { self.failWaiters(new Error('full')); self.leave(); return; }
    } else if (code === 4004) { /* 2.74: removed by the owner (kicked or banned): try again in a minute, in case it was only a kick */
      if (self.root) { setNet('removed'); delay = 60000; } else { self.failWaiters(new Error('removed')); self.leave(); return; }
    } else if (code === 4002 || code === 4003) {
      if (self.root) { setNet('busy'); delay = code === 4002 ? 15000 : 30000; } else { self.failWaiters(new Error('busy')); self.leave(); return; }
    } else {
      self.fails++;
      delay = Math.min(10000, 500 * Math.pow(1.6, self.fails - 1)) * (0.75 + Math.random() * 0.5);
      if (self.root) setNet(navigator.onLine === false || self.fails >= 4 ? 'offline' : (self.everOn ? 'reconnecting' : 'connecting'));
    }
    self.rt = setTimeout(function () { self.rt = 0; self.connect(); }, delay);
  };
  R.failWaiters = function (e) {
    var w = this.waiters;
    this.waiters = [];
    w.forEach(function (x) { x.no(e); });
  };
  /* every few seconds: keep the line warm, and notice a line that has gone silent without closing */
  R.tick = function () {
    if (this.left || !this.ws) return;
    var t = now();
    if (this.myId !== null) {
      /* nobody to hear from is normal (alone in the arena), so ask the relay for a reply when it has been quiet */
      if (t - this.lastRecv > 9000 && t - this.lastPing > 9000) { this.lastPing = t; this.tx({ t: 'k' }); }
      if (t - this.lastRecv > 22000) this.lost(this.ws, 0);
    } else if (t - this.t0 > 10000) {
      this.lost(this.ws, 0); /* an attempt that never finished, or an open line that never got its welcome */
    }
  };
  /* the tab came back, or the network came back: reconnect now, or check the line is really alive */
  R.wake = function () {
    var self = this;
    if (self.left) return;
    self.kids.forEach(function (k) { k.wake(); });
    if (!self.ws) {
      clearTimeout(self.rt);
      self.rt = 0;
      self.fails = Math.min(self.fails, 2);
      self.connect();
      return;
    }
    if (self.open()) {
      var ws = self.ws, t0 = now();
      self.tx({ t: 'k' });
      setTimeout(function () { if (self.ws === ws && self.lastRecv < t0) self.lost(ws, 0); }, 4000);
    }
  };

  var root = new Room('main', true);
  root.connect();

  /* ---- global leaderboard ----
     Scores live in this site's Worker (/lb). The game uses the same calls it uses inside Claude (one document per rider, one list of
     all of them); here they go over plain fetch. No sign-in: a private random key stays in this browser, and the public row id is a
     hash of it, so nobody can write your row but you. Writes are batched (one per 20 seconds at most). */
  var lbKey = ld('gr-lbk');
  if (!/^[a-z0-9]{24,32}$/.test(lbKey || '')) { lbKey = rand(32); sv('gr-lbk', lbKey); }
  /* the game keeps one record per rider name and tells this file which private key belongs to the name in use (GR_LB.use);
     the first key is the one this browser has always had, so the record that existed before names took over its old row */
  var lbCur = lbKey, lbIds = {};
  function lbId(k) {
    k = k || lbCur;
    if (!lbIds[k]) {
      lbIds[k] = (W.crypto && crypto.subtle && W.TextEncoder ? crypto.subtle.digest('SHA-256', new TextEncoder().encode('gr1:' + k)) : Promise.reject(new Error('no crypto')))
        .then(function (b) { var a = new Uint8Array(b), h = ''; for (var i = 0; i < 8; i++) h += (a[i] < 16 ? '0' : '') + a[i].toString(16); return h; });
    }
    return lbIds[k];
  }
  var LB = { subs: [], last: 0, busy: null, pend: {}, lastPost: 0, timer: 0, rows: [], mine: null, gen: 0, wins: [], gifts: [] };
  function lbDoc(id, row) { var o = {}; for (var k in row) if (k !== 'id') o[k] = row[k]; return { id: id, data: function () { return o; } }; }
  function lbFetch() {
    if (LB.busy) return LB.busy;
    var g = LB.gen;
    var p = lbId().then(function (me) {
      return fetch('/lb?me=' + me, { cache: 'no-store' })
        .then(function (r) { if (!r.ok) throw new Error('lb ' + r.status); return r.json(); })
        .then(function (j) {
          if (g !== LB.gen) return; /* the rider switched names while this was on its way */
          var rows = (j && Array.isArray(j.rows) ? j.rows : []).slice(0, 400);
          /* Keep the ranked snapshot intact. Fresh personal stats still load from LB.mine, but
             appending them to a capped board must never invent a place or change a tied rank. */
          if (j && j.mine && !rows.some(function (r) { return r.id === me; })) {
            rows.push(Object.assign({}, j.mine, { kr: 0, lr: 0 }));
          }
          /* my own row carries my id, so the game can highlight it */
          LB.rows = rows.map(function (r) { return lbDoc(r.id === me ? uid : r.id, r); });
          LB.mine = j && j.mine ? lbDoc(uid, j.mine) : null;
          /* previous tournament winners, and prizes the host has given this rider that they have not collected yet */
          LB.wins = (j && Array.isArray(j.wins) ? j.wins : []).slice(0, 40).map(function (w) { var o = {}; for (var k in w) o[k] = w[k]; if (o.id === me) o.id = uid; return o; });
          LB.rws = (j && Array.isArray(j.rws) ? j.rws : []).slice(0, 50).map(function (w) { var o = {}; for (var k in w) o[k] = w[k]; if (o.id === me) o.id = uid; return o; });
          LB.champs = (j && Array.isArray(j.champs) ? j.champs : []).slice(0, 50).map(function (w) { var o = {}; for (var k in w) o[k] = w[k]; if (o.id === me) o.id = uid; return o; });
          LB.gifts = j && Array.isArray(j.gifts) ? j.gifts.slice(0, 5) : [];
          LB.last = now();
          try { W.dispatchEvent(new Event('gr-wins')); } catch (e) {}
        });
    });
    LB.busy = p;
    var done = function () { if (LB.busy === p) LB.busy = null; };
    p.then(done, done);
    return p;
  }
  function lbTell(ok) {
    LB.subs.slice().forEach(function (s) { try { if (ok) s.ok({ docs: LB.rows }); else if (s.bad) s.bad(new Error('offline')); } catch (e) {} });
  }
  function lbRefresh() {
    if (!LB.subs.length || now() - LB.last < 5000) return;
    lbFetch().then(function () { lbTell(true); }, function () { lbTell(false); });
  }
  function lbSend(keep) {
    var ents = LB.pend, ks = Object.keys(ents);
    if (!ks.length) return;
    LB.pend = {}; LB.lastPost = now();
    ks.forEach(function (key) {
      var v = ents[key];
      var again = function () { if (!LB.pend[key]) LB.pend[key] = v; lbSched(30000); };
      try {
        fetch('/lb', { method: 'POST', headers: { 'Content-Type': 'application/json' }, keepalive: !!keep,
          body: JSON.stringify({ k: key, kills: v.kills, life: v.life, nm: v.nm, c: v.c, pf: v.pf, rw: v.rw || 0 }) })
          .then(function (r) {
            if (r.status === 429 || r.status >= 500) again();
            else { LB.last = 0; /* my row changed: the next look must not reuse an older list */ if (r.status === 409 || r.status === 410) { try { W.dispatchEvent(new Event('gr-taken')); } catch (e) {} /* the name now belongs to somebody else's account, or (410, 2.64) this rider was merged into an account */ } }
          }, again);
      } catch (e) { again(); }
    });
  }
  function lbSched(wait) {
    if (LB.timer) return;
    LB.timer = setTimeout(function () { LB.timer = 0; lbSend(); }, Math.max(0, wait));
  }
  function lbFlush() { /* leaving the page: send what is waiting now, if the site would accept it */
    if (Object.keys(LB.pend).length && now() - LB.lastPost > 9000) { if (LB.timer) { clearTimeout(LB.timer); LB.timer = 0; } lbSend(true); }
  }
  var db = {
    doc: function () {
      return {
        get: function () {
          var none = { exists: false, data: function () { return {}; } };
          return lbFetch().then(function () { var m = LB.mine; return m ? { exists: true, data: function () { return m.data(); } } : none; }, function () { return none; });
        },
        set: function (v) {
          LB.pend[lbCur] = v;
          var wait = LB.lastPost + 20000 - now();
          if (wait <= 0) lbSend(); else lbSched(wait);
          return Promise.resolve();
        }
      };
    },
    collection: function () {
      var q = {
        limit: function () { return q; },
        onSnapshot: function (ok, bad) {
          var s = { ok: ok, bad: bad };
          LB.subs.push(s);
          var fresh = LB.last && now() - LB.last < 3000;
          (fresh ? Promise.resolve() : lbFetch()).then(function () { if (LB.subs.indexOf(s) >= 0) ok({ docs: LB.rows }); }, function () { if (LB.subs.indexOf(s) >= 0 && bad) bad(new Error('offline')); });
          return function () { var i = LB.subs.indexOf(s); if (i >= 0) LB.subs.splice(i, 1); };
        }
      };
      return q;
    }
  };
  /* a tournament win is reported by the winner's game once the final is over. It waits here (and survives a reload) until the site takes it:
     404 = the rider is not on the board yet, 429 = too soon, so it tries again; any other answer ends it. After 6 hours it is dropped. */
  var WQ = [], wqTimer = 0, wqBusy = false, WID = /^[\w:.-]{3,90}$/;
  try { var wq0 = JSON.parse(ld('gr-wq') || '[]'); if (Array.isArray(wq0)) WQ = wq0.filter(function (e) { return e && typeof e.i === 'string' && WID.test(e.i) && /^[a-z0-9]{24,32}$/.test(e.k || ''); }).slice(0, 10); } catch (e) {}
  function wqSave() { sv('gr-wq', JSON.stringify(WQ)); }
  function wqSched(ms) { if (wqTimer || !WQ.length) return; wqTimer = setTimeout(wqSend, ms); }
  function wqSend() {
    wqTimer = 0;
    while (WQ.length && Date.now() - (+WQ[0].t || 0) > 6 * 3600000) { WQ.shift(); wqSave(); }
    if (wqBusy || !WQ.length) return;
    var e = WQ[0]; wqBusy = true;
    var next = function (ms) { wqBusy = false; wqSched(ms); };
    try {
      fetch('/lb', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ k: e.k, win: { i: e.i, p: e.p, q: e.q, n: e.n } }) })
        .then(function (r) {
          if (r.status === 404 || r.status === 429 || r.status >= 500) { next(r.status === 429 ? 62000 : 30000); return; }
          WQ.shift(); wqSave(); LB.last = 0; /* taken (or refused for good): the next look at the board must not reuse an older list */
          next(1500);
        }, function () { next(60000); });
    } catch (x) { next(60000); }
  }
  function lbWin(o) {
    if (!o) return;
    var e = { k: lbCur, i: String(o.i || '').slice(0, 90), p: String(o.p || '').slice(0, 40), q: Math.max(0, Math.min(1e6, o.q | 0)), n: Math.max(2, Math.min(12, o.n | 0)), t: Date.now() };
    if (!WID.test(e.i) || WQ.some(function (x) { return x.i === e.i && x.k === e.k; })) return;
    WQ.push(e); if (WQ.length > 10) WQ.shift(); wqSave(); wqSched(3000);
  }
  /* the game has put a gift into the rider's Winnings list: tell the site, so it is not offered again */
  function lbClaim(w) {
    if (!WID.test(w || '')) return;
    var k = lbCur;
    try {
      fetch('/lb', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ k: k, claim: w }) })
        .then(function (r) { if (r.status === 204) { LB.gifts = LB.gifts.filter(function (g) { return g.w !== w; }); LB.last = 0; } }, function () {});
    } catch (e) {}
  }
  if (WQ.length) wqSched(6000);
  /* is the rider name in use the owner's? 2.75: every open room is told the key of the name in use whenever it changes (the arena keeps
     only its hash, the rider id: the owner's bans follow a rider, and the Owner tag needs it) */
  function ownCheck(sw) {
    var k = lbCur;
    if (sw) { var all = [root].concat(Array.from(root.kids)); for (var i = 0; i < all.length; i++) all[i].tx({ t: 'o', k: k }); }
    lbId(k).then(function (id) {
      if (k !== lbCur) return;
      OWN.me = OWN.ids.indexOf(id) >= 0; OWN.k = OWN.me ? k : '';
    }, function () {});
  }
  ownCheck();
  function lbUse(k) {
    if (!/^[a-z0-9]{24,32}$/.test(k || '') || k === lbCur) return;
    lbCur = k; LB.gen++; LB.busy = null; LB.mine = null; LB.last = 0;
    ownCheck(true);
    if (Object.keys(LB.pend).length) { if (LB.timer) { clearTimeout(LB.timer); LB.timer = 0; } lbSend(); } /* the name left behind gets its latest score sent now */
  }
  W.GR_LB = { refresh: lbRefresh, use: lbUse, legacy: function () { return lbKey; }, newKey: function () { return rand(32); },
    win: lbWin, claim: lbClaim, wins: function () { return LB.wins.slice(); }, champs: function () { return (LB.champs || []).slice(); },
    /* 2.48: a rider's public profile (riders with an account only; resolves null otherwise). My own row carries my uid, so it is swapped for my row id. */
    profile: function (id) { return (id === uid ? lbId() : Promise.resolve(id)).then(function (x) { return fetch('/lb?p=' + encodeURIComponent(x), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }); }); }, rws: function () { return (LB.rws || []).slice(); }, gifts: function () { return LB.gifts.slice(); } };
  /* accounts: the game's sign-in screens talk to /acct through this. Resolves { s: HTTP status, j: the JSON answer }; rejects when the site cannot be reached. */
  W.GR_ACCT = {
    call: function (body, keep) {
      return fetch('/acct', { method: 'POST', headers: { 'Content-Type': 'application/json' }, keepalive: !!keep, cache: 'no-store', body: JSON.stringify(body) })
        .then(function (r) { return r.json().then(function (j) { return { s: r.status, j: j || {} }; }, function () { return { s: r.status, j: {} }; }); });
    }
  };

  /* ---- progress and friends ----
     Each rider name is its own account: its levels, friends and leaderboard row all hang on that name's private key (the one GR_LB.use
     switches to), and the site only ever sees a hash of it. */
  W.GR_FR = {
    call: function (body, ka) {
      var o = { k: lbCur };
      for (var k in body) o[k] = body[k];
      return fetch('/fr', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o), cache: 'no-store', keepalive: !!ka })
        .then(function (r) { if (!r.ok) { var e = new Error('fr ' + r.status); e.status = r.status; throw e; } return r.json(); });
    }
  };

  var user = {
    me: function () { return Promise.resolve({ name: ld('gr-name') || '' }); },
    id: function () { return Promise.resolve(uid); },
    profiles: function () { return Promise.resolve({}); }
  };
  W.claude = {
    use: function (name) {
      if (name === 'room') return Promise.resolve(root);
      if (name === 'user') return Promise.resolve(user);
      if (name === 'db') return Promise.resolve(db);
      return Promise.resolve(null);
    }
  };

  document.addEventListener('visibilitychange', function () { if (!document.hidden) root.wake(); else lbFlush(); });
  addEventListener('online', function () { if (!root.ws) setNet('reconnecting'); root.wake(); });
  addEventListener('offline', function () { setNet('offline'); });
  addEventListener('pageshow', function (e) { if (e.persisted) root.wake(); });
  /* leaving the page frees the seat at once instead of after a timeout */
  addEventListener('pagehide', function () {
    lbFlush();
    var all = [root];
    root.kids.forEach(function (k) { all.push(k); });
    all.forEach(function (r) { var ws = r.ws; if (ws) { try { ws.close(1000); } catch (e) {} } });
  });
  W.GR_ROOT = root; /* handy for tests and the browser console */
})();

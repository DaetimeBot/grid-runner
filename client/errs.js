/* Crash reports (2.36): when a JavaScript error happens in a player's browser, tell the site (POST /err, see src/errs.js), so a problem
   on a phone or browser we never tested shows up on the /err page the same day.
   Sent: the game version, the message, the place in the code, phone or computer, browser and system, and whether a ride was on.
   Never names, ids or what the rider typed. Each distinct error is sent once per page load, and at most 5 per page load.
   This script runs before the game's own script, so it also catches an error that stops the game from starting at all. */
(function () {
  if (!/^https?:$/.test(location.protocol) || !navigator.sendBeacon) return;
  var sent = {}, count = 0, recent = []; /* recent: the last few error messages on this page, for a bug report (2.40) */
  function ver() {
    try { if (typeof VER === 'string') return VER; } catch (e) {}
    /* the pattern is put together from pieces, so the build (which reads the version from the page) does not find it here first */
    try { var m = document.documentElement.innerHTML.match(new RegExp('const ' + 'VER\\s*=\\s*\'([0-9.]+)\'')); return m ? m[1] : ''; } catch (e) { return ''; }
  }
  function browser() {
    var u = navigator.userAgent || '', b = /Edg\//.test(u) ? 'Edge' : /OPR\//.test(u) ? 'Opera' : /SamsungBrowser/.test(u) ? 'Samsung' : /Firefox\//.test(u) ? 'Firefox'
      : /CriOS|Chrome\//.test(u) ? 'Chrome' : /Safari\//.test(u) ? 'Safari' : 'other';
    var o = /iPhone|iPad|iPod/.test(u) ? 'iOS' : /Android/.test(u) ? 'Android' : /Windows/.test(u) ? 'Windows' : /Mac OS X/.test(u) ? 'Mac' : /CrOS/.test(u) ? 'ChromeOS' : /Linux/.test(u) ? 'Linux' : 'other';
    return b + ' / ' + o;
  }
  function phone() { try { return matchMedia('(pointer:coarse)').matches || /Android|iPhone|iPad|iPod|Mobi/i.test(navigator.userAgent); } catch (e) { return false; } }
  function riding() { try { return typeof run !== 'undefined' && !!run; } catch (e) { return false; } }
  /* where: line:column in the page, plus the first lines of the stack with the page address taken out */
  function where(file, line, col, stack) {
    var s = (line ? line + ':' + (col || 0) : '');
    if (stack) {
      var fr = String(stack).split('\n').slice(1, 4).map(function (l) { return l.replace(/https?:\/\/[^\s)]*\//g, '').replace(/^\s*at\s*/, '').trim(); }).filter(Boolean).join(' < ');
      if (fr) s += (s ? ' ' : '') + fr;
    }
    return s.slice(0, 300);
  }
  function send(msg, file, line, col, stack) {
    try {
      msg = String(msg || '').slice(0, 200);
      if (!msg || msg === 'Script error.' || /ResizeObserver loop/.test(msg)) return; /* no details, or harmless */
      if (file && !/^https?:/.test(file)) return; /* browser extensions */
      if (file && file.indexOf(location.origin) !== 0) return; /* other sites' scripts */
      var s = where(file, line, col, stack), k = msg + '|' + s;
      if (sent[k] || count >= 5) return;
      sent[k] = 1; count++;
      recent.push(msg.slice(0, 120)); if (recent.length > 3) recent.shift();
      navigator.sendBeacon('/err', new Blob([JSON.stringify({ v: ver(), m: msg, s: s, d: phone() ? 'phone' : 'computer', b: browser(), r: riding() ? 1 : 0 })], { type: 'application/json' }));
    } catch (e) {}
  }
  addEventListener('error', function (e) {
    if (!e || (e.target && e.target !== window)) return; /* a picture or script that failed to load, not a code error */
    send(e.message, e.filename, e.lineno, e.colno, e.error && e.error.stack);
  });
  addEventListener('unhandledrejection', function (e) {
    var r = e && e.reason;
    if (!r || !(r instanceof Error) || /Failed to fetch|NetworkError|Load failed|abort/i.test(r.message)) return; /* a refused network call or a deliberate reject, not a crash */
    send('Unhandled: ' + r.message, '', 0, 0, r.stack);
  });
  window.GR_ERR = send; /* for tests */
  /* for the bug report and the after-round question (game/src/js/29-feedback.js): the browser, and this page's recent errors */
  window.GR_ENV = function () { return { b: browser(), errs: recent.slice() }; };
})();

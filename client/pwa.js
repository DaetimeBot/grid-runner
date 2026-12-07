/* Install-as-app helper: registers the offline cache and shows an "Install app" button on the title screen.
   Android and desktop Chrome/Edge: a real install prompt. iPhone and iPad: a short "Add to Home Screen" guide. */
(function () {
  'use strict';
  var W = window, D = document;

  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    addEventListener('load', function () { navigator.serviceWorker.register('/sw.js').catch(function () {}); });
  }

  function standalone() {
    try {
      return (W.matchMedia && (W.matchMedia('(display-mode: standalone)').matches || W.matchMedia('(display-mode: fullscreen)').matches)) || navigator.standalone === true;
    } catch (e) { return false; }
  }
  var ov = D.getElementById('ov');
  if (!ov || standalone()) return;

  var st = D.createElement('style');
  st.textContent =
    '#inst{align-self:center;font:500 11px Orbitron,sans-serif;color:#8fdcf0;background:transparent;border:1px solid var(--dim,#0f6f8a);padding:7px 16px;border-radius:4px;cursor:pointer;margin-top:4px}' +
    '#inst:hover,#inst:focus-visible{color:var(--cy,#19e6ff);border-color:var(--cy,#19e6ff);outline:none}' +
    '#insth{position:fixed;inset:0;z-index:30;display:none;align-items:center;justify-content:center;background:rgba(2,6,13,.82);padding:20px}' +
    '#insth.on{display:flex}' +
    '#insth .c{max-width:340px;background:#04101c;border:1px solid var(--cy,#19e6ff);border-radius:6px;padding:20px 22px;color:#c9f3ff;font:500 13px/1.5 Orbitron,sans-serif;box-shadow:0 0 28px rgba(25,230,255,.25)}' +
    '#insth h2{margin:0 0 10px;font-size:15px;color:var(--cy,#19e6ff)}#insth ol{margin:0 0 14px;padding-left:20px}#insth li{margin:6px 0}' +
    '#insth button{font:800 13px Orbitron,sans-serif;color:var(--void,#02060d);background:var(--cy,#19e6ff);border:0;border-radius:4px;padding:10px 22px;cursor:pointer}';
  D.head.appendChild(st);

  var btn = null, deferred = null;
  function add(label, fn) {
    if (btn) return;
    btn = D.createElement('button');
    btn.id = 'inst';
    btn.type = 'button';
    btn.textContent = label;
    btn.addEventListener('click', fn);
    var side = D.getElementById('mside'), foot = D.getElementById('mfoot');
    if (side && foot && foot.parentNode === side) side.insertBefore(btn, foot); else ov.appendChild(btn);
  }
  function remove() { if (btn) { btn.remove(); btn = null; } }

  addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferred = e;
    add('Install app', function () {
      var d = deferred;
      if (!d) return;
      deferred = null;
      try { d.prompt(); } catch (x) {}
      Promise.resolve(d.userChoice).then(remove, remove);
    });
  });
  addEventListener('appinstalled', remove);

  var ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (ios) {
    var help = D.createElement('div');
    help.id = 'insth';
    help.setAttribute('role', 'dialog');
    help.setAttribute('aria-label', 'Add Grid Runner to your Home Screen');
    var c = D.createElement('div');
    c.className = 'c';
    var h = D.createElement('h2');
    h.textContent = 'Add to Home Screen';
    var ol = D.createElement('ol');
    ['Tap the Share button (the square with an arrow) in your browser.', 'Scroll down and tap Add to Home Screen.', 'Open Grid Runner from your Home Screen. It runs full screen, like an app.'].forEach(function (t) {
      var li = D.createElement('li');
      li.textContent = t;
      ol.appendChild(li);
    });
    var ok = D.createElement('button');
    ok.type = 'button';
    ok.textContent = 'Got it';
    ok.addEventListener('click', function () { help.classList.remove('on'); });
    help.addEventListener('click', function (e) { if (e.target === help) help.classList.remove('on'); });
    c.append(h, ol, ok);
    help.appendChild(c);
    D.body.appendChild(help);
    add('Add to Home Screen', function () { help.classList.add('on'); });
  }
})();

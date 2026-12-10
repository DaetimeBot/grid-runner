/* Offline cache for the installed app. The version below changes on every build, so a new release replaces the old cache. */
const V = '__VERSION__';
const CACHE = 'gr-' + V;
const CORE = ['/', '/vendor/three.min.js', '/fonts/orbitron-500.woff2', '/fonts/orbitron-800.woff2', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png', '/icons/apple-touch-icon.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k.startsWith('gr-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin !== location.origin || u.pathname === '/ws' || u.pathname === '/turn' || u.pathname === '/lb' || u.pathname === '/build.json' || u.pathname === '/eta.json' || u.pathname === '/arena' || u.pathname === '/ai' || u.pathname === '/tsched' || u.pathname.startsWith('/dlink') || u.pathname.startsWith('/discord') || /^\/(perf|err|bugs|items)$/.test(u.pathname)) return; /* live answers: never from the cache (2.70: and the report pages) */
  if (r.mode === 'navigate') {
    /* online: always the newest page. offline: the saved copy, so the game still opens and you can ride solo */
    e.respondWith(
      fetch(r)
        .then((res) => {
          if (res.ok && u.pathname === '/') { const cp = res.clone(); caches.open(CACHE).then((c) => c.put('/', cp)); } /* 2.70: only the game itself is the offline copy */
          return res;
        })
        .catch(() => caches.match('/'))
    );
    return;
  }
  e.respondWith(
    caches.match(r).then((hit) => hit || fetch(r).then((res) => {
      if (res.ok) { const cp = res.clone(); caches.open(CACHE).then((c) => c.put(r, cp)); }
      return res;
    }))
  );
});

// RustBuddy service worker — handles push and offline shell.
const CACHE = 'rustbuddy-v1';
const SHELL = [
  '/app/',
  '/app/index.html',
  '/app/css/app.css',
  '/app/js/app.js',
  '/app/js/api.js',
  '/app/js/util.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).catch(() => {}));
  self.skipWaiting();
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)));
    self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (u.pathname.startsWith('/api')) return; // never cache API
  if (u.pathname.startsWith('/app/')) {
    e.respondWith((async () => {
      try {
        const fresh = await fetch(e.request);
        const c = await caches.open(CACHE); c.put(e.request, fresh.clone());
        return fresh;
      } catch (_) {
        const c = await caches.match(e.request);
        return c || new Response('offline', { status: 503 });
      }
    })());
  }
});

self.addEventListener('push', (e) => {
  let data = {};
  try { data = e.data ? e.data.json() : {}; } catch (_) { data = { title: 'RustBuddy', body: e.data?.text() || '' }; }
  const title = data.title || 'RustBuddy';
  const opts = {
    body: data.body || '',
    icon: '/img/icon-192.png',
    badge: '/img/badge.png',
    data: { url: data.url || '/app/' },
    tag: data.tag,
  };
  e.waitUntil(self.registration.showNotification(title, opts));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = e.notification.data?.url || '/app/';
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(list => {
    for (const c of list) { if (c.url.includes(url)) { c.focus(); return; } }
    self.clients.openWindow(url);
  }));
});

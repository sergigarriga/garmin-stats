// Service worker de "Runch": abre al instante (guarda la última versión de la página) y recibe los avisos.
const CACHE = 'runch-v3';

self.addEventListener('install', () => { self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Navegación: red primero (datos siempre frescos); sin red, la última copia guardada.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.mode !== 'navigate') return;  // data.js, API, etc.: siempre a la red
  e.respondWith(fetch(req).then((res) => {
    // Sin sesión, '/' es la portada pública: no se guarda como si fuera la app.
    if (res.ok && !res.redirected && new URL(res.url).pathname === '/' && !res.headers.get('x-amz-meta-portada')) {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put('/', copy));
    }
    return res;
  }).catch(() => caches.match('/').then((r) => r || Response.error())));
});

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = { body: e.data && e.data.text() }; }
  const title = d.title || 'Runch';
  const url = d.url || '/#hoy';
  const opts = {
    body: d.body || '',
    icon: '/icons/icon-192-v2.png',
    badge: '/icons/badge-96.png',
    tag: String(d.tag || 'runch'),
    data: { url },
  };
  e.waitUntil(
    self.registration.showNotification(title, opts)
      .catch(() => self.registration.showNotification(title, { body: d.body || '', data: { url } }))
  );
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '/#hoy';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => {
    for (const c of cs) { if ('focus' in c) { c.navigate(url); return c.focus(); } }
    return self.clients.openWindow(url);
  }));
});

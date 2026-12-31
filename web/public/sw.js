// Service worker de "Runch": abre al instante (guarda la última versión de la página) y recibe los avisos.
const CACHE = 'runch-v4';
const ASSETS = 'runch-assets';  // archivos de la app: el nombre cambia con el contenido, así que una copia guardada nunca está vieja

self.addEventListener('install', () => { self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE && k !== ASSETS).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Primero la copia guardada; si no está, se descarga y se guarda. Con muchas versiones acumuladas se van las más viejas.
async function asset(req) {
  const c = await caches.open(ASSETS);
  const hit = await c.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) {
    c.put(req, res.clone()).then(() => c.keys()).then((ks) => Promise.all(ks.slice(0, Math.max(0, ks.length - 150)).map((k) => c.delete(k))))
      .catch(() => { /* sin espacio: funciona igual con la red */ });
  }
  return res;
}

// Navegación: red primero (datos siempre frescos); sin red, la última copia guardada.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method === 'GET' && req.url.startsWith(self.location.origin + '/assets/')) { e.respondWith(asset(req)); return; }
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
  const title = d.title || 'Mira cómo vas hoy';  // nunca «Runch»: el iPhone ya añade «from Runch»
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

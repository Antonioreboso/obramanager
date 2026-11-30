// ObraManager Pro - Service Worker
// Uso offline + actualización automática de la app

// SUBE ESTE NÚMERO cada vez que publiques una versión nueva
const CACHE_NAME = 'obramanager-v5';

// Recursos externos (CDNs): no cambian, se cachean una vez
const EXTERNAL_RESOURCES = [
  'https://cdn.tailwindcss.com',
  'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css',
  'https://cdn.jsdelivr.net/npm/chart.js',
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js',
  'https://cdn.jsdelivr.net/npm/@emailjs/browser@4/dist/email.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js'
];

// Recursos locales: se cachean uno a uno para que un archivo que falte
// (p. ej. un icono) no impida cachear el resto
const LOCAL_RESOURCES = [
  './',
  './index.html',
  './index_android.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', event => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then(async cache => {
      for (const url of LOCAL_RESOURCES) {
        try { await cache.add(new Request(url, { cache: 'reload' })); } catch (e) {}
      }
      for (const url of EXTERNAL_RESOURCES) {
        try { await cache.add(url); } catch (e) {}
      }
    })
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Firebase y APIs: siempre a la red
  if (
    url.hostname.includes('firebase') ||
    url.hostname.includes('google') ||
    url.hostname.includes('emailjs') ||
    url.pathname.includes('/v1/messages')
  ) return;

  // La propia app (HTML): RED PRIMERO, caché solo si no hay conexión.
  // 'reload' salta también la caché HTTP de GitHub Pages (max-age=600).
  const isPage = req.mode === 'navigate' || req.destination === 'document' ||
                 (url.origin === self.location.origin && /\.(html|json)$/.test(url.pathname));
  if (isPage) {
    event.respondWith(
      fetch(req, { cache: 'reload' })
        .then(res => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then(c => c.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req).then(c => c || caches.match('./index_android.html') || caches.match('./index.html')))
    );
    return;
  }

  // Resto (librerías, iconos): caché primero, con refresco en segundo plano
  event.respondWith(
    caches.match(req).then(cached => {
      const network = fetch(req).then(res => {
        if (res && res.status === 200 && res.type !== 'opaque') {
          const copy = res.clone();
          caches.open(CACHE_NAME).then(c => c.put(req, copy));
        }
        return res;
      }).catch(() => cached);
      return cached || network;
    })
  );
});

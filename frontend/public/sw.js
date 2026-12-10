const CACHE_NAME = 'sadeem-driver-pwa-v2';
const APP_SHELL_URLS = [
  '/driver',
  '/driver/balance',
  '/driver-manifest.webmanifest',
  '/images/logo/beside-light.png',
  '/images/sadeem-app-icon-squircle-light.png',
  '/sadeem_app_icon.svg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      cache.addAll(APP_SHELL_URLS).catch(() => undefined)
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key.startsWith('sadeem-driver-pwa-') && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (!url.protocol.startsWith('http')) return;
  if (url.pathname.includes('webpack-hmr') || url.pathname.includes('_next/webpack')) return;

  // 1. Static Next.js chunks, fonts, and brand icons -> Cache-First
  if (
    url.pathname.startsWith('/_next/static/') ||
    url.pathname.startsWith('/fonts/') ||
    url.pathname.startsWith('/images/logo/') ||
    url.pathname.startsWith('/images/sadeem-') ||
    url.pathname === '/sadeem_app_icon.svg' ||
    url.pathname === '/driver-manifest.webmanifest'
  ) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request)
          .then((res) => {
            if (res && res.status === 200) {
              const clone = res.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
            }
            return res;
          })
          .catch(() => cached || Response.error());
      })
    );
    return;
  }

  // 2. Driver API GET requests -> Network-First with cache fallback
  if (url.pathname.startsWith('/api/delivery')) {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res && res.status === 200) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return res;
        })
        .catch(() => caches.match(request).then((cached) => cached || Response.error()))
    );
    return;
  }

  // 3. Driver portal navigation pages -> Network-First with cache fallback
  if (
    request.mode === 'navigate' &&
    url.pathname.startsWith('/driver')
  ) {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res && res.status === 200) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return res;
        })
        .catch(() =>
          caches.match(request).then((cached) => cached || caches.match('/driver'))
        )
    );
  }
});

const CACHE_PREFIX = 'sadeem-pwa-';
const CACHE_NAME = CACHE_PREFIX + 'v1';
const OFFLINE_PAGE = '/offline.html';

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) =>
    cache.add(new Request(OFFLINE_PAGE, { cache: 'reload', redirect: 'error' }))
  ));
});

// Keep the active version until all tabs close or the user accepts the update.
self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names
      .filter((name) => name.startsWith('sadeem-driver-pwa-') ||
        (name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME))
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

async function staticAsset(event) {
  const { request } = event;
  const cache = await caches.open(CACHE_NAME).catch(() => null);
  const hit = await cache?.match(request).catch(() => undefined);
  if (hit) return hit;

  const response = await fetch(request);
  const policy = response.headers.get('Cache-Control') || '';
  if (cache && response.status === 200 && !response.redirected &&
      /\bpublic\b/i.test(policy) && /\bimmutable\b/i.test(policy) &&
      !/\b(private|no-store|no-cache)\b/i.test(policy)) {
    // Quota errors should never prevent serving an asset.
    event.waitUntil(cache.put(request, response.clone()).catch(() => undefined));
  }
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const { origin, pathname } = new URL(request.url);
  if (origin !== self.location.origin || pathname === '/api' || pathname.startsWith('/api/')) return;

  // Never persist navigations, product data, RSC responses, or authenticated API traffic.
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(async () => {
      const cache = await caches.open(CACHE_NAME);
      return (await cache.match(OFFLINE_PAGE)) || Response.error();
    }));
  } else if (pathname.startsWith('/_next/static/') &&
      ['script', 'style', 'font'].includes(request.destination)) {
    event.respondWith(staticAsset(event));
  }
});

const isObjectId = value => typeof value === 'string' && /^[a-f0-9]{24}$/i.test(value);

self.addEventListener('push', (event) => {
  let payload;
  try { payload = event.data?.json(); } catch { return; }
  if (!isObjectId(payload?.recipientId)) return;
  const order = payload.type === 'STORE_NEW_ORDER' && isObjectId(payload.orderId);
  if (!order && payload.type !== 'TEST') return;

  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window' });
    const merchants = windows.filter(client => new URL(client.url).pathname.startsWith('/merchant/'));
    // Push subscriptions are userVisibleOnly. Keep the system alert silent when
    // the focused dashboard provides its own single chime.
    await self.registration.showNotification(payload.title, {
      body: payload.message,
      lang: 'ar', dir: 'rtl', icon: '/icons/sadeem-192.png',
      tag: order ? 'sadeem-order-' + payload.orderId : 'sadeem-push-test',
      silent: order && merchants.some(client => client.focused && client.visibilityState === 'visible'),
      data: { orderId: order ? payload.orderId : null },
    });
    if (order) {
      for (const client of merchants) client.postMessage({
        type: payload.type, orderId: payload.orderId, recipientId: payload.recipientId,
      });
    }
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const id = event.notification.data?.orderId;
  const path = isObjectId(id) ? '/merchant/orders?orderId=' + id : '/merchant/dashboard';
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window' });
    const existing = windows.find(client => client.url === new URL(path, self.location.origin).href);
    if (existing) return existing.focus();
    return self.clients.openWindow(path);
  })());
});

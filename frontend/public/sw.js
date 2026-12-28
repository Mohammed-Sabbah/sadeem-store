const CACHE_PREFIX = 'sadeem-pwa-';
const CACHE_NAME = CACHE_PREFIX + 'v6-' + (self.location.search || 'local');
const OFFLINE_PAGE = '/offline.html';

const VIEW = '/offline-view';
const supported = /^\/(?:launch|explore|(?:product|store)\/[\w-]+|wishlist|orders|tracking|cart|account(?:\/wallet)?|driver(?:\/balance|\/tasks\/[\w-]+)?)?$/;
const layoutAssets = [
  '/placeholder_product.svg',
  '/optimized/Almarai-Light.woff2', '/optimized/Almarai-Regular.woff2',
  '/optimized/Almarai-Bold.woff2', '/optimized/Almarai-ExtraBold.woff2', '/optimized/Alexandria-Variable.woff2',
  '/optimized/mark-light.webp',
  '/images/logo/v6-logo-dark.png', '/images/logo/v6-logo-light.png', '/images/logo/beside-light.png',
  '/images/carousel/food-640.webp', '/images/carousel/energy-640.webp', '/images/carousel/clothes-640.webp',
];

// Preload only the static reader and its build-specific assets, without account cookies.
async function installReader() {
  const cache = await caches.open(CACHE_NAME);
  const background = { credentials: 'omit', priority: 'low', redirect: 'error' };
  await cache.add(new Request(OFFLINE_PAGE, { ...background, cache: 'reload' }));
  const response = await fetch(VIEW, { ...background, cache: 'reload' });
  if (!response.ok || !response.headers.get('content-type')?.includes('text/html')) throw Error('Offline shell unavailable');
  const html = await response.text();
  const assets = new Set(Array.from(html.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+\.(?:js|css|woff2)(?:\?[^"]*)?)"/g), m => m[1]));
  if (!assets.size) throw Error('Missing offline assets');
  // Cache the same WebP logo responses used by image requests, under the
  // original URL so offline pages can continue to use the shared header.
  const requests = [...assets, ...layoutAssets].map(path => new Request(path, {
    ...background,
    headers: path.startsWith('/images/logo/') ? { Accept: 'image/webp,image/*' } : undefined,
  }));
  await cache.addAll(requests);
  await cache.put(VIEW, new Response(html.replace('<head>', '<head><meta name="sadeem-offline">'), {
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  }));
}

self.addEventListener('install', event => event.waitUntil(installReader()));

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
      if (pathname === VIEW) return (await cache.match(VIEW)) || Response.error();
      if (supported.test(pathname)) {
        const target = new URL(VIEW, origin);
        const id = new URL(request.url).searchParams.get('orderId');
        const query = pathname === '/tracking' && id && /^[\w-]+$/.test(id) ? '?orderId=' + id : '';
        target.searchParams.set('from', pathname + query);
        return Response.redirect(target.href, 302);
      }
      return (await cache.match(OFFLINE_PAGE)) || Response.error();
    }));
  } else if (layoutAssets.includes(pathname) && ['font', 'image'].includes(request.destination)) {
    event.respondWith(fetch(request).catch(async () => (await (await caches.open(CACHE_NAME)).match(pathname)) || Response.error()));
  } else if (pathname.startsWith('/_next/static/') &&
      ['script', 'style', 'font'].includes(request.destination)) {
    event.respondWith(staticAsset(event));
  }
});

const isObjectId = value => typeof value === 'string' && /^[a-f0-9]{24}$/i.test(value);

// Build only app-owned routes. Older merchant notifications carried just orderId.
function safePromoPath(value) {
  if (typeof value !== 'string') return '/';
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 200 || !trimmed.startsWith('/') || trimmed.startsWith('//') ||
      !/^\/[a-zA-Z0-9/_\-?=&#%]*$/.test(trimmed)) {
    return '/';
  }
  return trimmed;
}

function pushTarget({ type, recipientRole, orderId, taskId, transactionId, promoId, targetUrl }) {
  if (type === 'PROMO_CAMPAIGN' && isObjectId(promoId) &&
      ['user', 'seller', 'driver'].includes(recipientRole)) {
    return safePromoPath(targetUrl);
  }
  if (type === 'STORE_NEW_ORDER' && (!recipientRole || recipientRole === 'seller') && isObjectId(orderId)) {
    return '/merchant/orders?orderId=' + orderId;
  }
  if (recipientRole === 'driver' && isObjectId(taskId)) {
    if (type === 'DELIVERY_TASK_ASSIGNED') return '/driver/tasks/' + taskId;
    if (type === 'DELIVERY_TASK_CANCELLED') return '/driver';
  }
  if (recipientRole === 'user') {
    if (type === 'WALLET_DEPOSIT_APPROVED' && isObjectId(transactionId)) return '/account/wallet';
    if (['ORDER_CONFIRMED', 'ORDER_PREPARING', 'ORDER_OUT_FOR_DELIVERY', 'ORDER_DELIVERED', 'ORDER_CANCELLED']
      .includes(type) && isObjectId(orderId)) return '/tracking?orderId=' + orderId;
  }
  return null;
}

self.addEventListener('push', (event) => {
  let payload;
  try { payload = event.data?.json(); } catch { return; }
  if (!isObjectId(payload?.recipientId) || !pushTarget(payload)) return;
  const { type, recipientRole, orderId, taskId, transactionId, promoId, targetUrl } = payload;
  const order = type === 'STORE_NEW_ORDER';
  const reference = orderId || taskId || transactionId || promoId;

  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window' });
    const merchants = windows.filter(client => new URL(client.url).pathname.startsWith('/merchant/'));
    // Push subscriptions are userVisibleOnly. Keep the system alert silent when
    // the focused dashboard provides its own single chime.
    await self.registration.showNotification(payload.title, {
      body: payload.message,
      lang: 'ar', dir: 'rtl', icon: '/icons/sadeem-192.png',
      tag: order ? 'sadeem-order-' + orderId : 'sadeem-' + type + '-' + reference,
      silent: order && merchants.some(client => client.focused && client.visibilityState === 'visible'),
      data: { type, recipientRole, orderId, taskId, transactionId, promoId, targetUrl },
    });
    if (order) {
      for (const client of merchants) client.postMessage({
        type: payload.type, orderId: payload.orderId, recipientId: payload.recipientId, message: payload.message,
      });
    } else if (recipientRole === 'driver') {
      for (const client of windows) {
        if (/^\/driver(\/|$)/.test(new URL(client.url).pathname)) {
          client.postMessage({ type, taskId, recipientId: payload.recipientId });
        }
      }
    }
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const path = pushTarget(data.type ? data : { ...data, type: 'STORE_NEW_ORDER' });
  if (!path) return;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window' });
    const existing = windows.find(client => client.url === new URL(path, self.location.origin).href);
    if (existing) return existing.focus();
    return self.clients.openWindow(path);
  })());
});

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source = readFileSync(new URL('../../public/sw.js', import.meta.url), 'utf8');
const origin = 'https://sadeem.shop';
const request = (path, mode = 'cors') => ({ url: new URL(path, origin).href, method: 'GET', mode });

function worker(fetch, overrides = {}, inspectInstall = () => {}) {
  const events = {};
  const saved = new Map();
  const deleted = [];
  let skipped = false;
  const cache = {
    add: async ({ url }) => saved.set(new URL(url).pathname, new Response('offline')),
    match: async (key) => saved.get(key.url ?? key)?.clone(),
    addAll: async keys => keys.forEach(key => {
      inspectInstall(key);
      const path = new URL(key.url ?? key, origin).pathname;
      saved.set(path, new Response('static'));
    }),
    put: async (key, response) => saved.set(key.url ?? key, response),
  };
  vm.runInNewContext(source, {
    URL, Response, fetch: (path, options) => path === '/offline-view'
      ? new Response('<head><script src="/_next/static/app.js"></script></head>', { headers: { 'content-type': 'text/html' } })
      : fetch(path, options),
    Request: class extends Request {
      constructor(path, options) { super(new URL(path, origin), options); }
    },
    caches: {
      open: async () => cache,
      keys: async () => ['sadeem-driver-pwa-v2', 'sadeem-pwa-v0', 'other-app'],
      delete: async (key) => deleted.push(key),
    },
    self: {
      location: { origin },
      addEventListener: (name, callback) => { events[name] = callback; },
      skipWaiting: async () => { skipped = true; },
      clients: { claim: async () => {} },
      ...overrides,
    },
  });
  async function dispatch(type, fields = {}) {
    const tasks = [];
    let result;
    events[type]({
      ...fields,
      waitUntil: (task) => tasks.push(task),
      respondWith: (promise) => { result = promise; },
    });
    const response = await result;
    await Promise.all(tasks);
    return response;
  }
  return { dispatch, load: (request) => dispatch('fetch', { request }), saved, deleted, skipped: () => skipped };
}

test('one order alert per push, silent with focused merchant and forwarded only to merchant tabs', async () => {
  const alerts = [], messages = [], opened = [];
  const orderId = 'a'.repeat(24);
  const payload = { type: 'STORE_NEW_ORDER', recipientId: 'b'.repeat(24), orderId, title: 'New order', message: 'Open' };
  const merchant = { url: origin + '/merchant/dashboard', focused: true, visibilityState: 'visible', postMessage: data => messages.push([data.orderId, data.message]) };
  const sw = worker(null, {
    registration: { showNotification: async (_, options) => alerts.push(options) },
    clients: {
      matchAll: async () => [merchant, { ...merchant, focused: false }, { url: origin + '/account' }],
      openWindow: async url => opened.push(url),
    },
  });
  await sw.dispatch('push', { data: { json: () => payload } });
  assert.deepEqual(messages, [[orderId, payload.message], [orderId, payload.message]]);
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].silent, true);
  merchant.focused = false;
  await sw.dispatch('push', { data: { json: () => payload } });
  assert.equal(alerts[1].silent, false);
  await sw.dispatch('notificationclick', { notification: { close() {}, data: alerts[0].data } });
  assert.deepEqual(opened, ['/merchant/orders?orderId=' + orderId]);
  await sw.dispatch('push', { data: { json: () => ({ ...payload, orderId: 'https://example.com' }) } });
  assert.equal(alerts.length, 2);
  await sw.dispatch('push', { data: { json: () => ({ ...payload, type: 'TEST' }) } });
  assert.equal(alerts.length, 2);
  assert.equal(messages.length, 4);
});

test('driver and customer push open only validated local destinations', async () => {
  const alerts = [], messages = [], opened = [];
  const id = 'a'.repeat(24);
  const sw = worker(null, {
    registration: { showNotification: async (_, options) => alerts.push(options) },
    clients: {
      matchAll: async () => [{ url: origin + '/driver/balance', postMessage: data => messages.push(data.type) }],
      openWindow: async url => opened.push(url),
    },
  });
  for (const [recipientRole, type, reference, path] of [
    ['driver', 'DELIVERY_TASK_ASSIGNED', { taskId: id }, '/driver/tasks/' + id],
    ['driver', 'DELIVERY_TASK_CANCELLED', { taskId: id }, '/driver'],
    ['user', 'WALLET_DEPOSIT_APPROVED', { transactionId: id }, '/account/wallet'],
    ...['ORDER_CONFIRMED','ORDER_PREPARING','ORDER_OUT_FOR_DELIVERY','ORDER_DELIVERED','ORDER_CANCELLED']
      .map(type => ['user', type, { orderId: id }, '/tracking?orderId=' + id]),
  ]) {
    const payload = { recipientId: id, recipientRole, type, ...reference };
    await sw.dispatch('push', { data: { json: () => payload } });
    assert.equal(alerts.at(-1).silent, false);
    await sw.dispatch('notificationclick', { notification: { close() {}, data: alerts.at(-1).data } });
    assert.equal(opened.at(-1), path);
  }
  assert.deepEqual(messages, ['DELIVERY_TASK_ASSIGNED','DELIVERY_TASK_CANCELLED']);
  const count = alerts.length;
  for (const invalid of [{ recipientRole: 'driver', taskId: '../admin' }, { recipientRole: 'user', taskId: id }]) {
    await sw.dispatch('push', { data: { json: () => ({ type: 'DELIVERY_TASK_ASSIGNED', recipientId: id, ...invalid }) } });
  }
  assert.equal(alerts.length, count);
});

test('installs only public shell and fallback, waits for consent, and purges legacy Sadeem caches', async () => {
  const sw = worker(undefined, {}, key => {
    assert.equal(key.credentials, 'omit');
    assert.equal(key.redirect, 'error');
    if (key.url.includes('/images/logo/')) assert.match(key.headers.get('Accept'), /image\/webp/);
  });
  await sw.dispatch('install');
  for (const key of ['/offline.html', '/_next/static/app.js', '/placeholder_product.svg', '/offline-view',
    '/optimized/Almarai-Regular.woff2', '/optimized/Alexandria-Variable.woff2',
    '/optimized/mark-light.webp', '/images/logo/v6-logo-dark.png']) assert.ok(sw.saved.has(key), key);
  assert.equal(sw.saved.has('/fonts/Almarai-Regular.ttf'), false);
  assert.equal(sw.skipped(), false);
  await sw.dispatch('message', { data: { type: 'SKIP_WAITING' } });
  assert.equal(sw.skipped(), true);
  await sw.dispatch('activate');
  assert.deepEqual(sw.deleted, ['sadeem-driver-pwa-v2', 'sadeem-pwa-v0']);
});

test('a missing dependency rejects installation before the offline reader is published', async () => {
  const sw = worker(undefined, {}, key => {
    if (key.url.endsWith('/optimized/Almarai-Regular.woff2')) throw Error('interrupted');
  });
  await assert.rejects(sw.dispatch('install'), /interrupted/);
  assert.equal(sw.saved.has('/offline-view'), false);
  assert.equal(sw.skipped(), false);
  assert.deepEqual(sw.deleted, []);
});

test('bypasses APIs, writes, product images, RSC and other origins', async () => {
  const sw = worker();
  for (const req of [
    request('/api/delivery/my-balance', 'navigate'),
    request('https://api.sadeem.shop/api/orders', 'navigate'),
    { ...request('/checkout', 'navigate'), method: 'POST' },
    request('/_next/image?url=product'), request('/account?_rsc=x'),
    { ...request('https://other.example/_next/static/x.js'), destination: 'script' },
  ]) assert.equal(await sw.load(req), undefined);
});

test('offline navigation never replays personal data or masks HTTP errors', async () => {
  let online = true;
  const sw = worker(async () => {
    if (!online) throw new Error('offline');
    return new Response('private', { status: 403 });
  });
  await sw.dispatch('install');
  const account = request('/account', 'navigate');
  assert.equal((await sw.load(account)).status, 403);
  online = false;
  assert.equal((await sw.load(account)).status, 302);
  assert.equal(sw.saved.has(account.url), false);
});

test('live responses always win, including 401 and 500, and only supported pages redirect on network failure', async () => {
  let status = 200;
  const sw = worker(async () => {
    if (!status) throw Error('offline');
    return new Response('live', { status });
  });
  await sw.dispatch('install');
  for (status of [200, 401, 403, 500]) {
    const res = await sw.load(request('/account/wallet', 'navigate'));
    assert.equal(res.status, status);
    assert.equal(await res.text(), 'live');
  }
  status = 0;
  for (const path of ['/account/wallet', '/cart', '/orders', '/tracking?orderId=123', '/driver/tasks/123', '/launch', '/', '/product/abc', '/store/abc', '/wishlist', '/explore', '/account', '/driver/balance']) {
    const redirect = await sw.load(request(path, 'navigate'));
    const url = new URL(redirect.headers.get('location'));
    assert.equal(url.pathname, '/offline-view');
    assert.equal(url.searchParams.get('from'), path);
    assert.match(await (await sw.load(request(url, 'navigate'))).text(), /sadeem-offline/);
  }
  for (const path of ['/checkout', '/admin', '/account/reviews', '/auth/login']) {
    assert.equal(await (await sw.load(request(path, 'navigate'))).text(), 'offline');
  }
});

test('only reuses public immutable Next assets', async () => {
  let calls = 0;
  const sw = worker(async () => new Response('chunk', {
    headers: { 'Cache-Control': ++calls === 1 ? 'private, immutable' : 'public, immutable' },
  }));
  const chunk = { ...request('/_next/static/app.js'), destination: 'script' };
  await sw.load(chunk);
  assert.equal(sw.saved.size, 0);
  await sw.load(chunk);
  assert.equal(await (await sw.load(chunk)).text(), 'chunk');
  assert.equal(calls, 2);
});

test('layout assets use the network first and only fall back for images and fonts', async () => {
  let offline = false;
  const sw = worker(async () => {
    if (offline) throw new Error('offline');
    return new Response('live');
  });
  await sw.dispatch('install');
  const logo = { ...request('/images/logo/v6-logo-dark.png'), destination: 'image' };
  assert.equal(await (await sw.load(logo)).text(), 'live');
  offline = true;
  assert.equal(await (await sw.load(logo)).text(), 'static');
  assert.equal(await (await sw.load({ ...request('/optimized/Almarai-Regular.woff2'), destination: 'font' })).text(), 'static');
  assert.equal(await (await sw.load({ ...request('/optimized/mark-light.webp'), destination: 'image' })).text(), 'static');
  assert.equal(await sw.load({ ...logo, destination: '' }), undefined);
  assert.equal(await sw.load({ ...request('/images/products/abc.png'), destination: 'image' }), undefined);
});

test('closed app opens the correct destination for a new order and a driver assignment', async () => {
  const alerts = [], opened = [];
  const id = 'b'.repeat(24);
  const sw = worker(null, {
    registration: { showNotification: async (_, options) => alerts.push(options) },
    clients: { matchAll: async () => [], openWindow: async url => opened.push(url) },
  });
  for (const payload of [
    { recipientRole: 'seller', type: 'STORE_NEW_ORDER', orderId: id },
    { recipientRole: 'driver', type: 'DELIVERY_TASK_ASSIGNED', taskId: id },
  ]) {
    await sw.dispatch('push', { data: { json: () => ({ recipientId: id, ...payload }) } });
    assert.equal(alerts.at(-1).silent, false);
    await sw.dispatch('notificationclick', { notification: { close() {}, data: alerts.at(-1).data } });
  }
  assert.deepEqual(opened, ['/merchant/orders?orderId=' + id, '/driver/tasks/' + id]);
});

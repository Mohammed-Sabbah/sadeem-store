import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source = readFileSync(new URL('../../public/sw.js', import.meta.url), 'utf8');
const origin = 'https://sadeem.shop';
const request = (path, mode = 'cors') => ({ url: new URL(path, origin).href, method: 'GET', mode });

function worker(fetch, overrides = {}) {
  const events = {};
  const saved = new Map();
  const deleted = [];
  let skipped = false;
  const cache = {
    add: async ({ url }) => saved.set(new URL(url).pathname, new Response('offline')),
    match: async (key) => saved.get(key.url ?? key)?.clone(),
    put: async (key, response) => saved.set(key.url, response),
  };
  vm.runInNewContext(source, {
    URL, Response, fetch,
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
  const merchant = { url: origin + '/merchant/dashboard', focused: true, visibilityState: 'visible', postMessage: data => messages.push(data.orderId) };
  const sw = worker(null, {
    registration: { showNotification: async (_, options) => alerts.push(options) },
    clients: {
      matchAll: async () => [merchant, { ...merchant, focused: false }, { url: origin + '/account' }],
      openWindow: async url => opened.push(url),
    },
  });
  await sw.dispatch('push', { data: { json: () => payload } });
  assert.deepEqual(messages, [orderId, orderId]);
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
  assert.equal(alerts[2].data.orderId, null);
  assert.equal(messages.length, 4);
});

test('installs only fallback, waits for consent, and purges legacy Sadeem caches', async () => {
  const sw = worker();
  await sw.dispatch('install');
  assert.deepEqual([...sw.saved.keys()], ['/offline.html']);
  assert.equal(sw.skipped(), false);
  await sw.dispatch('message', { data: { type: 'SKIP_WAITING' } });
  assert.equal(sw.skipped(), true);
  await sw.dispatch('activate');
  assert.deepEqual(sw.deleted, ['sadeem-driver-pwa-v2', 'sadeem-pwa-v0']);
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
  assert.equal(await (await sw.load(account)).text(), 'offline');
  assert.equal(sw.saved.size, 1);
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

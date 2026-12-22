import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PUSH_OWNER, releaseMerchantPush } from './pushLifecycle.ts';

test('push cleanup preserves the same merchant and releases a switched or signed-out device', async t => {
  const records = new Map([[PUSH_OWNER, 'seller1']]);
  let unsubscribed = 0;
  const closed = [];
  const registration = {
    pushManager: { getSubscription: async () => ({ unsubscribe: async () => { unsubscribed++; } }) },
    getNotifications: async () => ['sadeem-order-1', 'another-app'].map(tag => ({ tag, close: () => closed.push(tag) })),
  };
  const overrides = {
    navigator: { serviceWorker: { getRegistration: async () => registration } },
    localStorage: { getItem: key => records.get(key), removeItem: key => records.delete(key) },
  };
  for (const [key, value] of Object.entries(overrides)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => previous ? Object.defineProperty(globalThis, key, previous) : Reflect.deleteProperty(globalThis, key));
  }
  await releaseMerchantPush('seller1');
  assert.equal(unsubscribed, 0);
  await releaseMerchantPush('seller2');
  assert.equal(records.size, 0);
  assert.equal(unsubscribed, 1);
  assert.deepEqual(closed, ['sadeem-order-1']);
  records.set(PUSH_OWNER, 'seller2');
  await releaseMerchantPush();
  assert.equal(unsubscribed, 2);
});

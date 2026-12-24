import test from 'node:test';
import assert from 'node:assert/strict';
import { saveBalance, saveOffline, saveOrders, readOffline, syncOfflineOwner } from './offlinePages.ts';

const storage = new Map();
globalThis.localStorage = {
  getItem: key => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, value),
  removeItem: key => storage.delete(key),
};

test('new balance replaces the old amount even at zero and excludes transaction details', () => {
  syncOfflineOwner('one', 'customer');
  saveBalance({ userId: 'one', balance: 60, withdrawableBalance: 35, storeCreditBalance: 25, proof: 'secret' });
  assert.equal(readOffline('balance', 'customer:one').value.totalBalance, 60);
  assert.ok(!JSON.stringify([...storage]).includes('secret'));
  saveBalance({ userId: 'one', balance: 0, withdrawableBalance: 0 });
  assert.equal(readOffline('balance', 'customer:one').value.totalBalance, 0);
});

test('switching accounts, late writes, role changes and logout cannot restore another balance', () => {
  syncOfflineOwner('one', 'customer');
  saveBalance({ userId: 'one', balance: 6, withdrawableBalance: 6 });
  syncOfflineOwner('two', 'customer');
  saveBalance({ userId: 'one', balance: 9, withdrawableBalance: 9 });
  assert.equal(readOffline('balance', 'customer:one'), null);
  assert.equal(readOffline('balance', 'customer:two'), null);
  syncOfflineOwner('two', 'courier');
  saveOffline('driver', 'courier:two', true);
  syncOfflineOwner();
  assert.equal(readOffline('driver', 'courier:two'), null);
  assert.equal(storage.has('sadeem:offline:v2:driver'), false);
});

test('orders must belong to this customer and do not persist delivery secrets', () => {
  syncOfflineOwner('one', 'customer');
  const order = { userId: { _id: 'two' }, storeId: 'store', items: [], verificationCode: 'secret' };
  saveOrders('one', [order]);
  assert.equal(readOffline('orders', 'customer:one'), null);
  saveOrders('one', [{ ...order, userId: 'one' }]);
  assert.equal(readOffline('orders', 'customer:one').value.length, 1);
  assert.ok(!JSON.stringify([...storage]).includes('secret'));
  saveOrders('one', []);
  assert.deepEqual(readOffline('orders', 'customer:one').value, []);
});

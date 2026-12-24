import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';

const require = createRequire(import.meta.url);
const ts = require('typescript');

function transpile(relativePath) {
  const source = readFileSync(new URL(relativePath, import.meta.url), 'utf8');
  return ts.transpileModule(source, { compilerOptions: { module: 1 } }).outputText;
}

function createFakeIndexedDB({ failQueueWrite = false } = {}) {
  const stores = {
    cached_tasks: new Map(),
    cached_meta: new Map(),
    offline_actions: new Map(),
  };

  const makeStoreApi = (name) => ({
    clear() {
      stores[name].clear();
    },
    put(value) {
      const key = name === 'cached_tasks' ? value._id : name === 'cached_meta' ? value.key : value.id;
      stores[name].set(key, structuredClone(value));
    },
    delete(key) {
      stores[name].delete(key);
    },
    get(key) {
      const req = { result: structuredClone(stores[name].get(key)), onsuccess: null, onerror: null };
      queueMicrotask(() => req.onsuccess?.());
      return req;
    },
    getAll() {
      const req = { result: Array.from(stores[name].values()).map((v) => structuredClone(v)), onsuccess: null, onerror: null };
      queueMicrotask(() => req.onsuccess?.());
      return req;
    },
  });

  const db = {
    objectStoreNames: { contains: (n) => n in stores },
    createObjectStore: () => ({}),
    close: () => {},
    onversionchange: null,
    transaction(names) {
      const tx = {
        oncomplete: null,
        onerror: null,
        objectStore: (n) => makeStoreApi(n),
      };
      const isActionWrite =
        failQueueWrite &&
        (names === 'offline_actions' || (Array.isArray(names) && names.includes('offline_actions')));
      // IndexedDB completes a transaction after all request callbacks.
      setImmediate(() => {
        if (isActionWrite) tx.onerror?.();
        else tx.oncomplete?.();
      });
      return tx;
    },
  };

  return {
    stores,
    indexedDB: {
      open() {
        const req = { result: db, onupgradeneeded: null, onsuccess: null, onerror: null, error: null };
        queueMicrotask(() => req.onsuccess?.({ target: req }));
        return req;
      },
    },
  };
}

function loadDriverModules({ failQueueWrite = false, patch, sessionOwner = 'driver-1' } = {}) {
  const network = { onLine: false };
  const { indexedDB, stores } = createFakeIndexedDB({ failQueueWrite });
  const storageExports = {};
  const win = {
    indexedDB,
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent() {},
  };

  vm.runInNewContext(transpile('./driverStorage.ts'), {
    exports: storageExports,
    window: win,
    indexedDB,
    Error,
    Promise,
  });

  const serviceExports = {};
  const serviceCode = transpile('./driver.service.ts');
  vm.runInNewContext(serviceCode, {
    exports: serviceExports,
    URLSearchParams,
    window: win,
    CustomEvent: class CustomEvent {
      constructor(type) {
        this.type = type;
      }
    },
    navigator: network,
    require: (id) => {
      if (id === '@/features/auth/services/auth.service') {
        return { authService: { getMe: async () => ({
          success: true, data: { user: { role: 'driver', _id: sessionOwner } },
        }) } };
      }
      if (id === '@/shared/lib/coreApi') {
        return {
          getRequest: async () => ({ success: false, statusCode: 500, message: 'تعذر الاتصال بالخادم' }),
          patchRequest: patch ?? (async () => ({ success: false, statusCode: 500, message: 'تعذر الاتصال بالخادم' })),
          sendRequest: async () => ({ success: false, statusCode: 500, message: 'تعذر الاتصال بالخادم' }),
        };
      }
      if (id === '../utils/sadeemBinary') {
        return {
          encodeCancelUnavailableBinary: () => null,
          encodeCompleteTaskBinary: () => null,
          SADEEM_BIN_MIME: 'application/octet-stream',
        };
      }
      if (id === './driverStorage') return storageExports;
      throw new Error(`Unexpected require: ${id}`);
    },
  });

  return { storage: storageExports, service: serviceExports.driverService, stores, network };
}

test('offline writes deduplicate by owner and action URL, preserving the first completion', async () => {
  const { storage, service } = loadDriverModules();
  storage.setDriverStorageOwner('driver-1');
  assert.equal((await service.getMyBalance()).success, false);
  for (let i = 0; i < 2; i++) assert.equal((await service.startTask('t')).success, true);
  assert.equal((await service.completeTask('t', { code: '123' })).success, true);
  assert.equal((await service.completeTask('t', { code: '456' })).success, false);
  assert.equal(await service.getPendingActionsCount(), 2);
  storage.setDriverStorageOwner('driver-2');
  assert.equal(await service.getPendingActionsCount(), 0);
});

test('a task can queue separate completions for different order groups', async () => {
  const { storage, service } = loadDriverModules();
  storage.setDriverStorageOwner('driver-1');
  const first = { orderGroupId: 'group-a', verificationCode: '123456' };
  const second = { orderGroupId: 'group-b', verificationCode: '654321' };
  for (const payload of [first, second, first]) {
    assert.equal((await service.completeTask('t', payload)).success, true);
  }
  assert.equal((await service.completeTask('t', { ...first, verificationCode: '000000' })).success, false);
  const actions = await storage.getQueuedDriverActions();
  assert.equal(actions.length, 2);
  for (const payload of [first, second]) {
    assert.ok(actions.some(row => row.payload.orderGroupId === payload.orderGroupId &&
      row.payload.verificationCode === payload.verificationCode));
  }
});

test('session mismatch and another tab holding the lock prevent replay', async () => {
  let calls = 0;
  for (const locked of [true, false]) {
    const { storage, service, network } = loadDriverModules({
      sessionOwner: locked ? 'driver-1' : 'driver-2', patch: async () => { calls++; return { success: true }; },
    });
    storage.setDriverStorageOwner('driver-1');
    await service.startTask('t');
    network.onLine = true;
    if (locked) network.locks = { request: (_, opts, cb) => cb(opts.ifAvailable ? null : {}) };
    assert.equal((await service.syncQueuedActions()).remaining, 1);
  }
  assert.equal(calls, 0);
});

test('concurrent sync preserves FIFO across transient failures and removes acknowledged actions', async () => {
  const calls = [];
  const results = [503, 429, 401, 200, 409];
  const { storage, service, network } = loadDriverModules({ patch: async url => {
    calls.push(url);
    const statusCode = results.shift();
    return { success: statusCode === 200, statusCode, message: 'rejected' };
  } });
  storage.setDriverStorageOwner('driver-1');
  await service.startTask('t');
  await service.confirmOrderPickup('t', 'o');
  network.onLine = true;
  await Promise.all([service.syncQueuedActions(), service.syncQueuedActions()]);
  assert.equal(calls.length, 1);
  for (let i = 0; i < 2; i++) assert.equal((await service.syncQueuedActions()).remaining, 2);
  const result = await service.syncQueuedActions();
  assert.equal(result.synced, 1);
  assert.equal(result.remaining, 0);
  assert.equal(result.droppedErrors.length, 1);
  assert.ok(calls.slice(0, 4).every(url => url.endsWith('/start')));
  assert.ok(calls[4].endsWith('/pickup-confirm'));
});

test('driverStorage isolates cached tasks, balance, and offline actions per driver owner', async () => {
  const { storage } = loadDriverModules();

  storage.setDriverStorageOwner('driver-1');
  await storage.cacheDriverTasks([{ _id: 't1', createdAt: '2026-01-01T00:00:00Z' }]);
  await storage.cacheDriverBalance({ totalEarnings: 50, totalPayouts: 0, balance: 50, earningsCount: 2 });
  assert.equal(
    await storage.queueDriverAction({ id: 'a1', type: 'START_TASK', taskId: 't1', url: '/x', createdAt: 100 }),
    true
  );

  // Switch to driver-2 (even without explicit clear) -> must see none of driver-1 data
  storage.setDriverStorageOwner('driver-2');
  assert.equal((await storage.getCachedDriverTasks()).length, 0);
  assert.equal(await storage.getCachedDriverTaskById('t1'), undefined);
  assert.equal(await storage.getCachedDriverBalance(), null);
  assert.equal((await storage.getQueuedDriverActions()).length, 0);

  // Logged out (null owner) -> writes are rejected and reads are empty
  storage.setDriverStorageOwner(null);
  assert.equal(
    await storage.queueDriverAction({ id: 'a2', type: 'START_TASK', taskId: 't2', url: '/y', createdAt: 200 }),
    false
  );
  assert.equal((await storage.getQueuedDriverActions()).length, 0);

  // Switching back to driver-1 still sees driver-1 queued action and clearDriverCache removes tasks/balance
  storage.setDriverStorageOwner('driver-1');
  assert.equal((await storage.getQueuedDriverActions()).length, 1);
  await storage.clearDriverCache();
  assert.equal((await storage.getCachedDriverTasks()).length, 0);
  assert.equal(await storage.getCachedDriverBalance(), null);
});

test('driverService returns failure when IndexedDB queue write fails offline', async () => {
  const { storage, service } = loadDriverModules({ failQueueWrite: true });
  storage.setDriverStorageOwner('driver-1');

  const startRes = await service.startTask('task-1');
  assert.equal(startRes.success, false);
  assert.equal(startRes.offline, false);

  const pickupRes = await service.confirmOrderPickup('task-1', 'order-1');
  assert.equal(pickupRes.success, false);

  const cancelRes = await service.cancelUnavailableItem('task-1', 'order-1', 'var-1', 'out of stock');
  assert.equal(cancelRes.success, false);

  const completeRes = await service.completeTask('task-1', { items: [{ orderId: 'order-1', outcome: 'succeeded' }] });
  assert.equal(completeRes.success, false);
});

test('an online request failure never substitutes locally saved tasks or balances', async () => {
  const { storage, service, network } = loadDriverModules();
  storage.setDriverStorageOwner('driver-1');
  await storage.cacheDriverTasks([{ _id: 't' }]);
  await storage.cacheDriverBalance({ balance: 75 });
  network.onLine = true;
  assert.equal((await service.getTasks()).success, false);
  assert.equal((await service.getTaskById('t')).success, false);
  assert.equal((await service.getMyBalance()).success, false);
  network.onLine = false;
  assert.equal((await service.getTaskById('t')).task._id, 't');
});

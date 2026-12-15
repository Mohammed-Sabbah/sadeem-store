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
      queueMicrotask(() => {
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

function loadDriverModules({ failQueueWrite = false } = {}) {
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
    window: win,
    CustomEvent: class CustomEvent {
      constructor(type) {
        this.type = type;
      }
    },
    navigator: { onLine: false },
    require: (id) => {
      if (id === '@/shared/lib/coreApi') {
        return {
          getRequest: async () => ({ success: false, statusCode: 500, message: 'تعذر الاتصال بالخادم' }),
          patchRequest: async () => ({ success: false, statusCode: 500, message: 'تعذر الاتصال بالخادم' }),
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

  return { storage: storageExports, service: serviceExports.driverService, stores };
}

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

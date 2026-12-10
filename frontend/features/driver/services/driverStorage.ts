'use client';

import type {
  CompleteTaskPayload,
  DriverBalanceSummary,
  DriverDeliveryTask,
} from '../types/driver.types';

const DB_NAME = 'sadeem_driver_db';
const DB_VERSION = 1;

export type QueuedDriverAction =
  | {
      id: string;
      type: 'START_TASK';
      taskId: string;
      url: string;
      createdAt: number;
    }
  | {
      id: string;
      type: 'PICKUP_CONFIRM';
      taskId: string;
      orderId: string;
      url: string;
      createdAt: number;
    }
  | {
      id: string;
      type: 'COMPLETE_TASK';
      taskId: string;
      url: string;
      payload: CompleteTaskPayload;
      createdAt: number;
    }
  | {
      id: string;
      type: 'CANCEL_UNAVAILABLE';
      taskId: string;
      url: string;
      cancellationReason: string;
      createdAt: number;
    };

let dbPromise: Promise<IDBDatabase> | null = null;

function openDriverDB(): Promise<IDBDatabase> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.reject(new Error('IndexedDB unavailable'));
  }

  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains('cached_tasks')) {
        db.createObjectStore('cached_tasks', { keyPath: '_id' });
      }
      if (!db.objectStoreNames.contains('cached_meta')) {
        db.createObjectStore('cached_meta', { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains('offline_actions')) {
        db.createObjectStore('offline_actions', { keyPath: 'id' });
      }
    };

    req.onsuccess = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };

    req.onerror = () => {
      dbPromise = null;
      reject(req.error || new Error('Failed to open IndexedDB'));
    };
  });

  return dbPromise;
}

export async function cacheDriverTasks(
  tasks: DriverDeliveryTask[]
): Promise<void> {
  try {
    const db = await openDriverDB();
    await new Promise<void>((resolve) => {
      const tx = db.transaction('cached_tasks', 'readwrite');
      const store = tx.objectStore('cached_tasks');
      store.clear();
      for (const task of tasks) {
        store.put(task);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // non-fatal cache write
  }
}

export async function cacheSingleDriverTask(
  task: DriverDeliveryTask
): Promise<void> {
  try {
    const db = await openDriverDB();
    await new Promise<void>((resolve) => {
      const tx = db.transaction('cached_tasks', 'readwrite');
      tx.objectStore('cached_tasks').put(task);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // non-fatal cache write
  }
}

export async function getCachedDriverTasks(): Promise<DriverDeliveryTask[]> {
  try {
    const db = await openDriverDB();
    return await new Promise((resolve) => {
      const tx = db.transaction('cached_tasks', 'readonly');
      const req = tx.objectStore('cached_tasks').getAll();
      req.onsuccess = () => {
        const rows = (req.result || []) as DriverDeliveryTask[];
        rows.sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
        resolve(rows);
      };
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

export async function getCachedDriverTaskById(
  taskId: string
): Promise<DriverDeliveryTask | undefined> {
  try {
    const db = await openDriverDB();
    return await new Promise((resolve) => {
      const tx = db.transaction('cached_tasks', 'readonly');
      const req = tx.objectStore('cached_tasks').get(taskId);
      req.onsuccess = () => resolve(req.result as DriverDeliveryTask | undefined);
      req.onerror = () => resolve(undefined);
    });
  } catch {
    return undefined;
  }
}

export async function cacheDriverBalance(
  balance: DriverBalanceSummary
): Promise<void> {
  try {
    const db = await openDriverDB();
    await new Promise<void>((resolve) => {
      const tx = db.transaction('cached_meta', 'readwrite');
      tx.objectStore('cached_meta').put({ key: 'balance', value: balance });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // non-fatal
  }
}

export async function getCachedDriverBalance(): Promise<DriverBalanceSummary | null> {
  try {
    const db = await openDriverDB();
    return await new Promise((resolve) => {
      const tx = db.transaction('cached_meta', 'readonly');
      const req = tx.objectStore('cached_meta').get('balance');
      req.onsuccess = () => {
        const record = req.result as
          | { key: string; value: DriverBalanceSummary }
          | undefined;
        resolve(record?.value || null);
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function queueDriverAction(
  action: QueuedDriverAction
): Promise<boolean> {
  try {
    const db = await openDriverDB();
    return await new Promise((resolve) => {
      const tx = db.transaction('offline_actions', 'readwrite');
      tx.objectStore('offline_actions').put(action);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    });
  } catch {
    return false;
  }
}

export async function getQueuedDriverActions(): Promise<QueuedDriverAction[]> {
  try {
    const db = await openDriverDB();
    return await new Promise((resolve) => {
      const tx = db.transaction('offline_actions', 'readonly');
      const req = tx.objectStore('offline_actions').getAll();
      req.onsuccess = () => {
        const rows = (req.result || []) as QueuedDriverAction[];
        rows.sort((a, b) => a.createdAt - b.createdAt);
        resolve(rows);
      };
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

export async function removeQueuedDriverAction(id: string): Promise<void> {
  try {
    const db = await openDriverDB();
    await new Promise<void>((resolve) => {
      const tx = db.transaction('offline_actions', 'readwrite');
      tx.objectStore('offline_actions').delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // non-fatal
  }
}

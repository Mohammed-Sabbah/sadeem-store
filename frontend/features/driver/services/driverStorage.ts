'use client';

import type {
  CompleteTaskPayload,
  DriverBalanceSummary,
  DriverDeliveryTask,
} from '../types/driver.types';

const DB_NAME = 'sadeem_driver_db';
const DB_VERSION = 1;

let activeDriverOwnerId: string | null = null;

export function setDriverStorageOwner(driverId: string | null | undefined): void {
  const normalized = typeof driverId === 'string' && driverId.trim() ? driverId.trim() : null;
  activeDriverOwnerId = normalized;
}

export function getDriverStorageOwner(): string | null {
  return activeDriverOwnerId;
}

export type QueuedDriverAction =
  | {
      id: string;
      ownerId: string;
      type: 'START_TASK';
      taskId: string;
      url: string;
      createdAt: number;
    }
  | {
      id: string;
      ownerId: string;
      type: 'PICKUP_CONFIRM';
      taskId: string;
      orderId: string;
      url: string;
      createdAt: number;
    }
  | {
      id: string;
      ownerId: string;
      type: 'COMPLETE_TASK';
      taskId: string;
      url: string;
      payload: CompleteTaskPayload;
      createdAt: number;
    }
  | {
      id: string;
      ownerId: string;
      type: 'CANCEL_UNAVAILABLE';
      taskId: string;
      url: string;
      cancellationReason: string;
      createdAt: number;
    };

export type NewQueuedDriverAction =
  | Omit<Extract<QueuedDriverAction, { type: 'START_TASK' }>, 'ownerId'>
  | Omit<Extract<QueuedDriverAction, { type: 'PICKUP_CONFIRM' }>, 'ownerId'>
  | Omit<Extract<QueuedDriverAction, { type: 'COMPLETE_TASK' }>, 'ownerId'>
  | Omit<Extract<QueuedDriverAction, { type: 'CANCEL_UNAVAILABLE' }>, 'ownerId'>;

type StoredDriverTask = DriverDeliveryTask & { __ownerId?: string };

function resolveOwnerId(explicitOwnerId?: string | null): string | null {
  if (typeof explicitOwnerId === 'string' && explicitOwnerId.trim()) {
    return explicitOwnerId.trim();
  }
  return explicitOwnerId === undefined ? activeDriverOwnerId : null;
}

function balanceMetaKey(ownerId: string): string {
  return `balance:${ownerId}`;
}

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
  tasks: DriverDeliveryTask[],
  explicitOwnerId?: string | null
): Promise<void> {
  const ownerId = resolveOwnerId(explicitOwnerId);
  if (!ownerId) return;
  try {
    const db = await openDriverDB();
    await new Promise<void>((resolve) => {
      const tx = db.transaction('cached_tasks', 'readwrite');
      const store = tx.objectStore('cached_tasks');
      store.clear();
      for (const task of tasks) {
        store.put({ ...task, __ownerId: ownerId });
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // non-fatal cache write
  }
}

export async function cacheSingleDriverTask(
  task: DriverDeliveryTask,
  explicitOwnerId?: string | null
): Promise<void> {
  const ownerId = resolveOwnerId(explicitOwnerId);
  if (!ownerId) return;
  try {
    const db = await openDriverDB();
    await new Promise<void>((resolve) => {
      const tx = db.transaction('cached_tasks', 'readwrite');
      tx.objectStore('cached_tasks').put({ ...task, __ownerId: ownerId });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // non-fatal cache write
  }
}

function stripOwner(row: StoredDriverTask): DriverDeliveryTask {
  const copy = { ...row };
  delete copy.__ownerId;
  return copy as DriverDeliveryTask;
}

export async function getCachedDriverTasks(
  explicitOwnerId?: string | null
): Promise<DriverDeliveryTask[]> {
  const ownerId = resolveOwnerId(explicitOwnerId);
  if (!ownerId) return [];
  try {
    const db = await openDriverDB();
    return await new Promise((resolve) => {
      const tx = db.transaction('cached_tasks', 'readonly');
      const req = tx.objectStore('cached_tasks').getAll();
      req.onsuccess = () => {
        const rows = ((req.result || []) as StoredDriverTask[])
          .filter((row) => row.__ownerId === ownerId)
          .map(stripOwner);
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
  taskId: string,
  explicitOwnerId?: string | null
): Promise<DriverDeliveryTask | undefined> {
  const ownerId = resolveOwnerId(explicitOwnerId);
  if (!ownerId) return undefined;
  try {
    const db = await openDriverDB();
    return await new Promise((resolve) => {
      const tx = db.transaction('cached_tasks', 'readonly');
      const req = tx.objectStore('cached_tasks').get(taskId);
      req.onsuccess = () => {
        const row = req.result as StoredDriverTask | undefined;
        if (!row || row.__ownerId !== ownerId) {
          resolve(undefined);
          return;
        }
        resolve(stripOwner(row));
      };
      req.onerror = () => resolve(undefined);
    });
  } catch {
    return undefined;
  }
}

export async function cacheDriverBalance(
  balance: DriverBalanceSummary,
  explicitOwnerId?: string | null
): Promise<void> {
  const ownerId = resolveOwnerId(explicitOwnerId);
  if (!ownerId) return;
  try {
    const db = await openDriverDB();
    await new Promise<void>((resolve) => {
      const tx = db.transaction('cached_meta', 'readwrite');
      tx.objectStore('cached_meta').put({ key: balanceMetaKey(ownerId), value: balance });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // non-fatal
  }
}

export async function getCachedDriverBalance(
  explicitOwnerId?: string | null
): Promise<DriverBalanceSummary | null> {
  const ownerId = resolveOwnerId(explicitOwnerId);
  if (!ownerId) return null;
  try {
    const db = await openDriverDB();
    return await new Promise((resolve) => {
      const tx = db.transaction('cached_meta', 'readonly');
      const req = tx.objectStore('cached_meta').get(balanceMetaKey(ownerId));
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
  action: NewQueuedDriverAction,
  explicitOwnerId?: string | null
): Promise<boolean> {
  const ownerId = resolveOwnerId(explicitOwnerId);
  if (!ownerId) return false;
  try {
    const db = await openDriverDB();
    return await new Promise((resolve) => {
      const tx = db.transaction('offline_actions', 'readwrite');
      const store = tx.objectStore('offline_actions');
      // Check and insert atomically across tabs. Never replace a pending completion payload.
      const request = store.getAll();
      let accepted = false;
      request.onsuccess = () => {
        if (activeDriverOwnerId !== ownerId) return;
        const pending = (request.result as QueuedDriverAction[]).find(
          row => row.ownerId === ownerId && row.url === action.url &&
            (row.type !== 'COMPLETE_TASK' || action.type !== 'COMPLETE_TASK' ||
              row.payload.orderGroupId === action.payload.orderGroupId)
        );
        if (pending) {
          accepted = pending.type === action.type &&
            (action.type !== 'COMPLETE_TASK' || (pending.type === 'COMPLETE_TASK' &&
              JSON.stringify(action.payload) === JSON.stringify(pending.payload))) &&
            (action.type !== 'CANCEL_UNAVAILABLE' || (pending.type === 'CANCEL_UNAVAILABLE' &&
              action.cancellationReason === pending.cancellationReason));
          return;
        }
        store.put({ ...action, id: ownerId + ':' + action.id, ownerId });
        accepted = true;
      };
      tx.oncomplete = () => resolve(accepted);
      tx.onabort = () => resolve(false);
      tx.onerror = () => resolve(false);
    });
  } catch {
    return false;
  }
}

export async function getQueuedDriverActions(
  explicitOwnerId?: string | null
): Promise<QueuedDriverAction[]> {
  const ownerId = resolveOwnerId(explicitOwnerId);
  if (!ownerId) return [];
  try {
    const db = await openDriverDB();
    return await new Promise((resolve) => {
      const tx = db.transaction('offline_actions', 'readonly');
      const req = tx.objectStore('offline_actions').getAll();
      req.onsuccess = () => {
        const rows = ((req.result || []) as QueuedDriverAction[]).filter(
          (row) => row.ownerId === ownerId
        );
        rows.sort((a, b) => a.createdAt - b.createdAt);
        resolve(rows);
      };
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

export async function clearDriverCache(): Promise<void> {
  if (typeof window === 'undefined') return;
  if ('caches' in window) {
    try {
      const keys = await window.caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith('sadeem-driver-pwa-'))
          .map((key) => window.caches.delete(key))
      );
    } catch {
      // non-fatal
    }
  }
  if (!('indexedDB' in window)) return;
  try {
    const db = await openDriverDB();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(['cached_tasks', 'cached_meta'], 'readwrite');
      tx.objectStore('cached_tasks').clear();
      tx.objectStore('cached_meta').clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // non-fatal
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

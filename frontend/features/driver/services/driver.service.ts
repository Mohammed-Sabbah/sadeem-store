import { getRequest, patchRequest, sendRequest } from '@/shared/lib/coreApi';
import { authService } from '@/features/auth/services/auth.service';
import type { ServiceResult } from '@/shared/types/api.types';
import type {
  CompleteTaskPayload,
  DriverBalanceSummary,
  DriverDeliveryTask,
  DriverTasksPagination,
} from '../types/driver.types';
import {
  encodeCancelUnavailableBinary,
  encodeCompleteTaskBinary,
  SADEEM_BIN_MIME,
} from '../utils/sadeemBinary';
import {
  cacheDriverBalance,
  cacheDriverTasks,
  cacheSingleDriverTask,
  getCachedDriverBalance,
  getCachedDriverTaskById,
  getCachedDriverTasks,
  getQueuedDriverActions,
  getDriverStorageOwner,
  queueDriverAction,
  removeQueuedDriverAction,
  type QueuedDriverAction,
} from './driverStorage';

const DRIVER_REQUEST_TIMEOUT_MS = 25_000;
export const DRIVER_QUEUE_EVENT = 'sadeem:driver-queue-updated';

export interface GetDriverTasksParams {
  status?: string;
  type?: string;
  page?: number;
  limit?: number;
}

function notifyQueueUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(DRIVER_QUEUE_EVENT));
  }
}

// The offline reader must never submit a mutation using an unverified session.
function canSend() {
  return typeof navigator === 'undefined' || (navigator.onLine && window.location?.pathname !== '/offline-view');
}

function isNetworkFailure<T>(res: ServiceResult<T>): boolean {
  if (res.success) return false;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true;
  if (res.statusCode === 408) return true;
  if (
    res.statusCode === 500 &&
    typeof res.message === 'string' &&
    res.message.includes('تعذر الاتصال بالخادم')
  ) {
    return true;
  }
  return false;
}

async function sendBinaryOrJsonPatch<T>(
  path: string,
  binaryBytes: Uint8Array | null,
  jsonFallbackBody: unknown
): Promise<ServiceResult<T>> {
  if (binaryBytes) {
    // Copy into standalone ArrayBuffer so fetch BodyInit accepts it cleanly
    const arrayBuffer = binaryBytes.slice().buffer;
    return sendRequest<T>(path, {
      method: 'PATCH',
      body: arrayBuffer,
      headers: {
        'Content-Type': SADEEM_BIN_MIME,
      },
      keepalive: true,
      timeoutMs: DRIVER_REQUEST_TIMEOUT_MS,
    });
  }

  return patchRequest<T>(path, jsonFallbackBody, {
    keepalive: true,
    timeoutMs: DRIVER_REQUEST_TIMEOUT_MS,
  });
}

async function replayQueuedAction(
  action: QueuedDriverAction
): Promise<ServiceResult<unknown>> {
  switch (action.type) {
    case 'START_TASK':
    case 'PICKUP_CONFIRM':
      return patchRequest(action.url, undefined, {
        keepalive: true,
        timeoutMs: DRIVER_REQUEST_TIMEOUT_MS,
      });
    case 'COMPLETE_TASK': {
      const bin = encodeCompleteTaskBinary(action.payload);
      return sendBinaryOrJsonPatch(action.url, bin, action.payload);
    }
    case 'CANCEL_UNAVAILABLE': {
      const bin = encodeCancelUnavailableBinary(action.cancellationReason);
      return sendBinaryOrJsonPatch(action.url, bin, {
        cancellationReason: action.cancellationReason,
      });
    }
  }
}

const syncingOwners = new Set<string>();

async function replayForOwner(owner: string) {
  const actions = await getQueuedDriverActions(owner);
  let synced = 0;
  const droppedErrors: string[] = [];
  const paused = { synced, remaining: actions.length, droppedErrors };
  if (!actions.length || !navigator.onLine || getDriverStorageOwner() !== owner) return paused;

  // Another tab may have changed the cookie while this driver was offline.
  const session = await authService.getMe();
  const user = session.data?.user;
  if (!session.success || user?.role !== 'driver' || (user.id || user._id) !== owner) return paused;

  for (const action of actions) {
    if (!navigator.onLine || getDriverStorageOwner() !== owner) break;
    const res = await replayQueuedAction(action);
    if (res.success) {
      await removeQueuedDriverAction(action.id);
      synced += 1;
      continue;
    }
    // Preserve FIFO on transport errors, rate limits, expired sessions and server outages.
    if (getDriverStorageOwner() !== owner || isNetworkFailure(res) ||
        ![400, 403, 404, 409, 422].includes(res.statusCode ?? 0)) break;
    await removeQueuedDriverAction(action.id);
    if (res.message) droppedErrors.push(res.message);
  }
  notifyQueueUpdated();
  return { synced, remaining: (await getQueuedDriverActions(owner)).length, droppedErrors };
}

export const driverService = {
  async getTasks(params: GetDriverTasksParams = {}): Promise<{
    success: boolean;
    tasks: DriverDeliveryTask[];
    pagination?: DriverTasksPagination;
    fromCache?: boolean;
    message?: string;
  }> {
    const query = new URLSearchParams();
    if (params.status && params.status !== 'all') query.set('status', params.status);
    if (params.type && params.type !== 'all') query.set('type', params.type);
    if (params.page) query.set('page', String(params.page));
    if (params.limit) query.set('limit', String(params.limit));

    const qs = query.toString();
    const path = `/api/delivery${qs ? `?${qs}` : ''}`;

    const owner = getDriverStorageOwner();
    if (canSend()) {
      const res = await getRequest<{
        deliveryTasks: DriverDeliveryTask[];
        pagination: DriverTasksPagination;
      }>(path, { timeoutMs: DRIVER_REQUEST_TIMEOUT_MS });

      if (res.success) {
        const list = res.data?.deliveryTasks || [];
        if (!params.status || params.status === 'all') {
          if (owner === getDriverStorageOwner()) await cacheDriverTasks(list, owner);
        }
        return {
          success: true,
          tasks: list,
          pagination: res.data?.pagination,
          fromCache: false,
          message: res.message,
        };
      }

      if (canSend() || !isNetworkFailure(res)) {
        return {
          success: false,
          tasks: [],
          message: res.message,
        };
      }
    }

    const cached = await getCachedDriverTasks(owner);
    const filtered = cached.filter((t) => {
      if (params.status && params.status !== 'all' && t.status !== params.status) {
        return false;
      }
      if (params.type && params.type !== 'all' && t.type !== params.type) {
        return false;
      }
      return true;
    });

    return {
      success: true,
      tasks: filtered,
      fromCache: true,
    };
  },

  async getTaskById(taskId: string): Promise<{
    success: boolean;
    task?: DriverDeliveryTask;
    fromCache?: boolean;
    message?: string;
  }> {
    const owner = getDriverStorageOwner();
    if (canSend()) {
      const res = await getRequest<{ deliveryTask: DriverDeliveryTask }>(
        `/api/delivery/${taskId}`,
        { timeoutMs: DRIVER_REQUEST_TIMEOUT_MS }
      );

      if (res.success && res.data?.deliveryTask) {
        if (owner === getDriverStorageOwner()) await cacheSingleDriverTask(res.data.deliveryTask, owner);
        return {
          success: true,
          task: res.data.deliveryTask,
          fromCache: false,
          message: res.message,
        };
      }

      if (canSend() || !isNetworkFailure(res)) {
        return {
          success: false,
          message: res.message,
        };
      }
    }

    const cached = await getCachedDriverTaskById(taskId, owner);
    if (cached) {
      return {
        success: true,
        task: cached,
        fromCache: true,
      };
    }

    return {
      success: false,
      message: 'تعذر تحميل المهمة بدون اتصال بالإنترنت',
    };
  },

  async startTask(taskId: string): Promise<{
    success: boolean;
    task?: DriverDeliveryTask;
    offline?: boolean;
    message?: string;
  }> {
    const owner = getDriverStorageOwner();
    const url = `/api/delivery/${taskId}/start`;

    if (canSend()) {
      const res = await patchRequest<{ deliveryTask: DriverDeliveryTask }>(
        url,
        undefined,
        { keepalive: true, timeoutMs: DRIVER_REQUEST_TIMEOUT_MS }
      );
      if (res.success) {
        if (res.data?.deliveryTask) {
          if (owner === getDriverStorageOwner()) await cacheSingleDriverTask(res.data.deliveryTask, owner);
        }
        return { success: true, task: res.data?.deliveryTask, offline: false };
      }
      if (!isNetworkFailure(res)) {
        return { success: false, message: res.message };
      }
    }

    const queued = await queueDriverAction({
      id: `start_${taskId}_${Date.now()}`,
      type: 'START_TASK',
      taskId,
      url,
      createdAt: Date.now(),
    }, owner);
    if (!queued) {
      return {
        success: false,
        offline: false,
        message: 'تعذر حفظ بدء المهمة محلياً. تحقق من التخزين أو أعد المحاولة عند توفر الشبكة.',
      };
    }
    notifyQueueUpdated();

    return {
      success: true,
      offline: true,
      message: 'تم حفظ بدء المهمة محلياً وسيتم إرساله تلقائياً عند توفر الشبكة',
    };
  },

  async confirmOrderPickup(
    taskId: string,
    orderId: string
  ): Promise<{
    success: boolean;
    offline?: boolean;
    message?: string;
  }> {
    const owner = getDriverStorageOwner();
    const url = `/api/delivery/${taskId}/orders/${orderId}/pickup-confirm`;

    if (canSend()) {
      const res = await patchRequest(url, undefined, {
        keepalive: true,
        timeoutMs: DRIVER_REQUEST_TIMEOUT_MS,
      });
      if (res.success) {
        return { success: true, offline: false, message: res.message };
      }
      if (!isNetworkFailure(res)) {
        return { success: false, message: res.message };
      }
    }

    const queued = await queueDriverAction({
      id: `pickup_${taskId}_${orderId}_${Date.now()}`,
      type: 'PICKUP_CONFIRM',
      taskId,
      orderId,
      url,
      createdAt: Date.now(),
    }, owner);
    if (!queued) {
      return {
        success: false,
        offline: false,
        message: 'تعذر حفظ تأكيد الاستلام محلياً. تحقق من التخزين أو أعد المحاولة عند توفر الشبكة.',
      };
    }
    notifyQueueUpdated();

    return {
      success: true,
      offline: true,
      message: 'تم حفظ تأكيد الاستلام محلياً وسيتم إرساله عند توفر الشبكة',
    };
  },

  async cancelUnavailableItem(
    taskId: string,
    orderId: string,
    variantId: string,
    cancellationReason: string
  ): Promise<{
    success: boolean;
    offline?: boolean;
    message?: string;
  }> {
    const owner = getDriverStorageOwner();
    const url = `/api/delivery/${taskId}/orders/${orderId}/items/${variantId}/cancel-unavailable`;

    if (canSend()) {
      const bin = encodeCancelUnavailableBinary(cancellationReason);
      const res = await sendBinaryOrJsonPatch(url, bin, { cancellationReason });
      if (res.success) {
        return { success: true, offline: false, message: res.message };
      }
      if (!isNetworkFailure(res)) {
        return { success: false, message: res.message };
      }
    }

    const queued = await queueDriverAction({
      id: `cancel_item_${taskId}_${orderId}_${variantId}_${Date.now()}`,
      type: 'CANCEL_UNAVAILABLE',
      taskId,
      url,
      cancellationReason,
      createdAt: Date.now(),
    }, owner);
    if (!queued) {
      return {
        success: false,
        offline: false,
        message: 'تعذر حفظ إلغاء الصنف محلياً. تحقق من التخزين أو أعد المحاولة عند توفر الشبكة.',
      };
    }
    notifyQueueUpdated();

    return {
      success: true,
      offline: true,
      message: 'تم حفظ إلغاء الصنف محلياً وسيتم إرساله عند توفر الشبكة',
    };
  },

  async completeTask(
    taskId: string,
    payload: CompleteTaskPayload
  ): Promise<{
    success: boolean;
    task?: DriverDeliveryTask;
    offline?: boolean;
    message?: string;
  }> {
    const owner = getDriverStorageOwner();
    const url = `/api/delivery/${taskId}/complete`;

    if (canSend()) {
      const bin = encodeCompleteTaskBinary(payload);
      const res = await sendBinaryOrJsonPatch<{ deliveryTask: DriverDeliveryTask }>(
        url,
        bin,
        payload
      );
      if (res.success) {
        if (res.data?.deliveryTask) {
          if (owner === getDriverStorageOwner()) await cacheSingleDriverTask(res.data.deliveryTask, owner);
        }
        return {
          success: true,
          task: res.data?.deliveryTask,
          offline: false,
        };
      }
      if (!isNetworkFailure(res)) {
        return { success: false, message: res.message };
      }
    }

    const queued = await queueDriverAction({
      id: `complete_${taskId}_${payload.orderGroupId ?? 'task'}_${Date.now()}`,
      type: 'COMPLETE_TASK',
      taskId,
      url,
      payload,
      createdAt: Date.now(),
    }, owner);
    if (!queued) {
      return {
        success: false,
        offline: false,
        message: 'تعذر حفظ إتمام المهمة محلياً. تحقق من التخزين أو أعد المحاولة عند توفر الشبكة.',
      };
    }
    notifyQueueUpdated();

    return {
      success: true,
      offline: true,
      message: 'تم حفظ إتمام المهمة محلياً وسيُرسل تلقائياً عند توفر الشبكة',
    };
  },

  async getMyBalance(): Promise<{
    success: boolean;
    balance: DriverBalanceSummary;
    fromCache?: boolean;
    message?: string;
  }> {
    const owner = getDriverStorageOwner();
    if (canSend()) {
      const res = await getRequest<{ balance: DriverBalanceSummary }>(
        '/api/delivery/my-balance',
        { timeoutMs: DRIVER_REQUEST_TIMEOUT_MS }
      );
      if (res.success && res.data?.balance) {
        if (owner === getDriverStorageOwner()) await cacheDriverBalance(res.data.balance, owner);
        return {
          success: true,
          balance: res.data.balance,
          fromCache: false,
          message: res.message,
        };
      }
      if (canSend() || !isNetworkFailure(res)) {
        return {
          success: false,
          balance: {
            totalEarnings: 0,
            totalPayouts: 0,
            balance: 0,
            earningsCount: 0,
          },
          message: res.message,
        };
      }
    }

    const cached = await getCachedDriverBalance(owner);
    return {
      success: Boolean(cached),
      message: cached ? undefined : 'لا توجد نسخة محفوظة من الرصيد. أعد المحاولة عند الاتصال.',
      balance: cached || {
        totalEarnings: 0,
        totalPayouts: 0,
        balance: 0,
        earningsCount: 0,
      },
      fromCache: Boolean(cached),
    };
  },

  async getPendingActionsCount(): Promise<number> {
    const actions = await getQueuedDriverActions();
    return actions.length;
  },

  async syncQueuedActions(): Promise<{
    synced: number;
    remaining: number;
    droppedErrors: string[];
  }> {
    const owner = getDriverStorageOwner();
    const paused = async () => ({
      synced: 0, remaining: (await getQueuedDriverActions(owner)).length, droppedErrors: [],
    });
    if (!owner || typeof navigator === 'undefined' || syncingOwners.has(owner)) return paused();
    syncingOwners.add(owner);
    try {
      if (navigator.locks) {
        return await navigator.locks.request('sadeem:driver-sync:' + owner, { ifAvailable: true },
          lock => lock ? replayForOwner(owner) : paused());
      }
      return await replayForOwner(owner);
    } finally {
      syncingOwners.delete(owner);
    }
  },
};

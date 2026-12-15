import { getRequest, patchRequest, sendRequest } from '@/shared/lib/coreApi';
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

    if (typeof navigator === 'undefined' || navigator.onLine) {
      const res = await getRequest<{
        deliveryTasks: DriverDeliveryTask[];
        pagination: DriverTasksPagination;
      }>(path, { timeoutMs: DRIVER_REQUEST_TIMEOUT_MS });

      if (res.success) {
        const list = res.data?.deliveryTasks || [];
        if (!params.status || params.status === 'all') {
          await cacheDriverTasks(list);
        }
        return {
          success: true,
          tasks: list,
          pagination: res.data?.pagination,
          fromCache: false,
          message: res.message,
        };
      }

      if (!isNetworkFailure(res)) {
        return {
          success: false,
          tasks: [],
          message: res.message,
        };
      }
    }

    const cached = await getCachedDriverTasks();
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
    if (typeof navigator === 'undefined' || navigator.onLine) {
      const res = await getRequest<{ deliveryTask: DriverDeliveryTask }>(
        `/api/delivery/${taskId}`,
        { timeoutMs: DRIVER_REQUEST_TIMEOUT_MS }
      );

      if (res.success && res.data?.deliveryTask) {
        await cacheSingleDriverTask(res.data.deliveryTask);
        return {
          success: true,
          task: res.data.deliveryTask,
          fromCache: false,
          message: res.message,
        };
      }

      if (!isNetworkFailure(res)) {
        return {
          success: false,
          message: res.message,
        };
      }
    }

    const cached = await getCachedDriverTaskById(taskId);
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
    const url = `/api/delivery/${taskId}/start`;

    if (typeof navigator === 'undefined' || navigator.onLine) {
      const res = await patchRequest<{ deliveryTask: DriverDeliveryTask }>(
        url,
        undefined,
        { keepalive: true, timeoutMs: DRIVER_REQUEST_TIMEOUT_MS }
      );
      if (res.success) {
        if (res.data?.deliveryTask) {
          await cacheSingleDriverTask(res.data.deliveryTask);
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
    });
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
    const url = `/api/delivery/${taskId}/orders/${orderId}/pickup-confirm`;

    if (typeof navigator === 'undefined' || navigator.onLine) {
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
    });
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
    const url = `/api/delivery/${taskId}/orders/${orderId}/items/${variantId}/cancel-unavailable`;

    if (typeof navigator === 'undefined' || navigator.onLine) {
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
    });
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
    const url = `/api/delivery/${taskId}/complete`;

    if (typeof navigator === 'undefined' || navigator.onLine) {
      const bin = encodeCompleteTaskBinary(payload);
      const res = await sendBinaryOrJsonPatch<{ deliveryTask: DriverDeliveryTask }>(
        url,
        bin,
        payload
      );
      if (res.success) {
        if (res.data?.deliveryTask) {
          await cacheSingleDriverTask(res.data.deliveryTask);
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
      id: `complete_${taskId}_${Date.now()}`,
      type: 'COMPLETE_TASK',
      taskId,
      url,
      payload,
      createdAt: Date.now(),
    });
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
    if (typeof navigator === 'undefined' || navigator.onLine) {
      const res = await getRequest<{ balance: DriverBalanceSummary }>(
        '/api/delivery/my-balance',
        { timeoutMs: DRIVER_REQUEST_TIMEOUT_MS }
      );
      if (res.success && res.data?.balance) {
        await cacheDriverBalance(res.data.balance);
        return {
          success: true,
          balance: res.data.balance,
          fromCache: false,
          message: res.message,
        };
      }
      if (!isNetworkFailure(res)) {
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

    const cached = await getCachedDriverBalance();
    return {
      success: true,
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
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      const pending = await getQueuedDriverActions();
      return { synced: 0, remaining: pending.length, droppedErrors: [] };
    }

    const actions = await getQueuedDriverActions();
    let synced = 0;
    const droppedErrors: string[] = [];

    for (const action of actions) {
      const res = await replayQueuedAction(action);

      if (res.success) {
        await removeQueuedDriverAction(action.id);
        synced += 1;
        continue;
      }

      if (isNetworkFailure(res)) {
        // Network dropped mid-sync; stop and preserve remaining FIFO actions
        break;
      }

      // Permanent server rejection (400/403/404/409) — drop to prevent blocking queue
      await removeQueuedDriverAction(action.id);
      if (res.message) droppedErrors.push(res.message);
    }

    notifyQueueUpdated();
    const remainingActions = await getQueuedDriverActions();

    return {
      synced,
      remaining: remainingActions.length,
      droppedErrors,
    };
  },
};

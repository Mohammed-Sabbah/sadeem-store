import { getRequest, patchRequest } from '@/shared/lib/coreApi';
import type {
  CompleteTaskPayload,
  DriverBalanceSummary,
  DriverDeliveryTask,
  DriverTasksPagination,
} from '../types/driver.types';

export interface GetDriverTasksParams {
  status?: string;
  type?: string;
  page?: number;
  limit?: number;
}

export const driverService = {
  async getTasks(params: GetDriverTasksParams = {}): Promise<{
    success: boolean;
    tasks: DriverDeliveryTask[];
    pagination?: DriverTasksPagination;
    message?: string;
  }> {
    const query = new URLSearchParams();
    if (params.status && params.status !== 'all') query.set('status', params.status);
    if (params.type && params.type !== 'all') query.set('type', params.type);
    if (params.page) query.set('page', String(params.page));
    if (params.limit) query.set('limit', String(params.limit));

    const qs = query.toString();
    const res = await getRequest<{
      deliveryTasks: DriverDeliveryTask[];
      pagination: DriverTasksPagination;
    }>(`/api/delivery${qs ? `?${qs}` : ''}`);

    return {
      success: res.success,
      tasks: res.data?.deliveryTasks || [],
      pagination: res.data?.pagination,
      message: res.message,
    };
  },

  async getTaskById(taskId: string): Promise<{
    success: boolean;
    task?: DriverDeliveryTask;
    message?: string;
  }> {
    const res = await getRequest<{ deliveryTask: DriverDeliveryTask }>(
      `/api/delivery/${taskId}`
    );
    return {
      success: res.success,
      task: res.data?.deliveryTask,
      message: res.message,
    };
  },

  async startTask(taskId: string): Promise<{
    success: boolean;
    task?: DriverDeliveryTask;
    message?: string;
  }> {
    const res = await patchRequest<{ deliveryTask: DriverDeliveryTask }>(
      `/api/delivery/${taskId}/start`
    );
    return {
      success: res.success,
      task: res.data?.deliveryTask,
      message: res.message,
    };
  },

  async confirmOrderPickup(
    taskId: string,
    orderId: string
  ): Promise<{
    success: boolean;
    message?: string;
  }> {
    const res = await patchRequest(
      `/api/delivery/${taskId}/orders/${orderId}/pickup-confirm`
    );
    return {
      success: res.success,
      message: res.message,
    };
  },

  async cancelUnavailableItem(
    taskId: string,
    orderId: string,
    variantId: string,
    cancellationReason: string
  ): Promise<{
    success: boolean;
    message?: string;
  }> {
    const res = await patchRequest(
      `/api/delivery/${taskId}/orders/${orderId}/items/${variantId}/cancel-unavailable`,
      { cancellationReason }
    );
    return {
      success: res.success,
      message: res.message,
    };
  },

  async completeTask(
    taskId: string,
    payload: CompleteTaskPayload
  ): Promise<{
    success: boolean;
    task?: DriverDeliveryTask;
    message?: string;
  }> {
    const res = await patchRequest<{ deliveryTask: DriverDeliveryTask }>(
      `/api/delivery/${taskId}/complete`,
      payload
    );
    return {
      success: res.success,
      task: res.data?.deliveryTask,
      message: res.message,
    };
  },

  async getMyBalance(): Promise<{
    success: boolean;
    balance: DriverBalanceSummary;
    message?: string;
  }> {
    const res = await getRequest<{ balance: DriverBalanceSummary }>(
      '/api/delivery/my-balance'
    );
    return {
      success: res.success,
      balance: res.data?.balance || {
        totalEarnings: 0,
        totalPayouts: 0,
        balance: 0,
        earningsCount: 0,
      },
      message: res.message,
    };
  },
};

import { getRequest } from '@/shared/lib/coreApi';
import type { AdminDeliveryTask, DeliveryBoardResponse } from '../types/admin.types';

export interface DeliveryTasksStatusCounts {
  all: number;
  pending: number;
  assigned: number;
  inprogress: number;
  completed: number;
  failed: number;
  cancelled: number;
}

export interface DeliveryTasksPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export const deliveryBoardService = {
  async getDeliveryBoard(params?: {
    hubRegionId?: string;
    type?: string;
    search?: string;
    attention?: string;
    selectedOrderIds?: string[];
  }): Promise<{ success: boolean; data?: DeliveryBoardResponse; message?: string; statusCode?: number }> {
    try {
      const qs = new URLSearchParams();
      if (params?.hubRegionId) qs.set('hubRegionId', params.hubRegionId);
      if (params?.type) qs.set('type', params.type);
      if (params?.search) qs.set('search', params.search);
      if (params?.attention) qs.set('attention', params.attention);
      if (params?.selectedOrderIds?.length) qs.set('selectedOrderIds', params.selectedOrderIds.join(','));
      const query = qs.toString() ? `?${qs.toString()}` : '';
      const res = await getRequest<DeliveryBoardResponse>(`/api/delivery/board${query}`);
      return { success: res.success, data: res.data, message: res.message, statusCode: res.statusCode };
    } catch (err: unknown) {
      const e = err as { message?: string; statusCode?: number };
      return { success: false, message: e?.message || 'تعذر تحميل لوحة التوصيل', statusCode: e?.statusCode };
    }
  },

  async getDeliveryTasksList(params?: {
    status?: string;
    type?: string;
    driverId?: string;
    search?: string;
    page?: number;
    limit?: number;
  }): Promise<{
    success: boolean;
    deliveryTasks: AdminDeliveryTask[];
    pagination: DeliveryTasksPagination;
    statusCounts: DeliveryTasksStatusCounts;
    message?: string;
    statusCode?: number;
  }> {
    const emptyCounts: DeliveryTasksStatusCounts = {
      all: 0,
      pending: 0,
      assigned: 0,
      inprogress: 0,
      completed: 0,
      failed: 0,
      cancelled: 0,
    };
    const emptyPagination: DeliveryTasksPagination = {
      page: params?.page || 1,
      limit: params?.limit || 20,
      total: 0,
      totalPages: 1,
      hasNextPage: false,
      hasPreviousPage: false,
    };

    try {
      const qs = new URLSearchParams();
      if (params?.status && params.status !== 'all') qs.set('status', params.status);
      if (params?.type) qs.set('type', params.type);
      if (params?.driverId) qs.set('driverId', params.driverId);
      if (params?.search?.trim()) qs.set('search', params.search.trim());
      if (params?.page) qs.set('page', String(params.page));
      if (params?.limit) qs.set('limit', String(params.limit));
      const query = qs.toString() ? `?${qs.toString()}` : '';
      const res = await getRequest<{
        deliveryTasks: AdminDeliveryTask[];
        pagination?: DeliveryTasksPagination;
        statusCounts?: DeliveryTasksStatusCounts;
      }>(`/api/delivery${query}`);
      return {
        success: res.success,
        deliveryTasks: res.data?.deliveryTasks || [],
        pagination: res.data?.pagination || emptyPagination,
        statusCounts: res.data?.statusCounts || emptyCounts,
        message: res.message,
        statusCode: res.statusCode,
      };
    } catch (err: unknown) {
      const e = err as { message?: string; statusCode?: number };
      return {
        success: false,
        deliveryTasks: [],
        pagination: emptyPagination,
        statusCounts: emptyCounts,
        message: e?.message || 'تعذر جلب سجل المهام',
        statusCode: e?.statusCode,
      };
    }
  },

  async getDeliveryTaskById(taskId: string): Promise<{ success: boolean; data?: AdminDeliveryTask; message?: string; statusCode?: number }> {
    try {
      const res = await getRequest<{ deliveryTask: AdminDeliveryTask }>(`/api/delivery/${taskId}`);
      return { success: res.success, data: res.data?.deliveryTask, message: res.message, statusCode: res.statusCode };
    } catch (err: unknown) {
      const e = err as { message?: string; statusCode?: number };
      return { success: false, message: e?.message || 'تعذر جلب تفاصيل المهمة', statusCode: e?.statusCode };
    }
  },
};

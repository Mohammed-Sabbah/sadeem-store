import { getRequest } from '@/shared/lib/coreApi';
import type { AdminDeliveryTask, DeliveryBoardResponse } from '../types/admin.types';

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
    } catch (err: any) {
      return { success: false, message: err?.message || 'تعذر تحميل لوحة التوصيل', statusCode: err?.statusCode };
    }
  },

  async getDeliveryTaskById(taskId: string): Promise<{ success: boolean; data?: AdminDeliveryTask; message?: string; statusCode?: number }> {
    try {
      const res = await getRequest<{ deliveryTask: AdminDeliveryTask }>(`/api/delivery/${taskId}`);
      return { success: res.success, data: res.data?.deliveryTask, message: res.message, statusCode: res.statusCode };
    } catch (err: any) {
      return { success: false, message: err?.message || 'تعذر جلب تفاصيل المهمة', statusCode: err?.statusCode };
    }
  },
};

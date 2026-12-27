import { getOrThrow, patchOrThrow, postOrThrow } from '@/shared/lib/coreApi';
import type {
  ReturnFaultParty,
  ReturnReason,
  ReturnRequestRecord,
  ReturnRequestType,
  ReturnSettings,
} from '../types/return.types';

interface ApiEnvelope<T> {
  status: string;
  data: T;
}

interface PaginatedReturnResponse {
  status: string;
  requests: ReturnRequestRecord[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export const returnRequestService = {
  getSettings: () =>
    getOrThrow<ApiEnvelope<ReturnSettings>>('/api/returns/settings').then((r) => r.data),

  updateSettings: (payload: { returnsEnabled?: boolean; returnWindowHours?: number }) =>
    patchOrThrow<ApiEnvelope<ReturnSettings>>('/api/returns/settings', payload).then((r) => r.data),

  createReturnRequest: (payload: {
    orderId: string;
    type: ReturnRequestType;
    reason: ReturnReason;
    customerNote?: string;
    items: Array<{ orderItemId: string; quantity: number }>;
    exchangeItems?: Array<{ variantId: string; quantity: number; variantDetails?: string }>;
    images?: Array<{ url: string; publicId?: string }>;
  }) => postOrThrow<ApiEnvelope<ReturnRequestRecord>>('/api/returns', payload).then((r) => r.data),

  getMyReturnRequests: (params?: { status?: string; orderId?: string; page?: number; limit?: number }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.orderId) qs.set('orderId', params.orderId);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return getOrThrow<PaginatedReturnResponse>(`/api/returns/my${suffix}`);
  },

  getStoreReturnRequests: (params?: { status?: string; page?: number; limit?: number }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return getOrThrow<PaginatedReturnResponse>(`/api/returns/store${suffix}`);
  },

  respondToReturnRequest: (id: string, payload: { decision: 'approved' | 'disputed'; note?: string }) =>
    patchOrThrow<ApiEnvelope<ReturnRequestRecord>>(`/api/returns/${id}/merchant-response`, payload).then(
      (r) => r.data
    ),

  confirmInspection: (id: string, payload: { passed: boolean; note?: string }) =>
    patchOrThrow<ApiEnvelope<ReturnRequestRecord>>(`/api/returns/${id}/inspection`, payload).then(
      (r) => r.data
    ),

  getAdminReturnRequests: (params?: { status?: string; type?: string; page?: number; limit?: number }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.type) qs.set('type', params.type);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return getOrThrow<PaginatedReturnResponse>(`/api/returns/admin${suffix}`);
  },

  reviewReturnRequest: (
    id: string,
    payload: {
      action: 'approve' | 'reject';
      faultParty?: ReturnFaultParty;
      baseDeliveryFee?: number;
      driverId?: string;
      refundTarget?: 'storeCredit' | 'withdrawable';
      note?: string;
    }
  ) =>
    patchOrThrow<ApiEnvelope<ReturnRequestRecord>>(`/api/returns/${id}/review`, payload).then(
      (r) => r.data
    ),

  completeReturnRequest: (id: string) =>
    postOrThrow<ApiEnvelope<ReturnRequestRecord>>(`/api/returns/${id}/complete`, {}).then(
      (r) => r.data
    ),
};

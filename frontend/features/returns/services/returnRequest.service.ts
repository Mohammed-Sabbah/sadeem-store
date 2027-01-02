import { generateIdempotencyKey, getOrThrow, patchOrThrow, postOrThrow } from '@/shared/lib/coreApi';
import type {
  AdminOrderLookupResult,
  RefundTarget,
  ReturnFaultParty,
  ReturnLiabilityParty,
  ReturnReason,
  ReturnRequestRecord,
  ReturnRequestType,
  ReturnSettings,
  StoreBalanceSnapshot,
} from '../types/return.types';

export const RETURN_QUERY_KEYS = {
  settings: ['returns', 'settings'] as const,
  my: ['my', 'returns'] as const,
  merchant: ['merchant', 'returns'] as const,
  admin: ['admin', 'returns'] as const,
  orderLookup: (query: string) => ['admin', 'returns', 'lookup', query] as const,
  detail: (id: string) => ['returns', 'detail', id] as const,
};

export const DEFAULT_RETURN_SETTINGS: ReturnSettings = {
  returnsEnabled: true,
  returnWindowHours: 24,
  earningHoldHours: 36,
  driverDeliverySharePercentage: 70,
};

function unwrapPayload<T>(payload: T | { data?: T }): T {
  if (
    payload &&
    typeof payload === 'object' &&
    'data' in payload &&
    (payload as { data?: T }).data !== undefined
  ) {
    return (payload as { data: T }).data;
  }
  return payload as T;
}

export interface PaginatedReturnResponse {
  status: string;
  requests: ReturnRequestRecord[];
  storeBalance?: StoreBalanceSnapshot;
  summary?: {
    total: number;
    exchanges: number;
    returns: number;
    compensations: number;
    completed: number;
  };
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface AdminSettlementPayload {
  type: ReturnRequestType;
  orderId: string;
  reason?: ReturnReason | null;
  items?: Array<{ orderItemId: string; quantity: number }>;
  exchangeItems?: Array<{ variantId: string; quantity: number; variantDetails?: string }>;
  restoreStock?: boolean;
  liabilityParty?: ReturnLiabilityParty;
  faultParty?: ReturnFaultParty;
  baseDeliveryFee?: number;
  driverId?: string | null;
  refundTarget?: RefundTarget;
  customRefundAmount?: number;
  compensationAmount?: number;
  note?: string;
}

export const returnRequestService = {
  getSettings: () =>
    getOrThrow<ReturnSettings | { data?: ReturnSettings }>('/api/returns/settings').then(
      (res) => unwrapPayload(res) ?? DEFAULT_RETURN_SETTINGS
    ),

  updateSettings: (payload: {
    returnsEnabled?: boolean;
    returnWindowHours?: number;
    earningHoldHours?: number;
  }) =>
    patchOrThrow<ReturnSettings | { data?: ReturnSettings }>(
      '/api/returns/settings',
      payload
    ).then(unwrapPayload),

  getMyReturnRequests: (params?: {
    status?: string;
    type?: string;
    orderId?: string;
    page?: number;
    limit?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.type) qs.set('type', params.type);
    if (params?.orderId) qs.set('orderId', params.orderId);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return getOrThrow<PaginatedReturnResponse>(`/api/returns/my${suffix}`);
  },

  getStoreReturnRequests: (params?: {
    status?: string;
    type?: string;
    page?: number;
    limit?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.type) qs.set('type', params.type);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return getOrThrow<PaginatedReturnResponse>(`/api/returns/store${suffix}`);
  },

  getAdminReturnRequests: (params?: {
    status?: string;
    type?: string;
    storeId?: string;
    search?: string;
    page?: number;
    limit?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.type) qs.set('type', params.type);
    if (params?.storeId) qs.set('storeId', params.storeId);
    if (params?.search?.trim()) qs.set('search', params.search.trim());
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return getOrThrow<PaginatedReturnResponse>(`/api/returns/admin${suffix}`);
  },

  lookupOrdersForSettlement: (query = '') => {
    const qs = query.trim() ? `?query=${encodeURIComponent(query.trim())}` : '';
    return getOrThrow<AdminOrderLookupResult[] | { data?: AdminOrderLookupResult[] }>(
      `/api/returns/admin/order-lookup${qs}`
    ).then(unwrapPayload);
  },

  toggleOrderEarningHold: (
    orderId: string,
    payload: { frozen: boolean; reason?: string }
  ) =>
    postOrThrow<{ order: AdminOrderLookupResult }>(
      `/api/returns/admin/orders/${orderId}/hold`,
      payload
    ).then(unwrapPayload),

  executeAdminSettlement: (payload: AdminSettlementPayload, idempotencyKey?: string) =>
    postOrThrow<ReturnRequestRecord | { data?: ReturnRequestRecord }>(
      '/api/returns/admin/settle',
      payload,
      {
        headers: {
          'Idempotency-Key': idempotencyKey || generateIdempotencyKey(),
        },
      }
    ).then(unwrapPayload),

  closeLegacyReturnRequest: (id: string, note?: string) =>
    patchOrThrow<ReturnRequestRecord | { data?: ReturnRequestRecord }>(
      `/api/returns/admin/${id}/close`,
      { note }
    ).then(unwrapPayload),

  getReturnRequestById: (id: string) =>
    getOrThrow<ReturnRequestRecord | { data?: ReturnRequestRecord }>(
      `/api/returns/${id}`
    ).then(unwrapPayload),
};

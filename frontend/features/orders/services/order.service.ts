import { ApiError, getRequest, postRequest, patchRequest, generateIdempotencyKey } from '@/shared/lib/coreApi';
import type {
  BackendJawwalPayment,
  BackendOrder,
  BackendOrderGroup,
  BackendOrderGroupSummary,
  DeliveryAddressObject,
  OrderPagination,
  OrderTiming,
} from '../types/order.types';

/**
 * Formats a backend deliveryAddress (plain string or structured Mongoose address subdoc)
 * into a single readable Arabic string so React components never render raw objects.
 */
export function formatDeliveryAddress(
  rawAddress: string | DeliveryAddressObject | null | undefined
): string {
  if (!rawAddress) return '';
  if (typeof rawAddress === 'string') return rawAddress;

  const regionLabel = rawAddress.region || '';
  const cityLabel = rawAddress.city || '';
  const detailed = (rawAddress.detailedAddress || '').trim();

  const prefixParts = [regionLabel, cityLabel].filter(
    (part) => Boolean(part) && !detailed.includes(part)
  );
  return [prefixParts.join(' · '), detailed].filter(Boolean).join(' — ');
}

import type { CheckoutTotals } from '../types/order.types';

type RawGroup = BackendOrderGroupSummary & Pick<BackendOrder, 'storeType'>;
type RawOrder = Omit<BackendOrder, 'orderGroup' | 'orderGroupId' | 'deliveryAddress'> & {
  orderGroup?: RawGroup | null;
  orderGroupId: string | RawGroup;
  deliveryAddress: string | DeliveryAddressObject;
};

function normalizeOrder(order: RawOrder): BackendOrder {
  if (!order || typeof order !== 'object') return order;
  const rawAddr = order.deliveryAddress;
  const rawGroup =
    order.orderGroup && typeof order.orderGroup === 'object'
      ? order.orderGroup
      : order.orderGroupId && typeof order.orderGroupId === 'object'
      ? order.orderGroupId
      : null;
  const resolvedGroupId =
    typeof order.orderGroupId === 'object' && order.orderGroupId !== null
      ? String(order.orderGroupId._id || '')
      : String(order.orderGroupId || '');
  const resolvedStoreType =
    order.storeType ??
    (typeof order.storeId === 'object' ? order.storeId?.storeType : undefined) ??
    rawGroup?.storeType;

  return {
    ...order,
    storeType: resolvedStoreType,
    orderGroupId: resolvedGroupId,
    orderGroup: rawGroup
      ? {
          _id: String(rawGroup._id || resolvedGroupId),
          orderTiming: rawGroup.orderTiming ?? 'immediate',
          scheduledAt: rawGroup.scheduledAt ?? null,
          couponCode: rawGroup.couponCode,
          couponDiscountAmount: rawGroup.couponDiscountAmount,
          couponDiscountPercentage: rawGroup.couponDiscountPercentage,
          originalPaidAmount: rawGroup.originalPaidAmount,
          subtotal: Number(rawGroup.subtotal || 0),
          deliveryFee: Number(rawGroup.deliveryFee || 0),
          totalAmount: Number(rawGroup.totalAmount || 0),
          paymentMethod: rawGroup.paymentMethod,
          paymentStatus: rawGroup.paymentStatus,
          status: rawGroup.status,
        }
      : order.orderGroup ?? null,
    deliveryAddressDetails:
      rawAddr && typeof rawAddr === 'object' ? (rawAddr as DeliveryAddressObject) : null,
    deliveryAddress: formatDeliveryAddress(rawAddr),
  };
}

/** Resolves authoritative parcel totals from OrderGroup summary when available. */
export function resolveParcelTotals(
  groupOrders: BackendOrder[],
  fallbackDeliveryFee: number
): { subtotal: number; deliveryFee: number; total: number; discount?: number } {
  const subOrdersSubtotal = groupOrders.reduce((sum, o) => sum + (o.subtotal || 0), 0);
  const itemsOriginalSubtotal = groupOrders.reduce(
    (sum, o) =>
      sum +
      (Array.isArray(o.items)
        ? o.items.reduce(
            (itemSum, it) =>
              itemSum + Number(it.subtotal ?? Number(it.unitPrice || 0) * Number(it.quantity || 0)),
            0
          )
        : 0),
    0
  );
  const group = groupOrders.find((o) => o.orderGroup && typeof o.orderGroup === 'object')?.orderGroup;
  if (group) {
    if (group.status === 'cancelled' && group.totalAmount === 0) {
      if (group.couponCode) return { subtotal: 0, deliveryFee: 0, total: 0 };
      const resolvedCancelledSubtotal =
        subOrdersSubtotal > 0 ? subOrdersSubtotal : itemsOriginalSubtotal;
      return {
        subtotal: resolvedCancelledSubtotal,
        deliveryFee: 0,
        total: resolvedCancelledSubtotal,
      };
    }
    const fee = typeof group.deliveryFee === 'number' ? group.deliveryFee : 0;
    const sub = typeof group.subtotal === 'number' ? group.subtotal : subOrdersSubtotal;
    return {
      subtotal: sub,
      discount: group.couponDiscountAmount,
      deliveryFee: fee,
      total: typeof group.totalAmount === 'number' ? group.totalAmount : sub + fee,
    };
  }
  const deliveryFee = subOrdersSubtotal > 0 ? fallbackDeliveryFee : 0;
  return {
    subtotal: subOrdersSubtotal,
    deliveryFee,
    total: subOrdersSubtotal + deliveryFee,
  };
}


export interface CreateOrderPayload extends OrderTiming {
  couponCode?: string;
  expectedTotalAmount?: number;
  ownerId: string;
  cartRevision: number;
  expectedSubtotal: number;
  items: Array<{
    expectedUnitPrice?: number;
    variantId: string;
    quantity: number;
  }>;
  deliveryAddress: {
    region: string;
    city: string;
    detailedAddress: string;
    coordinates?: { lat: number; lng: number };
    isDefault?: boolean;
  };
  deliveryPhone: string;
  customerNote?: string;
  customerNotesByStore?: Record<string, string>;
  deliveryRecipientName?: string;
  jawwalMobile?: string;
  paymentMethod: 'wallet' | 'jawwalpay';
}

export interface CalculateOrderTotalPayload extends OrderTiming {
  couponCode?: string;
  items: Array<{
    variantId: string;
    quantity: number;
  }>;
  deliveryAddress: {
    region: string;
    city: string;
    coordinates?: { lat: number; lng: number };
  };
}

export interface ListOrdersParams {
  page?: number;
  limit?: number;
  status?: string;
  search?: string;
  storeId?: string;
}

export interface ListOrdersResponse {
  orders: BackendOrder[];
  pagination: OrderPagination;
}

type RawOrderList = RawOrder[] | {
  orders?: RawOrder[] | { orders: RawOrder[]; pagination?: OrderPagination };
  pagination?: OrderPagination;
  data?: RawOrderList;
};

/**
 * دالة تطبيع دفاعية لاستخراج قائمة الطلبات وبيانات الترقيم مهما كان هيكل استجابة الباك إند
 * (سواء كانت مصفوفة مباشرة، أو { orders: [...] } أو مغلفة { orders: { orders: [...] } })
 */
function normalizeOrdersResponse(raw: RawOrderList): ListOrdersResponse {
  if (!raw) {
    return {
      orders: [],
      pagination: {
        page: 1,
        limit: 10,
        totalOrders: 0,
        totalPages: 0,
        hasNextPage: false,
        hasPreviousPage: false,
      },
    };
  }

  // الحالة 1: استجابة مصفوفة مباشرة [...]
  if (Array.isArray(raw)) {
    return {
      orders: raw.map(normalizeOrder),
      pagination: {
        page: 1,
        limit: raw.length,
        totalOrders: raw.length,
        totalPages: 1,
        hasNextPage: false,
        hasPreviousPage: false,
      },
    };
  }

  // الحالة 2: غلاف الباك إند المزدوج { orders: { orders: [...], pagination } }
  if (raw.orders && !Array.isArray(raw.orders) && typeof raw.orders === 'object' && Array.isArray(raw.orders.orders)) {
    return {
      orders: raw.orders.orders.map(normalizeOrder),
      pagination: raw.orders.pagination || {
        page: 1,
        limit: raw.orders.orders.length,
        totalOrders: raw.orders.orders.length,
        totalPages: 1,
        hasNextPage: false,
        hasPreviousPage: false,
      },
    };
  }

  // الحالة 3: الهيكل المعياري { orders: [...], pagination: {...} }
  if (Array.isArray(raw.orders)) {
    return {
      orders: raw.orders.map(normalizeOrder),
      pagination: raw.pagination || {
        page: 1,
        limit: raw.orders.length,
        totalOrders: raw.orders.length,
        totalPages: 1,
        hasNextPage: false,
        hasPreviousPage: false,
      },
    };
  }

  // الحالة 4: استجابة مغلفة في data
  if (raw.data) {
    return normalizeOrdersResponse(raw.data);
  }

  return {
    orders: [],
    pagination: {
      page: 1,
      limit: 10,
      totalOrders: 0,
      totalPages: 0,
      hasNextPage: false,
      hasPreviousPage: false,
    },
  };
}

export const orderService = {
  /** Seller list contract: reject malformed responses instead of inventing pagination. */
  async getStoreOrdersOrThrow(query: string): Promise<ListOrdersResponse> {
    const res = await getRequest<{ orders: ListOrdersResponse }>(`/api/orders/store?${query}`);
    if (!res.success) throw new ApiError({ message: res.message || 'تعذر جلب طلبات المتجر', status: res.statusCode || 500 });
    const data = res.data?.orders;
    const p = data?.pagination;
    if (!Array.isArray(data?.orders) || !p || !Number.isInteger(p.page) || !Number.isInteger(p.limit) ||
        !Number.isInteger(p.totalOrders) || !Number.isInteger(p.totalPages) ||
        typeof p.hasNextPage !== 'boolean' || typeof p.hasPreviousPage !== 'boolean') {
      throw new Error('استجابة قائمة الطلبات غير مكتملة');
    }
    return { orders: data.orders.map(normalizeOrder), pagination: p };
  },

  async getStoreOrderOrThrow(id: string): Promise<BackendOrder> {
    const res = await getRequest<{ order: BackendOrder }>(`/api/orders/${encodeURIComponent(id)}`);
    if (!res.success) throw new ApiError({ message: res.message || 'تعذر جلب الطلب', status: res.statusCode || 500 });
    if (!res.data?.order || !Array.isArray(res.data.order.items)) throw new Error('استجابة الطلب غير مكتملة');
    return normalizeOrder(res.data.order);
  },
  /**
   * حساب إجمالي الطلب وأجرة التوصيل الفعلية بناءً على العنوان والمتاجر
   */
  async calculateOrderTotal(payload: CalculateOrderTotalPayload): Promise<{
    success: boolean;
    data?: {
      totals: CheckoutTotals;
    };
    message?: string;
  }> {
    try {
      const res = await postRequest<{
        totals: CheckoutTotals;
      }>('/api/orders/calculate-total', payload, { timeoutMs: 25000 });

      if (res.success && res.data) {
        return { success: true, data: res.data };
      }
      return { success: false, message: res.message || 'تعذر حساب أجرة التوصيل' };
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : 'تعذر حساب أجرة التوصيل';
      return { success: false, message: errorMsg };
    }
  },

  /**
   * إنشاء طلب موحد جديد وخصم قيمته من المحفظة
   */
  async placeOrder(
    payload: CreateOrderPayload,
    idempotencyKey: string = generateIdempotencyKey()
  ): Promise<{
    success: boolean;
    statusCode?: number;
    data?: {
      order: {
        createdOrderGroup: BackendOrderGroup;
        createdOrders: BackendOrder[];
        jawwalPaymentId?: string | null;
        jawwalPayment?: BackendJawwalPayment | null;
        providerError?: string;
      };
    };
    message?: string;
  }> {
    try {
      const res = await postRequest<{
        order: {
          createdOrderGroup: BackendOrderGroup;
          createdOrders: BackendOrder[];
          jawwalPaymentId?: string | null;
          jawwalPayment?: BackendJawwalPayment | null;
          providerError?: string;
        };
      }>('/api/orders', payload, {
        timeoutMs: 90000,
        headers: { 'Idempotency-Key': idempotencyKey },
      });

      if (res.success && res.data) {
        return { success: true, statusCode: res.statusCode, data: res.data };
      }
      return {
        success: false,
        statusCode: res.statusCode,
        message: res.message || 'تعذر تأكيد الطلب',
      };
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : 'تعذر تأكيد الطلب';
      return { success: false, statusCode: 500, message: errorMsg };
    }
  },

  async confirmJawwalPayment(
    paymentId: string,
    otp: string
  ): Promise<{
    success: boolean;
    statusCode?: number;
    data?: { payment: BackendJawwalPayment };
    message?: string;
  }> {
    try {
      const res = await postRequest<{ payment: BackendJawwalPayment }>(
        `/api/orders/jawwal-pay/payments/${paymentId}/confirm`,
        { otp },
        { timeoutMs: 30000 }
      );
      if (res.success && res.data) {
        return { success: true, statusCode: res.statusCode, data: res.data };
      }
      return { success: false, statusCode: res.statusCode, message: res.message || 'تعذر تأكيد رمز التحقق' };
    } catch (err: unknown) {
      return {
        success: false,
        message: err instanceof Error ? err.message : 'تعذر تأكيد رمز التحقق',
      };
    }
  },

  async getJawwalPayment(paymentId: string): Promise<{
    success: boolean;
    statusCode?: number;
    data?: { payment: BackendJawwalPayment };
    message?: string;
  }> {
    try {
      const res = await getRequest<{ payment: BackendJawwalPayment }>(
        `/api/orders/jawwal-pay/payments/${paymentId}`,
        { timeoutMs: 30000 }
      );
      if (res.success && res.data) {
        return { success: true, statusCode: res.statusCode, data: res.data };
      }
      return { success: false, statusCode: res.statusCode, message: res.message || 'تعذر الاستعلام عن حالة الدفع' };
    } catch (err: unknown) {
      return {
        success: false,
        message: err instanceof Error ? err.message : 'تعذر الاستعلام عن حالة الدفع',
      };
    }
  },

  async cancelJawwalPayment(paymentId: string): Promise<{
    success: boolean;
    statusCode?: number;
    data?: { payment: BackendJawwalPayment };
    message?: string;
  }> {
    try {
      const res = await postRequest<{ payment: BackendJawwalPayment }>(
        `/api/orders/jawwal-pay/payments/${paymentId}/cancel`,
        {},
        { timeoutMs: 30000 }
      );
      if (res.success && res.data) {
        return { success: true, statusCode: res.statusCode, data: res.data };
      }
      return { success: false, statusCode: res.statusCode, message: res.message || 'تعذر إلغاء عملية الدفع' };
    } catch (err: unknown) {
      return {
        success: false,
        message: err instanceof Error ? err.message : 'تعذر إلغاء عملية الدفع',
      };
    }
  },

  /**
   * جلب قائمة طلبات الزبون الحالي
   */
  async getCustomerOrders(params?: ListOrdersParams): Promise<{
    success: boolean;
    data?: ListOrdersResponse;
    message?: string;
  }> {
    try {
      const query = new URLSearchParams();
      if (params?.page) query.set('page', String(params.page));
      if (params?.limit) query.set('limit', String(params.limit));
      if (params?.status) query.set('status', params.status);
      if (params?.search) query.set('search', params.search);

      const qs = query.toString() ? `?${query.toString()}` : '';
      const res = await getRequest<RawOrderList>(`/api/orders${qs}`);

      if (res.success && res.data) {
        return { success: true, data: normalizeOrdersResponse(res.data) };
      }
      return { success: false, message: res.message || 'تعذر جلب الطلبات' };
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : 'تعذر جلب الطلبات';
      return { success: false, message: errorMsg };
    }
  },

  /**
   * جلب قائمة طلبات المتجر الخاصة بالتاجر
   */
  async getStoreOrders(params?: ListOrdersParams): Promise<{
    success: boolean;
    data?: ListOrdersResponse;
    message?: string;
  }> {
    try {
      const query = new URLSearchParams();
      if (params?.page) query.set('page', String(params.page));
      if (params?.limit) query.set('limit', String(params.limit));
      if (params?.status) query.set('status', params.status);
      if (params?.search) query.set('search', params.search);

      const qs = query.toString() ? `?${query.toString()}` : '';
      const res = await getRequest<RawOrderList>(`/api/orders/store${qs}`);

      if (res.success && res.data) {
        return { success: true, data: normalizeOrdersResponse(res.data) };
      }
      return { success: false, message: res.message || 'تعذر جلب طلبات المتجر' };
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : 'تعذر جلب طلبات المتجر';
      return { success: false, message: errorMsg };
    }
  },

  /**
   * جلب تفاصيل طلب محدد بالمعرف
   */
  async getOrderById(id: string): Promise<{
    success: boolean;
    data?: BackendOrder;
    message?: string;
  }> {
    try {
      const res = await getRequest<{ order: BackendOrder }>(`/api/orders/${id}`);
      if (res.success && res.data?.order) {
        return { success: true, data: normalizeOrder(res.data.order) };
      }
      return { success: false, message: res.message || 'الطلب غير موجود' };
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : 'الطلب غير موجود';
      return { success: false, message: errorMsg };
    }
  },

  /**
   * إلغاء الطلب بالكامل للزبون واسترجاع المبلغ للمحفظة
   */
  async cancelOrder(
    orderIdOrGroupId: string,
    idempotencyKey: string = `order-cancel:${orderIdOrGroupId}`
  ): Promise<{
    success: boolean;
    data?: BackendOrderGroup;
    message?: string;
  }> {
    try {
      const res = await patchRequest<{ order: BackendOrderGroup }>(
        `/api/orders/${orderIdOrGroupId}/cancel`,
        {},
        { headers: { 'Idempotency-Key': idempotencyKey } }
      );
      if (res.success) {
        return { success: true, data: res.data?.order };
      }
      return { success: false, message: res.message || 'تعذر إلغاء الطلب' };
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : 'تعذر إلغاء الطلب';
      return { success: false, message: errorMsg };
    }
  },

  /**
   * تمكين التاجر من إلغاء صنف غير متوفر من الطلب مع رد ثمنه للمشتري
   */
  async cancelOrderItem(
    orderId: string,
    variantId: string
  ): Promise<{
    success: boolean;
    data?: unknown;
    message?: string;
  }> {
    try {
      const res = await patchRequest(
        `/api/orders/${orderId}/items/${variantId}/cancel`,
        {},
        { headers: { 'Idempotency-Key': `order-item-cancel:${orderId}:${variantId}` } }
      );
      if (res.success) {
        return { success: true, data: res.data };
      }
      return { success: false, message: res.message || 'تعذر إلغاء الصنف' };
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : 'تعذر إلغاء الصنف';
      return { success: false, message: errorMsg };
    }
  },

  /**
   * قبول طلب المطعم وبدء التحضير (pending -> preparing)
   */
  async acceptRestaurantOrder(orderId: string): Promise<{
    success: boolean;
    data?: BackendOrder;
    message?: string;
  }> {
    try {
      const res = await patchRequest<{ order?: BackendOrder }>(
        `/api/orders/${orderId}/accept`,
        {}
      );
      if (res.success) {
        return {
          success: true,
          data: res.data?.order ? normalizeOrder(res.data.order) : undefined,
        };
      }
      return { success: false, message: res.message || 'تعذر قبول الطلب' };
    } catch (err: unknown) {
      return {
        success: false,
        message: err instanceof Error ? err.message : 'تعذر قبول الطلب',
      };
    }
  },

  /**
   * تحديد طلب المطعم كجاهز للاستلام (preparing -> ready) وإنشاء مهمة التوصيل
   */
  async markRestaurantOrderReady(orderId: string): Promise<{
    success: boolean;
    data?: BackendOrder;
    message?: string;
  }> {
    try {
      const res = await patchRequest<{ order?: BackendOrder }>(
        `/api/orders/${orderId}/ready`,
        {}
      );
      if (res.success) {
        return {
          success: true,
          data: res.data?.order ? normalizeOrder(res.data.order) : undefined,
        };
      }
      return { success: false, message: res.message || 'تعذر تحديث حالة الجاهزية' };
    } catch (err: unknown) {
      return {
        success: false,
        message: err instanceof Error ? err.message : 'تعذر تحديث حالة الجاهزية',
      };
    }
  },

  /**
   * تحديث حالة طلب المطعم (preparing أو ready)
   */
  async updateRestaurantOrderStatus(
    orderId: string,
    status: 'preparing' | 'ready'
  ): Promise<{
    success: boolean;
    data?: BackendOrder;
    message?: string;
  }> {
    try {
      const res = await patchRequest<{ order?: BackendOrder }>(
        `/api/orders/${orderId}/status`,
        { status }
      );
      if (res.success) {
        return {
          success: true,
          data: res.data?.order ? normalizeOrder(res.data.order) : undefined,
        };
      }
      return { success: false, message: res.message || 'تعذر تحديث حالة الطلب' };
    } catch (err: unknown) {
      return {
        success: false,
        message: err instanceof Error ? err.message : 'تعذر تحديث حالة الطلب',
      };
    }
  },

  /**
   * إلغاء طلب من جهة التاجر/المطعم مع رد المبلغ للمشتري
   */
  async cancelRestaurantStoreOrder(
    orderId: string,
    idempotencyKey: string = `restaurant-order-cancel:${orderId}`
  ): Promise<{
    success: boolean;
    data?: unknown;
    message?: string;
  }> {
    try {
      const res = await patchRequest(
        `/api/orders/store/${orderId}/cancel`,
        {},
        { headers: { 'Idempotency-Key': idempotencyKey } }
      );
      if (res.success) {
        return { success: true, data: res.data };
      }
      return { success: false, message: res.message || 'تعذر إلغاء طلب المتجر' };
    } catch (err: unknown) {
      return {
        success: false,
        message: err instanceof Error ? err.message : 'تعذر إلغاء طلب المتجر',
      };
    }
  },
};

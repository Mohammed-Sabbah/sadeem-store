import { categoryPayload } from '../utils/categoryAdminUtils';
import { compressImage } from '@/features/merchant/utils/imageCompressor';
import { getRequest, postRequest, putRequest, patchRequest, deleteRequest, generateIdempotencyKey } from '@/shared/lib/coreApi';
import type {
  AdminAuditLogItem,
  AdminBalanceSummary,
  AdminCategoryItem,
  AdminDeliveryTask,
  AdminHeroSliderItem,
  AdminHubItem,
  AdminOverviewResponse,
  AdminProductCounts,
  AdminProductItem,
  AdminRegionItem,
  AdminStoreItem,
  AdminUserItem,
  AdminWalletLedgerSummary,
  AdminWalletPendingSummary,
  AdminWalletTransactionItem,
  DeliveryBoardResponse,
  PaymentAccountItem,
} from '../types/admin.types';
import type {
  AdminOrdersFinancialSummary,
  AdminOrdersStatusCounts,
  BackendOrder,
  OrderPagination,
} from '@/features/orders/types/order.types';
import { formatDeliveryAddress } from '@/features/orders/services/order.service';

export { generateIdempotencyKey };

function getErrorMessage(err: unknown, fallback: string): string {
  if (err && typeof err === 'object' && 'message' in err) {
    const msg = (err as { message?: unknown }).message;
    if (typeof msg === 'string' && msg) return msg;
  }
  return fallback;
}

function getErrorStatusCode(err: unknown): number | undefined {
  if (err && typeof err === 'object' && 'statusCode' in err) {
    const code = (err as { statusCode?: unknown }).statusCode;
    if (typeof code === 'number') return code;
  }
  return undefined;
}

export const adminService = {
  /**
   * جلب كافة المتاجر في النظام للإدارة
   */
  async getStores(params?: {
    page?: number;
    limit?: number;
    search?: string;
    approveStatus?: string;
    status?: string;
    city?: string;
    storeType?: string;
  }): Promise<{
    success: boolean;
    data: AdminStoreItem[];
    count: number;
    counts?: { total: number; approved: number; pending: number; rejected: number };
    pagination: { page: number; limit: number; total: number; totalPages: number };
  }> {
    try {
      const qs = new URLSearchParams();
      if (params?.page) qs.set('page', String(params.page));
      if (params?.limit) qs.set('limit', String(params.limit));
      if (params?.search?.trim()) qs.set('search', params.search.trim());
      if (params?.approveStatus && params.approveStatus !== 'all') qs.set('approveStatus', params.approveStatus);
      if (params?.status && params.status !== 'all') qs.set('status', params.status);
      if (params?.city && params.city !== 'all') qs.set('city', params.city);
      if (params?.storeType && params.storeType !== 'all') qs.set('storeType', params.storeType);
      const query = qs.toString() ? `?${qs.toString()}` : '';
      const res = await getRequest<{
        stores: AdminStoreItem[];
        count: number;
        counts?: { total: number; approved: number; pending: number; rejected: number };
        pagination?: { page: number; limit: number; total: number; totalPages: number };
      }>(`/api/stores/admin${query}`);
      if (res.success && res.data?.stores) {
        const total = res.data.pagination?.total ?? res.data.count ?? res.data.stores.length;
        return {
          success: true,
          data: res.data.stores,
          count: res.data.count || res.data.stores.length,
          counts: res.data.counts,
          pagination: res.data.pagination || {
            page: params?.page || 1,
            limit: params?.limit || res.data.stores.length || 50,
            total,
            totalPages: 1,
          },
        };
      }
      return {
        success: false,
        data: [],
        count: 0,
        pagination: { page: 1, limit: params?.limit || 50, total: 0, totalPages: 1 },
      };
    } catch {
      return {
        success: false,
        data: [],
        count: 0,
        pagination: { page: 1, limit: params?.limit || 50, total: 0, totalPages: 1 },
      };
    }
  },

  /**
   * اعتماد وقبول طلب انضمام المتجر
   */
  async approveStore(storeId: string): Promise<{ success: boolean; message?: string }> {
    try {
      const res = await patchRequest(`/api/stores/${storeId}/approve`, {});
      return { success: res.success, message: res.message };
    } catch (err: unknown) {
      return { success: false, message: getErrorMessage(err, 'تعذر اعتماد المتجر') };
    }
  },

  /**
   * رفض طلب انضمام المتجر
   */
  async rejectStore(storeId: string): Promise<{ success: boolean; message?: string }> {
    try {
      const res = await patchRequest(`/api/stores/${storeId}/reject`, {});
      return { success: res.success, message: res.message };
    } catch (err: unknown) {
      return { success: false, message: getErrorMessage(err, 'تعذر رفض المتجر') };
    }
  },

  /**
   * تجميد أو تنشيط المتجر
   */
  async toggleStoreStatus(storeId: string, reason?: string): Promise<{ success: boolean; message?: string }> {
    try {
      const res = await patchRequest(`/api/stores/${storeId}/toggle-status`, reason ? { reason } : {});
      return { success: res.success, message: res.message };
    } catch (err: unknown) {
      return { success: false, message: getErrorMessage(err, 'تعذر تعديل حالة المتجر') };
    }
  },

  /**
   * جلب رصيد متجر محدد وصرف دفعة أرباح للتاجر
   */

  async getStoreBalance(storeId: string): Promise<{ success: boolean; data: AdminBalanceSummary; message?: string }> {
    try {
      const res = await getRequest<{ balance: AdminBalanceSummary }>(`/api/stores/${storeId}/balance`);
      if (res.success && res.data?.balance) {
        return {
          success: true,
          data: {
            pending: res.data.balance.pending ?? 0,
            available: res.data.balance.available ?? 0,
            debt: res.data.balance.debt ?? 0,
          },
        };
      }
      return { success: false, data: { pending: 0, available: 0, debt: 0 }, message: res.message };
    } catch (err: unknown) {
      return { success: false, data: { pending: 0, available: 0, debt: 0 }, message: getErrorMessage(err, 'تعذر جلب رصيد المتجر') };
    }
  },

  async createStorePayout(
    storeId: string,
    amount: number,
    idempotencyKey: string = generateIdempotencyKey()
  ): Promise<{ success: boolean; message?: string; data?: unknown }> {
    try {
      const res = await postRequest(
        `/api/stores/${storeId}/payouts`,
        { amount },
        { headers: { 'Idempotency-Key': idempotencyKey } }
      );
      return { success: res.success, message: res.message, data: res.data };
    } catch (err: unknown) {
      return { success: false, message: getErrorMessage(err, 'تعذر صرف الدفعة للمتجر') };
    }
  },

  /**
   * اعتماد أو رفض خيارات (Variants) منتج
   */
  async updateVariantsApproval(
    productId: string,
    items: Array<{ variantId: string; approveStatus: 'approved' | 'rejected'; reason?: string }>
  ): Promise<{ success: boolean; message?: string; data?: unknown }> {
    try {
      const res = await patchRequest(`/api/products/${productId}/variants/approval`, items);
      return { success: res.success, message: res.message, data: res.data };
    } catch (err: unknown) {
      return { success: false, message: getErrorMessage(err, 'تعذر تحديث حالة الخيار') };
    }
  },

  /**
   * جلب طلبات المنصة للإدارة وإلغاء مجموعة طلب
   */
  async getAdminOrders(params?: {
    status?: string;
    search?: string;
    startDate?: string;
    endDate?: string;
    sortBy?: 'createdAt' | 'updatedAt' | 'totalAmount';
    sortOrder?: 'asc' | 'desc';
    page?: number;
    limit?: number;
  }): Promise<{
    success: boolean;
    orders: BackendOrder[];
    pagination: OrderPagination;
    statusCounts?: AdminOrdersStatusCounts;
    summary?: AdminOrdersFinancialSummary;
    message?: string;
  }> {
    try {
      const query = new URLSearchParams();
      if (params?.status && params.status !== 'all') query.set('status', params.status);
      if (params?.search?.trim()) query.set('search', params.search.trim());
      if (params?.startDate) query.set('startDate', params.startDate);
      if (params?.endDate) query.set('endDate', params.endDate);
      if (params?.sortBy) query.set('sortBy', params.sortBy);
      if (params?.sortOrder) query.set('sortOrder', params.sortOrder);
      if (params?.page) query.set('page', String(params.page));
      query.set('limit', String(params?.limit || 50));
      const qs = query.toString() ? `?${query.toString()}` : '';

      const res = await getRequest<{
        orders:
          | BackendOrder[]
          | {
              orders: BackendOrder[];
              pagination?: OrderPagination;
              statusCounts?: AdminOrdersStatusCounts;
              summary?: AdminOrdersFinancialSummary;
            };
      }>(`/api/orders/admin${qs}`);

      const ordersContainer = res.data?.orders;
      const raw = Array.isArray(ordersContainer)
        ? ordersContainer
        : ordersContainer?.orders || [];
      const pagination: OrderPagination = (!Array.isArray(ordersContainer) &&
        ordersContainer?.pagination) || {
        page: 1,
        limit: raw.length,
        totalOrders: raw.length,
        totalPages: 1,
        hasNextPage: false,
        hasPreviousPage: false,
      };
      const statusCounts = !Array.isArray(ordersContainer)
        ? ordersContainer?.statusCounts
        : undefined;
      const summary = !Array.isArray(ordersContainer) ? ordersContainer?.summary : undefined;

      const normalized: BackendOrder[] = Array.isArray(raw)
        ? raw.map((o) => ({
            ...o,
            storeType:
              o.storeType ??
              (typeof o.storeId === 'object' ? o.storeId?.storeType : undefined),
            deliveryAddressDetails:
              o.deliveryAddress && typeof o.deliveryAddress === 'object'
                ? (o.deliveryAddress as BackendOrder['deliveryAddressDetails'])
                : null,
            deliveryAddress: formatDeliveryAddress(o.deliveryAddress),
          }))
        : [];
      return {
        success: res.success,
        orders: normalized,
        pagination,
        statusCounts,
        summary,
        message: res.message,
      };
    } catch (err: unknown) {
      const e = err as { message?: string };
      return {
        success: false,
        orders: [],
        pagination: {
          page: 1,
          limit: 20,
          totalOrders: 0,
          totalPages: 0,
          hasNextPage: false,
          hasPreviousPage: false,
        },
        message: e?.message || 'تعذر جلب الطلبات',
      };
    }
  },

  async cancelOrderGroup(orderGroupId: string): Promise<{ success: boolean; message?: string }> {
    try {
      const res = await patchRequest(`/api/orders/${orderGroupId}/cancel`, {});
      return { success: res.success, message: res.message };
    } catch (err: unknown) {
      return { success: false, message: getErrorMessage(err, 'تعذر إلغاء الطلب') };
    }
  },

  /**
   * مهام التوصيل ومناديب التوصيل
   */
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
      return {
        success: false,
        message: getErrorMessage(err, 'تعذر تحميل لوحة التوصيل'),
        statusCode: getErrorStatusCode(err),
      };
    }
  },

  async getDeliveryTaskById(taskId: string): Promise<{ success: boolean; data?: AdminDeliveryTask; message?: string; statusCode?: number }> {
    try {
      const res = await getRequest<{ deliveryTask: AdminDeliveryTask }>(`/api/delivery/${taskId}`);
      return { success: res.success, data: res.data?.deliveryTask, message: res.message, statusCode: res.statusCode };
    } catch (err: unknown) {
      return {
        success: false,
        message: getErrorMessage(err, 'تعذر جلب تفاصيل المهمة'),
        statusCode: getErrorStatusCode(err),
      };
    }
  },

  async getDeliveryTasks(): Promise<{ success: boolean; data: AdminDeliveryTask[] }> {
    try {
      const res = await getRequest<{ deliveryTasks: AdminDeliveryTask[] }>('/api/delivery');
      return { success: res.success, data: res.data?.deliveryTasks || [] };
    } catch {
      return { success: false, data: [] };
    }
  },

  async createDeliveryTask(orderIds: string[], driverId?: string | null): Promise<{
    success: boolean;
    data?: { deliveryTask?: AdminDeliveryTask; tasks?: AdminDeliveryTask[] };
    message?: string;
    statusCode?: number;
  }> {
    try {
      const res = await postRequest<{
        deliveryTask?: AdminDeliveryTask;
      }>('/api/delivery', {
        orderIds,
        ...(driverId ? { driverId } : {}),
      });
      const deliveryTask = res.data?.deliveryTask;
      return {
        success: res.success,
        data: deliveryTask
          ? { deliveryTask, tasks: [deliveryTask] }
          : { tasks: [] },
        message: res.message,
        statusCode: res.statusCode,
      };
    } catch (err: unknown) {
      return {
        success: false,
        data: { tasks: [] },
        message: getErrorMessage(err, 'تعذر إنشاء مهمة التوصيل'),
        statusCode: getErrorStatusCode(err),
      };
    }
  },

  async assignDeliveryTask(
    taskId: string,
    driverId: string
  ): Promise<{ success: boolean; data?: AdminDeliveryTask; message?: string }> {
    try {
      const res = await patchRequest<{ deliveryTask?: AdminDeliveryTask }>(
        `/api/delivery/${taskId}/assign`,
        { driverId }
      );
      return {
        success: res.success,
        data: res.data?.deliveryTask,
        message: res.message,
      };
    } catch (err: unknown) {
      return {
        success: false,
        message: err instanceof Error ? err.message : 'تعذر إسناد المهمة للمندوب',
      };
    }
  },

  async retryDeliveryTask(
    taskId: string
  ): Promise<{ success: boolean; message?: string }> {
    try {
      const res = await postRequest(`/api/delivery/${taskId}/retry`, {});
      return { success: res.success, message: res.message };
    } catch (err: unknown) {
      return {
        success: false,
        message: err instanceof Error ? err.message : 'تعذر إعادة محاولة المهمة',
      };
    }
  },

  async createCollectingTask(payload: {
    orderIds: string[];
    driverId: string;
    amount: number;
    deliveryLocation: string;
  }): Promise<{ success: boolean; message?: string }> {
    try {
      const created = await this.createDeliveryTask(payload.orderIds);
      const firstPendingTask = created.data?.tasks?.find((t) => t.status === 'pending');
      if (firstPendingTask) {
        return await this.assignDeliveryTask(firstPendingTask._id, payload.driverId);
      }
      return { success: created.success, message: created.message };
    } catch (err: unknown) {
      return { success: false, message: getErrorMessage(err, 'تعذر إنشاء مهمة التجميع') };
    }
  },

  async createFinalDeliveryTask(payload: {
    orderGroupId: string;
    orderIds?: string[];
    driverId: string;
    amount: number;
    pickupLocation: string;
  }): Promise<{ success: boolean; message?: string }> {
    try {
      if (payload.orderIds && payload.orderIds.length > 0) {
        const created = await this.createDeliveryTask(payload.orderIds);
        const firstPendingTask = created.data?.tasks?.find((t) => t.status === 'pending');
        if (firstPendingTask) {
          return await this.assignDeliveryTask(firstPendingTask._id, payload.driverId);
        }
        return { success: created.success, message: created.message };
      }
      return { success: false, message: 'يرجى تحديد معرفات الطلبات لإنشاء مهمة التوصيل' };
    } catch (err: unknown) {
      return { success: false, message: getErrorMessage(err, 'تعذر إنشاء مهمة التوصيل النهائي') };
    }
  },

  async cancelDeliveryTask(taskId: string): Promise<{ success: boolean; message?: string }> {
    try {
      const res = await patchRequest(`/api/delivery/${taskId}/cancel`, {});
      return { success: res.success, message: res.message };
    } catch (err: unknown) {
      return { success: false, message: getErrorMessage(err, 'تعذر إلغاء مهمة التوصيل') };
    }
  },

  /**
   * إدارة المستخدمين والمناديب
   */
  async getUsers(params?: {
    role?: 'admin' | 'user' | 'seller' | 'driver';
    status?: string;
    search?: string;
    page?: number;
    limit?: number;
  }): Promise<{
    success: boolean;
    data: AdminUserItem[];
    statusCounts?: { all: number; active: number; inActive: number };
    pagination?: {
      page: number;
      limit: number;
      total: number;
      totalPages: number;
      hasNextPage: boolean;
      hasPreviousPage: boolean;
    };
  }> {
    try {
      const query = new URLSearchParams();
      if (params?.role) query.set('role', params.role);
      if (params?.status && params.status !== 'all') query.set('status', params.status);
      if (params?.search?.trim()) query.set('search', params.search.trim());
      if (params?.page) query.set('page', String(params.page));
      query.set('limit', String(params?.limit || 100));
      const qs = query.toString() ? `?${query.toString()}` : '';
      const res = await getRequest<{
        users:
          | AdminUserItem[]
          | {
              users: AdminUserItem[];
              statusCounts?: { all: number; active: number; inActive: number };
              pagination?: {
                page: number;
                limit: number;
                total: number;
                totalPages: number;
                hasNextPage: boolean;
                hasPreviousPage: boolean;
              };
            };
      }>(`/api/users${qs}`);
      const container = res.data?.users;
      const users = Array.isArray(container) ? container : container?.users || [];
      const statusCounts = !Array.isArray(container) ? container?.statusCounts : undefined;
      const pagination = !Array.isArray(container) ? container?.pagination : undefined;
      return {
        success: res.success,
        data: Array.isArray(users) ? users : [],
        statusCounts,
        pagination,
      };
    } catch {
      return { success: false, data: [] };
    }
  },

  async createDriver(payload: {
    name: string;
    phoneNumber: string;
  }): Promise<{ success: boolean; message?: string; smsSent?: boolean }> {
    try {
      const res = await postRequest<{ smsSent?: boolean }>('/api/users/driver', {
        name: payload.name.trim(),
        phoneNumber: payload.phoneNumber.replace(/[\s-]/g, ''),
      });
      return {
        success: res.success,
        message: res.message,
        smsSent: res.data?.smsSent,
      };
    } catch (err: unknown) {
      return { success: false, message: getErrorMessage(err, 'تعذر إضافة المندوب') };
    }
  },

  async changeUserStatus(userId: string, status: 'active' | 'inActive'): Promise<{ success: boolean; message?: string }> {
    try {
      const res = await patchRequest(`/api/users/user/${userId}/status`, { status });
      return { success: res.success, message: res.message };
    } catch (err: unknown) {
      return { success: false, message: getErrorMessage(err, 'تعذر تحديث حالة الحساب') };
    }
  },

  async changeDriverStatus(driverId: string, status: 'active' | 'inActive'): Promise<{ success: boolean; message?: string }> {
    try {
      const res = await patchRequest(`/api/users/driver/${driverId}/status`, { status });
      return { success: res.success, message: res.message };
    } catch (err: unknown) {
      return { success: false, message: getErrorMessage(err, 'تعذر تحديث حالة المندوب') };
    }
  },

  async getDriverBalance(driverId: string): Promise<{ success: boolean; data: AdminBalanceSummary }> {
    try {
      const res = await getRequest<{
        balance?: { pending?: number; available?: number; balance?: number };
        pending?: number;
        available?: number;
      }>(`/api/delivery/driver/${driverId}/balance`);
      const bal = res.data?.balance;
      return {
        success: res.success,
        data: {
          pending: Number(bal?.pending ?? res.data?.pending ?? 0),
          available: Number(bal?.available ?? bal?.balance ?? res.data?.available ?? 0),
        },
      };
    } catch {
      return { success: false, data: { pending: 0, available: 0 } };
    }
  },

  async createDriverPayout(
    driverId: string,
    amount: number,
    idempotencyKey: string = generateIdempotencyKey()
  ): Promise<{ success: boolean; message?: string }> {
    try {
      const res = await postRequest(
        `/api/delivery/driver/${driverId}/payouts`,
        { amount },
        {
          headers: {
            'Idempotency-Key': idempotencyKey,
          },
        }
      );
      return { success: res.success, message: res.message };
    } catch (err: unknown) {
      return { success: false, message: getErrorMessage(err, 'تعذر صرف مستحقات المندوب') };
    }
  },

  /**
   * جلب تفاصيل صنف مفرد للإدارة
   */
  async getProductById(id: string): Promise<{ success: boolean; data?: AdminProductItem; message?: string }> {
    try {
      const res = await getRequest<{ product: AdminProductItem }>(`/api/products/admin/${id}`);
      if (res.success && res.data?.product) {
        return { success: true, data: res.data.product };
      }
      return { success: false, message: 'تعذر جلب بيانات الصنف' };
    } catch (err: unknown) {
      return { success: false, message: getErrorMessage(err, 'تعذر جلب بيانات الصنف') };
    }
  },

  /**
   * جلب كافة المنتجات للإدارة مع الفلاتر الخادمية
   */
  async getProducts(params?: {
    page?: number;
    limit?: number;
    search?: string;
    approveStatus?: string;
    storeId?: string;
    categoryId?: string;
    stockStatus?: string;
    filters?: Record<string, string>;
    isFeatured?: string;
  }): Promise<{
    success: boolean;
    data: AdminProductItem[];
    count: number;
    counts?: AdminProductCounts;
    pagination: { page: number; limit: number; total: number; totalPages: number };
    message?: string;
  }> {
    try {
      const qs = new URLSearchParams();
      if (params?.page) qs.set('page', String(params.page));
      if (params?.limit) qs.set('limit', String(params.limit));
      if (params?.search?.trim()) qs.set('search', params.search.trim());
      if (params?.approveStatus && params.approveStatus !== 'all') qs.set('approveStatus', params.approveStatus);
      if (params?.storeId && params.storeId !== 'all') qs.set('storeId', params.storeId);
      if (params?.categoryId && params.categoryId !== 'all') qs.set('categoryId', params.categoryId);
      for (const [key, value] of Object.entries(params?.filters || {})) if (value) qs.set(key, value);
      if (params?.stockStatus && params.stockStatus !== 'all') qs.set('stockStatus', params.stockStatus);
      if (params?.isFeatured && params.isFeatured !== 'all') qs.set('isFeatured', params.isFeatured);
      const query = qs.toString() ? `?${qs.toString()}` : '';
      const res = await getRequest<{
        products: AdminProductItem[];
        count: number;
        counts?: AdminProductCounts;
        pagination?: { page: number; limit: number; total: number; totalPages: number };
      }>(`/api/products/admin${query}`);
      if (res.success && res.data?.products) {
        const total = res.data.pagination?.total ?? res.data.count ?? res.data.products.length;
        return {
          success: true,
          data: res.data.products,
          count: res.data.count || res.data.products.length,
          counts: res.data.counts,
          pagination: res.data.pagination || {
            page: params?.page || 1,
            limit: params?.limit || res.data.products.length || 50,
            total,
            totalPages: 1,
          },
        };
      }
      return {
        success: false,
        data: [],
        count: 0,
        pagination: { page: 1, limit: params?.limit || 50, total: 0, totalPages: 1 },
        message: res.message,
      };
    } catch (err: unknown) {
      return {
        success: false,
        data: [],
        count: 0,
        pagination: { page: 1, limit: params?.limit || 50, total: 0, totalPages: 1 },
        message: getErrorMessage(err, 'تعذر جلب المنتجات'),
      };
    }
  },

  async updateProductFeatured(
    productId: string,
    isFeatured: boolean
  ): Promise<{ success: boolean; message?: string }> {
    try {
      const res = await patchRequest(`/api/products/${productId}/featured`, { isFeatured });
      return { success: res.success, message: res.message };
    } catch (err: unknown) {
      return { success: false, message: getErrorMessage(err, 'تعذر تحديث حالة التمييز') };
    }
  },

  async getHeroSlider(): Promise<{
    success: boolean;
    items: AdminHeroSliderItem[];
    maxItems: number;
    message?: string;
  }> {
    try {
      const res = await getRequest<{ items: AdminHeroSliderItem[]; maxItems?: number }>(
        '/api/products/admin/hero-slider'
      );
      return {
        success: res.success,
        items: res.data?.items || [],
        maxItems: res.data?.maxItems || 5,
        message: res.message,
      };
    } catch (err: unknown) {
      return {
        success: false,
        items: [],
        maxItems: 5,
        message: getErrorMessage(err, 'تعذر جلب إعدادات السلايدر'),
      };
    }
  },

  async updateHeroSlider(
    items: Array<{ productId: string; badge?: string }>
  ): Promise<{
    success: boolean;
    items: AdminHeroSliderItem[];
    maxItems: number;
    message?: string;
  }> {
    try {
      const res = await putRequest<{ items?: AdminHeroSliderItem[]; maxItems?: number }>(
        '/api/products/admin/hero-slider',
        { items }
      );
      return {
        success: res.success,
        items: res.data?.items || [],
        maxItems: res.data?.maxItems || 5,
        message: res.message,
      };
    } catch (err: unknown) {
      return {
        success: false,
        items: [],
        maxItems: 5,
        message: getErrorMessage(err, 'تعذر حفظ منتجات السلايدر'),
      };
    }
  },

  /**
   * تحديث حالة اعتماد المنتج أو إيقافه
   */
  async updateProductApproval(
    productId: string,
    approveStatus: 'approved' | 'rejected',
    rejectReason?: string
  ): Promise<{ success: boolean; message?: string }> {
    try {
      const res = await patchRequest(`/api/products/${productId}/approval`, {
        approveStatus,
        reason: rejectReason || '',
        rejectReason: rejectReason || '',
      });
      return { success: res.success, message: res.message };
    } catch (err: unknown) {
      return { success: false, message: getErrorMessage(err, 'تعذر تحديث حالة الصنف') };
    }
  },

  async deactivateRestaurantProduct(productId: string): Promise<{ success: boolean; message?: string }> {
    try {
      const res = await patchRequest(`/api/products/admin/${productId}/availability`, {});
      return { success: res.success, message: res.message };
    } catch (err: unknown) {
      return { success: false, message: getErrorMessage(err, 'تعذر إيقاف صنف المطعم') };
    }
  },

  /**
   * جلب كافة الفئات من النظام
   */
  async getCategories(): Promise<{ success: boolean; data: AdminCategoryItem[]; count: number }> {
    try {
      const res = await getRequest<{ categories: AdminCategoryItem[] }>('/api/categories');
      if (res.success && res.data?.categories) {
        return { success: true, data: res.data.categories, count: res.data.categories.length };
      }
      return { success: false, data: [], count: 0 };
    } catch {
      return { success: false, data: [], count: 0 };
    }
  },

  /**
   * إضافة فئة جديدة للنظام
   */
  async createCategory(data: {
    title: string;
    image?: File | '';
    variantAttributes?: Array<{ name: string; key: string; type: string; values?: string[] }>;
  }): Promise<{ success: boolean; message?: string; data?: AdminCategoryItem }> {
    try {
      const res = await postRequest<{ category: AdminCategoryItem }>('/api/categories', await categoryPayload(data, compressImage));
      return { success: res.success, message: res.message, data: res.data?.category };
    } catch (err: unknown) {
      return { success: false, message: getErrorMessage(err, 'تعذر إضافة الفئة') };
    }
  },

  /**
   * تعديل فئة موجودة
   */
  async updateCategory(
    id: string,
    data: {
      title?: string;
      image?: File | '';
      variantAttributes?: Array<{ name: string; key: string; type: string; values?: string[] }>;
      isActive?: boolean;
    }
  ): Promise<{ success: boolean; message?: string; data?: AdminCategoryItem }> {
    try {
      const res = await patchRequest<{ category: AdminCategoryItem }>(`/api/categories/${id}`, await categoryPayload(data, compressImage));
      return { success: res.success, message: res.message, data: res.data?.category };
    } catch (err: unknown) {
      return { success: false, message: getErrorMessage(err, 'تعذر تحديث الفئة') };
    }
  },

  /**
   * حذف فئة
   */
  async deleteCategory(id: string): Promise<{ success: boolean; message?: string }> {
    try {
      const res = await deleteRequest(`/api/categories/${id}`);
      return { success: res.success, message: res.message };
    } catch (err: unknown) {
      return { success: false, message: getErrorMessage(err, 'تعذر حذف الفئة') };
    }
  },

  /**
   * جلب حركات المحفظة للإدارة مع الفلاتر والترقيم
   */
  async getWalletTransactions(params?: {
    status?: string;
    type?: string;
    search?: string;
    createdFrom?: string;
    createdTo?: string;
    offset?: number;
    limit?: number;
  }): Promise<{
    success: boolean;
    data: AdminWalletTransactionItem[];
    total: number;
    totalPages: number;
    page: number;
    summary?: AdminWalletLedgerSummary;
    pendingSummary?: AdminWalletPendingSummary;
    message?: string;
  }> {
    try {
      const query = new URLSearchParams();
      if (params?.status && params.status !== 'all') query.set('status', params.status);
      if (params?.type && params.type !== 'all') query.set('type', params.type);
      if (params?.search?.trim()) query.set('search', params.search.trim());
      if (params?.createdFrom) query.set('createdFrom', params.createdFrom);
      if (params?.createdTo) query.set('createdTo', params.createdTo);
      if (params?.offset !== undefined) query.set('offset', String(params.offset));
      if (params?.limit !== undefined) query.set('limit', String(params.limit));

      const qs = query.toString() ? `?${query.toString()}` : '';
      const res = await getRequest<{
        transactions: AdminWalletTransactionItem[];
        total: number;
        totalPages?: number;
        page?: number;
        summary?: AdminWalletLedgerSummary;
        pendingSummary?: AdminWalletPendingSummary;
      }>(`/api/transactions/admin${qs}`);
      if (res.success && res.data) {
        const total = res.data.total || (res.data.transactions ? res.data.transactions.length : 0);
        const limit = params?.limit || 20;
        return {
          success: true,
          data: res.data.transactions || [],
          total,
          totalPages: res.data.totalPages || Math.ceil(total / limit) || 1,
          page: res.data.page || 1,
          summary: res.data.summary,
          pendingSummary: res.data.pendingSummary,
        };
      }
      return { success: false, data: [], total: 0, totalPages: 1, page: 1, message: res.message };
    } catch (err: unknown) {
      const e = err as { message?: string };
      return {
        success: false,
        data: [],
        total: 0,
        totalPages: 1,
        page: 1,
        message: e?.message || 'تعذر جلب معاملات المحفظة',
      };
    }
  },

  /**
   * اعتماد طلب إيداع وشحن رصيد
   */
  async approveDeposit(
    transactionId: string,
    data: { amount?: number },
    idempotencyKey: string = generateIdempotencyKey()
  ): Promise<{ success: boolean; message?: string; data?: unknown }> {
    try {
      const res = await patchRequest(
        `/api/deposits/${transactionId}/approve`,
        { proofReviewed: true, ...(data.amount !== undefined ? { amount: data.amount } : {}) },
        { headers: { 'Idempotency-Key': idempotencyKey } }
      );
      return { success: res.success, message: res.message, data: res.data };
    } catch (err: unknown) {
      return { success: false, message: getErrorMessage(err, 'تعذر اعتماد الإيداع') };
    }
  },

  /**
   * رفض طلب إيداع
   */
  async rejectDeposit(
    transactionId: string,
    rejectReason: string,
    idempotencyKey: string = generateIdempotencyKey()
  ): Promise<{ success: boolean; message?: string; data?: unknown }> {
    try {
      const res = await patchRequest(
        `/api/deposits/${transactionId}/reject`,
        { rejectReason },
        { headers: { 'Idempotency-Key': idempotencyKey } }
      );
      return { success: res.success, message: res.message, data: res.data };
    } catch (err: unknown) {
      return { success: false, message: getErrorMessage(err, 'تعذر رفض الإيداع') };
    }
  },

  /**
   * اعتماد طلب سحب رصيد
   */
  async approveWithdrawal(
    transactionId: string,
    data?: { payoutReference?: string; amount?: number },
    idempotencyKey: string = generateIdempotencyKey()
  ): Promise<{ success: boolean; message?: string; data?: unknown }> {
    try {
      const res = await patchRequest(
        `/api/withdrawals/${transactionId}/approve`,
        {
          payoutReference: data?.payoutReference || '',
          ...(data?.amount !== undefined ? { amount: data.amount } : {}),
        },
        { headers: { 'Idempotency-Key': idempotencyKey } }
      );
      return { success: res.success, message: res.message, data: res.data };
    } catch (err: unknown) {
      return { success: false, message: getErrorMessage(err, 'تعذر اعتماد السحب') };
    }
  },

  /**
   * رفض طلب سحب رصيد
   */
  async rejectWithdrawal(
    transactionId: string,
    rejectReason: string,
    idempotencyKey: string = generateIdempotencyKey()
  ): Promise<{ success: boolean; message?: string; data?: unknown }> {
    try {
      const res = await patchRequest(
        `/api/withdrawals/${transactionId}/reject`,
        { rejectReason },
        { headers: { 'Idempotency-Key': idempotencyKey } }
      );
      return { success: res.success, message: res.message, data: res.data };
    } catch (err: unknown) {
      return { success: false, message: getErrorMessage(err, 'تعذر رفض السحب') };
    }
  },

  /**
   * جلب توزيع نسب أرباح التوصيل
   */
  async getDeliveryEarningsConfig(): Promise<{ success: boolean; data?: Record<string, Record<string, number>>; message?: string }> {
    try {
      const res = await getRequest<{ earningsConfig: Record<string, Record<string, number>> }>('/api/delivery/earnings-config');
      if (res.success && res.data?.earningsConfig) {
        return { success: true, data: res.data.earningsConfig };
      }
      return { success: false, message: res.message || 'تعذر جلب توزيع أرباح التوصيل' };
    } catch (err: unknown) {
      return { success: false, message: getErrorMessage(err, 'تعذر جلب توزيع أرباح التوصيل') };
    }
  },

  /**
   * تحديث نسب مراحل التوصيل لنوع طلب محدد
   */
  async updateDeliveryEarningsConfig(
    deliveryType: string,
    stagePercentages: Record<string, number>
  ): Promise<{ success: boolean; data?: unknown; message?: string }> {
    try {
      const res = await patchRequest(`/api/delivery/earnings-config/${deliveryType}`, stagePercentages);
      return { success: res.success, data: res.data, message: res.message };
    } catch (err: unknown) {
      return { success: false, message: getErrorMessage(err, 'تعذر تحديث نسب التوصيل') };
    }
  },

  /**
   * جلب مراكز التجميع (Hubs)
   */
  async getHubs(): Promise<{ success: boolean; data: AdminHubItem[]; message?: string }> {
    try {
      const res = await getRequest<{ hubs: AdminHubItem[] }>('/api/hubs');
      return { success: res.success, data: res.data?.hubs || [], message: res.message };
    } catch (err: unknown) {
      return { success: false, data: [], message: getErrorMessage(err, 'تعذر جلب المراكز') };
    }
  },

  async createHub(payload: {
    name: string;
    address: {
      region: string;
      city: string;
      detailedAddress: string;
      coordinates: { lat: number; lng: number };
    };
  }): Promise<{ success: boolean; data?: AdminHubItem; message?: string }> {
    try {
      const res = await postRequest<{ hub: AdminHubItem }>('/api/hubs', payload);
      return { success: res.success, data: res.data?.hub, message: res.message };
    } catch (err: unknown) {
      return { success: false, message: getErrorMessage(err, 'تعذر إنشاء المركز') };
    }
  },

  async updateHub(
    hubId: string,
    payload: {
      name?: string;
      address?: {
        region: string;
        city: string;
        detailedAddress: string;
        coordinates: { lat: number; lng: number };
      };
    }
  ): Promise<{ success: boolean; data?: AdminHubItem; message?: string }> {
    try {
      const res = await patchRequest<{ hub: AdminHubItem }>(`/api/hubs/${hubId}`, payload);
      return { success: res.success, data: res.data?.hub, message: res.message };
    } catch (err: unknown) {
      return { success: false, message: getErrorMessage(err, 'تعذر تحديث المركز') };
    }
  },

  async toggleHubStatus(hubId: string): Promise<{ success: boolean; data?: AdminHubItem; message?: string }> {
    try {
      const res = await patchRequest<{ hub: AdminHubItem }>(`/api/hubs/${hubId}/status`, {});
      return { success: res.success, data: res.data?.hub, message: res.message };
    } catch (err: unknown) {
      return { success: false, message: getErrorMessage(err, 'تعذر تغيير حالة المركز') };
    }
  },

  /**
   * جلب جميع المناطق والمدن للإدارة
   */
  async getRegions(): Promise<{ success: boolean; data: AdminRegionItem[]; message?: string }> {
    try {
      const res = await getRequest<{ list: AdminRegionItem[] }>('/api/regions');
      return { success: res.success, data: res.data?.list || [], message: res.message };
    } catch (err: unknown) {
      return { success: false, data: [], message: getErrorMessage(err, 'تعذر جلب المناطق') };
    }
  },

  async createRegion(payload: {
    id: string;
    name: string;
    center: { lat: number; lng: number };
    isActive?: boolean;
  }): Promise<{ success: boolean; data?: AdminRegionItem; message?: string }> {
    try {
      const res = await postRequest<{ region: AdminRegionItem }>('/api/regions', payload);
      return { success: res.success, data: res.data?.region, message: res.message };
    } catch (err: unknown) {
      return { success: false, message: getErrorMessage(err, 'تعذر إنشاء المنطقة') };
    }
  },

  async addRegionCity(
    regionId: string,
    payload: { id: string; name: string; center: { lat: number; lng: number } }
  ): Promise<{ success: boolean; data?: AdminRegionItem; message?: string }> {
    try {
      const res = await postRequest<{ region: AdminRegionItem }>(`/api/regions/${regionId}/cities`, payload);
      return { success: res.success, data: res.data?.region, message: res.message };
    } catch (err: unknown) {
      return { success: false, message: getErrorMessage(err, 'تعذر إضافة المدينة') };
    }
  },

  async updateRegionStatus(regionId: string, isActive: boolean): Promise<{ success: boolean; data?: AdminRegionItem; message?: string }> {
    try {
      const res = await patchRequest<{ region: AdminRegionItem }>(`/api/regions/${regionId}/status`, { isActive });
      return { success: res.success, data: res.data?.region, message: res.message };
    } catch (err: unknown) {
      return { success: false, message: getErrorMessage(err, 'تعذر تحديث حالة المنطقة') };
    }
  },

  async updateRegionCenter(
    regionId: string,
    center: { lat: number; lng: number }
  ): Promise<{ success: boolean; data?: AdminRegionItem; message?: string }> {
    try {
      const res = await patchRequest<{ region: AdminRegionItem }>(`/api/regions/${regionId}/center`, { center });
      return { success: res.success, data: res.data?.region, message: res.message };
    } catch (err: unknown) {
      return { success: false, message: getErrorMessage(err, 'تعذر تحديث إحداثيات المنطقة') };
    }
  },

  async updateCityCenter(
    regionId: string,
    cityId: string,
    center: { lat: number; lng: number }
  ): Promise<{ success: boolean; data?: AdminRegionItem; message?: string }> {
    try {
      const res = await patchRequest<{ region: AdminRegionItem }>(`/api/regions/${regionId}/cities/${cityId}/center`, { center });
      return { success: res.success, data: res.data?.region, message: res.message };
    } catch (err: unknown) {
      return { success: false, message: getErrorMessage(err, 'تعذر تحديث إحداثيات المدينة') };
    }
  },

  async deleteCategoryVariantAttribute(
    categoryId: string,
    attributeKey: string
  ): Promise<{ success: boolean; data?: unknown; message?: string }> {
    try {
      const res = await deleteRequest(`/api/categories/${categoryId}/variant-attributes/${encodeURIComponent(attributeKey)}`);
      return { success: res.success, data: res.data, message: res.message };
    } catch (err: unknown) {
      return { success: false, message: getErrorMessage(err, 'تعذر حذف الخاصية') };
    }
  },

  async getPaymentAccounts(): Promise<{ success: boolean; data: PaymentAccountItem[]; message?: string }> {
    try {
      const res = await getRequest<{ accounts: PaymentAccountItem[] }>('/api/payment-accounts/admin');
      return { success: res.success, data: res.data?.accounts || [], message: res.message };
    } catch (err: unknown) {
      return { success: false, data: [], message: getErrorMessage(err, 'تعذر جلب حسابات الدفع') };
    }
  },

  async createPaymentAccount(payload: Omit<PaymentAccountItem, '_id'>): Promise<{ success: boolean; data?: PaymentAccountItem; message?: string }> {
    try {
      const res = await postRequest<{ account: PaymentAccountItem }>('/api/payment-accounts/admin', payload);
      return { success: res.success, data: res.data?.account, message: res.message };
    } catch (err: unknown) {
      return { success: false, message: getErrorMessage(err, 'تعذر إنشاء حساب الدفع') };
    }
  },

  async updatePaymentAccount(id: string, payload: Partial<Omit<PaymentAccountItem, '_id'>>): Promise<{ success: boolean; data?: PaymentAccountItem; message?: string }> {
    try {
      const res = await patchRequest<{ account: PaymentAccountItem }>(`/api/payment-accounts/admin/${id}`, payload);
      return { success: res.success, data: res.data?.account, message: res.message };
    } catch (err: unknown) {
      return { success: false, message: getErrorMessage(err, 'تعذر تحديث حساب الدفع') };
    }
  },

  async togglePaymentAccountStatus(id: string): Promise<{ success: boolean; data?: PaymentAccountItem; message?: string }> {
    try {
      const res = await patchRequest<{ account: PaymentAccountItem }>(`/api/payment-accounts/admin/${id}/status`, {});
      return { success: res.success, data: res.data?.account, message: res.message };
    } catch (err: unknown) {
      return { success: false, message: getErrorMessage(err, 'تعذر تغيير حالة حساب الدفع') };
    }
  },

  async getOverview(): Promise<{
    success: boolean;
    data?: AdminOverviewResponse;
  }> {
    try {
      const res = await getRequest<AdminOverviewResponse>('/api/admin/overview');
      return { success: res.success, data: res.data };
    } catch {
      return { success: false };
    }
  },

  async getAuditLogs(params?: {
    page?: number;
    limit?: number;
    action?: string;
    targetModel?: string;
    search?: string;
  }): Promise<{
    success: boolean;
    logs: AdminAuditLogItem[];
    pagination: { page: number; limit: number; total: number; totalPages: number };
  }> {
    try {
      const qs = new URLSearchParams();
      if (params?.page) qs.set('page', String(params.page));
      if (params?.limit) qs.set('limit', String(params.limit));
      if (params?.action) qs.set('action', params.action);
      if (params?.targetModel) qs.set('targetModel', params.targetModel);
      if (params?.search) qs.set('search', params.search);
      const query = qs.toString() ? `?${qs.toString()}` : '';
      const res = await getRequest<{
        logs?: AdminAuditLogItem[];
        pagination?: { page: number; limit: number; total: number; totalPages: number };
      }>(`/api/admin/audit-logs${query}`);
      return {
        success: res.success,
        logs: res.data?.logs || [],
        pagination: res.data?.pagination || { page: 1, limit: 30, total: 0, totalPages: 1 },
      };
    } catch {
      return { success: false, logs: [], pagination: { page: 1, limit: 30, total: 0, totalPages: 1 } };
    }
  },

  async getPromoNotificationStats(): Promise<{
    success: boolean;
    data?: {
      pushEnabled: boolean;
      totalSubscribedCustomers: number;
      noOrdersSubscribedCustomers: number;
      audiences?: {
        all_subscribed: number;
        no_orders: number;
        sellers_all: number;
        sellers_general: number;
        sellers_restaurant: number;
        drivers: number;
      };
    };
    message?: string;
  }> {
    try {
      const res = await getRequest<{
        pushEnabled: boolean;
        totalSubscribedCustomers: number;
        noOrdersSubscribedCustomers: number;
        audiences?: {
          all_subscribed: number;
          no_orders: number;
          sellers_all: number;
          sellers_general: number;
          sellers_restaurant: number;
          drivers: number;
        };
      }>('/api/admin/notifications/promo-stats');
      return {
        success: res.success,
        data: res.data,
        message: res.message,
      };
    } catch (err) {
      return { success: false, message: getErrorMessage(err, 'تعذر جلب إحصائيات المشتركين') };
    }
  },

  async sendPromoNotification(payload: {
    title: string;
    message: string;
    audience:
      | 'all_subscribed'
      | 'no_orders'
      | 'sellers_all'
      | 'sellers_general'
      | 'sellers_restaurant'
      | 'drivers'
      | 'specific_store'
      | 'specific_driver';
    targetId?: string;
    targetUrl: string;
  }): Promise<{
    success: boolean;
    data?: {
      campaignId: string;
      targetedCount: number;
      recipientRole?: string;
      pushEnabled: boolean;
      audience: string;
      targetUrl: string;
    };
    message?: string;
  }> {
    try {
      const res = await postRequest<{
        campaignId: string;
        targetedCount: number;
        recipientRole?: string;
        pushEnabled: boolean;
        audience: string;
        targetUrl: string;
      }>('/api/admin/notifications/promo', payload);
      return {
        success: res.success,
        data: res.data,
        message: res.message,
      };
    } catch (err) {
      return { success: false, message: getErrorMessage(err, 'تعذر إرسال الإشعار التسويقي') };
    }
  },
};

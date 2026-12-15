import { getRequest, postRequest, patchRequest, deleteRequest, generateIdempotencyKey } from '@/shared/lib/coreApi';
import type {
  AdminBalanceSummary,
  AdminDeliveryTask,
  AdminOverviewResponse,
  AdminStoreItem,
  AdminUserItem,
  AdminWalletLedgerSummary,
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

export const adminService = {
  /**
   * جلب كافة المتاجر في النظام للإدارة
   */
  async getStores(params?: {
    page?: number;
    limit?: number;
  }): Promise<{
    success: boolean;
    data: AdminStoreItem[];
    count: number;
    pagination: { page: number; limit: number; total: number; totalPages: number };
  }> {
    try {
      const qs = new URLSearchParams();
      if (params?.page) qs.set('page', String(params.page));
      if (params?.limit) qs.set('limit', String(params.limit));
      const query = qs.toString() ? `?${qs.toString()}` : '';
      const res = await getRequest<{
        stores: AdminStoreItem[];
        count: number;
        pagination?: { page: number; limit: number; total: number; totalPages: number };
      }>(`/api/stores/admin${query}`);
      if (res.success && res.data?.stores) {
        const total = res.data.pagination?.total ?? res.data.count ?? res.data.stores.length;
        return {
          success: true,
          data: res.data.stores,
          count: res.data.count || res.data.stores.length,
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
    } catch (err: any) {
      return { success: false, message: err?.message || 'تعذر اعتماد المتجر' };
    }
  },

  /**
   * رفض طلب انضمام المتجر
   */
  async rejectStore(storeId: string): Promise<{ success: boolean; message?: string }> {
    try {
      const res = await patchRequest(`/api/stores/${storeId}/reject`, {});
      return { success: res.success, message: res.message };
    } catch (err: any) {
      return { success: false, message: err?.message || 'تعذر رفض المتجر' };
    }
  },

  /**
   * تجميد أو تنشيط المتجر
   */
  async toggleStoreStatus(storeId: string, reason?: string): Promise<{ success: boolean; message?: string }> {
    try {
      const res = await patchRequest(`/api/stores/${storeId}/toggle-status`, reason ? { reason } : {});
      return { success: res.success, message: res.message };
    } catch (err: any) {
      return { success: false, message: err?.message || 'تعذر تعديل حالة المتجر' };
    }
  },

  /**
   * جلب رصيد متجر محدد وصرف دفعة أرباح للتاجر
   */

  async getStoreBalance(storeId: string): Promise<{ success: boolean; data: AdminBalanceSummary; message?: string }> {
    try {
      const res = await getRequest<{ balance: AdminBalanceSummary }>(`/api/stores/${storeId}/balance`);
      if (res.success && res.data?.balance) {
        return { success: true, data: res.data.balance };
      }
      return { success: false, data: { pending: 0, available: 0 }, message: res.message };
    } catch (err: any) {
      return { success: false, data: { pending: 0, available: 0 }, message: err?.message || 'تعذر جلب رصيد المتجر' };
    }
  },

  async createStorePayout(
    storeId: string,
    amount: number,
    idempotencyKey: string = generateIdempotencyKey()
  ): Promise<{ success: boolean; message?: string; data?: any }> {
    try {
      const res = await postRequest(
        `/api/stores/${storeId}/payouts`,
        { amount },
        { headers: { 'Idempotency-Key': idempotencyKey } }
      );
      return { success: res.success, message: res.message, data: res.data };
    } catch (err: any) {
      return { success: false, message: err?.message || 'تعذر صرف الدفعة للمتجر' };
    }
  },

  /**
   * اعتماد أو رفض خيارات (Variants) منتج
   */
  async updateVariantsApproval(
    productId: string,
    items: Array<{ variantId: string; approveStatus: 'approved' | 'rejected'; reason?: string }>
  ): Promise<{ success: boolean; message?: string; data?: any }> {
    try {
      const res = await patchRequest(`/api/products/${productId}/variants/approval`, items);
      return { success: res.success, message: res.message, data: res.data };
    } catch (err: any) {
      return { success: false, message: err?.message || 'تعذر تحديث حالة الخيار' };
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
    } catch (err: any) {
      return { success: false, message: err?.message || 'تعذر إلغاء الطلب' };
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
    } catch (err: any) {
      return {
        success: false,
        data: { tasks: [] },
        message: err?.message || 'تعذر إنشاء مهمة التوصيل',
        statusCode: err?.statusCode,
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
    } catch (err: any) {
      return { success: false, message: err?.message || 'تعذر إنشاء مهمة التجميع' };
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
    } catch (err: any) {
      return { success: false, message: err?.message || 'تعذر إنشاء مهمة التوصيل النهائي' };
    }
  },

  async cancelDeliveryTask(taskId: string): Promise<{ success: boolean; message?: string }> {
    try {
      const res = await patchRequest(`/api/delivery/${taskId}/cancel`, {});
      return { success: res.success, message: res.message };
    } catch (err: any) {
      return { success: false, message: err?.message || 'تعذر إلغاء مهمة التوصيل' };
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
    } catch (err: any) {
      return { success: false, message: err?.message || 'تعذر إضافة المندوب' };
    }
  },

  async changeUserStatus(userId: string, status: 'active' | 'inActive'): Promise<{ success: boolean; message?: string }> {
    try {
      const res = await patchRequest(`/api/users/user/${userId}/status`, { status });
      return { success: res.success, message: res.message };
    } catch (err: any) {
      return { success: false, message: err?.message || 'تعذر تحديث حالة الحساب' };
    }
  },

  async changeDriverStatus(driverId: string, status: 'active' | 'inActive'): Promise<{ success: boolean; message?: string }> {
    try {
      const res = await patchRequest(`/api/users/driver/${driverId}/status`, { status });
      return { success: res.success, message: res.message };
    } catch (err: any) {
      return { success: false, message: err?.message || 'تعذر تحديث حالة المندوب' };
    }
  },

  async getDriverBalance(driverId: string): Promise<{ success: boolean; data: AdminBalanceSummary }> {
    try {
      const res = await getRequest<any>(`/api/delivery/driver/${driverId}/balance`);
      const bal = res.data?.balance || res.data || {};
      return {
        success: res.success,
        data: {
          pending: Number(bal.pending ?? 0),
          available: Number(bal.available ?? bal.balance ?? 0),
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
    } catch (err: any) {
      return { success: false, message: err?.message || 'تعذر صرف مستحقات المندوب' };
    }
  },

  /**
   * جلب تفاصيل صنف مفرد للإدارة
   */
  async getProductById(id: string): Promise<{ success: boolean; data?: any; message?: string }> {
    try {
      const res = await getRequest<{ product: any }>(`/api/products/admin/${id}`);
      if (res.success && res.data?.product) {
        return { success: true, data: res.data.product };
      }
      return { success: false, message: 'تعذر جلب بيانات الصنف' };
    } catch (err: any) {
      return { success: false, message: err?.message || 'تعذر جلب بيانات الصنف' };
    }
  },

  /**
   * جلب كافة المنتجات للإدارة
   */
  async getProducts(params?: {
    page?: number;
    limit?: number;
  }): Promise<{
    success: boolean;
    data: any[];
    count: number;
    pagination: { page: number; limit: number; total: number; totalPages: number };
  }> {
    try {
      const qs = new URLSearchParams();
      if (params?.page) qs.set('page', String(params.page));
      if (params?.limit) qs.set('limit', String(params.limit));
      const query = qs.toString() ? `?${qs.toString()}` : '';
      const res = await getRequest<{
        products: any[];
        count: number;
        pagination?: { page: number; limit: number; total: number; totalPages: number };
      }>(`/api/products/admin${query}`);
      if (res.success && res.data?.products) {
        const total = res.data.pagination?.total ?? res.data.count ?? res.data.products.length;
        return {
          success: true,
          data: res.data.products,
          count: res.data.count || res.data.products.length,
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
    } catch (err: any) {
      return { success: false, message: err?.message || 'تعذر تحديث حالة الصنف' };
    }
  },

  /**
   * جلب كافة الفئات من النظام
   */
  async getCategories(): Promise<{ success: boolean; data: any[]; count: number }> {
    try {
      const res = await getRequest<{ categories: any[] }>('/api/categories');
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
    image?: string;
    variantAttributes?: Array<{ name: string; key: string; type: string; values?: string[] }>;
  }): Promise<{ success: boolean; message?: string; data?: any }> {
    try {
      const res = await postRequest<{ category: any }>('/api/categories', data);
      return { success: res.success, message: res.message, data: res.data?.category };
    } catch (err: any) {
      return { success: false, message: err?.message || 'تعذر إضافة الفئة' };
    }
  },

  /**
   * تعديل فئة موجودة
   */
  async updateCategory(
    id: string,
    data: {
      title?: string;
      image?: string;
      variantAttributes?: Array<{ name: string; key: string; type: string; values?: string[] }>;
      isActive?: boolean;
    }
  ): Promise<{ success: boolean; message?: string; data?: any }> {
    try {
      const res = await patchRequest<{ category: any }>(`/api/categories/${id}`, data);
      return { success: res.success, message: res.message, data: res.data?.category };
    } catch (err: any) {
      return { success: false, message: err?.message || 'تعذر تحديث الفئة' };
    }
  },

  /**
   * حذف فئة
   */
  async deleteCategory(id: string): Promise<{ success: boolean; message?: string }> {
    try {
      const res = await deleteRequest(`/api/categories/${id}`);
      return { success: res.success, message: res.message };
    } catch (err: any) {
      return { success: false, message: err?.message || 'تعذر حذف الفئة' };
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
  ): Promise<{ success: boolean; message?: string; data?: any }> {
    try {
      const res = await patchRequest(
        `/api/deposits/${transactionId}/approve`,
        { proofReviewed: true, ...(data.amount !== undefined ? { amount: data.amount } : {}) },
        { headers: { 'Idempotency-Key': idempotencyKey } }
      );
      return { success: res.success, message: res.message, data: res.data };
    } catch (err: any) {
      return { success: false, message: err?.message || 'تعذر اعتماد الإيداع' };
    }
  },

  /**
   * رفض طلب إيداع
   */
  async rejectDeposit(
    transactionId: string,
    rejectReason: string,
    idempotencyKey: string = generateIdempotencyKey()
  ): Promise<{ success: boolean; message?: string; data?: any }> {
    try {
      const res = await patchRequest(
        `/api/deposits/${transactionId}/reject`,
        { rejectReason },
        { headers: { 'Idempotency-Key': idempotencyKey } }
      );
      return { success: res.success, message: res.message, data: res.data };
    } catch (err: any) {
      return { success: false, message: err?.message || 'تعذر رفض الإيداع' };
    }
  },

  /**
   * اعتماد طلب سحب رصيد
   */
  async approveWithdrawal(
    transactionId: string,
    data?: { payoutReference?: string; amount?: number },
    idempotencyKey: string = generateIdempotencyKey()
  ): Promise<{ success: boolean; message?: string; data?: any }> {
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
    } catch (err: any) {
      return { success: false, message: err?.message || 'تعذر اعتماد السحب' };
    }
  },

  /**
   * رفض طلب سحب رصيد
   */
  async rejectWithdrawal(
    transactionId: string,
    rejectReason: string,
    idempotencyKey: string = generateIdempotencyKey()
  ): Promise<{ success: boolean; message?: string; data?: any }> {
    try {
      const res = await patchRequest(
        `/api/withdrawals/${transactionId}/reject`,
        { rejectReason },
        { headers: { 'Idempotency-Key': idempotencyKey } }
      );
      return { success: res.success, message: res.message, data: res.data };
    } catch (err: any) {
      return { success: false, message: err?.message || 'تعذر رفض السحب' };
    }
  },

  /**
   * جلب إعدادات عمولة المنصة
   */
  async getCommissionSettings(): Promise<{ success: boolean; data?: { commissionPercentage: number; updatedAt?: string }; message?: string }> {
    try {
      const res = await getRequest<{ commission: { commissionPercentage: number; updatedAt?: string } }>('/api/admin/settings/commission');
      if (res.success && res.data?.commission) {
        return { success: true, data: res.data.commission };
      }
      return { success: false, message: res.message || 'تعذر جلب إعدادات العمولة' };
    } catch (err: any) {
      return { success: false, message: err?.message || 'تعذر جلب إعدادات العمولة' };
    }
  },

  /**
   * تحديث نسبة عمولة المنصة
   */
  async updateCommissionSettings(commissionPercentage: number): Promise<{ success: boolean; data?: any; message?: string }> {
    try {
      const res = await patchRequest<{ commission: any }>('/api/admin/settings/commission', { commissionPercentage });
      return { success: res.success, data: res.data?.commission, message: res.message };
    } catch (err: any) {
      return { success: false, message: err?.message || 'تعذر تحديث نسبة العمولة' };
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
    } catch (err: any) {
      return { success: false, message: err?.message || 'تعذر جلب توزيع أرباح التوصيل' };
    }
  },

  /**
   * تحديث نسب مراحل التوصيل لنوع طلب محدد
   */
  async updateDeliveryEarningsConfig(
    deliveryType: string,
    stagePercentages: Record<string, number>
  ): Promise<{ success: boolean; data?: any; message?: string }> {
    try {
      const res = await patchRequest(`/api/delivery/earnings-config/${deliveryType}`, stagePercentages);
      return { success: res.success, data: res.data, message: res.message };
    } catch (err: any) {
      return { success: false, message: err?.message || 'تعذر تحديث نسب التوصيل' };
    }
  },

  /**
   * جلب مراكز التجميع (Hubs)
   */
  async getHubs(): Promise<{ success: boolean; data: any[]; message?: string }> {
    try {
      const res = await getRequest<{ hubs: any[] }>('/api/hubs');
      return { success: res.success, data: res.data?.hubs || [], message: res.message };
    } catch (err: any) {
      return { success: false, data: [], message: err?.message || 'تعذر جلب المراكز' };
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
  }): Promise<{ success: boolean; data?: any; message?: string }> {
    try {
      const res = await postRequest<{ hub: any }>('/api/hubs', payload);
      return { success: res.success, data: res.data?.hub, message: res.message };
    } catch (err: any) {
      return { success: false, message: err?.message || 'تعذر إنشاء المركز' };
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
  ): Promise<{ success: boolean; data?: any; message?: string }> {
    try {
      const res = await patchRequest<{ hub: any }>(`/api/hubs/${hubId}`, payload);
      return { success: res.success, data: res.data?.hub, message: res.message };
    } catch (err: any) {
      return { success: false, message: err?.message || 'تعذر تحديث المركز' };
    }
  },

  async toggleHubStatus(hubId: string): Promise<{ success: boolean; data?: any; message?: string }> {
    try {
      const res = await patchRequest<{ hub: any }>(`/api/hubs/${hubId}/status`, {});
      return { success: res.success, data: res.data?.hub, message: res.message };
    } catch (err: any) {
      return { success: false, message: err?.message || 'تعذر تغيير حالة المركز' };
    }
  },

  /**
   * جلب جميع المناطق والمدن للإدارة
   */
  async getRegions(): Promise<{ success: boolean; data: any[]; message?: string }> {
    try {
      const res = await getRequest<{ list: any[] }>('/api/regions');
      return { success: res.success, data: res.data?.list || [], message: res.message };
    } catch (err: any) {
      return { success: false, data: [], message: err?.message || 'تعذر جلب المناطق' };
    }
  },

  async createRegion(payload: {
    id: string;
    name: string;
    center: { lat: number; lng: number };
    isActive?: boolean;
  }): Promise<{ success: boolean; data?: any; message?: string }> {
    try {
      const res = await postRequest<{ region: any }>('/api/regions', payload);
      return { success: res.success, data: res.data?.region, message: res.message };
    } catch (err: any) {
      return { success: false, message: err?.message || 'تعذر إنشاء المنطقة' };
    }
  },

  async addRegionCity(
    regionId: string,
    payload: { id: string; name: string; center: { lat: number; lng: number } }
  ): Promise<{ success: boolean; data?: any; message?: string }> {
    try {
      const res = await postRequest<{ region: any }>(`/api/regions/${regionId}/cities`, payload);
      return { success: res.success, data: res.data?.region, message: res.message };
    } catch (err: any) {
      return { success: false, message: err?.message || 'تعذر إضافة المدينة' };
    }
  },

  async updateRegionStatus(regionId: string, isActive: boolean): Promise<{ success: boolean; data?: any; message?: string }> {
    try {
      const res = await patchRequest<{ region: any }>(`/api/regions/${regionId}/status`, { isActive });
      return { success: res.success, data: res.data?.region, message: res.message };
    } catch (err: any) {
      return { success: false, message: err?.message || 'تعذر تحديث حالة المنطقة' };
    }
  },

  async updateRegionCenter(
    regionId: string,
    center: { lat: number; lng: number }
  ): Promise<{ success: boolean; data?: any; message?: string }> {
    try {
      const res = await patchRequest<{ region: any }>(`/api/regions/${regionId}/center`, { center });
      return { success: res.success, data: res.data?.region, message: res.message };
    } catch (err: any) {
      return { success: false, message: err?.message || 'تعذر تحديث إحداثيات المنطقة' };
    }
  },

  async updateCityCenter(
    regionId: string,
    cityId: string,
    center: { lat: number; lng: number }
  ): Promise<{ success: boolean; data?: any; message?: string }> {
    try {
      const res = await patchRequest<{ region: any }>(`/api/regions/${regionId}/cities/${cityId}/center`, { center });
      return { success: res.success, data: res.data?.region, message: res.message };
    } catch (err: any) {
      return { success: false, message: err?.message || 'تعذر تحديث إحداثيات المدينة' };
    }
  },

  async deleteCategoryVariantAttribute(
    categoryId: string,
    attributeKey: string
  ): Promise<{ success: boolean; data?: any; message?: string }> {
    try {
      const res = await deleteRequest(`/api/categories/${categoryId}/variant-attributes/${encodeURIComponent(attributeKey)}`);
      return { success: res.success, data: res.data, message: res.message };
    } catch (err: any) {
      return { success: false, message: err?.message || 'تعذر حذف الخاصية' };
    }
  },

  async getPaymentAccounts(): Promise<{ success: boolean; data: PaymentAccountItem[]; message?: string }> {
    try {
      const res = await getRequest<{ accounts: PaymentAccountItem[] }>('/api/payment-accounts/admin');
      return { success: res.success, data: res.data?.accounts || [], message: res.message };
    } catch (err: any) {
      return { success: false, data: [], message: err?.message || 'تعذر جلب حسابات الدفع' };
    }
  },

  async createPaymentAccount(payload: Omit<PaymentAccountItem, '_id'>): Promise<{ success: boolean; data?: PaymentAccountItem; message?: string }> {
    try {
      const res = await postRequest<{ account: PaymentAccountItem }>('/api/payment-accounts/admin', payload);
      return { success: res.success, data: res.data?.account, message: res.message };
    } catch (err: any) {
      return { success: false, message: err?.message || 'تعذر إنشاء حساب الدفع' };
    }
  },

  async updatePaymentAccount(id: string, payload: Partial<Omit<PaymentAccountItem, '_id'>>): Promise<{ success: boolean; data?: PaymentAccountItem; message?: string }> {
    try {
      const res = await patchRequest<{ account: PaymentAccountItem }>(`/api/payment-accounts/admin/${id}`, payload);
      return { success: res.success, data: res.data?.account, message: res.message };
    } catch (err: any) {
      return { success: false, message: err?.message || 'تعذر تحديث حساب الدفع' };
    }
  },

  async togglePaymentAccountStatus(id: string): Promise<{ success: boolean; data?: PaymentAccountItem; message?: string }> {
    try {
      const res = await patchRequest<{ account: PaymentAccountItem }>(`/api/payment-accounts/admin/${id}/status`, {});
      return { success: res.success, data: res.data?.account, message: res.message };
    } catch (err: any) {
      return { success: false, message: err?.message || 'تعذر تغيير حالة حساب الدفع' };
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
    logs: any[];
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
      const res = await getRequest<any>(`/api/admin/audit-logs${query}`);
      return {
        success: res.success,
        logs: res.data?.logs || [],
        pagination: res.data?.pagination || { page: 1, limit: 30, total: 0, totalPages: 1 },
      };
    } catch {
      return { success: false, logs: [], pagination: { page: 1, limit: 30, total: 0, totalPages: 1 } };
    }
  },
};

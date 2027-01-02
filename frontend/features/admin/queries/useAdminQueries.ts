'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/components/ui/toast';
import { adminService } from '../services/admin.service';
import type { AdminOverviewMetrics, AdminWalletTransactionItem } from '../types/admin.types';

export const ADMIN_QUERY_KEYS = {
  stores: ['admin', 'stores'] as const,
  products: ['admin', 'products'] as const,
  product: (id: string) => ['admin', 'product', id] as const,
  heroSlider: ['admin', 'hero-slider'] as const,
  categories: ['admin', 'categories'] as const,
  walletTransactions: (params?: {
    status?: string;
    type?: string;
    search?: string;
    createdFrom?: string;
    createdTo?: string;
    offset?: number;
    limit?: number;
  }) => ['admin', 'wallet', 'transactions', params] as const,
  walletPending: ['admin', 'wallet', 'pending'] as const,
  storeBalance: (id: string) => ['admin', 'store-balance', id] as const,
  orders: ['admin', 'orders'] as const,
  deliveries: ['admin', 'deliveries'] as const,
  drivers: ['admin', 'drivers'] as const,
  activeDrivers: ['admin', 'drivers', 'active'] as const,
  customers: ['admin', 'customers'] as const,
  deliveryEarnings: ['admin', 'settings', 'delivery-earnings'] as const,
  hubs: ['admin', 'logistics', 'hubs'] as const,
  regions: ['admin', 'logistics', 'regions'] as const,
  paymentAccounts: ['admin', 'payment-accounts'] as const,
};

export function useAdminStoresQuery() {
  return useQuery({
    queryKey: ADMIN_QUERY_KEYS.stores,
    queryFn: async () => {
      const res = await adminService.getStores();
      if (!res.success) throw new Error('تعذر جلب قائمة المتاجر');
      return res.data;
    },
    staleTime: 1000 * 30,
  });
}

export function useAdminStoresPageQuery(params: {
  page: number;
  limit: number;
  search?: string;
  approveStatus?: string;
  status?: string;
  city?: string;
  storeType?: string;
}) {
  return useQuery({
    queryKey: [
      ...ADMIN_QUERY_KEYS.stores,
      params.page,
      params.limit,
      params.search || '',
      params.approveStatus || 'all',
      params.status || 'all',
      params.city || 'all',
      params.storeType || 'all',
    ],
    queryFn: async () => {
      const res = await adminService.getStores(params);
      if (!res.success) throw new Error('تعذر تحميل المتاجر');
      return res;
    },
    staleTime: 1000 * 30,
    placeholderData: (prev) => prev,
  });
}

export function useAdminProductsQuery() {
  return useQuery({
    queryKey: ADMIN_QUERY_KEYS.products,
    queryFn: async () => {
      const res = await adminService.getProducts();
      if (!res.success) throw new Error(res.message || 'تعذر جلب المنتجات');
      return res.data;
    },
    staleTime: 1000 * 30,
  });
}

export function useAdminProductsPageQuery(params: {
  page: number;
  limit: number;
  search?: string;
  approveStatus?: string;
  storeId?: string;
  categoryId?: string;
  stockStatus?: string;
    filters?: Record<string, string>;
  isFeatured?: string;
}) {
  return useQuery({
    queryKey: [
      ...ADMIN_QUERY_KEYS.products,
      params.page,
      params.limit,
      params.search || '',
      params.approveStatus || 'all',
      params.storeId || 'all',
      params.categoryId || 'all',
      params.filters,
      params.stockStatus || 'all',
      params.isFeatured || 'all',
    ],
    queryFn: async () => {
      const res = await adminService.getProducts(params);
      if (!res.success) throw new Error(res.message || 'تعذر تحميل المنتجات');
      return res;
    },
    staleTime: 1000 * 30,
    placeholderData: (prev) => prev,
  });
}

export function useAdminProductQuery(productId: string) {
  return useQuery({
    queryKey: ADMIN_QUERY_KEYS.product(productId),
    queryFn: async () => {
      const res = await adminService.getProductById(productId);
      if (!res.success || !res.data) {
        throw new Error(res.message || 'تعذر جلب تفاصيل الصنف');
      }
      return res.data;
    },
    enabled: Boolean(productId),
    staleTime: 1000 * 30,
  });
}

export function useAdminCategoriesQuery() {
  return useQuery({
    queryKey: ADMIN_QUERY_KEYS.categories,
    queryFn: async () => {
      const res = await adminService.getCategories();
      if (!res.success) throw new Error('تعذر جلب التصنيفات');
      return res.data;
    },
    staleTime: 1000 * 60,
  });
}

export function useAdminWalletTransactionsQuery(params?: {
  status?: string;
  type?: string;
  search?: string;
  createdFrom?: string;
  createdTo?: string;
  offset?: number;
  limit?: number;
  enabled?: boolean;
  refetchInterval?: number | false;
}) {
  return useQuery({
    queryKey: ADMIN_QUERY_KEYS.walletTransactions({
      status: params?.status,
      type: params?.type,
      search: params?.search,
      createdFrom: params?.createdFrom,
      createdTo: params?.createdTo,
      offset: params?.offset,
      limit: params?.limit,
    }),
    queryFn: async () => {
      const res = await adminService.getWalletTransactions(params);
      if (!res.success) {
        throw new Error(res.message || 'تعذر جلب سجل معاملات المحفظة');
      }
      return res;
    },
    enabled: params?.enabled ?? true,
    staleTime: 1000 * 3,
    refetchInterval: params?.refetchInterval ?? 5000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    placeholderData: (prev) => prev,
  });
}

export function useAdminWalletPendingCountQuery(options?: {
  enabled?: boolean;
  refetchInterval?: number | false;
}) {
  return useQuery({
    queryKey: ADMIN_QUERY_KEYS.walletPending,
    queryFn: async () => {
      const res = await adminService.getWalletTransactions({
        status: 'pending',
        type: 'deposit,withdrawal',
        limit: 100,
      });
      if (!res.success) {
        throw new Error(res.message || 'تعذر جلب طلبات المحفظة المعلقة');
      }
      const items: AdminWalletTransactionItem[] = (res.data || []).filter(
        (t) => t.type === 'deposit' || t.type === 'withdrawal'
      );
      const pendingDeposits = items.filter((t) => t.type === 'deposit');
      const pendingWithdrawals = items.filter((t) => t.type === 'withdrawal');
      const fallbackTotalAmount = items.reduce(
        (sum, t) => sum + (Number(t.amount) || Number(t.requestedAmount) || 0),
        0
      );
      const fallbackDepositsAmount = pendingDeposits.reduce(
        (sum, t) => sum + (Number(t.amount) || Number(t.requestedAmount) || 0),
        0
      );
      const fallbackWithdrawalsAmount = pendingWithdrawals.reduce(
        (sum, t) => sum + (Number(t.amount) || Number(t.requestedAmount) || 0),
        0
      );
      const ps = res.pendingSummary;
      const totalPendingCount = ps?.totalPendingCount ?? items.length;
      return {
        totalPendingCount,
        pendingDepositsCount: ps?.pendingDepositsCount ?? pendingDeposits.length,
        pendingDepositsAmount: ps?.pendingDepositsAmount ?? fallbackDepositsAmount,
        pendingWithdrawalsCount: ps?.pendingWithdrawalsCount ?? pendingWithdrawals.length,
        pendingWithdrawalsAmount: ps?.pendingWithdrawalsAmount ?? fallbackWithdrawalsAmount,
        totalPendingAmount: ps?.totalPendingAmount ?? fallbackTotalAmount,
        isTruncated: totalPendingCount > items.length,
        pendingItems: items,
      };
    },
    enabled: options?.enabled ?? true,
    staleTime: 1000 * 2,
    refetchInterval: options?.refetchInterval ?? 3000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });
}



export function useAdminOverviewQuery() {
  const query = useQuery({
    queryKey: ['admin', 'overview'] as const,
    queryFn: async () => {
      const res = await adminService.getOverview();
      if (!res.success || !res.data) {
        throw new Error('تعذر جلب ملخص الإدارة');
      }
      return res.data;
    },
    staleTime: 20_000,
  });

  const defaultMetrics: AdminOverviewMetrics = {
    totalStores: 0,
    pendingStores: 0,
    activeStores: 0,
    inactiveStores: 0,
    rejectedStores: 0,
    totalProducts: 0,
    pendingProducts: 0,
    rejectedProducts: 0,
    outOfStockProducts: 0,
    totalCategories: 0,
    activeCategories: 0,
    totalPayableBalance: 0,
    totalPendingStoreBalance: 0,
    totalStorePayouts: 0,
    totalDeliveredStoreNetEarnings: 0,
    totalDriverEarnings: 0,
    totalDriverPayouts: 0,
    totalDriverPayableBalance: 0,
    totalUserWalletBalance: 0,
    totalWithdrawableBalance: 0,
    totalStoreCreditBalance: 0,
    storesByCity: [],
    storesByRegion: [],
    pendingWalletRequestsCount: 0,
    pendingWalletAmount: 0,
    pendingDepositsCount: 0,
    pendingDepositsAmount: 0,
    pendingWithdrawalsCount: 0,
    pendingWithdrawalsAmount: 0,
    totalOrders: 0,
    awaitingStoreOrders: 0,
    pendingOrders: 0,
    inTransitOrders: 0,
    deliveredOrders: 0,
    cancelledOrders: 0,
    orderStatusBreakdown: {
      pending: 0,
      preparing: 0,
      ready: 0,
      collecting: 0,
      collected: 0,
      in_delivery: 0,
      delivered: 0,
      cancelled: 0,
    },
    totalSalesRevenue: 0,
    deliveredSalesRevenue: 0,
    activeSalesRevenue: 0,
    totalDeliveryFees: 0,
    realizedPlatformCommission: 0,
    deliveredOrderCommission: 0,
    deliveredDeliveryCommission: 0,
    deliveredJawwalPayCommission: 0,
    totalJawwalPayCommission: 0,
    netPlatformProfit: 0,
    pendingPlatformCommission: 0,
    paymentComparison: {
      wallet: { ordersCount: 0, deliveredCount: 0, totalAmount: 0, deliveredAmount: 0 },
      jawwalpay: {
        ordersCount: 0,
        deliveredCount: 0,
        totalAmount: 0,
        deliveredAmount: 0,
        totalCommission: 0,
        deliveredCommission: 0,
      },
    },
    todayOrdersCount: 0,
    todaySalesRevenue: 0,
    todayDeliveredOrdersCount: 0,
    totalCustomers: 0,
    activeCustomers: 0,
    activeDrivers: 0,
    totalDrivers: 0,
    inProgressDeliveries: 0,
    pendingAssignDeliveries: 0,
    assignedDeliveries: 0,
    failedDeliveries: 0,
    delayedDeliveries: 0,
    unstartedDeliveries: 0,
    completedDeliveriesToday: 0,
    readyForDispatchCount: 0,
  };

  return {
    generatedAt: query.data?.generatedAt,
    metrics: (query.data?.metrics || defaultMetrics) as AdminOverviewMetrics,
    weeklySeries: query.data?.weeklySeries || [],
    pendingStoresList: query.data?.pendingStoresList || [],
    pendingDispatchOrders: query.data?.pendingDispatchOrders || [],
    failedDeliveryTasks: query.data?.failedDeliveryTasks || [],
    pendingAssignTasks: query.data?.pendingAssignTasks || [],
    pendingWalletItems: query.data?.pendingWalletItems || [],
    recentAuditLogs: query.data?.recentAuditLogs || [],
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  };
}

export function useAdminStoreMutations() {
  const queryClient = useQueryClient();
  const toast = useToast();

  const approveMutation = useMutation({
    mutationFn: (storeId: string) => adminService.approveStore(storeId),
    onSuccess: (res) => {
      if (res.success) {
        toast.success('تم اعتماد المتجر وتفعيله بنجاح');
        queryClient.invalidateQueries({ queryKey: ADMIN_QUERY_KEYS.stores });
        queryClient.invalidateQueries({ queryKey: ['admin', 'overview'] });
      } else {
        toast.error(res.message || 'تعذر اعتماد المتجر');
      }
    },
    onError: () => {
      toast.error('حدث خطأ أثناء اعتماد المتجر');
    },
  });

  const rejectMutation = useMutation({
    mutationFn: (storeId: string) => adminService.rejectStore(storeId),
    onSuccess: (res) => {
      if (res.success) {
        toast.success('تم رفض طلب انضمام المتجر');
        queryClient.invalidateQueries({ queryKey: ADMIN_QUERY_KEYS.stores });
        queryClient.invalidateQueries({ queryKey: ['admin', 'overview'] });
      } else {
        toast.error(res.message || 'تعذر رفض المتجر');
      }
    },
    onError: () => {
      toast.error('حدث خطأ أثناء رفض المتجر');
    },
  });

  const toggleStatusMutation = useMutation({
    mutationFn: (arg: string | { storeId: string; reason?: string }) =>
      typeof arg === 'string'
        ? adminService.toggleStoreStatus(arg)
        : adminService.toggleStoreStatus(arg.storeId, arg.reason),
    onSuccess: (res) => {
      if (res.success) {
        toast.success('تم تحديث حالة المتجر بنجاح');
        queryClient.invalidateQueries({ queryKey: ADMIN_QUERY_KEYS.stores });
        queryClient.invalidateQueries({ queryKey: ['admin', 'overview'] });
      } else {
        toast.error(res.message || 'تعذر تعديل حالة المتجر');
      }
    },
    onError: () => {
      toast.error('حدث خطأ أثناء تعديل حالة المتجر');
    },
  });

  return {
    approveStore: approveMutation.mutate,
    isApproving: approveMutation.isPending,
    rejectStore: rejectMutation.mutate,
    isRejecting: rejectMutation.isPending,
    toggleStoreStatus: toggleStatusMutation.mutate,
    isToggling: toggleStatusMutation.isPending,
  };
}

export function useAdminProductApprovalMutation() {
  const queryClient = useQueryClient();
  const toast = useToast();

  const approvalMutation = useMutation({
    mutationFn: ({
      productId,
      approveStatus,
      rejectReason,
    }: {
      productId: string;
      approveStatus: 'approved' | 'rejected';
      rejectReason?: string;
    }) => adminService.updateProductApproval(productId, approveStatus, rejectReason),
    onSuccess: (res, vars) => {
      if (res.success) {
        toast.success(vars.approveStatus === 'approved' ? 'تم اعتماد الصنف بنجاح' : 'تم إيقاف الصنف وتوثيق السبب');
        queryClient.invalidateQueries({ queryKey: ADMIN_QUERY_KEYS.products });
        queryClient.invalidateQueries({ queryKey: ADMIN_QUERY_KEYS.product(vars.productId) });
        queryClient.invalidateQueries({ queryKey: ADMIN_QUERY_KEYS.heroSlider });
        queryClient.invalidateQueries({ queryKey: ['admin', 'overview'] });
      } else {
        toast.error(res.message || 'تعذر تحديث حالة الصنف');
      }
    },
    onError: () => {
      toast.error('حدث خطأ أثناء تحديث حالة الصنف');
    },
  });

  const featuredMutation = useMutation({
    mutationFn: ({ productId, isFeatured }: { productId: string; isFeatured: boolean }) =>
      adminService.updateProductFeatured(productId, isFeatured),
    onSuccess: (res, vars) => {
      if (res.success) {
        toast.success(vars.isFeatured ? 'تم تمييز المنتج في الواجهة' : 'تم إلغاء تمييز المنتج');
        void queryClient.invalidateQueries({ queryKey: ADMIN_QUERY_KEYS.products });
        void queryClient.invalidateQueries({ queryKey: ADMIN_QUERY_KEYS.product(vars.productId) });
        void queryClient.invalidateQueries({ queryKey: ADMIN_QUERY_KEYS.heroSlider });
      } else {
        toast.error(res.message || 'تعذر تحديث حالة التمييز');
      }
    },
    onError: () => {
      toast.error('حدث خطأ أثناء تحديث حالة التمييز');
    },
  });

  const availabilityMutation = useMutation({
    mutationFn: (productId: string) => adminService.deactivateRestaurantProduct(productId),
    onSuccess: (res, productId) => {
      if (res.success) {
        const markUnavailable = <T extends { _id?: string; status?: string }>(product: T): T =>
          product._id === productId ? { ...product, status: 'inActive' } : product;
        queryClient.setQueriesData<unknown>({ queryKey: ADMIN_QUERY_KEYS.products }, (previous: unknown) => {
          if (Array.isArray(previous)) return previous.map((item) => markUnavailable(item));
          if (!previous || typeof previous !== 'object') return previous;
          const response = previous as { data?: unknown };
          if (!Array.isArray(response.data)) return previous;
          return { ...response, data: response.data.map((item) => markUnavailable(item)) };
        });
        queryClient.setQueryData<{ status?: string } | undefined>(
          ADMIN_QUERY_KEYS.product(productId),
          (previous) => previous ? { ...previous, status: 'inActive' } : previous
        );
        toast.success('تم جعل صنف المطعم غير متاح');
        void queryClient.invalidateQueries({ queryKey: ADMIN_QUERY_KEYS.products });
        void queryClient.invalidateQueries({ queryKey: ADMIN_QUERY_KEYS.product(productId) });
        void queryClient.invalidateQueries({ queryKey: ADMIN_QUERY_KEYS.heroSlider });
        void queryClient.invalidateQueries({ queryKey: ['admin', 'overview'] });
      } else {
        toast.error(res.message || 'تعذر إيقاف صنف المطعم');
      }
    },
    onError: () => {
      toast.error('حدث خطأ أثناء إيقاف صنف المطعم');
    },
  });

  return {
    updateApproval: approvalMutation.mutate,
    isUpdating: approvalMutation.isPending || availabilityMutation.isPending,
    toggleFeatured: featuredMutation.mutate,
    isTogglingFeatured: featuredMutation.isPending,
    deactivateRestaurantProduct: availabilityMutation.mutate,
    isDeactivating: availabilityMutation.isPending,
  };
}

export const useAdminProductMutations = useAdminProductApprovalMutation;

export function useAdminCategoryMutations() {
  const queryClient = useQueryClient();
  const toast = useToast();

  const createMutation = useMutation({
    mutationFn: (data: {
      title: string;
      image?: File | '';
      variantAttributes?: Array<{ name: string; key: string; type: string; values?: string[] }>;
    }) => adminService.createCategory(data),
    onSuccess: (res) => {
      if (res.success) {
        toast.success('تمت إضافة الفئة بنجاح');
        queryClient.invalidateQueries({ queryKey: ADMIN_QUERY_KEYS.categories });
      } else {
        toast.error(res.message || 'تعذر إضافة الفئة');
      }
    },
    onError: () => {
      toast.error('حدث خطأ أثناء إضافة الفئة');
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: string;
      data: {
        title?: string;
        image?: File | '';
        variantAttributes?: Array<{ name: string; key: string; type: string; values?: string[] }>;
        isActive?: boolean;
      };
    }) => adminService.updateCategory(id, data),
    onSuccess: (res) => {
      if (res.success) {
        toast.success('تم تحديث الفئة بنجاح');
        queryClient.invalidateQueries({ queryKey: ADMIN_QUERY_KEYS.categories });
      } else {
        toast.error(res.message || 'تعذر تحديث الفئة');
      }
    },
    onError: () => {
      toast.error('حدث خطأ أثناء تحديث الفئة');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => adminService.deleteCategory(id),
    onSuccess: (res) => {
      if (res.success) {
        toast.success('تم حذف الفئة بنجاح');
        queryClient.invalidateQueries({ queryKey: ADMIN_QUERY_KEYS.categories });
      } else {
        toast.error(res.message || 'تعذر حذف الفئة');
      }
    },
    onError: () => {
      toast.error('حدث خطأ أثناء حذف الفئة');
    },
  });

  return {
    createCategory: createMutation.mutate,
    isCreating: createMutation.isPending,
    updateCategory: updateMutation.mutate,
    isUpdating: updateMutation.isPending,
    deleteCategory: deleteMutation.mutate,
    isDeleting: deleteMutation.isPending,
  };
}

export function useAdminWalletMutations() {
  const queryClient = useQueryClient();
  const toast = useToast();

  const approveDepositMutation = useMutation({
    mutationFn: ({
      transactionId,
      amount,
    }: {
      transactionId: string;
      amount?: number;
    }) => adminService.approveDeposit(transactionId, { amount }),
    onSuccess: (res) => {
      if (res.success) {
        toast.success('تم اعتماد شحن الرصيد وإيداعه بنجاح');
        queryClient.invalidateQueries({ queryKey: ['admin', 'wallet'], refetchType: 'all' });
        queryClient.invalidateQueries({ queryKey: ['admin', 'overview'] });
      } else {
        toast.error(res.message || 'تعذر اعتماد الشحن');
      }
    },
    onError: () => {
      toast.error('حدث خطأ أثناء اعتماد الإيداع');
    },
  });

  const rejectDepositMutation = useMutation({
    mutationFn: ({
      transactionId,
      rejectReason,
    }: {
      transactionId: string;
      rejectReason: string;
    }) => adminService.rejectDeposit(transactionId, rejectReason),
    onSuccess: (res) => {
      if (res.success) {
        toast.success('تم رفض طلب الشحن وتوثيق السبب');
        queryClient.invalidateQueries({ queryKey: ['admin', 'wallet'], refetchType: 'all' });
        queryClient.invalidateQueries({ queryKey: ['admin', 'overview'] });
      } else {
        toast.error(res.message || 'تعذر رفض الشحن');
      }
    },
    onError: () => {
      toast.error('حدث خطأ أثناء رفض الإيداع');
    },
  });

  const approveWithdrawalMutation = useMutation({
    mutationFn: ({
      transactionId,
      payoutReference,
      amount,
    }: {
      transactionId: string;
      payoutReference?: string;
      amount?: number;
    }) => adminService.approveWithdrawal(transactionId, { payoutReference, amount }),
    onSuccess: (res) => {
      if (res.success) {
        toast.success('تم اعتماد السحب وتوثيق مرجع الحوالة');
        queryClient.invalidateQueries({ queryKey: ['admin', 'wallet'], refetchType: 'all' });
        queryClient.invalidateQueries({ queryKey: ['admin', 'overview'] });
      } else {
        toast.error(res.message || 'تعذر اعتماد السحب');
      }
    },
    onError: () => {
      toast.error('حدث خطأ أثناء اعتماد السحب');
    },
  });

  const rejectWithdrawalMutation = useMutation({
    mutationFn: ({
      transactionId,
      rejectReason,
    }: {
      transactionId: string;
      rejectReason: string;
    }) => adminService.rejectWithdrawal(transactionId, rejectReason),
    onSuccess: (res) => {
      if (res.success) {
        toast.success('تم رفض طلب السحب واسترداد الرصيد للمستخدم');
        queryClient.invalidateQueries({ queryKey: ['admin', 'wallet'], refetchType: 'all' });
        queryClient.invalidateQueries({ queryKey: ['admin', 'overview'] });
      } else {
        toast.error(res.message || 'تعذر رفض السحب');
      }
    },
    onError: () => {
      toast.error('حدث خطأ أثناء رفض السحب');
    },
  });

  return {
    approveDeposit: approveDepositMutation.mutate,
    isApprovingDeposit: approveDepositMutation.isPending,
    rejectDeposit: rejectDepositMutation.mutate,
    isRejectingDeposit: rejectDepositMutation.isPending,
    approveWithdrawal: approveWithdrawalMutation.mutate,
    isApprovingWithdrawal: approveWithdrawalMutation.isPending,
    rejectWithdrawal: rejectWithdrawalMutation.mutate,
    isRejectingWithdrawal: rejectWithdrawalMutation.isPending,
  };
}

export function useAdminStoreBalanceQuery(storeId: string | null) {
  return useQuery({
    queryKey: ADMIN_QUERY_KEYS.storeBalance(storeId || ''),
    queryFn: async () => {
      if (!storeId) return { pending: 0, available: 0 };
      const res = await adminService.getStoreBalance(storeId);
      return res.data;
    },
    enabled: Boolean(storeId),
    staleTime: 10_000,
  });
}

export function useAdminStorePayoutMutation() {
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: ({
      storeId,
      amount,
      idempotencyKey,
    }: {
      storeId: string;
      amount: number;
      idempotencyKey?: string;
    }) => adminService.createStorePayout(storeId, amount, idempotencyKey),
    onSuccess: (res, vars) => {
      if (res.success) {
        toast.success('تم تسجيل صرف الدفعة للمتجر بنجاح');
        void queryClient.invalidateQueries({ queryKey: ADMIN_QUERY_KEYS.storeBalance(vars.storeId) });
        void queryClient.invalidateQueries({ queryKey: ADMIN_QUERY_KEYS.stores });
        void queryClient.invalidateQueries({ queryKey: ['admin', 'overview'] });
      } else {
        toast.error(res.message || 'تعذر صرف الدفعة');
      }
    },
    onError: () => toast.error('حدث خطأ أثناء صرف الدفعة'),
  });
}

export function useAdminVariantApprovalMutation(productId: string) {
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: (items: Array<{ variantId: string; approveStatus: 'approved' | 'rejected'; reason?: string }>) =>
      adminService.updateVariantsApproval(productId, items),
    onSuccess: (res) => {
      if (res.success) {
        toast.success('تم تحديث حالة الخيار بنجاح');
        void queryClient.invalidateQueries({ queryKey: ADMIN_QUERY_KEYS.product(productId) });
        void queryClient.invalidateQueries({ queryKey: ADMIN_QUERY_KEYS.products });
      } else {
        toast.error(res.message || 'تعذر تحديث حالة الخيار');
      }
    },
    onError: () => toast.error('حدث خطأ أثناء تحديث الخيار'),
  });
}

export function useAdminDeliveryEarningsConfigQuery() {
  return useQuery({
    queryKey: ADMIN_QUERY_KEYS.deliveryEarnings,
    queryFn: async () => {
      const res = await adminService.getDeliveryEarningsConfig();
      if (!res.success || !res.data) throw new Error(res.message || 'تعذر جلب إعدادات التوصيل');
      return res.data;
    },
    staleTime: 30_000,
  });
}

export function useAdminHubsQuery() {
  return useQuery({
    queryKey: ADMIN_QUERY_KEYS.hubs,
    queryFn: async () => {
      const res = await adminService.getHubs();
      if (!res.success) throw new Error(res.message || 'تعذر جلب مراكز التجميع');
      return res.data;
    },
    staleTime: 30_000,
  });
}

export function useAdminRegionsQuery() {
  return useQuery({
    queryKey: ADMIN_QUERY_KEYS.regions,
    queryFn: async () => {
      const res = await adminService.getRegions();
      if (!res.success) throw new Error(res.message || 'تعذر جلب المناطق');
      return res.data;
    },
    staleTime: 30_000,
  });
}

export function useAdminPaymentAccountsQuery() {
  return useQuery({
    queryKey: ADMIN_QUERY_KEYS.paymentAccounts,
    queryFn: async () => {
      const res = await adminService.getPaymentAccounts();
      if (!res.success) throw new Error(res.message || 'تعذر جلب حسابات الدفع');
      return res.data;
    },
    staleTime: 30_000,
  });
}

export function useAdminHeroSliderQuery() {
  return useQuery({
    queryKey: ADMIN_QUERY_KEYS.heroSlider,
    queryFn: async () => {
      const res = await adminService.getHeroSlider();
      if (!res.success) throw new Error(res.message || 'تعذر جلب إعدادات السلايدر');
      return res;
    },
    staleTime: 30_000,
  });
}

export function useAdminHeroSliderMutation() {
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: (items: Array<{ productId: string; badge?: string }>) =>
      adminService.updateHeroSlider(items),
    onSuccess: (res) => {
      if (res.success) {
        toast.success('تم حفظ منتجات السلايدر الرئيسي بنجاح');
        void queryClient.invalidateQueries({ queryKey: ADMIN_QUERY_KEYS.heroSlider });
      } else {
        toast.error(res.message || 'تعذر حفظ منتجات السلايدر');
      }
    },
    onError: () => {
      toast.error('حدث خطأ أثناء حفظ منتجات السلايدر');
    },
  });
}

export function useAdminAuditLogsQuery(params: {
  page: number;
  limit?: number;
  action?: string;
  targetModel?: string;
  search?: string;
}) {
  return useQuery({
    queryKey: ['admin', 'audit-logs', params] as const,
    queryFn: () => adminService.getAuditLogs(params),
    staleTime: 15_000,
  });
}

'use client';

import { OrderTimingBadge } from '@/features/orders/components/OrderTimingBadge';
import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Banknote,
  CheckCircle2,
  MapPin,
  Package,
  RefreshCw,
  Search,
  ShoppingBag,
  Store,
  XCircle,
} from 'lucide-react';
import { adminService } from '@/features/admin/services/admin.service';
import { ADMIN_QUERY_KEYS } from '@/features/admin/queries/useAdminQueries';
import type { BackendOrder } from '@/features/orders/types/order.types';
import { orderService } from '@/features/orders/services/order.service';
import { BrandLoader } from '@/components/ui/BrandLoader';
import { useToast } from '@/components/ui/toast';
import { AdminPaginationBar } from '@/features/admin/components/AdminPaginationBar';
import {
  AdminOrderDetailsDrawer,
  DispatchLink,
  type AdminOrderGroupView,
} from '@/features/admin/components/AdminOrderDetailsDrawer';

type OrderStatusTab =
  | 'all'
  | 'pending'
  | 'preparing'
  | 'ready'
  | 'collecting'
  | 'collected'
  | 'in_delivery'
  | 'delivered'
  | 'cancelled';

const STATUS_TABS: Array<{ id: OrderStatusTab; label: string }> = [
  { id: 'all', label: 'الكل' },
  { id: 'pending', label: 'قيد الانتظار' },
  { id: 'preparing', label: 'قيد التحضير' },
  { id: 'ready', label: 'جاهز بالمطعم' },
  { id: 'collecting', label: 'قيد التجميع' },
  { id: 'collected', label: 'تم التجميع' },
  { id: 'in_delivery', label: 'مع المندوب' },
  { id: 'delivered', label: 'مكتمل' },
  { id: 'cancelled', label: 'ملغى' },
];

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  wallet: 'محفظة',
  jawwalpay: 'جوال باي',
};

function formatMoney(n: number) {
  return `${Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })} ₪`;
}

function statusBadge(status: BackendOrder['status']) {
  switch (status) {
    case 'pending':
      return { text: 'قيد الانتظار', cls: 'bg-amber-50 text-amber-800 border-amber-200' };
    case 'preparing':
      return { text: 'قيد التحضير بالمطعم', cls: 'bg-orange-50 text-orange-800 border-orange-200' };
    case 'ready':
      return { text: 'جاهز بالمطعم', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' };
    case 'collecting':
      return {
        text: 'قيد التجميع',
        cls: 'bg-brand-primary-soft text-brand-primary border-brand-primary-border',
      };
    case 'collected':
      return { text: 'تم التجميع', cls: 'bg-sky-50 text-sky-800 border-sky-200' };
    case 'in_delivery':
      return {
        text: 'مع المندوب',
        cls: 'bg-brand-primary-soft text-brand-primary-hover border-brand-primary-border',
      };
    case 'delivered':
      return {
        text: 'تم التسليم',
        cls: 'bg-brand-trust-soft text-brand-trust border-brand-trust-border',
      };
    case 'cancelled':
    default:
      return { text: 'ملغى', cls: 'bg-stone-100 text-stone-600 border-stone-200' };
  }
}

export default function AdminOrdersPage() {
  const toast = useToast();
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] = useState<OrderStatusTab>('all');
  const [search, setSearch] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [sortOption, setSortOption] = useState<'newest' | 'oldest' | 'highest' | 'lowest'>('newest');
  const [page, setPage] = useState(1);
  const [confirmCancelGroupId, setConfirmCancelGroupId] = useState<string | null>(null);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);

  const sortParams = useMemo<{
    sortBy: 'createdAt' | 'totalAmount';
    sortOrder: 'asc' | 'desc';
  }>(() => {
    switch (sortOption) {
      case 'oldest':
        return { sortBy: 'createdAt', sortOrder: 'asc' };
      case 'highest':
        return { sortBy: 'totalAmount', sortOrder: 'desc' };
      case 'lowest':
        return { sortBy: 'totalAmount', sortOrder: 'asc' };
      case 'newest':
      default:
        return { sortBy: 'createdAt', sortOrder: 'desc' };
    }
  }, [sortOption]);

  const {
    data: ordersData,
    isLoading: isLoadingOrders,
    isError: isOrdersError,
    error: ordersError,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: [
      ...ADMIN_QUERY_KEYS.orders,
      page,
      statusFilter,
      search,
      startDate,
      endDate,
      sortParams.sortBy,
      sortParams.sortOrder,
    ],
    queryFn: async () => {
      const res = await adminService.getAdminOrders({
        page,
        limit: 50,
        status: statusFilter,
        search,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        sortBy: sortParams.sortBy,
        sortOrder: sortParams.sortOrder,
      });
      if (!res.success) {
        throw new Error(res.message || 'تعذر جلب الطلبات');
      }
      return res;
    },
    staleTime: 15_000,
    placeholderData: (prev) => prev,
  });

  const orders = useMemo(() => ordersData?.orders || [], [ordersData]);
  const summary = ordersData?.summary || {
    totalOrdersCount: 0,
    activeOrdersCount: 0,
    deliveredOrdersCount: 0,
    cancelledOrdersCount: 0,
    totalGrossSubtotal: 0,
    deliveredSubtotal: 0,
    totalDeliveryFees: 0,
    totalPlatformCommission: 0,
    realizedPlatformCommission: 0,
    deliveredDeliveryCommission: 0,
    jawwalCommissionAmount: 0,
    deliveredJawwalCommission: 0,
    netPlatformProfit: 0,
    walletOrdersCount: 0,
    walletTotalAmount: 0,
    jawwalOrdersCount: 0,
    jawwalTotalAmount: 0,
    totalStoreNetEarnings: 0,
    totalRefundedAmount: 0,
  };
  const statusCounts = ordersData?.statusCounts || {
    all: 0,
    pending: 0,
    preparing: 0,
    ready: 0,
    collecting: 0,
    collected: 0,
    in_delivery: 0,
    delivered: 0,
    cancelled: 0,
  };

  // Group sub-orders by orderGroupId cleanly
  const orderGroups = useMemo<AdminOrderGroupView[]>(() => {
    const map = new Map<string, BackendOrder[]>();
    for (const o of orders) {
      const gid = o.orderGroupId || o._id;
      const list = map.get(gid) || [];
      list.push(o);
      map.set(gid, list);
    }

    return Array.from(map.entries()).map(([groupId, groupOrders]) => {
      const first = groupOrders[0];
      const allDelivered = groupOrders.every((o) => o.status === 'delivered');
      const allCancelled = groupOrders.every((o) => o.status === 'cancelled');
      const allCollected =
        groupOrders.some((o) => o.status === 'collected') &&
        groupOrders.every((o) => o.status === 'collected' || o.status === 'cancelled');
      const hasPending = groupOrders.some((o) => o.status === 'pending');
      const hasPreparing = groupOrders.some((o) => o.status === 'preparing');
      const hasReady = groupOrders.some((o) => o.status === 'ready');
      const isRestaurant = groupOrders.some(
        (o) =>
          o.storeType === 'restaurant' ||
          (typeof o.storeId === 'object' && o.storeId?.storeType === 'restaurant')
      );

      let displayStatus: BackendOrder['status'] = first.status;
      if (allCancelled) displayStatus = 'cancelled';
      else if (allDelivered) displayStatus = 'delivered';
      else if (groupOrders.some((o) => o.status === 'in_delivery')) displayStatus = 'in_delivery';
      else if (hasReady) displayStatus = 'ready';
      else if (hasPreparing) displayStatus = 'preparing';
      else if (allCollected) displayStatus = 'collected';
      else if (groupOrders.some((o) => o.status === 'collecting')) displayStatus = 'collecting';
      else if (hasPending) displayStatus = 'pending';

      const subtotal =
        first.orderGroup?.subtotal ??
        groupOrders.reduce((s, o) => s + Number(o.subtotal || 0), 0);
      const deliveryFee = Number(first.orderGroup?.deliveryFee || 0);
      const totalAmount = Number(first.orderGroup?.totalAmount ?? subtotal + deliveryFee);
      const commissionAmount = groupOrders.reduce(
        (s, o) => s + Number(o.financialSnapshot?.commissionAmount || 0),
        0
      );
      const storeNetEarnings = groupOrders.reduce(
        (s, o) => s + Number(o.financialSnapshot?.storeNetEarnings || 0),
        0
      );
      const snapshotRefunded = groupOrders.reduce(
        (s, o) => s + Number(o.financialSnapshot?.refundedEligibleAmount || 0),
        0
      );
      const cancelledItemsRefunded = allCancelled
        ? groupOrders.reduce(
            (s, o) =>
              s +
              (Array.isArray(o.items)
                ? o.items.reduce(
                    (is, it) =>
                      is + Number(it.subtotal ?? Number(it.unitPrice || 0) * Number(it.quantity || 0)),
                    0
                  )
                : 0),
            0
          )
        : 0;
      const refundedAmount = first.orderGroup?.originalPaidAmount != null
        ? Math.max(0, first.orderGroup.originalPaidAmount - totalAmount)
        : snapshotRefunded > 0 ? snapshotRefunded : cancelledItemsRefunded;
      const activeGroupOrders = groupOrders.filter((o) => o.status !== 'cancelled');
      const hasCompletedLeg = activeGroupOrders.some((o) =>
        o.deliveryPlan?.legs?.some((l) => l.status === 'COMPLETED')
      );
      const itemsCount = groupOrders.reduce(
        (s, o) => s + (Array.isArray(o.items) ? o.items.length : 0),
        0
      );
      const regionLabel = [first.deliveryRegionName, first.deliveryCityName]
        .filter(Boolean)
        .filter((v, i, arr) => arr.indexOf(v) === i)
        .join(' · ');

      return {
        groupId,
        orders: groupOrders,
        isRestaurant,
        pendingOrderIds: isRestaurant
          ? groupOrders.filter((o) => o.status === 'ready').map((o) => o._id)
          : groupOrders.filter((o) => o.status === 'pending').map((o) => o._id),
        collectedOrderIds: groupOrders.filter((o) => o.status === 'collected').map((o) => o._id),
        customerName: first.userId?.name || 'عميل',
        phone: first.deliveryPhone || first.userId?.phoneNumber || '',
        address: first.deliveryAddress || '',
        regionLabel,
        stores: groupOrders.map((o) => o.storeId?.name).filter(Boolean),
        subtotal,
        deliveryFee,
        totalAmount,
        commissionAmount,
        storeNetEarnings,
        refundedAmount,
        paymentMethod: first.orderGroup?.paymentMethod,
        paymentStatus: first.orderGroup?.paymentStatus,
        itemsCount,
        status: displayStatus,
        canCancel:
          activeGroupOrders.length > 0 &&
          activeGroupOrders.every((o) =>
            isRestaurant
              ? ['pending', 'preparing', 'ready'].includes(o.status)
              : o.status === 'pending'
          ) &&
          !hasCompletedLeg,
        canAssignFinal: allCollected,
        createdAt: first.createdAt,
      };
    });
  }, [orders]);

  const activeSelectedGroup = useMemo(
    () => (selectedGroupId ? orderGroups.find((g) => g.groupId === selectedGroupId) || null : null),
    [orderGroups, selectedGroupId]
  );

  const invalidateOrderData = () => {
    void queryClient.invalidateQueries({ queryKey: ADMIN_QUERY_KEYS.orders });
    void queryClient.invalidateQueries({ queryKey: ['admin', 'overview'] });
    void queryClient.invalidateQueries({ queryKey: ['admin', 'wallet'] });
    void queryClient.invalidateQueries({ queryKey: ADMIN_QUERY_KEYS.stores });
  };

  const cancelOrderMutation = useMutation({
    mutationFn: (orderGroupId: string) => adminService.cancelOrderGroup(orderGroupId),
    onSuccess: (res) => {
      if (res.success) {
        toast.success('تم إلغاء الطلب وإرجاع المبلغ لمحفظة الزبون');
        setConfirmCancelGroupId(null);
        setSelectedGroupId(null);
        invalidateOrderData();
      } else {
        toast.error(res.message || 'تعذر إلغاء الطلب');
      }
    },
    onError: () => {
      toast.error('حدث خطأ أثناء إلغاء الطلب');
    },
  });

  const restaurantOrderMutation = useMutation({
    mutationFn: async ({
      orderId,
      action,
    }: {
      orderId: string;
      action: 'accept' | 'ready';
    }) => {
      const result =
        action === 'accept'
          ? await orderService.acceptRestaurantOrder(orderId)
          : await orderService.markRestaurantOrderReady(orderId);
      if (!result.success) {
        throw new Error(result.message || 'تعذر تحديث حالة طلب المطعم');
      }
      return { action };
    },
    onSuccess: ({ action }) => {
      toast.success(
        action === 'accept'
          ? 'تم قبول الطلب وبدء التحضير'
          : 'تم تحديد الطلب كجاهز'
      );
      invalidateOrderData();
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : 'تعذر تحديث حالة طلب المطعم');
    },
  });

  const hasActiveFilters = Boolean(
    statusFilter !== 'all' || search.trim() || startDate || endDate || sortOption !== 'newest'
  );

  const clearFilters = () => {
    setStatusFilter('all');
    setSearch('');
    setStartDate('');
    setEndDate('');
    setSortOption('newest');
    setPage(1);
  };

  return (
    <div className="space-y-5 font-almarai text-right pb-8">
      {/* 1. Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-xl sm:text-2xl font-extrabold text-brand-dark tracking-tight m-0">
            إدارة الطلبات والمالية
          </h1>
          <p className="text-xs sm:text-sm text-brand-muted m-0">
            استعراض الطلبات، العمولات ومستحقات المتاجر، والتفاصيل المالية الكاملة.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void refetch()}
            disabled={isFetching}
            className="h-9 px-3.5 rounded-xl border border-brand-border/80 bg-white hover:bg-brand-bg text-xs font-bold text-brand-dark cursor-pointer disabled:opacity-60 inline-flex items-center gap-1.5 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-brand-muted ${isFetching ? 'animate-spin' : ''}`} />
            <span>{isFetching ? 'تحديث...' : 'تحديث'}</span>
          </button>
          <Link
            href="/admin/delivery"
            className="h-9 px-4 rounded-xl bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-extrabold inline-flex items-center no-underline transition-colors shadow-2xs"
          >
            لوحة تشغيل التوصيل &larr;
          </Link>
        </div>
      </div>

      {/* 2. Financial & Order Summary */}
      <section className="space-y-3">
        <div className="bg-white rounded-2xl border border-brand-border/80 shadow-[0_1px_3px_rgba(23,23,42,0.03)] grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-brand-border/60 overflow-hidden">
          <div className="p-4 sm:p-5 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold text-brand-muted">
              <span>مبيعات الطلبات (غير الملغاة)</span>
              <ShoppingBag className="w-4 h-4 text-brand-primary" />
            </div>
            <div className="text-2xl font-extrabold text-brand-dark tabular-nums">
              {formatMoney(summary.totalGrossSubtotal)}
            </div>
            <div className="text-[11px] text-brand-muted tabular-nums">
              {summary.totalOrdersCount} طلب · {summary.deliveredOrdersCount} مكتمل · {summary.activeOrdersCount} نشط
            </div>
          </div>

          <div className="p-4 sm:p-5 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold text-brand-muted">
              <span>عمولة المنصة</span>
              <Banknote className="w-4 h-4 text-brand-trust" />
            </div>
            <div className="text-2xl font-extrabold text-brand-dark tabular-nums">
              {formatMoney(summary.totalPlatformCommission)}
            </div>
            <div className="text-[11px] text-brand-trust font-bold tabular-nums">
              محققة (مسلّمة): {formatMoney(summary.realizedPlatformCommission)}
            </div>
          </div>

          <div className="p-4 sm:p-5 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold text-brand-muted">
              <span>صافي المتاجر والتوصيل</span>
              <Store className="w-4 h-4 text-sky-600" />
            </div>
            <div className="text-2xl font-extrabold text-brand-dark tabular-nums">
              {formatMoney(summary.totalStoreNetEarnings)}
            </div>
            <div className="text-[11px] text-brand-muted tabular-nums">
              رسوم التوصيل: {formatMoney(summary.totalDeliveryFees)}
            </div>
          </div>

          <div className="p-4 sm:p-5 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold text-brand-muted">
              <span>المسلّم والملغى والمسترد</span>
              <CheckCircle2 className="w-4 h-4 text-amber-600" />
            </div>
            <div className="text-2xl font-extrabold text-brand-dark tabular-nums">
              {formatMoney(summary.deliveredSubtotal)}
            </div>
            <div className="text-[11px] text-brand-muted tabular-nums flex items-center gap-2">
              <span className="inline-flex items-center gap-1 text-rose-700 font-bold">
                <XCircle className="w-3 h-3 shrink-0" /> {summary.cancelledOrdersCount} ملغى
              </span>
              <span>· مسترد: {formatMoney(summary.totalRefundedAmount)}</span>
            </div>
          </div>
        </div>

        {/* 2b. Compact Net Profit & Payment Comparison Bar */}
        <div className="bg-white rounded-2xl border border-brand-border/80 shadow-[0_1px_3px_rgba(23,23,42,0.03)] grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x lg:divide-x-reverse divide-brand-border/60 overflow-hidden">
          <div className="lg:col-span-6 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <span className="text-xs font-extrabold text-brand-trust block">
                صافي أرباح المنصة (الناجحة فقط)
              </span>
              <span className="text-[11px] text-brand-muted tabular-nums">
                طلبات {formatMoney(summary.realizedPlatformCommission)} + توصيل{' '}
                {formatMoney(summary.deliveredDeliveryCommission ?? 0)} &minus; جوال باي{' '}
                {formatMoney(summary.deliveredJawwalCommission ?? 0)} &minus; حملات {formatMoney(summary.campaignCost ?? 0)}
              </span>
            </div>
            <strong className="text-xl font-extrabold text-brand-trust tabular-nums shrink-0">
              {formatMoney(summary.netPlatformProfit ?? 0)}
            </strong>
          </div>

          <div className="lg:col-span-3 p-4 flex items-center justify-between gap-2">
            <div>
              <span className="text-xs font-bold text-brand-muted block">الدفع بالمحفظة</span>
              <span className="text-[11px] text-brand-primary font-bold tabular-nums">
                {summary.walletOrdersCount ?? 0} مجموعة طلب
              </span>
            </div>
            <strong className="text-lg font-extrabold text-brand-dark tabular-nums">
              {formatMoney(summary.walletTotalAmount ?? 0)}
            </strong>
          </div>

          <div className="lg:col-span-3 p-4 flex items-center justify-between gap-2">
            <div>
              <span className="text-xs font-bold text-amber-800 block">الدفع بجوال باي</span>
              <span className="text-[11px] text-rose-700 font-bold tabular-nums">
                {summary.jawwalOrdersCount ?? 0} مجموعة · عمولة {formatMoney(summary.jawwalCommissionAmount ?? 0)}
              </span>
            </div>
            <strong className="text-lg font-extrabold text-brand-dark tabular-nums">
              {formatMoney(summary.jawwalTotalAmount ?? 0)}
            </strong>
          </div>
        </div>
      </section>

      {/* 3. Filters & Orders List Card */}
      <div className="bg-brand-card rounded-2xl border border-brand-border/80 shadow-[0_1px_3px_rgba(23,23,42,0.03)] overflow-hidden">
        {/* Status Tabs with live backend counts */}
        <div className="p-3.5 sm:p-4 border-b border-brand-border/60 space-y-3">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {STATUS_TABS.map((tab) => {
              const count = statusCounts[tab.id] ?? 0;
              const active = statusFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setStatusFilter(tab.id);
                    setPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer border transition-colors inline-flex items-center gap-1.5 ${
                    active
                      ? 'bg-brand-primary text-white border-brand-primary'
                      : 'bg-brand-bg text-brand-muted border-brand-border/70 hover:text-brand-dark'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold tabular-nums ${
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-white text-brand-muted border border-brand-border/60'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Search, Date Range & Sort */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-3.5 h-3.5 text-brand-muted absolute right-3 top-2.5 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="بحث برقم الطلب، المنتج، الزبون، الهاتف، المتجر..."
                className="w-full h-9 pr-8 pl-3 rounded-xl border border-brand-border bg-brand-bg text-xs text-brand-dark focus:bg-white focus:border-brand-primary focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-[11px] font-bold text-brand-muted">من:</span>
              <input
                type="date"
                aria-label="من تاريخ"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setPage(1);
                }}
                className="h-9 px-2.5 rounded-xl border border-brand-border bg-brand-bg text-xs text-brand-dark"
              />
              <span className="text-[11px] font-bold text-brand-muted">إلى:</span>
              <input
                type="date"
                aria-label="إلى تاريخ"
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setPage(1);
                }}
                className="h-9 px-2.5 rounded-xl border border-brand-border bg-brand-bg text-xs text-brand-dark"
              />
            </div>

            <select
              aria-label="ترتيب الطلبات"
              value={sortOption}
              onChange={(e) => {
                setSortOption(e.target.value as 'newest' | 'oldest' | 'highest' | 'lowest');
                setPage(1);
              }}
              className="h-9 px-3 rounded-xl border border-brand-border bg-brand-bg text-xs font-bold text-brand-dark cursor-pointer"
            >
              <option value="newest">الأحدث أولاً</option>
              <option value="oldest">الأقدم أولاً</option>
              <option value="highest">الأعلى قيمة</option>
              <option value="lowest">الأقل قيمة</option>
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="h-9 px-3 rounded-xl border border-brand-border text-xs font-bold text-brand-muted hover:text-brand-dark hover:bg-brand-bg cursor-pointer"
              >
                مسح الفلاتر
              </button>
            )}
          </div>
        </div>

        {/* Orders List */}
        {isOrdersError ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-xs font-bold text-rose-700 m-0">
              {ordersError instanceof Error ? ordersError.message : 'تعذر تحميل الطلبات'}
            </p>
            <button
              type="button"
              onClick={() => void refetch()}
              className="h-9 px-4 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer"
            >
              إعادة المحاولة
            </button>
          </div>
        ) : isLoadingOrders && !ordersData ? (
          <BrandLoader label="جارٍ تحميل الطلبات..." />
        ) : orderGroups.length === 0 ? (
          <div className="py-16 text-center text-xs text-brand-muted space-y-2">
            <Package className="w-7 h-7 mx-auto text-brand-muted" aria-hidden="true" />
            <p className="m-0 font-bold">لا توجد طلبات مطابقة حالياً</p>
          </div>
        ) : (
          <>
            {/* Desktop Clean Executive Table */}
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-right text-xs border-collapse">
                <thead className="bg-brand-bg/75 border-b border-brand-border text-brand-muted font-bold select-none">
                  <tr>
                    <th className="py-3.5 px-4 whitespace-nowrap">الطلب</th>
                    <th className="py-3.5 px-4">العميل والعنوان</th>
                    <th className="py-3.5 px-4">المتاجر والأصناف</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">المبالغ</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">العمولة وصافي المتاجر</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">الحالة</th>
                    <th className="py-3.5 px-4 text-center whitespace-nowrap">الإجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-brand-border/50">
                  {orderGroups.map((group) => {
                    const badge = statusBadge(group.status);
                    const isConfirmCancel = confirmCancelGroupId === group.groupId;
                    const orderNums = group.orders
                      .map((o) => o.orderNumber)
                      .filter(Boolean)
                      .join(' · ');

                    return (
                      <tr key={group.groupId} className="hover:bg-brand-bg/40 transition-colors align-top">
                        {/* 1. Order ID & Date */}
                        <td className="py-3.5 px-4 whitespace-nowrap space-y-1">
                          <div className="font-mono text-xs font-extrabold text-brand-dark" dir="ltr">
                            #{group.groupId.slice(-8).toUpperCase()}
                          </div>
                          {orderNums && (
                            <div className="text-[11px] font-mono text-brand-primary font-bold">
                              {orderNums}
                            </div>
                          )}
                          <div className="text-[11px] text-brand-muted tabular-nums">
                            {new Date(group.createdAt).toLocaleString('ar-EG', {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </div>
                          <OrderTimingBadge
                            timing={group.orders[0]?.orderGroup}
                            dispatch={group.orders[0]?.status === 'ready'}
                          />
                        </td>

                        {/* 2. Customer & Destination */}
                        <td className="py-3.5 px-4 min-w-[200px] max-w-[260px] space-y-1">
                          <div className="font-extrabold text-brand-dark text-xs">
                            {group.customerName}
                          </div>
                          {group.phone && (
                            <div className="text-[11px] font-mono text-brand-muted" dir="ltr">
                              {group.phone}
                            </div>
                          )}
                          {(group.regionLabel || group.address) && (
                            <div className="text-[11px] text-brand-muted flex items-start gap-1">
                              <MapPin className="w-3 h-3 shrink-0 mt-0.5 text-brand-subtle" aria-hidden="true" />
                              <span className="line-clamp-2">
                                {[group.regionLabel, group.address].filter(Boolean).join(' — ')}
                              </span>
                            </div>
                          )}
                        </td>

                        {/* 3. Stores & Items */}
                        <td className="py-3.5 px-4 min-w-[160px] max-w-[220px] space-y-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-bold text-brand-dark">
                              {group.orders.length} متجر · {group.itemsCount} صنف
                            </span>
                            {group.isRestaurant && (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                                مطعم
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-brand-muted line-clamp-2">
                            {group.stores.join('، ')}
                          </div>
                        </td>

                        {/* 4. Gross & Delivery */}
                        <td className="py-3.5 px-4 whitespace-nowrap tabular-nums space-y-0.5">
                          <div className="text-sm font-extrabold text-brand-primary">
                            {formatMoney(group.totalAmount)}
                          </div>
                          <div className="text-[11px] text-brand-muted">
                            منتجات: {formatMoney(group.subtotal)}
                          </div>
                          <div className="text-[11px] text-brand-muted">
                            توصيل: {formatMoney(group.deliveryFee)}
                          </div>
                        </td>

                        {/* 5. Commission & Store Net */}
                        <td className="py-3.5 px-4 whitespace-nowrap tabular-nums space-y-0.5">
                          <div className="text-xs font-extrabold text-brand-trust">
                            صافي المتاجر: {formatMoney(group.storeNetEarnings)}
                          </div>
                          <div className="text-[11px] text-brand-muted">
                            العمولة: {formatMoney(group.commissionAmount)}
                          </div>
                          {group.paymentMethod && (
                            <div className="text-[11px] text-brand-muted">
                              {PAYMENT_METHOD_LABELS[group.paymentMethod] || group.paymentMethod}
                            </div>
                          )}
                        </td>

                        {/* 6. Status */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span
                            className={`inline-block text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${badge.cls}`}
                          >
                            {badge.text}
                          </span>
                        </td>

                        {/* 7. Actions */}
                        <td className="py-3.5 px-4 whitespace-nowrap text-center">
                          <div className="flex items-center justify-center gap-1.5 flex-wrap">
                            <button
                              type="button"
                              onClick={() => setSelectedGroupId(group.groupId)}
                              className="h-8 px-2.5 rounded-lg border border-brand-border bg-white hover:bg-brand-bg text-brand-dark text-[11px] font-bold cursor-pointer transition-colors"
                            >
                              التفاصيل
                            </button>

                            <DispatchLink
                              group={group}
                              className="h-8 px-2.5 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white text-[11px] font-bold inline-flex items-center no-underline transition-colors"
                            >
                              إسناد
                            </DispatchLink>

                            {group.canCancel &&
                              (isConfirmCancel ? (
                                <div className="inline-flex items-center gap-1 bg-rose-50 border border-rose-200 px-1.5 py-0.5 rounded-lg">
                                  <button
                                    type="button"
                                    disabled={cancelOrderMutation.isPending}
                                    onClick={() => cancelOrderMutation.mutate(group.groupId)}
                                    className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold cursor-pointer"
                                  >
                                    تأكيد
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmCancelGroupId(null)}
                                    className="px-1.5 py-0.5 rounded bg-white border border-brand-border text-[10px] font-bold text-brand-dark cursor-pointer"
                                  >
                                    تراجع
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmCancelGroupId(group.groupId)}
                                  className="h-8 px-2.5 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 text-[11px] font-bold cursor-pointer transition-colors"
                                >
                                  إلغاء
                                </button>
                              ))}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Clean Cards */}
            <div className="lg:hidden divide-y divide-brand-border/60">
              {orderGroups.map((group) => {
                const badge = statusBadge(group.status);
                const isConfirmCancel = confirmCancelGroupId === group.groupId;
                const orderNums = group.orders
                  .map((o) => o.orderNumber)
                  .filter(Boolean)
                  .join(' · ');

                return (
                  <div key={group.groupId} className="p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-extrabold text-brand-dark" dir="ltr">
                          #{group.groupId.slice(-8).toUpperCase()}
                        </span>
                        {orderNums && (
                          <span className="text-[11px] font-mono text-brand-primary font-bold">
                            {orderNums}
                          </span>
                        )}
                      </div>
                      <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${badge.cls}`}>
                        {badge.text}
                      </span>
                    </div>

                    <div className="text-xs space-y-0.5">
                      <div className="font-bold text-brand-dark flex items-center gap-2">
                        <span>{group.customerName}</span>
                        {group.phone && (
                          <span className="text-brand-muted font-mono font-normal" dir="ltr">
                            {group.phone}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-brand-muted">
                        {group.stores.join('، ')} · {group.itemsCount} صنف
                        {group.paymentMethod ? ` · ${PAYMENT_METHOD_LABELS[group.paymentMethod] || group.paymentMethod}` : ''}
                      </div>
                      {(group.regionLabel || group.address) && (
                        <div className="text-[11px] text-brand-muted">
                          {[group.regionLabel, group.address].filter(Boolean).join(' — ')}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] tabular-nums pt-1 border-t border-brand-border/40">
                      <span>منتجات: <strong>{formatMoney(group.subtotal)}</strong></span>
                      <span>توصيل: <strong>{formatMoney(group.deliveryFee)}</strong></span>
                      <span className="text-brand-primary font-bold">إجمالي: {formatMoney(group.totalAmount)}</span>
                      <span>عمولة: <strong>{formatMoney(group.commissionAmount)}</strong></span>
                      <span className="text-brand-trust font-bold">صافي المتاجر: {formatMoney(group.storeNetEarnings)}</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setSelectedGroupId(group.groupId)}
                        className="h-8 px-3 rounded-lg border border-brand-border bg-white text-brand-dark text-xs font-bold cursor-pointer"
                      >
                        التفاصيل المالية والطلبات
                      </button>
                      <DispatchLink
                        group={group}
                        className="h-8 px-3 rounded-lg bg-brand-primary text-white text-xs font-bold inline-flex items-center no-underline"
                      >
                        إسناد للتوصيل
                      </DispatchLink>
                      {group.canCancel &&
                        (isConfirmCancel ? (
                          <div className="inline-flex items-center gap-1 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-lg">
                            <button
                              type="button"
                              disabled={cancelOrderMutation.isPending}
                              onClick={() => cancelOrderMutation.mutate(group.groupId)}
                              className="px-2 py-0.5 rounded bg-rose-600 text-white text-[11px] font-bold"
                            >
                              تأكيد الإلغاء
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmCancelGroupId(null)}
                              className="px-2 py-0.5 rounded bg-white border border-brand-border text-[11px] font-bold"
                            >
                              تراجع
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmCancelGroupId(group.groupId)}
                            className="h-8 px-3 rounded-lg border border-rose-200 text-rose-700 text-xs font-bold"
                          >
                            إلغاء الطلب
                          </button>
                        ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}

        <AdminPaginationBar
          page={ordersData?.pagination?.page || page}
          totalPages={ordersData?.pagination?.totalPages || 1}
          total={ordersData?.pagination?.totalOrders ?? orders.length}
          onPageChange={setPage}
          isLoading={isFetching}
        />
      </div>

      {/* Details Drawer */}
      <AdminOrderDetailsDrawer
        key={activeSelectedGroup?.groupId || 'closed'}
        group={activeSelectedGroup}
        isCancelling={cancelOrderMutation.isPending}
        isUpdatingRestaurantOrder={restaurantOrderMutation.isPending}
        updatingRestaurantOrderAction={restaurantOrderMutation.variables?.action}
        updatingRestaurantOrderId={restaurantOrderMutation.variables?.orderId}
        onClose={() => setSelectedGroupId(null)}
        onCancelGroup={(groupId) => cancelOrderMutation.mutate(groupId)}
        onAcceptRestaurantOrder={(orderId) =>
          restaurantOrderMutation.mutate({ orderId, action: 'accept' })
        }
        onMarkRestaurantOrderReady={(orderId) =>
          restaurantOrderMutation.mutate({ orderId, action: 'ready' })
        }
      />
    </div>
  );
}

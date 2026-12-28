'use client';

import { OrderTimingBadge } from '@/features/orders/components/OrderTimingBadge';
import { OfflineUnavailable } from '@/features/pwa/OfflineUnavailable';

import { productImageUrl } from '@/shared/lib/productImages';
import { formatOrderVariant } from '@/shared/lib/variantDisplay';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import { useOfflineData } from '@/features/pwa/OfflineContext';
import { saveOrders } from '@/features/pwa/offlinePages';
import { orderService, resolveParcelTotals } from '@/features/orders/services/order.service';
import { CUSTOMER_ORDERS_KEYS } from '@/features/orders/hooks/useActiveOrdersIndicator';
import { walletService } from '@/features/wallet/services/wallet.service';
import { generateIdempotencyKey } from '@/shared/lib/coreApi';
import { MessageCircle } from 'lucide-react';
import type { BackendOrder, OrderDetail, OrderItem } from '@/features/orders/types/order.types';
import { OrderDetailsDrawer } from '@/features/orders/components/OrderDetailsDrawer';
import { RETURN_QUERY_KEYS, returnRequestService } from '@/features/returns/services/returnRequest.service';
import {
  buildReturnWhatsAppMessage,
  getRefId,
  getReturnEligibility,
} from '@/features/returns/utils/returnCalculations';
import { getAdminPhoneHref, getAdminWhatsAppHref } from '@/shared/config/contact';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Badge } from '@/components/ui/badge';
import { Breadcrumbs } from '@/components/ui/Breadcrumbs';
import { Button } from '@/components/ui/button';
import {
  IconAlertTriangle,
  IconCheck,
  IconChevronLeft,
  IconMapPin,
  IconPackage,
  IconSearch,
  IconShoppingBag,
  IconUser,
  IconX,
} from '@/components/ui/icons';
import { SITE_BRAND } from '@/config/siteConfig';

interface UnifiedStoreGroup {
  storeId: string;
  storeName: string;
  storeLogo?: string | null;
  storeType?: 'general' | 'restaurant';
  items: Array<{
    id: string;
    productId: string;
    variantId: string;
    title: string;
    image: string;
    price: number;
    quantity: number;
    status: 'active' | 'inActive';
    variantDetails?: string;
    cancellationReason?: string | null;
  }>;
}

interface UnifiedParcel {
  orderGroupId: string;
  date: string;
  filterBucket: 'pending' | 'delivered' | 'cancelled';
  backendStage: BackendOrder['status'];
  stageIndex: number;
  canCancel: boolean;
  statusText: string;
  subtotal: number;
  discount?: number;
  deliveryFee: number;
  total: number;
  deliveryAddress: string;
  deliveryPhone: string;
  stores: UnifiedStoreGroup[];
  allThumbnails: string[];
  totalItemsCount: number;
  cancelledItemsCount: number;
  subOrders: BackendOrder[];
}

const formatPrice = (val: number) => {
  return Number.isInteger(val) ? `${val} ₪` : `${val.toFixed(2)} ₪`;
};

const PROGRESS_STAGES = [
  { key: 'confirmed', label: 'تم التأكيد' },
  { key: 'assembly', label: 'تجميع الشحنة' },
  { key: 'courier', label: 'مع المندوب' },
  { key: 'delivered', label: 'تم التسليم' },
] as const;

const RESTAURANT_PROGRESS_STAGES = [
  { key: 'confirmed', label: 'تم التأكيد' },
  { key: 'assembly', label: 'التحضير بالمطعم' },
  { key: 'courier', label: 'مع المندوب' },
  { key: 'delivered', label: 'تم التسليم' },
] as const;

function isRestaurantSubOrders(subOrders: BackendOrder[]): boolean {
  return subOrders.some(
    (o) => o.storeType === 'restaurant' || o.storeId?.storeType === 'restaurant'
  );
}

function isInHubTransferTransit(activeOrders: BackendOrder[]): boolean {
  const inDeliveryOrders = activeOrders.filter((o) => o.status === 'in_delivery');
  if (inDeliveryOrders.length === 0) return false;
  const hasCustomerBoundInProgress = inDeliveryOrders.some((o) => {
    const legs = o.deliveryPlan?.legs;
    if (!Array.isArray(legs) || legs.length === 0) return true;
    return legs.some(
      (leg) =>
        leg.status === 'IN_PROGRESS' &&
        (leg.type === 'LOCAL_DELIVERY' ||
          leg.type === 'RESTAURANT_DIRECT' ||
          leg.type === 'FINAL_DELIVERY')
    );
  });
  return !hasCustomerBoundInProgress;
}

function resolveParcelStage(subOrders: BackendOrder[]): {
  filterBucket: 'pending' | 'delivered' | 'cancelled';
  backendStage: BackendOrder['status'];
  stageIndex: number;
  canCancel: boolean;
  statusText: string;
} {
  const isRestaurant = isRestaurantSubOrders(subOrders);
  const activeOrders = subOrders.filter((o) => o.status !== 'cancelled');
  const hasCancelledSubOrder = activeOrders.length < subOrders.length;

  if (activeOrders.length === 0) {
    return {
      filterBucket: 'cancelled',
      backendStage: 'cancelled',
      stageIndex: -1,
      canCancel: false,
      statusText: 'ملغي · أُعيد المبلغ بالكامل إلى المحفظة',
    };
  }
  if (activeOrders.every((o) => o.status === 'delivered')) {
    return {
      filterBucket: 'delivered',
      backendStage: 'delivered',
      stageIndex: 3,
      canCancel: false,
      statusText: hasCancelledSubOrder
        ? 'تم تسليم الأصناف المتبقية بنجاح'
        : 'تم التسليم بنجاح',
    };
  }
  if (activeOrders.some((o) => o.status === 'in_delivery')) {
    if (isInHubTransferTransit(activeOrders)) {
      return {
        filterBucket: 'pending',
        backendStage: 'collecting',
        stageIndex: 1,
        canCancel: false,
        statusText: 'يجري نقل الشحنة بين مراكز التوزيع تمهيداً للتوصيل النهائي',
      };
    }
    return {
      filterBucket: 'pending',
      backendStage: 'in_delivery',
      stageIndex: 2,
      canCancel: false,
      statusText: isRestaurant
        ? 'الطلب مع المندوب في طريقه إليك مباشرة من المطعم'
        : 'الشحنة مع المندوب في الطريق إليك',
    };
  }
  if (activeOrders.some((o) => o.status === 'ready')) {
    return {
      filterBucket: 'pending',
      backendStage: 'ready',
      stageIndex: 1,
      canCancel: false,
      statusText: 'طلبك جاهز في المطعم وبانتظار استلام المندوب',
    };
  }
  if (activeOrders.some((o) => o.status === 'preparing')) {
    return {
      filterBucket: 'pending',
      backendStage: 'preparing',
      stageIndex: 1,
      canCancel: false,
      statusText: 'المطعم يقوم بتحضير وجبتك الآن',
    };
  }
  if (activeOrders.some((o) => o.status === 'collecting' || o.status === 'collected')) {
    return {
      filterBucket: 'pending',
      backendStage: activeOrders.some((o) => o.status === 'collected') ? 'collected' : 'collecting',
      stageIndex: 1,
      canCancel: false,
      statusText: 'يجري تجميع وفحص الأصناف في مركز التجهيز',
    };
  }
  return {
    filterBucket: 'pending',
    backendStage: 'pending',
    stageIndex: 0,
    canCancel: activeOrders.length > 0 && activeOrders.every((o) => o.status === 'pending'),
    statusText: hasCancelledSubOrder
      ? 'تم إلغاء جزء من الطلب · الأصناف المتبقية قيد التجهيز'
      : isRestaurant
        ? 'تم إرسال الطلب للمطعم وبانتظار القبول والبدء بالتحضير'
        : 'تم تأكيد الطلب وجارٍ تجهيزه من المتاجر',
  };
}

export default function OrdersPage() {
  const queryClient = useQueryClient();
  const { user, isAuthenticated, isLoading: authLoading, updateUser } = useAuth();
  const offline = useOfflineData();
  const cancelIdempRef = useRef<{ groupId: string; key: string } | null>(null);
  const [activeTab, setActiveTab] = useState<'all' | 'pending' | 'delivered' | 'cancelled'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [backendOrders, setBackendOrders] = useState<BackendOrder[]>(offline?.orders ?? []);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [hasMoreOrders, setHasMoreOrders] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<OrderDetail | null>(null);
  const [nowMs] = useState(() => Date.now());

  const { data: returnSettings } = useQuery({
    queryKey: RETURN_QUERY_KEYS.settings,
    queryFn: () => returnRequestService.getSettings(),
    staleTime: 60_000,
    enabled: !offline,
  });

  const { data: myReturnsData } = useQuery({
    queryKey: RETURN_QUERY_KEYS.my,
    queryFn: () => returnRequestService.getMyReturnRequests({ limit: 100 }),
    staleTime: 20_000,
    enabled: Boolean(!offline && isAuthenticated),
  });

  const myReturns = useMemo(() => myReturnsData?.requests || [], [myReturnsData]);

  const [confirmCancelGroupId, setConfirmCancelGroupId] = useState<string | null>(null);
  const [isCancelling, setIsCancelling] = useState(false);
  const [cancelFeedback, setCancelFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    if (offline || authLoading || !isAuthenticated) return;

    let active = true;
    orderService
      .getCustomerOrders({ page: 1, limit: 100 })
      .then((res) => {
        if (!active) return;
        setBackendOrders(res.success && res.data && Array.isArray(res.data.orders) ? res.data.orders : []);
        setLoadedFor(res.success && Array.isArray(res.data?.orders) ? user?.id ?? null : null);
        setCurrentPage(1);
        setHasMoreOrders(Boolean(res.success && res.data?.pagination?.hasNextPage));
      })
      .catch(() => {
        if (active) { setBackendOrders([]); setLoadedFor(null); setHasMoreOrders(false); }
      })
      .finally(() => {
        if (active) setHasLoaded(true);
      });

    return () => {
      active = false;
    };
  }, [authLoading, isAuthenticated, user?.id, user?.role, offline]);

  const handleLoadMoreOrders = async () => {
    if (isLoadingMore || !hasMoreOrders) return;
    setIsLoadingMore(true);
    try {
      const nextPage = currentPage + 1;
      const res = await orderService.getCustomerOrders({ page: nextPage, limit: 100 });
      if (res.success && res.data && Array.isArray(res.data.orders)) {
        const nextOrders = res.data.orders;
        setBackendOrders((prev) => {
          const seen = new Set(prev.map((o) => o._id));
          return [...prev, ...nextOrders.filter((o) => !seen.has(o._id))];
        });
        setCurrentPage(nextPage);
        setHasMoreOrders(Boolean(res.data.pagination?.hasNextPage));
      }
    } finally {
      setIsLoadingMore(false);
    }
  };

  useEffect(() => {
    if (!offline && !authLoading && user?.role === 'customer' && loadedFor === user.id) {
      saveOrders(user.id, backendOrders);
    }
  }, [backendOrders, loadedFor, offline, authLoading, user?.role, user?.id]);

  const isLoadingOrders = !offline && (authLoading || (isAuthenticated && !hasLoaded));

  const parcels = useMemo<UnifiedParcel[]>(() => {
    const safeOrders = Array.isArray(backendOrders) ? backendOrders : [];
    const map = new Map<
      string,
      {
        orderGroupId: string;
        createdAt: string;
        subtotal: number;
        deliveryAddress: string;
        deliveryPhone: string;
        storesMap: Map<string, UnifiedStoreGroup>;
        subOrders: BackendOrder[];
      }
    >();

    for (const order of safeOrders) {
      const groupId = order.orderGroupId || order._id;
      if (!map.has(groupId)) {
        map.set(groupId, {
          orderGroupId: groupId,
          createdAt: order.createdAt,
          subtotal: 0,
          deliveryAddress: order.deliveryAddress,
          deliveryPhone: order.deliveryPhone || '',
          storesMap: new Map(),
          subOrders: [],
        });
      }

      const parcelEntry = map.get(groupId)!;
      parcelEntry.subOrders.push(order);
      parcelEntry.subtotal += order.subtotal;

      const storeId = typeof order.storeId === 'object' ? order.storeId._id : String(order.storeId);
      const storeName = typeof order.storeId === 'object' ? order.storeId.name : 'متجر مشارك';
      const storeLogo = typeof order.storeId === 'object' ? order.storeId.logo : null;
      const storeType =
        order.storeType ||
        (typeof order.storeId === 'object' ? order.storeId.storeType : undefined);

      if (!parcelEntry.storesMap.has(storeId)) {
        parcelEntry.storesMap.set(storeId, {
          storeId,
          storeName,
          storeLogo,
          storeType,
          items: [],
        });
      }

      const storeGroup = parcelEntry.storesMap.get(storeId)!;
      for (const item of order.items) {
        storeGroup.items.push({
          id: `${order._id}-${String(item.variantId || item.productId)}`,
          productId: String(item.productId),
          variantId: String(item.variantId),
          title: item.productTitle,
          image: item.image || '/placeholder_product.svg',
          price: item.unitPrice,
          quantity: item.quantity,
          status: item.status,
          variantDetails: item.variantDetails,
          cancellationReason: item.cancellationReason ?? null,
        });
      }
    }

    const list: UnifiedParcel[] = [];
    for (const entry of map.values()) {
      const stageMeta = resolveParcelStage(entry.subOrders);
      const stores = Array.from(entry.storesMap.values());
      const allThumbnails: string[] = [];
      let activeItemsCount = 0;
      let cancelledItemsCount = 0;

      for (const store of stores) {
        for (const item of store.items) {
          if (item.status === 'inActive') {
            cancelledItemsCount += item.quantity;
          } else {
            activeItemsCount += item.quantity;
          }
          if (item.image && !allThumbnails.includes(item.image)) {
            allThumbnails.push(item.image);
          }
        }
      }
      const totalItemsCount =
        stageMeta.filterBucket === 'cancelled'
          ? activeItemsCount + cancelledItemsCount
          : activeItemsCount;

      const { subtotal: resolvedSubtotal, deliveryFee, discount, total } = resolveParcelTotals(
        entry.subOrders,
        0
      );

      const dateObj = new Date(entry.createdAt);
      const dateStr = !isNaN(dateObj.getTime())
        ? dateObj.toLocaleDateString('ar-EG', {
            day: 'numeric',
            month: 'long',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          })
        : 'طلب حديث';

      list.push({
        orderGroupId: entry.orderGroupId,
        date: dateStr,
        ...stageMeta,
        subtotal: resolvedSubtotal,
        discount,
        deliveryFee,
        total,
        deliveryAddress: entry.deliveryAddress,
        deliveryPhone: entry.deliveryPhone,
        stores,
        allThumbnails,
        totalItemsCount,
        cancelledItemsCount,
        subOrders: entry.subOrders,
      });
    }

    return list;
  }, [backendOrders]);

  const filteredParcels = useMemo(() => {
    const byTab =
      activeTab === 'all' ? parcels : parcels.filter((p) => p.filterBucket === activeTab);
    const cleanedQuery = searchQuery.replace(/^#/, '').trim().toLowerCase();
    if (!cleanedQuery) return byTab;

    return byTab.filter((p) => {
      const shortCode = p.orderGroupId.slice(-8).toLowerCase();
      if (
        shortCode.includes(cleanedQuery) ||
        p.orderGroupId.toLowerCase().includes(cleanedQuery) ||
        p.subOrders.some((o) => String(o._id).toLowerCase().includes(cleanedQuery))
      ) {
        return true;
      }

      return p.stores.some(
        (store) =>
          store.storeName.toLowerCase().includes(cleanedQuery) ||
          store.items.some((item) => item.title.toLowerCase().includes(cleanedQuery))
      );
    });
  }, [parcels, activeTab, searchQuery]);

  const openDrawerForParcel = (parcel: UnifiedParcel) => {
    const flatItems: OrderItem[] = [];
    for (const store of parcel.stores) {
      for (const it of store.items) {
        flatItems.push({
          id: it.id,
          productId: it.productId,
          storeId: store.storeId,
          storeType: store.storeType,
          title: it.title,
          storeName: store.storeName,
          price: it.price,
          quantity: it.quantity,
          image: it.image,
          variant: formatOrderVariant(it.variantDetails, store.storeType),
          variantId: it.variantId,
          status: it.status,
          cancellationReason: it.cancellationReason ?? null,
        });
      }
    }

    const isDelivered = parcel.filterBucket === 'delivered';
    const idx = parcel.stageIndex;

    const isRestaurant = isRestaurantSubOrders(parcel.subOrders);
    const groupPaymentMethod = parcel.subOrders.find((o) => o.orderGroup?.paymentMethod)?.orderGroup?.paymentMethod || 'wallet';
    const groupPaymentStatus = parcel.subOrders.find((o) => o.orderGroup?.paymentStatus)?.orderGroup?.paymentStatus || parcel.subOrders[0]?.paymentStatus || 'paid';
    const paymentMethodLabel = groupPaymentMethod === 'jawwalpay'
      ? 'جوال باي (Jawwal Pay)'
      : `محفظة ${SITE_BRAND.name}`;
    const paymentTimelineDesc = groupPaymentMethod === 'jawwalpay'
      ? (groupPaymentStatus === 'pending'
          ? 'بانتظار تأكيد الدفع عبر جوال باي'
          : groupPaymentStatus === 'cancelled'
          ? 'تم إلغاء عملية الدفع عبر جوال باي'
          : 'تم السداد عبر جوال باي')
      : `تم السداد من رصيد محفظة ${SITE_BRAND.name}`;
    const detail: OrderDetail = {
      id: parcel.orderGroupId,
      orderGroupId: parcel.orderGroupId,
      date: parcel.date,
      status: parcel.filterBucket,
      storeType: isRestaurant ? 'restaurant' : 'general',
      statusText: parcel.statusText,
      itemsCount: parcel.totalItemsCount,
      vendorNames: parcel.stores.map((s) => s.storeName),
      subtotal: parcel.subtotal,
      discount: parcel.discount,
      deliveryFee: parcel.deliveryFee,
      total: parcel.total,
      paymentMethod: paymentMethodLabel,
      destination: {
        town: parcel.subOrders[0]?.deliveryAddressDetails?.city || '',
        area: parcel.subOrders[0]?.deliveryAddressDetails?.region || '',
        detailedAddress: parcel.deliveryAddress,
        recipientName: parcel.subOrders[0]?.deliveryRecipientName || user?.name || 'عميلنا الكريم',
        phone: parcel.deliveryPhone,
      },
      items: flatItems,
      timeline: [
        {
          status: 'placed',
          title: 'تم تأكيد وحجز الطلب',
          description: paymentTimelineDesc,
          isCompleted: idx >= 0 || isDelivered,
          isCurrent: idx === 0,
        },
        {
          status: 'assembled',
          title: isRestaurant ? 'التحضير في المطعم' : 'تجميع الشحنة',
          description: isRestaurant
            ? 'تحضير الوجبات وتجهيزها لاستلام المندوب'
            : 'استلام وتغليف الأصناف من المتاجر',
          isCompleted: idx > 1 || isDelivered,
          isCurrent: idx === 1,
        },
        {
          status: 'out_for_delivery',
          title: 'مع المندوب الميداني',
          description: `انطلاق مندوب ${SITE_BRAND.name} إلى العنوان المحدد`,
          isCompleted: idx > 2 || isDelivered,
          isCurrent: idx === 2,
        },
        {
          status: 'delivered',
          title: 'تم التسليم',
          description: 'استلام الطلب من المندوب',
          isCompleted: isDelivered,
          isCurrent: isDelivered,
        },
      ],
      subOrders: parcel.subOrders,
    };

    setSelectedOrder(detail);
  };

  const handleConfirmCancel = async () => {
    if (!confirmCancelGroupId) return;
    setIsCancelling(true);
    setCancelFeedback(null);

    const parcelToCancel = parcels.find((p) => p.orderGroupId === confirmCancelGroupId);

    if (cancelIdempRef.current?.groupId !== confirmCancelGroupId) {
      cancelIdempRef.current = { groupId: confirmCancelGroupId, key: generateIdempotencyKey() };
    }

    try {
      const res = await orderService.cancelOrder(confirmCancelGroupId, cancelIdempRef.current.key);
      if (res.success) {
        cancelIdempRef.current = null;
        setBackendOrders((prev) =>
          (Array.isArray(prev) ? prev : []).map((o) =>
            o.orderGroupId === confirmCancelGroupId || o._id === confirmCancelGroupId
              ? {
                  ...o,
                  status: 'cancelled',
                  paymentStatus: 'refunded',
                  orderGroup: o.orderGroup
                    ? { ...o.orderGroup, status: 'cancelled', paymentStatus: 'refunded', subtotal: 0, deliveryFee: 0, totalAmount: 0 }
                    : o.orderGroup,
                }
              : o
          )
        );

        queryClient.invalidateQueries({ queryKey: ['user', 'wallet'] });
        queryClient.invalidateQueries({ queryKey: CUSTOMER_ORDERS_KEYS.activeCount });
        try {
          const walletRes = await walletService.getWallet();
          if (walletRes.success && walletRes.data && user) {
            const refreshedBalance =
              (walletRes.data.withdrawableBalance || 0) + (walletRes.data.storeCreditBalance || 0) ||
              walletRes.data.balance ||
              0;
            updateUser({ walletBalance: refreshedBalance });
          }
        } catch {
          // wallet query invalidation already triggered above
        }

        setCancelFeedback({
          type: 'success',
          message: `تم إلغاء الطلب بنجاح وأُعيد مبلغ (${formatPrice(parcelToCancel?.total || 0)}) إلى محفظتك.`,
        });
        setConfirmCancelGroupId(null);
      } else {
        setCancelFeedback({
          type: 'error',
          message: res.message || 'تعذر إلغاء الطلب، يرجى المحاولة لاحقاً',
        });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'حدث خطأ أثناء إلغاء الطلب';
      setCancelFeedback({ type: 'error', message: msg });
    } finally {
      setIsCancelling(false);
    }
  };

  return (
    <div className="min-h-[75vh] bg-[var(--brand-bg)] text-[var(--brand-dark)]">
      <div className="w-full max-w-[var(--container-max)] mx-auto px-3.5 min-[801px]:px-6 pt-5 md:pt-8 pb-24 space-y-5">
        <Breadcrumbs items={[{ label: 'الرئيسية', href: '/' }, { label: 'حسابي', href: '/account' }, { label: 'طلباتي' }]} />
        {cancelFeedback && (
          <div
            role="status"
            className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 text-[13px] font-bold ${
              cancelFeedback.type === 'success'
                ? 'bg-[var(--brand-trust-soft)] border-[var(--brand-trust-border)] text-[var(--brand-trust-deep)]'
                : 'bg-[var(--brand-rose-soft)] border-[var(--brand-rose-border)] text-[var(--brand-rose)]'
            }`}
          >
            <div className="flex items-center gap-2">
              {cancelFeedback.type === 'success' ? (
                <IconCheck size={16} aria-hidden="true" />
              ) : (
                <IconAlertTriangle size={16} aria-hidden="true" />
              )}
              <span>{cancelFeedback.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setCancelFeedback(null)}
              aria-label="إغلاق التنبيه"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-current hover:bg-black/5 cursor-pointer bg-transparent border-0"
            >
              <IconX size={15} aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Sadeem V6 Clean Orders Header */}
        <header className="pb-4 border-b border-[#EEEEF4] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#151731] tracking-tight m-0">
              طلباتي
            </h1>
            <p className="text-[13px] text-[#63687C] mt-1 m-0">
              متابعة طلباتك وحالة التوصيل خطوة بخطوة
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!offline && isAuthenticated && myReturns.length > 0 && (
              <Link
                href="/account/returns"
                className="inline-flex items-center px-3 py-1 rounded-full bg-white border border-[var(--brand-border)] hover:border-[var(--brand-primary)] text-[var(--brand-dark)] text-xs font-bold no-underline transition-colors tabular-nums"
              >
                طلبات الاستبدال والترجيع ({myReturns.length}) ←
              </Link>
            )}
            <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#EFEDFF] border border-[#D8D4F9] text-[var(--brand-primary)] text-xs font-bold tabular-nums">
              {parcels.length} طلب
            </span>
          </div>
        </header>

        {/* V6 Segmented Status Filter Pills + Search */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <nav className="inline-flex items-center p-1 rounded-[14px] bg-[#DCD9F3]/60 gap-1 overflow-x-auto scrollbar-none" aria-label="فلاتر حالات الطلبات">
            {(
              [
                { id: 'all', label: 'كافة الطلبات', count: parcels.length },
                { id: 'pending', label: 'النشطة', count: parcels.filter((p) => p.filterBucket === 'pending').length },
                { id: 'delivered', label: 'المكتملة', count: parcels.filter((p) => p.filterBucket === 'delivered').length },
                { id: 'cancelled', label: 'الملغاة', count: parcels.filter((p) => p.filterBucket === 'cancelled').length },
              ] as const
            ).map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`min-h-[36px] px-3.5 rounded-[11px] text-[12px] sm:text-[13px] transition-all cursor-pointer border-0 whitespace-nowrap ${
                    isActive
                      ? 'bg-white text-[#4734CC] shadow-[0_2px_5px_rgba(27,25,81,0.08)] font-bold'
                      : 'bg-transparent text-[#585975] hover:text-[#201943] font-medium'
                  }`}
                >
                  {tab.label} ({tab.count})
                </button>
              );
            })}
          </nav>

          <div className="relative w-full md:w-72 lg:w-80 shrink-0">
            <IconSearch
              size={16}
              className="text-[var(--brand-muted)] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث برقم الطلب، المتجر أو المنتج..."
              aria-label="ابحث في طلباتك برقم الطلب أو اسم المتجر أو المنتج"
              className="w-full h-10 pr-10 pl-9 rounded-[var(--radius-pill)] bg-[var(--brand-surface)] border border-[var(--brand-border)] text-[13px] text-[var(--brand-dark)] placeholder:text-[var(--brand-muted)] focus:outline-none focus:border-[var(--brand-primary)] focus:ring-4 focus:ring-[var(--brand-primary)]/15 transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="مسح البحث"
                className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--brand-muted)] hover:text-[var(--brand-dark)] hover:bg-[var(--brand-surface-alt)] absolute left-1.5 top-1/2 -translate-y-1/2 cursor-pointer bg-transparent border-0"
              >
                <IconX size={14} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* Orders Body */}
        {offline && !offline.orders ? <OfflineUnavailable>افتح طلباتك عند الاتصال لحفظها على هذا الجهاز.</OfflineUnavailable> : !offline && !isAuthenticated && !authLoading ? (
          <div className="py-14 px-6 text-center rounded-[24px] bg-white border border-[var(--brand-border)] shadow-[0_8px_28px_rgba(13,18,48,0.06)] flex flex-col items-center gap-3 max-w-xl mx-auto">
            <div className="w-14 h-14 rounded-2xl [background:var(--sd-brand-gradient)] text-white flex items-center justify-center shadow-md">
              <IconUser size={26} aria-hidden="true" />
            </div>
            <h2 className="font-alexandria text-base sm:text-lg font-extrabold text-[var(--brand-dark)] m-0">
              سجّل دخولك لمتابعة طلباتك
            </h2>
            <p className="text-[13px] text-[var(--brand-muted)] max-w-sm m-0 leading-[1.65]">
              ادخل إلى حسابك لاستعراض طلباتك ومتابعة مسار التوصيل.
            </p>
            <Link
              href="/auth/login?redirect=/orders"
              className="mt-1 inline-flex items-center justify-center gap-1.5 min-h-[44px] px-6 rounded-full bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-[13px] font-extrabold transition-colors no-underline shadow-[var(--shadow-cta)]"
            >
              <span>تسجيل الدخول</span>
              <IconChevronLeft size={15} aria-hidden="true" />
            </Link>
          </div>
        ) : isLoadingOrders ? (
          <div className="space-y-4">
            {[1, 2].map((i) => (
              <div
                key={i}
                aria-hidden="true"
                className="h-52 rounded-[22px] bg-white border border-[var(--brand-border)] animate-pulse"
              />
            ))}
          </div>
        ) : filteredParcels.length === 0 ? (
          <div className="py-14 px-6 text-center rounded-[24px] bg-white border border-[var(--brand-border)] shadow-[0_8px_28px_rgba(13,18,48,0.06)] flex flex-col items-center gap-3 max-w-xl mx-auto">
            <div className="w-14 h-14 rounded-2xl [background:var(--sd-brand-gradient)] text-white flex items-center justify-center shadow-md">
              {searchQuery ? (
                <IconSearch size={26} aria-hidden="true" />
              ) : (
                <IconShoppingBag size={26} aria-hidden="true" />
              )}
            </div>
            <h2 className="font-alexandria text-base sm:text-lg font-extrabold text-[var(--brand-dark)] m-0">
              {searchQuery ? `لا توجد نتائج مطابقة لـ «${searchQuery}»` : 'لا توجد طلبات في هذا القسم'}
            </h2>
            {searchQuery ? (
              <Button variant="soft" size="md" className="rounded-full" onClick={() => setSearchQuery('')}>
                عرض كل الطلبات
              </Button>
            ) : (
              <Link
                href="/explore"
                className="mt-1 inline-flex items-center justify-center gap-1.5 min-h-[44px] px-6 rounded-full bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-[13px] font-extrabold transition-colors no-underline shadow-[var(--shadow-cta)]"
              >
                <span>تصفح المنتجات</span>
                <IconChevronLeft size={15} aria-hidden="true" />
              </Link>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {filteredParcels.map((parcel) => {
              const isPending = parcel.filterBucket === 'pending';
              const isDelivered = parcel.filterBucket === 'delivered';
              const isCancelled = parcel.filterBucket === 'cancelled';
              const displayId = parcel.orderGroupId.slice(-8).toUpperCase();
              const activeStageIdx = parcel.stageIndex;

              return (
                <article
                  key={parcel.orderGroupId}
                  className="bg-white border border-[var(--brand-border)] rounded-[22px] shadow-[0_6px_24px_rgba(13,18,48,0.05)] overflow-hidden grid grid-cols-1 lg:grid-cols-[minmax(0,1.45fr)_minmax(280px,0.75fr)]"
                >
                  {/* Start Zone: Order Identity + Items + Progress */}
                  <div className="p-4 sm:p-6 space-y-4">
                    <header className="flex items-center justify-between flex-wrap gap-3 pb-3.5 border-b border-[var(--brand-border)]">
                      <div className="flex items-center gap-3">
                        <span
                          className="w-10 h-10 rounded-xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] grid place-items-center shrink-0"
                          aria-hidden="true"
                        >
                          <IconPackage size={19} />
                        </span>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="m-0 text-sm sm:text-base font-extrabold text-[var(--brand-dark)] font-mono">
                              #{displayId}
                            </p>
                            {isPending && (
                              <Badge variant="primary" size="sm">
                                <span className="w-1.5 h-1.5 rounded-full bg-[var(--brand-primary)] animate-pulse" />
                                <span>
                                  {parcel.backendStage === 'in_delivery'
                                    ? 'مع المندوب'
                                    : parcel.backendStage === 'collecting' || parcel.backendStage === 'collected'
                                    ? 'قيد التجميع'
                                    : 'قيد التجهيز'}
                                </span>
                              </Badge>
                            )}
                            {isDelivered && (
                              <Badge variant="trust" size="sm">
                                <IconCheck size={11} aria-hidden="true" />
                                <span>تم التسليم</span>
                              </Badge>
                            )}
                            {isCancelled && (
                              <Badge variant="discount" size="sm">
                                <span>ملغي ومسترد</span>
                              </Badge>
                            )}
                          </div>
                          <span className="text-xs text-[var(--brand-muted)] block mt-0.5">
                            {parcel.date} · {parcel.stores.length} متاجر · {parcel.totalItemsCount} أصناف
                          </span>
                        </div>
                      </div>
                    </header>

                    <OrderTimingBadge timing={parcel.subOrders[0]?.orderGroup} />
                    {/* Thumbnails + Primary Item Title */}
                    <div className="flex items-center gap-3.5">
                      <ul className="flex items-center gap-1.5 list-none p-0 m-0 shrink-0">
                        {parcel.allThumbnails.slice(0, 4).map((img, idx) => (
                          <li key={idx}>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={productImageUrl(img, 'thumbnail')}
                              alt="صورة المنتج"
                              className="w-12 h-12 rounded-xl object-contain border border-[var(--brand-border)] bg-[var(--brand-surface-alt)] p-0.5 block"
                            />
                          </li>
                        ))}
                        {parcel.allThumbnails.length > 4 && (
                          <li className="w-12 h-12 rounded-xl bg-[var(--brand-surface-alt)] border border-[var(--brand-border)] flex items-center justify-center text-xs font-bold text-[var(--brand-muted)]">
                            +{parcel.allThumbnails.length - 4}
                          </li>
                        )}
                      </ul>

                      <div className="min-w-0 flex-1 space-y-1">
                        <h2 className="font-alexandria text-sm sm:text-base font-bold text-[var(--brand-dark)] m-0 truncate">
                          {parcel.stores[0]?.items[0]?.title || `مشتريات ${SITE_BRAND.name}`}
                        </h2>
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          {parcel.stores.map((s) => (
                            <span
                              key={s.storeId}
                              className="px-2 py-0.5 rounded-full bg-[var(--brand-surface-alt)] border border-[var(--brand-border)] text-[var(--brand-muted)] font-bold"
                            >
                              {s.storeName}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Partial Item Cancellation Notice */}
                    {!isCancelled && parcel.cancelledItemsCount > 0 && (
                      <div className="px-3 py-2 rounded-xl bg-[var(--brand-rose-soft)]/70 border border-[var(--brand-rose-border)] flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-[var(--brand-rose)]">
                          تم إلغاء {parcel.cancelledItemsCount} صنف من هذا الطلب وإرجاع قيمته لمحفظتك
                        </span>
                        <button
                          type="button"
                          onClick={() => openDrawerForParcel(parcel)}
                          className="text-[11px] font-extrabold text-[var(--brand-primary-hover)] hover:underline bg-transparent border-0 p-0 cursor-pointer"
                        >
                          عرض التفاصيل وطلب بديل
                        </button>
                      </div>
                    )}

                    {/* Horizontal Progress Track */}
                    {!isCancelled ? (
                      <ol className="grid grid-cols-4 gap-1.5 list-none p-0 m-0 pt-2">
                        {(isRestaurantSubOrders(parcel.subOrders)
                          ? RESTAURANT_PROGRESS_STAGES
                          : PROGRESS_STAGES
                        ).map((stage, idx, stageList) => {
                          const isComplete = idx < activeStageIdx || isDelivered;
                          const isCurrent = idx === activeStageIdx && !isDelivered;
                          return (
                            <li
                              key={stage.key}
                              aria-current={isCurrent ? 'step' : undefined}
                              className="relative flex flex-col items-center text-center gap-1.5"
                            >
                              {idx < stageList.length - 1 && (
                                <span
                                  aria-hidden="true"
                                  className={`hidden sm:block absolute top-[9px] right-1/2 w-[calc(100%+6px)] h-[2px] ${
                                    isComplete ? 'bg-[var(--brand-primary)]' : 'bg-[var(--brand-border)]'
                                  }`}
                                />
                              )}
                              <span
                                className={`relative z-10 w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold ${
                                  isComplete
                                    ? 'bg-[var(--brand-primary)] text-white'
                                    : isCurrent
                                    ? 'bg-[var(--brand-primary-soft)] border-[3px] border-[var(--brand-primary)] text-[var(--brand-primary-hover)]'
                                    : 'bg-[var(--brand-surface)] border-2 border-[var(--brand-border)] text-[var(--brand-muted)]'
                                }`}
                              >
                                {isComplete ? <IconCheck size={11} aria-hidden="true" /> : null}
                              </span>
                              <span
                                className={`text-[11px] sm:text-xs leading-tight ${
                                  isCurrent
                                    ? 'text-[var(--brand-primary-hover)] font-extrabold'
                                    : isComplete
                                    ? 'text-[var(--brand-dark)] font-bold'
                                    : 'text-[var(--brand-muted)]'
                                }`}
                              >
                                {stage.label}
                              </span>
                            </li>
                          );
                        })}
                      </ol>
                    ) : (
                      <p className="text-xs font-bold text-[var(--brand-rose)] m-0">
                        {parcel.statusText}
                      </p>
                    )}
                  </div>

                  {/* End Zone: Financial Total + Destination + Actions */}
                  <div className="p-4 sm:p-6 bg-[var(--brand-bg)] border-t lg:border-t-0 lg:border-s border-[var(--brand-border)] flex flex-col justify-between gap-4">
                    <div className="space-y-3">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-xs font-bold text-[var(--brand-muted)]">الإجمالي المدفوع</span>
                        <strong className="text-xl font-black text-[var(--brand-dark)] tabular-nums">
                          <bdi>{formatPrice(parcel.total)}</bdi>
                        </strong>
                      </div>

                      <div className="flex items-start gap-2 text-xs text-[var(--brand-muted)] leading-relaxed">
                        <IconMapPin size={14} className="text-[var(--brand-primary)] shrink-0 mt-0.5" aria-hidden="true" />
                        <span>
                          {parcel.deliveryAddress}
                          {parcel.deliveryPhone && (
                            <>
                              {' · '}
                              <bdi dir="ltr">{parcel.deliveryPhone}</bdi>
                            </>
                          )}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <Link
                          href={`/tracking?orderId=${parcel.orderGroupId}`}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[42px] px-4 rounded-full bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-xs sm:text-[13px] font-extrabold transition-colors no-underline shadow-[var(--shadow-cta)]"
                        >
                          <span>تتبع</span>
                          <IconChevronLeft size={14} aria-hidden="true" />
                        </Link>

                        <Button
                          variant="secondary"
                          size="sm"
                          className="rounded-full"
                          onClick={() => openDrawerForParcel(parcel)}
                        >
                          التفاصيل
                        </Button>
                      </div>

                      {!offline && parcel.canCancel && (
                        <Button
                          variant="danger"
                          size="sm"
                          className="w-full rounded-full"
                          onClick={() => setConfirmCancelGroupId(parcel.orderGroupId)}
                        >
                          إلغاء الطلب
                        </Button>
                      )}

                      {!offline && isDelivered && !isRestaurantSubOrders(parcel.subOrders) && (() => {
                        const orderIdSet = new Set(parcel.subOrders.map((o) => String(o._id)));
                        const parcelReturns = myReturns.filter((r) =>
                          orderIdSet.has(getRefId(r.orderId))
                        );
                        const parcelReturnInfo = getReturnEligibility({
                          orders: parcel.subOrders,
                          settings: returnSettings,
                          nowMs,
                        });
                        const canOpenReturn =
                          !parcelReturnInfo.isDisabledByPlatform &&
                          parcelReturnInfo.eligibleOrders.length > 0;
                        const whatsAppMsg = canOpenReturn
                          ? buildReturnWhatsAppMessage({
                              orderGroupId: parcel.orderGroupId,
                              subOrders: parcelReturnInfo.eligibleOrders,
                              remainingLabel: parcelReturnInfo.remainingLabel,
                            })
                          : '';
                        const whatsAppHref = whatsAppMsg ? getAdminWhatsAppHref(whatsAppMsg) : null;
                        const phoneHref = getAdminPhoneHref() || SITE_BRAND.adminPhoneHref;

                        return (
                          <div className="space-y-2">
                            {canOpenReturn ? (
                              <div className="space-y-1.5">
                                <span className="text-[11px] font-bold text-[var(--brand-muted)] block text-center">
                                  مهلة التواصل: {parcelReturnInfo.remainingLabel || `خلال ${parcelReturnInfo.windowHours} ساعة`}
                                </span>
                                {whatsAppHref ? (
                                  <a
                                    href={whatsAppHref}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="w-full min-h-[36px] px-3 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors no-underline"
                                  >
                                    <MessageCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                    <span>تواصل واتساب للاستبدال أو الترجيع</span>
                                  </a>
                                ) : phoneHref ? (
                                  <a
                                    href={phoneHref}
                                    className="w-full min-h-[36px] px-3 py-1.5 rounded-full bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors no-underline"
                                  >
                                    <span>تواصل مع الإدارة للاستبدال أو الترجيع</span>
                                  </a>
                                ) : (
                                  <Link
                                    href="/returns"
                                    className="w-full min-h-[36px] px-3 py-1.5 rounded-full bg-[var(--brand-surface)] border border-[var(--brand-border)] text-[var(--brand-dark)] text-xs font-extrabold inline-flex items-center justify-center no-underline"
                                  >
                                    سياسة الاستبدال والترجيع
                                  </Link>
                                )}
                              </div>
                            ) : (
                              <div className="w-full text-center px-3 py-2 rounded-full bg-[var(--brand-surface)] border border-[var(--brand-border)] text-[11px] font-bold text-[var(--brand-muted)]">
                                {parcelReturnInfo.isDisabledByPlatform
                                  ? 'خدمة الاستبدال والترجيع متوقفة حالياً'
                                  : `انتهت مهلة التواصل للاستبدال أو الترجيع (${parcelReturnInfo.windowHours} ساعة)`}
                              </div>
                            )}

                            {parcelReturns.length > 0 && (
                              <Link
                                href="/account/returns"
                                className="block w-full text-center text-[11px] font-extrabold text-[var(--brand-primary-hover)] hover:underline no-underline"
                              >
                                متابعة {parcelReturns.length} تسوية مسجلة ←
                              </Link>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                </article>
              );
            })}
            {!offline && hasMoreOrders && (
              <div className="pt-2 flex justify-center">
                <Button
                  variant="secondary"
                  size="md"
                  className="rounded-full"
                  isLoading={isLoadingMore}
                  onClick={() => void handleLoadMoreOrders()}
                >
                  عرض طلبات أقدم
                </Button>
              </div>
            )}
          </div>
        )}
      </div>

      <OrderDetailsDrawer
        order={selectedOrder}
        onClose={() => setSelectedOrder(null)}
      />

      <BottomSheet
        isOpen={Boolean(confirmCancelGroupId)}
        onClose={() => !isCancelling && setConfirmCancelGroupId(null)}
        title="تأكيد إلغاء الطلب"
        description="إجراء فوري مع استرداد كامل للمحفظة"
        size="sm"
        footer={
          <div className="flex items-center gap-2 w-full">
            <Button
              variant="danger"
              size="md"
              className="flex-1"
              isLoading={isCancelling}
              onClick={handleConfirmCancel}
            >
              تأكيد الإلغاء والاسترداد
            </Button>
            <Button
              variant="outline"
              size="md"
              disabled={isCancelling}
              onClick={() => setConfirmCancelGroupId(null)}
            >
              تراجع
            </Button>
          </div>
        }
      >
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-full bg-[var(--brand-rose-soft)] text-[var(--brand-rose)] flex items-center justify-center shrink-0">
            <IconAlertTriangle size={20} aria-hidden="true" />
          </div>
          <p className="text-[13px] text-[var(--brand-dark)] leading-[1.65] m-0">
            هل أنت متأكد من رغبتك في إلغاء هذا الطلب؟ سيتم إرجاع كامل المبلغ المدفوع فوراً إلى رصيد محفظتك في {SITE_BRAND.name}.
          </p>
        </div>
      </BottomSheet>
    </div>
  );
}

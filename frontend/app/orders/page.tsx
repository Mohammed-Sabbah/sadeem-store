'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { orderService } from '@/features/orders/services/order.service';
import type { BackendOrder, OrderDetail, OrderItem } from '@/features/orders/types/order.types';
import { OrderDetailsDrawer } from '@/features/orders/components/OrderDetailsDrawer';

interface UnifiedStoreGroup {
  storeId: string;
  storeName: string;
  storeLogo?: string | null;
  items: Array<{
    id: string;
    variantId: string;
    title: string;
    image: string;
    price: number;
    quantity: number;
    status: 'active' | 'inActive';
    variantDetails?: string;
  }>;
}

interface UnifiedParcel {
  orderGroupId: string;
  date: string;
  status: 'pending' | 'delivered' | 'cancelled';
  statusText: string;
  subtotal: number;
  deliveryFee: number;
  total: number;
  deliveryAddress: string;
  deliveryPhone: string;
  stores: UnifiedStoreGroup[];
  allThumbnails: string[];
  totalItemsCount: number;
  subOrders: BackendOrder[];
}

const formatPrice = (val: number) => {
  return Number.isInteger(val) ? `${val} ₪` : `${val.toFixed(2)} ₪`;
};

const PROGRESS_STAGES = [
  { key: 'confirmed', label: 'تم التأكيد' },
  { key: 'assembly', label: 'تجميع الطرد' },
  { key: 'courier', label: 'مع المندوب' },
  { key: 'delivered', label: 'تم التسليم' },
] as const;

export default function OrdersPage() {
  const { user, isAuthenticated, isLoading: authLoading, updateUser } = useAuth();
  const [activeTab, setActiveTab] = useState<'all' | 'pending' | 'delivered' | 'cancelled'>('all');
  const [backendOrders, setBackendOrders] = useState<BackendOrder[]>([]);
  const [isLoadingOrders, setIsLoadingOrders] = useState(true);
  const [selectedOrder, setSelectedOrder] = useState<OrderDetail | null>(null);

  const [confirmCancelGroupId, setConfirmCancelGroupId] = useState<string | null>(null);
  const [isCancelling, setIsCancelling] = useState(false);
  const [cancelFeedback, setCancelFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const fetchOrders = useCallback(async () => {
    if (!isAuthenticated) {
      setIsLoadingOrders(false);
      return;
    }
    setIsLoadingOrders(true);
    try {
      const res = await orderService.getCustomerOrders({ limit: 100 });
      if (res.success && res.data) {
        setBackendOrders(Array.isArray(res.data.orders) ? res.data.orders : []);
      } else {
        setBackendOrders([]);
      }
    } catch {
      setBackendOrders([]);
    } finally {
      setIsLoadingOrders(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (!authLoading) {
      void fetchOrders();
    }
  }, [authLoading, fetchOrders]);

  const parcels = useMemo<UnifiedParcel[]>(() => {
    const safeOrders = Array.isArray(backendOrders) ? backendOrders : [];
    const map = new Map<string, {
      orderGroupId: string;
      createdAt: string;
      subtotal: number;
      deliveryAddress: string;
      deliveryPhone: string;
      storesMap: Map<string, UnifiedStoreGroup>;
      subOrders: BackendOrder[];
    }>();

    for (const order of safeOrders) {
      const groupId = order.orderGroupId || order._id;
      if (!map.has(groupId)) {
        map.set(groupId, {
          orderGroupId: groupId,
          createdAt: order.createdAt,
          subtotal: 0,
          deliveryAddress: order.deliveryAddress,
          deliveryPhone: order.deliveryPhone,
          storesMap: new Map(),
          subOrders: [],
        });
      }

      const parcelEntry = map.get(groupId)!;
      parcelEntry.subOrders.push(order);
      parcelEntry.subtotal += order.subtotal;

      const storeId = typeof order.storeId === 'object' ? order.storeId._id : String(order.storeId);
      const storeName = typeof order.storeId === 'object' ? order.storeId.name : 'متجر معتمد';
      const storeLogo = typeof order.storeId === 'object' ? order.storeId.logo : null;

      if (!parcelEntry.storesMap.has(storeId)) {
        parcelEntry.storesMap.set(storeId, {
          storeId,
          storeName,
          storeLogo,
          items: [],
        });
      }

      const storeGroup = parcelEntry.storesMap.get(storeId)!;
      for (const item of order.items) {
        storeGroup.items.push({
          id: String(item.variantId || item.productId),
          variantId: String(item.variantId),
          title: item.productTitle,
          image: item.image || '/placeholder_product.svg',
          price: item.unitPrice,
          quantity: item.quantity,
          status: item.status,
          variantDetails: item.variantDetails,
        });
      }
    }

    const list: UnifiedParcel[] = [];
    for (const entry of map.values()) {
      const allCancelled = entry.subOrders.every((o) => o.status === 'cancelled');
      const anyPending = entry.subOrders.some((o) => o.status === 'pending');
      const allDelivered = entry.subOrders.every((o) => o.status === 'delivered');

      let status: 'pending' | 'delivered' | 'cancelled' = 'pending';
      let statusText = 'قيد التجهيز والتجميع بمستودع سَدِيم الموحد';

      if (allCancelled) {
        status = 'cancelled';
        statusText = 'ملغي · تم استرداد المبلغ بالكامل إلى المحفظة';
      } else if (allDelivered) {
        status = 'delivered';
        statusText = 'تم التسليم والمعاينة بنجاح عند الباب';
      } else if (anyPending) {
        status = 'pending';
        statusText = 'قيد المعالجة والتجهيز بمستودع سَدِيم';
      }

      const stores = Array.from(entry.storesMap.values());
      const allThumbnails: string[] = [];
      let totalItemsCount = 0;

      for (const store of stores) {
        for (const item of store.items) {
          totalItemsCount += item.quantity;
          if (item.image && !allThumbnails.includes(item.image)) {
            allThumbnails.push(item.image);
          }
        }
      }

      const deliveryFee = entry.subtotal > 0 ? 10 : 0;
      const total = entry.subtotal + deliveryFee;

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
        status,
        statusText,
        subtotal: entry.subtotal,
        deliveryFee,
        total,
        deliveryAddress: entry.deliveryAddress,
        deliveryPhone: entry.deliveryPhone,
        stores,
        allThumbnails,
        totalItemsCount,
        subOrders: entry.subOrders,
      });
    }

    return list;
  }, [backendOrders]);

  const filteredParcels = useMemo(() => {
    if (activeTab === 'all') return parcels;
    return parcels.filter((p) => p.status === activeTab);
  }, [parcels, activeTab]);

  const openDrawerForParcel = (parcel: UnifiedParcel) => {
    const flatItems: OrderItem[] = [];
    for (const store of parcel.stores) {
      for (const it of store.items) {
        flatItems.push({
          id: it.id,
          title: it.title,
          storeName: store.storeName,
          price: it.price,
          quantity: it.quantity,
          image: it.image,
          variant: it.variantDetails,
          variantId: it.variantId,
          status: it.status,
        });
      }
    }

    const detail: OrderDetail = {
      id: parcel.orderGroupId,
      orderGroupId: parcel.orderGroupId,
      date: parcel.date,
      status: parcel.status,
      statusText: parcel.statusText,
      itemsCount: parcel.totalItemsCount,
      vendorNames: parcel.stores.map((s) => s.storeName),
      subtotal: parcel.subtotal,
      deliveryFee: parcel.deliveryFee,
      total: parcel.total,
      paymentMethod: 'محفظة سَدِيم الرقمية',
      destination: {
        town: 'المحافظة الوسطى',
        area: 'المحافظة الوسطى',
        detailedAddress: parcel.deliveryAddress,
        recipientName: user?.name || 'الزبون الكريم',
        phone: parcel.deliveryPhone,
      },
      items: flatItems,
      timeline: [
        {
          status: 'placed',
          title: 'تم تأكيد وحجز الطلب',
          description: 'خصم من رصيد محفظة سَدِيم بمعاملة ذرية',
          isCompleted: true,
          isCurrent: parcel.status === 'pending',
        },
        {
          status: 'assembled',
          title: 'تجميع الطرد الموحد',
          description: 'فحص الجودة وتغليف شحنة المتاجر بمستودع سَدِيم المركزي',
          isCompleted: parcel.status === 'delivered',
          isCurrent: false,
        },
        {
          status: 'out_for_delivery',
          title: 'مع المندوب الميداني',
          description: 'انطلاق مندوب سَدِيم إلى العنوان المحدد',
          isCompleted: parcel.status === 'delivered',
          isCurrent: false,
        },
        {
          status: 'delivered',
          title: 'المعاينة عند الباب قبل السداد',
          description: 'حق الزبون الأصيل في فحص وتجربة المنتجات',
          isCompleted: parcel.status === 'delivered',
          isCurrent: parcel.status === 'delivered',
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

    try {
      const res = await orderService.cancelOrder(confirmCancelGroupId);
      if (res.success) {
        setBackendOrders((prev) =>
          (Array.isArray(prev) ? prev : []).map((o) =>
            o.orderGroupId === confirmCancelGroupId || o._id === confirmCancelGroupId
              ? { ...o, status: 'cancelled' }
              : o
          )
        );

        if (user && parcelToCancel) {
          updateUser({
            walletBalance: (user.walletBalance || 0) + parcelToCancel.total,
          });
        }

        setCancelFeedback({
          type: 'success',
          message: `تم إلغاء الطلب الموحد بنجاح. أُعيد مبلغ (${formatPrice(parcelToCancel?.total || 0)}) كاملاً إلى محفظتك.`,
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
    <div className="min-h-screen bg-brand-bg text-brand-dark font-almarai">
      <div className="w-full max-w-[54rem] mx-auto px-4 sm:px-6 pt-4 md:pt-9 pb-24 space-y-5">
        {cancelFeedback && (
          <div
            role="status"
            className={`p-3.5 rounded-[12px] border flex items-center justify-between gap-3 text-xs sm:text-sm font-bold ${
              cancelFeedback.type === 'success'
                ? 'bg-brand-trust-soft border-brand-trust-border text-brand-trust'
                : 'bg-brand-rose-soft border-brand-rose-border text-brand-rose'
            }`}
          >
            <div className="flex items-center gap-2">
              <span>{cancelFeedback.type === 'success' ? '✓' : '!'}</span>
              <span>{cancelFeedback.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setCancelFeedback(null)}
              aria-label="إغلاق التنبيه"
              className="w-8 h-8 rounded-[8px] flex items-center justify-center text-current hover:bg-black/5 cursor-pointer bg-transparent border-0"
            >
              ✕
            </button>
          </div>
        )}

        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-brand-border">
          <div>
            <h1 className="font-alexandria text-xl sm:text-[1.75rem] font-bold text-brand-dark tracking-tight m-0">
              طلباتي
            </h1>
            <p className="text-xs sm:text-sm text-brand-muted mt-1 m-0">
              متابعة الطرود الموحدة من متاجر المحافظة الوسطى
            </p>
          </div>

          <Link
            href="/account/wallet"
            className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-[10px] bg-brand-surface border border-brand-border text-xs sm:text-sm font-bold text-brand-dark hover:border-brand-primary hover:text-brand-primary transition-colors no-underline"
          >
            <svg className="w-4 h-4 text-brand-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
            </svg>
            <span>المحفظة: {user?.walletBalance ?? 0} ₪</span>
          </Link>
        </header>

        {/* Status Filter Tabs */}
        <nav className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none" aria-label="فلاتر حالات الطلبات">
          {(
            [
              { id: 'all', label: 'كافة الطلبات', count: parcels.length },
              { id: 'pending', label: 'قيد التجهيز', count: parcels.filter((p) => p.status === 'pending').length },
              { id: 'delivered', label: 'المكتملة', count: parcels.filter((p) => p.status === 'delivered').length },
              { id: 'cancelled', label: 'الملغاة', count: parcels.filter((p) => p.status === 'cancelled').length },
            ] as const
          ).map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[44px] px-4 rounded-[10px] text-xs sm:text-sm font-bold transition-colors cursor-pointer border whitespace-nowrap ${
                  isActive
                    ? 'bg-brand-primary text-white border-brand-primary'
                    : 'bg-brand-surface text-brand-muted border-brand-border hover:border-brand-primary hover:text-brand-dark'
                }`}
              >
                {tab.label} ({tab.count})
              </button>
            );
          })}
        </nav>

        {/* Body */}
        {!isAuthenticated && !authLoading ? (
          <div className="py-14 px-6 text-center rounded-[16px] bg-brand-surface border border-brand-border shadow-card flex flex-col items-center gap-3">
            <div className="w-14 h-14 rounded-full bg-brand-primary-soft text-brand-primary flex items-center justify-center">
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
              </svg>
            </div>
            <h2 className="font-alexandria text-base sm:text-lg font-bold text-brand-dark m-0">
              سجّل دخولك لمتابعة شحناتك
            </h2>
            <p className="text-xs sm:text-sm text-brand-muted max-w-sm m-0 leading-relaxed">
              يرجى تسجيل الدخول إلى حسابك في سَدِيم لاستعراض طلباتك ومتابعة مسار التوصيل.
            </p>
            <Link
              href="/auth/login?redirect=/orders"
              className="mt-1 inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-[8px] bg-brand-primary hover:bg-brand-primary-hover text-white text-xs sm:text-sm font-bold transition-colors no-underline"
            >
              <span>تسجيل الدخول</span>
              <span>←</span>
            </Link>
          </div>
        ) : isLoadingOrders ? (
          <div className="space-y-4">
            {[1, 2].map((i) => (
              <div key={i} className="h-56 rounded-[16px] bg-brand-surface border border-brand-border animate-pulse" />
            ))}
          </div>
        ) : filteredParcels.length === 0 ? (
          <div className="py-14 px-6 text-center rounded-[16px] bg-brand-surface border border-brand-border shadow-card flex flex-col items-center gap-3">
            <div className="w-14 h-14 rounded-full bg-brand-primary-soft text-brand-primary flex items-center justify-center">
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.7}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
              </svg>
            </div>
            <h2 className="font-alexandria text-base sm:text-lg font-bold text-brand-dark m-0">
              لا توجد طلبات في هذا القسم
            </h2>
            <p className="text-xs sm:text-sm text-brand-muted max-w-sm m-0 leading-relaxed">
              تصفح متاجر المحافظة الوسطى وأضف مشترياتك في سلة واحدة ليصلك طرد موحد مع حق المعاينة عند الباب.
            </p>
            <Link
              href="/explore"
              className="mt-1 inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-[8px] bg-brand-primary hover:bg-brand-primary-hover text-white text-xs sm:text-sm font-bold transition-colors no-underline"
            >
              <span>استكشف المنتجات</span>
              <span>←</span>
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredParcels.map((parcel) => {
              const isPending = parcel.status === 'pending';
              const isDelivered = parcel.status === 'delivered';
              const isCancelled = parcel.status === 'cancelled';
              const displayId = parcel.orderGroupId.slice(-8).toUpperCase();
              const activeStageIdx = isDelivered ? 3 : isPending ? 1 : -1;

              return (
                <article
                  key={parcel.orderGroupId}
                  className="bg-brand-surface border border-brand-border rounded-[16px] shadow-[0_8px_28px_color-mix(in_srgb,var(--brand-dark)_5%,transparent)] overflow-hidden"
                >
                  {/* Head */}
                  <header className="px-4 sm:px-7 py-3.5 border-b border-brand-border flex items-center justify-between flex-wrap gap-3">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="hidden sm:grid place-items-center w-9 h-9 rounded-[10px] bg-brand-primary-soft text-brand-primary shrink-0"
                        aria-hidden="true"
                      >
                        <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
                        </svg>
                      </span>
                      <div>
                        <p className="m-0 text-sm sm:text-base font-extrabold text-brand-dark flex items-center flex-wrap gap-1.5">
                          <span>طلب</span>
                          <bdi className="font-mono">#{displayId}</bdi>
                        </p>
                        <span className="text-xs text-brand-muted block mt-0.5">
                          {parcel.date} · {parcel.stores.length} متاجر · {parcel.totalItemsCount} أصناف
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      {isPending && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-brand-primary-soft text-brand-primary-hover border border-brand-primary-border">
                          <span className="w-2 h-2 rounded-full bg-brand-primary animate-pulse" />
                          <span>قيد التجهيز</span>
                        </span>
                      )}
                      {isDelivered && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-brand-trust-soft text-brand-trust border border-brand-trust-border">
                          <span>✓ تم التسليم</span>
                        </span>
                      )}
                      {isCancelled && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-brand-rose-soft text-brand-rose border border-brand-rose-border">
                          <span>ملغي ومسترد</span>
                        </span>
                      )}

                      <div className="text-end">
                        <span className="block text-xs text-brand-muted">المبلغ المدفوع</span>
                        <strong className="text-base sm:text-lg font-extrabold text-brand-dark tabular-nums">
                          <bdi>{formatPrice(parcel.total)}</bdi>
                        </strong>
                      </div>
                    </div>
                  </header>

                  {/* Status + Products */}
                  <div className="px-4 sm:px-7 pt-4 space-y-3">
                    <div>
                      <h2 className="text-base sm:text-lg font-extrabold text-brand-dark m-0">
                        {isDelivered ? 'وصل طردك الموحد بنجاح' : isCancelled ? 'تم إلغاء الطلب واسترداد المبلغ' : 'طردك الموحد قيد التجهيز'}
                      </h2>
                      <p className="text-xs sm:text-sm text-brand-muted mt-1 m-0 leading-relaxed">
                        {parcel.statusText}
                      </p>
                    </div>

                    {/* Stores Tags */}
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="text-brand-muted font-bold">المتاجر:</span>
                      {parcel.stores.map((s) => (
                        <span
                          key={s.storeId}
                          className="px-2.5 py-1 rounded-[6px] bg-brand-bg border border-brand-border text-brand-dark font-bold text-[11px]"
                        >
                          {s.storeName}
                        </span>
                      ))}
                    </div>

                    {/* Product Thumbnails */}
                    <div className="flex items-center gap-3 py-1">
                      <ul className="flex items-center gap-1.5 list-none p-0 m-0">
                        {parcel.allThumbnails.slice(0, 4).map((img, idx) => (
                          <li key={idx}>
                            <img
                              src={img}
                              alt="صورة المنتج"
                              className="w-11 h-11 sm:w-12 sm:h-12 rounded-[9px] object-contain border border-brand-border bg-brand-card p-0.5 block"
                            />
                          </li>
                        ))}
                        {parcel.allThumbnails.length > 4 && (
                          <li className="w-11 h-11 sm:w-12 sm:h-12 rounded-[9px] bg-brand-bg border border-brand-border flex items-center justify-center text-xs font-bold text-brand-muted">
                            +{parcel.allThumbnails.length - 4}
                          </li>
                        )}
                      </ul>
                      <div className="text-xs sm:text-sm text-brand-muted min-w-0">
                        <strong className="text-brand-dark block truncate">
                          {parcel.stores[0]?.items[0]?.title || 'مشتريات طرد سَدِيم'}
                        </strong>
                        <span>
                          {parcel.totalItemsCount > 1 ? `إجمالي ${parcel.totalItemsCount} قطع · توصيل ${formatPrice(parcel.deliveryFee)}` : `قطعة واحدة · توصيل ${formatPrice(parcel.deliveryFee)}`}
                        </span>
                      </div>
                    </div>

                    {/* 4-Stage Progress + Destination */}
                    {!isCancelled && (
                      <div className="pt-3 pb-4 border-t border-brand-border grid grid-cols-1 md:grid-cols-[1.2fr_0.8fr] gap-4">
                        <section aria-label="مراحل الطلب">
                          <ol className="grid grid-cols-4 gap-1.5 list-none p-0 m-0">
                            {PROGRESS_STAGES.map((stage, idx) => {
                              const isComplete = idx < activeStageIdx || isDelivered;
                              const isCurrent = idx === activeStageIdx && !isDelivered;
                              return (
                                <li
                                  key={stage.key}
                                  aria-current={isCurrent ? 'step' : undefined}
                                  className="relative flex flex-col items-center text-center gap-1.5"
                                >
                                  {idx < PROGRESS_STAGES.length - 1 && (
                                    <span
                                      aria-hidden="true"
                                      className={`hidden sm:block absolute top-[9px] right-1/2 w-[calc(100%+6px)] h-[2px] ${
                                        isComplete ? 'bg-brand-primary-hover' : 'bg-brand-border'
                                      }`}
                                    />
                                  )}
                                  <span
                                    className={`relative z-10 w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold ${
                                      isComplete
                                        ? 'bg-brand-primary-hover text-white'
                                        : isCurrent
                                        ? 'bg-brand-primary-soft border-[3px] border-brand-primary-hover text-brand-primary-hover'
                                        : 'bg-brand-surface border-2 border-brand-border text-brand-muted'
                                    }`}
                                  >
                                    {isComplete ? '✓' : ''}
                                  </span>
                                  <span
                                    className={`text-[11px] sm:text-xs leading-tight ${
                                      isCurrent
                                        ? 'text-brand-primary-hover font-extrabold'
                                        : isComplete
                                        ? 'text-brand-dark font-bold'
                                        : 'text-brand-muted'
                                    }`}
                                  >
                                    {stage.label}
                                  </span>
                                </li>
                              );
                            })}
                          </ol>
                        </section>

                        <div className="md:border-r md:border-brand-border md:pr-4 text-xs space-y-1">
                          <div className="flex items-center gap-1.5 font-bold text-brand-dark">
                            <svg className="w-3.5 h-3.5 text-brand-primary shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
                              <path strokeLinecap="round" strokeLinejoin="round" d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                              <circle cx="12" cy="10" r="3" />
                            </svg>
                            <span>عنوان التوصيل</span>
                          </div>
                          <p className="m-0 text-brand-muted leading-relaxed">
                            {parcel.deliveryAddress}
                            {parcel.deliveryPhone && (
                              <>
                                {' · '}
                                <bdi dir="ltr">{parcel.deliveryPhone}</bdi>
                              </>
                            )}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="px-4 sm:px-7 py-3.5 border-t border-brand-border flex flex-wrap items-center justify-between gap-2.5 bg-brand-bg/40">
                    <div className="flex flex-wrap items-center gap-2.5 flex-1">
                      <Link
                        href={`/tracking?orderId=${parcel.orderGroupId}`}
                        className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-[8px] bg-brand-primary hover:bg-brand-primary-hover text-white text-xs sm:text-sm font-bold transition-colors no-underline"
                      >
                        <span>متابعة الطلب</span>
                      </Link>

                      <button
                        type="button"
                        onClick={() => openDrawerForParcel(parcel)}
                        className="min-h-[44px] px-4 rounded-[8px] bg-brand-surface hover:bg-brand-bg border border-brand-border text-brand-dark text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                      >
                        التفاصيل
                      </button>
                    </div>

                    {isPending && (
                      <button
                        type="button"
                        onClick={() => setConfirmCancelGroupId(parcel.orderGroupId)}
                        className="min-h-[44px] px-3.5 rounded-[8px] border border-brand-rose-border text-brand-rose hover:bg-brand-rose-soft text-xs font-bold transition-colors cursor-pointer bg-transparent"
                      >
                        إلغاء الطلب
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      <OrderDetailsDrawer
        order={selectedOrder}
        onClose={() => setSelectedOrder(null)}
      />

      {confirmCancelGroupId && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs font-almarai text-right"
          onClick={() => setConfirmCancelGroupId(null)}
        >
          <div
            className="w-full max-w-sm bg-brand-surface rounded-[16px] border border-brand-border p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-brand-rose-soft text-brand-rose flex items-center justify-center shrink-0">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
              </div>
              <div>
                <h3 className="text-sm font-black text-brand-dark m-0">تأكيد إلغاء الطلب الموحد</h3>
                <p className="text-xs text-brand-muted m-0 mt-0.5">عملية فورية ومحمية</p>
              </div>
            </div>

            <p className="text-xs text-brand-dark leading-relaxed m-0">
              هل أنت متأكد من رغبتك في إلغاء هذا الطلب الموحد؟ سيتم إرجاع كامل المبلغ المدفوع فوراً إلى رصيد محفظتك الرقمية في سَدِيم.
            </p>

            <div className="flex items-center gap-2 pt-2 border-t border-brand-border">
              <button
                type="button"
                onClick={handleConfirmCancel}
                disabled={isCancelling}
                className="flex-1 min-h-[44px] rounded-[8px] bg-brand-rose hover:opacity-90 text-white text-xs font-bold transition-opacity cursor-pointer border-0 disabled:opacity-50"
              >
                {isCancelling ? 'جاري الإلغاء والاسترداد...' : 'تأكيد الإلغاء'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmCancelGroupId(null)}
                disabled={isCancelling}
                className="min-h-[44px] px-4 rounded-[8px] bg-brand-surface border border-brand-border text-brand-dark text-xs font-bold hover:bg-brand-bg transition-colors cursor-pointer"
              >
                تراجع
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

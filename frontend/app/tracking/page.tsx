'use client';

import { OrderTimingBadge } from '@/features/orders/components/OrderTimingBadge';
import { productImageUrl } from '@/shared/lib/productImages';
import { useOfflineData } from '@/features/pwa/OfflineContext';
import { saveOrders } from '@/features/pwa/offlinePages';
import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { orderService, resolveParcelTotals } from '@/features/orders/services/order.service';
import type { BackendOrder } from '@/features/orders/types/order.types';
import { Badge } from '@/components/ui/badge';
import { BrandLoader } from '@/components/ui/BrandLoader';
import { Breadcrumbs } from '@/components/ui/Breadcrumbs';
import {
  IconCheck,
  IconChevronLeft,
  IconClock,
  IconCopy,
  IconMapPin,
  IconPackage,
  IconShieldCheck,
  IconTruck,
  IconUser,
} from '@/components/ui/icons';

interface TrackingItem {
  id: string;
  productId?: string;
  storeId?: string;
  title: string;
  price: number;
  quantity: number;
  image: string;
  storeName: string;
  status: 'active' | 'inActive';
  cancellationReason?: string | null;
}

type BackendParcelStage = BackendOrder['status'];

interface TrackingData {
  orderId: string;
  stage: BackendParcelStage;
  isRestaurant: boolean;
  timing: BackendOrder['orderGroup'];
  createdAt: string;
  deliveredAt?: string | null;
  customerName: string;
  phone: string;
  address: string;
  items: TrackingItem[];
  subtotal: number;
  discount?: number;
  deliveryFee: number;
  total: number;
}

function resolveGroupStage(orders: BackendOrder[]): BackendParcelStage {
  const activeOrders = orders.filter((o) => o.status !== 'cancelled');
  if (activeOrders.length === 0) return 'cancelled';
  if (activeOrders.every((o) => o.status === 'delivered')) return 'delivered';
  if (activeOrders.some((o) => o.status === 'in_delivery')) {
    const hasCustomerBoundInProgress = activeOrders
      .filter((o) => o.status === 'in_delivery')
      .some((o) => {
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
    return hasCustomerBoundInProgress ? 'in_delivery' : 'collecting';
  }
  if (activeOrders.some((o) => o.status === 'ready')) return 'ready';
  if (activeOrders.some((o) => o.status === 'preparing')) return 'preparing';
  if (activeOrders.some((o) => o.status === 'collected')) return 'collected';
  if (activeOrders.some((o) => o.status === 'collecting')) return 'collecting';
  return 'pending';
}

function getStageMeta(stage: BackendParcelStage): {
  stepIndex: number;
  progressPct: number;
  badgeText: string;
  headline: string;
} {
  switch (stage) {
    case 'delivered':
      return {
        stepIndex: 3,
        progressPct: 100,
        badgeText: 'تم التسليم',
        headline: 'تم تسليم الطلب بنجاح',
      };
    case 'in_delivery':
      return {
        stepIndex: 2,
        progressPct: 75,
        badgeText: 'في الطريق إليك',
        headline: 'الطلب مع المندوب الآن',
      };
    case 'ready':
      return {
        stepIndex: 1,
        progressPct: 60,
        badgeText: 'جاهز للاستلام',
        headline: 'الطلب جاهز في المطعم وبانتظار استلام المندوب',
      };
    case 'preparing':
      return {
        stepIndex: 1,
        progressPct: 45,
        badgeText: 'قيد التحضير',
        headline: 'يقوم المطعم بتحضير وجبتك الآن',
      };
    case 'collected':
    case 'collecting':
      return {
        stepIndex: 1,
        progressPct: 50,
        badgeText: 'قيد التجميع',
        headline: 'يجري تجميع الأصناف من المتاجر',
      };
    case 'cancelled':
      return {
        stepIndex: -1,
        progressPct: 0,
        badgeText: 'ملغي ومسترد',
        headline: 'تم إلغاء الطلب واسترداد المبلغ للمحفظة',
      };
    default:
      return {
        stepIndex: 0,
        progressPct: 25,
        badgeText: 'بانتظار التأكيد',
        headline: 'تم استلام الطلب وجارٍ تجهيزه',
      };
  }
}

function buildTrackingData(
  groupOrders: BackendOrder[],
  gid: string,
  fallbackUserName?: string,
  fallbackUserPhone?: string
): TrackingData {
  const first = groupOrders[0];
  const groupItems: TrackingItem[] = [];

  for (const ord of groupOrders) {
    const sId = typeof ord.storeId === 'object' ? ord.storeId._id : String(ord.storeId);
    const sName = typeof ord.storeId === 'object' ? ord.storeId.name : 'متجر مشارك';
    for (const it of ord.items) {
      groupItems.push({
        id: `${ord._id}-${it._id || it.variantId}`,
        productId: it.productId ? String(it.productId) : undefined,
        storeId: sId,
        title: it.productTitle,
        price: it.unitPrice,
        quantity: it.quantity,
        image: it.image || '/placeholder_product.svg',
        storeName: sName,
        status: it.status,
        cancellationReason: it.cancellationReason ?? null,
      });
    }
  }

  const { subtotal, deliveryFee, discount, total } = resolveParcelTotals(groupOrders, 0);

  const isRestaurant = groupOrders.some(
    (o) => o.storeType === 'restaurant' || o.storeId?.storeType === 'restaurant'
  );

  return {
    orderId: gid,
    stage: resolveGroupStage(groupOrders),
    isRestaurant,
    timing: first.orderGroup,
    createdAt: first.createdAt,
    deliveredAt: groupOrders.find((o) => o.deliveredAt)?.deliveredAt,
    customerName: first.deliveryRecipientName || fallbackUserName || 'عميلنا الكريم',
    phone: first.deliveryPhone || fallbackUserPhone || '',
    address: first.deliveryAddress || 'العنوان المسجل',
    items: groupItems,
    subtotal,
    deliveryFee,
    discount,
    total,
  };
}

function TrackingContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const offline = useOfflineData();
  const paramOrderId = offline?.orderId || searchParams.get('orderId')?.trim() || '';
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();

  const [tracking, setTracking] = useState<TrackingData | null>(null);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const targetKey = (offline || isAuthenticated) && paramOrderId ? `${user?.id || 'auth'}:${paramOrderId}` : null;

  useEffect(() => {
    if (!paramOrderId) {
      router.replace('/orders');
      return;
    }

    if ((!offline && (authLoading || !isAuthenticated)) || !targetKey) return;
    let active = true;

    const loadTracking = async () => {
      try {
        const res = offline ? { success: true, data: { orders: offline.orders } } : await orderService.getCustomerOrders({ limit: 100 });
        if (!active) return;

        const ordersList =
          res.success && res.data && Array.isArray(res.data.orders) ? res.data.orders : [];

        if (!offline && user?.role === 'customer' && res.success && Array.isArray(res.data?.orders)) saveOrders(user.id, ordersList);
        const cleanedQuery = paramOrderId.replace(/^#/, '').trim();
        const normalizedUpper = cleanedQuery.toUpperCase();

        const exactMatches = ordersList.filter(
          (o) => String(o.orderGroupId) === cleanedQuery || String(o._id) === cleanedQuery
        );

        const matchedOrders =
          exactMatches.length > 0
            ? exactMatches
            : ordersList.filter((o) => {
                const gid = String(o.orderGroupId || o._id).toUpperCase();
                return gid.slice(-8) === normalizedUpper;
              });

        if (matchedOrders.length > 0) {
          const first = matchedOrders[0];
          const gid = String(first.orderGroupId || first._id);
          const groupOrders = ordersList.filter((o) => String(o.orderGroupId || o._id) === gid);
          setTracking(buildTrackingData(groupOrders, gid, user?.name, user?.phone));
          return;
        }

        // Fallback direct lookup if paramOrderId is an individual order ID beyond the first 100
        if (offline) { setTracking(null); return; }
        const singleRes = await orderService.getOrderById(cleanedQuery);
        if (!active) return;
        if (singleRes.success && singleRes.data) {
          const ord = singleRes.data;
          const gid = String(ord.orderGroupId || ord._id);
          setTracking(buildTrackingData([ord], gid, user?.name, user?.phone));
          return;
        }

        setTracking(null);
      } catch {
        if (active) setTracking(null);
      } finally {
        if (active) setLoadedKey(targetKey);
      }
    };

    void loadTracking();

    return () => {
      active = false;
    };
  }, [authLoading, isAuthenticated, paramOrderId, router, targetKey, user, offline]);

  const isLoading = !paramOrderId || (!offline && authLoading) || ((offline || isAuthenticated) && loadedKey !== targetKey);

  if (isLoading) {
    return (
      <main className="w-full min-w-0 max-w-[var(--container-max)] mx-auto px-3.5 min-[801px]:px-6 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-pulse">
          <div className="lg:col-span-8 h-72 rounded-2xl bg-[var(--brand-surface)] border border-[var(--brand-border)]" />
          <div className="lg:col-span-4 h-72 rounded-2xl bg-[var(--brand-surface)] border border-[var(--brand-border)]" />
        </div>
      </main>
    );
  }

  if (!offline && !isAuthenticated) {
    const redirectTarget = `/tracking?orderId=${encodeURIComponent(paramOrderId)}`;

    return (
      <main className="max-w-lg mx-auto px-3.5 min-[801px]:px-6 py-16 text-center">
        <div className="p-8 rounded-2xl bg-[var(--brand-surface)] border border-[var(--brand-border)] shadow-[var(--shadow-subtle)] space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] flex items-center justify-center mx-auto">
            <IconUser size={26} aria-hidden="true" />
          </div>
          <h1 className="font-alexandria text-xl font-bold text-[var(--brand-dark)] m-0">
            سجّل دخولك لتتبع الشحنة
          </h1>
          <Link
            href={`/auth/login?redirect=${encodeURIComponent(redirectTarget)}`}
            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-6 rounded-[var(--radius-btn)] bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-sm font-bold no-underline transition-colors"
          >
            <span>تسجيل الدخول</span>
            <IconChevronLeft size={15} aria-hidden="true" />
          </Link>
        </div>
      </main>
    );
  }

  if (!tracking) {
    return (
      <main className="max-w-lg mx-auto px-3.5 min-[801px]:px-6 py-16 text-center">
        <div className="p-8 rounded-2xl bg-[var(--brand-surface)] border border-[var(--brand-border)] shadow-[var(--shadow-subtle)] space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] flex items-center justify-center mx-auto">
            <IconPackage size={26} aria-hidden="true" />
          </div>
          <h1 className="font-alexandria text-xl font-bold text-[var(--brand-dark)] m-0">
            لم يتم العثور على الشحنة
          </h1>
          <p className="text-[13px] sm:text-sm text-[var(--brand-muted)] m-0">
            لم نعثر على طلب بهذا المعرف في حسابك.
          </p>
          <div className="pt-1">
            <Link
              href="/orders"
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-5 rounded-[var(--radius-btn)] bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-[13px] font-bold no-underline transition-colors"
            >
              <span>العودة إلى طلباتي</span>
              <IconChevronLeft size={15} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const cleanDisplayId =
    tracking.orderId.length > 8
      ? tracking.orderId.slice(-8).toUpperCase()
      : tracking.orderId;

  const isDelivered = tracking.stage === 'delivered';
  const isCancelled = tracking.stage === 'cancelled';
  const stageMeta = getStageMeta(tracking.stage);
  const formattedCreated = new Date(tracking.createdAt).toLocaleDateString('ar-EG', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(cleanDisplayId);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const steps = [
    { key: 'confirmed', label: 'تم التأكيد' },
    { key: 'collecting', label: tracking.isRestaurant ? 'التحضير بالمطعم' : 'تجميع الشحنة' },
    { key: 'delivery', label: 'مع المندوب' },
    { key: 'delivered', label: 'تم التسليم' },
  ];

  return (
    <div className="min-h-[75vh] bg-[var(--brand-bg)] text-[var(--brand-dark)]">
      <main className="w-full min-w-0 max-w-[var(--container-max)] mx-auto px-3.5 min-[801px]:px-6 py-5 sm:py-8 pb-24 text-right space-y-5">
        <Breadcrumbs items={[{ label: 'الرئيسية', href: '/' }, { label: 'طلباتي', href: '/orders' }, { label: 'تتبع الشحنة' }]} />
        {/* Sadeem V6 Clean Tracking Header */}
        <header className="pb-4 border-b border-[#EEEEF4] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#151731] m-0">
              تتبع الشحنة
            </h1>

            <button
              type="button"
              onClick={handleCopyCode}
              aria-label="نسخ رقم الطلب"
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EFEDFF] border border-[#D8D4F9] text-[var(--brand-primary)] hover:bg-[var(--brand-primary)] hover:text-white text-xs font-extrabold cursor-pointer transition-colors"
            >
              <span className="font-mono" dir="ltr">
                #{cleanDisplayId}
              </span>
              {copiedCode ? (
                <IconCheck size={12} aria-hidden="true" />
              ) : (
                <IconCopy size={12} aria-hidden="true" />
              )}
            </button>
          </div>

          <span className="text-xs text-[#63687C] font-medium">{formattedCreated}</span>
        </header>

        <OrderTimingBadge timing={tracking.timing} />
        {/* Clean 12-Col Bento Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* START COLUMN (7/8 cols): Concise Status + Progress Track + Integrated Destination */}
          <div className="lg:col-span-7 xl:col-span-8 space-y-5">
            <section className="p-5 sm:p-7 rounded-[22px] bg-white border border-[var(--brand-border)] shadow-[0_6px_24px_rgba(13,18,48,0.05)] space-y-6">
              {/* Status Title + Progress */}
              <div className="flex items-start justify-between flex-wrap gap-3">
                <div className="space-y-2">
                  <Badge
                    variant={isDelivered ? 'trust' : isCancelled ? 'discount' : 'primary'}
                    size="sm"
                  >
                    {!isDelivered && !isCancelled && (
                      <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse" />
                    )}
                    <span>{stageMeta.badgeText}</span>
                  </Badge>
                  <h2 className="font-alexandria text-lg sm:text-2xl font-bold text-[var(--brand-dark)] m-0">
                    {stageMeta.headline}
                  </h2>
                </div>

                {!isCancelled && (
                  <div className="text-end shrink-0">
                    <span className="text-[11px] text-[var(--brand-muted)] font-bold block">
                      نسبة الإنجاز
                    </span>
                    <strong className="text-2xl font-black text-[var(--brand-primary-hover)] tabular-nums">
                      {stageMeta.progressPct}%
                    </strong>
                  </div>
                )}
              </div>

              {/* Live Animated Route Track */}
              {!isCancelled && (
                <div className="space-y-4 pt-3">
                  <div className="relative">
                    {!isDelivered && (
                      <div
                        aria-hidden="true"
                        className="absolute -top-6 z-10 w-7 h-7 -ms-3.5 rounded-full bg-white border border-[var(--brand-primary)] text-[var(--brand-primary)] shadow-xs flex items-center justify-center transition-[inset-inline-start] duration-700 ease-out"
                        style={{
                          insetInlineStart: `clamp(8%, ${stageMeta.progressPct}%, 92%)`,
                        }}
                      >
                        <IconTruck size={14} />
                      </div>
                    )}

                    <div className="h-2.5 rounded-full bg-[var(--brand-bg)] overflow-hidden relative">
                      <div
                        className={`relative h-full rounded-full transition-[width] duration-700 ease-out overflow-hidden ${
                          isDelivered ? 'bg-[var(--brand-trust)]' : '[background:var(--sd-wave-gradient)]'
                        }`}
                        style={{ width: `${stageMeta.progressPct}%` }}
                      >
                        {!isDelivered && (
                          <span
                            aria-hidden="true"
                            className="absolute inset-0 bg-gradient-to-r from-transparent via-white/35 to-transparent sadeem-route-shimmer"
                          />
                        )}
                      </div>
                    </div>
                  </div>

                  <ol className="grid grid-cols-4 gap-2 m-0 p-0 list-none text-center">
                    {steps.map((step, idx) => {
                      const complete = idx < stageMeta.stepIndex || isDelivered;
                      const current = idx === stageMeta.stepIndex && !isDelivered;
                      return (
                        <li
                          key={step.key}
                          aria-current={current ? 'step' : undefined}
                          className="flex flex-col items-center gap-2 pt-1"
                        >
                          <span className="relative inline-flex items-center justify-center">
                            {current && (
                              <span
                                aria-hidden="true"
                                className="absolute inset-0 rounded-full bg-[var(--brand-primary)]/30 animate-ping"
                              />
                            )}
                            <span
                              className={`relative w-8 h-8 rounded-full flex items-center justify-center text-xs font-extrabold transition-all duration-300 ${
                                complete
                                  ? 'bg-[var(--brand-primary)] text-white shadow-xs'
                                  : current
                                  ? 'bg-[var(--brand-primary-soft)] border-2 border-[var(--brand-primary)] text-[var(--brand-primary-hover)] scale-105'
                                  : 'bg-[var(--brand-surface-alt)] border border-[var(--brand-border)] text-[var(--brand-muted)]'
                              }`}
                            >
                              {complete ? (
                                <IconCheck size={15} aria-hidden="true" />
                              ) : current ? (
                                <IconClock size={14} aria-hidden="true" />
                              ) : (
                                idx + 1
                              )}
                            </span>
                          </span>
                          <span
                            className={`text-[11px] sm:text-xs leading-tight ${
                              current
                                ? 'font-extrabold text-[var(--brand-primary-hover)]'
                                : complete
                                ? 'font-bold text-[var(--brand-dark)]'
                                : 'text-[var(--brand-muted)]'
                            }`}
                          >
                            {step.label}
                          </span>
                        </li>
                      );
                    })}
                  </ol>
                </div>
              )}

              {/* Integrated Delivery Address Bar */}
              <div className="pt-5 border-t border-[var(--brand-border)] grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto] items-center gap-4">
                <div className="flex items-start gap-3 min-w-0">
                  <span className="w-10 h-10 rounded-xl bg-[var(--brand-bg)] border border-[var(--brand-border)] text-[var(--brand-primary)] flex items-center justify-center shrink-0">
                    <IconMapPin size={18} aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[13px] font-bold text-[var(--brand-dark)]">
                      {tracking.address}
                    </div>
                    <div className="text-xs text-[var(--brand-muted)] mt-0.5">
                      {tracking.customerName}
                      {tracking.phone && (
                        <>
                          {' · '}
                          <bdi dir="ltr">{tracking.phone}</bdi>
                        </>
                      )}
                    </div>
                  </div>
                </div>


              </div>
            </section>
          </div>

          {/* END COLUMN (5/4 cols): Itemized Receipt Card */}
          <aside className="lg:col-span-5 xl:col-span-4 space-y-4" aria-label="تفاصيل الطلب">
            <div className="p-5 sm:p-6 rounded-[20px] bg-white border border-[#EEEEF4] shadow-[0_3px_14px_rgba(33,28,75,0.05)] space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#EEEEF4]">
                <span className="text-sm font-extrabold text-[var(--brand-dark)] inline-flex items-center gap-2">
                  <IconTruck size={16} className="text-[var(--brand-primary)]" aria-hidden="true" />
                  <span>المنتجات ({tracking.items.length})</span>
                </span>
                <strong className="text-base font-extrabold text-[var(--brand-primary-hover)] tabular-nums">
                  {tracking.total.toLocaleString('en-US')} ₪
                </strong>
              </div>

              <div className="space-y-2.5">
                {tracking.stage !== 'cancelled' &&
                  tracking.items.some((it) => it.status === 'inActive') && (
                    <div className="p-2.5 rounded-xl bg-[var(--brand-rose-soft)] border border-[var(--brand-rose-border)] text-xs space-y-1">
                      <p className="m-0 font-bold text-[var(--brand-rose)]">
                        تم إلغاء{' '}
                        {tracking.items.filter((it) => it.status === 'inActive').length}{' '}
                        صنف من هذا الطلب وإرجاع قيمته إلى محفظتك.
                      </p>
                      {tracking.items.find((it) => it.status === 'inActive' && it.storeId)?.storeId && (
                        <Link
                          href={`/store/${tracking.items.find((it) => it.status === 'inActive' && it.storeId)!.storeId}`}
                          className="inline-block text-[11px] font-extrabold text-[var(--brand-primary-hover)] hover:underline no-underline"
                        >
                          تصفح المتجر لاختيار صنف بديل
                        </Link>
                      )}
                    </div>
                  )}

                {tracking.items.map((item) => {
                  const isItemCancelled = item.status === 'inActive';
                  const rowContent = (
                    <div
                      className={`flex items-center justify-between gap-2.5 p-2.5 rounded-2xl border transition-colors ${
                        isItemCancelled
                          ? 'bg-[var(--brand-rose-soft)]/40 border-[var(--brand-rose-border)] opacity-80'
                          : 'bg-[var(--brand-bg)] border-[var(--brand-border)]/70 hover:border-[var(--brand-primary)]/60'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={productImageUrl(item.image || '/placeholder_product.svg', 'thumbnail')}
                          alt={item.title}
                          className={`w-11 h-11 rounded-lg object-contain bg-white border border-[var(--brand-border)] p-0.5 shrink-0 ${
                            isItemCancelled ? 'grayscale' : ''
                          }`}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`text-xs font-bold block truncate ${
                                isItemCancelled
                                  ? 'text-[var(--brand-muted)] line-through'
                                  : 'text-[var(--brand-dark)]'
                              }`}
                            >
                              {item.title}
                            </span>
                            {isItemCancelled && (
                              <span className="px-1.5 py-0.5 rounded-full bg-[var(--brand-rose-soft)] border border-[var(--brand-rose-border)] text-[var(--brand-rose)] text-[10px] font-extrabold shrink-0">
                                ملغي · مسترد
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] text-[var(--brand-muted)] block">
                            {item.storeName} · ×{item.quantity}
                          </span>
                          {isItemCancelled && item.cancellationReason && (
                            <span className="text-[10px] text-[var(--brand-rose)] block">
                              السبب: {item.cancellationReason}
                            </span>
                          )}
                        </div>
                      </div>
                      <span
                        className={`text-xs font-extrabold whitespace-nowrap tabular-nums ${
                          isItemCancelled
                            ? 'text-[var(--brand-muted)] line-through'
                            : 'text-[var(--brand-dark)]'
                        }`}
                      >
                        {(item.price * item.quantity).toLocaleString('en-US')} ₪
                      </span>
                    </div>
                  );

                  if (isItemCancelled) {
                    return item.storeId ? (
                      <Link key={item.id} href={`/store/${item.storeId}`} className="block no-underline">
                        {rowContent}
                      </Link>
                    ) : (
                      <div key={item.id}>{rowContent}</div>
                    );
                  }

                  return item.productId ? (
                    <Link key={item.id} href={`/product/${item.productId}`} className="block no-underline">
                      {rowContent}
                    </Link>
                  ) : (
                    <div key={item.id}>{rowContent}</div>
                  );
                })}
              </div>

              <dl className="m-0 border-t border-[var(--brand-border)] pt-3 space-y-2 text-xs">
                <div className="flex justify-between text-[var(--brand-muted)]">
                  <dt>مجموع المنتجات</dt>
                  <dd className="m-0 font-bold tabular-nums text-[var(--brand-dark)]">
                    {tracking.subtotal.toLocaleString('en-US')} ₪
                  </dd>
                </div>
                {!!tracking.discount && <div className="flex justify-between text-brand-trust">
                  <dt>خصم الكود</dt><dd dir="ltr">−{tracking.discount.toFixed(2)} ₪</dd>
                </div>}
                <div className="flex justify-between text-[var(--brand-muted)]">
                  <dt>أجرة التوصيل</dt>
                  <dd className="m-0 font-bold tabular-nums text-[var(--brand-dark)]">
                    {tracking.deliveryFee.toLocaleString('en-US')} ₪
                  </dd>
                </div>
                <div className="flex justify-between font-extrabold text-[var(--brand-dark)] pt-2.5 border-t border-[var(--brand-border)] text-sm">
                  <dt>الإجمالي</dt>
                  <dd className="m-0 text-base text-[var(--brand-primary-hover)] tabular-nums">
                    {tracking.total.toLocaleString('en-US')} ₪
                  </dd>
                </div>
              </dl>

              <div className="pt-2 border-t border-[var(--brand-border)]/70 flex items-center gap-2 text-xs font-bold text-[var(--brand-trust-deep)]">
                <IconShieldCheck size={15} aria-hidden="true" />
                <span>توصيل مباشر وآمن إلى عنوانك</span>
              </div>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}

export default function TrackingPage() {
  return (
    <Suspense
      fallback={<BrandLoader label="جارٍ تحميل مسار الشحنة..." />}
    >
      <TrackingContent />
    </Suspense>
  );
}

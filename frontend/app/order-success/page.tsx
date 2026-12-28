'use client';

import { OrderTimingBadge } from '@/features/orders/components/OrderTimingBadge';
import { productImageUrl } from '@/shared/lib/productImages';
import { formatOrderVariant } from '@/shared/lib/variantDisplay';
import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { orderService, resolveParcelTotals } from '@/features/orders/services/order.service';
import type { BackendOrder } from '@/features/orders/types/order.types';
import {
  IconCheck,
  IconChevronLeft,
  IconCopy,
  IconPackage,
  IconUser,
} from '@/components/ui/icons';
import { SITE_BRAND } from '@/config/siteConfig';
import { Breadcrumbs } from '@/components/ui/Breadcrumbs';
import { BrandLoader } from '@/components/ui/BrandLoader';

type OrderStage = BackendOrder['status'];

interface OrderItemDisplay {
  id: string;
  productId?: string;
  title: string;
  variantDetails?: string;
  price: number;
  quantity: number;
  image: string;
  storeName: string;
}

interface StoreLinkItem {
  id: string;
  name: string;
}

interface OrderSummaryState {
  orderId: string;
  stage: OrderStage;
  isRestaurant: boolean;
  timing: BackendOrder['orderGroup'];
  isRefunded: boolean;
  paymentMethod: 'wallet' | 'jawwalpay';
  customerName: string;
  address: string;
  phone: string;
  createdAt: string;
  subtotal: number;
  discount?: number;
  deliveryFee: number;
  total: number;
  stores: StoreLinkItem[];
  items: OrderItemDisplay[];
}

function resolveGroupStage(orders: BackendOrder[]): OrderStage {
  if (orders.every((o) => o.status === 'cancelled')) return 'cancelled';
  if (orders.every((o) => o.status === 'delivered')) return 'delivered';
  if (orders.some((o) => o.status === 'in_delivery')) return 'in_delivery';
  if (orders.some((o) => o.status === 'ready')) return 'ready';
  if (orders.some((o) => o.status === 'preparing')) return 'preparing';
  if (orders.some((o) => o.status === 'collected')) return 'collected';
  if (orders.some((o) => o.status === 'collecting')) return 'collecting';
  return 'pending';
}

function getStageStatus(stage: OrderStage): {
  heading: string;
  subline: string;
  stepIndex: number;
} {
  switch (stage) {
    case 'delivered':
      return {
        heading: 'تم تسليم طلبك',
        subline: 'اكتمل التوصيل بنجاح',
        stepIndex: 2,
      };
    case 'in_delivery':
      return {
        heading: 'طلبك في الطريق إليك',
        subline: 'الشحنة مع المندوب الآن',
        stepIndex: 2,
      };
    case 'ready':
      return {
        heading: 'طلبك جاهز في المطعم',
        subline: 'بانتظار استلام المندوب لتوصيله إليك مباشرة',
        stepIndex: 1,
      };
    case 'preparing':
      return {
        heading: 'المطعم يحضّر طلبك الآن',
        subline: 'يتم إعداد وجبتك حالياً وسيتم إشعارك فور جاهزيتها للتوصيل',
        stepIndex: 1,
      };
    case 'collecting':
    case 'collected':
      return {
        heading: 'تم تأكيد طلبك',
        subline: 'يجري تجميع الأصناف من المتاجر تمهيداً للتوصيل',
        stepIndex: 1,
      };
    case 'cancelled':
      return {
        heading: 'تم إلغاء الطلب',
        subline: 'تمت إعادة قيمة الطلب إلى رصيد محفظتك',
        stepIndex: -1,
      };
    default:
      return {
        heading: 'تم استلام طلبك بنجاح',
        subline: 'بدأنا بتجهيز الطلب وسيتواصل معك المندوب عند الخروج للتوصيل',
        stepIndex: 1,
      };
  }
}

function mapOrdersToSummary(
  groupOrders: BackendOrder[],
  gid: string,
  fallbackName?: string,
  fallbackPhone?: string
): OrderSummaryState {
  const first = groupOrders[0];
  const fetchedItems: OrderItemDisplay[] = [];
  const storeMap = new Map<string, StoreLinkItem>();

  for (const ord of groupOrders) {
    const storeObj = typeof ord.storeId === 'object' ? ord.storeId : null;
    const storeId = storeObj?._id ? String(storeObj._id) : String(ord.storeId || '');
    const storeName = storeObj?.name || 'متجر مشارك';
    if (storeId && !storeMap.has(storeId)) {
      storeMap.set(storeId, { id: storeId, name: storeName });
    }

    for (const it of ord.items) {
      fetchedItems.push({
        id: `${ord._id}-${it._id || it.variantId}`,
        productId: it.productId ? String(it.productId) : undefined,
        title: it.productTitle,
        variantDetails: formatOrderVariant(it.variantDetails, ord.storeType ?? storeObj?.storeType),
        price: it.unitPrice,
        quantity: it.quantity,
        image: it.image || '/placeholder_product.svg',
        storeName,
      });
    }
  }

  const { subtotal, deliveryFee, discount, total } = resolveParcelTotals(groupOrders, 0);
  const stage = resolveGroupStage(groupOrders);
  const isRestaurant = groupOrders.some(
    (o) => o.storeType === 'restaurant' || o.storeId?.storeType === 'restaurant'
  );
  const paymentMethod =
    groupOrders.find((o) => o.orderGroup?.paymentMethod)?.orderGroup?.paymentMethod || 'wallet';

  return {
    orderId: gid,
    stage,
    isRestaurant,
    timing: first.orderGroup,
    isRefunded: groupOrders.every((o) => o.paymentStatus === 'refunded') || stage === 'cancelled',
    paymentMethod,
    customerName: first.deliveryRecipientName || fallbackName || 'عميلنا الكريم',
    address: first.deliveryAddress || 'العنوان المسجل',
    phone: first.deliveryPhone || fallbackPhone || '',
    createdAt: first.createdAt,
    subtotal,
    deliveryFee,
    discount,
    total,
    stores: Array.from(storeMap.values()),
    items: fetchedItems,
  };
}

function OrderSuccessContent() {
  const searchParams = useSearchParams();
  const paramOrderId = searchParams.get('orderId')?.trim() || '';
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();

  const [summary, setSummary] = useState<OrderSummaryState | null>(null);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const targetKey = isAuthenticated ? `${user?.id || 'auth'}:${paramOrderId}` : null;

  useEffect(() => {
    if (authLoading || !isAuthenticated || !targetKey) return;
    let active = true;

    const loadOrder = async () => {
      try {
        const res = await orderService.getCustomerOrders({ limit: 50 });
        if (!active) return;

        if (res.success && res.data && Array.isArray(res.data.orders) && res.data.orders.length > 0) {
          const orders = res.data.orders;
          const cleaned = paramOrderId.replace(/^#/, '');
          const matching = cleaned
            ? orders.filter(
                (o) =>
                  String(o.orderGroupId) === cleaned ||
                  String(o._id) === cleaned ||
                  String(o.orderGroupId || o._id)
                    .slice(-8)
                    .toUpperCase() === cleaned.toUpperCase()
              )
            : orders;

          if (matching.length > 0) {
            const first = matching[0];
            const gid = String(first.orderGroupId || first._id);
            const groupOrders = orders.filter((o) => String(o.orderGroupId || o._id) === gid);
            setSummary(mapOrdersToSummary(groupOrders, gid, user?.name, user?.phone));
            return;
          }
        }

        if (paramOrderId) {
          const singleRes = await orderService.getOrderById(paramOrderId.replace(/^#/, ''));
          if (!active) return;
          if (singleRes.success && singleRes.data) {
            const ord = singleRes.data;
            const gid = String(ord.orderGroupId || ord._id);
            setSummary(mapOrdersToSummary([ord], gid, user?.name, user?.phone));
            return;
          }
        }

        setSummary(null);
      } catch {
        if (active) setSummary(null);
      } finally {
        if (active) setLoadedKey(targetKey);
      }
    };

    void loadOrder();

    return () => {
      active = false;
    };
  }, [authLoading, isAuthenticated, paramOrderId, targetKey, user]);

  const isLoading = authLoading || (isAuthenticated && loadedKey !== targetKey);

  if (isLoading) {
    return (
      <div className="min-h-[75vh] bg-[var(--brand-surface-alt)] py-8 px-3.5 min-[801px]:px-6">
        <div className="max-w-[var(--container-max)] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 animate-pulse">
          <div className="lg:col-span-7 h-80 rounded-2xl bg-white border border-[var(--brand-border)]" />
          <div className="lg:col-span-5 h-80 rounded-2xl bg-white border border-[var(--brand-border)]" />
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    const redirectTarget = paramOrderId
      ? `/order-success?orderId=${encodeURIComponent(paramOrderId)}`
      : '/order-success';

    return (
      <div className="min-h-[70vh] bg-[var(--brand-surface-alt)] px-4 py-16">
        <main className="max-w-md mx-auto p-8 rounded-2xl bg-white border border-[var(--brand-border)] text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] flex items-center justify-center mx-auto">
            <IconUser size={22} aria-hidden="true" />
          </div>
          <h1 className="font-alexandria text-lg font-bold text-[var(--brand-dark)] m-0">
            سجّل دخولك لعرض تفاصيل الطلب
          </h1>
          <Link
            href={`/auth/login?redirect=${encodeURIComponent(redirectTarget)}`}
            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-6 rounded-[var(--radius-btn)] bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-sm font-bold no-underline transition-colors"
          >
            <span>تسجيل الدخول</span>
            <IconChevronLeft size={15} aria-hidden="true" />
          </Link>
        </main>
      </div>
    );
  }

  if (!summary) {
    return (
      <div className="min-h-[70vh] bg-[var(--brand-surface-alt)] px-4 py-16">
        <main className="max-w-md mx-auto p-8 rounded-2xl bg-white border border-[var(--brand-border)] text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] flex items-center justify-center mx-auto">
            <IconPackage size={22} aria-hidden="true" />
          </div>
          <h1 className="font-alexandria text-lg font-bold text-[var(--brand-dark)] m-0">
            تعذر العثور على تفاصيل الطلب
          </h1>
          <p className="text-[13px] text-[var(--brand-muted)] m-0">
            يمكنك مراجعة كافة طلباتك وفواتيرها من صفحة الطلبات.
          </p>
          <div className="pt-1 flex items-center justify-center gap-2.5 flex-wrap">
            <Link
              href="/orders"
              className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-5 rounded-[var(--radius-btn)] bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-[13px] font-bold no-underline transition-colors"
            >
              <span>عرض طلباتي</span>
              <IconChevronLeft size={14} aria-hidden="true" />
            </Link>
            <Link
              href="/explore"
              className="inline-flex items-center justify-center min-h-[42px] px-5 rounded-[var(--radius-btn)] bg-white border border-[var(--brand-border)] text-[var(--brand-dark)] text-[13px] font-bold no-underline hover:border-[var(--brand-primary)] transition-colors"
            >
              تصفح المتاجر
            </Link>
          </div>
        </main>
      </div>
    );
  }

  const resolvedOrderId = summary.orderId;
  const cleanDisplayId = resolvedOrderId.startsWith('SD-')
    ? resolvedOrderId.replace('SD-', '').toUpperCase()
    : resolvedOrderId.slice(-8).toUpperCase();

  const statusMeta = getStageStatus(summary.stage);
  const isCancelled = summary.stage === 'cancelled';

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(cleanDisplayId);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const formattedDate = new Date(summary.createdAt).toLocaleDateString('ar-EG', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const adminPhoneHref = SITE_BRAND.adminPhoneHref;

  const steps = ['تم التأكيد', summary.isRestaurant ? 'التحضير بالمطعم' : 'التجهيز والتجميع', 'التوصيل'];

  return (
    <div className="min-h-[80vh] bg-[var(--brand-bg)] text-[var(--brand-dark)] py-6 sm:py-10 pb-24 px-3.5 min-[801px]:px-6 print:bg-white print:py-0">
      <main className="w-full min-w-0 max-w-[var(--container-max)] mx-auto text-right space-y-6">
        <Breadcrumbs items={[{ label: 'الرئيسية', href: '/' }, { label: 'طلباتي', href: '/orders' }, { label: 'تأكيد الطلب' }]} />
        {/* Sadeem V6 Clean Order Confirmation Header */}
        <header className="rounded-[20px] bg-white border border-[#EEEEF4] shadow-[0_3px_14px_rgba(33,28,75,0.04)] p-5 sm:p-6 flex flex-wrap items-start justify-between gap-4 print:shadow-none">
          <div className="flex items-start gap-3.5">
            <span
              className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                isCancelled
                  ? 'bg-[#FFE4E9] text-[var(--brand-rose)]'
                  : 'bg-[#E9F7F3] text-[#147964]'
              }`}
              aria-hidden="true"
            >
              <IconCheck size={20} />
            </span>

            <div className="space-y-1">
              <div className="flex items-center flex-wrap gap-2.5">
                <h1 className="text-xl sm:text-2xl font-extrabold text-[#151731] m-0">
                  {statusMeta.heading}
                </h1>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  aria-label="نسخ رقم الطلب"
                  className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-[#EFEDFF] border border-[#D8D4F9] text-[var(--brand-primary)] hover:bg-[var(--brand-primary)] hover:text-white text-xs font-extrabold cursor-pointer transition-colors"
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
              <p className="text-[13px] text-[#63687C] m-0">
                {statusMeta.subline} · {formattedDate}
              </p>
              <OrderTimingBadge timing={summary.timing} />
            </div>
          </div>

          <div className="flex items-center gap-2 print:hidden">
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[38px] px-4 rounded-full bg-[#FAFAFD] hover:bg-[#EFEDFF] border border-[#DEDCEC] text-xs font-bold text-[#151731] cursor-pointer transition-colors"
            >
              طباعة الفاتورة
            </button>
          </div>
        </header>

        {/* Two-Column Amazon / Stripe Style Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* START COLUMN (7 cols): Status & Structured Order Info */}
          <div className="lg:col-span-7 space-y-5">
            {/* Simple Step Progress */}
            {!isCancelled && (
              <section className="p-5 sm:p-6 rounded-[22px] bg-white border border-[var(--brand-border)] shadow-[0_6px_24px_rgba(13,18,48,0.05)] space-y-4">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-[var(--brand-dark)]">حالة الشحنة</span>
                  <span className="text-[var(--brand-muted)]">
                    {summary.stage === 'delivered'
                      ? 'تم التسليم'
                      : summary.stage === 'in_delivery'
                      ? 'في الطريق'
                      : 'قيد التجهيز'}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {steps.map((label, idx) => {
                    const active = idx <= statusMeta.stepIndex;
                    return (
                      <div key={label} className="space-y-2">
                        <div
                          className={`h-1.5 rounded-full transition-colors ${
                            active ? 'bg-[var(--brand-trust)]' : 'bg-[var(--brand-border)]'
                          }`}
                        />
                        <span
                          className={`text-xs block ${
                            active
                              ? 'font-bold text-[var(--brand-dark)]'
                              : 'text-[var(--brand-muted)]'
                          }`}
                        >
                          {label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Key-Value Details Table (Clean Hairline Dividers — Zero Box Clutter) */}
            <section className="rounded-[22px] bg-white border border-[var(--brand-border)] shadow-[0_6px_24px_rgba(13,18,48,0.05)] px-5 sm:px-6 divide-y divide-[var(--brand-border)] text-[13px]">
              <div className="py-4 grid grid-cols-1 sm:grid-cols-[140px_1fr] gap-1 sm:gap-4">
                <span className="text-[var(--brand-muted)] font-medium">المستلم</span>
                <div className="font-bold text-[var(--brand-dark)]">
                  {summary.customerName}
                  {summary.phone && (
                    <span className="font-normal text-[var(--brand-muted)] font-mono ms-2">
                      · <bdi dir="ltr">{summary.phone}</bdi>
                    </span>
                  )}
                </div>
              </div>

              <div className="py-4 grid grid-cols-1 sm:grid-cols-[140px_1fr] gap-1 sm:gap-4">
                <span className="text-[var(--brand-muted)] font-medium">عنوان التوصيل</span>
                <div className="font-bold text-[var(--brand-dark)] leading-relaxed">
                  {summary.address}
                </div>
              </div>

              <div className="py-4 grid grid-cols-1 sm:grid-cols-[140px_1fr] gap-1 sm:gap-4">
                <span className="text-[var(--brand-muted)] font-medium">الدفع</span>
                <div className="font-bold text-[var(--brand-dark)]">
                  {summary.paymentMethod === 'jawwalpay' ? 'جوال باي (Jawwal Pay)' : `محفظة ${SITE_BRAND.name}`}
                  <span className="text-[var(--brand-trust-deep)] font-semibold ms-2">
                    ({summary.isRefunded ? 'مسترد للمحفظة' : 'مدفوع'})
                  </span>
                </div>
              </div>

              {summary.stores.length > 0 && (
                <div className="py-4 grid grid-cols-1 sm:grid-cols-[140px_1fr] gap-1 sm:gap-4">
                  <span className="text-[var(--brand-muted)] font-medium">المتاجر</span>
                  <div className="flex flex-wrap gap-x-2 gap-y-1 font-bold">
                    {summary.stores.map((st, idx) => (
                      <React.Fragment key={st.id}>
                        <Link
                          href={`/store/${st.id}`}
                          className="text-[var(--brand-dark)] hover:text-[var(--brand-primary-hover)] underline decoration-[var(--brand-border)] underline-offset-4 transition-colors"
                        >
                          {st.name}
                        </Link>
                        {idx < summary.stores.length - 1 && (
                          <span className="text-[var(--brand-muted)] font-normal">،</span>
                        )}
                      </React.Fragment>
                    ))}
                  </div>
                </div>
              )}

              <div className="py-4 grid grid-cols-1 sm:grid-cols-[140px_1fr] gap-1 sm:gap-4">
                <span className="text-[var(--brand-muted)] font-medium">الاستلام والإرجاع</span>
                <div className="text-[var(--brand-dark)] font-medium">
                  <Link
                    href="/returns"
                    className="text-[var(--brand-primary)] hover:text-[var(--brand-primary-hover)] font-bold no-underline print:hidden"
                  >
                    سياسة الاسترجاع والاستبدال
                  </Link>
                </div>
              </div>
            </section>

            {/* Primary Actions */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1 print:hidden">
              <div className="flex items-center flex-wrap gap-2.5">
                <Link
                  href={`/tracking?orderId=${encodeURIComponent(resolvedOrderId)}`}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-6 rounded-full bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-[13px] font-extrabold transition-colors no-underline shadow-[var(--shadow-cta)]"
                >
                  <span>تتبع الشحنة</span>
                  <IconChevronLeft size={15} aria-hidden="true" />
                </Link>

                <Link
                  href="/orders"
                  className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-full bg-white border border-[var(--brand-border)] hover:border-[var(--brand-primary)] text-[var(--brand-dark)] text-[13px] font-bold transition-colors no-underline"
                >
                  عرض طلباتي
                </Link>
              </div>

              {adminPhoneHref && (
                <a
                  href={adminPhoneHref}
                  className="text-xs font-bold text-[var(--brand-muted)] hover:text-[var(--brand-primary-hover)] underline underline-offset-4 transition-colors"
                >
                  التواصل مع الإدارة ({SITE_BRAND.adminPhone})
                </a>
              )}
            </div>
          </div>

          {/* END COLUMN (5 cols): Clean Itemized Summary Card */}
          <aside
            aria-label="ملخص الطلب"
            className="lg:col-span-5 rounded-[20px] bg-white border border-[#EEEEF4] shadow-[0_3px_14px_rgba(33,28,75,0.05)] p-5 sm:p-6 space-y-5"
          >
            <div className="flex items-center justify-between pb-3.5 border-b border-[#EEEEF4]">
              <h2 className="font-alexandria text-base font-bold text-[var(--brand-dark)] m-0">
                المنتجات ({summary.items.length})
              </h2>
              <span className="font-mono text-xs text-[var(--brand-muted)]" dir="ltr">
                #{cleanDisplayId}
              </span>
            </div>

            <ul className="m-0 p-0 list-none divide-y divide-[var(--brand-border)]">
              {summary.items.map((item) => {
                const row = (
                  <div className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3 group">
                    <div className="flex items-start gap-3 min-w-0">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={productImageUrl(item.image, 'thumbnail')}
                        alt={item.title}
                        className="w-13 h-13 rounded-xl object-contain bg-[var(--brand-bg)] border border-[var(--brand-border)] p-1 shrink-0"
                      />
                      <div className="min-w-0 space-y-0.5">
                        <span className="text-[13px] font-bold text-[var(--brand-dark)] group-hover:text-[var(--brand-primary-hover)] transition-colors block truncate">
                          {item.title}
                        </span>
                        <span className="text-xs text-[var(--brand-muted)] block truncate">
                          {item.storeName}
                          {item.variantDetails ? ` · ${item.variantDetails}` : ''}
                        </span>
                        <span className="text-[11px] text-[var(--brand-muted)] block tabular-nums">
                          الكمية: {item.quantity}
                        </span>
                      </div>
                    </div>

                    <strong className="text-[13px] font-extrabold text-[var(--brand-dark)] whitespace-nowrap tabular-nums pt-0.5">
                      {(item.price * item.quantity).toLocaleString('en-US')} ₪
                    </strong>
                  </div>
                );

                return (
                  <li key={item.id}>
                    {item.productId ? (
                      <Link href={`/product/${item.productId}`} className="block no-underline">
                        {row}
                      </Link>
                    ) : (
                      row
                    )}
                  </li>
                );
              })}
            </ul>

            {summary.subtotal > 0 && (
              <dl className="m-0 pt-4 border-t border-[var(--brand-border)] space-y-2.5 text-[13px]">
                <div className="flex justify-between">
                  <dt className="text-[var(--brand-muted)]">مجموع المنتجات</dt>
                  <dd className="m-0 font-bold text-[var(--brand-dark)] tabular-nums">
                    {summary.subtotal.toLocaleString('en-US')} ₪
                  </dd>
                </div>
                {!!summary.discount && <div className="flex justify-between text-brand-trust">
                  <dt>خصم الكود</dt><dd dir="ltr">−{summary.discount.toFixed(2)} ₪</dd>
                </div>}
                <div className="flex justify-between">
                  <dt className="text-[var(--brand-muted)]">أجرة التوصيل</dt>
                  <dd className="m-0 font-bold text-[var(--brand-dark)] tabular-nums">
                    {summary.deliveryFee.toLocaleString('en-US')} ₪
                  </dd>
                </div>
                <div className="flex justify-between items-baseline pt-3 border-t border-[var(--brand-border)]">
                  <dt className="text-sm font-extrabold text-[var(--brand-dark)]">
                    {summary.isRefunded ? 'المبلغ المسترد' : 'الإجمالي'}
                  </dt>
                  <dd className="m-0 text-lg font-extrabold text-[var(--brand-dark)] tabular-nums">
                    {summary.total.toLocaleString('en-US')} ₪
                  </dd>
                </div>
              </dl>
            )}
          </aside>
        </div>
      </main>
    </div>
  );
}

export default function OrderSuccessPage() {
  return (
    <Suspense
      fallback={<BrandLoader label="جارٍ تحميل تفاصيل الطلب..." />}
    >
      <OrderSuccessContent />
    </Suspense>
  );
}

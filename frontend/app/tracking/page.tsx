'use client';

import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { orderService } from '@/features/orders/services/order.service';

interface TrackingItem {
  id: string;
  title: string;
  price: number;
  quantity: number;
  image: string;
  storeName: string;
  storeCity: string;
}

interface TrackingData {
  orderId: string;
  status: 'pending' | 'delivered' | 'cancelled';
  createdAt: string;
  customerName: string;
  phone: string;
  address: string;
  paymentMethod: string;
  items: TrackingItem[];
  subtotal: number;
  deliveryFee: number;
  total: number;
}

function TrackingContent() {
  const searchParams = useSearchParams();
  const paramOrderId = searchParams.get('orderId');
  const { user } = useAuth();

  const [tracking, setTracking] = useState<TrackingData | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;

    orderService
      .getCustomerOrders({ limit: 100 })
      .then((res) => {
        if (!active) return;
        if (res.success && res.data && Array.isArray(res.data.orders)) {
          const ordersList = res.data.orders;
          let matchedOrders = ordersList;

          if (paramOrderId) {
            matchedOrders = ordersList.filter(
              (o) => o.orderGroupId === paramOrderId || o._id === paramOrderId
            );
          }

          if (matchedOrders.length > 0) {
            const first = matchedOrders[0];
            const gid = first.orderGroupId || first._id;
            const groupOrders = ordersList.filter((o) => (o.orderGroupId || o._id) === gid);

            const groupItems: TrackingItem[] = [];
            for (const ord of groupOrders) {
              const sName = typeof ord.storeId === 'object' ? ord.storeId.name : 'متجر معتمد';
              for (const it of ord.items) {
                groupItems.push({
                  id: it._id || it.variantId,
                  title: it.productTitle,
                  price: it.unitPrice,
                  quantity: it.quantity,
                  image: it.image || '/placeholder_product.svg',
                  storeName: sName,
                  storeCity: 'المحافظة الوسطى',
                });
              }
            }

            const subtotal = groupOrders.reduce((sum, o) => sum + o.subtotal, 0);
            const allDelivered = groupOrders.every((o) => o.status === 'delivered');
            const allCancelled = groupOrders.every((o) => o.status === 'cancelled');
            const status = allCancelled ? 'cancelled' : allDelivered ? 'delivered' : 'pending';

            setTracking({
              orderId: gid,
              status,
              createdAt: first.createdAt,
              customerName: user?.name || 'الزبون الكريم',
              phone: first.deliveryPhone || user?.phone || '',
              address: first.deliveryAddress || 'المحافظة الوسطى',
              paymentMethod: 'wallet',
              items: groupItems,
              subtotal,
              deliveryFee: 10,
              total: subtotal + 10,
            });
          } else {
            setTracking(null);
          }
        } else {
          setTracking(null);
        }
      })
      .catch(() => {
        if (active && !paramOrderId) setTracking(null);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [paramOrderId, user]);

  if (isLoading) {
    return (
      <main className="max-w-[var(--container-max)] mx-auto px-4 py-20 text-center font-almarai">
        <div className="w-10 h-10 rounded-full border-2 border-brand-primary border-t-transparent animate-spin mx-auto mb-4" />
        <p className="text-xs sm:text-sm text-brand-muted">جاري تحميل تفاصيل تتبع الشحنة الموحدة...</p>
      </main>
    );
  }

  if (!tracking) {
    return (
      <main className="max-w-[52rem] mx-auto px-4 py-16 text-center font-almarai">
        <div className="p-8 rounded-[16px] bg-brand-surface border border-brand-border shadow-card space-y-4">
          <div className="w-12 h-12 rounded-full bg-brand-primary-soft text-brand-primary flex items-center justify-center mx-auto">
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
            </svg>
          </div>
          <h1 className="font-alexandria text-lg sm:text-xl font-bold text-brand-dark m-0">لم يتم العثور على شحنة</h1>
          <p className="text-xs sm:text-sm text-brand-muted max-w-md mx-auto leading-relaxed">
            لم نعثر على تفاصيل شحنة مسجلة برقم المعرف الحالي. يمكنك استعراض سجل طلباتك المسجلة لمتابعتها.
          </p>
          <div className="pt-1">
            <Link
              href="/orders"
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-5 rounded-[8px] bg-brand-primary hover:bg-brand-primary-hover text-white text-xs sm:text-sm font-bold no-underline transition-colors"
            >
              <span>انتقل إلى قائمة طلباتي</span>
              <span>←</span>
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const cleanDisplayId = tracking.orderId.length > 8
    ? tracking.orderId.slice(-8).toUpperCase()
    : tracking.orderId;

  const isDelivered = tracking.status === 'delivered';
  const isCancelled = tracking.status === 'cancelled';

  return (
    <div className="min-h-screen bg-brand-bg text-brand-dark font-almarai">
      <main className="max-w-[var(--container-max)] mx-auto px-4 py-5 sm:py-7 pb-24 text-right space-y-5">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-brand-border">
          <div>
            <h1 className="font-alexandria text-xl sm:text-2xl font-bold text-brand-dark m-0">تتبع الشحنة الموحدة</h1>
            <p className="text-xs sm:text-sm text-brand-muted m-0 mt-1">
              رقم الطلب: <strong className="text-brand-dark font-mono">#{cleanDisplayId}</strong> · وجهة التسليم: {tracking.address}
            </p>
          </div>

          <Link
            href="/orders"
            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-[8px] bg-brand-surface border border-brand-border text-xs sm:text-sm font-bold text-brand-dark hover:text-brand-primary hover:border-brand-primary transition-colors no-underline"
          >
            <span>←</span>
            <span>العودة للطلبات</span>
          </Link>
        </header>

        {/* Three-step flow indicator */}
        <nav className="flex items-center justify-center gap-2 sm:gap-3 select-none text-xs font-bold" aria-label="مراحل إتمام الطلب">
          <Link href="/cart" className="inline-flex items-center gap-1.5 text-brand-trust no-underline">
            <span className="w-5 h-5 rounded-full bg-brand-trust-soft text-brand-trust border border-brand-trust flex items-center justify-center text-[10px]">
              ✓
            </span>
            <span>السلة</span>
          </Link>

          <div className="w-6 sm:w-8 h-[1px] bg-brand-border" />

          <Link href="/checkout" className="inline-flex items-center gap-1.5 text-brand-trust no-underline">
            <span className="w-5 h-5 rounded-full bg-brand-trust-soft text-brand-trust border border-brand-trust flex items-center justify-center text-[10px]">
              ✓
            </span>
            <span>الشحن والسداد</span>
          </Link>

          <div className="w-6 sm:w-8 h-[1px] bg-brand-border" />

          <div className="inline-flex items-center gap-1.5 text-brand-primary font-extrabold">
            <span className="w-5 h-5 rounded-full bg-brand-primary text-white flex items-center justify-center text-[10px]">
              3
            </span>
            <span>التتبع والاستلام</span>
          </div>
        </nav>

        {/* Responsive Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Main Column */}
          <div className="lg:col-span-7 xl:col-span-8 space-y-5">
            {/* Timeline Hero */}
            <section className="p-5 sm:p-6 rounded-[16px] bg-brand-surface border border-brand-border shadow-card flex flex-col gap-4">
              <div className="flex items-center justify-between flex-wrap gap-2 pb-3 border-b border-brand-border">
                <div className="flex items-center gap-2 text-xs font-extrabold text-brand-dark">
                  <span className="font-mono">طلب #{cleanDisplayId}</span>
                  <span>·</span>
                  <span className="px-2.5 py-0.5 rounded-full bg-brand-trust-soft text-brand-trust border border-brand-trust-border text-[11px]">
                    سداد محفظة معتمد ✓
                  </span>
                </div>
                <span className="text-[11px] font-bold text-brand-primary bg-brand-primary-soft px-2.5 py-0.5 rounded-full border border-brand-primary-border">
                  توصيل {tracking.deliveryFee} ₪ موحد
                </span>
              </div>

              {isCancelled ? (
                <div className="p-4 rounded-[12px] bg-brand-rose-soft border border-brand-rose-border text-brand-rose space-y-1">
                  <strong className="text-sm font-bold block">هذا الطلب ملغي ومسترد</strong>
                  <p className="text-xs m-0 opacity-90">
                    تم إلغاء الشحنة الموحدة وأعيد كامل المبلغ تلقائياً إلى رصيد محفظتك الرقمية في سَدِيم.
                  </p>
                </div>
              ) : isDelivered ? (
                <div className="p-4 rounded-[12px] bg-brand-trust-soft border border-brand-trust-border text-brand-trust space-y-1">
                  <strong className="text-sm font-bold block">تم تسليم الشحنة بنجاح ✓</strong>
                  <p className="text-xs m-0 opacity-90">
                    سُلم الطرد الموحد بالكامل للمستلم وجرى فحص محتويات المتاجر بنجاح.
                  </p>
                </div>
              ) : (
                <div>
                  <h2 className="font-alexandria text-base sm:text-xl font-bold text-brand-primary-hover m-0">
                    طردك قيد التجهيز بالمستودع المركزي
                  </h2>
                  <p className="text-xs sm:text-sm text-brand-muted mt-1 m-0 leading-relaxed">
                    يجري فرز المنتجات من المتاجر المحلية تمهيداً للتسليم الميداني المباشر.
                  </p>
                </div>
              )}

              {/* 4-Stage Stepper */}
              {!isCancelled && (
                <div className="relative py-4">
                  <div className="relative z-10 grid grid-cols-4 text-center">
                    {[
                      { num: '1', label: 'تم التأكيد', complete: true, current: false },
                      { num: '2', label: 'تجميع الطرد', complete: isDelivered, current: !isDelivered },
                      { num: '3', label: 'مع المندوب', complete: isDelivered, current: false },
                      { num: '4', label: 'الاستلام', complete: isDelivered, current: isDelivered },
                    ].map((st, idx) => (
                      <div key={st.num} className="relative flex flex-col items-center gap-2">
                        {idx < 3 && (
                          <span
                            aria-hidden="true"
                            className={`absolute top-[14px] right-1/2 w-full h-[2px] ${
                              st.complete ? 'bg-brand-primary-hover' : 'bg-brand-border'
                            }`}
                          />
                        )}
                        <div
                          className={`relative z-10 w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center text-xs font-bold ${
                            st.complete
                              ? 'bg-brand-primary-hover text-white'
                              : st.current
                              ? 'bg-brand-primary-soft border-[3px] border-brand-primary-hover text-brand-primary-hover'
                              : 'bg-brand-surface border-2 border-brand-border text-brand-muted'
                          }`}
                        >
                          {st.complete ? '✓' : st.num}
                        </div>
                        <span
                          className={`text-[11px] sm:text-xs ${
                            st.current
                              ? 'font-extrabold text-brand-primary-hover'
                              : st.complete
                              ? 'font-bold text-brand-dark'
                              : 'text-brand-muted'
                          }`}
                        >
                          {st.label}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* Courier & Destination */}
            <section className="p-5 sm:p-6 rounded-[16px] bg-brand-surface border border-brand-border shadow-card flex flex-col gap-4">
              <div className="flex items-center justify-between flex-wrap gap-3">
                <div className="flex items-center gap-3">
                  <div className="relative w-11 h-11 rounded-full bg-brand-primary-soft border border-brand-primary-border flex items-center justify-center text-brand-primary">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                      <circle cx="12" cy="7" r="4" />
                    </svg>
                    <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-brand-trust text-white text-[9px] font-black flex items-center justify-center ring-2 ring-brand-surface">✓</span>
                  </div>
                  <div>
                    <span className="text-xs sm:text-sm font-extrabold text-brand-dark block">مندوب سَدِيم المعتمد</span>
                    <span className="text-xs text-brand-muted block mt-0.5">التوصيل الميداني للمحافظة الوسطى</span>
                  </div>
                </div>

                <a
                  href={`https://wa.me/970599123456?text=${encodeURIComponent(`مرحباً سَدِيم، بخصوص طرد رقم #${cleanDisplayId}`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-[8px] bg-brand-trust hover:opacity-90 text-white text-xs sm:text-sm font-bold transition-opacity no-underline"
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                    <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
                  </svg>
                  <span>واتساب التنسيق</span>
                </a>
              </div>

              <div className="border-t border-brand-border pt-3 flex items-center gap-2.5 text-xs sm:text-sm">
                <div className="w-8 h-8 rounded-[8px] bg-brand-bg text-brand-primary flex items-center justify-center shrink-0">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                    <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                    <circle cx="12" cy="10" r="3" />
                  </svg>
                </div>
                <div className="text-brand-dark">
                  <span className="font-extrabold">عنوان التسليم:</span>
                  <span className="text-brand-muted"> {tracking.address}</span>
                </div>
              </div>
            </section>
          </div>

          {/* Sidebar */}
          <aside className="lg:col-span-5 xl:col-span-4 space-y-4" aria-label="تفاصيل الطلب والضمان">
            <div className="p-3.5 rounded-[12px] bg-brand-trust-soft border border-brand-trust-border flex items-start gap-2.5 text-xs text-brand-dark leading-relaxed">
              <span className="text-brand-trust shrink-0 mt-0.5">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3">
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                </svg>
              </span>
              <span>
                حق المعاينة والفحص عند الباب مكفول بالكامل، مع إمكانية استبدال فوري أو استرداد للمحفظة.
              </span>
            </div>

            <div className="p-5 rounded-[16px] bg-brand-surface border border-brand-border shadow-card flex flex-col gap-3">
              <div className="flex items-center justify-between pb-2.5 border-b border-brand-border">
                <span className="text-xs sm:text-sm font-extrabold text-brand-dark">
                  محتويات الطرد ({tracking.items.length} أصناف)
                </span>
                <span className="text-sm font-extrabold text-brand-primary tabular-nums">{tracking.total} ₪</span>
              </div>

              <div className="space-y-2.5">
                {tracking.items.map((item, idx) => (
                  <div key={idx} className="flex items-center justify-between gap-2.5 p-2 rounded-[10px] bg-brand-bg border border-brand-border">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={item.image || '/placeholder_product.svg'}
                        alt={item.title}
                        className="w-10 h-10 rounded-[8px] object-contain bg-brand-card border border-brand-border p-0.5 shrink-0"
                      />
                      <div className="min-w-0">
                        <span className="text-xs font-bold text-brand-dark block truncate" title={item.title}>
                          {item.title}
                        </span>
                        <span className="text-[11px] text-brand-muted block">
                          {item.storeName} · الكمية: {item.quantity}
                        </span>
                      </div>
                    </div>
                    <span className="text-xs font-extrabold text-brand-dark whitespace-nowrap tabular-nums">
                      {item.price * item.quantity} ₪
                    </span>
                  </div>
                ))}
              </div>

              <div className="border-t border-brand-border pt-3 space-y-1.5 text-xs">
                <div className="flex justify-between text-brand-muted">
                  <span>مجموع المنتجات:</span>
                  <span className="tabular-nums text-brand-dark">{tracking.subtotal} ₪</span>
                </div>
                <div className="flex justify-between text-brand-muted">
                  <span>أجر طرد سَدِيم الموحد:</span>
                  <span className="tabular-nums text-brand-dark">{tracking.deliveryFee} ₪</span>
                </div>
                <div className="flex justify-between font-extrabold text-brand-dark pt-2 border-t border-brand-border text-sm">
                  <span>المبلغ الإجمالي:</span>
                  <span className="text-brand-primary tabular-nums">{tracking.total} ₪</span>
                </div>
              </div>

              <div className="pt-1 text-center">
                <Link
                  href="/orders"
                  className="inline-flex items-center justify-center gap-1.5 min-h-[44px] w-full rounded-[8px] bg-brand-surface border border-brand-border text-xs font-bold text-brand-dark hover:border-brand-primary hover:text-brand-primary transition-colors no-underline"
                >
                  <span>الاطلاع على جميع طلباتي</span>
                  <span>←</span>
                </Link>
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
      fallback={
        <div className="text-center py-16 text-xs text-brand-muted font-almarai">
          جاري تحميل تفاصيل الشحنة الموحدة...
        </div>
      }
    >
      <TrackingContent />
    </Suspense>
  );
}

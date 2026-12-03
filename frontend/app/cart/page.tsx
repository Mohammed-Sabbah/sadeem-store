'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useCart } from '@/context/CartContext';
import { cartOptions } from '@/features/cart/cart.types';
import { useAuth } from '@/context/AuthContext';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { useToast } from '@/components/ui/toast';

export default function CartPage() {
  const {
    items,
    updateQuantity,
    removeFromCart,
    totalItems,
    subtotal,
    deliveryFee,
    grandTotal,
    status,
    error,
    canCheckout,
    refreshCart,
  } = useCart();
  const { isAuthenticated } = useAuth();
  const { success: toastSuccess, error: toastError } = useToast();
  const checkoutHref = isAuthenticated ? '/checkout' : '/auth/login?redirect=/checkout';

  const [couponOpen, setCouponOpen] = useState(false);
  const [couponCode, setCouponCode] = useState('');
  const [discount, setDiscount] = useState(0);
  const [isDockedHidden, setIsDockedHidden] = useState(false);

  const summaryBtnRef = useRef<HTMLAnchorElement | null>(null);

  useEffect(() => {
    if (!summaryBtnRef.current) return;
    if (typeof window === 'undefined' || !('IntersectionObserver' in window)) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          setIsDockedHidden(entry.isIntersecting);
        });
      },
      { threshold: 0.15 }
    );

    observer.observe(summaryBtnRef.current);
    return () => observer.disconnect();
  }, [items.length]);

  const applyCoupon = (codeOverride?: string) => {
    const code = (codeOverride || couponCode).trim().toUpperCase();
    if (!code) {
      toastError('يرجى إدخال رمز الخصم أولاً');
      return;
    }
    if (code === 'SADEEM10' || code === 'SADEEM' || code === 'GAZA' || code === 'CANAAN10') {
      setDiscount(15);
      setCouponCode(code);
      toastSuccess('تم تفعيل قسيمة سَدِيم وتطبيق خصم 15 ₪');
      setTimeout(() => setCouponOpen(false), 350);
    } else {
      toastError('عذراً، رمز الخصم غير صالح أو منتهي الصلاحية');
    }
  };

  const removeCoupon = () => {
    setDiscount(0);
    setCouponCode('');
    toastSuccess('تمت إزالة قسيمة الخصم');
  };

  const handleRemove = async (
    id: string,
    title: string,
    variantId?: string,
    color?: string,
    size?: string
  ) => {
    const result = await removeFromCart(id, variantId, color, size);
    if (!result.success) {
      toastError(result.message || 'تعذر إزالة الصنف');
      return;
    }
    toastSuccess(`تمت إزالة "${title}" من السلة`);
  };

  const finalTotal = Math.max(0, grandTotal - discount);

  return (
    <>
      <main className="max-w-[var(--container-max)] mx-auto px-4 min-[801px]:px-8 py-5 min-[801px]:py-7 pb-28 min-[801px]:pb-12 text-right font-almarai w-full">
        {/* Heading Row (CART-DEMO-02) */}
        <div className="flex items-center justify-between flex-wrap gap-x-3 gap-y-1 mb-4 min-[801px]:mb-5">
          <div>
            <h1 className="font-alexandria text-[22px] min-[801px]:text-[26px] font-bold leading-[1.4] text-brand-dark m-0">
              سلة المشتريات
            </h1>
            {items.length > 0 && (
              <p className="text-xs sm:text-sm text-brand-muted m-0 mt-0.5" role="status">
                {totalItems} {totalItems === 1 ? 'قطعة' : 'قطع'}
              </p>
            )}
          </div>
          <Link
            href="/explore"
            className="inline-flex items-center gap-1.5 min-h-[44px] text-xs sm:text-sm font-bold text-brand-primary-hover hover:underline underline-offset-4 no-underline"
          >
            <span>متابعة التسوّق</span>
            <span aria-hidden="true">←</span>
          </Link>
        </div>

        {/* Loading State */}
        {status === 'loading' && items.length === 0 && (
          <div className="grid grid-cols-1 min-[801px]:grid-cols-[minmax(0,1fr)_clamp(17.5rem,34%,24rem)] gap-6 animate-pulse" aria-busy="true">
            <div className="rounded-[14px] border border-brand-border bg-white p-4 space-y-4">
              {[1, 2].map((n) => (
                <div key={n} className="flex gap-3 items-center">
                  <div className="w-20 h-20 rounded-[8px] bg-[#E9ECF2] shrink-0" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 w-2/3 bg-[#E9ECF2] rounded" />
                    <div className="h-3 w-1/3 bg-[#E9ECF2] rounded" />
                  </div>
                </div>
              ))}
            </div>
            <div className="rounded-[14px] border border-brand-border bg-white p-6 space-y-3">
              <div className="h-5 w-1/2 bg-[#E9ECF2] rounded" />
              <div className="h-4 w-full bg-[#E9ECF2] rounded" />
              <div className="h-11 w-full bg-[#E9ECF2] rounded-[8px]" />
            </div>
          </div>
        )}

        {/* Error Banner */}
        {error && (
          <div
            role="alert"
            className="mb-4 rounded-[12px] border border-brand-rose-border bg-brand-rose-soft p-3.5 text-xs sm:text-sm text-brand-rose font-bold flex items-center justify-between gap-3"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={() => void refreshCart()}
              className="min-h-[36px] px-3 rounded-[8px] bg-white border border-brand-rose-border text-brand-rose text-xs font-bold underline cursor-pointer"
            >
              إعادة المحاولة
            </button>
          </div>
        )}

        {/* Main Cart Layout */}
        {items.length > 0 ? (
          <div className="grid grid-cols-1 min-[801px]:grid-cols-[minmax(0,1fr)_clamp(17.5rem,34%,24rem)] items-start gap-4 min-[801px]:gap-6">
            {/* Single Bordered List with Row Dividers (CART-DEMO-02) */}
            <ul
              role="list"
              aria-label="المنتجات في السلة"
              className="m-0 px-3 min-[1024px]:px-4 list-none rounded-[14px] border border-brand-border bg-white divide-y divide-brand-border"
            >
              {items.map(
                (
                  {
                    product,
                    quantity,
                    selectedColor,
                    selectedSize,
                    selectedVariantId,
                    unavailableReason,
                    priceChanged,
                  },
                  idx
                ) => {
                  const itemKey = `${product.id}-${selectedVariantId || ''}-${selectedSize || ''}-${selectedColor || ''}-${idx}`;
                  const options = cartOptions({ product, selectedColor, selectedSize });
                  const unitPrice = product.price || 0;
                  const lineTotal = unitPrice * quantity;

                  return (
                    <li
                      key={itemKey}
                      className="grid grid-cols-[68px_minmax(0,1fr)] min-[1024px]:grid-cols-[80px_minmax(0,1fr)_auto] items-start min-[1024px]:items-center gap-x-3 gap-y-2 min-[1024px]:gap-4 py-3 min-[1024px]:py-4"
                    >
                      {/* Thumbnail */}
                      <div className="aspect-square overflow-hidden border border-brand-border rounded-[8px] bg-brand-bg">
                        <img
                          src={(product.image && product.image.trim()) || '/placeholder_product.svg'}
                          alt={product.title}
                          width={80}
                          height={80}
                          className="block w-full h-full object-contain"
                        />
                      </div>

                      {/* Item Info */}
                      <div className="min-w-0">
                        <h2 className="m-0 text-[15px] sm:text-base font-bold leading-[1.45] text-brand-dark">
                          <Link
                            href={`/product/${product.id}`}
                            className="text-inherit hover:underline underline-offset-3 no-underline"
                          >
                            {product.title}
                          </Link>
                        </h2>
                        <p className="m-0 mt-0.5 text-xs text-brand-muted truncate">
                          {product.vendor?.name || 'متجر معتمد'}
                          {product.vendor?.city ? ` · ${product.vendor.city}` : ''}
                        </p>

                        <div className="flex flex-wrap gap-x-3 gap-y-0.5 mt-1 text-xs">
                          {options.length > 0 && (
                            <p className="m-0 font-bold text-brand-dark">
                              {options.map(([name, value]) => `${name}: ${value}`).join(' · ')}
                            </p>
                          )}
                          <p className="m-0 text-brand-muted">
                            <bdi>{unitPrice.toLocaleString('en-US')} ₪</bdi> للقطعة
                          </p>
                        </div>

                        {unavailableReason && (
                          <p role="alert" className="m-0 mt-1 text-xs font-bold text-brand-rose">
                            {unavailableReason}
                          </p>
                        )}
                        {priceChanged && (
                          <p role="status" className="m-0 mt-1 text-xs font-bold text-brand-primary-hover">
                            تغيّر السعر، المعروض هو السعر الحالي
                          </p>
                        )}
                      </div>

                      {/* Quantity & Line Total Actions */}
                      <div className="col-span-2 min-[1024px]:col-span-1 flex min-[1024px]:grid min-[1024px]:grid-cols-[auto_6.5rem] items-center justify-between gap-2 min-[1024px]:gap-4">
                        <div
                          role="group"
                          aria-label={`كمية ${product.title}`}
                          className="inline-grid grid-cols-[44px_minmax(24px,auto)_44px] items-center border border-brand-border rounded-[8px] text-center bg-white"
                        >
                          <button
                            type="button"
                            aria-label="تقليل الكمية"
                            disabled={quantity <= 1 || status !== 'ready'}
                            onClick={() =>
                              updateQuantity(
                                product.id,
                                quantity - 1,
                                selectedVariantId,
                                selectedColor,
                                selectedSize
                              )
                            }
                            className="min-h-[44px] min-w-[44px] p-0 border-0 rounded-[7px] bg-transparent text-brand-dark hover:bg-brand-bg active:bg-brand-primary-soft disabled:text-brand-muted disabled:opacity-50 font-bold text-lg cursor-pointer"
                          >
                            −
                          </button>
                          <bdi className="text-sm font-extrabold text-brand-dark tabular-nums">
                            {quantity}
                          </bdi>
                          <button
                            type="button"
                            aria-label="زيادة الكمية"
                            disabled={status !== 'ready'}
                            onClick={() =>
                              updateQuantity(
                                product.id,
                                quantity + 1,
                                selectedVariantId,
                                selectedColor,
                                selectedSize
                              )
                            }
                            className="min-h-[44px] min-w-[44px] p-0 border-0 rounded-[7px] bg-transparent text-brand-dark hover:bg-brand-bg active:bg-brand-primary-soft disabled:text-brand-muted disabled:opacity-50 font-bold text-lg cursor-pointer"
                          >
                            +
                          </button>
                        </div>

                        <div className="flex min-[1024px]:flex-col items-center min-[1024px]:items-end justify-end gap-x-3 gap-y-0">
                          <strong className="text-base font-extrabold text-brand-dark tabular-nums">
                            <bdi>{lineTotal.toLocaleString('en-US')} ₪</bdi>
                          </strong>
                          <button
                            type="button"
                            onClick={() =>
                              handleRemove(
                                product.id,
                                product.title,
                                selectedVariantId,
                                selectedColor,
                                selectedSize
                              )
                            }
                            className="min-h-[44px] min-w-[44px] px-1 border-0 bg-transparent text-xs text-brand-muted hover:text-brand-dark underline underline-offset-3 cursor-pointer"
                          >
                            حذف
                          </button>
                        </div>
                      </div>
                    </li>
                  );
                }
              )}
            </ul>

            {/* Order Summary Card */}
            <aside
              aria-label="ملخص الطلب"
              className="rounded-[14px] border border-brand-border bg-white p-4 sm:p-6 grid gap-3 sm:gap-4 min-[801px]:sticky min-[801px]:top-24"
            >
              <h2 className="m-0 text-base sm:text-lg font-extrabold text-brand-dark">
                ملخص الطلب
              </h2>

              <dl className="m-0 grid gap-2 sm:gap-3 text-xs sm:text-sm">
                <div className="flex items-baseline justify-between gap-2">
                  <dt className="text-brand-muted">مجموع المنتجات</dt>
                  <dd className="m-0 font-bold text-brand-dark tabular-nums">
                    <bdi>{subtotal.toLocaleString('en-US')} ₪</bdi>
                  </dd>
                </div>

                <div className="flex items-baseline justify-between gap-2">
                  <dt className="text-brand-muted">التوصيل الموحد للوسطى</dt>
                  <dd className="m-0 font-bold text-brand-dark tabular-nums">
                    <bdi>{deliveryFee.toLocaleString('en-US')} ₪</bdi>
                  </dd>
                </div>

                {discount > 0 && (
                  <div className="flex items-baseline justify-between gap-2 text-brand-primary-hover">
                    <dt>خصم قسيمة سَدِيم</dt>
                    <dd className="m-0 font-extrabold tabular-nums">
                      <bdi>-{discount} ₪</bdi>
                    </dd>
                  </div>
                )}

                <div className="flex items-baseline justify-between gap-2 pt-2.5 border-t border-brand-border font-extrabold">
                  <dt className="text-brand-dark text-sm sm:text-base">الإجمالي المستحق</dt>
                  <dd className="m-0 text-xl sm:text-[22px] font-extrabold text-brand-dark tabular-nums">
                    <bdi>{finalTotal.toLocaleString('en-US')} ₪</bdi>
                  </dd>
                </div>
              </dl>

              {/* Coupon Trigger */}
              <button
                type="button"
                onClick={() => setCouponOpen(true)}
                className={`w-full min-h-[44px] px-3 py-2 rounded-[8px] border border-dashed text-xs font-bold flex items-center justify-between transition-colors cursor-pointer ${
                  discount > 0
                    ? 'bg-brand-primary-soft border-brand-primary text-brand-primary-hover'
                    : 'bg-brand-bg border-brand-border text-brand-dark hover:border-brand-primary'
                }`}
              >
                <span>
                  {discount > 0 ? `قسيمة مفعّلة (وفرت ${discount} ₪)` : 'هل لديك قسيمة خصم؟'}
                </span>
                <span>{discount > 0 ? 'تعديل' : 'إدخال'}</span>
              </button>

              <p className="m-0 text-xs text-brand-muted leading-[1.55]">
                تُجمع منتجاتك من مختلف المتاجر في طرد موحد مع حق المعاينة عند الاستلام.
              </p>

              <Link
                ref={summaryBtnRef}
                href={canCheckout ? checkoutHref : '#'}
                aria-disabled={!canCheckout}
                onClick={(event) => {
                  if (!canCheckout) event.preventDefault();
                }}
                className={`inline-flex items-center justify-center min-h-[48px] px-4 rounded-[8px] bg-brand-primary hover:bg-brand-primary-hover text-white text-sm sm:text-base font-bold transition-colors no-underline ${
                  !canCheckout ? 'opacity-50 pointer-events-none' : ''
                }`}
              >
                إتمام الطلب
              </Link>
            </aside>
          </div>
        ) : status === 'ready' && !error ? (
          /* Empty Cart State (CART-DEMO-02) */
          <section
            aria-labelledby="cart-empty-title"
            className="rounded-[14px] border border-brand-border bg-white py-10 px-4 max-w-lg mx-auto my-6 grid justify-items-center gap-3 text-center"
          >
            <span
              aria-hidden="true"
              className="grid place-items-center w-12 h-12 rounded-[12px] bg-brand-primary-soft text-brand-primary-hover"
            >
              <svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M3 3h2l2.5 11.5A2 2 0 0 0 9.5 16H18a2 2 0 0 0 2-1.6L21 7H6" />
                <circle cx="10" cy="20" r="1" />
                <circle cx="18" cy="20" r="1" />
              </svg>
            </span>
            <h2 id="cart-empty-title" className="font-alexandria text-lg font-bold text-brand-dark m-0">
              سلتك فارغة
            </h2>
            <p className="text-xs sm:text-sm text-brand-muted max-w-sm m-0 leading-relaxed">
              تصفح المنتجات واختر ما يناسبك؛ تُجمع طلباتك من متاجر الوسطى في طرد موحد.
            </p>
            <div className="flex items-center justify-center gap-2.5 flex-wrap mt-1">
              <Link
                href="/explore"
                className="inline-flex items-center justify-center min-h-[44px] px-4 rounded-[8px] bg-brand-primary hover:bg-brand-primary-hover text-white text-xs sm:text-sm font-bold no-underline transition-colors"
              >
                تسوّق المنتجات
              </Link>
              <Link
                href="/wishlist"
                className="inline-flex items-center justify-center min-h-[44px] px-4 rounded-[8px] bg-white border border-brand-border hover:bg-brand-primary-soft text-brand-dark text-xs sm:text-sm font-bold no-underline transition-colors"
              >
                قائمة المفضلة
              </Link>
            </div>
          </section>
        ) : null}
      </main>

      {/* Mobile Sticky Floating Checkout Bar */}
      {items.length > 0 && (
        <aside
          className={`min-[801px]:hidden fixed bottom-16 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-brand-border px-4 py-2.5 shadow-[0_-4px_16px_rgba(23,23,42,0.08)] flex items-center justify-between transition-all duration-200 ${
            isDockedHidden ? 'translate-y-full opacity-0 pointer-events-none' : 'translate-y-0 opacity-100'
          }`}
          aria-label="شريط متابعة الطلب السريع للجوال"
        >
          <div>
            <span className="text-[10px] text-brand-muted block">الإجمالي المستحق</span>
            <strong className="text-base font-extrabold text-brand-dark tabular-nums">
              <bdi>{finalTotal.toLocaleString('en-US')} ₪</bdi>
            </strong>
          </div>
          <Link
            href={canCheckout ? checkoutHref : '#'}
            aria-disabled={!canCheckout}
            onClick={(event) => {
              if (!canCheckout) event.preventDefault();
            }}
            className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-[8px] bg-brand-primary hover:bg-brand-primary-hover text-white text-xs sm:text-sm font-bold no-underline transition-colors"
          >
            إتمام الطلب
          </Link>
        </aside>
      )}

      {/* Adaptive Coupon Drawer / Modal */}
      <BottomSheet
        isOpen={couponOpen}
        onClose={() => setCouponOpen(false)}
        title="قسيمة الخصم وكوبون الهدايا"
      >
        <div className="flex flex-col gap-4 text-right font-almarai">
          <p className="m-0 text-xs sm:text-sm text-brand-muted leading-relaxed">
            أدخل رمز قسيمة سَدِيم الترويجية للحصول على خصم فوري على إجمالي طلبيتك.
          </p>

          <div className="flex gap-2">
            <input
              type="text"
              value={couponCode}
              onChange={(e) => setCouponCode(e.target.value)}
              placeholder="مثال: SADEEM10"
              className="flex-1 min-h-[44px] px-3 py-2 text-sm rounded-[8px] border border-brand-border bg-white text-brand-dark uppercase focus:outline-none focus:border-brand-primary"
              onKeyDown={(e) => {
                if (e.key === 'Enter') applyCoupon();
              }}
            />
            <button
              type="button"
              onClick={() => applyCoupon()}
              className="min-h-[44px] px-5 rounded-[8px] bg-brand-primary hover:bg-brand-primary-hover text-white text-xs sm:text-sm font-bold cursor-pointer border-0"
            >
              تطبيق
            </button>
          </div>

          <div>
            <span className="text-[11px] text-brand-muted block mb-2 font-medium">
              كوبونات متاحة للتجربة:
            </span>
            <div className="flex gap-2 flex-wrap">
              {['SADEEM10', 'GAZA'].map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => applyCoupon(code)}
                  className={`min-h-[40px] px-3 py-1.5 rounded-[8px] border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                    couponCode === code && discount > 0
                      ? 'bg-brand-primary-soft border-brand-primary text-brand-primary-hover'
                      : 'bg-brand-bg border-brand-border text-brand-dark hover:border-brand-primary'
                  }`}
                >
                  <span>{code}</span>
                  <span className="text-[10px] text-brand-muted">(خصم 15 ₪)</span>
                </button>
              ))}
            </div>
          </div>

          {discount > 0 && (
            <div className="p-3 rounded-[8px] bg-brand-trust-soft border border-[#BDE5D1] text-brand-trust text-xs font-bold flex items-center justify-between">
              <span>✓ تم تفعيل القسيمة: وفرت {discount} ₪</span>
              <button
                type="button"
                onClick={removeCoupon}
                className="text-xs text-brand-muted hover:text-brand-dark underline cursor-pointer bg-transparent border-0 p-0"
              >
                إلغاء الخصم
              </button>
            </div>
          )}
        </div>
      </BottomSheet>
    </>
  );
}

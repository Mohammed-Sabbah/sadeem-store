'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useCart } from '@/context/CartContext';
import { cartOptions } from '@/features/cart/cart.types';
import { useAuth } from '@/context/AuthContext';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/components/ui/toast';
import {
  IconAlertTriangle,
  IconCheck,
  IconChevronLeft,
  IconHeart,
  IconMinus,
  IconPlus,
  IconShieldCheck,
  IconShoppingCart,
  IconStore,
  IconTruck,
  IconX,
} from '@/components/ui/icons';
import { SITE_BRAND } from '@/config/siteConfig';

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
    const el = summaryBtnRef.current;
    if (!el) return;
    if (typeof window === 'undefined' || !('IntersectionObserver' in window)) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          setIsDockedHidden(entry.isIntersecting);
        });
      },
      { threshold: 0.15 }
    );

    observer.observe(el);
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
      toastSuccess(`تم تفعيل قسيمة ${SITE_BRAND.name} وتطبيق خصم 15 ₪`);
      setTimeout(() => setCouponOpen(false), 300);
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
      <main className="max-w-[var(--container-max)] mx-auto px-3.5 min-[801px]:px-6 py-5 min-[801px]:py-7 pb-28 min-[801px]:pb-12 text-right w-full">
        {/* Header Row */}
        <div className="flex items-center justify-between flex-wrap gap-x-3 gap-y-2 mb-5">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="font-alexandria text-[22px] min-[801px]:text-[26px] font-bold leading-[1.35] text-[var(--brand-dark)] m-0">
                سلة المشتريات
              </h1>
              {items.length > 0 && (
                <Badge variant="neutral" size="sm">
                  {totalItems} {totalItems === 1 ? 'قطعة' : 'قطع'}
                </Badge>
              )}
            </div>
            <p className="text-[13px] text-[var(--brand-muted)] m-0 mt-1">
              راجع اختياراتك وتأكد من المقاسات والألوان قبل الانتقال لتأكيد الطلب.
            </p>
          </div>

          <Link
            href="/explore"
            className="inline-flex items-center gap-1.5 min-h-[44px] text-[13px] font-bold text-[var(--brand-primary-hover)] hover:underline underline-offset-4 no-underline"
          >
            <span>متابعة التسوّق</span>
            <IconChevronLeft size={15} aria-hidden="true" />
          </Link>
        </div>

        {/* Loading State */}
        {status === 'loading' && items.length === 0 && (
          <div
            className="grid grid-cols-1 min-[801px]:grid-cols-[minmax(0,1fr)_clamp(18.5rem,34%,24rem)] gap-6 animate-pulse"
            aria-busy="true"
          >
            <div className="rounded-[var(--radius-card)] border border-[var(--brand-border)] bg-[var(--brand-surface)] p-4 space-y-4">
              {[1, 2].map((n) => (
                <div key={n} className="flex gap-3.5 items-center">
                  <div className="w-20 h-20 rounded-[10px] bg-[var(--brand-surface-alt)] shrink-0" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 w-2/3 bg-[var(--brand-surface-alt)] rounded" />
                    <div className="h-3 w-1/3 bg-[var(--brand-surface-alt)] rounded" />
                  </div>
                </div>
              ))}
            </div>
            <div className="rounded-[var(--radius-card)] border border-[var(--brand-border)] bg-[var(--brand-surface)] p-6 space-y-3">
              <div className="h-5 w-1/2 bg-[var(--brand-surface-alt)] rounded" />
              <div className="h-4 w-full bg-[var(--brand-surface-alt)] rounded" />
              <div className="h-12 w-full bg-[var(--brand-surface-alt)] rounded-[var(--radius-btn)]" />
            </div>
          </div>
        )}

        {/* Error Banner */}
        {error && (
          <div
            role="alert"
            className="mb-4 rounded-[var(--radius-card)] border border-[var(--brand-rose-border)] bg-[var(--brand-rose-soft)] p-3.5 text-[13px] text-[var(--brand-rose)] font-bold flex items-center justify-between gap-3 flex-wrap"
          >
            <span className="inline-flex items-center gap-2">
              <IconAlertTriangle size={16} aria-hidden="true" />
              <span>{error}</span>
            </span>
            <Button variant="outline" size="sm" onClick={() => void refreshCart()}>
              إعادة المحاولة
            </Button>
          </div>
        )}

        {/* Main Cart Layout */}
        {items.length > 0 ? (
          <div className="grid grid-cols-1 min-[801px]:grid-cols-[minmax(0,1fr)_clamp(18.5rem,34%,24.5rem)] items-start gap-5 min-[801px]:gap-6">
            {/* Cart Items List */}
            <ul
              role="list"
              aria-label="المنتجات في السلة"
              className="m-0 px-3.5 min-[1024px]:px-5 list-none rounded-[var(--radius-card)] border border-[var(--brand-border)] bg-[var(--brand-surface)] shadow-[var(--shadow-subtle)] divide-y divide-[var(--brand-border)]"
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
                  const isAnon = 'isAnonymousVendor' in product && Boolean(product.isAnonymousVendor);

                  return (
                    <li
                      key={itemKey}
                      className="grid grid-cols-[72px_minmax(0,1fr)] min-[1024px]:grid-cols-[84px_minmax(0,1fr)_auto] items-start min-[1024px]:items-center gap-x-3.5 gap-y-2.5 min-[1024px]:gap-4 py-4"
                    >
                      {/* Thumbnail */}
                      <Link
                        href={`/product/${product.id}`}
                        className="aspect-square overflow-hidden border border-[var(--brand-border)] rounded-[10px] bg-[var(--brand-surface-alt)] block"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={(product.image && product.image.trim()) || '/placeholder_product.svg'}
                          alt={product.title}
                          width={84}
                          height={84}
                          className="block w-full h-full object-contain p-1"
                        />
                      </Link>

                      {/* Item Info */}
                      <div className="min-w-0">
                        <h2 className="m-0 text-[15px] sm:text-base font-bold leading-[1.45] text-[var(--brand-dark)]">
                          <Link
                            href={`/product/${product.id}`}
                            className="text-inherit hover:text-[var(--brand-primary-hover)] hover:underline underline-offset-4 no-underline transition-colors"
                          >
                            {product.title}
                          </Link>
                        </h2>

                        <div className="mt-1 flex items-center gap-1.5 text-[12px] text-[var(--brand-muted)] truncate">
                          <IconStore size={12} aria-hidden="true" />
                          {!isAnon && product.vendor?.id ? (
                            <Link
                              href={`/store/${product.vendor.id}`}
                              className="font-bold text-[var(--brand-muted)] hover:text-[var(--brand-primary-hover)] no-underline truncate"
                            >
                              {product.vendor.name || 'متجر مشارك'}
                            </Link>
                          ) : (
                            <span>
                              {isAnon
                                ? `توريد مباشر عبر ${SITE_BRAND.name}`
                                : product.vendor?.name || 'متجر مشارك'}
                            </span>
                          )}
                          {product.vendor?.city && <span>· {product.vendor.city}</span>}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 mt-1.5 text-[12px]">
                          {options.length > 0 && (
                            <span className="px-2 py-0.5 rounded-[var(--radius-pill)] bg-[var(--brand-surface-alt)] border border-[var(--brand-border)] font-bold text-[var(--brand-dark)]">
                              {options.map(([name, value]) => `${name}: ${value}`).join(' · ')}
                            </span>
                          )}
                          <span className="text-[var(--brand-muted)] tabular-nums">
                            <bdi>{unitPrice.toLocaleString('en-US')} ₪</bdi> للقطعة
                          </span>
                          {product.originalPrice && product.originalPrice > unitPrice && (
                            <del className="text-[11px] text-[var(--brand-muted)] tabular-nums">
                              <bdi>{product.originalPrice.toLocaleString('en-US')} ₪</bdi>
                            </del>
                          )}
                        </div>

                        {unavailableReason && (
                          <p role="alert" className="m-0 mt-1.5 text-[12px] font-bold text-[var(--brand-rose)]">
                            {unavailableReason}
                          </p>
                        )}
                        {priceChanged && (
                          <p role="status" className="m-0 mt-1.5 text-[12px] font-bold text-[var(--brand-primary-hover)]">
                            تم تحديث السعر وفق السعر الحالي في المتجر
                          </p>
                        )}
                      </div>

                      {/* Quantity Stepper & Line Total */}
                      <div className="col-span-2 min-[1024px]:col-span-1 flex min-[1024px]:grid min-[1024px]:grid-cols-[auto_6.5rem] items-center justify-between gap-3 min-[1024px]:gap-4">
                        <div
                          role="group"
                          aria-label={`كمية ${product.title}`}
                          className="inline-grid grid-cols-[44px_minmax(28px,auto)_44px] items-center border border-[var(--brand-border)] rounded-[var(--radius-btn)] text-center bg-[var(--brand-surface)]"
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
                            className="min-h-[44px] min-w-[44px] p-0 border-0 rounded-[8px] bg-transparent text-[var(--brand-dark)] hover:bg-[var(--brand-primary-soft)] disabled:text-[var(--brand-muted)] disabled:opacity-45 flex items-center justify-center cursor-pointer"
                          >
                            <IconMinus size={15} aria-hidden="true" />
                          </button>
                          <bdi className="text-sm font-extrabold text-[var(--brand-dark)] tabular-nums">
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
                            className="min-h-[44px] min-w-[44px] p-0 border-0 rounded-[8px] bg-transparent text-[var(--brand-dark)] hover:bg-[var(--brand-primary-soft)] disabled:text-[var(--brand-muted)] disabled:opacity-45 flex items-center justify-center cursor-pointer"
                          >
                            <IconPlus size={15} aria-hidden="true" />
                          </button>
                        </div>

                        <div className="flex min-[1024px]:flex-col items-center min-[1024px]:items-end justify-end gap-x-3 gap-y-0.5">
                          <strong className="text-base font-extrabold text-[var(--brand-dark)] tabular-nums">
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
                            className="min-h-[36px] px-1.5 border-0 bg-transparent text-[12px] font-bold text-[var(--brand-muted)] hover:text-[var(--brand-rose)] underline underline-offset-3 cursor-pointer transition-colors"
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

            {/* Order Summary Sidebar Card */}
            <aside
              aria-label="ملخص الطلب"
              className="rounded-[var(--radius-card)] border border-[var(--brand-border)] bg-[var(--brand-surface)] shadow-[var(--shadow-subtle)] p-4 sm:p-6 grid gap-3.5 min-[801px]:sticky min-[801px]:top-24"
            >
              <h2 className="font-alexandria m-0 text-base sm:text-lg font-bold text-[var(--brand-dark)]">
                ملخص الطلب
              </h2>

              <dl className="m-0 grid gap-2.5 text-[13px] sm:text-sm">
                <div className="flex items-baseline justify-between gap-2">
                  <dt className="text-[var(--brand-muted)]">مجموع المنتجات</dt>
                  <dd className="m-0 font-bold text-[var(--brand-dark)] tabular-nums">
                    <bdi>{subtotal.toLocaleString('en-US')} ₪</bdi>
                  </dd>
                </div>

                <div className="flex items-baseline justify-between gap-2">
                  <dt className="text-[var(--brand-muted)]">أجرة التوصيل</dt>
                  <dd className="m-0 font-bold text-[var(--brand-dark)] tabular-nums">
                    <bdi>{deliveryFee.toLocaleString('en-US')} ₪</bdi>
                  </dd>
                </div>

                {discount > 0 && (
                  <div className="flex items-baseline justify-between gap-2 text-[var(--brand-primary-hover)]">
                    <dt>خصم قسيمة {SITE_BRAND.name}</dt>
                    <dd className="m-0 font-extrabold tabular-nums">
                      <bdi>-{discount} ₪</bdi>
                    </dd>
                  </div>
                )}

                <div className="flex items-baseline justify-between gap-2 pt-3 border-t border-[var(--brand-border)] font-extrabold">
                  <dt className="text-[var(--brand-dark)] text-sm sm:text-base">الإجمالي المستحق</dt>
                  <dd className="m-0 text-xl sm:text-[22px] font-extrabold text-[var(--brand-dark)] tabular-nums">
                    <bdi>{finalTotal.toLocaleString('en-US')} ₪</bdi>
                  </dd>
                </div>
              </dl>

              {/* Coupon Trigger */}
              <button
                type="button"
                onClick={() => setCouponOpen(true)}
                className={`w-full min-h-[44px] px-3.5 py-2 rounded-[var(--radius-btn)] border border-dashed text-[12.5px] font-bold flex items-center justify-between transition-colors cursor-pointer ${
                  discount > 0
                    ? 'bg-[var(--brand-primary-soft)] border-[var(--brand-primary)] text-[var(--brand-primary-hover)]'
                    : 'bg-[var(--brand-surface-alt)] border-[var(--brand-border)] text-[var(--brand-dark)] hover:border-[var(--brand-primary)]'
                }`}
              >
                <span>
                  {discount > 0 ? `قسيمة مفعّلة (وفرت ${discount} ₪)` : 'هل لديك قسيمة خصم؟'}
                </span>
                <span className="text-[var(--brand-primary-hover)]">
                  {discount > 0 ? 'تعديل' : 'إدخال'}
                </span>
              </button>

              <Link
                ref={summaryBtnRef}
                href={canCheckout ? checkoutHref : '#'}
                aria-disabled={!canCheckout}
                onClick={(event) => {
                  if (!canCheckout) event.preventDefault();
                }}
                className={`inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-[var(--radius-btn)] bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-sm sm:text-base font-bold shadow-[var(--shadow-cta)] transition-colors no-underline ${
                  !canCheckout ? 'opacity-50 pointer-events-none' : ''
                }`}
              >
                <span>إتمام الطلب</span>
                <IconChevronLeft size={16} aria-hidden="true" />
              </Link>

              <div className="pt-2 border-t border-[var(--brand-border)]/70 flex flex-col gap-1.5 text-[12px] text-[var(--brand-muted)]">
                <span className="inline-flex items-center gap-1.5 text-[var(--brand-trust-deep)] font-bold">
                  <IconShieldCheck size={14} aria-hidden="true" />
                  <span>حق المعاينة والفحص عند الباب قبل الاستلام</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <IconTruck size={14} aria-hidden="true" />
                  <span>تُجمع طلباتك من متاجر الوسطى في شحنة واحدة</span>
                </span>
              </div>
            </aside>
          </div>
        ) : status === 'ready' && !error ? (
          /* Empty Cart State */
          <section
            aria-labelledby="cart-empty-title"
            className="rounded-[var(--radius-card)] border border-[var(--brand-border)] bg-[var(--brand-surface)] shadow-[var(--shadow-subtle)] py-12 px-5 max-w-lg mx-auto my-6 grid justify-items-center gap-3.5 text-center"
          >
            <span
              aria-hidden="true"
              className="grid place-items-center w-14 h-14 rounded-2xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)]"
            >
              <IconShoppingCart size={26} />
            </span>
            <h2 id="cart-empty-title" className="font-alexandria text-lg font-bold text-[var(--brand-dark)] m-0">
              سلتك فارغة حالياً
            </h2>
            <p className="text-[13px] sm:text-sm text-[var(--brand-muted)] max-w-sm m-0 leading-[1.65]">
              تصفح المنتجات واختر ما يناسبك من متاجر الوسطى؛ تُجمع طلباتك في شحنة واحدة مريحة.
            </p>
            <div className="flex items-center justify-center gap-2.5 flex-wrap mt-1">
              <Link
                href="/explore"
                className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-[var(--radius-btn)] bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-[13px] font-bold no-underline transition-colors"
              >
                تسوّق المنتجات
              </Link>
              <Link
                href="/wishlist"
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-[var(--radius-btn)] bg-[var(--brand-surface)] border border-[var(--brand-border)] hover:border-[var(--brand-primary)] text-[var(--brand-dark)] text-[13px] font-bold no-underline transition-colors"
              >
                <IconHeart size={15} aria-hidden="true" />
                <span>قائمة المفضلة</span>
              </Link>
            </div>
          </section>
        ) : null}
      </main>

      {/* Mobile Sticky Floating Checkout Bar (docked cleanly above BottomNav) */}
      {items.length > 0 && (
        <aside
          className={`min-[801px]:hidden fixed bottom-[calc(var(--bottom-nav-height)+env(safe-area-inset-bottom,0px))] inset-x-0 z-[calc(var(--z-bottom-nav)-1)] bg-white/95 backdrop-blur-md border-t border-[var(--brand-border)] px-3.5 py-2.5 shadow-[0_-6px_18px_rgba(23,23,42,0.06)] flex items-center justify-between transition-all duration-200 ${
            isDockedHidden ? 'translate-y-full opacity-0 pointer-events-none' : 'translate-y-0 opacity-100'
          }`}
          aria-label="شريط متابعة الطلب السريع للجوال"
        >
          <div>
            <span className="text-[11px] text-[var(--brand-muted)] block font-bold">
              الإجمالي المستحق
            </span>
            <strong className="text-base font-extrabold text-[var(--brand-dark)] tabular-nums">
              <bdi>{finalTotal.toLocaleString('en-US')} ₪</bdi>
            </strong>
          </div>
          <Link
            href={canCheckout ? checkoutHref : '#'}
            aria-disabled={!canCheckout}
            onClick={(event) => {
              if (!canCheckout) event.preventDefault();
            }}
            className={`inline-flex items-center justify-center gap-1.5 min-h-[44px] px-5 rounded-[var(--radius-btn)] bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-[13px] font-bold no-underline transition-colors ${
              !canCheckout ? 'opacity-50 pointer-events-none' : ''
            }`}
          >
            <span>إتمام الطلب</span>
            <IconChevronLeft size={15} aria-hidden="true" />
          </Link>
        </aside>
      )}

      {/* Adaptive Coupon BottomSheet */}
      <BottomSheet
        isOpen={couponOpen}
        onClose={() => setCouponOpen(false)}
        title="قسيمة الخصم وكوبون الهدايا"
      >
        <div className="flex flex-col gap-4 text-right">
          <p className="m-0 text-[13px] text-[var(--brand-muted)] leading-[1.6]">
            أدخل رمز قسيمة {SITE_BRAND.name} الترويجية للحصول على خصم فوري على إجمالي طلبيتك.
          </p>

          <div className="flex gap-2">
            <input
              type="text"
              value={couponCode}
              onChange={(e) => setCouponCode(e.target.value)}
              placeholder="مثال: SADEEM10"
              className="flex-1 min-h-[44px] px-3.5 py-2 text-sm rounded-[var(--radius-btn)] border border-[var(--brand-border)] bg-[var(--brand-surface)] text-[var(--brand-dark)] uppercase focus:outline-none focus:border-[var(--brand-primary)]"
              onKeyDown={(e) => {
                if (e.key === 'Enter') applyCoupon();
              }}
            />
            <Button variant="primary" size="md" onClick={() => applyCoupon()}>
              تطبيق
            </Button>
          </div>

          <div>
            <span className="text-[11px] text-[var(--brand-muted)] block mb-2 font-bold">
              كوبونات متاحة للتجربة:
            </span>
            <div className="flex gap-2 flex-wrap">
              {['SADEEM10', 'GAZA'].map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => applyCoupon(code)}
                  className={`min-h-[40px] px-3 py-1.5 rounded-[var(--radius-btn)] border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                    couponCode === code && discount > 0
                      ? 'bg-[var(--brand-primary-soft)] border-[var(--brand-primary)] text-[var(--brand-primary-hover)]'
                      : 'bg-[var(--brand-surface-alt)] border-[var(--brand-border)] text-[var(--brand-dark)] hover:border-[var(--brand-primary)]'
                  }`}
                >
                  <span>{code}</span>
                  <span className="text-[11px] text-[var(--brand-muted)]">(خصم 15 ₪)</span>
                </button>
              ))}
            </div>
          </div>

          {discount > 0 && (
            <div className="p-3 rounded-[10px] bg-[var(--brand-trust-soft)] border border-[var(--brand-trust-border)] text-[var(--brand-trust-deep)] text-xs font-bold flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5">
                <IconCheck size={14} aria-hidden="true" />
                <span>تم تفعيل القسيمة: وفرت {discount} ₪</span>
              </span>
              <button
                type="button"
                onClick={removeCoupon}
                aria-label="إلغاء الخصم"
                className="inline-flex items-center gap-1 text-xs text-[var(--brand-muted)] hover:text-[var(--brand-dark)] underline cursor-pointer bg-transparent border-0 p-0"
              >
                <IconX size={13} aria-hidden="true" />
                <span>إلغاء</span>
              </button>
            </div>
          )}
        </div>
      </BottomSheet>
    </>
  );
}

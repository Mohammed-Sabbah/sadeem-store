'use client';

import { productImageUrl } from '@/shared/lib/productImages';
import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useCart } from '@/context/CartContext';
import { useDeliveryAddress } from '@/context/DeliveryAddressContext';
import { cartOptions } from '@/features/cart/cart.types';
import { formatVariantOptions } from '@/shared/lib/variantDisplay';
import { useAuth } from '@/context/AuthContext';
import { Breadcrumbs } from '@/components/ui/Breadcrumbs';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import {
  IconAlertTriangle,
  IconChevronLeft,
  IconHeart,
  IconMinus,
  IconPlus,
  IconShoppingCart,
  IconStore,
  IconTruck,
} from '@/components/ui/icons';
import { SITE_BRAND } from '@/config/siteConfig';

export default function CartPage() {
  const {
    items,
    updateQuantity,
    removeFromCart,
    totalItems,
    subtotal,
    grandTotal,
    status,
    error,
    canCheckout,
    refreshCart,
  } = useCart();
  const {
    selectedAddress,
    deliveryFee,
    isCalculatingFee,
    feeCalcError,
    openAddressModal,
  } = useDeliveryAddress();
  const { isAuthenticated } = useAuth();
  const { success: toastSuccess, error: toastError } = useToast();
  const checkoutHref = isAuthenticated ? '/checkout' : '/auth/login?redirect=/checkout';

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



  return (
    <div className="min-h-screen bg-[var(--brand-bg)]">
      <main className="max-w-[var(--container-max)] mx-auto px-3.5 min-[801px]:px-6 py-4 min-[801px]:py-6 pb-28 min-[801px]:pb-12 text-right w-full">
        {/* Sadeem Cosmic Cart Header */}
        <section className="relative overflow-hidden rounded-[22px] [background:var(--sd-brand-gradient)] text-white p-4 sm:p-6 mb-5 shadow-[0_14px_34px_rgba(13,18,48,0.16)]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-12 -left-10 w-44 h-44 rounded-full bg-[#1AB09D]/18 blur-2xl"
          />
          <div className="relative z-10">
            <Breadcrumbs
              items={[{ label: 'الرئيسية', href: '/' }, { label: 'السلة' }]}
              tone="dark"
              className="mb-2.5"
            />
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h1 className="font-alexandria text-[21px] min-[801px]:text-[25px] font-extrabold leading-[1.35] text-white m-0">
                    سلة المشتريات
                  </h1>
                  {items.length > 0 && (
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-white/15 border border-white/20 text-[11.5px] font-extrabold text-white backdrop-blur-sm">
                      {totalItems} {totalItems === 1 ? 'قطعة' : 'قطع'}
                    </span>
                  )}
                </div>
                <p className="text-[12.5px] sm:text-[13px] text-white/80 m-0 mt-1">
                  راجع اختياراتك وتأكد من المقاسات والألوان قبل الانتقال لتأكيد الطلب.
                </p>
              </div>
              <Link
                href="/explore"
                className="inline-flex items-center gap-1.5 min-h-[38px] px-4 rounded-full bg-white/15 hover:bg-white/25 border border-white/20 text-white text-xs font-extrabold no-underline transition-colors backdrop-blur-sm"
              >
                <span>إضافة منتجات</span>
                <IconChevronLeft size={14} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>

        {/* Loading State */}
        {status === 'loading' && items.length === 0 && (
          <div
            className="grid grid-cols-1 min-[801px]:grid-cols-[minmax(0,1fr)_clamp(18.5rem,34%,24rem)] gap-6 animate-pulse"
            aria-busy="true"
          >
            <div className="rounded-[22px] border border-[var(--brand-border)] bg-white p-4 space-y-4 shadow-[var(--shadow-subtle)]">
              {[1, 2].map((n) => (
                <div key={n} className="flex gap-3.5 items-center">
                  <div className="w-20 h-20 rounded-2xl bg-[var(--brand-bg)] shrink-0" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 w-2/3 bg-[var(--brand-bg)] rounded-full" />
                    <div className="h-3 w-1/3 bg-[var(--brand-bg)] rounded-full" />
                  </div>
                </div>
              ))}
            </div>
            <div className="rounded-[22px] border border-[var(--brand-border)] bg-white p-6 space-y-3 shadow-[var(--shadow-subtle)]">
              <div className="h-5 w-1/2 bg-[var(--brand-bg)] rounded-full" />
              <div className="h-4 w-full bg-[var(--brand-bg)] rounded-full" />
              <div className="h-12 w-full bg-[var(--brand-bg)] rounded-full" />
            </div>
          </div>
        )}

        {/* Error Banner */}
        {error && (
          <div
            role="alert"
            className="mb-4 rounded-[20px] border border-[var(--brand-rose-border)] bg-[var(--brand-rose-soft)] p-3.5 text-[13px] text-[var(--brand-rose)] font-bold flex items-center justify-between gap-3 flex-wrap"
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
              className="m-0 px-3.5 min-[1024px]:px-5 list-none rounded-[22px] border border-[var(--brand-border)] bg-white shadow-[0_6px_24px_rgba(13,18,48,0.05)] divide-y divide-[var(--brand-border)]"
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
                        className="aspect-square overflow-hidden border border-[var(--brand-border)] rounded-2xl bg-[var(--brand-bg)] block"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={productImageUrl((product.image && product.image.trim()) || '/placeholder_product.svg', 'cart')}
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
                            <span className="px-2.5 py-0.5 rounded-full bg-[var(--brand-bg)] border border-[var(--brand-border)] font-bold text-[var(--brand-dark)]">
                              {formatVariantOptions(options, product.vendor?.storeType)}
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
                          className="inline-grid grid-cols-[42px_minmax(28px,auto)_42px] items-center border border-[var(--brand-border)] rounded-full text-center bg-[var(--brand-bg)] p-0.5"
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
                            className="min-h-[38px] min-w-[40px] p-0 border-0 rounded-full bg-white shadow-xs text-[var(--brand-dark)] hover:bg-[var(--brand-primary-soft)] disabled:text-[var(--brand-muted)] disabled:opacity-45 flex items-center justify-center cursor-pointer transition-colors"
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
                            className="min-h-[38px] min-w-[40px] p-0 border-0 rounded-full bg-white shadow-xs text-[var(--brand-dark)] hover:bg-[var(--brand-primary-soft)] disabled:text-[var(--brand-muted)] disabled:opacity-45 flex items-center justify-center cursor-pointer transition-colors"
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
              className="relative overflow-hidden rounded-[22px] border border-[var(--brand-border)] bg-white shadow-[0_8px_28px_rgba(13,18,48,0.06)] p-4 sm:p-6 grid gap-3.5 min-[801px]:sticky min-[801px]:top-24"
            >
              <div
                aria-hidden="true"
                className="absolute inset-x-0 top-0 h-[3px] [background:var(--sd-wave-gradient)]"
              />
              <h2 className="font-alexandria m-0 pt-1 text-base sm:text-lg font-extrabold text-[var(--brand-dark)]">
                ملخص الطلب
              </h2>

              <dl className="m-0 grid gap-2.5 text-[13px] sm:text-sm">
                {items.some((i) => i.product.vendor?.storeType === 'restaurant') && (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11.5px] font-bold text-amber-800">
                    طلب مطعم — توصيل مباشر تُحتسب تكلفته حسب المسافة لعنوانك المحدد.
                  </div>
                )}

                <div className="rounded-2xl border border-[var(--brand-border)] bg-[var(--brand-bg)] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0 truncate">
                    <span className="text-[var(--brand-muted)] block text-[11px]">عنوان التوصيل</span>
                    {selectedAddress ? (
                      <strong className="text-[var(--brand-dark)] truncate block">
                        {selectedAddress.city} — {selectedAddress.details}
                      </strong>
                    ) : (
                      <strong className="text-amber-700">لم يتم تحديد عنوان بعد</strong>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => openAddressModal(selectedAddress ? 'list' : 'add')}
                    className="text-xs font-bold text-[var(--brand-primary-hover)] hover:underline bg-transparent border-0 p-0 cursor-pointer shrink-0"
                  >
                    {selectedAddress ? 'تغيير' : 'تحديد عنوان'}
                  </button>
                </div>

                <div className="flex items-baseline justify-between gap-2">
                  <dt className="text-[var(--brand-muted)]">مجموع المنتجات</dt>
                  <dd className="m-0 font-bold text-[var(--brand-dark)] tabular-nums">
                    <bdi>{subtotal.toLocaleString('en-US')} ₪</bdi>
                  </dd>
                </div>

                <div className="flex items-baseline justify-between gap-2">
                  <dt className="text-[var(--brand-muted)]">أجرة التوصيل</dt>
                  <dd className="m-0 font-bold text-xs text-left tabular-nums">
                    {!selectedAddress ? (
                      <button
                        type="button"
                        onClick={() => openAddressModal('add')}
                        className="font-bold text-amber-700 hover:underline bg-transparent border-0 p-0 cursor-pointer"
                      >
                        لازم تحدد عنواناً أولاً
                      </button>
                    ) : !isAuthenticated ? (
                      <span className="text-[var(--brand-muted)]">تُحسب بعد تسجيل الدخول</span>
                    ) : isCalculatingFee ? (
                      <span className="text-[var(--brand-muted)]">جارٍ الحساب...</span>
                    ) : feeCalcError ? (
                      <span className="text-rose-700">{feeCalcError}</span>
                    ) : deliveryFee !== null ? (
                      <span className="text-sm text-[var(--brand-dark)]">
                        <bdi>{deliveryFee.toLocaleString('en-US')} ₪</bdi>
                      </span>
                    ) : (
                      <span className="text-[var(--brand-muted)]">يُحدّد عند الدفع</span>
                    )}
                  </dd>
                </div>

                <div className="flex items-baseline justify-between gap-2 pt-3 border-t border-[var(--brand-border)] font-extrabold">
                  <dt className="text-[var(--brand-dark)] text-sm sm:text-base">
                    {deliveryFee !== null ? 'الإجمالي المستحق' : 'مجموع المنتجات'}
                  </dt>
                  <dd className="m-0 text-xl sm:text-[22px] font-extrabold text-[var(--brand-dark)] tabular-nums">
                    <bdi>{(subtotal + (deliveryFee ?? 0)).toLocaleString('en-US')} ₪</bdi>
                  </dd>
                </div>
              </dl>

              <Link
                ref={summaryBtnRef}
                href={canCheckout ? checkoutHref : '#'}
                aria-disabled={!canCheckout}
                onClick={(event) => {
                  if (!canCheckout) event.preventDefault();
                }}
                className={`inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-full bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-sm sm:text-base font-extrabold shadow-[var(--shadow-cta)] transition-all no-underline ${
                  !canCheckout ? 'opacity-50 pointer-events-none' : ''
                }`}
              >
                <span>إتمام الطلب</span>
                <IconChevronLeft size={16} aria-hidden="true" />
              </Link>

              <div className="pt-2.5 border-t border-[var(--brand-border)]/70 flex flex-col gap-1.5 text-[12px] text-[var(--brand-muted)]">
                <span className="inline-flex items-center gap-1.5">
                  <IconTruck size={14} className="text-[var(--brand-trust)]" aria-hidden="true" />
                  <span>توصيل سريع وموثوق إلى عنوانك المحدد</span>
                </span>
              </div>
            </aside>
          </div>
        ) : status === 'ready' && !error ? (
          /* Empty Cart State */
          <section
            aria-labelledby="cart-empty-title"
            className="rounded-[24px] border border-[var(--brand-border)] bg-white shadow-[0_8px_28px_rgba(13,18,48,0.06)] py-12 px-5 max-w-lg mx-auto my-6 grid justify-items-center gap-3.5 text-center"
          >
            <span
              aria-hidden="true"
              className="grid place-items-center w-16 h-16 rounded-2xl [background:var(--sd-brand-gradient)] text-white shadow-md"
            >
              <IconShoppingCart size={28} />
            </span>
            <h2 id="cart-empty-title" className="font-alexandria text-lg font-extrabold text-[var(--brand-dark)] m-0">
              سلتك فارغة حالياً
            </h2>
            <p className="text-[13px] sm:text-sm text-[var(--brand-muted)] max-w-sm m-0 leading-[1.65]">
              تصفح الوجبات والمنتجات واختر ما يناسبك من المطاعم والمتاجر المتوفرة.
            </p>
            <div className="flex items-center justify-center gap-2.5 flex-wrap mt-1">
              <Link
                href="/explore"
                className="inline-flex items-center justify-center min-h-[44px] px-6 rounded-full bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-[13px] font-extrabold no-underline transition-colors shadow-[var(--shadow-cta)]"
              >
                تسوّق المنتجات
              </Link>
              <Link
                href="/wishlist"
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-5 rounded-full bg-white border border-[var(--brand-border)] hover:border-[var(--brand-primary)] text-[var(--brand-dark)] text-[13px] font-bold no-underline transition-colors"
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
          className={`min-[801px]:hidden fixed bottom-[calc(var(--bottom-nav-height)+env(safe-area-inset-bottom,0px)+8px)] inset-x-3 z-[calc(var(--z-bottom-nav)-1)] rounded-[20px] bg-white/95 backdrop-blur-md border border-[var(--brand-border)] px-4 py-2.5 shadow-[0_10px_28px_rgba(13,18,48,0.12)] flex items-center justify-between transition-all duration-200 ${
            isDockedHidden ? 'translate-y-full opacity-0 pointer-events-none' : 'translate-y-0 opacity-100'
          }`}
          aria-label="شريط متابعة الطلب السريع للجوال"
        >
          <div>
            <span className="text-[11px] text-[var(--brand-muted)] block font-bold">
              {deliveryFee !== null
                ? 'الإجمالي المستحق'
                : !selectedAddress
                ? 'مجموع المنتجات · حدّد العنوان للتوصيل'
                : 'مجموع المنتجات'}
            </span>
            <strong className="text-base font-extrabold text-[var(--brand-dark)] tabular-nums">
              <bdi>{(grandTotal + (deliveryFee ?? 0)).toLocaleString('en-US')} ₪</bdi>
            </strong>
          </div>
          <Link
            href={canCheckout ? checkoutHref : '#'}
            aria-disabled={!canCheckout}
            onClick={(event) => {
              if (!canCheckout) event.preventDefault();
            }}
            className={`inline-flex items-center justify-center gap-1.5 min-h-[42px] px-5 rounded-full bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-[13px] font-extrabold no-underline transition-colors shadow-[var(--shadow-cta)] ${
              !canCheckout ? 'opacity-50 pointer-events-none' : ''
            }`}
          >
            <span>إتمام الطلب</span>
            <IconChevronLeft size={15} aria-hidden="true" />
          </Link>
        </aside>
      )}


    </div>
  );
}

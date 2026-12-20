'use client';

import { productImageUrl } from '@/shared/lib/productImages';
import React, { useState } from 'react';
import Link from 'next/link';
import { useCart } from '@/context/CartContext';
import { cartOptions } from '@/features/cart/cart.types';
import { formatVariantOptions } from '@/shared/lib/variantDisplay';
import { useDeliveryAddress } from '@/context/DeliveryAddressContext';
import { useAuth } from '@/context/AuthContext';
import { Drawer } from '@/components/ui/drawer';
import { Button } from '@/components/ui/button';
import {
  IconChevronLeft,
  IconMinus,
  IconPlus,
  IconShoppingBag,
  IconShoppingCart,
  IconTrash,
} from '@/components/ui/icons';

export function CartQuickDrawer() {
  const {
    items,
    totalItems,
    subtotal,
    canCheckout,
    isQuickCartOpen,
    closeQuickCart,
    updateQuantity,
    removeFromCart,
    status,
  } = useCart();
  const {
    selectedAddress,
    deliveryFee,
    isCalculatingFee,
    openAddressModal,
  } = useDeliveryAddress();
  const { isAuthenticated } = useAuth();
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const checkoutHref = isAuthenticated ? '/checkout' : '/auth/login?redirect=/checkout';

  const handleQtyChange = async (
    itemKey: string,
    productId: string,
    nextQty: number,
    variantId?: string,
    color?: string,
    size?: string
  ) => {
    setBusyKey(itemKey);
    try {
      await updateQuantity(productId, nextQty, variantId, color, size);
    } finally {
      setBusyKey(null);
    }
  };

  const handleRemove = async (
    itemKey: string,
    productId: string,
    variantId?: string,
    color?: string,
    size?: string
  ) => {
    setBusyKey(itemKey);
    try {
      await removeFromCart(productId, variantId, color, size);
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <Drawer
      isOpen={isQuickCartOpen}
      onClose={closeQuickCart}
      title={totalItems > 0 ? `سلة المشتريات (${totalItems})` : 'سلة المشتريات'}
      description={
        totalItems > 0
          ? 'توصيل سريع وآمن إلى عنوانك'
          : undefined
      }
      size="md"
      footer={
        items.length > 0 ? (
          <div className="space-y-3">
            <div className="space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[var(--brand-border)]/70">
                <div className="min-w-0 truncate text-[11px] text-[var(--brand-muted)]">
                  {selectedAddress ? (
                    <span>
                      التوصيل إلى:{' '}
                      <strong className="text-[var(--brand-dark)]">
                        {selectedAddress.city} — {selectedAddress.details}
                      </strong>
                    </span>
                  ) : (
                    <span className="text-amber-700 font-bold">لم يتم تحديد عنوان توصيل بعد</span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => openAddressModal(selectedAddress ? 'list' : 'add')}
                  className="text-[11px] font-bold text-[var(--brand-primary-hover)] hover:underline bg-transparent border-0 p-0 cursor-pointer shrink-0"
                >
                  {selectedAddress ? 'تغيير' : 'تحديد عنوان'}
                </button>
              </div>
              <div className="flex items-center justify-between text-[var(--brand-muted)]">
                <span>المجموع الفرعي</span>
                <strong className="font-bold text-[var(--brand-dark)] tabular-nums">
                  {subtotal.toLocaleString('en-US')} ₪
                </strong>
              </div>
              <div className="flex items-center justify-between text-[var(--brand-muted)]">
                <span>أجرة التوصيل</span>
                {!selectedAddress ? (
                  <button
                    type="button"
                    onClick={() => openAddressModal('add')}
                    className="font-bold text-amber-700 text-[11px] hover:underline bg-transparent border-0 p-0 cursor-pointer"
                  >
                    لازم تحدد عنواناً أولاً
                  </button>
                ) : !isAuthenticated ? (
                  <strong className="font-bold text-[var(--brand-muted)] text-[11px]">
                    تُحسب بعد تسجيل الدخول
                  </strong>
                ) : isCalculatingFee ? (
                  <strong className="font-bold text-[var(--brand-muted)] text-[11px]">
                    جارٍ الحساب...
                  </strong>
                ) : deliveryFee !== null ? (
                  <strong className="font-bold text-[var(--brand-dark)] tabular-nums">
                    {deliveryFee.toLocaleString('en-US')} ₪
                  </strong>
                ) : (
                  <strong className="font-bold text-[var(--brand-muted)] text-[11px]">
                    يُحدّد عند الدفع
                  </strong>
                )}
              </div>
              <div className="pt-1.5 border-t border-[var(--brand-border)] flex items-center justify-between text-sm">
                <strong className="font-extrabold text-[var(--brand-dark)]">
                  {deliveryFee !== null ? 'الإجمالي' : 'مجموع المنتجات'}
                </strong>
                <strong className="text-base font-black text-[var(--brand-primary-hover)] tabular-nums">
                  {(subtotal + (deliveryFee ?? 0)).toLocaleString('en-US')} ₪
                </strong>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <Link
                href={canCheckout ? checkoutHref : '#'}
                aria-disabled={!canCheckout}
                onClick={(event) => {
                  if (!canCheckout) return event.preventDefault();
                  closeQuickCart();
                }}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-[var(--radius-btn)] bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-[13px] font-bold transition-colors no-underline aria-disabled:pointer-events-none aria-disabled:opacity-50"
              >
                <span>إتمام الطلب</span>
                <IconChevronLeft size={15} aria-hidden="true" />
              </Link>
              <Link
                href="/cart"
                onClick={closeQuickCart}
                className="inline-flex items-center justify-center min-h-[44px] px-4 rounded-[var(--radius-btn)] bg-[var(--brand-surface-alt)] border border-[var(--brand-border)] hover:border-[var(--brand-primary)] text-[var(--brand-dark)] text-[13px] font-bold transition-colors no-underline"
              >
                فتح السلة الكاملة
              </Link>
            </div>
          </div>
        ) : undefined
      }
    >
      {status === 'loading' && items.length === 0 ? (
        <div className="py-10 space-y-3 animate-pulse">
          {[1, 2].map((n) => (
            <div key={n} className="h-20 rounded-xl bg-[var(--brand-surface-alt)]" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="py-10 text-center space-y-3">
          <span className="w-12 h-12 rounded-2xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] inline-flex items-center justify-center mx-auto">
            <IconShoppingCart size={22} aria-hidden="true" />
          </span>
          <p className="text-sm font-bold text-[var(--brand-dark)] m-0">
            سلتك فارغة حالياً
          </p>
          <p className="text-xs text-[var(--brand-muted)] m-0">
            أضف منتجات من المتاجر وستظهر هنا فوراً للمراجعة السريعة.
          </p>
          <div className="pt-2">
            <Link
              href="/explore"
              onClick={closeQuickCart}
              className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-5 rounded-[var(--radius-btn)] bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-xs font-bold transition-colors no-underline"
            >
              <IconShoppingBag size={15} aria-hidden="true" />
              <span>تسوّق المنتجات</span>
            </Link>
          </div>
        </div>
      ) : (
        <ul className="m-0 p-0 list-none divide-y divide-[var(--brand-border)]">
          {items.map((item) => {
            const vId = item.selectedVariantId || item.product.variantId;
            const options = cartOptions(item);
            const itemKey = `${item.product.id}-${vId || ''}-${item.selectedColor || ''}-${item.selectedSize || ''}`;
            const isBusy = busyKey === itemKey;
            const imgSrc =
              (item.product.image && item.product.image.trim()) || '/placeholder_product.svg';

            return (
              <li
                key={itemKey}
                className={`py-3 first:pt-0 last:pb-0 flex items-start gap-3 transition-opacity ${
                  isBusy ? 'opacity-60 pointer-events-none' : ''
                }`}
              >
                <Link
                  href={`/product/${item.product.id}`}
                  onClick={closeQuickCart}
                  className="w-16 h-16 rounded-xl bg-[var(--brand-surface-alt)] border border-[var(--brand-border)] p-1 shrink-0 flex items-center justify-center overflow-hidden"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={productImageUrl(imgSrc, 'cart')}
                    alt={item.product.title}
                    className="w-full h-full object-contain"
                  />
                </Link>

                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      href={`/product/${item.product.id}`}
                      onClick={closeQuickCart}
                      className="text-[13px] font-bold text-[var(--brand-dark)] hover:text-[var(--brand-primary-hover)] no-underline line-clamp-2"
                    >
                      {item.product.title}
                    </Link>

                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        void handleRemove(
                          itemKey,
                          item.product.id,
                          vId,
                          item.selectedColor,
                          item.selectedSize
                        )
                      }
                      aria-label={`إزالة ${item.product.title}`}
                      className="min-h-[30px] md:min-h-[30px] px-1.5 text-[var(--brand-muted)] hover:text-[var(--brand-rose)] shrink-0"
                    >
                      <IconTrash size={14} aria-hidden="true" />
                    </Button>
                  </div>

                  {item.unavailableReason && (
                    <p className="text-xs font-bold text-[var(--brand-rose)] m-0">
                      {item.unavailableReason}
                    </p>
                  )}
                  {options.length > 0 && (
                    <p className="text-[11px] text-[var(--brand-muted)] m-0">
                      {formatVariantOptions(options, item.product.vendor?.storeType)}
                    </p>
                  )}

                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <div className="inline-flex items-center border border-[var(--brand-border)] rounded-lg bg-[var(--brand-surface-alt)]">
                      <button
                        type="button"
                        onClick={() =>
                          void handleQtyChange(
                            itemKey,
                            item.product.id,
                            item.quantity - 1,
                            vId,
                            item.selectedColor,
                            item.selectedSize
                          )
                        }
                        aria-label="تقليل الكمية"
                        className="w-7 h-7 flex items-center justify-center bg-transparent border-0 text-[var(--brand-dark)] hover:text-[var(--brand-primary-hover)] cursor-pointer"
                      >
                        <IconMinus size={12} aria-hidden="true" />
                      </button>
                      <span className="px-2 text-xs font-extrabold text-[var(--brand-dark)] tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          void handleQtyChange(
                            itemKey,
                            item.product.id,
                            item.quantity + 1,
                            vId,
                            item.selectedColor,
                            item.selectedSize
                          )
                        }
                        aria-label="زيادة الكمية"
                        className="w-7 h-7 flex items-center justify-center bg-transparent border-0 text-[var(--brand-dark)] hover:text-[var(--brand-primary-hover)] cursor-pointer"
                      >
                        <IconPlus size={12} aria-hidden="true" />
                      </button>
                    </div>

                    <strong className="text-xs font-extrabold text-[var(--brand-dark)] tabular-nums">
                      {(item.product.price * item.quantity).toLocaleString('en-US')} ₪
                    </strong>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Drawer>
  );
}

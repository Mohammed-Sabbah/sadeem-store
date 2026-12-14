'use client';

import React from 'react';
import Link from 'next/link';
import { useCart } from '@/context/CartContext';
import { useWishlist } from '@/context/WishlistContext';
import { ProductCard } from '@/components/ui/ProductCard';
import { Breadcrumbs } from '@/components/ui/Breadcrumbs';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import {
  IconChevronLeft,
  IconHeart,
  IconShoppingBag,
} from '@/components/ui/icons';

export default function WishlistPage() {
  const { addToCart } = useCart();
  const { items, status, error, removeFromWishlist, clearWishlist } = useWishlist();
  const { success: toastSuccess, warning: toastWarning, error: toastError } = useToast();

  const handleRemove = async (productId: string) => {
    const item = items.find((p) => p.id === productId);
    const res = await removeFromWishlist(productId);
    if (!res.success) {
      toastError(res.message || 'تعذر إزالة المنتج من المفضلة');
      return;
    }
    toastSuccess(`تمت إزالة "${item ? item.title.substring(0, 22) : ''}..." من المفضلة`);
  };

  const handleClear = async () => {
    const res = await clearWishlist();
    if (!res.success) {
      toastError(res.message || 'تعذر إفراغ المفضلة');
      return;
    }
    toastSuccess('تم إفراغ المفضلة بنجاح');
  };

  const handleAddAllToCart = async () => {
    if (items.length === 0) return;
    let added = 0;
    for (const item of items) {
      const result = await addToCart(item, 1);
      if (!result.success) {
        toastWarning(
          `تمت إضافة ${added} من ${items.length}. ${result.message || 'تعذر حفظ الصنف التالي'}`
        );
        return;
      }
      added += 1;
    }
    toastSuccess(`تم نقل جميع المنتجات (${items.length}) إلى السلة بنجاح`);
  };

  return (
    <div className="min-h-[75vh] bg-[var(--brand-bg)] text-[var(--brand-dark)]">
      <main className="w-full min-w-0 max-w-[var(--container-max)] mx-auto px-3.5 min-[801px]:px-6 py-4 md:py-6 pb-24 text-right space-y-5">
        {/* Sadeem Cosmic Wishlist Header */}
        <header className="relative overflow-hidden rounded-[22px] [background:var(--sd-brand-gradient)] text-white p-5 sm:p-6 shadow-[0_14px_34px_rgba(13,18,48,0.16)] flex flex-wrap items-center justify-between gap-3">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-12 -left-10 w-44 h-44 rounded-full bg-[#1AB09D]/18 blur-2xl"
          />
          <div className="relative z-10">
            <Breadcrumbs
              items={[{ label: 'الرئيسية', href: '/' }, { label: 'المفضلة' }]}
              tone="dark"
              className="mb-2.5"
            />
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="font-alexandria text-xl sm:text-2xl font-extrabold text-white tracking-tight m-0">
                المفضلة
              </h1>
              {items.length > 0 && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-white/15 border border-white/20 text-[11.5px] font-extrabold text-white backdrop-blur-sm">
                  {items.length} {items.length === 1 ? 'منتج' : 'منتجات'}
                </span>
              )}
            </div>
            <p className="text-[12.5px] sm:text-[13px] text-white/80 m-0 mt-1">
              المنتجات المحفوظة لتسوقها لاحقاً.
            </p>
          </div>

          {items.length > 0 && (
            <button
              type="button"
              disabled={status === 'saving'}
              onClick={() => void handleClear()}
              className="relative z-10 inline-flex items-center justify-center min-h-[38px] px-4 rounded-full bg-white/15 hover:bg-white/25 border border-white/20 text-white text-xs font-extrabold cursor-pointer transition-colors disabled:opacity-50 backdrop-blur-sm"
            >
              إفراغ المفضلة
            </button>
          )}
        </header>

        {error && (
          <div
            role="alert"
            className="px-4 py-3 rounded-xl bg-[var(--brand-rose-soft)] border border-[var(--brand-rose-border)] text-[var(--brand-rose)] text-xs font-bold"
          >
            {error}
          </div>
        )}

        {status === 'loading' && items.length === 0 ? (
          <div className="grid grid-cols-2 min-[640px]:grid-cols-3 min-[1024px]:grid-cols-4 gap-3 min-[801px]:gap-5">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="rounded-[20px] border border-[var(--brand-border)] bg-white overflow-hidden animate-pulse"
                aria-hidden="true"
              >
                <div className="aspect-square bg-[var(--brand-bg)]" />
                <div className="p-3 space-y-2">
                  <div className="h-4 w-3/4 bg-[var(--brand-bg)] rounded-full" />
                  <div className="h-4 w-1/3 bg-[var(--brand-bg)] rounded-full" />
                </div>
              </div>
            ))}
          </div>
        ) : items.length > 0 ? (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between p-4 rounded-[20px] bg-white border border-[var(--brand-border)] gap-3 shadow-[0_6px_22px_rgba(13,18,48,0.05)]">
              <span className="text-xs sm:text-[13px] text-[var(--brand-muted)] font-medium">
                تُضاف المنتجات المختارة مباشرة إلى سلة مشترياتك بضغطة واحدة.
              </span>

              <Button
                variant="primary"
                size="md"
                onClick={handleAddAllToCart}
                className="whitespace-nowrap rounded-full"
              >
                <IconShoppingBag size={16} aria-hidden="true" />
                <span>نقل الكل إلى السلة ({items.length})</span>
              </Button>
            </div>

            <div className="grid grid-cols-2 min-[640px]:grid-cols-3 min-[1024px]:grid-cols-4 gap-3 min-[801px]:gap-5">
              {items.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  isWishlistPage={true}
                  onRemoveFromWishlist={(productId) => void handleRemove(productId)}
                />
              ))}
            </div>
          </div>
        ) : (
          <section
            className="max-w-lg mx-auto my-8 py-12 px-6 text-center bg-white border border-[var(--brand-border)] rounded-[24px] shadow-[0_8px_28px_rgba(13,18,48,0.06)] space-y-3"
            aria-labelledby="favorites-empty-title"
          >
            <div className="w-14 h-14 mx-auto rounded-2xl [background:var(--sd-brand-gradient)] text-white flex items-center justify-center shadow-md">
              <IconHeart size={24} aria-hidden="true" />
            </div>

            <h2
              id="favorites-empty-title"
              className="font-alexandria text-lg font-extrabold text-[var(--brand-dark)] m-0"
            >
              المفضلة فارغة حالياً
            </h2>

            <p className="text-[13px] sm:text-sm text-[var(--brand-muted)] max-w-md mx-auto leading-[1.65] m-0">
              اضغط أيقونة القلب على أي منتج أثناء تصفحك لتجده محفوظاً هنا لاحقاً.
            </p>

            <div className="pt-2 flex items-center justify-center gap-3 flex-wrap">
              <Link
                href="/explore"
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-6 rounded-full bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-[13px] font-extrabold transition-colors no-underline shadow-[var(--shadow-cta)]"
              >
                <span>تسوّق المنتجات</span>
                <IconChevronLeft size={14} aria-hidden="true" />
              </Link>
              <Link
                href="/"
                className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-full bg-[var(--brand-bg)] border border-[var(--brand-border)] text-[var(--brand-dark)] text-[13px] font-bold hover:border-[var(--brand-primary)] transition-colors no-underline"
              >
                الرئيسية
              </Link>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}

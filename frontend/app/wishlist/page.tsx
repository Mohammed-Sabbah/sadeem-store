'use client';

import React from 'react';
import Link from 'next/link';
import { useCart } from '@/context/CartContext';
import { useWishlist } from '@/context/WishlistContext';
import { ProductCard } from '@/components/ui/ProductCard';
import { Breadcrumbs } from '@/components/ui/Breadcrumbs';
import { Badge } from '@/components/ui/badge';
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
    <div className="min-h-[75vh] bg-[var(--brand-surface-alt)] text-[var(--brand-dark)]">
      <main className="w-full min-w-0 max-w-[var(--container-max)] mx-auto px-3.5 min-[801px]:px-6 py-5 md:py-7 pb-24 text-right space-y-5">
        <Breadcrumbs items={[{ label: 'الرئيسية', href: '/' }, { label: 'المفضلة' }]} />

        {/* Heading */}
        <header className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--brand-border)]">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="font-alexandria text-xl sm:text-2xl font-bold text-[var(--brand-dark)] tracking-tight m-0">
                المفضلة
              </h1>
              {items.length > 0 && (
                <Badge variant="primary" size="sm">
                  {items.length} {items.length === 1 ? 'منتج' : 'منتجات'}
                </Badge>
              )}
            </div>
            <p className="text-[13px] text-[var(--brand-muted)] m-0 mt-1">
              المنتجات المحفوظة لتسوقها لاحقاً.
            </p>
          </div>

          {items.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              disabled={status === 'saving'}
              onClick={() => void handleClear()}
            >
              إفراغ المفضلة
            </Button>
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
                className="rounded-[var(--radius-card)] border border-[var(--brand-border)] bg-[var(--brand-surface)] overflow-hidden animate-pulse"
                aria-hidden="true"
              >
                <div className="aspect-square bg-[#E5EAEE]" />
                <div className="p-3 space-y-2">
                  <div className="h-4 w-3/4 bg-[#E5EAEE] rounded" />
                  <div className="h-4 w-1/3 bg-[#E5EAEE] rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : items.length > 0 ? (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between p-4 rounded-[var(--radius-card)] bg-[var(--brand-surface)] border border-[var(--brand-border)] gap-3 shadow-[var(--shadow-subtle)]">
              <span className="text-xs sm:text-[13px] text-[var(--brand-muted)] font-medium">
                تُضاف المنتجات المختارة مباشرة إلى سلة مشترياتك بضغطة واحدة.
              </span>

              <Button
                variant="primary"
                size="md"
                onClick={handleAddAllToCart}
                className="whitespace-nowrap"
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
            className="max-w-lg mx-auto my-8 py-12 px-6 text-center bg-[var(--brand-surface)] border border-[var(--brand-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-subtle)] space-y-3"
            aria-labelledby="favorites-empty-title"
          >
            <div className="w-14 h-14 mx-auto rounded-2xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] flex items-center justify-center">
              <IconHeart size={24} aria-hidden="true" />
            </div>

            <h2
              id="favorites-empty-title"
              className="font-alexandria text-lg font-bold text-[var(--brand-dark)] m-0"
            >
              المفضلة فارغة حالياً
            </h2>

            <p className="text-[13px] sm:text-sm text-[var(--brand-muted)] max-w-md mx-auto leading-[1.65] m-0">
              اضغط أيقونة القلب على أي منتج أثناء تصفحك لتجده محفوظاً هنا لاحقاً.
            </p>

            <div className="pt-2 flex items-center justify-center gap-3 flex-wrap">
              <Link
                href="/explore"
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-5 rounded-[var(--radius-btn)] bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-[13px] font-bold transition-colors no-underline"
              >
                <span>تسوّق المنتجات</span>
                <IconChevronLeft size={14} aria-hidden="true" />
              </Link>
              <Link
                href="/"
                className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-[var(--radius-btn)] bg-[var(--brand-surface-alt)] border border-[var(--brand-border)] text-[var(--brand-dark)] text-[13px] font-bold hover:border-[var(--brand-primary)] transition-colors no-underline"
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

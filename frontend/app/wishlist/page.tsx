'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useCart } from '@/context/CartContext';
import type { Product } from '@/types';
import { ProductCard } from '@/components/ui/ProductCard';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import {
  IconChevronLeft,
  IconHeart,
  IconShieldCheck,
  IconShoppingBag,
} from '@/components/ui/icons';

const INITIAL_WISHLIST: Product[] = [];

export default function WishlistPage() {
  const { addToCart } = useCart();
  const { success: toastSuccess, warning: toastWarning } = useToast();
  const [items, setItems] = useState<Product[]>(INITIAL_WISHLIST);

  const handleRemove = (productId: string) => {
    const item = items.find((p) => p.id === productId);
    setItems((prev) => prev.filter((p) => p.id !== productId));
    toastSuccess(`تمت إزالة "${item ? item.title.substring(0, 22) : ''}..." من المفضلة`);
  };

  const handleAddAllToCart = async () => {
    if (items.length === 0) return;
    let added = 0;
    for (const item of items) {
      const result = await addToCart(item, 1);
      if (!result.success) {
        toastWarning(`تمت إضافة ${added} من ${items.length}. ${result.message || 'تعذر حفظ الصنف التالي'}`);
        return;
      }
      added += 1;
    }
    toastSuccess(`تم نقل جميع المنتجات (${items.length}) إلى السلة بنجاح`);
  };

  return (
    <div className="min-h-[75vh] bg-[var(--brand-surface-alt)] text-[var(--brand-dark)]">
      <main className="max-w-[var(--container-max)] mx-auto px-3.5 min-[801px]:px-6 py-5 md:py-7 pb-24 text-right space-y-5">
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
              المنتجات المحفوظة لتسوقها لاحقاً ضمن طلب واحد.
            </p>
          </div>

          {items.length > 0 ? (
            <Link
              href="/explore"
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-[var(--radius-btn)] bg-[var(--brand-surface)] border border-[var(--brand-border)] text-[13px] font-bold text-[var(--brand-dark)] hover:text-[var(--brand-primary-hover)] hover:border-[var(--brand-primary)] transition-colors no-underline"
            >
              <span>متابعة التسوّق</span>
              <IconChevronLeft size={14} aria-hidden="true" />
            </Link>
          ) : (
            <Link
              href="/account"
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-[var(--radius-btn)] bg-[var(--brand-surface)] border border-[var(--brand-border)] text-[13px] font-bold text-[var(--brand-dark)] hover:text-[var(--brand-primary-hover)] hover:border-[var(--brand-primary)] transition-colors no-underline"
            >
              <IconChevronLeft size={14} className="rotate-180" aria-hidden="true" />
              <span>العودة لحسابي</span>
            </Link>
          )}
        </header>

        {items.length > 0 ? (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between p-4 rounded-[var(--radius-card)] bg-[var(--brand-surface)] border border-[var(--brand-border)] gap-3 shadow-[var(--shadow-subtle)]">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--radius-pill)] bg-[var(--brand-trust-soft)] text-[var(--brand-trust-deep)] border border-[var(--brand-trust-border)] text-xs font-bold whitespace-nowrap shrink-0">
                  <IconShieldCheck size={14} aria-hidden="true" />
                  <span>فحص عند الباب</span>
                </span>
                <span className="text-xs sm:text-[13px] text-[var(--brand-muted)] font-medium">
                  تُجمع اختياراتك في شحنة واحدة مع حق المعاينة قبل الاستلام.
                </span>
              </div>

              <Button variant="primary" size="md" onClick={handleAddAllToCart} className="whitespace-nowrap">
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
                  onRemoveFromWishlist={handleRemove}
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

            <h2 id="favorites-empty-title" className="font-alexandria text-lg font-bold text-[var(--brand-dark)] m-0">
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
                className="inline-flex items-center justify-center min-h-[44px] px-4 rounded-[var(--radius-btn)] bg-[var(--brand-surface)] hover:bg-[var(--brand-surface-alt)] border border-[var(--brand-border)] text-[var(--brand-dark)] text-[13px] font-bold transition-colors no-underline"
              >
                <span>الرئيسية</span>
              </Link>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}

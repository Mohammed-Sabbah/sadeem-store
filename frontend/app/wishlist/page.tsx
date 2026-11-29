'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useCart } from '@/context/CartContext';
import { Product } from '@/types';
import { ProductCard } from '@/components/ui/ProductCard';

const INITIAL_WISHLIST: Product[] = [];

export default function WishlistPage() {
  const { addToCart } = useCart();
  const [items, setItems] = useState<Product[]>(INITIAL_WISHLIST);
  const [toastMsg, setToastMsg] = useState('');
  const [toastVisible, setToastVisible] = useState(false);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setToastVisible(true);
    setTimeout(() => setToastVisible(false), 2600);
  };

  const handleRemove = (productId: string) => {
    const item = items.find((p) => p.id === productId);
    setItems((prev) => prev.filter((p) => p.id !== productId));
    showToast(`تمت إزالة "${item ? item.title.substring(0, 22) : ''}..." من المفضلة`);
  };

  const handleAddAllToCart = async () => {
    if (items.length === 0) return;
    let added = 0;
    for (const item of items) {
      const result = await addToCart(item, 1);
      if (!result.success) {
        showToast(`تمت إضافة ${added} من ${items.length}. ${result.message || 'تعذر حفظ الصنف التالي'}`);
        return;
      }
      added += 1;
    }
    showToast(`تم نقل جميع المنتجات (${items.length}) إلى سلتك الموحدة بنجاح`);
  };

  return (
    <div className="min-h-screen bg-brand-bg text-brand-dark font-almarai">
      <main className="max-w-[1240px] mx-auto px-4 pt-[18px] md:pt-[30px] pb-24 text-right space-y-5">
        {/* Heading */}
        <header className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-brand-border">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="font-alexandria text-xl sm:text-2xl font-bold text-brand-dark tracking-tight m-0">
                المفضلة
              </h1>
              {items.length > 0 && (
                <span className="inline-flex items-center justify-center text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-brand-primary-soft border border-brand-primary-border text-brand-primary-hover">
                  {items.length} {items.length === 1 ? 'منتج' : 'منتجات'}
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm text-brand-muted m-0 mt-1">
              المنتجات المحفوظة لتسوقها لاحقاً ضمن طرد سَدِيم الموحد
            </p>
          </div>

          {items.length > 0 ? (
            <Link
              href="/explore"
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-[8px] bg-brand-surface border border-brand-border text-xs sm:text-sm font-bold text-brand-dark hover:text-brand-primary hover:border-brand-primary transition-colors no-underline"
            >
              <span>متابعة التسوّق</span>
            </Link>
          ) : (
            <Link
              href="/account"
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-[8px] bg-brand-surface border border-brand-border text-xs sm:text-sm font-bold text-brand-dark hover:text-brand-primary hover:border-brand-primary transition-colors no-underline"
            >
              <span>←</span>
              <span>العودة لحسابي</span>
            </Link>
          )}
        </header>

        {items.length > 0 ? (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between p-4 rounded-[14px] bg-brand-surface border border-brand-border gap-3 shadow-card">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-brand-trust-soft text-brand-trust border border-brand-trust-border text-xs font-bold whitespace-nowrap shrink-0">
                  <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                  </svg>
                  <span>طرد موحد</span>
                </span>
                <span className="text-xs sm:text-sm text-brand-muted font-medium">
                  تُجمع المقتنيات في شحنة واحدة مع حق المعاينة عند الباب قبل الدفع.
                </span>
              </div>

              <button
                type="button"
                onClick={handleAddAllToCart}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-[8px] bg-brand-primary hover:bg-brand-primary-hover text-white text-xs sm:text-sm font-bold transition-colors whitespace-nowrap cursor-pointer border-0"
              >
                <span>نقل الكل إلى السلة ({items.length})</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4 md:gap-5">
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
          /* Empty State matching favorites-demo.html */
          <section
            className="max-w-[32rem] mx-auto my-8 py-12 px-6 text-center bg-brand-surface border border-brand-border rounded-[16px] shadow-card space-y-3"
            aria-labelledby="favorites-empty-title"
          >
            <div className="w-14 h-14 mx-auto rounded-full bg-brand-primary-soft text-brand-primary-hover flex items-center justify-center">
              <svg className="w-[22px] h-[22px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
              </svg>
            </div>

            <h2 id="favorites-empty-title" className="font-alexandria text-lg font-bold text-brand-dark m-0">
              المفضلة فارغة
            </h2>

            <p className="text-xs sm:text-sm text-brand-muted max-w-md mx-auto leading-relaxed m-0">
              اضغط القلب على أي منتج أثناء تصفحك لتجده هنا لاحقاً.
            </p>

            <div className="pt-2 flex items-center justify-center gap-3 flex-wrap">
              <Link
                href="/explore"
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-[8px] bg-brand-primary hover:bg-brand-primary-hover text-white text-xs sm:text-sm font-bold transition-colors no-underline"
              >
                <span>تسوّق المنتجات</span>
              </Link>
              <Link
                href="/"
                className="inline-flex items-center justify-center min-h-[44px] px-4 rounded-[8px] bg-brand-surface hover:bg-brand-bg border border-brand-border text-brand-dark text-xs sm:text-sm font-bold transition-colors no-underline"
              >
                <span>الرئيسية</span>
              </Link>
            </div>
          </section>
        )}
      </main>

      {toastVisible && (
        <div
          role="status"
          className="fixed bottom-20 sm:bottom-8 left-1/2 -translate-x-1/2 z-50 bg-brand-dark text-white px-5 py-2.5 rounded-full text-xs sm:text-sm font-bold shadow-xl"
        >
          <span>{toastMsg}</span>
        </div>
      )}
    </div>
  );
}

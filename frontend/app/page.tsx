'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { HeroSlider } from '@/components/home/HeroSlider';
import { CategoryStrip } from '@/components/home/CategoryStrip';
import { ProductCard } from '@/components/ui/ProductCard';
import { ThreePillarsBanner } from '@/components/home/ThreePillarsBanner';
import { CuratedStores } from '@/components/home/CuratedStores';
import {
  catalogService,
  type ApiCategory,
  type CatalogProduct,
  type CatalogStore,
} from '@/features/catalog/catalog.service';

export default function HomePage() {
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [categories, setCategories] = useState<ApiCategory[]>([]);
  const [stores, setStores] = useState<CatalogStore[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isStoresLoading, setIsStoresLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    catalogService
      .getCategories()
      .then((items) => {
        if (active && items.length > 0) setCategories(items);
      })
      .catch(() => {
        // Fallback gracefully to predefined categories
      });

    catalogService
      .getStores()
      .then((items) => {
        if (active && items.length > 0) setStores(items);
      })
      .catch(() => {
        // Fallback gracefully to curated stores
      })
      .finally(() => {
        if (active) setIsStoresLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setLoadError(null);
    catalogService
      .getProducts({ categoryId: selectedCategoryId || undefined })
      .then((items) => {
        if (active) setProducts(items);
      })
      .catch(() => {
        if (active) setLoadError('تعذر تحميل المنتجات حالياً، يرجى المحاولة مجدداً.');
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedCategoryId]);

  const selectedCategoryTitle = categories.find((c) => c._id === selectedCategoryId)?.title;

  return (
    <main className="pb-16 md:pb-8 font-almarai">
      {/* 1. HERO INTERACTIVE PRODUCT & CAMPAIGN SLIDER (HOME-03) */}
      <HeroSlider />

      {/* 2. QUICK CATEGORIES WITH REAL BACKEND DATA & TABLER ICONS (CAT-02) */}
      <CategoryStrip
        categories={categories}
        selectedCategoryId={selectedCategoryId}
        onSelect={setSelectedCategoryId}
      />

      {/* 3. CURATED PRODUCTS GRID (HOME-33 / CARD-03) */}
      <section
        id="catalog"
        className="max-w-[var(--container-max)] mx-auto px-4 min-[801px]:px-8 pt-6 w-full"
        aria-labelledby="curated-head"
      >
        <div className="flex items-center justify-between gap-3 mb-3.5">
          <h2
            id="curated-head"
            className="font-alexandria text-[18px] min-[801px]:text-[20px] font-bold text-brand-dark leading-[1.6] m-0"
          >
            {selectedCategoryTitle ? `منتجات قسم: ${selectedCategoryTitle}` : 'اختيارات من السوق'}
          </h2>
          <Link
            href="/explore"
            className="inline-flex items-center gap-1 min-h-[44px] text-[13px] font-bold text-brand-primary hover:underline underline-offset-4 whitespace-nowrap no-underline"
          >
            <span>عرض كل المنتجات</span>
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M19 12H5m7-7-7 7 7 7" />
            </svg>
          </Link>
        </div>

        {isLoading && products.length === 0 ? (
          <div
            className="grid grid-cols-2 min-[700px]:grid-cols-3 min-[1100px]:grid-cols-4 min-[1400px]:grid-cols-5 gap-x-3 gap-y-6 min-[801px]:gap-x-5 min-[801px]:gap-y-8"
            aria-busy="true"
            aria-label="جارٍ تحميل المنتجات"
          >
            {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
              <div
                key={n}
                className="rounded-[14px] border border-brand-border bg-white overflow-hidden animate-pulse"
                aria-hidden="true"
              >
                <div className="aspect-square bg-[#E9ECF2]" />
                <div className="p-3 space-y-2.5">
                  <div className="h-3.5 w-3/4 bg-[#E9ECF2] rounded" />
                  <div className="h-3 w-1/2 bg-[#E9ECF2] rounded" />
                  <div className="h-9 w-full bg-[#E9ECF2] rounded-[8px] mt-3" />
                </div>
              </div>
            ))}
          </div>
        ) : loadError ? (
          <div className="py-12 px-5 text-center bg-white rounded-[12px] border border-brand-border">
            <p className="text-sm font-bold text-brand-dark m-0 mb-2">{loadError}</p>
            <button
              type="button"
              onClick={() => setSelectedCategoryId((prev) => prev)}
              className="inline-flex items-center justify-center min-h-[44px] px-4 rounded-[8px] bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-bold border-0 cursor-pointer"
            >
              إعادة المحاولة
            </button>
          </div>
        ) : products.length === 0 ? (
          <div className="py-12 px-5 text-center bg-white rounded-[12px] border border-brand-border">
            <h3 className="font-alexandria text-base font-bold text-brand-dark m-0">
              لا توجد منتجات متوفرة حالياً في هذا القسم
            </h3>
            <p className="text-xs text-brand-muted mt-1.5 mb-4">
              جرّب تصفح قسم آخر أو استعراض كافة المنتجات المتوفرة في السوق.
            </p>
            {selectedCategoryId !== null ? (
              <button
                type="button"
                onClick={() => setSelectedCategoryId(null)}
                className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-[8px] bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-bold border-0 cursor-pointer"
              >
                عرض كل المنتجات
              </button>
            ) : (
              <Link
                href="/explore"
                className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-[8px] bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-bold no-underline"
              >
                استكشف السوق
              </Link>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-2 min-[700px]:grid-cols-3 min-[1100px]:grid-cols-4 min-[1400px]:grid-cols-5 gap-x-3 gap-y-6 min-[801px]:gap-x-5 min-[801px]:gap-y-8">
            {products.slice(0, 10).map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </section>

      {/* 4. CURATED VERIFIED LOCAL STORES (HOME-03) */}
      <CuratedStores stores={stores} isLoading={isStoresLoading} />

      {/* 5. COMPACT SERVICE INFO STRIP (HOME-03) */}
      <ThreePillarsBanner />
    </main>
  );
}

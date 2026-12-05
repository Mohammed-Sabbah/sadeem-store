'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { HeroSlider } from '@/components/home/HeroSlider';
import { CategoryStrip } from '@/components/home/CategoryStrip';
import { ProductCard } from '@/components/ui/ProductCard';
import { CuratedStores } from '@/components/home/CuratedStores';
import { IconChevronLeft } from '@/components/ui/icons';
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
  const [isLoading, setIsLoading] = useState(true);
  const [isStoresLoading, setIsStoresLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadHomeData = useCallback(async () => {
    try {
      const [cats, liveStores, items] = await Promise.all([
        catalogService.getCategories().catch(() => [] as ApiCategory[]),
        catalogService.getStores().catch(() => [] as CatalogStore[]),
        catalogService.getProducts(),
      ]);

      if (cats.length > 0) setCategories(cats);
      if (liveStores.length > 0) setStores(liveStores);

      const sorted = [...items].sort(
        (a, b) => Number(Boolean(b.isFeatured)) - Number(Boolean(a.isFeatured))
      );
      setProducts(sorted);
      setLoadError(null);
    } catch {
      setLoadError('تعذر تحميل المنتجات حالياً، يرجى المحاولة مجدداً.');
    } finally {
      setIsLoading(false);
      setIsStoresLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    Promise.all([
      catalogService.getCategories().catch(() => [] as ApiCategory[]),
      catalogService.getStores().catch(() => [] as CatalogStore[]),
      catalogService.getProducts(),
    ])
      .then(([cats, liveStores, items]) => {
        if (!active) return;
        if (cats.length > 0) setCategories(cats);
        if (liveStores.length > 0) setStores(liveStores);
        const sorted = [...items].sort(
          (a, b) => Number(Boolean(b.isFeatured)) - Number(Boolean(a.isFeatured))
        );
        setProducts(sorted);
        setLoadError(null);
      })
      .catch(() => {
        if (active) setLoadError('تعذر تحميل المنتجات حالياً، يرجى المحاولة مجدداً.');
      })
      .finally(() => {
        if (active) {
          setIsLoading(false);
          setIsStoresLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="pb-16 md:pb-8 font-almarai">
      {/* 1. HERO INTERACTIVE PRODUCT & CAMPAIGN SLIDER */}
      <HeroSlider />

      {/* 2. QUICK CATEGORIES -> NAVIGATES DIRECTLY TO /explore?category=<id> */}
      <CategoryStrip categories={categories} />

      {/* 3. CURATED PRODUCTS GRID */}
      <section
        id="catalog"
        className="max-w-[var(--container-max)] mx-auto px-3.5 sm:px-5 min-[801px]:px-8 pt-6 w-full"
        aria-labelledby="curated-head"
      >
        <div className="flex items-center justify-between gap-3 mb-3.5">
          <h2
            id="curated-head"
            className="font-alexandria text-[18px] min-[801px]:text-[20px] font-bold text-brand-dark leading-[1.6] m-0"
          >
            اختيارات من السوق
          </h2>
          <Link
            href="/explore"
            className="inline-flex items-center gap-1 min-h-[44px] text-[13px] font-bold text-brand-primary hover:underline underline-offset-4 whitespace-nowrap no-underline"
          >
            <span>عرض كل المنتجات</span>
            <IconChevronLeft size={16} aria-hidden="true" />
          </Link>
        </div>

        {isLoading && products.length === 0 ? (
          <div
            className="grid grid-cols-2 min-[700px]:grid-cols-3 min-[1024px]:grid-cols-4 gap-3.5 sm:gap-5"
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
              onClick={() => {
                setIsLoading(true);
                setLoadError(null);
                void loadHomeData();
              }}
              className="inline-flex items-center justify-center min-h-[44px] px-4 rounded-[8px] bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-bold border-0 cursor-pointer"
            >
              إعادة المحاولة
            </button>
          </div>
        ) : products.length === 0 ? (
          <div className="py-12 px-5 text-center bg-white rounded-[12px] border border-brand-border">
            <h3 className="font-alexandria text-base font-bold text-brand-dark m-0">
              لا توجد منتجات متوفرة حالياً
            </h3>
            <p className="text-xs text-brand-muted mt-1.5 mb-4">
              جرّب استعراض كافة المتاجر والمنتجات المتوفرة في السوق.
            </p>
            <Link
              href="/explore"
              className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-[8px] bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-bold no-underline"
            >
              استكشف السوق
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 min-[700px]:grid-cols-3 min-[1024px]:grid-cols-4 gap-3.5 sm:gap-5">
            {products.slice(0, 8).map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </section>

      {/* 4. CURATED LOCAL STORES */}
      <CuratedStores stores={stores} isLoading={isStoresLoading} />
    </main>
  );
}

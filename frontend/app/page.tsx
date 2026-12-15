'use client';

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { HeroSlider } from '@/components/home/HeroSlider';
import { PromoHighlightBanner } from '@/components/home/PromoHighlightBanner';
import { CategoryStrip } from '@/components/home/CategoryStrip';
import { MealsStrip } from '@/components/home/MealsStrip';
import { BudgetDealsSection } from '@/components/home/BudgetDealsSection';
import { RestaurantsStrip } from '@/components/home/RestaurantsStrip';
import { ProductCard } from '@/components/ui/ProductCard';
import { CuratedStores } from '@/components/home/CuratedStores';
import { SectionHeader } from '@/components/home/SectionHeader';
import { SectionWave } from '@/components/home/SectionWave';
import { IconPackage } from '@/components/ui/icons';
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

  const restaurants = useMemo(
    () => stores.filter((s) => s.storeType === 'restaurant'),
    [stores]
  );

  const restaurantMeals = useMemo(
    () => products.filter((p) => p.vendor?.storeType === 'restaurant'),
    [products]
  );

  const retailProducts = useMemo(() => {
    const nonRestaurant = products.filter((p) => p.vendor?.storeType !== 'restaurant');
    return nonRestaurant.length > 0 ? nonRestaurant : products;
  }, [products]);

  const loadHomeData = useCallback(async () => {
    try {
      const [cats, liveStores, items] = await Promise.all([
        catalogService.getCategories().catch(() => [] as ApiCategory[]),
        catalogService.getStores().catch(() => [] as CatalogStore[]),
        catalogService.getProducts(),
      ]);

      setCategories(cats);
      setStores(liveStores);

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
        setCategories(cats);
        setStores(liveStores);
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

  const showCategoriesBand = isLoading || categories.length > 0;
  const showBudgetBand = isLoading || products.some((p) => p.inStock);

  return (
    <main className="min-h-screen bg-[var(--sd-section-canvas)] pt-4 sm:pt-6 pb-20 md:pb-12 font-almarai">
      {/* 1. HERO + YELLOW-ORANGE DEALS BANNER */}
      <div className="space-y-5 sm:space-y-6 pb-6 sm:pb-8">
        <HeroSlider />
        <PromoHighlightBanner products={products} />
      </div>

      {/* 2. FOOD FIRST: Soft Warm Cream Band (Top + Bottom Waves) */}
      <SectionWave direction="top" fill="var(--sd-section-food)" circleSize={26} />
      <div
        id="food"
        className="w-full bg-[var(--sd-section-food)] py-7 sm:py-9 space-y-8 sm:space-y-10"
      >
        <MealsStrip
          meals={restaurantMeals}
          restaurants={restaurants}
          isLoading={isLoading}
        />
        <RestaurantsStrip
          restaurants={restaurants}
          isLoading={isStoresLoading}
        />
      </div>
      <SectionWave direction="bottom" fill="var(--sd-section-food)" circleSize={26} />

      <div className="h-5 sm:h-7" aria-hidden="true" />

      {/* 3. BUDGET PICKS EARLY: Mint-Teal Glow Band (--sd-glow-soft #E7F8F5) */}
      {showBudgetBand && (
        <>
          <SectionWave direction="top" fill="var(--sd-section-teal)" circleSize={26} />
          <div className="w-full bg-[var(--sd-section-teal)] py-7 sm:py-9">
            <BudgetDealsSection products={products} isLoading={isLoading} />
          </div>
          <SectionWave direction="bottom" fill="var(--sd-section-teal)" circleSize={26} />

          <div className="h-5 sm:h-7" aria-hidden="true" />
        </>
      )}

      {/* 4. CATEGORIES: Indigo Mist Band (--sd-primary-soft #EFEFFD) */}
      {showCategoriesBand && (
        <>
          <SectionWave direction="top" fill="var(--sd-section-indigo)" circleSize={26} />
          <div className="w-full bg-[var(--sd-section-indigo)] py-7 sm:py-9">
            <CategoryStrip
              categories={categories}
              isLoading={isLoading}
            />
          </div>
          <SectionWave direction="bottom" fill="var(--sd-section-indigo)" circleSize={26} />

          <div className="h-5 sm:h-7" aria-hidden="true" />
        </>
      )}

      {/* 5. CURATED PRODUCTS: Cerulean Sky Band (--sd-secondary-soft #E9F6FA) */}
      <SectionWave direction="top" fill="var(--sd-section-sky)" circleSize={26} />
      <div className="w-full bg-[var(--sd-section-sky)] py-7 sm:py-9">
        <section
          id="catalog"
          className="max-w-[var(--container-max)] mx-auto px-3.5 sm:px-5 min-[801px]:px-8 w-full"
          aria-labelledby="curated-head"
        >
          <SectionHeader
            id="curated-head"
            title="اختيارات من المتاجر"
            subtitle="منتجات مختارة جاهزة للطلب والتوصيل"
            href="/explore"
            linkLabel="عرض كل المنتجات"
            accentClass="bg-white text-[var(--brand-primary)] border-[var(--brand-primary-border)]"
            icon={<IconPackage size={18} />}
          />

          {isLoading && products.length === 0 ? (
            <div
              className="grid grid-cols-2 min-[700px]:grid-cols-3 min-[1024px]:grid-cols-4 gap-3.5 sm:gap-5"
              aria-busy="true"
              aria-label="جارٍ تحميل المنتجات"
            >
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                <div
                  key={n}
                  className="rounded-[20px] border border-brand-border bg-white overflow-hidden animate-pulse"
                  aria-hidden="true"
                >
                  <div className="aspect-square bg-[var(--brand-surface-alt)]" />
                  <div className="p-3 space-y-2.5">
                    <div className="h-3.5 w-3/4 bg-[var(--brand-surface-alt)] rounded" />
                    <div className="h-3 w-1/2 bg-[var(--brand-surface-alt)] rounded" />
                    <div className="h-9 w-full bg-[var(--brand-surface-alt)] rounded-[12px] mt-3" />
                  </div>
                </div>
              ))}
            </div>
          ) : loadError ? (
            <div className="py-12 px-5 text-center bg-white rounded-[20px] border border-brand-border">
              <p className="text-sm font-bold text-brand-dark m-0 mb-2">{loadError}</p>
              <button
                type="button"
                onClick={() => {
                  setIsLoading(true);
                  setLoadError(null);
                  void loadHomeData();
                }}
                className="inline-flex items-center justify-center min-h-[44px] px-4 rounded-full bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-bold border-0 cursor-pointer"
              >
                إعادة المحاولة
              </button>
            </div>
          ) : retailProducts.length === 0 ? (
            <div className="py-12 px-5 text-center bg-white rounded-[20px] border border-brand-border">
              <h3 className="font-alexandria text-base font-bold text-brand-dark m-0">
                لا توجد منتجات متوفرة حالياً
              </h3>
              <p className="text-xs text-brand-muted mt-1.5 mb-4">
                جرّب استعراض كافة المتاجر والمنتجات المتوفرة في السوق.
              </p>
              <Link
                href="/explore"
                className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-full bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-bold no-underline"
              >
                استكشف السوق
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-2 min-[700px]:grid-cols-3 min-[1024px]:grid-cols-4 gap-3.5 sm:gap-5">
              {retailProducts.slice(0, 8).map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}
        </section>
      </div>
      <SectionWave direction="bottom" fill="var(--sd-section-sky)" circleSize={26} />

      <div className="h-5 sm:h-7" aria-hidden="true" />

      {/* 6. LOCAL STORES: Cosmic Navy Soft Band (Top + Bottom Waves) */}
      <SectionWave direction="top" fill="var(--sd-section-navy)" circleSize={26} />
      <div className="w-full bg-[var(--sd-section-navy)] py-7 sm:py-9">
        <CuratedStores
          stores={stores}
          isLoading={isStoresLoading}
        />
      </div>
      <SectionWave direction="bottom" fill="var(--sd-section-navy)" circleSize={26} />
    </main>
  );
}

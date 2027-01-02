'use client';

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { HeroSlider } from '@/components/home/HeroSlider';
import { homeSettled } from '@/features/pwa/startup';
import { PromoHighlightBanner } from '@/components/home/PromoHighlightBanner';
import { CategoryStrip } from '@/components/home/CategoryStrip';
import { MealsStrip } from '@/components/home/MealsStrip';
import { BudgetDealsSection } from '@/components/home/BudgetDealsSection';
import { RestaurantsStrip } from '@/components/home/RestaurantsStrip';
import { ProductCard } from '@/components/ui/ProductCard';
import { CuratedStores } from '@/components/home/CuratedStores';
import { SectionHeader } from '@/components/home/SectionHeader';
import {
  catalogService,
  type ApiCategory,
  type CatalogProduct,
  type CatalogStore,
} from '@/features/catalog/catalog.service';

export default function HomePage() {
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [curatedSlides, setCuratedSlides] = useState<Array<{ product: CatalogProduct; badge: string }>>([]);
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
      const [cats, liveStores, items, heroSlides] = await Promise.all([
        catalogService.getCategories().catch(() => [] as ApiCategory[]),
        catalogService.getStores().catch(() => [] as CatalogStore[]),
        catalogService.getProducts(),
        catalogService.getHeroSlider().catch(() => [] as Array<{ product: CatalogProduct; badge: string }>),
      ]);

      setCategories(cats);
      setStores(liveStores);
      setCuratedSlides(heroSlides);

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
      catalogService.getHeroSlider().catch(() => [] as Array<{ product: CatalogProduct; badge: string }>),
    ])
      .then(([cats, liveStores, items, heroSlides]) => {
        if (!active) return;
        setCategories(cats);
        setStores(liveStores);
        setCuratedSlides(heroSlides);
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

  useEffect(() => {
    if (!isLoading) window.dispatchEvent(new Event(homeSettled));
  }, [isLoading]);

  const showCategoriesBand = isLoading || categories.length > 0;
  const showBudgetBand = isLoading || products.some((p) => p.inStock);

  return (
    <main className="min-h-screen bg-[var(--brand-bg)] pb-12">
      {/* 1. HERO WITH INTEGRATED HEADER + OVERLAPPING SEARCH */}
      <HeroSlider products={products} curatedSlides={curatedSlides} isLoading={isLoading} />

      {/* 2. DAILY DEALS BANNER */}
      <PromoHighlightBanner products={products} />

      {/* 3. CATEGORIES STRIP */}
      {showCategoriesBand && (
        <div className="mt-[21px] min-[801px]:mt-7">
          <CategoryStrip categories={categories} isLoading={isLoading} />
        </div>
      )}

      {/* 4. RESTAURANT MEALS */}
      <div id="food" className="mt-6 min-[801px]:mt-8 scroll-mt-20">
        <MealsStrip
          meals={restaurantMeals}
          restaurants={restaurants}
          isLoading={isLoading}
        />
      </div>

      {/* 5. BUDGET PICKS FULL-WIDTH BAND */}
      {showBudgetBand && (
        <div className="mt-6 min-[801px]:mt-8">
          <BudgetDealsSection products={products} isLoading={isLoading} />
        </div>
      )}

      {/* 6. RESTAURANTS */}
      <div className="mt-6 min-[801px]:mt-8">
        <RestaurantsStrip
          restaurants={restaurants}
          isLoading={isStoresLoading}
        />
      </div>

      {/* 7. CURATED STORE PRODUCTS */}
      <section
        id="catalog"
        className="w-[91%] max-w-[var(--container-max)] mx-auto mt-6 min-[801px]:mt-8 scroll-mt-20"
        aria-labelledby="curated-head"
      >
        <SectionHeader
          id="curated-head"
          title="اختيارات من المتاجر"
          href="/explore"
          linkLabel="عرض الكل"
        />

        {isLoading && products.length === 0 ? (
          <div
            className="grid grid-cols-2 min-[700px]:grid-cols-3 min-[1024px]:grid-cols-4 gap-3 min-[801px]:gap-4"
            aria-busy="true"
            aria-label="جارٍ تحميل المنتجات"
          >
            {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
              <div
                key={n}
                className="rounded-[20px] border border-[#EEEEF4] bg-white p-[7px] animate-pulse"
                aria-hidden="true"
              >
                <div className="aspect-square rounded-[14px] bg-[#F6F6F8]" />
                <div className="p-2.5 space-y-2.5">
                  <div className="h-3.5 w-3/4 bg-[#EEEFF7] rounded" />
                  <div className="h-3 w-1/2 bg-[#EEEFF7] rounded" />
                  <div className="h-8 w-full bg-[#EEEFF7] rounded-full mt-2" />
                </div>
              </div>
            ))}
          </div>
        ) : loadError ? (
          <div className="py-12 px-5 text-center bg-white rounded-[20px] border border-[#EEEEF4]">
            <p className="text-sm font-bold text-[#151731] m-0 mb-2">{loadError}</p>
            <button
              type="button"
              onClick={() => {
                setIsLoading(true);
                setLoadError(null);
                void loadHomeData();
              }}
              className="inline-flex items-center justify-center min-h-[42px] px-5 rounded-full bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-xs font-bold border-0 cursor-pointer"
            >
              إعادة المحاولة
            </button>
          </div>
        ) : retailProducts.length === 0 ? (
          <div className="py-12 px-5 text-center bg-white rounded-[20px] border border-[#EEEEF4]">
            <h3 className="text-base font-bold text-[#151731] m-0">
              لا توجد منتجات متوفرة حالياً
            </h3>
            <p className="text-xs text-[var(--brand-muted)] mt-1.5 mb-4">
              جرّب استعراض كافة المتاجر والمنتجات المتوفرة في السوق.
            </p>
            <Link
              href="/explore"
              className="inline-flex items-center justify-center min-h-[42px] px-5 rounded-full bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-xs font-bold no-underline"
            >
              استكشف السوق
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 min-[700px]:grid-cols-3 min-[1024px]:grid-cols-4 gap-3 min-[801px]:gap-4">
            {retailProducts.slice(0, 8).map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </section>

      {/* 8. LOCAL STORES */}
      <div className="mt-6 min-[801px]:mt-8 scroll-mt-20">
        <CuratedStores
          stores={stores}
          isLoading={isStoresLoading}
        />
      </div>
    </main>
  );
}

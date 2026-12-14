'use client';

import React, { useState, useEffect, useMemo, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  catalogService,
  type CatalogStore,
  type CatalogProduct,
  type ApiCategory,
} from '@/features/catalog/catalog.service';
import { ProductCard } from '@/components/ui/ProductCard';
import { Breadcrumbs } from '@/components/ui/Breadcrumbs';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  IconCheck,
  IconChevronLeft,
  IconGrid,
  IconMapPin,
  IconPackage,
  IconSearch,
  IconSliders,
  IconStore,
  IconX,
  IconZap,
} from '@/components/ui/icons';
import { SITE_BRAND } from '@/config/siteConfig';
import { useStoreTaxonomy } from '@/features/store/hooks/useStoreTaxonomy';
import { RestaurantStatusBadge } from '@/components/store/RestaurantStatusBadge';
import { UtensilsCrossed } from 'lucide-react';


type ProductSortOption = 'featured' | 'newest' | 'low' | 'high' | 'discount';
type StoreSortOption = 'featured' | 'products' | 'newest';

const PRODUCT_SORT_LABELS: Record<ProductSortOption, string> = {
  featured: 'المميزة أولاً',
  newest: 'الأحدث',
  low: 'الأقل سعراً',
  high: 'الأعلى سعراً',
  discount: 'أعلى خصم',
};

const STORE_SORT_LABELS: Record<StoreSortOption, string> = {
  featured: 'الأكثر نشاطاً',
  products: 'الأكثر منتجات',
  newest: 'الأحدث انضماماً',
};

function getDiscountPercent(p: CatalogProduct): number {
  if (!p.originalPrice || p.originalPrice <= p.price) return 0;
  return Math.round(((p.originalPrice - p.price) / p.originalPrice) * 100);
}

function ExploreContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const paramsKey = searchParams.toString();

  const urlTab = searchParams.get('tab') === 'stores' ? 'stores' : 'products';
  const urlQuery = searchParams.get('q') || '';
  const urlCategory = searchParams.get('category');
  const urlDeals = searchParams.get('deals') === '1' || searchParams.get('deals') === 'true';
  const rawType = searchParams.get('type');
  const urlStoreType: 'all' | 'general' | 'restaurant' =
    rawType === 'restaurant' || rawType === 'general' ? rawType : 'all';

  const [prevParamsKey, setPrevParamsKey] = useState(paramsKey);
  const [activeTab, setActiveTab] = useState<'products' | 'stores'>(urlTab);
  const [storeTypeFilter, setStoreTypeFilter] = useState<'all' | 'general' | 'restaurant'>(urlStoreType);
  const [searchQuery, setSearchQuery] = useState<string>(urlQuery);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(urlCategory);
  const [selectedCity, setSelectedCity] = useState<string>('الكل');
  const [productSort, setProductSort] = useState<ProductSortOption>('featured');
  const [storeSort, setStoreSort] = useState<StoreSortOption>('featured');
  const [onlyDeals, setOnlyDeals] = useState<boolean>(urlDeals);
  const [onlyInStock, setOnlyInStock] = useState<boolean>(false);
  const [isFilterOpen, setIsFilterOpen] = useState<boolean>(false);

  if (paramsKey !== prevParamsKey) {
    setPrevParamsKey(paramsKey);
    setActiveTab(urlTab);
    setStoreTypeFilter(urlStoreType);
    setSearchQuery(urlQuery);
    setSelectedCategory(urlCategory);
    setOnlyDeals(urlDeals);
  }

  const [stores, setStores] = useState<CatalogStore[]>([]);
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [categories, setCategories] = useState<ApiCategory[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const { deliveryGovernorates } = useStoreTaxonomy();

  const cityOptions = useMemo(() => {
    const names = new Set<string>(['\u0627\u0644\u0643\u0644']);
    deliveryGovernorates.forEach((gov) => {
      gov.cities.forEach((c) => {
        if (c.name && c.name.trim()) names.add(c.name.trim());
      });
    });
    stores.forEach((st) => {
      if (st.city && st.city.trim()) names.add(st.city.trim());
    });
    products.forEach((pr) => {
      if (pr.vendor?.city && pr.vendor.city.trim()) names.add(pr.vendor.city.trim());
    });
    return Array.from(names);
  }, [deliveryGovernorates, stores, products]);

  useEffect(() => {
    let active = true;
    Promise.all([
      catalogService.getStores(),
      catalogService.getProducts(),
      catalogService.getCategories().catch(() => []),
    ])
      .then(([liveStores, liveProducts, liveCategories]) => {
        if (!active) return;
        setStores(liveStores);
        setProducts(liveProducts);
        setCategories(liveCategories);
      })
      .catch(() => {
        if (active) setLoadError('تعذر تحميل دليل المتاجر والمنتجات حالياً.');
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const qLower = searchQuery.trim().toLowerCase();

  const filteredStores = useMemo(() => {
    return stores
      .filter((store) => {
        const matchesType =
          storeTypeFilter === 'all' ||
          (store.storeType || 'general') === storeTypeFilter;
        const matchesCity =
          selectedCity === 'الكل' || (store.city || '').includes(selectedCity);
        const matchesSearch =
          !qLower ||
          store.name.toLowerCase().includes(qLower) ||
          (store.description || '').toLowerCase().includes(qLower) ||
          (store.city || '').toLowerCase().includes(qLower) ||
          (store.categories || []).some((cat) =>
            cat.title.toLowerCase().includes(qLower)
          );
        return matchesType && matchesCity && matchesSearch;
      })
      .sort((a, b) => {
        if (storeSort === 'products') {
          return (b.productsCount || 0) - (a.productsCount || 0);
        }
        if (storeSort === 'newest') {
          return (
            new Date(b.createdAt || 0).getTime() -
            new Date(a.createdAt || 0).getTime()
          );
        }
        const scoreA = (a.ordersCount || 0) * 2 + (a.productsCount || 0);
        const scoreB = (b.ordersCount || 0) * 2 + (b.productsCount || 0);
        return scoreB - scoreA;
      });
  }, [stores, storeTypeFilter, selectedCity, qLower, storeSort]);

  const filteredProducts = useMemo(() => {
    return products
      .filter((p) => {
        const matchesType =
          storeTypeFilter === 'all' ||
          (p.vendor?.storeType || 'general') === storeTypeFilter;
        const matchesCategory =
          !selectedCategory ||
          p.categoryId === selectedCategory ||
          (p.category || '').includes(selectedCategory) ||
          (p.categoryTitle || '').includes(selectedCategory);
        const matchesCity =
          selectedCity === 'الكل' ||
          (p.vendor?.city || '').includes(selectedCity);
        const matchesSearch =
          !qLower ||
          p.title.toLowerCase().includes(qLower) ||
          (p.vendor?.name || '').toLowerCase().includes(qLower) ||
          (p.categoryTitle || p.category || '').toLowerCase().includes(qLower);
        const matchesDeals = !onlyDeals || getDiscountPercent(p) > 0;
        const matchesStock = !onlyInStock || (p.inStock && p.stock > 0);
        return (
          matchesType &&
          matchesCategory &&
          matchesCity &&
          matchesSearch &&
          matchesDeals &&
          matchesStock
        );
      })
      .sort((a, b) => {
        if (productSort === 'low') return a.price - b.price;
        if (productSort === 'high') return b.price - a.price;
        if (productSort === 'discount') {
          return getDiscountPercent(b) - getDiscountPercent(a);
        }
        if (productSort === 'newest') {
          return (
            new Date(b.createdAt || 0).getTime() -
            new Date(a.createdAt || 0).getTime()
          );
        }
        const featDiff = Number(Boolean(b.isFeatured)) - Number(Boolean(a.isFeatured));
        if (featDiff !== 0) return featDiff;
        return (b.soldCount || 0) - (a.soldCount || 0);
      });
  }, [
    products,
    storeTypeFilter,
    selectedCategory,
    selectedCity,
    qLower,
    onlyDeals,
    onlyInStock,
    productSort,
  ]);

  const activeAdvancedCount = useMemo(() => {
    const typeCount = storeTypeFilter !== 'all' ? 1 : 0;
    if (activeTab === 'stores') {
      return typeCount + (selectedCity !== 'الكل' ? 1 : 0) + (storeSort !== 'featured' ? 1 : 0);
    }
    return (
      typeCount +
      (selectedCity !== 'الكل' ? 1 : 0) +
      (productSort !== 'featured' ? 1 : 0) +
      (onlyDeals ? 1 : 0) +
      (onlyInStock ? 1 : 0)
    );
  }, [activeTab, storeTypeFilter, selectedCity, productSort, storeSort, onlyDeals, onlyInStock]);

  const hasAnyActiveFilter =
    Boolean(qLower) ||
    Boolean(selectedCategory) ||
    storeTypeFilter !== 'all' ||
    selectedCity !== 'الكل' ||
    onlyDeals ||
    onlyInStock ||
    (activeTab === 'products' ? productSort !== 'featured' : storeSort !== 'featured');

  const clearAllFilters = () => {
    setSearchQuery('');
    setSelectedCategory(null);
    setStoreTypeFilter('all');
    setSelectedCity('الكل');
    setProductSort('featured');
    setStoreSort('featured');
    setOnlyDeals(false);
    setOnlyInStock(false);
    if (urlQuery || urlCategory || rawType) {
      router.replace(activeTab === 'stores' ? '/explore?tab=stores' : '/explore');
    }
  };

  const handleClearSearch = () => {
    setSearchQuery('');
    if (urlQuery) {
      const nextParams = new URLSearchParams(searchParams.toString());
      nextParams.delete('q');
      const qs = nextParams.toString();
      router.replace(qs ? `/explore?${qs}` : '/explore');
    }
  };

  const resultCount =
    activeTab === 'products' ? filteredProducts.length : filteredStores.length;

  const selectedCategoryTitle =
    categories.find((c) => c._id === selectedCategory)?.title || null;

  return (
    <main className="min-h-[75vh] bg-[var(--brand-bg)]">
      {/* Sadeem Cosmic Nebula Editorial Header */}
      <section className="relative overflow-hidden [background:var(--sd-brand-gradient)] text-white border-b border-white/15">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 -start-16 w-64 h-64 rounded-full bg-[#6E52F0]/35 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -end-16 w-72 h-72 rounded-full bg-[#1AB09D]/25 blur-3xl"
        />

        <div className="relative max-w-[var(--container-max)] mx-auto px-3.5 min-[801px]:px-6 py-4 min-[801px]:py-6">
          <Breadcrumbs
            tone="dark"
            items={[
              { label: 'الرئيسية', href: '/' },
              {
                label: activeTab === 'stores' ? 'المتاجر' : 'المنتجات',
                href: selectedCategoryTitle ? '/explore' : undefined,
              },
              ...(selectedCategoryTitle ? [{ label: selectedCategoryTitle }] : []),
            ]}
            className="mb-2.5"
          />
          <div className="flex flex-col min-[760px]:flex-row min-[760px]:items-center justify-between gap-3.5">
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="font-alexandria text-[20px] min-[801px]:text-[25px] font-bold text-white m-0 leading-[1.3]">
                  {activeTab === 'products' ? 'تصفح منتجات الوسطى' : 'دليل متاجر الوسطى'}
                </h1>
                {!isLoading && (
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#FFCF5C] text-[#0D1230] text-[11px] font-extrabold shadow-xs tabular-nums">
                    {activeTab === 'products'
                      ? `${resultCount} منتج`
                      : `${resultCount} متجر`}
                  </span>
                )}
              </div>
            </div>

            {/* Segmented Tab Switcher + Single Filter Sheet Trigger */}
            <div className="flex items-center gap-2.5 flex-wrap sm:flex-nowrap">
              <div
                role="tablist"
                aria-label="نوع التصفح"
                className="inline-flex items-center p-1 rounded-[14px] bg-[#0D1230]/45 backdrop-blur-md border border-white/15"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'products'}
                  onClick={() => setActiveTab('products')}
                  className={`inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-[10px] text-[13px] font-extrabold transition-all cursor-pointer border-0 ${
                    activeTab === 'products'
                      ? 'bg-white text-[#0D1230] shadow-xs'
                      : 'bg-transparent text-[#DCE3FA] hover:text-white'
                  }`}
                >
                  <IconGrid size={15} aria-hidden="true" />
                  <span>المنتجات</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'stores'}
                  onClick={() => setActiveTab('stores')}
                  className={`inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-[10px] text-[13px] font-extrabold transition-all cursor-pointer border-0 ${
                    activeTab === 'stores'
                      ? 'bg-white text-[#0D1230] shadow-xs'
                      : 'bg-transparent text-[#DCE3FA] hover:text-white'
                  }`}
                >
                  <IconStore size={15} aria-hidden="true" />
                  <span>المتاجر</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setIsFilterOpen(true)}
                className={`inline-flex items-center gap-2 min-h-[44px] px-4 rounded-[14px] border text-[13px] font-bold transition-colors cursor-pointer ${
                  activeAdvancedCount > 0
                    ? 'bg-[#FFCF5C] border-[#FFE08C] text-[#0D1230]'
                    : 'bg-white/12 backdrop-blur-md border-white/25 text-white hover:bg-white/20'
                }`}
              >
                <IconSliders size={16} aria-hidden="true" />
                <span>تصفية وترتيب</span>
                {activeAdvancedCount > 0 && (
                  <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-[#0D1230] text-white text-[11px] font-bold tabular-nums">
                    {activeAdvancedCount}
                  </span>
                )}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Clean Elevated Quick Filter Bar */}
      <section className="bg-[var(--brand-surface)] border-b border-[var(--brand-border)] shadow-[var(--shadow-subtle)]">
        <div className="max-w-[var(--container-max)] mx-auto px-3.5 min-[801px]:px-6 py-3">
          {/* Single Clean Quick Filter Strip */}
          <div className="flex items-center gap-2 overflow-x-auto pb-0.5 no-scrollbar">
            <button
              type="button"
              onClick={() =>
                setStoreTypeFilter(storeTypeFilter === 'restaurant' ? 'all' : 'restaurant')
              }
              className={`shrink-0 min-h-[36px] px-3.5 rounded-full text-[12px] font-extrabold border transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                storeTypeFilter === 'restaurant'
                  ? 'bg-[#FFCF5C] text-[#0D1230] border-[#F5B841]'
                  : 'bg-[var(--sd-amber-soft)] text-[var(--brand-warning)] border-[var(--brand-warning-border)] hover:border-[#F5B841]'
              }`}
            >
              <UtensilsCrossed size={13} aria-hidden="true" />
              <span>المطاعم والوجبات</span>
            </button>
            <button
              type="button"
              onClick={() =>
                setStoreTypeFilter(storeTypeFilter === 'general' ? 'all' : 'general')
              }
              className={`shrink-0 min-h-[36px] px-3.5 rounded-full text-[12px] font-bold border transition-colors cursor-pointer ${
                storeTypeFilter === 'general'
                  ? 'bg-[#0D1230] text-white border-[#0D1230]'
                  : 'bg-[var(--brand-surface)] text-[var(--brand-dark)] border-[var(--brand-border)] hover:border-[var(--brand-primary-border)]'
              }`}
            >
              المتاجر العامة
            </button>
            {activeTab === 'products' ? (
              <>
                <button
                  type="button"
                  onClick={() => setSelectedCategory(null)}
                  className={`shrink-0 min-h-[36px] px-3.5 rounded-full text-[12px] font-bold border transition-colors cursor-pointer ${
                    !selectedCategory
                      ? 'bg-[#0D1230] text-white border-[#0D1230]'
                      : 'bg-[var(--brand-surface)] text-[var(--brand-dark)] border-[var(--brand-border)] hover:border-[var(--brand-primary-border)]'
                  }`}
                >
                  كل التصنيفات
                </button>
                {categories.map((cat) => {
                  const isActive =
                    selectedCategory === cat._id || selectedCategory === cat.title;
                  return (
                    <button
                      key={cat._id}
                      type="button"
                      onClick={() => setSelectedCategory(isActive ? null : cat._id)}
                      className={`shrink-0 min-h-[36px] px-3.5 rounded-full text-[12px] font-bold border transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-[#0D1230] text-white border-[#0D1230]'
                          : 'bg-[var(--brand-surface)] text-[var(--brand-dark)] border-[var(--brand-border)] hover:border-[var(--brand-primary-border)]'
                      }`}
                    >
                      {cat.title}
                    </button>
                  );
                })}
              </>
            ) : (
              <>
                {cityOptions.map((city) => {
                const isActive = selectedCity === city;
                return (
                  <button
                    key={city}
                    type="button"
                    onClick={() => setSelectedCity(city)}
                    className={`shrink-0 min-h-[36px] px-3.5 rounded-full text-[12px] font-bold border transition-colors cursor-pointer inline-flex items-center gap-1 ${
                      isActive
                        ? 'bg-[#0D1230] text-white border-[#0D1230]'
                        : 'bg-[var(--brand-surface)] text-[var(--brand-dark)] border-[var(--brand-border)] hover:border-[var(--brand-primary-border)]'
                    }`}
                  >
                    {city !== 'الكل' && (
                      <IconMapPin size={12} aria-hidden="true" />
                    )}
                    <span>{city === 'الكل' ? 'كل المدن' : city}</span>
                  </button>
                );
              })}
              </>
            )}
          </div>

          {/* Active Filters Chips Summary (only rendered when something is narrowed) */}
          {hasAnyActiveFilter && (
            <div className="mt-2.5 flex items-center gap-2 flex-wrap">
              {qLower && (
                <button
                  type="button"
                  onClick={handleClearSearch}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--radius-pill)] bg-[var(--brand-primary-soft)] border border-[var(--brand-primary-border)] text-[12px] font-bold text-[var(--brand-primary-hover)] cursor-pointer"
                >
                  <IconSearch size={12} aria-hidden="true" />
                  <span>بحث: {searchQuery}</span>
                  <IconX size={13} aria-hidden="true" />
                </button>
              )}

              {activeTab === 'products' && selectedCity !== 'الكل' && (
                <button
                  type="button"
                  onClick={() => setSelectedCity('الكل')}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--radius-pill)] bg-[var(--brand-surface)] border border-[var(--brand-border)] text-[12px] font-bold text-[var(--brand-dark)] cursor-pointer"
                >
                  <IconMapPin size={12} aria-hidden="true" />
                  <span>{selectedCity}</span>
                  <IconX size={13} aria-hidden="true" />
                </button>
              )}

              {activeTab === 'products' && onlyDeals && (
                <button
                  type="button"
                  onClick={() => setOnlyDeals(false)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--radius-pill)] bg-[var(--brand-discount-soft)] border border-[var(--brand-rose-border)] text-[12px] font-bold text-[var(--brand-discount)] cursor-pointer"
                >
                  <IconZap size={12} aria-hidden="true" />
                  <span>العروض فقط</span>
                  <IconX size={13} aria-hidden="true" />
                </button>
              )}

              {activeTab === 'products' && onlyInStock && (
                <button
                  type="button"
                  onClick={() => setOnlyInStock(false)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--radius-pill)] bg-[var(--brand-trust-soft)] border border-[var(--brand-trust-border)] text-[12px] font-bold text-[var(--brand-trust-deep)] cursor-pointer"
                >
                  <IconCheck size={12} aria-hidden="true" />
                  <span>المتوفر فقط</span>
                  <IconX size={13} aria-hidden="true" />
                </button>
              )}

              {((activeTab === 'products' && productSort !== 'featured') ||
                (activeTab === 'stores' && storeSort !== 'featured')) && (
                <Badge variant="neutral" size="sm">
                  {activeTab === 'products'
                    ? PRODUCT_SORT_LABELS[productSort]
                    : STORE_SORT_LABELS[storeSort]}
                </Badge>
              )}

              <button
                type="button"
                onClick={clearAllFilters}
                className="text-[12px] font-bold text-[var(--brand-primary-hover)] hover:underline underline-offset-4 px-1.5 py-1 cursor-pointer"
              >
                مسح الفلاتر
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Main Content Area */}
      <section className="max-w-[var(--container-max)] mx-auto px-3.5 min-[801px]:px-6 py-5 min-[801px]:py-7">
        {isLoading ? (
          activeTab === 'products' ? (
            <div className="grid grid-cols-2 min-[640px]:grid-cols-3 min-[1024px]:grid-cols-4 gap-3 min-[801px]:gap-5">
              {Array.from({ length: 8 }).map((_, idx) => (
                <div
                  key={idx}
                  aria-hidden="true"
                  className="rounded-[var(--radius-card)] border border-[var(--brand-border)] bg-[var(--brand-surface)] overflow-hidden animate-pulse"
                >
                  <div className="aspect-[4/4.3] bg-[var(--brand-surface-alt)]" />
                  <div className="p-3 space-y-2">
                    <div className="h-3 w-1/3 bg-[var(--brand-surface-alt)] rounded" />
                    <div className="h-4 w-4/5 bg-[var(--brand-surface-alt)] rounded" />
                    <div className="h-4 w-2/5 bg-[var(--brand-surface-alt)] rounded" />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 min-[640px]:grid-cols-2 min-[1080px]:grid-cols-3 gap-4 min-[801px]:gap-5">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  aria-hidden="true"
                  className="rounded-[var(--radius-card)] border border-[var(--brand-border)] bg-[var(--brand-surface)] overflow-hidden animate-pulse"
                >
                  <div className="aspect-video bg-[var(--brand-surface-alt)]" />
                  <div className="p-4 space-y-2.5">
                    <div className="h-4 w-2/3 bg-[var(--brand-surface-alt)] rounded" />
                    <div className="h-3 w-full bg-[var(--brand-surface-alt)] rounded" />
                    <div className="h-3 w-1/2 bg-[var(--brand-surface-alt)] rounded" />
                  </div>
                </div>
              ))}
            </div>
          )
        ) : loadError ? (
          <div className="max-w-md mx-auto text-center py-14 px-5 rounded-[var(--radius-card)] border border-[var(--brand-border)] bg-[var(--brand-surface-alt)]">
            <p className="text-[14px] font-bold text-[var(--brand-dark)] mb-3">
              {loadError}
            </p>
            <Button variant="primary" size="md" onClick={() => window.location.reload()}>
              إعادة المحاولة
            </Button>
          </div>
        ) : activeTab === 'products' ? (
          filteredProducts.length > 0 ? (
            <div className="grid grid-cols-2 min-[640px]:grid-cols-3 min-[1024px]:grid-cols-4 gap-3 min-[801px]:gap-5">
              {filteredProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          ) : (
            <div className="max-w-md mx-auto text-center py-14 px-5 rounded-[var(--radius-card)] border border-[var(--brand-border)] bg-[var(--brand-surface-alt)]">
              <div className="w-12 h-12 rounded-full bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] flex items-center justify-center mx-auto mb-3">
                <IconPackage size={22} aria-hidden="true" />
              </div>
              <h2 className="font-alexandria text-[16px] font-bold text-[var(--brand-dark)] mb-1">
                لا توجد منتجات مطابقة
              </h2>
              <p className="text-[13px] text-[var(--brand-muted)] mb-4">
                جرّب إزالة بعض الفلاتر أو التبديل إلى جميع التصنيفات والمدن.
              </p>
              <Button variant="soft" size="md" onClick={clearAllFilters}>
                عرض جميع المنتجات
              </Button>
            </div>
          )
        ) : filteredStores.length > 0 ? (
          <div className="grid grid-cols-1 min-[640px]:grid-cols-2 min-[1080px]:grid-cols-3 gap-4 min-[801px]:gap-5">
            {filteredStores.map((store) => (
              <Link
                key={store.id}
                href={`/store/${store.id}`}
                className="group flex flex-col overflow-hidden rounded-[22px] border border-[var(--brand-border)] bg-[var(--brand-surface)] hover:border-[var(--brand-primary-border)] shadow-[var(--shadow-subtle)] hover:shadow-[var(--shadow-hover)] hover:-translate-y-0.5 transition-all duration-200 no-underline text-[var(--brand-dark)]"
              >
                {/* 16:9 Cosmic-Overlay Store Cover */}
                <div className="relative aspect-video bg-[#0D1230] overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={
                      (store.image && store.image.trim()) ||
                      '/canaan_store_fashion_cover.jpg'
                    }
                    alt={store.name}
                    loading="lazy"
                    className="block w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-[#09121F]/70 via-transparent to-transparent pointer-events-none"
                  />
                  {typeof store.productsCount === 'number' && store.productsCount > 0 && (
                    <div className="absolute top-3 start-3 z-10 pointer-events-none">
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/95 backdrop-blur-md shadow-xs text-[11px] font-extrabold text-[#0D1230]">
                        <IconPackage size={11} className="text-[var(--brand-primary)]" aria-hidden="true" />
                        <span>{store.productsCount} منتج</span>
                      </span>
                    </div>
                  )}
                </div>

                {/* Store Body */}
                <div className="flex-1 flex flex-col p-4">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="font-alexandria text-[15px] font-bold text-[var(--brand-dark)] m-0 leading-[1.35] line-clamp-1 group-hover:text-[var(--brand-primary-hover)] transition-colors">
                      {store.name}
                    </h2>
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--brand-muted)] shrink-0">
                      <IconMapPin size={12} aria-hidden="true" />
                      <span>{store.city || SITE_BRAND.defaultRegionLabel}</span>
                    </span>
                  </div>

                  <p className="text-[12.5px] text-[var(--brand-muted)] mt-1.5 mb-3 line-clamp-2 leading-[1.6]">
                    {store.description ||
                      (store.storeType === 'restaurant'
                        ? 'مطعم مشارك في منصة سَدِيم بتوصيل مباشر.'
                        : 'متجر محلي مشارك في منصة سَدِيم.')}
                  </p>

                  {store.storeType === 'restaurant' && (
                    <div className="mb-2.5">
                      <RestaurantStatusBadge store={store} size="sm" />
                    </div>
                  )}

                  {/* Real Category Pills from Backend */}
                  {store.categories && store.categories.length > 0 && (
                    <div className="flex items-center gap-1.5 flex-wrap mb-3">
                      {store.categories.slice(0, 2).map((cat) => (
                        <span
                          key={cat._id}
                          className="px-2 py-0.5 rounded-[var(--radius-pill)] bg-[var(--brand-surface-alt)] border border-[var(--brand-border)] text-[11px] font-bold text-[var(--brand-dark)]"
                        >
                          {cat.title}
                        </span>
                      ))}
                      {store.categories.length > 2 && (
                        <span className="text-[11px] font-bold text-[var(--brand-muted)]">
                          +{store.categories.length - 2}
                        </span>
                      )}
                    </div>
                  )}

                  {/* Footer Row */}
                  <div className="mt-auto pt-2.5 border-t border-[var(--brand-border)]/70 flex items-center justify-between gap-2 text-[12px]">
                    <span className="inline-flex items-center gap-1 font-bold text-[var(--brand-muted)]">
                      <IconMapPin size={13} className="text-[var(--brand-secondary)]" aria-hidden="true" />
                      <span>{store.city || SITE_BRAND.defaultRegionLabel}</span>
                    </span>
                    <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[var(--brand-bg)] group-hover:bg-[#0D1230] text-[#0D1230] group-hover:text-white text-[11px] font-extrabold transition-colors">
                      <span>دخول المتجر</span>
                      <IconChevronLeft size={13} aria-hidden="true" />
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <div className="max-w-md mx-auto text-center py-14 px-5 rounded-[var(--radius-card)] border border-[var(--brand-border)] bg-[var(--brand-surface-alt)]">
            <div className="w-12 h-12 rounded-full bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] flex items-center justify-center mx-auto mb-3">
              <IconStore size={22} aria-hidden="true" />
            </div>
            <h2 className="font-alexandria text-[16px] font-bold text-[var(--brand-dark)] mb-1">
              لا توجد متاجر مطابقة
            </h2>
            <p className="text-[13px] text-[var(--brand-muted)] mb-4">
              جرّب تغيير المدينة المختارة أو مسح نص البحث.
            </p>
            <Button variant="soft" size="md" onClick={clearAllFilters}>
              عرض جميع المتاجر
            </Button>
          </div>
        )}
      </section>

      {/* Filter & Sort BottomSheet */}
      <BottomSheet
        isOpen={isFilterOpen}
        onClose={() => setIsFilterOpen(false)}
        title="تصفية وترتيب النتائج"
        description={
          activeTab === 'products'
            ? 'خصّص عرض المنتجات حسب الترتيب والمنطقة والتوافر'
            : 'رتّب المتاجر واختر المنطقة المناسبة'
        }
        size="md"
        footer={
          <div className="flex items-center gap-2.5 w-full">
            <Button
              variant="primary"
              size="md"
              className="flex-1"
              onClick={() => setIsFilterOpen(false)}
            >
              عرض النتائج ({resultCount})
            </Button>
            {hasAnyActiveFilter && (
              <Button
                variant="outline"
                size="md"
                onClick={() => {
                  clearAllFilters();
                  setIsFilterOpen(false);
                }}
              >
                إعادة ضبط
              </Button>
            )}
          </div>
        }
      >
        <div className="space-y-5">
          {/* Sort Group */}
          <div>
            <h3 className="font-alexandria text-[13px] font-bold text-[var(--brand-dark)] mb-2.5">
              ترتيب العرض
            </h3>
            <div className="grid grid-cols-2 gap-2">
              {activeTab === 'products'
                ? (Object.keys(PRODUCT_SORT_LABELS) as ProductSortOption[]).map(
                    (key) => {
                      const active = productSort === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setProductSort(key)}
                          className={`min-h-[42px] px-3 rounded-[var(--radius-btn)] border text-[13px] font-bold text-start transition-colors cursor-pointer ${
                            active
                              ? 'bg-[var(--brand-primary-soft)] border-[var(--brand-primary)] text-[var(--brand-primary-hover)]'
                              : 'bg-[var(--brand-surface)] border-[var(--brand-border)] text-[var(--brand-dark)] hover:border-[var(--brand-primary)]'
                          }`}
                        >
                          {PRODUCT_SORT_LABELS[key]}
                        </button>
                      );
                    }
                  )
                : (Object.keys(STORE_SORT_LABELS) as StoreSortOption[]).map(
                    (key) => {
                      const active = storeSort === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setStoreSort(key)}
                          className={`min-h-[42px] px-3 rounded-[var(--radius-btn)] border text-[13px] font-bold text-start transition-colors cursor-pointer ${
                            active
                              ? 'bg-[var(--brand-primary-soft)] border-[var(--brand-primary)] text-[var(--brand-primary-hover)]'
                              : 'bg-[var(--brand-surface)] border-[var(--brand-border)] text-[var(--brand-dark)] hover:border-[var(--brand-primary)]'
                          }`}
                        >
                          {STORE_SORT_LABELS[key]}
                        </button>
                      );
                    }
                  )}
            </div>
          </div>

          {/* City Filter */}
          <div>
            <h3 className="font-alexandria text-[13px] font-bold text-[var(--brand-dark)] mb-2.5">
              المدينة / المنطقة
            </h3>
            <div className="flex flex-wrap gap-2">
              {cityOptions.map((city) => {
                const active = selectedCity === city;
                return (
                  <button
                    key={city}
                    type="button"
                    onClick={() => setSelectedCity(city)}
                    className={`min-h-[38px] px-3.5 rounded-[var(--radius-pill)] border text-[12.5px] font-bold transition-colors cursor-pointer ${
                      active
                        ? 'bg-[var(--brand-dark)] text-white border-[var(--brand-dark)]'
                        : 'bg-[var(--brand-surface)] text-[var(--brand-dark)] border-[var(--brand-border)] hover:border-[var(--brand-primary)]'
                    }`}
                  >
                    {city === 'الكل' ? 'كل الوسطى' : city}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Product Quick Toggles */}
          {activeTab === 'products' && (
            <div>
              <h3 className="font-alexandria text-[13px] font-bold text-[var(--brand-dark)] mb-2.5">
                خيارات إضافية
              </h3>
              <div className="space-y-2">
                <button
                  type="button"
                  role="switch"
                  aria-checked={onlyDeals}
                  onClick={() => setOnlyDeals((v) => !v)}
                  className={`w-full flex items-center justify-between min-h-[46px] px-3.5 rounded-[var(--radius-btn)] border text-[13px] font-bold transition-colors cursor-pointer ${
                    onlyDeals
                      ? 'bg-[var(--brand-discount-soft)] border-[var(--brand-rose-border)] text-[var(--brand-discount)]'
                      : 'bg-[var(--brand-surface)] border-[var(--brand-border)] text-[var(--brand-dark)]'
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    <IconZap size={16} aria-hidden="true" />
                    <span>العروض والتخفيضات فقط</span>
                  </span>
                  <span
                    className={`w-5 h-5 rounded-full border flex items-center justify-center ${
                      onlyDeals
                        ? 'bg-[var(--brand-discount)] border-[var(--brand-discount)] text-white'
                        : 'border-[var(--brand-border)]'
                    }`}
                  >
                    {onlyDeals && <IconCheck size={12} aria-hidden="true" />}
                  </span>
                </button>

                <button
                  type="button"
                  role="switch"
                  aria-checked={onlyInStock}
                  onClick={() => setOnlyInStock((v) => !v)}
                  className={`w-full flex items-center justify-between min-h-[46px] px-3.5 rounded-[var(--radius-btn)] border text-[13px] font-bold transition-colors cursor-pointer ${
                    onlyInStock
                      ? 'bg-[var(--brand-trust-soft)] border-[var(--brand-trust-border)] text-[var(--brand-trust-deep)]'
                      : 'bg-[var(--brand-surface)] border-[var(--brand-border)] text-[var(--brand-dark)]'
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    <IconPackage size={16} aria-hidden="true" />
                    <span>المتوفر بالمخزون فقط</span>
                  </span>
                  <span
                    className={`w-5 h-5 rounded-full border flex items-center justify-center ${
                      onlyInStock
                        ? 'bg-[var(--brand-trust)] border-[var(--brand-trust)] text-white'
                        : 'border-[var(--brand-border)]'
                    }`}
                  >
                    {onlyInStock && <IconCheck size={12} aria-hidden="true" />}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      </BottomSheet>
    </main>
  );
}

export default function ExplorePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[60vh] flex items-center justify-center text-[13px] text-[var(--brand-muted)] font-bold">
          جارٍ تحميل الاستكشاف...
        </div>
      }
    >
      <ExploreContent />
    </Suspense>
  );
}

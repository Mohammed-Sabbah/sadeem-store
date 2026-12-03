'use client';

import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  catalogService,
  type CatalogStore,
  type CatalogProduct,
  type ApiCategory,
} from '@/features/catalog/catalog.service';
import { ProductCard } from '@/components/ui/ProductCard';

const CITIES = [
  'الكل',
  'دير البلح',
  'النصيرات',
  'الزوايدة',
  'المغازي',
  'البريج',
];

function ExploreContent() {
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get('q') || '';
  const initialCategory = searchParams.get('category');

  const [activeTab, setActiveTab] = useState<'stores' | 'categories'>(
    initialQuery || initialCategory ? 'categories' : 'stores'
  );
  const [selectedCity, setSelectedCity] = useState<string>('الكل');
  const [searchQuery, setSearchQuery] = useState<string>(initialQuery);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(initialCategory);
  const [sortBy, setSortBy] = useState<'default' | 'low' | 'high'>('default');

  const [stores, setStores] = useState<CatalogStore[]>([]);
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [categories, setCategories] = useState<ApiCategory[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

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

  // Filter stores by city & search
  const filteredStores = stores.filter((store) => {
    const matchesCity = selectedCity === 'الكل' || store.city.includes(selectedCity);
    const matchesSearch =
      !qLower ||
      store.name.toLowerCase().includes(qLower) ||
      store.description.toLowerCase().includes(qLower) ||
      store.city.toLowerCase().includes(qLower);
    return matchesCity && matchesSearch;
  });

  // Filter & sort products by category, city, and search query
  const filteredProducts = products
    .filter((p) => {
      const matchesCategory =
        !selectedCategory ||
        p.categoryId === selectedCategory ||
        p.category.includes(selectedCategory) ||
        p.categoryTitle.includes(selectedCategory);
      const matchesCity = selectedCity === 'الكل' || (p.vendor?.city || '').includes(selectedCity);
      const matchesSearch =
        !qLower ||
        p.title.toLowerCase().includes(qLower) ||
        (p.vendor?.name || '').toLowerCase().includes(qLower) ||
        (p.category || '').toLowerCase().includes(qLower);
      return matchesCategory && matchesCity && matchesSearch;
    })
    .sort((a, b) => {
      if (sortBy === 'low') return a.price - b.price;
      if (sortBy === 'high') return b.price - a.price;
      return 0;
    });

  return (
    <main className="max-w-[var(--container-max)] mx-auto px-4 min-[801px]:px-8 pt-5 pb-24 min-[801px]:pb-12 font-almarai w-full">
      {/* Page Heading */}
      <div className="flex items-center justify-between flex-wrap gap-3 pb-4 mb-4 border-b border-brand-border">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="font-alexandria text-[22px] min-[801px]:text-[26px] font-bold text-brand-dark m-0">
              تسوّق في سَدِيم
            </h1>
            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-[6px] bg-brand-primary-soft text-brand-primary-hover border border-brand-primary-border">
              المحافظة الوسطى
            </span>
          </div>
          <p className="text-xs sm:text-sm text-brand-muted mt-1 m-0">
            استكشف المتاجر المعتمدة والمنتجات في دير البلح، النصيرات، الزوايدة، المغازي، والبريج.
          </p>
        </div>

        <Link
          href="/"
          className="inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-[8px] border border-brand-border bg-white text-xs sm:text-sm font-bold text-brand-primary-hover hover:bg-brand-primary-soft no-underline transition-colors"
        >
          <span>→</span>
          <span>الرئيسية</span>
        </Link>
      </div>

      {/* Filter & View Switcher Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
        <div className="inline-flex p-1 bg-white border border-brand-border rounded-[10px] gap-1 self-start">
          <button
            type="button"
            onClick={() => setActiveTab('stores')}
            className={`min-h-[40px] px-4 rounded-[8px] text-xs sm:text-sm font-bold transition-colors cursor-pointer border-0 flex items-center gap-2 ${
              activeTab === 'stores'
                ? 'bg-brand-primary text-white'
                : 'bg-transparent text-brand-muted hover:text-brand-dark'
            }`}
          >
            <span>المتاجر المعتمدة</span>
            <span className={`text-[11px] px-1.5 py-0.5 rounded-full ${activeTab === 'stores' ? 'bg-white/20 text-white' : 'bg-brand-bg text-brand-muted'}`}>
              {filteredStores.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('categories')}
            className={`min-h-[40px] px-4 rounded-[8px] text-xs sm:text-sm font-bold transition-colors cursor-pointer border-0 flex items-center gap-2 ${
              activeTab === 'categories'
                ? 'bg-brand-primary text-white'
                : 'bg-transparent text-brand-muted hover:text-brand-dark'
            }`}
          >
            <span>المنتجات والأقسام</span>
            <span className={`text-[11px] px-1.5 py-0.5 rounded-full ${activeTab === 'categories' ? 'bg-white/20 text-white' : 'bg-brand-bg text-brand-muted'}`}>
              {filteredProducts.length}
            </span>
          </button>
        </div>

        {/* Inline Local Filter Search */}
        <div className="flex items-center gap-2 flex-1 sm:max-w-xs">
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={activeTab === 'stores' ? 'تصفية المتاجر...' : 'تصفية المنتجات...'}
            aria-label="تصفية النتائج"
            className="w-full min-h-[44px] px-3.5 rounded-[10px] border border-brand-border bg-white text-sm text-brand-dark placeholder:text-brand-muted focus:border-brand-primary focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="min-h-[44px] px-3 rounded-[10px] border border-brand-border bg-white text-xs font-bold text-brand-muted hover:text-brand-dark cursor-pointer shrink-0"
            >
              مسح
            </button>
          )}
        </div>
      </div>

      {/* City Filter Chips */}
      <div className="flex items-center gap-2 overflow-x-auto pb-3 mb-5 scrollbar-none">
        <span className="text-xs font-bold text-brand-muted shrink-0">المنطقة:</span>
        {CITIES.map((city) => {
          const isSelected = selectedCity === city;
          return (
            <button
              key={city}
              type="button"
              onClick={() => setSelectedCity(city)}
              aria-pressed={isSelected}
              className={`min-h-[38px] px-3.5 rounded-full text-xs font-bold transition-colors shrink-0 cursor-pointer border ${
                isSelected
                  ? 'bg-brand-primary text-white border-brand-primary'
                  : 'bg-white text-brand-dark border-brand-border hover:border-brand-primary'
              }`}
            >
              {city}
            </button>
          );
        })}
      </div>

      {loadError && (
        <div className="p-6 rounded-[12px] border border-brand-rose-border bg-brand-rose-soft text-brand-rose text-sm font-bold text-center mb-6">
          {loadError}
        </div>
      )}

      {/* TAB A: STORES DIRECTORY */}
      {activeTab === 'stores' && (
        <section>
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-alexandria text-lg font-bold text-brand-dark m-0">
              {selectedCity === 'الكل' ? 'كافة المتاجر المعتمدة في الوسطى' : `متاجر ${selectedCity}`}
            </h2>
            <span className="text-xs text-brand-muted">{filteredStores.length} متجر</span>
          </div>

          {isLoading ? (
            <div className="grid grid-cols-2 min-[801px]:grid-cols-3 min-[1101px]:grid-cols-4 gap-3 min-[801px]:gap-4 animate-pulse">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="rounded-[12px] border border-brand-border bg-white overflow-hidden">
                  <div className="aspect-video bg-[#E9ECF2]" />
                  <div className="p-3 space-y-2">
                    <div className="h-4 w-3/4 bg-[#E9ECF2] rounded" />
                    <div className="h-3 w-1/2 bg-[#E9ECF2] rounded" />
                  </div>
                </div>
              ))}
            </div>
          ) : filteredStores.length === 0 ? (
            <div className="py-12 px-5 text-center bg-white rounded-[12px] border border-brand-border">
              <p className="text-sm font-bold text-brand-dark m-0 mb-2">لا توجد متاجر مطابقة لبحثك</p>
              <button
                type="button"
                onClick={() => {
                  setSelectedCity('الكل');
                  setSearchQuery('');
                }}
                className="min-h-[44px] px-4 rounded-[8px] bg-brand-primary text-white text-xs font-bold border-0 cursor-pointer"
              >
                عرض كافة المتاجر
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 min-[801px]:grid-cols-3 min-[1101px]:grid-cols-4 gap-3 min-[801px]:gap-4">
              {filteredStores.map((store) => (
                <Link
                  key={store.id}
                  href={`/store/${store.id}`}
                  className="group flex flex-col items-stretch min-w-0 overflow-hidden border border-brand-border hover:border-brand-primary rounded-[12px] bg-white hover:bg-brand-primary-soft transition-colors no-underline text-brand-dark"
                >
                  <div className="relative aspect-video bg-brand-primary-soft overflow-hidden">
                    <img
                      src={(store.image && store.image.trim()) || '/canaan_store_fashion_cover.jpg'}
                      alt={store.name}
                      loading="lazy"
                      className="block w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  </div>

                  <div className="p-3 flex-1 flex flex-col gap-1 min-w-0">
                    <strong className="text-[14px] min-[801px]:text-[15px] font-extrabold leading-[1.5] text-brand-dark line-clamp-2 overflow-hidden">
                      {store.name}
                    </strong>

                    <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5 mt-auto pt-1 text-xs text-brand-muted">
                      <span className="truncate">{store.city || 'المحافظة الوسطى'}</span>
                      {typeof store.rating === 'number' && store.rating > 0 && (
                        <span className="inline-flex items-center gap-1 whitespace-nowrap">
                          <span className="text-brand-primary-hover" aria-hidden="true">★</span>
                          <bdi className="font-extrabold text-brand-dark">{store.rating.toFixed(1)}</bdi>
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 mt-1.5 border-t border-brand-border">
                      <span className="text-[11px] min-[801px]:text-xs text-brand-muted font-medium truncate">
                        {store.deliveryBadge || 'طرد موحد 8 ₪'}
                      </span>
                      <span className="text-brand-primary-hover shrink-0" aria-hidden="true">
                        ←
                      </span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB B: CATEGORIES & PRODUCTS CATALOG */}
      {activeTab === 'categories' && (
        <section className="space-y-6">
          {/* Categories Chips */}
          {categories.length > 0 && (
            <div>
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-alexandria text-base sm:text-lg font-bold text-brand-dark m-0">
                  التصنيفات
                </h2>
                {selectedCategory && (
                  <button
                    type="button"
                    onClick={() => setSelectedCategory(null)}
                    className="min-h-[36px] text-xs font-bold text-brand-primary-hover hover:underline bg-transparent border-0 cursor-pointer"
                  >
                    عرض جميع الأقسام
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
                <button
                  type="button"
                  onClick={() => setSelectedCategory(null)}
                  className={`min-h-[40px] px-3.5 rounded-[10px] border text-xs font-bold shrink-0 cursor-pointer transition-colors ${
                    selectedCategory === null
                      ? 'bg-brand-primary-soft border-brand-primary text-brand-primary-hover'
                      : 'bg-white border-brand-border text-brand-dark hover:border-brand-primary/50'
                  }`}
                >
                  الكل
                </button>
                {categories.map((cat) => {
                  const isActive =
                    selectedCategory === cat._id || selectedCategory === cat.title;
                  return (
                    <button
                      key={cat._id}
                      type="button"
                      onClick={() => setSelectedCategory(isActive ? null : cat._id)}
                      className={`min-h-[40px] px-3.5 rounded-[10px] border text-xs font-bold shrink-0 cursor-pointer transition-colors ${
                        isActive
                          ? 'bg-brand-primary-soft border-brand-primary text-brand-primary-hover'
                          : 'bg-white border-brand-border text-brand-dark hover:border-brand-primary/50'
                      }`}
                    >
                      {cat.title}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Products Header + Sort */}
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div>
              <h2 className="font-alexandria text-lg font-bold text-brand-dark m-0">
                المنتجات المتوفرة
              </h2>
              <p className="text-xs text-brand-muted m-0 mt-0.5">
                {filteredProducts.length} منتج
              </p>
            </div>

            <select
              aria-label="ترتيب المنتجات"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'default' | 'low' | 'high')}
              className="min-h-[44px] px-3 rounded-[8px] border border-brand-border bg-white text-xs sm:text-sm text-brand-dark font-bold focus:border-brand-primary"
            >
              <option value="default">الترتيب الافتراضي</option>
              <option value="low">السعر: الأقل أولاً</option>
              <option value="high">السعر: الأعلى أولاً</option>
            </select>
          </div>

          {isLoading ? (
            <div className="grid grid-cols-2 min-[700px]:grid-cols-3 min-[1100px]:grid-cols-4 gap-3 min-[801px]:gap-5 animate-pulse">
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                <div key={n} className="rounded-[14px] border border-brand-border bg-white overflow-hidden">
                  <div className="aspect-square bg-[#E9ECF2]" />
                  <div className="p-3 space-y-2">
                    <div className="h-4 w-3/4 bg-[#E9ECF2] rounded" />
                    <div className="h-8 w-full bg-[#E9ECF2] rounded" />
                  </div>
                </div>
              ))}
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="py-12 px-5 text-center bg-white rounded-[12px] border border-brand-border">
              <p className="text-sm font-bold text-brand-dark m-0 mb-2">
                ما لقينا منتجات مطابقة لهذا الاختيار
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory(null);
                  setSelectedCity('الكل');
                  setSearchQuery('');
                }}
                className="min-h-[44px] px-5 rounded-[8px] bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-bold border-0 cursor-pointer"
              >
                عرض كل المنتجات
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 min-[700px]:grid-cols-3 min-[1100px]:grid-cols-4 min-[1400px]:grid-cols-5 gap-x-3 gap-y-6 min-[801px]:gap-x-5 min-[801px]:gap-y-8">
              {filteredProducts.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          )}
        </section>
      )}
    </main>
  );
}

export default function ExplorePage() {
  return (
    <Suspense
      fallback={
        <main className="max-w-[var(--container-max)] mx-auto px-4 py-12 text-center text-xs text-brand-muted font-almarai">
          جارٍ تحميل الدليل...
        </main>
      }
    >
      <ExploreContent />
    </Suspense>
  );
}

'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ProductCard } from '@/components/ui/ProductCard';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Breadcrumbs } from '@/components/ui/Breadcrumbs';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import {
  IconCheck,
  IconChevronLeft,
  IconClock,
  IconMapPin,
  IconPackage,
  IconPhone,
  IconRotateCcw,
  IconSearch,
  IconShare2,
  IconShieldCheck,
  IconStore,
  IconTruck,
} from '@/components/ui/icons';
import { SITE_BRAND } from '@/config/siteConfig';
import {
  catalogService,
  type CatalogStore,
  type CatalogProduct,
} from '@/features/catalog/catalog.service';
import { StoreSectionNav } from '@/features/store/components/StoreSectionNav';
import { groupStoreProducts } from '@/features/store/utils/storeSections';
import { RestaurantStatusBadge } from '@/components/store/RestaurantStatusBadge';
import {
  formatWorkingHoursRange,
  isRestaurantOpenNow,
  isRestaurantStore,
} from '@/features/store/utils/restaurantHours';

type StoreSortOption = 'featured' | 'low' | 'high';

function StoreDetailInner({ id }: { id: string }) {
  const [store, setStore] = useState<CatalogStore | null>(null);
  const [storeProducts, setStoreProducts] = useState<CatalogProduct[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isProductsLoading, setIsProductsLoading] = useState(true);
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [sortBy, setSortBy] = useState<StoreSortOption>('featured');
  const [localQuery, setLocalQuery] = useState<string>('');
  const [storeDrawerOpen, setStoreDrawerOpen] = useState(false);
  const { success: toastSuccess } = useToast();

  useEffect(() => {
    let active = true;
    // Keep the snapshot on this history entry only. A new visit starts unfiltered.
    const saved = window.history.state?.storeBrowse;
    const previous = saved?.id === id ? saved : undefined;
    Promise.allSettled([
      catalogService.getStore(id),
      catalogService.getProducts({ storeId: id }),
    ]).then(([storeRes, productsRes]) => {
      if (!active) return;

      if (storeRes.status === 'fulfilled') {
        setStore(storeRes.value);
      } else {
        setStore(null);
      }

      if (productsRes.status === 'fulfilled') {
        const visibleItems = productsRes.value.filter((item) => !item.isAnonymousVendor);
        setStoreProducts(visibleItems);
        if (previous) {
          setLocalQuery(previous.query);
          setSortBy(previous.sort);
          if (new Set(visibleItems.map(item => item.category)).size > 1 && visibleItems.some(item => item.category === previous.category)) setActiveCategory(previous.category);
        }
      } else {
        setStoreProducts([]);
      }

      setIsLoading(false);
      setIsProductsLoading(false);
    });

    return () => {
      active = false;
    };
  }, [id]);

  const categories = useMemo(() => {
    const unique = Array.from(
      new Set(
        storeProducts
          .map((p) => p.category)
          .filter((cat): cat is string => Boolean(cat && cat.trim()))
      )
    );
    return ['all', ...unique];
  }, [storeProducts]);

  const filteredProducts = useMemo(() => {
    const qLower = localQuery.trim().toLowerCase();
    const matchingSections = new Set(store?.sections?.filter(section => section.name.toLowerCase().includes(qLower)).map(s => s._id));
    return storeProducts
      .filter((p) => {
        const matchesCategory =
          activeCategory === 'all' || p.category === activeCategory;
        const matchesQuery =
          !qLower ||
          (p.sectionId && matchingSections.has(p.sectionId)) ||
          p.title.toLowerCase().includes(qLower) ||
          (p.category || '').toLowerCase().includes(qLower);
        return matchesCategory && matchesQuery;
      })
      .sort((a, b) => {
        if (sortBy === 'low') return a.price - b.price;
        if (sortBy === 'high') return b.price - a.price;
        const featA = 'isFeatured' in a && a.isFeatured ? 1 : 0;
        const featB = 'isFeatured' in b && b.isFeatured ? 1 : 0;
        return featB - featA;
      });
  }, [storeProducts, store, activeCategory, localQuery, sortBy]);
  const groups = useMemo(() => groupStoreProducts(store?.sections ?? [], filteredProducts), [store, filteredProducts]);
  const hasSections = useMemo(() => groupStoreProducts(store?.sections ?? [], storeProducts).length > 0, [store, storeProducts]);

  function rememberProduct(event: React.MouseEvent<HTMLElement>) {
    const link = (event.target as Element).closest<HTMLAnchorElement>('a[href^="/product/"]');
    if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const storeBrowse = {
      id, query: localQuery, sort: sortBy, category: activeCategory,
      y: window.scrollY, href: link.pathname, offset: (link.closest('article') ?? link).getBoundingClientRect().top,
    };
    window.history.replaceState({ ...window.history.state, storeBrowse }, '');
  }

  useEffect(() => {
    if (isProductsLoading) return;
    const saved = window.history.state?.storeBrowse;
    if (saved?.id !== id) return;
    const frame = requestAnimationFrame(() => {
      const links = document.querySelectorAll<HTMLAnchorElement>('#main-content a[href^="/product/"]');
      const link = Array.from(links).find(item => item.pathname === saved.href);
      const top = link ? window.scrollY + (link.closest('article') ?? link).getBoundingClientRect().top - saved.offset : saved.y;
      window.scrollTo({ top, behavior: 'instant' });
    });
    return () => cancelAnimationFrame(frame);
  }, [id, isProductsLoading]);

  const handleShare = () => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      navigator
        .share({
          title: store?.name || `متجر ${SITE_BRAND.name}`,
          url: window.location.href,
        })
        .catch(() => {});
    } else if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(window.location.href);
      toastSuccess('تم نسخ رابط المتجر إلى الحافظة');
    }
  };

  if (isLoading && !store) {
    return (
      <main className="w-full min-w-0 max-w-[var(--container-max)] mx-auto px-3.5 min-[801px]:px-6 py-5 space-y-5">
        <div
          aria-hidden="true"
          className="rounded-[var(--radius-card)] border border-[var(--brand-border)] bg-[var(--brand-surface)] overflow-hidden animate-pulse"
        >
          <div className="h-28 bg-[var(--brand-surface-alt)]" />
          <div className="p-4 flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-[var(--brand-surface-alt)] shrink-0" />
            <div className="flex-1 space-y-2">
              <div className="h-5 w-44 bg-[var(--brand-surface-alt)] rounded" />
              <div className="h-3.5 w-72 max-w-full bg-[var(--brand-surface-alt)] rounded" />
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 min-[640px]:grid-cols-3 min-[1024px]:grid-cols-4 gap-3 min-[801px]:gap-5">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              aria-hidden="true"
              className="rounded-[var(--radius-card)] border border-[var(--brand-border)] bg-[var(--brand-surface)] overflow-hidden animate-pulse"
            >
              <div className="aspect-[4/4.3] bg-[var(--brand-surface-alt)]" />
              <div className="p-3 space-y-2">
                <div className="h-4 w-3/4 bg-[var(--brand-surface-alt)] rounded" />
                <div className="h-4 w-1/3 bg-[var(--brand-surface-alt)] rounded" />
              </div>
            </div>
          ))}
        </div>
      </main>
    );
  }

  if (!store) {
    return (
      <main className="w-full min-w-0 max-w-[var(--container-max)] mx-auto px-3.5 min-[801px]:px-6 py-14">
        <div className="max-w-md mx-auto p-7 rounded-[var(--radius-card)] bg-[var(--brand-surface)] border border-[var(--brand-border)] shadow-[var(--shadow-subtle)] text-center flex flex-col items-center gap-3.5">
          <div className="w-14 h-14 rounded-full bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] flex items-center justify-center">
            <IconStore size={26} aria-hidden="true" />
          </div>
          <h1 className="font-alexandria text-[18px] font-bold text-[var(--brand-dark)] m-0">
            المتجر غير متاح حالياً
          </h1>
          <p className="text-[13px] text-[var(--brand-muted)] m-0 leading-[1.6]">
            تعذر العثور على المتجر المطلوب في {SITE_BRAND.name}.
          </p>
          <Link
            href="/explore?tab=stores"
            className="inline-flex items-center gap-1.5 min-h-[44px] px-5 rounded-[var(--radius-btn)] bg-[var(--brand-primary)] text-white text-[13px] font-bold hover:bg-[var(--brand-primary-hover)] transition-colors no-underline"
          >
            <span>استكشاف المتاجر</span>
            <IconChevronLeft size={15} aria-hidden="true" />
          </Link>
        </div>
      </main>
    );
  }

  const catalogStore = store as CatalogStore;
  const coverImage =
    (catalogStore.image && catalogStore.image.trim()) ||
    '/canaan_store_fashion_cover.jpg';
  const productCount = storeProducts.length || catalogStore.productsCount || 0;
  const displayCity = store.city && !/^[a-z0-9_]+$/i.test(store.city) ? store.city : '';
  const memberYear = catalogStore.createdAt
    ? new Date(catalogStore.createdAt).getFullYear()
    : null;

  return (
    <div className="min-h-[75vh] bg-[var(--brand-bg)]">
      <main onClickCapture={rememberProduct} className="w-[91%] max-w-[var(--container-max)] mx-auto py-4 min-[801px]:py-6 pb-20">
        <Breadcrumbs
          items={[
            { label: 'الرئيسية', href: '/' },
            { label: 'المتاجر', href: '/explore?tab=stores' },
            { label: store.name },
          ]}
          className="mb-3.5"
        />

        {/* V6 Store Cover Hero + Overlapping BrandStamp Info Card */}
        <section aria-label="ملف المتجر" className="mb-6">
          <div className="relative h-[180px] sm:h-[225px] min-[900px]:h-[260px] rounded-[22px] overflow-hidden border border-[#EEEEF4] bg-[#171931]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={coverImage}
              alt={store.name}
              className="w-full h-full object-cover"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-[#151731]/90 via-[#151731]/35 to-[#151731]/10"
            />

            {/* Top-Start Frosted Badges */}
            <div className="absolute top-3.5 start-3.5 end-16 flex items-center gap-2 flex-wrap sm:end-32">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/95 text-[#151731] text-xs font-bold shadow-xs">
                <IconPackage size={13} className="text-[var(--brand-primary)]" aria-hidden="true" />
                <span>{productCount} منتج</span>
              </span>
              <RestaurantStatusBadge store={store} size="sm" />
            </div>

            {/* Top-End Share Pill */}
            <button
              type="button"
              onClick={handleShare}
              aria-label="مشاركة رابط المتجر"
              className="absolute top-3.5 end-3.5 inline-flex items-center gap-1.5 min-h-11 px-3.5 rounded-full bg-[#171931]/70 hover:bg-[#171931]/90 backdrop-blur-md border border-white/25 text-white text-xs font-bold cursor-pointer transition-colors"
            >
              <IconShare2 size={14} aria-hidden="true" />
              <span className="hidden sm:inline">مشاركة</span>
            </button>

            {/* Bottom Title Overlay */}
            <div className="absolute inset-x-0 bottom-8 sm:bottom-10 px-4 sm:px-7 text-right">
              <h1 className="text-[20px] sm:text-[26px] min-[900px]:text-[30px] font-extrabold text-white m-0 leading-[1.3]">
                {store.name}
              </h1>
              <p className="mt-1 m-0 text-xs sm:text-[13px] text-white/85 inline-flex items-center gap-1.5 font-medium">
                <IconMapPin size={13} className="text-[#FFCF59] shrink-0" aria-hidden="true" />
                <span>{store.address || displayCity || 'متجر مشارك'}</span>
              </p>
            </div>
          </div>

          {/* Floating White Store Details & Actions Card */}
          <div className="-mt-6 mx-2 sm:mx-5 relative z-10 rounded-[20px] bg-white border border-[#EEEEF4] shadow-[0_6px_22px_rgba(33,28,75,0.06)] p-4 sm:p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="space-y-2.5 min-w-0">
              {isRestaurantStore(store) && !isRestaurantOpenNow(store) && (
                <div className="rounded-[12px] border border-rose-200 bg-rose-50 px-3.5 py-2 text-[12px] font-bold text-rose-800">
                  المطعم مغلق حالياً ولا يستقبل طلبات جديدة
                  {formatWorkingHoursRange(store.openingTime, store.closingTime)
                    ? ` · ساعات العمل: ${formatWorkingHoursRange(store.openingTime, store.closingTime)}`
                    : ''}
                </div>
              )}

              {store.description && (
                <p className="text-[13px] text-[#63687C] m-0 leading-[1.65] line-clamp-2 max-w-2xl">
                  {store.description}
                </p>
              )}

              <div className="flex items-center gap-2 flex-wrap text-[11.5px] font-bold">
                {typeof catalogStore.ordersCount === 'number' &&
                  catalogStore.ordersCount > 0 && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#E9F7F3] border border-[#BBE4D9] text-[#147964]">
                      <IconCheck size={12} aria-hidden="true" />
                      <span>{catalogStore.ordersCount} طلب منفّذ</span>
                    </span>
                  )}

                {memberYear && !Number.isNaN(memberYear) && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#EFEDFF] border border-[#D8D4F9] text-[var(--brand-primary)]">
                    <IconClock size={12} aria-hidden="true" />
                    <span>شريك منذ {memberYear}</span>
                  </span>
                )}

                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FAFAFD] border border-[#EEEEF4] text-[#63687C]">
                  <IconTruck size={12} className="text-[var(--brand-primary)]" aria-hidden="true" />
                  <span>{displayCity ? `توصيل في ${displayCity}` : 'توصيل حسب منطقتك'}</span>
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <Button
                variant="soft"
                size="sm"
                onClick={() => setStoreDrawerOpen(true)}
                className="rounded-full"
              >
                <IconShieldCheck size={15} aria-hidden="true" />
                <span>تفاصيل المتجر والضمان</span>
              </Button>
            </div>
          </div>
        </section>

        {/* Store Catalog Filter & Sort Bar */}
        <div className="flex flex-col min-[760px]:flex-row min-[760px]:items-center justify-between gap-3 mb-4">
          {hasSections ? (
            categories.length > 2 && <select aria-label="تصفية حسب تصنيف المنتج" value={activeCategory}
              onChange={event => setActiveCategory(event.target.value)}
              className="min-h-11 min-w-0 max-w-full rounded-xl border border-brand-border bg-brand-surface px-3 text-sm font-bold">
              {categories.map(cat => <option key={cat} value={cat}>{cat === 'all' ? 'كل التصنيفات' : cat}</option>)}
            </select>
          ) : (
          <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
            {categories.map((cat) => {
              const isActive = activeCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setActiveCategory(cat)}
                  className={`shrink-0 min-h-[36px] px-3.5 rounded-full text-[12px] font-bold border transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#171931] text-white border-[#171931]'
                      : 'bg-white text-[#151731] border-[#EEEEF4] hover:border-[#D8D4F9]'
                  }`}
                >
                  {cat === 'all' ? `كل المنتجات (${storeProducts.length})` : cat}
                </button>
              );
            })}
          </div>)}

          {/* Local Search + Sort */}
          <div className="flex min-w-0 items-center gap-2 min-[760px]:ms-auto min-[760px]:w-[min(100%,28rem)] min-[760px]:justify-end">
            {(hasSections || storeProducts.length > 8) && (
              <div className="relative min-w-0 flex-1 min-[760px]:max-w-80">
                <IconSearch
                  size={14}
                  aria-hidden="true"
                  className="absolute start-3 top-1/2 -translate-y-1/2 text-[#63687C] pointer-events-none"
                />
                <input
                  type="search"
                  value={localQuery}
                  onChange={(e) => setLocalQuery(e.target.value)}
                  aria-label="ابحث داخل المتجر"
                  placeholder={hasSections ? "ابحث عن منتج أو قسم" : "ابحث داخل المتجر..."}
                  className="w-full min-h-11 ps-8 pe-3 rounded-[13px] border border-[#DEDCEC] bg-white text-[12.5px] font-medium text-[#151731] focus:outline-none focus:border-[var(--brand-primary)]"
                />
              </div>
            )}

            <select
              aria-label="ترتيب منتجات المتجر"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as StoreSortOption)}
              className="min-h-11 px-3 rounded-[13px] border border-[#DEDCEC] bg-white text-[12.5px] font-bold text-[#151731] cursor-pointer focus:outline-none focus:border-[var(--brand-primary)]"
            >
              <option value="featured">الترتيب: المميزة</option>
              <option value="low">السعر: الأقل أولاً</option>
              <option value="high">السعر: الأعلى أولاً</option>
            </select>
          </div>
        </div>

        {/* Store Products Grid */}
        {isProductsLoading ? (
          <div className="grid grid-cols-2 min-[640px]:grid-cols-3 min-[1024px]:grid-cols-4 gap-3 min-[801px]:gap-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                aria-hidden="true"
                className="rounded-[20px] border border-[#EEEEF4] bg-white p-[7px] animate-pulse"
              >
                <div className="aspect-square rounded-[14px] bg-[#F6F6F8]" />
                <div className="p-2.5 space-y-2">
                  <div className="h-4 w-3/4 bg-[#EEEFF7] rounded" />
                  <div className="h-4 w-1/3 bg-[#EEEFF7] rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : groups.length ? (
          <div className="space-y-5">
            {groups.length > 1 && <StoreSectionNav groups={groups} />}
            {groups.map(group => (
              <section key={group._id} id={`store-section-${group._id}`} className="flex scroll-mt-28 flex-col gap-4 pt-1 sm:gap-5">
                <h2 className="m-0 flex items-baseline gap-2 font-alexandria text-lg font-bold">
                  <span className="min-w-0 [overflow-wrap:anywhere]">{group.name}</span>
                  <span className="rounded-full bg-brand-primary-soft px-2 py-0.5 text-xs font-bold text-brand-primary-hover">{group.products.length.toLocaleString('ar')}</span>
                </h2>
                <div className="grid grid-cols-2 min-[640px]:grid-cols-3 min-[1024px]:grid-cols-4 gap-3 min-[801px]:gap-4">
                  {group.products.map(product => <ProductCard hideVendor key={product.id} product={product} />)}
                </div>
              </section>
            ))}
          </div>
        ) : filteredProducts.length > 0 ? (
          <div className="grid grid-cols-2 min-[640px]:grid-cols-3 min-[1024px]:grid-cols-4 gap-3 min-[801px]:gap-4">
            {filteredProducts.map((product) => (
              <ProductCard hideVendor key={product.id} product={product} />
            ))}
          </div>
        ) : (
          <div className="max-w-md mx-auto text-center py-12 px-5 rounded-[var(--radius-card)] border border-[var(--brand-border)] bg-[var(--brand-surface-alt)]">
            <div className="w-11 h-11 rounded-full bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] flex items-center justify-center mx-auto mb-3">
              <IconPackage size={20} aria-hidden="true" />
            </div>
            <h2 className="font-alexandria text-[15px] font-bold text-[var(--brand-dark)] mb-1">
              لا توجد منتجات مطابقة حالياً
            </h2>
            <p className="text-[12.5px] text-[var(--brand-muted)] mb-4">
              {storeProducts.length === 0
                ? 'لم يضف هذا المتجر منتجات منشورة بعد.'
                : 'جرّب اختيار تصنيف آخر أو مسح نص البحث داخل المتجر.'}
            </p>
            {(activeCategory !== 'all' || localQuery.trim()) && (
              <Button
                variant="soft"
                size="sm"
                onClick={() => {
                  setActiveCategory('all');
                  setLocalQuery('');
                }}
              >
                عرض كل منتجات المتجر
              </Button>
            )}
          </div>
        )}
      </main>

      {/* Store Charter BottomSheet */}
      <BottomSheet
        isOpen={storeDrawerOpen}
        onClose={() => setStoreDrawerOpen(false)}
        title={`عن ${store.name}`}
        description={`تفاصيل التوصيل والاستلام عبر ${SITE_BRAND.name}`}
        size="md"
      >
        <div className="space-y-3">
          <div className="flex items-start gap-3 p-3.5 rounded-[16px] bg-[var(--brand-bg)] border border-[var(--brand-border)]">
            <div className="w-8 h-8 rounded-full bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] flex items-center justify-center shrink-0 mt-0.5">
              <IconTruck size={16} aria-hidden="true" />
            </div>
            <div>
              <div className="text-[13px] font-bold text-[var(--brand-dark)]">
                {isRestaurantStore(store)
                  ? 'توصيل مباشر من المطعم إلى باب منزلك'
                  : 'التوصيل لمناطق التغطية المعتمدة'}
              </div>
              <p className="text-[12px] text-[var(--brand-muted)] mt-0.5 mb-0 leading-[1.6]">
                {isRestaurantStore(store)
                  ? 'يتم توصيل وجبات هذا المطعم مباشرةً من المطعم إلى موقعك وتُحتسب أجرة التوصيل حسب المسافة عند إتمام الطلب.'
                  : 'تُحتسب أجرة التوصيل حسب المسافة وعنوانك عند إتمام الطلب.'}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 p-3.5 rounded-[16px] bg-[var(--brand-bg)] border border-[var(--brand-border)]">
            <div className="w-8 h-8 rounded-full bg-[var(--brand-trust-soft)] text-[var(--brand-trust)] flex items-center justify-center shrink-0 mt-0.5">
              <IconShieldCheck size={16} aria-hidden="true" />
            </div>
            <div>
              <div className="text-[13px] font-bold text-[var(--brand-dark)]">
                دفع آمن وتوصيل موثوق
              </div>
              <p className="text-[12px] text-[var(--brand-muted)] mt-0.5 mb-0 leading-[1.6]">
                يمكنك متابعة حالة طلبك خطوة بخطوة حتى وصوله إلى عنوانك.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 p-3.5 rounded-[16px] bg-[var(--brand-bg)] border border-[var(--brand-border)]">
            <div className="w-8 h-8 rounded-full bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] flex items-center justify-center shrink-0 mt-0.5">
              <IconClock size={16} aria-hidden="true" />
            </div>
            <div>
              <div className="text-[13px] font-bold text-[var(--brand-dark)]">
                {isRestaurantStore(store) ? 'تحضير طازج عند الطلب' : 'تجهيز سريع للطلبات'}
              </div>
              <p className="text-[12px] text-[var(--brand-muted)] mt-0.5 mb-0 leading-[1.6]">
                {isRestaurantStore(store)
                  ? 'يبدأ المطعم بتحضير وجبتك فور تأكيد الطلب ويتم إشعارك بكل مرحلة حتى وصول المندوب.'
                  : `يتم تغليف وتسليم طلبيتك لمستودع ${SITE_BRAND.name} المركزي فوراً لضمان الوصول في أسرع وقت ممكن.`}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 p-3.5 rounded-[16px] bg-[var(--brand-bg)] border border-[var(--brand-border)]">
            <div className="w-8 h-8 rounded-full bg-[var(--brand-trust-soft)] text-[var(--brand-trust)] flex items-center justify-center shrink-0 mt-0.5">
              <IconRotateCcw size={16} aria-hidden="true" />
            </div>
            <div>
              <div className="text-[13px] font-bold text-[var(--brand-dark)]">
                استبدال فوري أو استرداد للمحفظة
              </div>
              <p className="text-[12px] text-[var(--brand-muted)] mt-0.5 mb-0 leading-[1.6]">
                إمكانية استبدال المقاس أو المنتج بمرونة مع استرداد مباشر إلى
                محفظتك داخل المنصة عند الحاجة.
              </p>
            </div>
          </div>

          {SITE_BRAND.adminPhoneHref && (
            <div className="pt-2">
              <a
                href={SITE_BRAND.adminPhoneHref}
                className="w-full flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-full bg-[#0D1230] text-white hover:bg-[var(--brand-primary)] text-[13px] font-bold transition-colors no-underline"
              >
                <IconPhone size={15} aria-hidden="true" />
                <span>التواصل مع إدارة المنصة ({SITE_BRAND.adminPhone})</span>
              </a>
            </div>
          )}
        </div>
      </BottomSheet>
    </div>
  );
}

export default function StoreDetailPage() {
  const params = useParams();
  const id = String(params?.id || '');

  return <StoreDetailInner key={id} id={id} />;
}

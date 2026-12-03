'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ProductCard } from '@/components/ui/ProductCard';
import { BottomSheet } from '@/components/ui/BottomSheet';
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
import type { Store, Product } from '@/types';

type StoreSortOption = 'featured' | 'low' | 'high';

function StoreDetailInner({ id }: { id: string }) {
  const [store, setStore] = useState<CatalogStore | Store | null>(null);
  const [storeProducts, setStoreProducts] = useState<(CatalogProduct | Product)[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isProductsLoading, setIsProductsLoading] = useState(true);
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [sortBy, setSortBy] = useState<StoreSortOption>('featured');
  const [localQuery, setLocalQuery] = useState<string>('');
  const [storeDrawerOpen, setStoreDrawerOpen] = useState(false);
  const { success: toastSuccess } = useToast();

  useEffect(() => {
    let active = true;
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
    return storeProducts
      .filter((p) => {
        const matchesCategory =
          activeCategory === 'all' || p.category === activeCategory;
        const matchesQuery =
          !qLower ||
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
  }, [storeProducts, activeCategory, localQuery, sortBy]);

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
      <main className="max-w-[var(--container-max)] mx-auto px-3.5 min-[801px]:px-6 py-5 space-y-5">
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
      <main className="max-w-[var(--container-max)] mx-auto px-3.5 min-[801px]:px-6 py-14">
        <div className="max-w-md mx-auto p-7 rounded-[var(--radius-card)] bg-[var(--brand-surface)] border border-[var(--brand-border)] shadow-[var(--shadow-subtle)] text-center flex flex-col items-center gap-3.5">
          <div className="w-14 h-14 rounded-full bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] flex items-center justify-center">
            <IconStore size={26} aria-hidden="true" />
          </div>
          <h1 className="font-alexandria text-[18px] font-bold text-[var(--brand-dark)] m-0">
            المتجر غير متاح أو قيد الاعتماد
          </h1>
          <p className="text-[13px] text-[var(--brand-muted)] m-0 leading-[1.6]">
            تعذر العثور على المتجر المطلوب في شبكة متاجر {SITE_BRAND.name} المعتمدة.
          </p>
          <Link
            href="/explore?tab=stores"
            className="inline-flex items-center gap-1.5 min-h-[44px] px-5 rounded-[var(--radius-btn)] bg-[var(--brand-primary)] text-white text-[13px] font-bold hover:bg-[var(--brand-primary-hover)] transition-colors no-underline"
          >
            <span>استكشاف المتاجر المعتمدة</span>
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
  const memberYear = catalogStore.createdAt
    ? new Date(catalogStore.createdAt).getFullYear()
    : null;
  const whatsappText = encodeURIComponent(
    `مرحباً، استفسار عبر منصة ${SITE_BRAND.name} بخصوص منتجات متجر "${store.name}"`
  );

  return (
    <>
      <main className="max-w-[var(--container-max)] mx-auto px-3.5 min-[801px]:px-6 py-4 min-[801px]:py-6">
        {/* Compact Breadcrumb */}
        <nav
          aria-label="مسار التنقل"
          className="flex items-center gap-1.5 text-[12px] text-[var(--brand-muted)] mb-3.5 overflow-x-auto whitespace-nowrap no-scrollbar"
        >
          <Link
            href="/"
            className="hover:text-[var(--brand-primary-hover)] font-bold text-[var(--brand-muted)] no-underline"
          >
            الرئيسية
          </Link>
          <IconChevronLeft size={13} aria-hidden="true" />
          <Link
            href="/explore?tab=stores"
            className="hover:text-[var(--brand-primary-hover)] font-bold text-[var(--brand-muted)] no-underline"
          >
            المتاجر
          </Link>
          <IconChevronLeft size={13} aria-hidden="true" />
          <span className="font-bold text-[var(--brand-dark)] truncate">
            {store.name}
          </span>
        </nav>

        {/* Uncluttered Compact Store Hero Card */}
        <section
          aria-label="ملف المتجر"
          className="rounded-[var(--radius-card)] border border-[var(--brand-border)] bg-[var(--brand-surface)] shadow-[var(--shadow-subtle)] overflow-hidden mb-5 min-[801px]:mb-6"
        >
          {/* Editorial Soft Cover Strip */}
          <div className="relative h-24 min-[801px]:h-36 bg-[linear-gradient(135deg,#F3EEFA_0%,#ECE6F7_50%,#F9F7FD_100%)] overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={coverImage}
              alt=""
              aria-hidden="true"
              className="w-full h-full object-cover opacity-85"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/35 via-black/10 to-transparent" />
          </div>

          {/* Identity & Actions Row */}
          <div className="p-4 sm:p-5 min-[801px]:px-6 min-[801px]:py-5">
            <div className="flex flex-col min-[960px]:flex-row min-[960px]:items-center justify-between gap-4 min-[801px]:gap-6">
              <div className="flex items-start sm:items-center gap-3.5 min-[801px]:gap-4 min-w-0">
                {/* Squircle Logo */}
                <div className="w-16 h-16 min-[801px]:w-20 min-[801px]:h-20 rounded-2xl border border-[var(--brand-border)] bg-white shadow-[var(--shadow-subtle)] overflow-hidden shrink-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={coverImage}
                    alt={store.name}
                    className="w-full h-full object-cover"
                  />
                </div>

                {/* Store Meta */}
                <div className="min-w-0">
                  <h1 className="font-alexandria text-[18px] min-[801px]:text-[22px] font-bold text-[var(--brand-dark)] m-0 leading-[1.3]">
                    {store.name}
                  </h1>

                  {store.description && (
                    <p className="text-[13px] text-[var(--brand-muted)] mt-1 mb-0 leading-[1.6] line-clamp-2 max-w-2xl">
                      {store.description}
                    </p>
                  )}

                  {/* Honest Backend Metrics Strip (Zero fake ratings or duplicate fee cards) */}
                  <div className="mt-2.5 flex items-center gap-x-4 gap-y-1.5 flex-wrap text-[12px] font-bold text-[var(--brand-muted)]">
                    <span className="inline-flex items-center gap-1 text-[var(--brand-dark)]">
                      <IconMapPin
                        size={13}
                        className="text-[var(--brand-primary)]"
                        aria-hidden="true"
                      />
                      <span>
                        {store.address || store.city || SITE_BRAND.defaultRegionLabel}
                      </span>
                    </span>

                    <span className="inline-flex items-center gap-1">
                      <IconPackage size={13} aria-hidden="true" />
                      <span>{productCount} منتج</span>
                    </span>

                    {typeof catalogStore.ordersCount === 'number' &&
                      catalogStore.ordersCount > 0 && (
                        <span className="inline-flex items-center gap-1 text-[var(--brand-trust-deep)]">
                          <IconCheck size={13} aria-hidden="true" />
                          <span>{catalogStore.ordersCount} طلب منفّذ</span>
                        </span>
                      )}

                    {memberYear && !Number.isNaN(memberYear) && (
                      <span className="inline-flex items-center gap-1">
                        <IconClock size={13} aria-hidden="true" />
                        <span>شريك منذ {memberYear}</span>
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                <Button
                  variant="soft"
                  size="sm"
                  onClick={() => setStoreDrawerOpen(true)}
                >
                  <IconShieldCheck size={15} aria-hidden="true" />
                  <span>ميثاق المتجر</span>
                </Button>

                <a
                  href={`https://wa.me/${SITE_BRAND.supportWhatsappNumber}?text=${whatsappText}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 min-h-[44px] md:min-h-[38px] px-3.5 rounded-[var(--radius-btn)] bg-[var(--brand-surface-alt)] border border-[var(--brand-border)] hover:border-[var(--brand-primary)] text-[var(--brand-dark)] text-[12px] font-bold transition-colors no-underline"
                >
                  <IconPhone size={14} aria-hidden="true" />
                  <span>واتساب</span>
                </a>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleShare}
                  aria-label="مشاركة رابط المتجر"
                >
                  <IconShare2 size={14} aria-hidden="true" />
                  <span>مشاركة</span>
                </Button>
              </div>
            </div>
          </div>
        </section>

        {/* Store Catalog Filter & Sort Bar */}
        <div className="flex flex-col min-[760px]:flex-row min-[760px]:items-center justify-between gap-3 mb-4">
          {/* Categories Horizontal Strip */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
            {categories.map((cat) => {
              const isActive = activeCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setActiveCategory(cat)}
                  className={`shrink-0 min-h-[36px] px-3.5 rounded-[var(--radius-pill)] text-[12px] font-bold border transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[var(--brand-dark)] text-white border-[var(--brand-dark)]'
                      : 'bg-[var(--brand-surface)] text-[var(--brand-dark)] border-[var(--brand-border)] hover:border-[var(--brand-primary)]'
                  }`}
                >
                  {cat === 'all' ? `كل المنتجات (${storeProducts.length})` : cat}
                </button>
              );
            })}
          </div>

          {/* Local Search (only when catalog has > 8 items) + Sort */}
          <div className="flex items-center gap-2 shrink-0">
            {storeProducts.length > 8 && (
              <div className="relative flex-1 min-[760px]:w-52">
                <IconSearch
                  size={14}
                  aria-hidden="true"
                  className="absolute start-3 top-1/2 -translate-y-1/2 text-[var(--brand-muted)] pointer-events-none"
                />
                <input
                  type="search"
                  value={localQuery}
                  onChange={(e) => setLocalQuery(e.target.value)}
                  placeholder="ابحث داخل المتجر..."
                  className="w-full min-h-[38px] ps-8 pe-3 rounded-[var(--radius-btn)] border border-[var(--brand-border)] bg-[var(--brand-surface)] text-[12.5px] font-medium text-[var(--brand-dark)] focus:outline-none focus:border-[var(--brand-primary)]"
                />
              </div>
            )}

            <select
              aria-label="ترتيب منتجات المتجر"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as StoreSortOption)}
              className="min-h-[38px] px-3 rounded-[var(--radius-btn)] border border-[var(--brand-border)] bg-[var(--brand-surface)] text-[12.5px] font-bold text-[var(--brand-dark)] cursor-pointer focus:outline-none focus:border-[var(--brand-primary)]"
            >
              <option value="featured">الترتيب: المميزة</option>
              <option value="low">السعر: الأقل أولاً</option>
              <option value="high">السعر: الأعلى أولاً</option>
            </select>
          </div>
        </div>

        {/* Store Products Grid */}
        {isProductsLoading ? (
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
        ) : filteredProducts.length > 0 ? (
          <div className="grid grid-cols-2 min-[640px]:grid-cols-3 min-[1024px]:grid-cols-4 gap-3 min-[801px]:gap-5">
            {filteredProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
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
        title={`ميثاق وضمانات ${store.name}`}
        description={`الالتزامات التشغيلية داخل شبكة ${SITE_BRAND.name} للتوصيل الموحد`}
        size="md"
      >
        <div className="space-y-3">
          <div className="flex items-start gap-3 p-3 rounded-[var(--radius-card)] bg-[var(--brand-surface-alt)] border border-[var(--brand-border)]">
            <div className="w-8 h-8 rounded-full bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] flex items-center justify-center shrink-0 mt-0.5">
              <IconTruck size={16} aria-hidden="true" />
            </div>
            <div>
              <div className="text-[13px] font-bold text-[var(--brand-dark)]">
                التوصيل الموحد لكل المحافظة الوسطى
              </div>
              <p className="text-[12px] text-[var(--brand-muted)] mt-0.5 mb-0 leading-[1.6]">
                رسوم التوصيل الموحدة هي {SITE_BRAND.unifiedDeliveryFeeIls} ₪ فقط
                لطلباتك حتى عند دمج منتجات من عدة متاجر مختلفة في طرد واحد.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 p-3 rounded-[var(--radius-card)] bg-[var(--brand-surface-alt)] border border-[var(--brand-border)]">
            <div className="w-8 h-8 rounded-full bg-[var(--brand-trust-soft)] text-[var(--brand-trust)] flex items-center justify-center shrink-0 mt-0.5">
              <IconShieldCheck size={16} aria-hidden="true" />
            </div>
            <div>
              <div className="text-[13px] font-bold text-[var(--brand-dark)]">
                المعاينة والفحص عند الباب
              </div>
              <p className="text-[12px] text-[var(--brand-muted)] mt-0.5 mb-0 leading-[1.6]">
                يحق لك فحص ومطابقة المنتج عند الاستلام قبل الدفع نقداً أو عبر المحفظة.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 p-3 rounded-[var(--radius-card)] bg-[var(--brand-surface-alt)] border border-[var(--brand-border)]">
            <div className="w-8 h-8 rounded-full bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] flex items-center justify-center shrink-0 mt-0.5">
              <IconClock size={16} aria-hidden="true" />
            </div>
            <div>
              <div className="text-[13px] font-bold text-[var(--brand-dark)]">
                تجهيز سريع للطلبات
              </div>
              <p className="text-[12px] text-[var(--brand-muted)] mt-0.5 mb-0 leading-[1.6]">
                يتم تغليف وتسليم طلبيتك لمستودع {SITE_BRAND.name} المركزي فوراً
                لضمان الوصول في أسرع وقت ممكن.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 p-3 rounded-[var(--radius-card)] bg-[var(--brand-surface-alt)] border border-[var(--brand-border)]">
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

          <div className="pt-2">
            <a
              href={`https://wa.me/${SITE_BRAND.supportWhatsappNumber}?text=${whatsappText}`}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-[var(--radius-btn)] bg-[var(--brand-dark)] text-white hover:bg-black text-[13px] font-bold transition-colors no-underline"
            >
              <IconPhone size={15} aria-hidden="true" />
              <span>محادثة الدعم بخصوص هذا المتجر عبر واتساب</span>
            </a>
          </div>
        </div>
      </BottomSheet>
    </>
  );
}

export default function StoreDetailPage() {
  const params = useParams();
  const id = String(params?.id || '');

  return <StoreDetailInner key={id} id={id} />;
}

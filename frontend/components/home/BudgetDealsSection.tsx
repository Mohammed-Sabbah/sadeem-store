'use client';

import { productImageUrl } from '@/shared/lib/productImages';
import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  IconChevronLeft,
  IconHeart,
  IconShoppingBag,
  IconZap,
} from '@/components/ui/icons';
import { SectionHeader } from '@/components/home/SectionHeader';
import { useCart } from '@/context/CartContext';
import { useWishlist } from '@/context/WishlistContext';
import { useToast } from '@/components/ui/toast';
import {
  isRestaurantOpenNow,
  isRestaurantStore,
} from '@/features/store/utils/restaurantHours';
import type { CatalogProduct } from '@/features/catalog/catalog.service';

interface BudgetDealsSectionProps {
  products?: CatalogProduct[];
  isLoading?: boolean;
}

type BudgetCap = 30 | 75 | 150 | null;

const BUDGET_PILLS: { id: string; label: string; cap: BudgetCap }[] = [
  { id: 'under-30', label: 'أقل من 30 ₪', cap: 30 },
  { id: 'under-75', label: 'أقل من 75 ₪', cap: 75 },
  { id: 'under-150', label: 'أقل من 150 ₪', cap: 150 },
  { id: 'all', label: 'كل الميزانيات', cap: null },
];

function resolveProductPricing(product: CatalogProduct) {
  const availableVariants = product.variants.filter(
    (v) => isRestaurantStore(product.vendor) || (Number(v.stock) || 0) > 0
  );
  const hasOptions = !product.isSimple && product.variants.length > 0;

  const minVariant =
    availableVariants
      .filter((v) => Number(v.price) > 0)
      .sort((a, b) => Number(a.price) - Number(b.price))[0] ||
    product.variants[0] ||
    null;

  const priceSet = new Set(
    availableVariants
      .map((v) => v.price)
      .filter((p) => Number.isFinite(p) && p > 0)
  );
  const displayPrice =
    priceSet.size > 0 ? Math.min(...priceSet) : Number(product.price) || 0;
  const priceVaries = hasOptions && priceSet.size > 1;
  const compareAtPrice =
    minVariant?.compareAtPrice ?? product.originalPrice ?? null;
  const hasDiscount =
    typeof compareAtPrice === 'number' &&
    compareAtPrice > displayPrice &&
    displayPrice > 0;
  const savingsIls = hasDiscount ? Math.round(compareAtPrice - displayPrice) : 0;
  const discountPct = hasDiscount
    ? Math.round(((compareAtPrice - displayPrice) / compareAtPrice) * 100)
    : 0;

  return {
    displayPrice,
    priceVaries,
    compareAtPrice,
    hasDiscount,
    savingsIls,
    discountPct,
    hasOptions,
  };
}

export function BudgetDealsSection({
  products = [],
  isLoading = false,
}: BudgetDealsSectionProps) {
  const { addToCart, openQuickCart } = useCart();
  const { isWished, toggleWishlist } = useWishlist();
  const { success, error } = useToast();

  const [userSelectedCap, setUserSelectedCap] = useState<BudgetCap | undefined>(
    undefined
  );
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [addingId, setAddingId] = useState<string | null>(null);

  const pricedProducts = useMemo(
    () =>
      products
        .filter((p) => p.inStock)
        .map((p) => ({
          product: p,
          pricing: resolveProductPricing(p),
        }))
        .filter((entry) => entry.pricing.displayPrice > 0),
    [products]
  );

  const countsByCap = useMemo(() => {
    const map = new Map<BudgetCap, number>();
    for (const pill of BUDGET_PILLS) {
      if (pill.cap === null) {
        map.set(null, pricedProducts.length);
      } else {
        map.set(
          pill.cap,
          pricedProducts.filter(
            (entry) => entry.pricing.displayPrice <= pill.cap!
          ).length
        );
      }
    }
    return map;
  }, [pricedProducts]);

  const defaultCap = useMemo<BudgetCap>(() => {
    const preference: BudgetCap[] = [75, 150, 30, null];
    for (const cap of preference) {
      if ((countsByCap.get(cap) ?? 0) > 0) return cap;
    }
    return null;
  }, [countsByCap]);

  const activeCap = userSelectedCap !== undefined ? userSelectedCap : defaultCap;

  const filteredEntries = useMemo(() => {
    const matching =
      activeCap === null
        ? pricedProducts
        : pricedProducts.filter(
            (entry) => entry.pricing.displayPrice <= activeCap
          );

    return [...matching]
      .sort((a, b) => {
        if (b.pricing.discountPct !== a.pricing.discountPct) {
          return b.pricing.discountPct - a.pricing.discountPct;
        }
        return a.pricing.displayPrice - b.pricing.displayPrice;
      })
      .slice(0, 6);
  }, [pricedProducts, activeCap]);

  const minAvailablePrice = useMemo(() => {
    if (filteredEntries.length === 0) return null;
    return Math.min(...filteredEntries.map((e) => e.pricing.displayPrice));
  }, [filteredEntries]);

  if (!isLoading && pricedProducts.length === 0) {
    return null;
  }

  return (
    <section
      id="budget-deals"
      className="max-w-[var(--container-max)] mx-auto px-3.5 sm:px-5 min-[801px]:px-8 w-full font-almarai"
      aria-labelledby="budget-head"
    >
      <SectionHeader
        id="budget-head"
        title="اختيارات على قد ميزانيتك"
        subtitle="اختر الميزانية المناسبة ونرشّح لك أفضل المنتجات والعروض المتوفرة"
        href="/explore"
        linkLabel="كل المنتجات"
        accentClass="bg-white text-[var(--brand-trust)] border-[var(--brand-trust-border)]"
        icon={<IconZap size={18} />}
      />

      {/* Sleek Budget Command Bar */}
      <div className="rounded-[18px] bg-white/90 backdrop-blur-sm border border-[var(--brand-trust-border)] p-2 sm:p-2.5 mb-4 shadow-[var(--shadow-subtle)] flex flex-col md:flex-row md:items-center md:justify-between gap-2.5">
        <div
          className="flex items-center gap-1.5 overflow-x-auto scrollbar-none"
          role="group"
          aria-label="تصفية حسب الميزانية"
        >
          {BUDGET_PILLS.map((pill) => {
            const active = activeCap === pill.cap;
            const count = countsByCap.get(pill.cap) ?? 0;
            return (
              <button
                key={pill.id}
                type="button"
                aria-pressed={active}
                onClick={() => setUserSelectedCap(pill.cap)}
                className={`inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-[12px] text-xs sm:text-[13px] font-extrabold whitespace-nowrap border transition-all cursor-pointer shrink-0 ${
                  active
                    ? 'bg-[#0D1230] text-white border-[#0D1230] shadow-xs'
                    : 'bg-[#F5F6FC] text-[var(--brand-dark)] border-transparent hover:border-[var(--brand-primary-border)] hover:bg-white'
                }`}
              >
                <span>{pill.label}</span>
                {!isLoading && (
                  <span
                    className={`inline-flex items-center justify-center min-w-[20px] h-[18px] px-1.5 rounded-full text-[10.5px] font-extrabold tabular-nums ${
                      active
                        ? 'bg-[#4B3BE0] text-white'
                        : 'bg-white text-[var(--brand-primary)] border border-[var(--brand-primary-border)]'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {!isLoading && minAvailablePrice !== null && (
          <div className="hidden md:inline-flex items-center gap-2 px-3 py-1.5 rounded-[12px] bg-[var(--brand-primary-soft)] text-[var(--brand-primary-hover)] text-xs font-extrabold shrink-0">
            <span>أسعار تبدأ من</span>
            <bdi className="tabular-nums text-[#0D1230]">
              {minAvailablePrice.toLocaleString('en-US')} ₪
            </bdi>
          </div>
        )}
      </div>

      {isLoading && products.length === 0 ? (
        <div
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4"
          aria-busy="true"
          aria-label="جارٍ تحميل اختيارات الميزانية"
        >
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div
              key={n}
              className="h-[154px] rounded-[20px] border border-[var(--brand-border)] bg-white overflow-hidden animate-pulse"
              aria-hidden="true"
            />
          ))}
        </div>
      ) : filteredEntries.length === 0 ? (
        <div className="rounded-[20px] bg-white border border-[var(--brand-border)] py-10 px-5 text-center">
          <p className="text-sm font-bold text-[var(--brand-dark)] m-0 mb-3">
            لا توجد منتجات ضمن هذا النطاق السعري حالياً
          </p>
          <button
            type="button"
            onClick={() => setUserSelectedCap(null)}
            className="inline-flex items-center justify-center min-h-[40px] px-5 rounded-full bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-xs font-extrabold border-0 cursor-pointer transition-colors"
          >
            عرض جميع الأسعار
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4">
          {filteredEntries.map(({ product, pricing }) => {
            const wished = isWished(product.id);
            const imgSrc =
              failedImages[product.id] || !product.image?.trim()
                ? '/placeholder_product.svg'
                : product.image;
            const restaurantClosed =
              isRestaurantStore(product.vendor) &&
              !isRestaurantOpenNow(product.vendor);
            const productHref = `/product/${product.id}`;

            return (
              <article
                key={product.id}
                className="group rounded-[20px] bg-white border border-[var(--brand-border)] hover:border-[var(--brand-primary-border)] shadow-[var(--shadow-subtle)] hover:shadow-[var(--shadow-card)] transition-all duration-200 p-3 sm:p-3.5 flex flex-col gap-3 min-w-0"
              >
                {/* Upper Horizontal Split: Studio Thumbnail + Details */}
                <div className="flex items-start gap-3 min-w-0">
                  <Link
                    href={productHref}
                    className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-[16px] bg-[#F7F8FC] border border-[var(--brand-border-subtle)] p-1.5 overflow-hidden shrink-0 block"
                    aria-label={`تفاصيل ${product.title}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={productImageUrl(imgSrc, 'card')}
                      alt={product.title}
                      loading="lazy"
                      onError={() =>
                        setFailedImages((prev) => ({
                          ...prev,
                          [product.id]: true,
                        }))
                      }
                      className="w-full h-full object-contain transition-transform duration-300 group-hover:scale-105"
                    />
                    {pricing.hasDiscount && pricing.discountPct > 0 && (
                      <span className="absolute top-1.5 start-1.5 px-1.5 py-0.5 rounded-full bg-[var(--brand-rose)] text-white text-[10px] font-extrabold tabular-nums shadow-2xs">
                        -{pricing.discountPct}%
                      </span>
                    )}
                  </Link>

                  <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[var(--brand-primary-soft)] text-[var(--brand-primary-hover)] text-[10.5px] font-bold truncate max-w-[160px]">
                        {product.isAnonymousVendor
                          ? 'توريد مباشر'
                          : product.vendor?.name || 'متجر محلي'}
                      </span>

                      <button
                        type="button"
                        onClick={async () => {
                          const res = await toggleWishlist(product);
                          if (!res.success) {
                            error(res.message || 'تعذر تحديث المفضلة');
                            return;
                          }
                          success(
                            res.added
                              ? 'أضيف إلى المفضلة'
                              : 'أزيل من المفضلة',
                            product.title
                          );
                        }}
                        aria-label={`${wished ? 'إزالة' : 'إضافة'} ${product.title} ${wished ? 'من' : 'إلى'} المفضلة`}
                        aria-pressed={wished}
                        className="w-8 h-8 rounded-full border border-[var(--brand-border)] bg-[#F7F8FC] hover:border-[var(--brand-rose-border)] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                      >
                        <IconHeart
                          size={14}
                          filled={wished}
                          className={
                            wished
                              ? 'text-[var(--brand-rose)]'
                              : 'text-[var(--brand-muted)]'
                          }
                          aria-hidden="true"
                        />
                      </button>
                    </div>

                    <Link
                      href={productHref}
                      className="no-underline text-[#0D1230] group-hover:text-[var(--brand-primary)] transition-colors"
                    >
                      <h3 className="font-alexandria text-[13.5px] sm:text-[14.5px] font-extrabold leading-[1.35] line-clamp-2 m-0">
                        {product.title}
                      </h3>
                    </Link>

                    <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                      {pricing.hasDiscount && pricing.savingsIls > 0 ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[var(--brand-trust-soft)] border border-[var(--brand-trust-border)] text-[var(--brand-trust-deep)] text-[10.5px] font-extrabold tabular-nums">
                          وفّرت {pricing.savingsIls} ₪
                        </span>
                      ) : product.category ? (
                        <span className="text-[11px] font-medium text-[var(--brand-muted)] truncate">
                          {product.category}
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#F5F6FC] text-[var(--brand-muted)] text-[10.5px] font-bold">
                          خيار اقتصادي
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Lower Purchase Footer */}
                <div className="mt-auto pt-2.5 border-t border-[var(--brand-border-subtle)] flex items-center justify-between gap-2">
                  <div className="flex items-baseline gap-1.5 min-w-0 flex-wrap">
                    {pricing.priceVaries && (
                      <span className="text-[10.5px] font-medium text-[var(--brand-muted)]">
                        من
                      </span>
                    )}
                    <strong className="text-[16px] sm:text-[17px] font-black text-[#0D1230] tabular-nums whitespace-nowrap">
                      <bdi>{pricing.displayPrice.toLocaleString('en-US')} ₪</bdi>
                    </strong>
                    {pricing.hasDiscount && pricing.compareAtPrice && (
                      <del className="text-[11.5px] text-[var(--brand-muted)] tabular-nums whitespace-nowrap">
                        <bdi>
                          {pricing.compareAtPrice.toLocaleString('en-US')} ₪
                        </bdi>
                      </del>
                    )}
                  </div>

                  {restaurantClosed ? (
                    <Link
                      href={productHref}
                      className="shrink-0 inline-flex items-center justify-center min-h-[36px] px-3.5 rounded-full border border-rose-200 bg-rose-50 text-rose-700 text-[11px] font-extrabold no-underline"
                    >
                      مغلق
                    </Link>
                  ) : pricing.hasOptions ? (
                    <Link
                      href={productHref}
                      className="shrink-0 inline-flex items-center justify-center gap-1 min-h-[36px] px-3.5 rounded-full bg-[#0D1230] hover:bg-[var(--brand-primary)] text-white text-[11.5px] font-extrabold no-underline transition-colors"
                    >
                      <span>الخيارات</span>
                      <IconChevronLeft size={13} aria-hidden="true" />
                    </Link>
                  ) : (
                    <button
                      type="button"
                      disabled={addingId === product.id}
                      onClick={async () => {
                        setAddingId(product.id);
                        try {
                          const res = await addToCart(
                            product,
                            1,
                            undefined,
                            undefined,
                            product.variantId
                          );
                          if (res.success) {
                            success('أضيف إلى السلة', product.title, {
                              label: 'عرض السلة',
                              onClick: () => openQuickCart(),
                            });
                          } else {
                            error(res.message || 'تعذر حفظ السلة');
                          }
                        } finally {
                          setAddingId(null);
                        }
                      }}
                      className="shrink-0 inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3.5 rounded-full bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-[11.5px] font-extrabold border-0 cursor-pointer transition-colors disabled:opacity-60 shadow-xs"
                    >
                      <IconShoppingBag size={13} aria-hidden="true" />
                      <span>
                        {addingId === product.id ? 'جارٍ...' : 'أضف للسلة'}
                      </span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

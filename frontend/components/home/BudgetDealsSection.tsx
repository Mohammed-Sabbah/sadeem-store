'use client';

import { productImageUrl } from '@/shared/lib/productImages';
import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { IconPlus } from '@/components/ui/icons';
import { SectionHeader } from '@/components/home/SectionHeader';
import { useCart } from '@/context/CartContext';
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
  { id: 'all', label: 'الكل', cap: null },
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
  const compareAtPrice =
    minVariant?.compareAtPrice ?? product.originalPrice ?? null;
  const hasDiscount =
    typeof compareAtPrice === 'number' &&
    compareAtPrice > displayPrice &&
    displayPrice > 0;
  const discountPct = hasDiscount
    ? Math.round(((compareAtPrice - displayPrice) / compareAtPrice) * 100)
    : 0;

  return {
    displayPrice,
    compareAtPrice,
    hasDiscount,
    discountPct,
    hasOptions,
  };
}

export function BudgetDealsSection({
  products = [],
  isLoading = false,
}: BudgetDealsSectionProps) {
  const { addToCart, openQuickCart } = useCart();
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
    const preference: BudgetCap[] = [30, 75, 150, null];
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
        return b.pricing.displayPrice - a.pricing.displayPrice;
      })
      .slice(0, 4);
  }, [pricedProducts, activeCap]);

  if (!isLoading && pricedProducts.length === 0) {
    return null;
  }

  return (
    <section
      id="budget-deals"
      className="w-[91%] max-w-[var(--container-max)] mx-auto rounded-[26px] border border-[#E3DFFA] [background:linear-gradient(135deg,#F3F0FF_0%,#FAF9FF_55%,#EEF6FD_100%)] p-4 sm:p-6 min-[801px]:p-8 shadow-[0_6px_24px_rgba(73,54,215,0.05)]"
      aria-labelledby="budget-head"
    >
      <div>
        <SectionHeader
          id="budget-head"
          title="على قد ميزانيتك"
          href="/explore"
          linkLabel="عرض الكل"
          tone="light"
        />

        {/* V6 Segmented Pills Bar */}
        <div
          className="flex gap-1 p-1 bg-white/85 border border-[#E3DFFA] rounded-[14px] mb-3.5 min-[801px]:mb-4 max-w-[520px]"
          role="group"
          aria-label="تصفية حسب الميزانية"
        >
          {BUDGET_PILLS.map((pill) => {
            const active = activeCap === pill.cap;
            return (
              <button
                key={pill.id}
                type="button"
                aria-pressed={active}
                onClick={() => setUserSelectedCap(pill.cap)}
                className={`flex-1 py-[9px] px-1 rounded-[11px] text-[10.5px] min-[370px]:text-[11px] min-[801px]:text-[13px] whitespace-nowrap border-0 cursor-pointer transition-all ${
                  active
                    ? 'bg-[#4936D7] text-white shadow-[0_3px_10px_rgba(73,54,215,0.22)] font-bold'
                    : 'bg-transparent text-[#585975] font-medium hover:text-[#151731]'
                }`}
              >
                {pill.label}
              </button>
            );
          })}
        </div>

        {/* V6 White Duo Card */}
        {isLoading && products.length === 0 ? (
          <div
            className="bg-white rounded-[18px] px-3.5 min-[801px]:px-5 py-2 shadow-[0_4px_18px_rgba(68,55,145,0.03)] grid grid-cols-1 min-[801px]:grid-cols-2 min-[801px]:gap-x-9 animate-pulse"
            aria-busy="true"
            aria-label="جارٍ تحميل اختيارات الميزانية"
          >
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="py-3 flex items-center gap-3">
                <div className="w-[58px] h-[58px] min-[801px]:w-[72px] min-[801px]:h-[72px] rounded-[13px] bg-[#EEEFF7] shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 w-2/3 rounded bg-[#EEEFF7]" />
                  <div className="h-3 w-1/3 rounded bg-[#EEEFF7]" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredEntries.length === 0 ? (
          <div className="rounded-[18px] bg-white px-5 py-8 text-center shadow-[0_4px_18px_rgba(68,55,145,0.03)]">
            <p className="text-sm font-bold text-[#151731] m-0 mb-3">
              لا توجد منتجات ضمن هذا النطاق السعري حالياً
            </p>
            <button
              type="button"
              onClick={() => setUserSelectedCap(null)}
              className="inline-flex items-center justify-center min-h-[38px] px-5 rounded-full bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-xs font-bold border-0 cursor-pointer transition-colors"
            >
              عرض جميع الأسعار
            </button>
          </div>
        ) : (
          <div className="bg-white rounded-[18px] px-3.5 min-[801px]:px-[19px] shadow-[0_4px_18px_rgba(68,55,145,0.03)] grid grid-cols-1 min-[801px]:grid-cols-2 min-[801px]:gap-x-[38px]">
            {filteredEntries.map(({ product, pricing }, idx) => {
              const imgSrc =
                failedImages[product.id] || !product.image?.trim()
                  ? '/placeholder_product.svg'
                  : product.image;
              const restaurantClosed =
                isRestaurantStore(product.vendor) &&
                !isRestaurantOpenNow(product.vendor);
              const productHref = `/product/${product.id}`;

              return (
                <div
                  key={product.id}
                  className={`flex items-center gap-3 py-[13px] ${
                    idx === 0
                      ? ''
                      : idx === 1
                      ? 'border-t border-[#F0EFF5] min-[801px]:border-t-0'
                      : 'border-t border-[#F0EFF5]'
                  }`}
                >
                  <Link
                    href={productHref}
                    aria-label={product.title}
                    className="w-[58px] h-[58px] min-[801px]:w-[72px] min-[801px]:h-[72px] rounded-[13px] bg-[#F6F6F8] p-1 overflow-hidden shrink-0 block"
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
                      className="w-full h-full object-contain"
                    />
                  </Link>

                  <Link
                    href={productHref}
                    className="flex-1 min-w-0 no-underline text-right"
                  >
                    <h3 className="text-[13px] min-[801px]:text-[15px] font-semibold text-[#151731] hover:text-[var(--brand-primary)] transition-colors line-clamp-1 m-0">
                      {product.title}
                    </h3>
                    <small className="block text-[11px] text-[#63687C] mt-0.5 truncate">
                      {product.isAnonymousVendor
                        ? 'توريد مباشر'
                        : product.vendor?.name || 'متجر محلي'}
                    </small>
                  </Link>

                  <b className="ms-auto text-[14px] min-[801px]:text-[15px] font-bold text-[#151731] whitespace-nowrap tabular-nums">
                    <bdi>{pricing.displayPrice.toLocaleString('en-US')} ₪</bdi>
                  </b>

                  <button
                    type="button"
                    disabled={addingId === product.id}
                    aria-label={`أضف ${product.title}`}
                    onClick={async () => {
                      if (restaurantClosed || !product.inStock) {
                        error(
                          'غير متوفر حالياً',
                          restaurantClosed
                            ? 'المطعم مغلق حالياً'
                            : 'هذا المنتج غير متوفر حالياً'
                        );
                        return;
                      }
                      const firstVariantId =
                        product.variantId ||
                        product.variants.find(
                          (v) =>
                            isRestaurantStore(product.vendor) ||
                            (Number(v.stock) || 0) > 0
                        )?._id ||
                        product.variants[0]?._id;
                      setAddingId(product.id);
                      try {
                        const res = await addToCart(
                          product,
                          1,
                          undefined,
                          undefined,
                          firstVariantId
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
                    className="relative w-[33px] h-[33px] rounded-full bg-[#EFEDFF] hover:bg-[var(--brand-primary)] text-[#4836C3] hover:text-white grid place-items-center shrink-0 border-0 cursor-pointer transition-colors after:content-[''] after:absolute after:-inset-1.5 disabled:opacity-60"
                  >
                    <IconPlus size={16} aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

'use client';

import { productImageUrl } from '@/shared/lib/productImages';
import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ShoppingBag, UtensilsCrossed } from 'lucide-react';
import styles from './BudgetDealsSection.module.css';
import { BudgetDealsSlider } from './BudgetDealsSlider';
import { BudgetPrice } from './BudgetPrice';
import { HomeCartAction } from '@/components/home/HomeCartAction';
import { isRestaurantStore } from '@/features/store/utils/restaurantHours';
import type { CatalogProduct } from '@/features/catalog/catalog.service';

interface BudgetDealsSectionProps {
  products?: CatalogProduct[];
  isLoading?: boolean;
}

type BudgetCategory = 'food' | 'products';

const CATEGORIES = [
  { id: 'food', label: 'أكل ووجبات', icon: UtensilsCrossed },
  { id: 'products', label: 'باقي المنتجات', icon: ShoppingBag },
] as const;

type BudgetCap = 30 | 75 | 150 | null;

const BUDGET_PILLS: { id: string; label: string; cap: BudgetCap }[] = [
  { id: 'under-30', label: 'حتى 30 ₪', cap: 30 },
  { id: 'under-75', label: 'حتى 75 ₪', cap: 75 },
  { id: 'under-150', label: 'حتى 150 ₪', cap: 150 },
  { id: 'all', label: 'كل الأسعار', cap: null },
];

function resolveProductPricing(product: CatalogProduct) {
  const availableVariants = product.variants.filter(
    (v) => isRestaurantStore(product.vendor) || (Number(v.stock) || 0) > 0
  );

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
    priceVaries: priceSet.size > 1,
  };
}

export function BudgetDealsSection({
  products = [],
  isLoading = false,
}: BudgetDealsSectionProps) {
  const [activeCategory, setActiveCategory] = useState<BudgetCategory>('food');
  const [userSelectedCap, setUserSelectedCap] = useState<BudgetCap | undefined>(
    undefined
  );
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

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

  const categoryProducts = useMemo(
    () => pricedProducts.filter(({ product }) =>
      (activeCategory === 'food' ? isRestaurantStore(product.vendor) : !isRestaurantStore(product.vendor))
    ),
    [pricedProducts, activeCategory]
  );

  const countsByCap = useMemo(() => {
    const map = new Map<BudgetCap, number>();
    for (const pill of BUDGET_PILLS) {
      if (pill.cap === null) {
        map.set(null, categoryProducts.length);
      } else {
        map.set(
          pill.cap,
          categoryProducts.filter(
            (entry) => entry.pricing.displayPrice <= pill.cap!
          ).length
        );
      }
    }
    return map;
  }, [categoryProducts]);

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
        ? categoryProducts
        : categoryProducts.filter(
            (entry) => entry.pricing.displayPrice <= activeCap
          );

    return [...matching]
      .sort((a, b) => {
        if (b.pricing.discountPct !== a.pricing.discountPct) {
          return b.pricing.discountPct - a.pricing.discountPct;
        }
        return b.pricing.displayPrice - a.pricing.displayPrice;
      });
  }, [categoryProducts, activeCap]);

  if (!isLoading && pricedProducts.length === 0) {
    return null;
  }

  return (
    <section id="budget-deals" dir="rtl" className={styles.section} data-category={activeCategory} aria-labelledby="budget-head">
      <div className={styles.header}>
        <h2 id="budget-head" className={styles.title}>على قد <span>ميزانيتك</span></h2>
        <div className={styles.categories} role="group" aria-label="تصفية حسب نوع المنتجات">
          {CATEGORIES.map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" aria-pressed={activeCategory === id} onClick={() => setActiveCategory(id)} className={styles.category}>
              <Icon size={14} aria-hidden="true" /><span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className={styles.panel}>
        <div className={styles.filters}>
          <div className={styles.prices} role="group" aria-label="تصفية حسب الميزانية">
            {BUDGET_PILLS.map((pill) => (
              <button key={pill.id} type="button" aria-pressed={activeCap === pill.cap} onClick={() => setUserSelectedCap(pill.cap)} className={styles.pricePill}>
                {pill.label}
              </button>
            ))}
          </div>
          <span className="sr-only" role="status" aria-live="polite">
            {!isLoading && `${countsByCap.get(activeCap) ?? 0} خيار ضمن ميزانيتك`}
          </span>
        </div>

        {isLoading && products.length === 0 ? (
          <div className={styles.track} aria-busy="true" aria-label="جارٍ تحميل اختيارات الميزانية">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className={`${styles.card} ${styles.skeleton}`} aria-hidden="true">
                <div className={styles.skeletonImage} />
                <div className={styles.skeletonLine} />
                <div className={styles.skeletonLine} />
              </div>
            ))}
          </div>
        ) : filteredEntries.length === 0 ? (
          <div className={styles.empty}>
            <ShoppingBag size={32} aria-hidden="true" />
            <h3>لسّه ما في خيارات هون</h3>
            <p>جرّب ميزانية ثانية أو شوف باقي التصنيفات.</p>
            <button type="button" onClick={() => {
              setUserSelectedCap(null);
              if (categoryProducts.length === 0) setActiveCategory(activeCategory === 'food' ? 'products' : 'food');
            }}>{categoryProducts.length === 0 ? 'شوف التصنيف الثاني' : 'عرض كل الأسعار'}</button>
          </div>
        ) : (
          <BudgetDealsSlider key={`${activeCategory}-${activeCap}`}>
            {filteredEntries.map(({ product, pricing }) => {
              const imgSrc = failedImages[product.id] || !product.image?.trim() ? '/placeholder_product.svg' : product.image;
              const productHref = `/product/${product.id}`;
              const isFood = isRestaurantStore(product.vendor);
              return (
                <article key={product.id} className={styles.card}>
                  <Link href={productHref} aria-label={product.title} className={styles.imageLink}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={productImageUrl(imgSrc, 'card')} alt={product.title} loading="lazy"
                      onError={() => setFailedImages((prev) => prev[product.id] ? prev : ({ ...prev, [product.id]: true }))}
                      className={isFood && !failedImages[product.id] && imgSrc !== '/placeholder_product.svg' ? styles.foodImage : styles.productImage} />
                  </Link>
                  <div className={styles.cardBody}>
                    <small className={styles.vendor}>{product.isAnonymousVendor ? 'توريد مباشر' : product.vendor?.name || 'متجر محلي'}</small>
                    <Link href={productHref} className={styles.productTitle}><h3>{product.title}</h3></Link>
                    <div className={styles.cardFooter}>
                      <BudgetPrice price={pricing.displayPrice} varies={pricing.priceVaries} />
                      <HomeCartAction product={product} placement={isFood ? 'meal' : 'budget'} />
                    </div>
                  </div>
                </article>
              );
            })}
          </BudgetDealsSlider>
        )}
      </div>
    </section>
  );
}

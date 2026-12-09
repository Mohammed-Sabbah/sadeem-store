'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { IconChevronLeft } from '@/components/ui/icons';
import type { CatalogProduct } from '@/features/catalog/catalog.service';

interface MealsStripProps {
  products?: CatalogProduct[];
  isLoading?: boolean;
}

const DEFAULT_MEAL_IMAGE = '/images/meals/shawarma.jpg';
const AUTO_ADVANCE_MS = 5_000;

export function isDirectRestaurantMeal(product: CatalogProduct): boolean {
  return product.vendor?.storeType === 'restaurant';
}

export function MealsStrip({
  products = [],
  isLoading = false,
}: MealsStripProps) {
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [rotationOffset, setRotationOffset] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const trackRef = useRef<HTMLDivElement | null>(null);

  const mealProducts = useMemo(
    () => products.filter(isDirectRestaurantMeal).slice(0, 14),
    [products]
  );

  const orderedMeals = useMemo(() => {
    if (mealProducts.length <= 1) return mealProducts;
    const shift = rotationOffset % mealProducts.length;
    if (shift === 0) return mealProducts;
    return [...mealProducts.slice(shift), ...mealProducts.slice(0, shift)];
  }, [mealProducts, rotationOffset]);

  const advanceHorizontal = useCallback(() => {
    if (mealProducts.length <= 1) return;

    const el = trackRef.current;
    if (el && el.scrollWidth > el.clientWidth + 8) {
      const step = Math.max(220, Math.round(el.clientWidth * 0.6));
      const maxScroll = el.scrollWidth - el.clientWidth;
      const currentAbs = Math.abs(el.scrollLeft);

      if (currentAbs >= maxScroll - 8) {
        el.scrollTo({ left: 0, behavior: 'smooth' });
      } else {
        el.scrollBy({ left: -step, behavior: 'smooth' });
      }
      return;
    }

    setRotationOffset((prev) => (prev + 1) % mealProducts.length);
  }, [mealProducts.length]);

  useEffect(() => {
    if (isPaused || mealProducts.length <= 1) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const timer = window.setInterval(() => {
      advanceHorizontal();
    }, AUTO_ADVANCE_MS);

    return () => window.clearInterval(timer);
  }, [isPaused, mealProducts.length, advanceHorizontal]);

  if (!isLoading && mealProducts.length === 0) {
    return null;
  }

  return (
    <section
      id="meals"
      className="max-w-[var(--container-max)] mx-auto px-3.5 sm:px-5 min-[801px]:px-8 w-full font-almarai"
      aria-labelledby="meals-head"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)}
      onBlur={() => setIsPaused(false)}
      onTouchStart={() => setIsPaused(true)}
      onTouchEnd={() => setIsPaused(false)}
    >
      <div className="flex items-center justify-between gap-3 mb-3.5">
        <h2
          id="meals-head"
          className="font-alexandria text-[18px] min-[801px]:text-[20px] font-bold text-[var(--brand-dark)] leading-[1.5] m-0"
        >
          وجبات المطاعم
        </h2>

        <Link
          href="/explore?tab=products&type=restaurant"
          className="inline-flex items-center gap-1 min-h-[44px] text-[13px] font-bold text-[var(--brand-primary)] hover:underline underline-offset-4 whitespace-nowrap no-underline shrink-0"
        >
          <span>كل الوجبات</span>
          <IconChevronLeft size={16} aria-hidden="true" />
        </Link>
      </div>

      {isLoading && products.length === 0 ? (
        <div className="flex gap-3.5 min-[801px]:gap-5 overflow-x-auto scrollbar-none py-2">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="flex flex-col items-center gap-2 min-w-[96px] shrink-0 animate-pulse">
              <div className="w-[82px] h-[82px] sm:w-[92px] sm:h-[92px] rounded-[22px] bg-[#E4E9EE]" />
              <div className="h-3 w-16 rounded bg-[#E4E9EE]" />
            </div>
          ))}
        </div>
      ) : (
        <div
          ref={trackRef}
          className="flex gap-3.5 min-[801px]:gap-5 overflow-x-auto scrollbar-none py-2 snap-x snap-proximity scroll-smooth"
        >
          {orderedMeals.map((meal) => {
            const imgSrc = failedImages[meal.id]
              ? DEFAULT_MEAL_IMAGE
              : meal.image || DEFAULT_MEAL_IMAGE;

            return (
              <Link
                key={meal.id}
                href={`/product/${meal.id}`}
                title={meal.title}
                className="flex flex-col items-center gap-2 min-w-[98px] w-[26vw] max-w-[116px] sm:w-[116px] min-[801px]:w-[126px] shrink-0 snap-start text-center no-underline group p-1 transition-all duration-300"
              >
                <span className="relative block w-[82px] h-[82px] sm:w-[92px] sm:h-[92px] min-[1100px]:w-[104px] min-[1100px]:h-[104px] rounded-[22px] overflow-hidden bg-white border border-[var(--brand-primary-border)] group-hover:border-[var(--brand-primary)] shadow-[var(--shadow-subtle)] transition-all duration-200 group-hover:-translate-y-0.5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={imgSrc}
                    alt={meal.title}
                    loading="lazy"
                    onError={() =>
                      setFailedImages((prev) => ({ ...prev, [meal.id]: true }))
                    }
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                </span>
                <span className="max-w-full px-0.5 text-[12.5px] min-[801px]:text-[14px] font-bold leading-[1.45] text-[var(--brand-dark)] group-hover:text-[var(--brand-primary)] truncate min-[801px]:whitespace-normal line-clamp-2">
                  {meal.title}
                </span>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}

'use client';

import { productImageUrl } from '@/shared/lib/productImages';
import React, { useState } from 'react';
import Link from 'next/link';
import { UtensilsCrossed } from 'lucide-react';
import { SectionHeader } from '@/components/home/SectionHeader';
import { IconChevronLeft } from '@/components/ui/icons';
import type { CatalogProduct, CatalogStore } from '@/features/catalog/catalog.service';
import { isRestaurantOpenNow } from '@/features/store/utils/restaurantHours';

interface MealsStripProps {
  meals?: CatalogProduct[];
  restaurants?: CatalogStore[];
  isLoading?: boolean;
  tone?: 'light' | 'dark';
}

const DEFAULT_MEAL_IMAGE = '/images/meals/shawarma.jpg';

export function MealsStrip({
  meals = [],
  restaurants = [],
  isLoading = false,
  tone = 'light',
}: MealsStripProps) {
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const displayMeals = meals.slice(0, 8);

  return (
    <section
      id="meals"
      className="max-w-[var(--container-max)] mx-auto px-3.5 sm:px-5 min-[801px]:px-8 w-full font-almarai"
      aria-labelledby="meals-head"
    >
      <SectionHeader
        id="meals-head"
        title="وجبات المطاعم"
        subtitle="أشهى الوجبات الجاهزة للطلب مباشرة من المطعم إلى بابك"
        href="/explore?type=restaurant"
        linkLabel="كل الوجبات"
        tone={tone}
        accentClass={
          tone === 'dark'
            ? 'bg-white/15 text-[#7FE8DC] border-white/25'
            : 'bg-[var(--sd-amber-soft)] text-[var(--brand-warning)] border-[var(--brand-warning-border)]'
        }
        icon={<UtensilsCrossed className="w-4 h-4" />}
      />

      {isLoading && meals.length === 0 ? (
        <div className="grid grid-cols-2 min-[700px]:grid-cols-3 min-[1024px]:grid-cols-4 gap-3 sm:gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="rounded-[18px] border border-[var(--brand-primary-border)] bg-white overflow-hidden animate-pulse"
              aria-hidden="true"
            >
              <div className="aspect-[16/10] bg-[var(--brand-surface-alt)]" />
              <div className="p-3 space-y-2">
                <div className="h-3.5 w-3/4 rounded bg-[var(--brand-surface-alt)]" />
                <div className="h-3 w-1/2 rounded bg-[var(--brand-surface-alt)]" />
              </div>
            </div>
          ))}
        </div>
      ) : displayMeals.length > 0 ? (
        <div className="flex min-[700px]:grid min-[700px]:grid-cols-3 min-[1024px]:grid-cols-4 gap-3 sm:gap-4 overflow-x-auto min-[700px]:overflow-visible scrollbar-none pb-1 snap-x snap-proximity">
          {displayMeals.map((meal) => {
            const imgSrc = failedImages[meal.id]
              ? DEFAULT_MEAL_IMAGE
              : meal.image || DEFAULT_MEAL_IMAGE;
            const restaurantOpen = isRestaurantOpenNow(meal.vendor);

            return (
              <Link
                key={meal.id}
                href={`/product/${meal.id}`}
                className="group min-w-[64vw] max-w-[250px] min-[700px]:min-w-0 min-[700px]:max-w-none shrink-0 snap-start flex flex-col overflow-hidden rounded-[18px] bg-white border border-[var(--brand-primary-border)] hover:border-[var(--brand-primary)] shadow-[var(--shadow-subtle)] hover:shadow-[var(--shadow-card)] hover:-translate-y-0.5 transition-all duration-200 no-underline text-[var(--brand-dark)]"
              >
                <div className="relative aspect-[16/10] bg-[#0D1230] overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={productImageUrl(imgSrc, 'card')}
                    alt={meal.title}
                    loading="lazy"
                    onError={() =>
                      setFailedImages((prev) => ({ ...prev, [meal.id]: true }))
                    }
                    className={`w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.04] ${
                      !restaurantOpen ? 'opacity-70' : ''
                    }`}
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-[#09121F]/55 via-transparent to-transparent pointer-events-none"
                  />

                  {!restaurantOpen && (
                    <span className="absolute top-2.5 start-2.5 px-2.5 py-0.5 rounded-full bg-white/95 text-rose-700 text-[10.5px] font-extrabold shadow-xs">
                      مغلق حالياً
                    </span>
                  )}

                  <span className="absolute bottom-2.5 start-2.5 inline-flex items-center px-2.5 py-0.5 rounded-full bg-white/95 backdrop-blur-sm text-[#0D1230] text-xs font-extrabold tabular-nums shadow-xs">
                    <bdi>{Number(meal.price).toLocaleString('en-US')} ₪</bdi>
                  </span>
                </div>

                <div className="p-3 sm:p-3.5 flex-1 flex flex-col gap-1 min-w-0">
                  <strong className="font-alexandria text-[13.5px] sm:text-[14.5px] font-bold leading-[1.4] text-[#0D1230] group-hover:text-[var(--brand-primary)] transition-colors line-clamp-1">
                    {meal.title}
                  </strong>
                  <div className="flex items-center justify-between gap-2 text-[11.5px] text-[var(--brand-muted)] mt-auto pt-1">
                    <span className="truncate">
                      {meal.vendor?.name || 'مطعم مشارك'}
                    </span>
                    <span className="shrink-0 inline-flex items-center gap-0.5 font-bold text-[var(--brand-primary)]">
                      <span>اطلب</span>
                      <IconChevronLeft size={12} aria-hidden="true" />
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      ) : (
        <div className="rounded-[16px] border border-[var(--brand-primary-border)] bg-white/95 px-4 py-4 flex items-center justify-between gap-3">
          <p className="text-[12.5px] font-bold text-[var(--brand-dark)] m-0">
            {restaurants.length > 0
              ? 'تتوفر مطاعم مسجّلة، وبانتظار نشر أولى الوجبات.'
              : 'لا توجد وجبات مطاعم منشورة حالياً.'}
          </p>
          <Link
            href={restaurants.length > 0 ? '/explore?tab=stores&type=restaurant' : '/merchant/join'}
            className="inline-flex items-center justify-center min-h-[38px] px-4 rounded-full bg-[var(--brand-primary)] text-white text-xs font-bold no-underline shrink-0 transition-colors"
          >
            {restaurants.length > 0 ? 'تصفح المطاعم' : 'سجّل مطعمك'}
          </Link>
        </div>
      )}
    </section>
  );
}

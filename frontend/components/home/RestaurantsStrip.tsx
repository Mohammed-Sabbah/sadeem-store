'use client';

import React from 'react';
import Link from 'next/link';
import { IconStar } from '@/components/ui/icons';
import { SectionHeader } from '@/components/home/SectionHeader';
import type { CatalogStore } from '@/features/catalog/catalog.service';
import { isRestaurantOpenNow } from '@/features/store/utils/restaurantHours';

interface RestaurantsStripProps {
  restaurants?: CatalogStore[];
  isLoading?: boolean;
  tone?: 'light' | 'dark';
}

export function RestaurantsStrip({
  restaurants = [],
  isLoading = false,
  tone = 'light',
}: RestaurantsStripProps) {
  if (!isLoading && restaurants.length === 0) {
    return null;
  }

  const displayRestaurants = restaurants.slice(0, 4);

  return (
    <section
      id="restaurants"
      className="w-[91%] max-w-[var(--container-max)] mx-auto"
      aria-labelledby="restaurants-head"
    >
      <SectionHeader
        id="restaurants-head"
        title="المطاعم"
        href="/explore?tab=stores&type=restaurant"
        linkLabel="عرض الكل"
        tone={tone}
      />

      {isLoading && restaurants.length === 0 ? (
        <div className="flex gap-[11px] overflow-hidden pb-1">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="w-[48.4%] min-[701px]:w-[calc((100%-33px)/4)] shrink-0 rounded-[15px] border border-[#E7E7EF] bg-white overflow-hidden animate-pulse"
              aria-hidden="true"
            >
              <div className="aspect-[1.98] bg-[#EEEFF7]" />
              <div className="p-2.5 flex justify-between gap-2">
                <div className="h-3.5 w-2/3 bg-[#EEEFF7] rounded" />
                <div className="h-3.5 w-8 bg-[#EEEFF7] rounded" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="flex gap-[11px] overflow-x-auto scrollbar-none pb-1 snap-x snap-proximity">
          {displayRestaurants.map((store) => {
            const isOpen = isRestaurantOpenNow(store);
            const hasRating = typeof store.rating === 'number' && store.rating > 0;
            const sealText = store.name.trim().split(/\s+/)[0]?.slice(0, 6) || 'مطعم';

            return (
              <Link
                key={store.id}
                href={`/store/${store.id}`}
                className="group relative block w-[48.4%] min-[701px]:w-[calc((100%-33px)/4)] shrink-0 snap-start rounded-[15px] border border-[#E7E7EF] hover:border-[#D8D4F9] bg-white overflow-hidden shadow-[0_2px_3px_rgba(34,28,81,0.015)] no-underline text-[#151731] transition-all"
              >
                <div className="relative aspect-[1.98] bg-[#EEEFF7] overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    className={`block w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.04] ${
                      !isOpen ? 'opacity-70' : ''
                    }`}
                    src={(store.image && store.image.trim()) || '/images/meals/shawarma.jpg'}
                    alt={store.name}
                    loading="lazy"
                  />
                  <span className="absolute start-2 top-2 w-[31px] h-[31px] rounded-full bg-[#FFFCF1] text-[#63360B] text-[9px] font-extrabold grid place-items-center shadow-[0_2px_5px_rgba(0,0,0,0.12)] truncate px-0.5">
                    {sealText}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-1.5 px-[9px] py-[10px] text-[11.5px] min-[701px]:text-[13px] min-[1024px]:text-[15px]">
                  <b className="font-bold text-[#151731] group-hover:text-[var(--brand-primary)] transition-colors truncate">
                    {store.name}
                  </b>
                  {!isOpen ? (
                    <span className="text-[10.5px] font-bold text-rose-600 shrink-0">مغلق</span>
                  ) : hasRating ? (
                    <span className="inline-flex items-center gap-0.5 text-[11px] text-[#64657A] shrink-0 tabular-nums">
                      <bdi>{store.rating?.toFixed(1)}</bdi>
                      <IconStar size={11} className="text-[#E9A01E]" aria-hidden="true" />
                    </span>
                  ) : (
                    <span className="text-[10.5px] font-semibold text-[#147964] shrink-0">مفتوح</span>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}

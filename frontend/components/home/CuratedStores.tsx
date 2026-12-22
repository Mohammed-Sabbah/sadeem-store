'use client';

import React from 'react';
import Link from 'next/link';
import { IconStar, IconStore } from '@/components/ui/icons';
import { SectionHeader } from '@/components/home/SectionHeader';
import type { CatalogStore } from '@/features/catalog/catalog.service';

interface CuratedStoresProps {
  stores?: CatalogStore[];
  isLoading?: boolean;
  tone?: 'light' | 'dark';
}

const STAMP_PALETTES = [
  { bg: '#FCE6D6', color: '#914521' },
  { bg: '#E5E4FF', color: '#4836A3' },
  { bg: '#E1EFFC', color: '#1D537E' },
  { bg: '#E3F2DA', color: '#2C682E' },
] as const;

export function CuratedStores({
  stores = [],
  isLoading = false,
  tone = 'light',
}: CuratedStoresProps) {
  const retailStores = stores.filter((s) => s.storeType !== 'restaurant');
  const displayStores = (retailStores.length > 0 ? retailStores : stores).slice(0, 4);

  return (
    <section
      id="stores"
      className="w-[91%] max-w-[var(--container-max)] mx-auto"
      aria-labelledby="stores-head"
    >
      <SectionHeader
        id="stores-head"
        title="المتاجر المحلية"
        href="/explore?tab=stores"
        linkLabel="عرض الكل"
        tone={tone}
      />

      {isLoading && stores.length === 0 ? (
        <div className="grid grid-cols-2 min-[801px]:grid-cols-4 gap-3 min-[801px]:gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="rounded-[17px] border border-[#ECECF3] bg-white overflow-hidden animate-pulse"
              aria-hidden="true"
            >
              <div className="aspect-[1.65] bg-[#EEEFF7]" />
              <div className="p-3 pt-5 space-y-2">
                <div className="h-4 w-3/4 bg-[#EEEFF7] rounded" />
                <div className="h-3 w-1/2 bg-[#EEEFF7] rounded" />
              </div>
            </div>
          ))}
        </div>
      ) : displayStores.length === 0 ? (
        <div className="py-10 px-5 text-center bg-white rounded-[17px] border border-[#ECECF3]">
          <p className="text-sm font-bold text-[#151731] m-0">
            لا توجد متاجر متوفرة حالياً
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 min-[801px]:grid-cols-4 gap-3 min-[801px]:gap-4">
          {displayStores.map((store, idx) => {
            const palette = STAMP_PALETTES[idx % STAMP_PALETTES.length];
            const hasRating = typeof store.rating === 'number' && store.rating > 0;
            const categoryLabel = store.categories?.[0]?.title;
            const subtitle = [categoryLabel, store.city].filter(Boolean).join(' · ') || 'متجر محلي';

            return (
              <Link
                key={store.id}
                href={`/store/${store.id}`}
                className="group relative block text-right w-full rounded-[17px] bg-white overflow-hidden border border-[#ECECF3] hover:border-[#D8D4F9] no-underline text-[#151731] transition-all"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  className="block w-full aspect-[1.65] object-cover transition-all duration-300 group-hover:brightness-105"
                  src={(store.image && store.image.trim()) || '/canaan_store_fashion_cover.jpg'}
                  alt={store.name}
                  loading="lazy"
                />

                <div className="relative pt-[21px] px-3 pb-[13px]">
                  <div className="absolute start-[11px] top-0 -translate-y-[65%] bg-white shadow-[0_2px_5px_rgba(23,21,66,0.07)] p-[3px] rounded-[14px]">
                    <span
                      className="w-[36px] h-[36px] rounded-[11px] grid place-items-center"
                      style={{ backgroundColor: palette.bg, color: palette.color }}
                    >
                      <IconStore size={18} aria-hidden="true" />
                    </span>
                  </div>

                  {hasRating && (
                    <span className="absolute top-2 end-3 inline-flex items-center gap-0.5 text-[11px] text-[#454662] tabular-nums">
                      <bdi>{store.rating?.toFixed(1)}</bdi>
                      <IconStar size={11} className="text-[#E9A01E]" aria-hidden="true" />
                    </span>
                  )}

                  <h3 className="text-[14px] min-[801px]:text-[16px] font-bold text-[#151731] group-hover:text-[var(--brand-primary)] transition-colors line-clamp-1 m-0">
                    {store.name}
                  </h3>
                  <small className="block text-[10.5px] min-[801px]:text-[13px] mt-[3px] text-[#6A6980] truncate">
                    {subtitle}
                  </small>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}

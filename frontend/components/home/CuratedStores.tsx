'use client';

import React from 'react';
import Link from 'next/link';
import {
  IconChevronLeft,
  IconMapPin,
  IconPackage,
  IconStar,
  IconStore,
} from '@/components/ui/icons';
import { SectionHeader } from '@/components/home/SectionHeader';
import { SITE_BRAND } from '@/config/siteConfig';
import type { CatalogStore } from '@/features/catalog/catalog.service';
import { RestaurantStatusBadge } from '@/components/store/RestaurantStatusBadge';

interface CuratedStoresProps {
  stores?: CatalogStore[];
  isLoading?: boolean;
}

export function CuratedStores({ stores = [], isLoading = false }: CuratedStoresProps) {
  const retailStores = stores.filter((s) => s.storeType !== 'restaurant');
  const displayStores = (retailStores.length > 0 ? retailStores : stores).slice(0, 4);

  return (
    <section
      id="stores"
      className="max-w-[var(--container-max)] mx-auto px-3.5 sm:px-5 min-[801px]:px-8 w-full font-almarai"
      aria-labelledby="stores-head"
    >
      <SectionHeader
        id="stores-head"
        title="من متاجر الوسطى"
        subtitle="متاجر محلية موثوقة وتوصيل موحّد في سلة واحدة"
        href="/explore?tab=stores"
        linkLabel="جميع المتاجر"
        accentClass="bg-white text-[var(--brand-secondary)] border-[var(--brand-secondary-border)]"
        icon={<IconStore size={18} />}
      />

      {isLoading && stores.length === 0 ? (
        <div className="grid grid-cols-2 min-[801px]:grid-cols-4 gap-3 min-[801px]:gap-5">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="rounded-[var(--radius-card)] border border-[var(--brand-border)] bg-[var(--brand-surface)] overflow-hidden animate-pulse"
              aria-hidden="true"
            >
              <div className="aspect-video bg-[var(--brand-surface-alt)]" />
              <div className="p-3 space-y-2">
                <div className="h-4 w-3/4 bg-[var(--brand-surface-alt)] rounded" />
                <div className="h-3 w-1/2 bg-[var(--brand-surface-alt)] rounded" />
              </div>
            </div>
          ))}
        </div>
      ) : displayStores.length === 0 ? (
        <div className="py-10 px-5 text-center bg-white rounded-[16px] border border-[var(--brand-border)]">
          <p className="text-sm font-bold text-[var(--brand-dark)] m-0">
            لا توجد متاجر متوفرة حالياً
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 min-[801px]:grid-cols-4 gap-3 min-[801px]:gap-5">
          {displayStores.map((store) => (
            <Link
              key={store.id}
              href={`/store/${store.id}`}
              className="group flex flex-col items-stretch min-w-0 overflow-hidden border border-[var(--brand-border)] hover:border-[var(--brand-primary-border)] rounded-[22px] bg-white shadow-[0_4px_18px_rgba(13,18,48,0.05)] hover:shadow-[0_14px_30px_rgba(13,18,48,0.10)] hover:-translate-y-0.5 transition-all duration-200 no-underline text-[var(--brand-dark)]"
            >
              {/* 16:10 Cosmic-Overlay Store Cover */}
              <div className="relative aspect-[16/10] bg-[#0D1230] overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  className="block w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.05]"
                  src={(store.image && store.image.trim()) || '/canaan_store_fashion_cover.jpg'}
                  alt={store.name}
                  loading="lazy"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-[#09121F]/80 via-[#09121F]/15 to-transparent pointer-events-none"
                />

                {typeof store.productsCount === 'number' && store.productsCount > 0 && (
                  <span className="absolute top-2.5 start-2.5 z-10 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/95 backdrop-blur-sm text-[#0D1230] text-[10.5px] font-extrabold shadow-xs">
                    <IconPackage size={11} className="text-[var(--brand-primary)]" aria-hidden="true" />
                    <span>{store.productsCount} منتج</span>
                  </span>
                )}

                {typeof store.rating === 'number' && store.rating > 0 && (
                  <span className="absolute top-2.5 end-2.5 z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#0D1230]/80 backdrop-blur-sm text-white text-[10.5px] font-extrabold tabular-nums">
                    <IconStar size={11} className="text-amber-400" aria-hidden="true" />
                    <bdi>{store.rating.toFixed(1)}</bdi>
                  </span>
                )}
              </div>

              {/* Store Info */}
              <div className="p-3 min-[801px]:p-3.5 flex-1 flex flex-col gap-1.5 min-w-0">
                <strong className="font-alexandria text-[13.5px] min-[801px]:text-[15px] font-extrabold leading-[1.4] text-[#0D1230] group-hover:text-[var(--brand-primary)] transition-colors line-clamp-2 overflow-hidden">
                  {store.name}
                </strong>

                {store.storeType === 'restaurant' && (
                  <RestaurantStatusBadge store={store} showHours={false} size="sm" />
                )}

                {/* Card Footer */}
                <div className="flex items-center justify-between gap-2 pt-2.5 mt-auto border-t border-[var(--brand-border-subtle)] text-[11px] sm:text-xs">
                  <span className="inline-flex items-center gap-1 text-[var(--brand-muted)] truncate min-w-0">
                    <IconMapPin size={12} className="shrink-0 text-[var(--brand-secondary)]" aria-hidden="true" />
                    <span className="truncate">{store.city || SITE_BRAND.defaultRegionLabel}</span>
                  </span>
                  <span className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--brand-bg)] group-hover:bg-[#0D1230] text-[#0D1230] group-hover:text-white text-[10.5px] font-extrabold transition-colors">
                    <span>تصفّح</span>
                    <IconChevronLeft size={12} aria-hidden="true" />
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}

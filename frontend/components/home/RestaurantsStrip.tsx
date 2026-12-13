'use client';

import React from 'react';
import Link from 'next/link';
import { UtensilsCrossed } from 'lucide-react';
import {
  IconChevronLeft,
  IconMapPin,
  IconPackage,
} from '@/components/ui/icons';
import { SITE_BRAND } from '@/config/siteConfig';
import type { CatalogStore } from '@/features/catalog/catalog.service';
import { RestaurantStatusBadge } from '@/components/store/RestaurantStatusBadge';

interface RestaurantsStripProps {
  restaurants?: CatalogStore[];
  isLoading?: boolean;
}

export function RestaurantsStrip({
  restaurants = [],
  isLoading = false,
}: RestaurantsStripProps) {
  if (!isLoading && restaurants.length === 0) {
    return null;
  }

  const displayRestaurants = restaurants.slice(0, 4);

  return (
    <section
      id="restaurants"
      className="max-w-[var(--container-max)] mx-auto px-3.5 sm:px-5 min-[801px]:px-8 py-4 w-full font-almarai"
      aria-labelledby="restaurants-head"
    >
      <div className="flex items-center justify-between gap-3 mb-3.5">
        <div className="flex items-center gap-2">
          <span className="w-7 h-7 rounded-full bg-amber-200/80 text-amber-900 inline-flex items-center justify-center">
            <UtensilsCrossed className="w-4 h-4" />
          </span>
          <h2
            id="restaurants-head"
            className="font-alexandria text-[18px] min-[801px]:text-[20px] font-bold text-[var(--brand-dark)] leading-[1.5] m-0"
          >
            مطاعم الوسطى
          </h2>
        </div>

        <Link
          href="/explore?tab=stores&type=restaurant"
          className="inline-flex items-center gap-1 min-h-[44px] text-[13px] font-bold text-[var(--brand-primary-hover)] hover:underline underline-offset-4 whitespace-nowrap no-underline"
        >
          <span>جميع المطاعم</span>
          <IconChevronLeft size={16} aria-hidden="true" />
        </Link>
      </div>

      {isLoading && restaurants.length === 0 ? (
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
      ) : (
        <div className="grid grid-cols-1 min-[520px]:grid-cols-2 min-[801px]:grid-cols-4 gap-3 min-[801px]:gap-5">
          {displayRestaurants.map((store) => (
            <Link
              key={store.id}
              href={`/store/${store.id}`}
              className="group flex flex-col items-stretch min-w-0 overflow-hidden border border-[#E7D8C3] hover:border-[var(--brand-primary)] rounded-[var(--radius-card)] bg-[var(--brand-surface)] shadow-[var(--shadow-subtle)] hover:shadow-[var(--shadow-hover)] hover:-translate-y-0.5 transition-all duration-200 no-underline text-[var(--brand-dark)]"
            >
              <div className="relative aspect-video bg-amber-100/70 overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  className="block w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                  src={(store.image && store.image.trim()) || '/images/meals/shawarma.jpg'}
                  alt={store.name}
                  loading="lazy"
                />
              </div>

              <div className="p-3 min-[801px]:p-3.5 flex-1 flex flex-col gap-2 min-w-0">
                <strong className="text-[13.5px] min-[801px]:text-[15px] font-extrabold leading-[1.4] text-[var(--brand-dark)] group-hover:text-[var(--brand-primary-hover)] transition-colors line-clamp-1">
                  {store.name}
                </strong>

                <RestaurantStatusBadge store={store} showTypeTag={false} size="sm" />

                <div className="flex items-center justify-between gap-2 pt-2 mt-auto border-t border-[var(--brand-border-subtle)] text-[11.5px] text-[var(--brand-muted)]">
                  <span className="inline-flex items-center gap-1 truncate">
                    <IconMapPin size={12} className="shrink-0 text-[var(--brand-primary)]" aria-hidden="true" />
                    <span className="truncate">{store.city || SITE_BRAND.defaultRegionLabel}</span>
                  </span>
                  <span className="inline-flex items-center gap-1 font-semibold shrink-0">
                    <IconPackage size={12} className="shrink-0 text-[var(--brand-primary)]" aria-hidden="true" />
                    <span>{store.productsCount ? `${store.productsCount} وجبة` : 'القائمة'}</span>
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

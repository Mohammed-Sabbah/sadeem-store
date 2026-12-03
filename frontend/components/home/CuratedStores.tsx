'use client';

import React from 'react';
import Link from 'next/link';
import {
  IconChevronLeft,
  IconMapPin,
  IconPackage,
  IconStar,
} from '@/components/ui/icons';
import { SITE_BRAND } from '@/config/siteConfig';
import type { CatalogStore } from '@/features/catalog/catalog.service';

interface CuratedStoresProps {
  stores?: CatalogStore[];
  isLoading?: boolean;
}

const FALLBACK_STORES: CatalogStore[] = [
  {
    id: 'nuseirat-press',
    name: 'معاصر النصيرات الحديثة',
    city: 'النصيرات',
    address: 'النصيرات — شارع السوق',
    desc: 'مؤونة ريفية وزيت زيتون رومي معمر',
    description: 'مؤونة ريفية وزيت زيتون رومي معمر في خوابي فخار',
    image: '/canaan_store_olive_1788865126935.jpg',
    verified: true,
    rating: 5.0,
    ordersCount: 64,
  } as CatalogStore,
  {
    id: 'oasis-energy',
    name: 'واحة الطاقة والبدائل',
    city: 'دير البلح',
    address: 'دير البلح — شارع النخيل',
    desc: 'راوترات ومحطات طاقة ليثيوم',
    description: 'راوترات 4G متنقلة ومحطات طاقة ليثيوم وبطاريات',
    image: '/canaan_store_energy_1788865153153.jpg',
    verified: true,
    rating: 4.9,
    ordersCount: 82,
  } as CatalogStore,
  {
    id: 'canaan-pottery',
    name: 'خزفيات وحرف سَدِيم التراثية',
    city: 'المغازي',
    address: 'المغازي — حارة الحرفيين',
    desc: 'خزفيات وأوانٍ فخارية وحجرية تراثية',
    description: 'خزفيات وأوانٍ فخارية وحجرية تراثية أصيلة',
    image: '/canaan_store_pottery_1788865183231.jpg',
    verified: true,
    rating: 4.8,
    ordersCount: 44,
  } as CatalogStore,
];

export function CuratedStores({ stores = [], isLoading = false }: CuratedStoresProps) {
  const displayStores = stores.length > 0 ? stores.slice(0, 4) : FALLBACK_STORES;

  return (
    <section
      id="stores"
      className="max-w-[var(--container-max)] mx-auto px-3.5 sm:px-5 min-[801px]:px-8 py-6 w-full font-almarai"
      aria-labelledby="stores-head"
    >
      <div className="flex items-center justify-between gap-3 mb-3.5">
        <h2
          id="stores-head"
          className="font-alexandria text-[18px] min-[801px]:text-[20px] font-bold text-[var(--brand-dark)] leading-[1.5] m-0"
        >
          من متاجر الوسطى
        </h2>
        <Link
          href="/explore?tab=stores"
          className="inline-flex items-center gap-1 min-h-[44px] text-[13px] font-bold text-[var(--brand-primary-hover)] hover:underline underline-offset-4 whitespace-nowrap no-underline"
        >
          <span>جميع المتاجر</span>
          <IconChevronLeft size={16} aria-hidden="true" />
        </Link>
      </div>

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
      ) : (
        <div className="grid grid-cols-2 min-[801px]:grid-cols-4 gap-3 min-[801px]:gap-5">
          {displayStores.map((store) => (
            <Link
              key={store.id}
              href={`/store/${store.id}`}
              className="group flex flex-col items-stretch min-w-0 overflow-hidden border border-[var(--brand-border)] hover:border-[var(--brand-primary)] rounded-[var(--radius-card)] bg-[var(--brand-surface)] shadow-[var(--shadow-subtle)] hover:shadow-[var(--shadow-hover)] hover:-translate-y-0.5 transition-all duration-200 no-underline text-[var(--brand-dark)]"
            >
              {/* 16:9 Cover */}
              <div className="relative aspect-video bg-[var(--brand-primary-soft)] overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  className="block w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                  src={(store.image && store.image.trim()) || '/canaan_store_fashion_cover.jpg'}
                  alt={store.name}
                  loading="lazy"
                />
              </div>

              {/* Store Info */}
              <div className="p-3 min-[801px]:p-3.5 flex-1 flex flex-col gap-1.5 min-w-0">
                <strong className="text-[13.5px] min-[801px]:text-[15px] font-extrabold leading-[1.45] text-[var(--brand-dark)] group-hover:text-[var(--brand-primary-hover)] transition-colors line-clamp-2 overflow-hidden">
                  {store.name}
                </strong>

                <div className="flex items-center flex-wrap gap-x-2.5 gap-y-1 mt-auto pt-1 text-xs text-[var(--brand-muted)]">
                  <span className="inline-flex items-center gap-1 min-w-0 truncate">
                    <IconMapPin size={13} className="shrink-0 text-[var(--brand-primary)]" aria-hidden="true" />
                    <span className="truncate">{store.city || SITE_BRAND.defaultRegionLabel}</span>
                  </span>

                  {typeof store.rating === 'number' && store.rating > 0 && (
                    <span className="inline-flex items-center gap-1 whitespace-nowrap">
                      <IconStar size={12} className="text-[var(--brand-primary)] shrink-0" aria-hidden="true" />
                      <bdi className="font-extrabold text-[var(--brand-dark)] tabular-nums">
                        {store.rating.toFixed(1)}
                      </bdi>
                    </span>
                  )}
                </div>

                {/* Card Footer */}
                <div className="flex items-center justify-between gap-2 pt-2 mt-1 border-t border-[var(--brand-border-subtle)]">
                  <span className="inline-flex items-center gap-1 text-[11px] min-[801px]:text-xs text-[var(--brand-muted)] font-semibold truncate">
                    <IconPackage size={13} className="shrink-0 text-[var(--brand-primary)]" aria-hidden="true" />
                    <span className="truncate">
                      {typeof store.productsCount === 'number' && store.productsCount > 0
                        ? `${store.productsCount} منتج`
                        : 'تصفح المتجر'}
                    </span>
                  </span>
                  <span
                    className="grid place-items-center text-[var(--brand-primary-hover)] group-hover:-translate-x-0.5 transition-transform shrink-0"
                    aria-hidden="true"
                  >
                    <IconChevronLeft size={16} />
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

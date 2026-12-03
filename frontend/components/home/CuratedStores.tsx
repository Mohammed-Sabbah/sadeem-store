'use client';

import React from 'react';
import Link from 'next/link';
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
    deliveryBadge: 'طرد موحد 8 ₪',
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
    deliveryBadge: 'طرد موحد 8 ₪',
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
    deliveryBadge: 'طرد موحد 8 ₪',
  } as CatalogStore,
];

export function CuratedStores({ stores = [], isLoading = false }: CuratedStoresProps) {
  const displayStores = stores.length > 0 ? stores.slice(0, 4) : FALLBACK_STORES;

  return (
    <section
      id="stores"
      className="max-w-[var(--container-max)] mx-auto px-4 min-[801px]:px-8 py-6 w-full font-almarai"
      aria-labelledby="stores-head"
    >
      <div className="flex items-center justify-between gap-3 mb-3.5">
        <h2
          id="stores-head"
          className="font-alexandria text-[18px] min-[801px]:text-[20px] font-bold text-brand-dark leading-[1.6] m-0"
        >
          من متاجر الوسطى
        </h2>
        <Link
          href="/explore"
          className="inline-flex items-center gap-1 min-h-[44px] text-[13px] font-bold text-brand-primary hover:underline underline-offset-4 whitespace-nowrap no-underline"
        >
          <span>جميع المتاجر</span>
          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M19 12H5m7-7-7 7 7 7" />
          </svg>
        </Link>
      </div>

      {isLoading && stores.length === 0 ? (
        <div className="grid grid-cols-2 min-[801px]:grid-cols-3 min-[1101px]:grid-cols-4 gap-3 min-[801px]:gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="rounded-[12px] border border-brand-border bg-white overflow-hidden animate-pulse"
              aria-hidden="true"
            >
              <div className="aspect-video bg-[#E9ECF2]" />
              <div className="p-3 space-y-2">
                <div className="h-4 w-3/4 bg-[#E9ECF2] rounded" />
                <div className="h-3 w-1/2 bg-[#E9ECF2] rounded" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 min-[801px]:grid-cols-3 min-[1101px]:grid-cols-4 gap-3 min-[801px]:gap-4">
          {displayStores.map((store) => (
            <Link
              key={store.id}
              href={`/store/${store.id}`}
              className="group flex flex-col items-stretch min-w-0 overflow-hidden border border-brand-border hover:border-brand-primary rounded-[12px] bg-white hover:bg-brand-primary-soft transition-colors no-underline text-brand-dark"
            >
              {/* 16:9 Cover (STORE-17) */}
              <div className="relative aspect-video bg-brand-primary-soft overflow-hidden">
                <img
                  className="block w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  src={(store.image && store.image.trim()) || '/canaan_store_fashion_cover.jpg'}
                  alt={store.name}
                  loading="lazy"
                />
              </div>

              {/* Store Info (STORE-15) */}
              <div className="p-2.5 min-[801px]:p-3 flex-1 flex flex-col gap-1 min-w-0">
                <strong className="text-[14px] min-[801px]:text-[15px] font-extrabold leading-[1.5] text-brand-dark line-clamp-2 overflow-hidden">
                  {store.name}
                </strong>

                <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5 mt-auto pt-1 text-[11px] min-[801px]:text-[12px] text-brand-muted">
                  <span className="inline-flex items-center gap-1 min-w-0 truncate">
                    <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 0 1 14 0Z" />
                      <circle cx="12" cy="10" r="2" />
                    </svg>
                    <span className="truncate">{store.city || 'المحافظة الوسطى'}</span>
                  </span>

                  {typeof store.rating === 'number' && store.rating > 0 && (
                    <span className="inline-flex items-center gap-1 whitespace-nowrap">
                      <span className="text-brand-primary-hover" aria-hidden="true">★</span>
                      <bdi className="font-extrabold text-brand-dark">{store.rating.toFixed(1)}</bdi>
                    </span>
                  )}
                </div>

                {/* Card Footer */}
                <div className="flex items-center justify-between gap-2 pt-2 mt-1.5 border-t border-brand-border">
                  <span className="text-[11px] min-[801px]:text-[12px] text-brand-muted font-medium truncate">
                    {store.deliveryBadge || 'طرد موحد 8 ₪'}
                  </span>
                  <span className="grid place-items-center text-brand-primary-hover shrink-0" aria-hidden="true">
                    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M19 12H5m7-7-7 7 7 7" />
                    </svg>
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

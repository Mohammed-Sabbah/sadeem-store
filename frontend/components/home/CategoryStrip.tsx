'use client';

import React from 'react';
import Link from 'next/link';
import type { ApiCategory } from '@/features/catalog/catalog.service';

interface CategoryStripProps {
  categories?: ApiCategory[];
  selectedCategoryId?: string | null;
  onSelect?: (categoryId: string | null) => void;
}

function getCategoryIcon(title: string, slug?: string) {
  const text = `${title} ${slug || ''}`.toLowerCase();

  if (text.includes('طاقة') || text.includes('شمس') || text.includes('بطار') || text.includes('solar') || text.includes('energy')) {
    return (
      <svg className="w-6 h-6 min-[801px]:w-7 min-[801px]:h-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="m13 2-9 12h7l-1 8L20 9h-8l1-7Z" />
      </svg>
    );
  }

  if (text.includes('مؤونة') || text.includes('زيت') || text.includes('غذاء') || text.includes('طعام') || text.includes('بلدي') || text.includes('food')) {
    return (
      <svg className="w-6 h-6 min-[801px]:w-7 min-[801px]:h-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M9 3h6M10 3v5c-3 2-4 4-4 7a6 6 0 0 0 12 0c0-3-1-5-4-7V3M7 12h10" />
      </svg>
    );
  }

  if (text.includes('راوتر') || text.includes('شبك') || text.includes('نت') || text.includes('انترنت') || text.includes('network') || text.includes('wifi')) {
    return (
      <svg className="w-6 h-6 min-[801px]:w-7 min-[801px]:h-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M5 12.55a11 11 0 0 1 14.08 0" />
        <path d="M1.42 9a16 16 0 0 1 21.16 0" />
        <path d="M8.53 16.11a6 6 0 0 1 6.95 0" />
        <line x1="12" y1="20" x2="12.01" y2="20" />
      </svg>
    );
  }

  if (text.includes('منزل') || text.includes('تجهيز') || text.includes('بيت') || text.includes('home')) {
    return (
      <svg className="w-6 h-6 min-[801px]:w-7 min-[801px]:h-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="m3 10 9-7 9 7M5 9v12h5v-7h4v7h5V9" />
      </svg>
    );
  }

  if (text.includes('عناية') || text.includes('نظافة') || text.includes('تجميل') || text.includes('عطر') || text.includes('care') || text.includes('beauty')) {
    return (
      <svg className="w-6 h-6 min-[801px]:w-7 min-[801px]:h-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3 21v-4a4 4 0 1 1 4 4h-4" />
        <path d="M21 3a16 16 0 0 0-12.8 10.2" />
        <path d="M21 3a16 16 0 0 1-10.2 12.8" />
        <path d="M10.6 9a9 9 0 0 1 4.4 4.4" />
      </svg>
    );
  }

  if (text.includes('أزياء') || text.includes('ملابس') || text.includes('قماش') || text.includes('fashion') || text.includes('clothes')) {
    return (
      <svg className="w-6 h-6 min-[801px]:w-7 min-[801px]:h-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M15 4l6 2v5h-3v8a1 1 0 0 1-1 1h-10a1 1 0 0 1-1-1v-8h-3v-5l6-2a3 3 0 0 0 6 0" />
      </svg>
    );
  }

  if (text.includes('حرف') || text.includes('فخار') || text.includes('يدوي') || text.includes('craft') || text.includes('إكسسوار') || text.includes('اكسسوار')) {
    return (
      <svg className="w-6 h-6 min-[801px]:w-7 min-[801px]:h-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M6 5h12l3 5l-8.5 9.5a.7 .7 0 0 1-1 0l-8.5-9.5l3-5" />
        <path d="M10 12l-2-2.2l.6-1" />
      </svg>
    );
  }

  // Fallback: Tabler grid icon
  return (
    <svg className="w-6 h-6 min-[801px]:w-7 min-[801px]:h-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1l0-4" />
      <path d="M14 5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1l0-4" />
      <path d="M4 15a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1l0-4" />
      <path d="M14 15a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1l0-4" />
    </svg>
  );
}

const DEFAULT_CATEGORIES = [
  { _id: 'cat_energy', title: 'طاقة وبدائل', slug: 'energy' },
  { _id: 'cat_food', title: 'مؤونة بلدية', slug: 'food' },
  { _id: 'cat_network', title: 'راوترات وشبكات', slug: 'network' },
  { _id: 'cat_home', title: 'تجهيز منزلي', slug: 'home' },
  { _id: 'cat_care', title: 'عناية ونظافة', slug: 'care' },
  { _id: 'cat_crafts', title: 'حرف وفخار', slug: 'crafts' },
  { _id: 'cat_fashion', title: 'أزياء ومستلزمات', slug: 'fashion' },
];

export function CategoryStrip({
  categories = [],
  selectedCategoryId = null,
  onSelect,
}: CategoryStripProps) {
  const displayCategories = categories.length > 0 ? categories : DEFAULT_CATEGORIES;

  return (
    <section
      className="max-w-[var(--container-max)] mx-auto px-4 min-[801px]:px-8 pt-2 min-[801px]:pt-4 w-full font-almarai"
      aria-labelledby="cat-head"
    >
      <div className="flex items-center justify-between gap-3 mb-3.5">
        <h2
          id="cat-head"
          className="font-alexandria text-[18px] min-[801px]:text-[20px] font-bold text-brand-dark leading-[1.6] m-0"
        >
          تصفّح حسب احتياجك
        </h2>
        <Link
          href="/explore"
          className="inline-flex items-center gap-1 min-h-[44px] text-[13px] font-bold text-brand-primary-hover hover:underline underline-offset-4 whitespace-nowrap no-underline"
        >
          <span>جميع الأقسام</span>
          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M19 12H5m7-7-7 7 7 7" />
          </svg>
        </Link>
      </div>

      {/* Horizontal swipe on <=800px, clean responsive grid on >=801px (CAT-02) */}
      <div className="flex min-[801px]:grid min-[801px]:grid-cols-6 min-[1100px]:grid-cols-8 gap-1.5 min-[801px]:gap-x-4 min-[801px]:gap-y-4 overflow-x-auto min-[801px]:overflow-visible scrollbar-none pb-1 snap-x snap-proximity">
        {onSelect && (
          <button
            type="button"
            onClick={() => onSelect(null)}
            aria-pressed={selectedCategoryId === null}
            className="flex flex-col items-center gap-1.5 min-w-[76px] w-[22vw] max-w-[88px] min-[801px]:w-auto min-[801px]:max-w-none min-h-[92px] min-[1100px]:min-h-[100px] shrink-0 snap-start text-center bg-transparent border-0 p-0 cursor-pointer group"
          >
            <span
              className={`grid place-items-center w-[56px] h-[56px] min-[1100px]:w-[64px] min-[1100px]:h-[64px] rounded-[14px] transition-colors ${
                selectedCategoryId === null
                  ? 'bg-brand-primary text-white'
                  : 'bg-brand-primary-soft text-brand-primary-hover group-hover:bg-[#E6DFFF]'
              }`}
            >
              <svg className="w-6 h-6 min-[801px]:w-7 min-[801px]:h-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M4 5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1l0-4" />
                <path d="M14 5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1l0-4" />
                <path d="M4 15a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1l0-4" />
                <path d="M14 15a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1l0-4" />
              </svg>
            </span>
            <span
              className={`max-w-full px-0.5 text-[12px] min-[801px]:text-[13px] leading-[1.5] truncate min-[801px]:whitespace-normal ${
                selectedCategoryId === null
                  ? 'font-extrabold text-brand-primary-hover'
                  : 'font-bold text-brand-dark group-hover:underline underline-offset-4'
              }`}
            >
              الكل
            </span>
          </button>
        )}

        {displayCategories.map((cat) => {
          const isSelected = selectedCategoryId === cat._id;
          const inner = (
            <>
              <span
                className={`grid place-items-center w-[56px] h-[56px] min-[1100px]:w-[64px] min-[1100px]:h-[64px] rounded-[14px] transition-colors ${
                  isSelected
                    ? 'bg-brand-primary text-white'
                    : 'bg-brand-primary-soft text-brand-primary-hover group-hover:bg-[#E6DFFF]'
                }`}
              >
                {getCategoryIcon(cat.title, cat.slug)}
              </span>
              <span
                className={`max-w-full px-0.5 text-[12px] min-[801px]:text-[13px] leading-[1.5] truncate min-[801px]:whitespace-normal ${
                  isSelected
                    ? 'font-extrabold text-brand-primary-hover'
                    : 'font-bold text-brand-dark group-hover:underline underline-offset-4'
                }`}
              >
                {cat.title}
              </span>
            </>
          );

          if (onSelect) {
            return (
              <button
                key={cat._id}
                type="button"
                onClick={() => onSelect(isSelected ? null : cat._id)}
                aria-pressed={isSelected}
                title={cat.title}
                className="flex flex-col items-center gap-1.5 min-w-[76px] w-[22vw] max-w-[88px] min-[801px]:w-auto min-[801px]:max-w-none min-h-[92px] min-[1100px]:min-h-[100px] shrink-0 snap-start text-center bg-transparent border-0 p-0 cursor-pointer group"
              >
                {inner}
              </button>
            );
          }

          return (
            <Link
              key={cat._id}
              href={`/explore?category=${encodeURIComponent(cat._id)}`}
              title={cat.title}
              className="flex flex-col items-center gap-1.5 min-w-[76px] w-[22vw] max-w-[88px] min-[801px]:w-auto min-[801px]:max-w-none min-h-[92px] min-[1100px]:min-h-[100px] shrink-0 snap-start text-center no-underline group"
            >
              {inner}
            </Link>
          );
        })}
      </div>
    </section>
  );
}

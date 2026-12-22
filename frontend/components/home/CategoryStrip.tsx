'use client';

import React from 'react';
import { CategoryImage } from '@/components/ui/CategoryImage';
import Link from 'next/link';
import { SectionHeader } from '@/components/home/SectionHeader';
import type { ApiCategory } from '@/features/catalog/catalog.service';

interface CategoryStripProps {
  categories?: ApiCategory[];
  isLoading?: boolean;
  selectedCategoryId?: string | null;
  onSelect?: (categoryId: string | null) => void;
  showHeader?: boolean;
}

export function CategoryStrip({
  categories = [],
  isLoading = false,
  selectedCategoryId = null,
  onSelect,
  showHeader = false,
}: CategoryStripProps) {
  if (!isLoading && categories.length === 0) {
    return null;
  }

  return (
    <section
      id="categories"
      className="w-[91%] max-w-[var(--container-max)] mx-auto"
      aria-label="تصفّح حسب التصنيف"
    >
      {showHeader && (
        <SectionHeader
          id="cat-head"
          title="تصفّح حسب التصنيف"
          href="/explore"
          linkLabel="عرض الكل"
        />
      )}

      {isLoading && categories.length === 0 ? (
        <div className="flex gap-2.5 overflow-hidden py-1">
          {[1, 2, 3, 4, 5, 6, 7].map((n) => (
            <div key={n} className="w-[78px] min-[801px]:w-[98px] shrink-0 flex flex-col items-center gap-2 animate-pulse" aria-hidden="true">
              <div className="w-[70px] h-[70px] min-[801px]:w-[84px] min-[801px]:h-[84px] rounded-[18px] bg-[#EEECFB]" />
              <div className="h-3 w-14 rounded bg-[#EEECFB]" />
            </div>
          ))}
        </div>
      ) : (
        <div className="flex gap-2.5 min-[801px]:gap-3 overflow-x-auto scrollbar-none pb-1 snap-x snap-proximity">
          {onSelect && (
            <button
              type="button"
              onClick={() => onSelect(null)}
              aria-pressed={selectedCategoryId === null}
              className="w-[78px] min-[801px]:w-[98px] shrink-0 snap-start flex flex-col items-center gap-2 text-center bg-transparent border-0 p-0 cursor-pointer group"
            >
              <span
                className={`w-[70px] h-[70px] min-[801px]:w-[84px] min-[801px]:h-[84px] rounded-[18px] overflow-hidden bg-[#EEECFB] p-2.5 flex items-center justify-center transition-all ${
                  selectedCategoryId === null
                    ? 'border border-[var(--brand-primary)] ring-2 ring-[var(--brand-primary)]/20'
                    : 'border border-[#E6E2F8] group-hover:border-[var(--brand-primary)]'
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/logo/mark-light.png"
                  alt="كل الأقسام"
                  className="w-full h-full object-contain transition-transform duration-300 group-hover:scale-105"
                />
              </span>
              <b
                className={`text-[11px] min-[801px]:text-[13px] leading-[1.55] font-medium whitespace-normal text-center ${
                  selectedCategoryId === null ? 'text-[var(--brand-primary)] font-bold' : 'text-[#151731]'
                }`}
              >
                الكل
              </b>
            </button>
          )}

          {categories.map((cat) => {
            const isSelected = selectedCategoryId === cat._id;

            const inner = (
              <>
                <span
                  className={`w-[70px] h-[70px] min-[801px]:w-[84px] min-[801px]:h-[84px] rounded-[18px] overflow-hidden bg-[#EEECFB] text-[#6B59D6] flex items-center justify-center transition-all ${
                    isSelected
                      ? 'border border-[var(--brand-primary)] ring-2 ring-[var(--brand-primary)]/20'
                      : 'border border-[#E6E2F8] group-hover:border-[var(--brand-primary)]'
                  }`}
                >
                  <CategoryImage src={cat.image} alt={cat.title} />
                </span>
                <b
                  className={`text-[11px] min-[801px]:text-[13px] leading-[1.55] font-medium whitespace-normal text-center line-clamp-2 ${
                    isSelected ? 'text-[var(--brand-primary)] font-bold' : 'text-[#151731]'
                  }`}
                >
                  {cat.title}
                </b>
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
                  className="w-[78px] min-[801px]:w-[98px] shrink-0 snap-start flex flex-col items-center gap-2 text-center bg-transparent border-0 p-0 cursor-pointer group"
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
                className="w-[78px] min-[801px]:w-[98px] shrink-0 snap-start flex flex-col items-center gap-2 text-center no-underline group"
              >
                {inner}
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}

'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { IconShoppingBag } from '@/components/ui/icons';
import { SectionHeader } from '@/components/home/SectionHeader';
import type { ApiCategory } from '@/features/catalog/catalog.service';

interface CategoryStripProps {
  categories?: ApiCategory[];
  isLoading?: boolean;
  selectedCategoryId?: string | null;
  onSelect?: (categoryId: string | null) => void;
  tone?: 'light' | 'dark';
}

const DEFAULT_CATEGORY_FALLBACK_IMAGE = '/images/carousel/medium-photo.png';

export function resolveCategoryImage(title: string, slug?: string, explicitImage?: string): string {
  if (explicitImage && explicitImage.trim()) {
    return explicitImage.trim();
  }

  const text = `${title} ${slug || ''}`.toLowerCase();

  if (text.includes('طاقة') || text.includes('شمس') || text.includes('بطار') || text.includes('solar') || text.includes('energy')) {
    return '/images/seed/power-station.png';
  }
  if (text.includes('شاحن') || text.includes('الكترون') || text.includes('إلكترون') || text.includes('تقن') || text.includes('باور')) {
    return '/images/seed/powerbank.webp';
  }
  if (
    text.includes('وجبات') ||
    text.includes('مطاعم') ||
    text.includes('مطعم') ||
    text.includes('سريع') ||
    text.includes('restaurant') ||
    text.includes('meal')
  ) {
    return '/images/meals/shawarma.jpg';
  }
  if (text.includes('مؤونة') || text.includes('زيت') || text.includes('غذاء') || text.includes('طعام') || text.includes('بلدي') || text.includes('تمور') || text.includes('food')) {
    return '/images/seed/olive-oil.png';
  }
  if (text.includes('راوتر') || text.includes('شبك') || text.includes('نت') || text.includes('انترنت') || text.includes('network') || text.includes('wifi')) {
    return '/canaan_router_4g_1788788459540.jpg';
  }
  if (text.includes('منزل') || text.includes('تجهيز') || text.includes('بيت') || text.includes('إنارة') || text.includes('home')) {
    return '/images/seed/lantern.webp';
  }
  if (text.includes('عناية') || text.includes('نظافة') || text.includes('تجميل') || text.includes('عطر') || text.includes('زعتر') || text.includes('care') || text.includes('beauty')) {
    return '/canaan_zaatar_heritage_1788788500386.jpg';
  }
  if (text.includes('حرف') || text.includes('فخار') || text.includes('يدوي') || text.includes('خزف') || text.includes('أواني') || text.includes('craft')) {
    return '/images/seed/platter.webp';
  }
  if (text.includes('أزياء') || text.includes('ملابس') || text.includes('قماش') || text.includes('fashion') || text.includes('clothes')) {
    return '/images/seed/hoodie-olive.png';
  }

  return DEFAULT_CATEGORY_FALLBACK_IMAGE;
}

export function CategoryStrip({
  categories = [],
  isLoading = false,
  selectedCategoryId = null,
  onSelect,
  tone = 'light',
}: CategoryStripProps) {
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const isDark = tone === 'dark';

  if (!isLoading && categories.length === 0) {
    return null;
  }

  return (
    <section
      className="max-w-[var(--container-max)] mx-auto px-3.5 sm:px-5 min-[801px]:px-8 w-full font-almarai"
      aria-labelledby="cat-head"
    >
      <SectionHeader
        id="cat-head"
        title="تصفّح حسب التصنيف"
        subtitle="اختر القسم للوصول السريع للمنتجات"
        href="/explore"
        linkLabel="جميع الأقسام"
        tone={tone}
        accentClass={
          isDark
            ? 'bg-white/15 text-white border-white/25'
            : 'bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] border-[var(--brand-primary-border)]'
        }
        icon={<IconShoppingBag size={18} />}
      />

      {isLoading && categories.length === 0 ? (
        <div className="flex min-[801px]:grid min-[801px]:grid-cols-7 gap-3.5 min-[801px]:gap-5 overflow-hidden py-2">
          {[1, 2, 3, 4, 5, 6, 7].map((n) => (
            <div key={n} className="flex flex-col items-center gap-2 min-w-[96px] animate-pulse" aria-hidden="true">
              <div className="w-[82px] h-[82px] sm:w-[92px] sm:h-[92px] min-[1100px]:w-[104px] min-[1100px]:h-[104px] rounded-[22px] bg-[var(--brand-surface-alt)]" />
              <div className="h-3.5 w-16 rounded bg-[var(--brand-surface-alt)]" />
            </div>
          ))}
        </div>
      ) : (
        <div className="flex min-[801px]:grid min-[801px]:grid-cols-[repeat(auto-fit,minmax(122px,1fr))] gap-3 min-[801px]:gap-4 overflow-x-auto min-[801px]:overflow-visible scrollbar-none py-2 px-1 snap-x snap-proximity">
          {onSelect && (
            <button
              type="button"
              onClick={() => onSelect(null)}
              aria-pressed={selectedCategoryId === null}
              className="flex flex-col items-center gap-2 min-w-[96px] w-[26vw] max-w-[110px] min-[801px]:w-auto min-[801px]:max-w-none shrink-0 snap-start text-center bg-transparent border-0 p-1 cursor-pointer group"
            >
              <span
                className={`relative w-[82px] h-[82px] sm:w-[92px] sm:h-[92px] min-[1100px]:w-[104px] min-[1100px]:h-[104px] rounded-[22px] overflow-hidden bg-white transition-all duration-200 shadow-[var(--shadow-subtle)] p-2 flex items-center justify-center ${
                  selectedCategoryId === null
                    ? 'ring-2 ring-[var(--brand-primary)] ring-offset-2 ring-offset-[var(--brand-bg)] border border-[var(--brand-primary)]'
                    : 'border border-[var(--brand-border)] group-hover:border-[var(--brand-primary)] group-hover:-translate-y-0.5'
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/logo/mark-light.png"
                  alt="كل الأقسام"
                  className="w-full h-full object-contain transition-transform duration-300 group-hover:scale-105"
                />
              </span>
              <span
                className={`max-w-full px-0.5 text-[12.5px] min-[801px]:text-[14px] leading-[1.45] truncate min-[801px]:whitespace-normal ${
                  selectedCategoryId === null
                    ? isDark
                      ? 'font-extrabold text-[#7FE8DC]'
                      : 'font-extrabold text-[var(--brand-primary)]'
                    : isDark
                    ? 'font-bold text-white group-hover:text-[#9CECE3]'
                    : 'font-bold text-[var(--brand-dark)] group-hover:text-[var(--brand-primary)]'
                }`}
              >
                الكل
              </span>
            </button>
          )}

          {categories.map((cat) => {
            const isSelected = selectedCategoryId === cat._id;
            const imgSrc = failedImages[cat._id]
              ? DEFAULT_CATEGORY_FALLBACK_IMAGE
              : resolveCategoryImage(cat.title, cat.slug, cat.image);

            const inner = (
              <>
                <span
                  className={`relative block w-[82px] h-[82px] sm:w-[92px] sm:h-[92px] min-[1100px]:w-[104px] min-[1100px]:h-[104px] rounded-[22px] overflow-hidden bg-white transition-all duration-200 shadow-[var(--shadow-subtle)] ${
                    isSelected
                      ? 'ring-2 ring-[var(--brand-primary)] ring-offset-2 ring-offset-[var(--brand-bg)] border border-[var(--brand-primary)]'
                      : 'border border-[var(--brand-border)] group-hover:border-[var(--brand-primary)] group-hover:-translate-y-0.5'
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={imgSrc}
                    alt={cat.title}
                    loading="lazy"
                    onError={() =>
                      setFailedImages((prev) => ({ ...prev, [cat._id]: true }))
                    }
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                </span>
                <span
                  className={`max-w-full px-0.5 text-[12.5px] min-[801px]:text-[14px] leading-[1.45] truncate min-[801px]:whitespace-normal ${
                    isSelected
                      ? isDark
                        ? 'font-extrabold text-[#7FE8DC]'
                        : 'font-extrabold text-[var(--brand-primary)]'
                      : isDark
                      ? 'font-bold text-white group-hover:text-[#9CECE3]'
                      : 'font-bold text-[var(--brand-dark)] group-hover:text-[var(--brand-primary)]'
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
                  className="flex flex-col items-center gap-2 min-w-[96px] w-[26vw] max-w-[110px] min-[801px]:w-auto min-[801px]:max-w-none shrink-0 snap-start text-center bg-transparent border-0 p-1 cursor-pointer group"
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
                className="flex flex-col items-center gap-2 min-w-[96px] w-[26vw] max-w-[110px] min-[801px]:w-auto min-[801px]:max-w-none shrink-0 snap-start text-center no-underline group p-1"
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

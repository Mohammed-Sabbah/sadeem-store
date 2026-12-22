'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import { IconChevronLeft } from '@/components/ui/icons';
import type { CatalogProduct } from '@/features/catalog/catalog.service';

interface PromoHighlightBannerProps {
  products?: CatalogProduct[];
}

export function PromoHighlightBanner({ products = [] }: PromoHighlightBannerProps) {
  const { discountedCount, maxDiscount } = useMemo(() => {
    let count = 0;
    let best = 0;
    for (const p of products) {
      if (p.inStock && p.originalPrice && p.originalPrice > p.price && p.price > 0) {
        count += 1;
        const pct = Math.round(((p.originalPrice - p.price) / p.originalPrice) * 100);
        if (pct > best) best = pct;
      }
    }
    return { discountedCount: count, maxDiscount: best };
  }, [products]);

  const hasDeals = discountedCount > 0 && maxDiscount >= 5;

  return (
    <section
      className="w-[91%] max-w-[var(--container-max)] mx-auto mt-[46px]"
      aria-label={hasDeals ? 'عروض اليوم' : 'تشكيلة سَدِيم المختارة'}
    >
      <Link
        href={hasDeals ? '/explore?deals=1' : '/explore'}
        className="group w-full h-[74px] min-[801px]:h-[85px] px-4 min-[801px]:px-7 rounded-[17px] [background:var(--sd-amber-gradient)] text-[#442205] flex items-center gap-3.5 min-[801px]:gap-[19px] overflow-hidden no-underline transition-transform duration-200 hover:-translate-y-0.5"
      >
        {/* V6 Tilted Orange % Ticket SVG */}
        <svg
          className="w-[56px] min-[366px]:w-[65px] h-[63px] min-[801px]:w-[80px] min-[801px]:h-[72px] shrink-0 drop-shadow-[0_4px_4px_rgba(174,86,27,0.20)]"
          viewBox="0 0 80 72"
          aria-hidden="true"
        >
          <g transform="rotate(13 37 39)">
            <rect x="14" y="14" width="58" height="46" rx="8" fill="#fffbeb" />
          </g>
          <g transform="rotate(-14 37 39)">
            <path
              d="M12 14H61Q67 14 67 20V30a7 7 0 0 0 0 14V54Q67 60 61 60H12Q6 60 6 54V44a7 7 0 0 0 0-14V20Q6 14 12 14Z"
              fill="#f67521"
            />
            <g stroke="white" strokeWidth="3.6" strokeLinecap="round" fill="none">
              <path d="M26 47 46 27" />
              <circle cx="28" cy="29" r="4" />
              <circle cx="45" cy="45" r="4" />
            </g>
          </g>
          <path fill="#fff" d="m66 1 2 7 7 2-7 2-2 7-2-7-7-2 7-2Z" />
        </svg>

        <span className="text-right min-w-0">
          <b className="block text-[15px] min-[801px]:text-[19px] font-bold leading-snug text-[#442205]">
            عروض اليوم
          </b>
          <small className="block text-[11px] min-[801px]:text-[13px] text-[#754016] font-medium truncate">
            {hasDeals
              ? `وفّر حتى ${maxDiscount}% على منتجات مختارة`
              : 'اكتشف منتجات مختارة وعروض متجددة من متاجرنا'}
          </small>
        </span>

        <span
          aria-hidden="true"
          className="ms-auto w-[31px] h-[31px] rounded-full bg-white/75 group-hover:bg-white text-[#773A0B] grid place-items-center shrink-0 transition-colors"
        >
          <IconChevronLeft size={16} />
        </span>
      </Link>
    </section>
  );
}

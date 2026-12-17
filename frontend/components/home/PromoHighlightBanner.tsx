'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import { IconChevronLeft, IconShoppingBag, IconZap } from '@/components/ui/icons';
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
    // <section
    //   className="max-w-[var(--container-max)] mx-auto px-3.5 sm:px-5 min-[801px]:px-8 w-full font-almarai"
    //   aria-label={hasDeals ? 'عروض وتخفيضات المتجر' : 'تسوّق من متاجر ومطاعم سَدِيم'}
    // >
    //   <Link
    //     href={hasDeals ? '/explore?deals=1' : '/explore'}
    //     className="group relative overflow-hidden rounded-[22px] [background:var(--sd-amber-gradient)] border border-[#F5B841] shadow-[0_10px_28px_-12px_rgba(180,83,9,0.28)] px-4 py-4 sm:px-6 sm:py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 sm:gap-5 no-underline text-[#0D1230] transition-transform duration-200 hover:-translate-y-0.5"
    //   >
    //     <div
    //       aria-hidden="true"
    //       className="pointer-events-none absolute -end-10 -top-12 w-40 h-40 rounded-full bg-white/30 blur-xl"
    //     />

    //     <div className="relative flex items-center gap-3.5 sm:gap-4 min-w-0">
    //       <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-[16px] bg-[#0D1230] text-[#FFCF5C] flex items-center justify-center shrink-0 shadow-sm">
    //         {hasDeals ? (
    //           <IconZap size={24} aria-hidden="true" />
    //         ) : (
    //           <IconShoppingBag size={24} aria-hidden="true" />
    //         )}
    //       </div>

    //       <div className="min-w-0">
    //         <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#0D1230] text-[#FFCF5C] text-[10.5px] sm:text-[11px] font-extrabold mb-1">
    //           {hasDeals ? 'عروض سَدِيم المباشرة' : 'تشكيلة سَدِيم المختارة'}
    //         </span>
    //         <h2 className="font-alexandria text-[17px] sm:text-[21px] font-extrabold text-[#0D1230] leading-[1.3] m-0">
    //           {hasDeals
    //             ? `تخفيضات تصل إلى ${maxDiscount}%`
    //             : 'عروض يومية وتشكيلة واسعة من المطاعم والمتاجر'}
    //         </h2>
    //         <p className="text-[12px] sm:text-[13px] font-bold text-[#3B2606] mt-0.5 m-0">
    //           {hasDeals
    //             ? `${discountedCount} منتج مخفّض متاح الآن — تصفّح واختر ما يناسبك`
    //             : 'اطلب وجباتك ومنتجاتك بسهولة مع متابعة مباشرة خطوة بخطوة'}
    //         </p>
    //       </div>
    //     </div>

    //     <span className="relative self-start sm:self-center shrink-0 inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-[44px] px-4 sm:px-5 rounded-full bg-white text-[#0D1230] text-xs sm:text-[13px] font-extrabold shadow-sm group-hover:bg-[#0D1230] group-hover:text-white transition-colors">
    //       <span>{hasDeals ? 'تصفّح العروض' : 'تسوّق الآن'}</span>
    //       <IconChevronLeft size={15} aria-hidden="true" />
    //     </span>
    //   </Link>
    // </section >
    <></>
  );
}

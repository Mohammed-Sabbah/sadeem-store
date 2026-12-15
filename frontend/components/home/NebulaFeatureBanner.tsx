import React from 'react';
import Link from 'next/link';
import { IconChevronLeft, IconStore, IconTruck } from '@/components/ui/icons';

interface NebulaFeatureBannerProps {
  storesCount?: number;
  restaurantsCount?: number;
}

export function NebulaFeatureBanner({
  storesCount = 0,
  restaurantsCount = 0,
}: NebulaFeatureBannerProps) {
  return (
    <section
      className="max-w-[var(--container-max)] mx-auto px-3.5 sm:px-5 min-[801px]:px-8 w-full font-almarai"
      aria-label="تسوق من متاجر ومطاعم سَدِيم"
    >
      <div className="relative overflow-hidden rounded-[22px] [background:var(--sd-brand-gradient)] border border-white/15 shadow-[0_14px_32px_-16px_rgba(13,18,48,0.35)] p-5 sm:p-7 min-[900px]:p-8 flex flex-col md:flex-row md:items-center md:justify-between gap-5 text-white">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-16 -start-12 w-56 h-56 rounded-full bg-[#6E52F0]/28 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-16 -end-10 w-64 h-64 rounded-full bg-[#1AB09D]/24 blur-3xl"
        />

        <div className="relative space-y-2 max-w-xl">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 border border-white/20 text-white text-[11px] font-bold">
            <IconTruck size={14} className="text-[#1AB09D]" aria-hidden="true" />
            <span>توصيل مباشر ومتابعة فورية</span>
          </span>

          <h2 className="font-alexandria text-[20px] sm:text-[26px] font-bold text-white leading-[1.35] m-0">
            تسوّق من المطاعم والمتاجر المحلية بسهولة
          </h2>
          <p className="text-xs sm:text-sm text-[#DCE3FA] leading-relaxed m-0">
            اطلب احتياجاتك ووجباتك مع عرض واضح لأجرة التوصيل قبل تأكيد الطلب ومتابعة مباشرة خطوة بخطوة.
          </p>
        </div>

        <div className="relative flex flex-wrap items-center gap-2.5 sm:gap-3 shrink-0">
          {storesCount > 0 && (
            <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-[14px] bg-[#0D1230]/45 backdrop-blur-md border border-white/15 text-xs">
              <IconStore size={16} className="text-[#1AB09D] shrink-0" aria-hidden="true" />
              <span className="font-extrabold tabular-nums">{storesCount}</span>
              <span className="text-[#DCE3FA]">متجر ومطعم</span>
            </div>
          )}
          {restaurantsCount > 0 && (
            <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-[14px] bg-[#0D1230]/45 backdrop-blur-md border border-white/15 text-xs">
              <span className="w-2 h-2 rounded-full bg-[#1AB09D] shrink-0" />
              <span className="font-extrabold tabular-nums">{restaurantsCount}</span>
              <span className="text-[#DCE3FA]">مطعم</span>
            </div>
          )}

          <Link
            href="/explore?tab=stores"
            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-5 rounded-full bg-white hover:bg-[#EFEFFD] text-[#0D1230] text-xs sm:text-[13px] font-extrabold shadow-md transition-all active:scale-95 no-underline"
          >
            <span>تصفّح المتاجر</span>
            <IconChevronLeft size={16} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}

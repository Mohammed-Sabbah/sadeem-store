'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { IconChevronLeft, IconChevronRight } from '@/components/ui/icons';
import { HOME_HERO_SLIDES } from '@/config/siteConfig';

export function HeroSlider() {
  const [activeSlide, setActiveSlide] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [bannerImgFailed, setBannerImgFailed] = useState<Record<string, boolean>>({});
  const [structuredImgFailed, setStructuredImgFailed] = useState<Record<string, boolean>>({});
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pointerStartRef = useRef<{ x: number; y: number } | null>(null);

  const scheduleNext = useCallback(
    (waitMs = 4500) => {
      if (timerRef.current) clearTimeout(timerRef.current);
      if (isPaused) return;
      if (
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ) {
        return;
      }
      timerRef.current = setTimeout(() => {
        setActiveSlide((prev) => (prev + 1) % HOME_HERO_SLIDES.length);
      }, waitMs);
    },
    [isPaused]
  );

  useEffect(() => {
    scheduleNext(4500);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [activeSlide, scheduleNext]);

  const goToSlide = (idx: number) => {
    setActiveSlide((idx + HOME_HERO_SLIDES.length) % HOME_HERO_SLIDES.length);
    scheduleNext(6500);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    pointerStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
    };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!pointerStartRef.current) return;
    const dx = e.changedTouches[0].clientX - pointerStartRef.current.x;
    const dy = e.changedTouches[0].clientY - pointerStartRef.current.y;
    pointerStartRef.current = null;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.3) {
      goToSlide(activeSlide + (dx > 0 ? 1 : -1));
    }
  };

  const slide = HOME_HERO_SLIDES[activeSlide] ?? HOME_HERO_SLIDES[0];
  const isBanner = slide.layout === 'banner' && slide.artwork && !bannerImgFailed[slide.id];
  const hasStructuredImg = Boolean(slide.image) && !structuredImgFailed[slide.id];

  return (
    <section
      className="max-w-[var(--container-max)] mx-auto px-3.5 sm:px-5 min-[801px]:px-8 w-full font-almarai"
      aria-label="حملات سَدِيم"
      aria-roledescription="carousel"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)}
      onBlur={() => setIsPaused(false)}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          goToSlide(activeSlide + 1);
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          goToSlide(activeSlide - 1);
        }
      }}
    >
      <div
        className="relative rounded-[24px] min-[801px]:rounded-[28px] overflow-hidden border border-white/15 [background:var(--sd-brand-gradient)] shadow-[0_18px_40px_-16px_rgba(13,18,48,0.42)] touch-pan-y select-none min-h-[250px] sm:min-h-[290px] min-[801px]:min-h-[340px] flex items-center"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {/* Subtle Sadeem Logo Nebula Orbs */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 -start-16 w-64 h-64 rounded-full bg-[#6E52F0]/30 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -end-12 w-72 h-72 rounded-full bg-[#1AB09D]/25 blur-3xl"
        />

        {isBanner && slide.artwork ? (
          <article
            key={slide.id}
            role="group"
            aria-roledescription="slide"
            aria-label={`${activeSlide + 1} من ${HOME_HERO_SLIDES.length}`}
            className="relative z-10 w-full h-[250px] sm:h-[290px] min-[801px]:h-[340px]"
          >
            <Link
              href={slide.href}
              aria-label={`${slide.title}. ${slide.description}. ${slide.cta}`}
              className="block w-full h-full focus-visible:outline-3 focus-visible:outline-white focus-visible:-outline-offset-4"
            >
              <picture className="block w-full h-full">
                <source media="(min-width: 720px)" srcSet={slide.artwork.desktop} />
                <source media="(min-width: 426px)" srcSet={slide.artwork.medium} />
                <img
                  src={slide.artwork.mobile}
                  alt={slide.title}
                  loading={activeSlide === 0 ? 'eager' : 'lazy'}
                  decoding="async"
                  className="w-full h-full object-cover object-center"
                  onError={() =>
                    setBannerImgFailed((prev) => ({ ...prev, [slide.id]: true }))
                  }
                />
              </picture>
            </Link>
          </article>
        ) : (
          <article
            key={slide.id}
            role="group"
            aria-roledescription="slide"
            aria-label={`${activeSlide + 1} من ${HOME_HERO_SLIDES.length}`}
            className={`relative z-10 w-full grid items-center gap-4 min-[801px]:gap-8 px-5 sm:px-8 min-[801px]:px-16 py-6 sm:py-7 ${
              hasStructuredImg
                ? 'grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]'
                : 'grid-cols-1'
            }`}
          >
            <div className="min-w-0 flex flex-col items-start text-right">
              <span className="inline-flex items-center px-3 py-1 rounded-full mb-2.5 bg-[#FFCF5C] text-[#0D1230] text-[11px] font-extrabold shadow-xs">
                {slide.kicker}
              </span>

              {activeSlide === 0 ? (
                <h1 className="font-alexandria text-[20px] min-[420px]:text-[23px] sm:text-[28px] min-[801px]:text-[36px] min-[1100px]:text-[40px] font-extrabold leading-[1.3] text-white max-w-[18ch] m-0">
                  {slide.title}
                </h1>
              ) : (
                <h2 className="font-alexandria text-[20px] min-[420px]:text-[23px] sm:text-[28px] min-[801px]:text-[36px] min-[1100px]:text-[40px] font-extrabold leading-[1.3] text-white max-w-[18ch] m-0">
                  {slide.title}
                </h2>
              )}

              <p className="text-[12px] sm:text-[13.5px] min-[801px]:text-[15px] leading-[1.6] text-[#DCE3FA] max-w-[38ch] mt-2 line-clamp-2 m-0">
                {slide.description}
              </p>

              <Link
                href={slide.href}
                className="inline-flex items-center justify-center gap-1.5 min-h-[40px] min-[801px]:min-h-[44px] mt-4 px-5 rounded-full bg-white hover:bg-[#EFEFFD] text-[#0D1230] text-xs min-[801px]:text-[13px] font-extrabold shadow-[0_6px_18px_rgba(9,18,31,0.22)] transition-all active:scale-95 no-underline"
              >
                <span>{slide.cta}</span>
                <IconChevronLeft size={16} aria-hidden="true" />
              </Link>
            </div>

            {hasStructuredImg && (
              <div className="relative w-full flex items-center justify-center min-w-0">
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(26,176,157,0.28),transparent_68%)] pointer-events-none"
                />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={slide.image}
                  alt={slide.imageAlt || slide.title}
                  width={640}
                  height={640}
                  loading={activeSlide === 0 ? 'eager' : 'lazy'}
                  decoding="async"
                  className="relative w-full max-w-[140px] min-[420px]:max-w-[180px] sm:max-w-[230px] min-[801px]:max-w-[290px] max-h-[140px] sm:max-h-[195px] min-[801px]:max-h-[255px] object-contain drop-shadow-[0_12px_24px_rgba(9,18,31,0.35)]"
                  onError={() =>
                    setStructuredImgFailed((prev) => ({ ...prev, [slide.id]: true }))
                  }
                />
              </div>
            )}
          </article>
        )}

        <button
          type="button"
          onClick={() => goToSlide(activeSlide - 1)}
          aria-label="الشريحة السابقة"
          className="hidden min-[801px]:grid place-items-center absolute top-1/2 -translate-y-1/2 start-3.5 z-20 w-[40px] h-[40px] rounded-full border border-white/25 bg-[#0D1230]/60 backdrop-blur-md text-white hover:bg-white hover:text-[#0D1230] shadow-[var(--shadow-subtle)] transition-all cursor-pointer active:scale-95"
        >
          <IconChevronRight size={19} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => goToSlide(activeSlide + 1)}
          aria-label="الشريحة التالية"
          className="hidden min-[801px]:grid place-items-center absolute top-1/2 -translate-y-1/2 end-3.5 z-20 w-[40px] h-[40px] rounded-full border border-white/25 bg-[#0D1230]/60 backdrop-blur-md text-white hover:bg-white hover:text-[#0D1230] shadow-[var(--shadow-subtle)] transition-all cursor-pointer active:scale-95"
        >
          <IconChevronLeft size={19} aria-hidden="true" />
        </button>
      </div>

      {/* Pagination Dots */}
      <div className="flex items-center justify-center gap-1.5 mt-3" role="tablist" aria-label="اختر شريحة">
        {HOME_HERO_SLIDES.map((s, idx) => {
          const active = idx === activeSlide;
          return (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={active}
              aria-label={`اعرض الشريحة ${idx + 1}`}
              onClick={() => goToSlide(idx)}
              className="grid place-items-center min-w-[28px] h-[28px] p-0 bg-transparent border-0 rounded-full cursor-pointer"
            >
              <span
                aria-hidden="true"
                className={`block h-2 rounded-full transition-all duration-200 ${
                  active ? 'w-6 bg-[var(--brand-primary)]' : 'w-2 bg-[var(--brand-border-subtle)] hover:bg-[var(--brand-muted)]'
                }`}
              />
            </button>
          );
        })}
      </div>
    </section>
  );
}

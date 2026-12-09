'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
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

  return (
    <section
      className="max-w-[var(--container-max)] mx-auto px-3.5 sm:px-5 min-[801px]:px-8 pt-3.5 min-[801px]:pt-5 w-full"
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
        className="relative rounded-[24px] min-[801px]:rounded-[32px] overflow-hidden border border-[var(--brand-primary-border)]/60 bg-gradient-to-br from-[#F1EFFB] via-[#F7FBFC] to-[#E3F3F7] shadow-[var(--shadow-subtle)] touch-pan-y select-none"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <div className="relative grid grid-cols-1 [&>*]:col-start-1 [&>*]:row-start-1">
          <div
            aria-hidden="true"
            className="pointer-events-none aspect-[16/10.5] min-[426px]:aspect-[16/8.2] min-[801px]:aspect-[3.1/1] min-[801px]:min-h-[370px] min-[1100px]:min-h-[410px] max-h-[460px]"
          />

          {HOME_HERO_SLIDES.map((slide, idx) => {
            const isActive = idx === activeSlide;
            const isBanner = slide.layout === 'banner' && slide.artwork && !bannerImgFailed[slide.id];

            if (isBanner && slide.artwork) {
              return (
                <article
                  key={slide.id}
                  role="group"
                  aria-roledescription="slide"
                  aria-label={`${idx + 1} من ${HOME_HERO_SLIDES.length}`}
                  aria-hidden={!isActive}
                  className={`relative w-full h-full transition-opacity duration-300 ${
                    isActive ? 'opacity-100 z-10 pointer-events-auto' : 'opacity-0 z-0 pointer-events-none'
                  }`}
                >
                  <Link
                    href={slide.href}
                    tabIndex={isActive ? 0 : -1}
                    aria-label={`${slide.title}. ${slide.description}. ${slide.cta}`}
                    className="block w-full h-full focus-visible:outline-3 focus-visible:outline-[var(--brand-primary-hover)] focus-visible:-outline-offset-4"
                  >
                    <picture className="block w-full h-full">
                      <source media="(min-width: 720px)" srcSet={slide.artwork.desktop} />
                      <source media="(min-width: 426px)" srcSet={slide.artwork.medium} />
                      <img
                        src={slide.artwork.mobile}
                        alt=""
                        loading={idx === 0 ? 'eager' : 'lazy'}
                        decoding="async"
                        className="w-full h-full object-contain object-center bg-gradient-to-r from-[#EEF5FA] via-[#F9FBFD] to-[#EBF6F7]"
                        onError={() =>
                          setBannerImgFailed((prev) => ({ ...prev, [slide.id]: true }))
                        }
                      />
                    </picture>
                  </Link>
                </article>
              );
            }

            const hasStructuredImg = Boolean(slide.image) && !structuredImgFailed[slide.id];

            return (
              <article
                key={slide.id}
                role="group"
                aria-roledescription="slide"
                aria-label={`${idx + 1} من ${HOME_HERO_SLIDES.length}`}
                aria-hidden={!isActive}
                className={`grid items-center gap-3 min-[801px]:gap-6 px-4 sm:px-[7%] min-[801px]:px-[6%] py-3 min-[801px]:py-4 bg-gradient-to-br from-[#F2F0FB] via-[#F9FCFD] to-[#E4F4F6] transition-opacity duration-300 ${
                  hasStructuredImg
                    ? 'grid-cols-[1.12fr_0.88fr] min-[801px]:grid-cols-[1.15fr_0.85fr]'
                    : 'grid-cols-1'
                } ${
                  isActive ? 'opacity-100 z-10 pointer-events-auto' : 'opacity-0 z-0 pointer-events-none'
                }`}
              >
                <div className="min-w-0 flex flex-col items-start text-right">
                  <Badge variant="primary" size="sm" className="mb-1.5 min-[801px]:mb-2">
                    {slide.kicker}
                  </Badge>

                  {idx === 0 ? (
                    <h1 className="font-alexandria text-[18px] min-[400px]:text-[21px] min-[426px]:text-[24px] min-[801px]:text-[36px] min-[1100px]:text-[40px] font-bold leading-[1.3] min-[801px]:leading-[1.35] text-[var(--brand-dark)] max-w-[18ch] m-0">
                      {slide.title}
                    </h1>
                  ) : (
                    <h2 className="font-alexandria text-[18px] min-[400px]:text-[21px] min-[426px]:text-[24px] min-[801px]:text-[36px] min-[1100px]:text-[40px] font-bold leading-[1.3] min-[801px]:leading-[1.35] text-[var(--brand-dark)] max-w-[18ch] m-0">
                      {slide.title}
                    </h2>
                  )}

                  <p className="text-[12px] min-[801px]:text-[15px] leading-[1.55] min-[801px]:leading-[1.7] text-[var(--brand-muted)] max-w-[38ch] mt-1.5 min-[801px]:mt-2 line-clamp-2 m-0">
                    {slide.description}
                  </p>

                  <Link
                    href={slide.href}
                    tabIndex={isActive ? 0 : -1}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[40px] min-[801px]:min-h-[44px] mt-2.5 min-[801px]:mt-4 px-4 min-[801px]:px-5 rounded-[var(--radius-btn)] bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-xs min-[801px]:text-[13px] font-extrabold shadow-[var(--shadow-cta)] transition-all active:scale-95 no-underline"
                  >
                    <span>{slide.cta}</span>
                    <IconChevronLeft size={16} aria-hidden="true" />
                  </Link>
                </div>

                {hasStructuredImg && (
                  <div className="relative w-full h-full flex items-center justify-center min-w-0">
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(26,176,157,0.14),transparent_68%)] pointer-events-none"
                    />
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={slide.image}
                      alt={slide.imageAlt || slide.title}
                      width={640}
                      height={640}
                      loading={idx === 0 ? 'eager' : 'lazy'}
                      decoding="async"
                      className="relative w-full max-w-[205px] min-[426px]:max-w-[270px] min-[801px]:max-w-[360px] min-[1100px]:max-w-[400px] max-h-[160px] min-[426px]:max-h-[215px] min-[801px]:max-h-[300px] object-contain drop-shadow-sm"
                      onError={() =>
                        setStructuredImgFailed((prev) => ({ ...prev, [slide.id]: true }))
                      }
                    />
                  </div>
                )}
              </article>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => goToSlide(activeSlide - 1)}
          aria-label="الشريحة السابقة"
          className="hidden min-[801px]:grid place-items-center absolute top-1/2 -translate-y-1/2 start-3 z-20 w-[42px] h-[42px] rounded-full border border-[var(--brand-border)] bg-[var(--brand-surface)]/95 text-[var(--brand-primary-hover)] hover:bg-[var(--brand-primary-soft)] hover:border-[var(--brand-primary)] shadow-[var(--shadow-subtle)] transition-all cursor-pointer active:scale-95"
        >
          <IconChevronRight size={20} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => goToSlide(activeSlide + 1)}
          aria-label="الشريحة التالية"
          className="hidden min-[801px]:grid place-items-center absolute top-1/2 -translate-y-1/2 end-3 z-20 w-[42px] h-[42px] rounded-full border border-[var(--brand-border)] bg-[var(--brand-surface)]/95 text-[var(--brand-primary-hover)] hover:bg-[var(--brand-primary-soft)] hover:border-[var(--brand-primary)] shadow-[var(--shadow-subtle)] transition-all cursor-pointer active:scale-95"
        >
          <IconChevronLeft size={20} aria-hidden="true" />
        </button>
      </div>

      <div className="flex items-center justify-center min-h-[36px] mt-0.5">
        <div className="flex items-center justify-center gap-0.5">
          {HOME_HERO_SLIDES.map((slide, idx) => {
            const active = idx === activeSlide;
            return (
              <button
                key={slide.id}
                type="button"
                aria-label={`اعرض الشريحة ${idx + 1}`}
                aria-current={active ? 'true' : undefined}
                onClick={() => goToSlide(idx)}
                className="grid place-items-center w-[28px] h-[36px] p-0 bg-transparent border-0 rounded-lg cursor-pointer"
              >
                <span
                  className={`h-2 rounded-full transition-all duration-200 ${
                    active
                      ? 'w-6 bg-[var(--brand-primary)]'
                      : 'w-2 bg-[var(--brand-muted)]/40 hover:bg-[var(--brand-muted)]'
                  }`}
                />
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

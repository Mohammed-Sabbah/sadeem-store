'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';

interface SlideItem {
  id: string;
  layout: 'structured' | 'banner';
  kicker: string;
  title: string;
  description: string;
  cta: string;
  href: string;
  image?: string;
  imageAlt?: string;
  artwork?: {
    desktop: string;
    medium: string;
    mobile: string;
  };
}

const SLIDES: SlideItem[] = [
  {
    id: 'energy',
    layout: 'structured',
    kicker: 'منتج مختار',
    title: 'طاقة تكمل يومك.',
    description: 'اكتشف محطات الطاقة المحمولة وبدائل الكهرباء مع فحص وتشغيل عند الاستلام.',
    cta: 'شاهد المنتجات',
    href: '/explore',
    image: '/images/carousel/energy-640.webp',
    imageAlt: 'تكوين لمحطة طاقة محمولة وراوتر إنترنت',
  },
  {
    id: 'clothes-banner',
    layout: 'banner',
    kicker: 'مجموعة منتجات',
    title: 'تشكيلة كل يوم',
    description: 'راحة وألوان على ذوقك بتوصيل موحد لكل المحافظة الوسطى.',
    cta: 'تصفّح التشكيلة',
    href: '/explore',
    artwork: {
      desktop: '/images/carousel/clothes-desktop-2400.webp',
      medium: '/images/carousel/medium-photo.png',
      mobile: '/images/carousel/clothes-mobile-3-2.webp',
    },
  },
  {
    id: 'stores',
    layout: 'structured',
    kicker: 'متاجر معتمدة',
    title: 'خيرات الوسطى.',
    description: 'اطلب من عدة متاجر محلية في طرد واحد موحد وبأجرة توصيل 8 ₪ ثابتة.',
    cta: 'تعرّف على المتاجر',
    href: '/#stores',
    image: '/images/carousel/food-640.webp',
    imageAlt: 'منتجات مؤونة بلدية وزيت زيتون محلي',
  },
];

export function HeroSlider() {
  const [activeSlide, setActiveSlide] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [bannerImgFailed, setBannerImgFailed] = useState<Record<string, boolean>>({});
  const [structuredImgFailed, setStructuredImgFailed] = useState<Record<string, boolean>>({});
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pointerStartRef = useRef<{ x: number; y: number } | null>(null);

  const scheduleNext = useCallback(
    (waitMs = 4000) => {
      if (timerRef.current) clearTimeout(timerRef.current);
      if (isPaused) return;
      if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        return;
      }
      timerRef.current = setTimeout(() => {
        setActiveSlide((prev) => (prev + 1) % SLIDES.length);
      }, waitMs);
    },
    [isPaused]
  );

  useEffect(() => {
    scheduleNext(4000);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [activeSlide, scheduleNext]);

  const goToSlide = (idx: number) => {
    setActiveSlide((idx + SLIDES.length) % SLIDES.length);
    scheduleNext(6000);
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
      // RTL: swiping right advances to next, swiping left goes prev
      goToSlide(activeSlide + (dx > 0 ? 1 : -1));
    }
  };

  return (
    <section
      className="max-w-[1180px] mx-auto px-4 min-[801px]:px-7 pt-4 min-[801px]:pt-6 w-full"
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
        className="relative rounded-[12px] min-[801px]:rounded-[16px] overflow-hidden bg-brand-primary-soft touch-pan-y select-none"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {/* Slide Stack with responsive ratio preservation (3:2 mobile, 2:1 medium, 4:1 desktop) */}
        <div className="relative grid grid-cols-1 [&>*]:col-start-1 [&>*]:row-start-1">
          {/* Aspect ratio spacer matching HOME-32 */}
          <div
            aria-hidden="true"
            className="pointer-events-none aspect-[3/2] min-[426px]:aspect-[2/1] min-[720px]:aspect-[4/1]"
          />

          {SLIDES.map((slide, idx) => {
            const isActive = idx === activeSlide;
            const isBanner = slide.layout === 'banner' && slide.artwork && !bannerImgFailed[slide.id];

            if (isBanner && slide.artwork) {
              return (
                <article
                  key={slide.id}
                  role="group"
                  aria-roledescription="slide"
                  aria-label={`${idx + 1} من ${SLIDES.length}`}
                  aria-hidden={!isActive}
                  className={`relative w-full h-full transition-opacity duration-200 ${
                    isActive ? 'opacity-100 z-10 pointer-events-auto' : 'opacity-0 z-0 pointer-events-none'
                  }`}
                >
                  <Link
                    href={slide.href}
                    tabIndex={isActive ? 0 : -1}
                    aria-label={`${slide.title}. ${slide.description}. ${slide.cta}`}
                    className="block w-full h-full focus-visible:outline-3 focus-visible:outline-brand-primary-hover focus-visible:-outline-offset-4"
                  >
                    <picture className="block w-full h-full">
                      <source media="(min-width: 720px)" srcSet={slide.artwork.desktop} />
                      <source media="(min-width: 426px)" srcSet={slide.artwork.medium} />
                      <img
                        src={slide.artwork.mobile}
                        alt=""
                        loading={idx === 0 ? 'eager' : 'lazy'}
                        decoding="async"
                        className="w-full h-full object-contain object-center bg-brand-primary-soft"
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
                aria-label={`${idx + 1} من ${SLIDES.length}`}
                aria-hidden={!isActive}
                className={`grid items-center gap-2 min-[801px]:gap-4 px-[8%] py-3 min-[801px]:py-4 bg-brand-primary-soft transition-opacity duration-200 ${
                  hasStructuredImg
                    ? 'grid-cols-[1.08fr_0.92fr] min-[801px]:grid-cols-[1.1fr_1fr]'
                    : 'grid-cols-1'
                } ${
                  isActive ? 'opacity-100 z-10 pointer-events-auto' : 'opacity-0 z-0 pointer-events-none'
                }`}
              >
                {/* Copy Column */}
                <div className="min-w-0 flex flex-col items-start text-right">
                  <span className="text-[11px] min-[801px]:text-xs font-bold text-brand-primary-hover mb-1 min-[801px]:mb-1.5">
                    {slide.kicker}
                  </span>

                  {idx === 0 ? (
                    <h1 className="font-alexandria text-[20px] min-[426px]:text-[23px] min-[801px]:text-[32px] font-bold leading-[1.35] min-[801px]:leading-[1.45] text-brand-dark max-w-[18ch] m-0">
                      {slide.title}
                    </h1>
                  ) : (
                    <h2 className="font-alexandria text-[20px] min-[426px]:text-[23px] min-[801px]:text-[32px] font-bold leading-[1.35] min-[801px]:leading-[1.45] text-brand-dark max-w-[18ch] m-0">
                      {slide.title}
                    </h2>
                  )}

                  <p className="text-[12px] min-[801px]:text-[15px] leading-[1.55] min-[801px]:leading-[1.75] text-brand-muted max-w-[36ch] mt-1.5 min-[801px]:mt-2.5 line-clamp-2 m-0">
                    {slide.description}
                  </p>

                  <Link
                    href={slide.href}
                    tabIndex={isActive ? 0 : -1}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[40px] min-[801px]:min-h-[44px] mt-2.5 min-[801px]:mt-4 px-3.5 min-[801px]:px-4.5 py-2 rounded-[8px] bg-brand-primary hover:bg-brand-primary-hover text-white text-[12px] min-[801px]:text-[13px] font-bold transition-colors no-underline"
                  >
                    <span>{slide.cta}</span>
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M19 12H5m7-7-7 7 7 7" />
                    </svg>
                  </Link>
                </div>

                {/* Product/Campaign Artwork */}
                {hasStructuredImg && (
                  <div className="w-full h-full flex items-center justify-center min-w-0">
                    <img
                      src={slide.image}
                      alt={slide.imageAlt || slide.title}
                      width={640}
                      height={640}
                      loading={idx === 0 ? 'eager' : 'lazy'}
                      decoding="async"
                      className="w-full max-w-[240px] min-[801px]:max-w-[340px] max-h-[160px] min-[426px]:max-h-[190px] min-[801px]:max-h-[220px] object-contain"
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

        {/* Desktop Arrows (visible on pointer/desktop >= 801px) */}
        <button
          type="button"
          onClick={() => goToSlide(activeSlide - 1)}
          aria-label="الشريحة السابقة"
          className="hidden min-[801px]:grid place-items-center absolute top-1/2 -translate-y-1/2 inset-inline-start-3 z-20 w-[44px] h-[44px] rounded-full border border-brand-border bg-white text-brand-primary-hover hover:bg-brand-primary-soft hover:border-brand-primary transition-colors cursor-pointer"
        >
          <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m9 5 7 7-7 7" />
          </svg>
        </button>
        <button
          type="button"
          onClick={() => goToSlide(activeSlide + 1)}
          aria-label="الشريحة التالية"
          className="hidden min-[801px]:grid place-items-center absolute top-1/2 -translate-y-1/2 inset-inline-end-3 z-20 w-[44px] h-[44px] rounded-full border border-brand-border bg-white text-brand-primary-hover hover:bg-brand-primary-soft hover:border-brand-primary transition-colors cursor-pointer"
        >
          <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m15 5-7 7 7 7" />
          </svg>
        </button>
      </div>

      {/* Carousel Indicators Row OUTSIDE the banner on canvas background (HOME-12) */}
      <div className="flex items-center justify-center min-h-[44px] bg-brand-bg">
        <div className="flex items-center justify-center">
          {SLIDES.map((slide, idx) => {
            const active = idx === activeSlide;
            return (
              <button
                key={slide.id}
                type="button"
                aria-label={`اعرض الشريحة ${idx + 1}`}
                aria-current={active ? 'true' : undefined}
                onClick={() => goToSlide(idx)}
                className="grid place-items-center w-[28px] h-[44px] min-h-[44px] p-0 bg-transparent border-0 rounded-lg cursor-pointer"
              >
                <span
                  className={`h-2 rounded-full transition-all duration-200 ${
                    active ? 'w-5 bg-brand-primary' : 'w-2 bg-brand-muted/50 hover:bg-brand-muted'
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

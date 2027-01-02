'use client';

import React, { Suspense, useState, useEffect, useRef, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { IconChevronLeft } from '@/components/ui/icons';
import { HOME_HERO_SLIDES } from '@/config/siteConfig';
import { HeaderSearchInput, HeaderSearchSync } from '@/components/layout/Header';
import type { CatalogProduct } from '@/features/catalog/catalog.service';
import { productImageUrl } from '@/shared/lib/productImages';

interface V6SlideConfig {
  id: string;
  kicker: string;
  titleTop: string;
  titleAccent: string;
  cta: string;
  href: string;
  image: string;
  imageAlt: string;
}

interface HeroSliderProps {
  products?: CatalogProduct[];
  curatedSlides?: Array<{ product: CatalogProduct; badge?: string }>;
  isLoading?: boolean;
}

const FALLBACK_HERO_SLIDES: readonly V6SlideConfig[] = [
  {
    id: HOME_HERO_SLIDES[0]?.id || 'food-first',
    kicker: HOME_HERO_SLIDES[0]?.kicker || 'من مطاعمنا',
    titleTop: 'جوعان؟',
    titleAccent: 'خلّيها علينا',
    cta: HOME_HERO_SLIDES[0]?.cta || 'تصفّح الوجبات',
    href: HOME_HERO_SLIDES[0]?.href || '/explore?type=restaurant',
    image: HOME_HERO_SLIDES[0]?.image || '/images/carousel/food-640.webp',
    imageAlt: HOME_HERO_SLIDES[0]?.imageAlt || 'وجبات طازجة من مطاعم سديم',
  },
  {
    id: HOME_HERO_SLIDES[1]?.id || 'energy',
    kicker: HOME_HERO_SLIDES[1]?.kicker || 'الأجهزة والطاقة',
    titleTop: 'طاقة تكفّي',
    titleAccent: 'طول اليوم',
    cta: HOME_HERO_SLIDES[1]?.cta || 'شاهد المنتجات',
    href: HOME_HERO_SLIDES[1]?.href || '/explore',
    image: HOME_HERO_SLIDES[1]?.image || '/images/carousel/energy-640.webp',
    imageAlt: HOME_HERO_SLIDES[1]?.imageAlt || 'محطات الطاقة والأجهزة',
  },
  {
    id: HOME_HERO_SLIDES[2]?.id || 'clothes-banner',
    kicker: HOME_HERO_SLIDES[2]?.kicker || 'من متاجرنا',
    titleTop: 'تشكيلة جديدة',
    titleAccent: 'على ذوقك',
    cta: HOME_HERO_SLIDES[2]?.cta || 'تسوّق الآن',
    href: HOME_HERO_SLIDES[2]?.href || '/explore',
    image: '/images/carousel/clothes-640.webp',
    imageAlt: HOME_HERO_SLIDES[2]?.description || 'تشكيلة المتاجر المحلية',
  },
];

function getDiscountPct(p: CatalogProduct): number {
  const price = Number(p.price) || 0;
  const orig = Number(p.originalPrice) || 0;
  if (orig > price && price > 0) {
    return Math.round(((orig - price) / orig) * 100);
  }
  return 0;
}

function formatProductSlide(
  p: CatalogProduct,
  kicker: string,
  cta: string
): V6SlideConfig {
  const pct = getDiscountPct(p);
  const priceLabel = `${Number(p.price).toLocaleString('en-US')} ₪`;
  return {
    id: `live-${p.id}`,
    kicker,
    titleTop: p.title,
    titleAccent: pct > 0 ? `خصم ${pct}% · ${priceLabel}` : priceLabel,
    cta,
    href: `/product/${p.id}`,
    image: productImageUrl(p.image, 'detail'),
    imageAlt: p.title,
  };
}

function buildCuratedSlides(
  curatedSlides: Array<{ product: CatalogProduct; badge?: string }>
): V6SlideConfig[] {
  return curatedSlides
    .filter(
      ({ product: p }) =>
        p &&
        p.inStock &&
        p.image &&
        p.image.trim() !== '' &&
        !p.image.includes('placeholder')
    )
    .slice(0, 5)
    .map(({ product: p, badge }) => {
      const defaultKicker =
        !p.isAnonymousVendor && p.vendor?.name
          ? p.vendor.name
          : p.category || 'اختيارات سَدِيم';
      const kicker = (badge && badge.trim()) || defaultKicker;
      const cta = p.vendor?.storeType === 'restaurant' ? 'اطلب الآن' : 'شاهد المنتج';
      return formatProductSlide(p, kicker, cta);
    });
}

function buildLiveSlides(products: CatalogProduct[]): V6SlideConfig[] {
  const eligible = products.filter(
    (p) =>
      p.inStock &&
      p.image &&
      p.image.trim() !== '' &&
      !p.image.includes('placeholder')
  );
  if (eligible.length === 0) return [];

  const pickedIds = new Set<string>();
  const slides: V6SlideConfig[] = [];

  const pushProductSlide = (
    p: CatalogProduct,
    kicker: string,
    cta: string
  ) => {
    pickedIds.add(p.id);
    slides.push(formatProductSlide(p, kicker, cta));
  };

  // 1. Best restaurant meal
  const topMeal = eligible.find((p) => p.vendor?.storeType === 'restaurant');
  if (topMeal) {
    pushProductSlide(
      topMeal,
      topMeal.vendor?.name ? `من ${topMeal.vendor.name}` : 'من مطاعمنا',
      'اطلب الآن'
    );
  }

  // 2. Highest discount deal
  const topDeal = [...eligible]
    .filter((p) => !pickedIds.has(p.id) && getDiscountPct(p) > 0)
    .sort((a, b) => getDiscountPct(b) - getDiscountPct(a))[0];
  if (topDeal) {
    pushProductSlide(
      topDeal,
      topDeal.category ? `عرض · ${topDeal.category}` : 'أقوى العروض',
      'تسوّق العرض'
    );
  }

  // 3. Featured / popular store products up to 3 slides
  const remaining = eligible.filter((p) => !pickedIds.has(p.id));
  for (const item of remaining) {
    if (slides.length >= 3) break;
    const kicker =
      !item.isAnonymousVendor && item.vendor?.name
        ? item.vendor.name
        : item.category || 'اختيارات سَدِيم';
    pushProductSlide(item, kicker, 'شاهد المنتج');
  }

  return slides;
}

export function HeroSlider({
  products = [],
  curatedSlides = [],
  isLoading = false,
}: HeroSliderProps) {
  const router = useRouter();
  const [activeSlide, setActiveSlide] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [imgFailed, setImgFailed] = useState<Record<string, boolean>>({});
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pointerStartRef = useRef<{ x: number; y: number } | null>(null);

  const liveSlides = useMemo(() => {
    const adminSlides = buildCuratedSlides(curatedSlides);
    return adminSlides.length > 0 ? adminSlides : buildLiveSlides(products);
  }, [curatedSlides, products]);
  const slides = liveSlides.length > 0 ? liveSlides : FALLBACK_HERO_SLIDES;
  const safeIndex = activeSlide % slides.length;

  const scheduleNext = useCallback(
    (waitMs = 5000) => {
      if (timerRef.current) clearTimeout(timerRef.current);
      if (isPaused || slides.length <= 1) return;
      if (
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ) {
        return;
      }
      timerRef.current = setTimeout(() => {
        setActiveSlide((prev) => (prev + 1) % slides.length);
      }, waitMs);
    },
    [isPaused, slides.length]
  );

  useEffect(() => {
    scheduleNext(5000);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [safeIndex, scheduleNext]);

  const goToSlide = (idx: number) => {
    setActiveSlide((idx + slides.length) % slides.length);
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
      goToSlide(safeIndex + Math.sign(dx));
    }
  };

  const slide = slides[safeIndex] ?? slides[0];

  return (
    <section
      className="w-full -mt-[69px] pt-[69px] [background:var(--sd-hero-gradient)] text-white rounded-b-[32px] mb-[42px] overflow-x-clip"
      aria-label="حملات سَدِيم"
      aria-roledescription="carousel"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)}
      onBlur={() => setIsPaused(false)}
      onKeyDown={(e) => {
        if (e.defaultPrevented || e.target instanceof HTMLInputElement) return;
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          goToSlide(safeIndex + 1);
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          goToSlide(safeIndex - 1);
        }
      }}
    >
      <div className="w-[91%] max-w-[var(--container-max)] mx-auto">
        {/* Hero Stage */}
        <div
          className="relative flex items-center justify-between min-[701px]:px-[5%] min-[1024px]:px-[7%] h-[clamp(185px,43vw,300px)] min-[900px]:h-[clamp(250px,24vw,320px)] isolate touch-pan-y select-none"
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          {isLoading && liveSlides.length === 0 ? (
            <div className="w-full flex items-center justify-between animate-pulse" aria-busy="true" aria-label="جارٍ تحميل العروض">
              <div className="w-[55%] space-y-3">
                <div className="h-3.5 w-28 rounded-full bg-white/20" />
                <div className="h-9 w-3/4 rounded-xl bg-white/20" />
                <div className="h-7 w-1/2 rounded-xl bg-white/15" />
                <div className="h-10 w-36 rounded-full bg-white/25 mt-2" />
              </div>
              <div className="w-[min(39%,220px)] min-[701px]:w-[clamp(210px,22vw,278px)] aspect-square rounded-full bg-white/15 shrink-0" />
            </div>
          ) : (
          <>
          <article
            key={slide.id}
            role="group"
            aria-roledescription="slide"
            aria-label={`${safeIndex + 1} من ${slides.length}`}
            className="w-[57%] min-[701px]:w-auto min-[701px]:max-w-[54%] text-right z-10"
          >
            <small className="inline-flex items-center gap-1.5 text-[#FFDF86] font-semibold text-[11px] sm:text-xs">
              <span aria-hidden="true">✦</span>
              <span className="truncate max-w-[220px] sm:max-w-xs">{slide.kicker}</span>
            </small>

            {safeIndex === 0 ? (
              <h1 className="text-[clamp(19px,4.8vw,38px)] leading-[1.32] my-1.5 mb-3.5 font-extrabold text-white">
                <span className="line-clamp-2 block">{slide.titleTop}</span>
                <b className="text-[#FFCF59] font-extrabold text-[clamp(17px,4vw,30px)] block mt-1">{slide.titleAccent}</b>
              </h1>
            ) : (
              <h2 className="text-[clamp(19px,4.8vw,38px)] leading-[1.32] my-1.5 mb-3.5 font-extrabold text-white">
                <span className="line-clamp-2 block">{slide.titleTop}</span>
                <b className="text-[#FFCF59] font-extrabold text-[clamp(17px,4vw,30px)] block mt-1">{slide.titleAccent}</b>
              </h2>
            )}

            <Link
              href={slide.href}
              className="inline-flex items-center gap-1.5 bg-white hover:bg-[#EFEFFD] text-[#3825B9] rounded-[24px] text-[12px] min-[701px]:text-[15px] px-4 py-2.5 min-[701px]:px-[22px] min-[701px]:py-[12px] font-bold no-underline transition-all active:scale-95 shadow-[0_6px_16px_rgba(18,12,58,0.18)]"
            >
              <span>{slide.cta}</span>
              <IconChevronLeft size={15} aria-hidden="true" />
            </Link>
          </article>

          {/* Circular Orbital Stage Art */}
          <div
            aria-hidden="true"
            className="v6-hero-art absolute end-[1%] min-[701px]:relative min-[701px]:end-auto w-[min(39%,220px)] min-[701px]:w-[clamp(210px,22vw,278px)] aspect-square shrink-0 z-0"
          >
            <div className="absolute inset-0 rounded-full overflow-hidden border-[3px] border-white/35 bg-white">
              {!imgFailed[slide.id] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={slide.id}
                  src={slide.image}
                  alt={slide.imageAlt}
                  fetchPriority={safeIndex === 0 ? 'high' : 'auto'}
                  loading={safeIndex === 0 ? 'eager' : 'lazy'}
                  decoding="async"
                  onError={() =>
                    setImgFailed((prev) => ({ ...prev, [slide.id]: true }))
                  }
                  className="w-full h-full object-cover object-center block"
                />
              ) : (
                <div className="w-full h-full bg-white/15" />
              )}
            </div>
            <i className="not-italic absolute text-[#FFE480] text-[22px] sm:text-[25px] top-[2%] start-[3%] leading-none z-10">
              ✦
            </i>
            <i className="not-italic absolute text-white text-[17px] sm:text-[19px] top-[76%] start-[92%] leading-none z-10">
              ✦
            </i>
          </div>
          </>
          )}
        </div>

        {/* Pagination Dots */}
        <div
          className="flex items-center justify-center gap-1.5 pt-2.5"
          role="tablist"
          aria-label="اختر شريحة"
        >
          {slides.map((s, idx) => {
            const active = idx === safeIndex;
            return (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={active}
                aria-label={`الشريحة ${idx + 1}`}
                onClick={() => goToSlide(idx)}
                className="relative h-[6px] rounded-[8px] border-0 p-0 cursor-pointer transition-all after:content-[''] after:absolute after:-inset-y-2 after:-inset-x-1"
                style={{
                  width: active ? '22px' : '6px',
                  background: active ? '#FFFFFF' : 'rgba(255,255,255,0.40)',
                }}
              />
            );
          })}
        </div>

        {/* Overlapping Floating Search Bar */}
        <div className="translate-y-1/2 relative z-20">
          <Suspense
            fallback={
              <HeaderSearchInput
                initialValue=""
                isMobileCompact={false}
                variant="hero"
                onSearch={(q) => router.push(q ? `/explore?q=${encodeURIComponent(q)}` : '/explore')}
              />
            }
          >
            <HeaderSearchSync variant="hero" />
          </Suspense>
        </div>
      </div>
    </section>
  );
}

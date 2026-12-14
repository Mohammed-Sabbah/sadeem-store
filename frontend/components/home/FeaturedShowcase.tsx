'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { IconChevronLeft, IconHeart, IconMapPin } from '@/components/ui/icons';
import { useWishlist } from '@/context/WishlistContext';
import { useToast } from '@/components/ui/toast';
import type { CatalogProduct } from '@/features/catalog/catalog.service';
import { SITE_BRAND } from '@/config/siteConfig';

interface FeaturedShowcaseProps {
  products?: CatalogProduct[];
  isLoading?: boolean;
}

export function FeaturedShowcase({ products = [], isLoading = false }: FeaturedShowcaseProps) {
  const { isWished, toggleWishlist } = useWishlist();
  const { success, error } = useToast();
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const showcaseItems = useMemo(() => {
    const inStock = products.filter((p) => p.inStock);
    const prioritized = [...inStock].sort((a, b) => {
      const aDiscount = a.originalPrice && a.originalPrice > a.price ? 1 : 0;
      const bDiscount = b.originalPrice && b.originalPrice > b.price ? 1 : 0;
      const aScore = (a.isFeatured ? 2 : 0) + aDiscount;
      const bScore = (b.isFeatured ? 2 : 0) + bDiscount;
      return bScore - aScore;
    });
    return prioritized.slice(0, 4);
  }, [products]);

  if (!isLoading && showcaseItems.length === 0) {
    return null;
  }

  return (
    <section
      className="max-w-[var(--container-max)] mx-auto px-3.5 sm:px-5 min-[801px]:px-8 py-4 sm:py-6 w-full font-almarai"
      aria-labelledby="showcase-head"
    >
      <div className="flex items-end justify-between gap-3 mb-3.5">
        <div>
          <h2
            id="showcase-head"
            className="font-alexandria text-[18px] min-[801px]:text-[21px] font-bold text-[var(--brand-dark)] leading-[1.4] m-0"
          >
            اختيارات تستاهل الطلب
          </h2>
          <p className="text-xs text-[var(--brand-muted)] mt-0.5 m-0">
            منتجات مختارة من متاجر المحافظة الوسطى جاهزة للتوصيل
          </p>
        </div>

        <Link
          href="/explore"
          className="inline-flex items-center gap-1 min-h-[44px] text-[13px] font-bold text-[var(--brand-primary)] hover:underline underline-offset-4 whitespace-nowrap no-underline shrink-0"
        >
          <span>عرض الكل</span>
          <IconChevronLeft size={16} aria-hidden="true" />
        </Link>
      </div>

      {isLoading && showcaseItems.length === 0 ? (
        <div className="flex sm:grid sm:grid-cols-2 lg:grid-cols-4 gap-3.5 overflow-x-auto scrollbar-none">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="min-w-[58vw] max-w-[230px] sm:min-w-0 sm:max-w-none aspect-[4/5] rounded-[22px] bg-[var(--brand-surface-alt)] animate-pulse shrink-0"
              aria-hidden="true"
            />
          ))}
        </div>
      ) : (
        <div className="flex sm:grid sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4 overflow-x-auto sm:overflow-visible scrollbar-none pb-1 snap-x snap-proximity">
          {showcaseItems.map((product) => {
            const wished = isWished(product.id);
            const imgSrc =
              failedImages[product.id] || !product.image?.trim()
                ? '/placeholder_product.svg'
                : product.image;

            return (
              <div
                key={product.id}
                className="group relative min-w-[58vw] max-w-[240px] sm:min-w-0 sm:max-w-none aspect-[4/5] rounded-[22px] overflow-hidden border border-[var(--brand-border)] bg-[#0D1230] shadow-[var(--shadow-card)] hover:shadow-[var(--shadow-hover)] transition-all duration-200 shrink-0 snap-start"
              >
                <Link
                  href={`/product/${product.id}`}
                  aria-label={`${product.title} — ${product.price} شيكل`}
                  className="block w-full h-full no-underline"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={imgSrc}
                    alt={product.title}
                    loading="lazy"
                    onError={() =>
                      setFailedImages((prev) => ({ ...prev, [product.id]: true }))
                    }
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />

                  {/* Deep Cosmic Navy Bottom Gradient Overlay */}
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-[#09121F]/95 via-[#09121F]/35 to-transparent"
                  />

                  {/* Top-Start Price Pill */}
                  <span className="absolute top-3 start-3 inline-flex items-center px-3 py-1 rounded-full bg-white/95 backdrop-blur-md text-[#0D1230] text-xs font-extrabold shadow-sm tabular-nums">
                    <bdi>{Number(product.price).toLocaleString('en-US')} ₪</bdi>
                  </span>

                  {/* Bottom Title + Store/Region */}
                  <div className="absolute inset-x-0 bottom-0 p-3.5 sm:p-4 text-right">
                    <h3 className="font-alexandria text-[15px] sm:text-base font-bold text-white leading-[1.35] line-clamp-2 m-0">
                      {product.title}
                    </h3>
                    <p className="mt-1 m-0 text-[11.5px] text-[#DCE3FA] inline-flex items-center gap-1 truncate max-w-full">
                      <IconMapPin size={12} className="text-[#1AB09D] shrink-0" aria-hidden="true" />
                      <span className="truncate">
                        {product.isAnonymousVendor
                          ? 'توريد مباشر عبر سَدِيم'
                          : product.vendor?.name || product.vendor?.city || SITE_BRAND.defaultRegionLabel}
                      </span>
                    </p>
                  </div>
                </Link>

                {/* Top-End Wishlist Toggle */}
                <button
                  type="button"
                  onClick={async (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    const res = await toggleWishlist(product);
                    if (!res.success) {
                      error(res.message || 'تعذر تحديث المفضلة');
                      return;
                    }
                    success(
                      res.added ? 'أضيف إلى المفضلة' : 'أزيل من المفضلة',
                      product.title
                    );
                  }}
                  aria-label={`${wished ? 'إزالة' : 'إضافة'} ${product.title} ${wished ? 'من' : 'إلى'} المفضلة`}
                  aria-pressed={wished}
                  className="absolute top-2 end-2 z-10 w-10 h-10 rounded-full bg-[#0D1230]/55 hover:bg-[#0D1230]/80 backdrop-blur-md border border-white/25 text-white flex items-center justify-center cursor-pointer transition-colors"
                >
                  <IconHeart
                    size={17}
                    filled={wished}
                    className={wished ? 'text-[#FF5A79]' : 'text-white'}
                    aria-hidden="true"
                  />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

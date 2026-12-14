'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { IconZap } from '@/components/ui/icons';
import { SectionHeader } from '@/components/home/SectionHeader';
import type { CatalogProduct } from '@/features/catalog/catalog.service';

interface BudgetDealsSectionProps {
  products?: CatalogProduct[];
  isLoading?: boolean;
}

type BudgetCap = 30 | 75 | 150 | null;

const BUDGET_PILLS: { id: string; label: string; cap: BudgetCap }[] = [
  { id: 'under-30', label: 'أقل من 30 ₪', cap: 30 },
  { id: 'under-75', label: 'أقل من 75 ₪', cap: 75 },
  { id: 'under-150', label: 'أقل من 150 ₪', cap: 150 },
  { id: 'all', label: 'بدون حدود', cap: null },
];

export function BudgetDealsSection({ products = [], isLoading = false }: BudgetDealsSectionProps) {
  const [selectedCap, setSelectedCap] = useState<BudgetCap>(75);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const filteredProducts = useMemo(() => {
    const available = products.filter((p) => p.inStock && Number(p.price) > 0);
    const matching =
      selectedCap === null
        ? available
        : available.filter((p) => Number(p.price) <= selectedCap);

    // Prioritize discounted items and lowest price within the chosen cap
    return [...matching]
      .sort((a, b) => {
        const aDisc = a.originalPrice && a.originalPrice > a.price ? 1 : 0;
        const bDisc = b.originalPrice && b.originalPrice > b.price ? 1 : 0;
        if (bDisc !== aDisc) return bDisc - aDisc;
        return Number(a.price) - Number(b.price);
      })
      .slice(0, 6);
  }, [products, selectedCap]);

  if (!isLoading && products.length === 0) {
    return null;
  }

  return (
    <section
      className="max-w-[var(--container-max)] mx-auto px-3.5 sm:px-5 min-[801px]:px-8 w-full font-almarai"
      aria-labelledby="budget-head"
    >
      <SectionHeader
        id="budget-head"
        title="اختيارات على قد ميزانيتك"
        subtitle="اختر الميزانية المناسبة ونعرض لك أفضل المتوفر"
        href="/explore"
        linkLabel="عرض الكل"
        accentClass="bg-white text-[var(--brand-trust)] border-[var(--brand-trust-border)]"
        icon={<IconZap size={18} />}
      />

      {/* Budget Filter Pills (Active Deep Cosmic Navy pill matching reference) */}
      <div className="flex items-center gap-2 overflow-x-auto scrollbar-none pb-2 mb-3.5">
        {BUDGET_PILLS.map((pill) => {
          const active = selectedCap === pill.cap;
          return (
            <button
              key={pill.id}
              type="button"
              aria-pressed={active}
              onClick={() => setSelectedCap(pill.cap)}
              className={`min-h-[38px] px-4 rounded-full text-xs sm:text-[13px] font-extrabold whitespace-nowrap border transition-all cursor-pointer shrink-0 ${
                active
                  ? 'bg-[#0D1230] text-white border-[#0D1230] shadow-sm'
                  : 'bg-white text-[var(--brand-dark)] border-[var(--brand-border)] hover:border-[var(--brand-primary-border)]'
              }`}
            >
              {pill.label}
            </button>
          );
        })}
      </div>

      {isLoading && products.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 sm:gap-3.5">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-[84px] rounded-[18px] bg-white border border-[var(--brand-border)] animate-pulse"
              aria-hidden="true"
            />
          ))}
        </div>
      ) : filteredProducts.length === 0 ? (
        <div className="rounded-[18px] bg-white border border-[var(--brand-border)] p-5 text-center">
          <p className="text-xs sm:text-sm font-bold text-[var(--brand-dark)] m-0 mb-2">
            لا توجد منتجات ضمن هذه الميزانية حالياً
          </p>
          <button
            type="button"
            onClick={() => setSelectedCap(null)}
            className="inline-flex items-center justify-center min-h-[38px] px-4 rounded-full bg-[var(--brand-primary)] text-white text-xs font-bold border-0 cursor-pointer"
          >
            عرض جميع الأسعار
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 sm:gap-3.5">
          {filteredProducts.map((product) => {
            const hasDiscount =
              typeof product.originalPrice === 'number' &&
              product.originalPrice > product.price &&
              product.price > 0;
            const discountPct = hasDiscount
              ? Math.round(
                  ((product.originalPrice! - product.price) / product.originalPrice!) * 100
                )
              : 0;
            const imgSrc =
              failedImages[product.id] || !product.image?.trim()
                ? '/placeholder_product.svg'
                : product.image;

            return (
              <Link
                key={product.id}
                href={`/product/${product.id}`}
                className="group rounded-[18px] bg-white border border-[var(--brand-border)] hover:border-[var(--brand-primary-border)] shadow-[var(--shadow-subtle)] hover:shadow-[var(--shadow-card)] p-2.5 sm:p-3 flex items-center justify-between gap-3 no-underline transition-all"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-16 h-16 rounded-[14px] bg-[var(--brand-bg)] border border-[var(--brand-border-subtle)] p-1 overflow-hidden shrink-0">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={imgSrc}
                      alt={product.title}
                      loading="lazy"
                      onError={() =>
                        setFailedImages((prev) => ({ ...prev, [product.id]: true }))
                      }
                      className="w-full h-full object-contain transition-transform duration-200 group-hover:scale-105"
                    />
                  </div>

                  <div className="min-w-0">
                    <h3 className="font-almarai text-[13.5px] sm:text-sm font-extrabold text-[var(--brand-dark)] group-hover:text-[var(--brand-primary)] truncate m-0">
                      {product.title}
                    </h3>
                    <p className="text-[11.5px] text-[var(--brand-muted)] mt-0.5 m-0 truncate">
                      {product.isAnonymousVendor
                        ? 'توريد مباشر عبر سَدِيم'
                        : product.vendor?.name || 'متجر محلي'}
                      {product.category ? ` · ${product.category}` : ''}
                    </p>
                  </div>
                </div>

                <div className="shrink-0 flex flex-col items-end gap-1">
                  <strong className="text-[15px] sm:text-base font-extrabold text-[var(--brand-dark)] tabular-nums whitespace-nowrap">
                    <bdi>{Number(product.price).toLocaleString('en-US')} ₪</bdi>
                  </strong>
                  {hasDiscount && discountPct > 0 ? (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[var(--brand-trust-soft)] border border-[var(--brand-trust-border)] text-[var(--brand-trust)] text-[10.5px] font-extrabold tabular-nums">
                      -{discountPct}%
                    </span>
                  ) : (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] text-[10.5px] font-bold">
                      متوفر
                    </span>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}

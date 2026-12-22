'use client';

import { productImageUrl } from '@/shared/lib/productImages';
import React, { useState } from 'react';
import Link from 'next/link';
import { SectionHeader } from '@/components/home/SectionHeader';
import { IconPlus, IconStar } from '@/components/ui/icons';
import { useCart } from '@/context/CartContext';
import { useToast } from '@/components/ui/toast';
import type { CatalogProduct, CatalogStore } from '@/features/catalog/catalog.service';
import { isRestaurantOpenNow } from '@/features/store/utils/restaurantHours';

interface MealsStripProps {
  meals?: CatalogProduct[];
  restaurants?: CatalogStore[];
  isLoading?: boolean;
  tone?: 'light' | 'dark';
}

const DEFAULT_MEAL_IMAGE = '/images/meals/shawarma.jpg';

export function MealsStrip({
  meals = [],
  restaurants = [],
  isLoading = false,
  tone = 'light',
}: MealsStripProps) {
  const { addToCart, openQuickCart } = useCart();
  const { success, error } = useToast();
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [addingId, setAddingId] = useState<string | null>(null);
  const displayMeals = meals.slice(0, 8);

  const handleQuickAdd = async (e: React.MouseEvent, meal: CatalogProduct, restaurantOpen: boolean) => {
    e.preventDefault();
    e.stopPropagation();
    if (!restaurantOpen || !meal.inStock) {
      error(
        'غير متوفر حالياً',
        !restaurantOpen ? 'المطعم مغلق حالياً' : 'هذه الوجبة غير متوفرة حالياً'
      );
      return;
    }
    if (addingId === meal.id) return;
    const firstVariantId =
      meal.variantId ||
      meal.variants.find((v) => (Number(v.stock) || 0) > 0)?._id ||
      meal.variants[0]?._id;
    setAddingId(meal.id);
    try {
      const res = await addToCart(meal, 1, undefined, undefined, firstVariantId);
      if (res.success) {
        success('أضيف إلى السلة', meal.title, {
          label: 'عرض السلة',
          onClick: () => openQuickCart(),
        });
      } else {
        error(res.message || 'تعذر حفظ السلة');
      }
    } finally {
      setAddingId(null);
    }
  };

  return (
    <section
      id="meals"
      className="w-[91%] max-w-[var(--container-max)] mx-auto"
      aria-labelledby="meals-head"
    >
      <SectionHeader
        id="meals-head"
        title="وجبات المطاعم"
        href="/explore?type=restaurant"
        linkLabel="عرض الكل"
        tone={tone}
      />

      {isLoading && meals.length === 0 ? (
        <div className="flex gap-[11px] overflow-hidden pb-1">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="w-[78%] min-[701px]:w-[calc((100%-22px)/3)] shrink-0 rounded-[15px] border border-[#E7E7EF] bg-white p-3 flex items-center gap-3 animate-pulse"
              aria-hidden="true"
            >
              <div className="w-[79px] min-[1024px]:w-[105px] aspect-square rounded-[12px] bg-[#EEEFF7] shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="h-3.5 w-3/4 rounded bg-[#EEEFF7]" />
                <div className="h-3 w-1/2 rounded bg-[#EEEFF7]" />
                <div className="h-4 w-1/3 rounded bg-[#EEEFF7]" />
              </div>
            </div>
          ))}
        </div>
      ) : displayMeals.length > 0 ? (
        <div className="flex gap-[11px] overflow-x-auto scrollbar-none pb-1 snap-x snap-proximity">
          {displayMeals.map((meal) => {
            const imgSrc = failedImages[meal.id]
              ? DEFAULT_MEAL_IMAGE
              : meal.image || DEFAULT_MEAL_IMAGE;
            const restaurantOpen = isRestaurantOpenNow(meal.vendor);
            const hasRating =
              typeof meal.rating === 'number' &&
              Number.isFinite(meal.rating) &&
              meal.rating > 0;

            return (
              <article
                key={meal.id}
                className="w-[78%] min-[701px]:w-[calc((100%-22px)/3)] shrink-0 snap-start bg-white border border-[#E7E7EF] hover:border-[#D8D4F9] rounded-[15px] p-3 min-[1024px]:p-[14px] flex items-center gap-3 min-[1024px]:gap-[17px] shadow-[0_2px_3px_rgba(34,28,81,0.015)] transition-all"
              >
                <Link
                  href={`/product/${meal.id}`}
                  aria-label={meal.title}
                  className="w-[79px] min-[701px]:w-[80px] min-[1024px]:w-[105px] aspect-square rounded-[12px] overflow-hidden bg-[#F6F6F8] shrink-0 block"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={productImageUrl(imgSrc, 'card')}
                    alt={meal.title}
                    loading="lazy"
                    onError={() =>
                      setFailedImages((prev) => ({ ...prev, [meal.id]: true }))
                    }
                    className={`w-full h-full object-cover ${
                      !restaurantOpen ? 'opacity-65' : ''
                    }`}
                  />
                </Link>

                <div className="flex-1 min-w-0">
                  <Link href={`/product/${meal.id}`} className="no-underline text-inherit">
                    <h3 className="text-[13px] min-[701px]:text-[12px] min-[1024px]:text-[16px] font-bold text-[#151731] hover:text-[var(--brand-primary)] transition-colors line-clamp-1 m-0">
                      {meal.title}
                    </h3>
                  </Link>

                  <Link
                    href={meal.vendor?.id ? `/store/${meal.vendor.id}` : `/product/${meal.id}`}
                    className="flex items-center gap-1 text-[11px] min-[1024px]:text-[13px] text-[#66697E] mt-1 mb-2.5 no-underline truncate hover:text-[var(--brand-primary)] transition-colors"
                  >
                    <span className="truncate">{meal.vendor?.name || 'مطعم مشارك'}</span>
                    {!restaurantOpen ? (
                      <span className="text-rose-600 font-bold shrink-0">· مغلق</span>
                    ) : hasRating ? (
                      <span className="inline-flex items-center gap-0.5 shrink-0">
                        <span>· {meal.rating?.toFixed(1)}</span>
                        <IconStar size={11} className="text-[#E9A01E]" aria-hidden="true" />
                      </span>
                    ) : null}
                  </Link>

                  <div className="flex items-center justify-between gap-2 text-[14px]">
                    <b className="font-bold text-[#151731] tabular-nums whitespace-nowrap">
                      <bdi>{Number(meal.price).toLocaleString('en-US')} ₪</bdi>
                    </b>

                    <button
                      type="button"
                      disabled={addingId === meal.id}
                      onClick={(e) => void handleQuickAdd(e, meal, restaurantOpen)}
                      aria-label={`أضف ${meal.title}`}
                      className={`relative w-[30px] h-[30px] rounded-full grid place-items-center border-0 cursor-pointer transition-transform active:scale-95 after:content-[''] after:absolute after:-inset-1.5 ${
                        !restaurantOpen || !meal.inStock
                          ? 'bg-[#EEEEF4] text-[#787E92]'
                          : 'bg-[#F47C21] hover:bg-[#E06A12] text-white'
                      }`}
                    >
                      <IconPlus size={16} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="rounded-[15px] border border-[#E7E7EF] bg-white px-4 py-4 flex items-center justify-between gap-3">
          <p className="text-[12.5px] font-bold text-[#151731] m-0">
            {restaurants.length > 0
              ? 'تتوفر مطاعم مسجّلة، وبانتظار نشر أولى الوجبات.'
              : 'لا توجد وجبات مطاعم منشورة حالياً.'}
          </p>
          <Link
            href={restaurants.length > 0 ? '/explore?tab=stores&type=restaurant' : '/merchant/join'}
            className="inline-flex items-center justify-center min-h-[38px] px-4 rounded-full bg-[var(--brand-primary)] text-white text-xs font-bold no-underline shrink-0 transition-colors"
          >
            {restaurants.length > 0 ? 'تصفح المطاعم' : 'سجّل مطعمك'}
          </Link>
        </div>
      )}
    </section>
  );
}

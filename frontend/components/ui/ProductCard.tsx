'use client';

import { productImageUrl } from '@/shared/lib/productImages';
import React, { useState } from 'react';
import Link from 'next/link';
import type { Product } from '@/types';
import type { CatalogProduct } from '@/features/catalog/catalog.service';
import { useCart } from '@/context/CartContext';
import { useWishlist } from '@/context/WishlistContext';
import { useToast } from '@/components/ui/toast';
import { isRestaurantOpenNow, isRestaurantStore } from '@/features/store/utils/restaurantHours';
import {
  IconHeart,
  IconShoppingBag,
  IconStar,
  IconStore,
  IconChevronLeft,
} from '@/components/ui/icons';

interface ProductCardProps {
  product: Product | CatalogProduct;
  hideVendor?: boolean;
  isWishlistPage?: boolean;
  showWishlist?: boolean;
  onRemoveFromWishlist?: (productId: string) => void;
}

const SWATCH_HEX_MAP: Record<string, string> = {
  زيتوني: '#565A33',
  طيني: '#A65F3C',
  أسود: '#1E1F29',
  رمادي: '#717481',
  أبيض: '#FFFFFF',
  رملي: '#D6C6B2',
  بيج: '#E6DCCB',
  بني: '#6E4730',
  كحلي: '#1F2A44',
  أزرق: '#2563EB',
  أخضر: '#15803D',
  أحمر: '#B91C1C',
  وردي: '#DB2777',
  بنفسجي: '#7253E8',
  عسلي: '#B8621B',
  ذهبي: '#B08D57',
};

function isCatalogProduct(product: Product | CatalogProduct): product is CatalogProduct {
  return 'variants' in product && Array.isArray(product.variants);
}

export function ProductCard({
  product,
  hideVendor = false,
  isWishlistPage = false,
  showWishlist = true,
  onRemoveFromWishlist,
}: ProductCardProps) {
  const { addToCart, openQuickCart } = useCart();
  const { isWished: checkIsWished, toggleWishlist } = useWishlist();
  const { success, error } = useToast();
  const isWished = checkIsWished(product.id);
  const [imgFailed, setImgFailed] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [activeColor, setActiveColor] = useState<string | null>(null);

  const catalogProduct = isCatalogProduct(product) ? product : null;
  const isRestaurantProduct = isRestaurantStore(product.vendor);
  const availableVariants = catalogProduct
    ? catalogProduct.variants.filter(
        (v) => isRestaurantProduct || (Number(v.stock) || 0) > 0
      )
    : [];
  const hasOptions = catalogProduct
    ? !catalogProduct.isSimple && catalogProduct.variants.length > 0
    : false;
  const optionCount =
    availableVariants.length > 0
      ? availableVariants.length
      : catalogProduct?.variants.length ?? 0;

  // Determine lowest priced available variant cleanly
  const minAvailableVariant =
    availableVariants
      .filter((v) => Number(v.price) > 0)
      .sort((a, b) => Number(a.price) - Number(b.price))[0] ||
    catalogProduct?.variants[0] ||
    null;

  const priceSet = new Set(
    availableVariants.map((v) => v.price).filter((p) => Number.isFinite(p) && p > 0)
  );
  const priceVaries = hasOptions && priceSet.size > 1;
  const displayPrice =
    priceSet.size > 0 ? Math.min(...priceSet) : product.price;

  const compareAtPrice =
    minAvailableVariant?.compareAtPrice ?? product.originalPrice ?? null;
  const hasDiscount =
    typeof compareAtPrice === 'number' &&
    compareAtPrice > displayPrice &&
    displayPrice > 0;
  const discountPercent = hasDiscount
    ? Math.round(((compareAtPrice - displayPrice) / compareAtPrice) * 100)
    : 0;

  const optionsLabel =
    optionCount === 1
      ? 'خيار واحد'
      : optionCount === 2
      ? 'خياران متاحان'
      : `${optionCount} خيارات متاحة`;

  const hasRating =
    typeof product.rating === 'number' &&
    Number.isFinite(product.rating) &&
    product.rating > 0 &&
    (product.reviewsCount ?? 0) > 0;

  const totalStock = catalogProduct?.stock ?? (product.inStock ? 99 : 0);
  const isLowStock = !isRestaurantProduct && product.inStock && totalStock > 0 && totalStock <= 5;

  const colorEntries = catalogProduct
    ? Object.entries(catalogProduct.colorImageMap || {})
    : [];
  const gallery =
    catalogProduct?.gallery || product.gallery || [];
  const baseImage =
    (product.image && product.image.trim()) || '/placeholder_product.svg';
  const secondaryImage =
    gallery.find((src) => src && src !== baseImage) || null;
  const activeColorImage =
    activeColor && catalogProduct?.colorImageMap?.[activeColor]
      ? catalogProduct.colorImageMap[activeColor]
      : null;

  const displayImage =
    activeColorImage ||
    (isHovered && secondaryImage ? secondaryImage : baseImage);

  const handleAddToCart = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!product.inStock || isAdding) return;

    setIsAdding(true);
    try {
      const result = await addToCart(
        product,
        1,
        undefined,
        undefined,
        product.variantId
      );
      if (result.success) {
        success('أضيف إلى السلة', product.title, {
          label: 'عرض السلة',
          onClick: () => openQuickCart(),
        });
      } else {
        error(result.message || 'تعذر حفظ السلة');
      }
    } finally {
      setIsAdding(false);
    }
  };
  const handleToggleWish = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (isWishlistPage && onRemoveFromWishlist) {
      onRemoveFromWishlist(product.id);
      return;
    }
    const res = await toggleWishlist(product);
    if (!res.success) {
      error(res.message || '\u062a\u0639\u0630\u0631 \u062a\u062d\u062f\u064a\u062b \u0627\u0644\u0645\u0641\u0636\u0644\u0629');
      return;
    }
    success(
      res.added ? '\u0623\u0636\u064a\u0641 \u0625\u0644\u0649 \u0627\u0644\u0645\u0641\u0636\u0644\u0629' : '\u0623\u0632\u064a\u0644 \u0645\u0646 \u0627\u0644\u0645\u0641\u0636\u0644\u0629',
      product.title
    );
  };

  const activeWish = isWishlistPage ? true : isWished;
  const productHref = `/product/${product.id}`;

  return (
    <article
      className="group min-w-0 bg-white border border-[#EEEEF4] hover:border-[#D8D4F9] rounded-[20px] p-[7px] flex flex-col text-right transition-all duration-200 shadow-[0_3px_12px_rgba(33,28,75,0.03)] hover:shadow-[0_10px_24px_rgba(33,28,75,0.08)]"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {/* V6 Studio Image Stage (1:1 aspect ratio) */}
      <div className="relative aspect-square shrink-0 w-full overflow-hidden rounded-[14px] bg-[#F6F6F8]">
        <Link
          href={productHref}
          className="block w-full h-full p-2 focus-visible:outline-2 focus-visible:outline-brand-primary focus-visible:-outline-offset-2"
          aria-label={`تفاصيل ${product.title}`}
        >
          {!imgFailed ? (
            <img
              className="w-full h-full object-contain transition-transform duration-300 group-hover:scale-[1.04]"
              src={productImageUrl(displayImage, 'card')}
              alt={product.title}
              width={400}
              height={400}
              loading="lazy"
              decoding="async"
              onError={() => setImgFailed(true)}
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center p-4 text-center text-xs text-brand-muted">
              الصورة غير متوفرة
            </div>
          )}
        </Link>

        {/* Out-of-stock overlay */}
        {!product.inStock && (
          <div className="absolute inset-0 bg-white/75 backdrop-blur-[2px] flex items-center justify-center pointer-events-none">
            <span className="px-3 py-1 rounded-full bg-[#171931] text-white text-[11px] font-bold shadow-xs">
              نفد المخزون
            </span>
          </div>
        )}

        {/* Top-Start Discount / Featured Badge */}
        <div className="absolute top-2 start-2 z-10 flex flex-col items-start gap-1 max-w-[calc(100%-46px)] pointer-events-none">
          {hasDiscount && discountPercent > 0 && (
            <span
              dir="ltr"
              className="inline-flex items-center px-2 py-0.5 rounded-[24px] bg-[#147964] text-white text-[10px] font-semibold tabular-nums"
            >
              −{discountPercent}%
            </span>
          )}
          {product.isFeatured && !hasDiscount && (
            <span className="inline-flex items-center px-2 py-0.5 rounded-[24px] bg-[#171931]/85 text-[#FFCF59] backdrop-blur-xs text-[10px] font-semibold">
              مميز
            </span>
          )}
        </div>

        {/* Option Count Chip (for products with multiple variants) */}
        {hasOptions && product.inStock && optionCount > 0 && (
          <span className="absolute bottom-2 start-2 z-10 max-w-[calc(100%-16px)] truncate pointer-events-none px-2 py-0.5 rounded-full bg-white/95 backdrop-blur-xs border border-[#EEEEF4] text-[#151731] text-[10px] font-semibold shadow-2xs">
            {optionsLabel}
          </span>
        )}

        {/* V6 Circular Heart Toggle */}
        {showWishlist && (
          <button
            type="button"
            className="absolute top-0.5 end-0.5 z-10 w-[40px] h-[40px] grid place-items-center bg-transparent border-0 cursor-pointer group/fav"
            aria-label={
              isWishlistPage
                ? `إزالة ${product.title} من المفضلة`
                : `${activeWish ? 'إزالة' : 'إضافة'} ${product.title} ${activeWish ? 'من' : 'إلى'} المفضلة`
            }
            aria-pressed={activeWish}
            onClick={handleToggleWish}
          >
            <span
              className={`w-[30px] h-[30px] rounded-full shadow-[0_2px_7px_rgba(20,19,55,0.08)] flex items-center justify-center transition-all ${
                activeWish
                  ? 'bg-white text-[#EC466D] scale-105'
                  : 'bg-white/95 text-[#292842] group-hover/fav:text-[#EC466D]'
              }`}
            >
              <IconHeart size={16} filled={activeWish} aria-hidden="true" />
            </span>
          </button>
        )}
      </div>

      {/* Product Body */}
      <div className="px-1 min-[801px]:px-2 pt-2.5 pb-1 flex flex-col flex-1 min-w-0 gap-1">
        {/* Title */}
        <h3 className="m-0 text-[13px] min-[801px]:text-[15px] font-bold leading-[1.55] text-[#151731]">
          <Link
            href={productHref}
            title={product.title}
            className="block line-clamp-2 min-h-[3.1em] text-inherit hover:text-[var(--brand-primary)] transition-colors no-underline"
          >
            {product.title}
          </Link>
        </h3>

        {/* Store / Vendor Row */}
        {!hideVendor && <p
          className="m-0 text-[11px] min-[801px]:text-[12.5px] leading-[1.45] text-[#63687C] truncate flex items-center gap-1"
          title={
            product.isAnonymousVendor
              ? 'توريد مباشر عبر سَدِيم'
              : product.vendor?.name
          }
        >
          {product.isAnonymousVendor ? (
            <span className="text-[#147964] font-semibold">
              توريد مباشر عبر سَدِيم
            </span>
          ) : (
            <>
              <IconStore size={13} className="shrink-0 opacity-80" aria-hidden="true" />
              {isRestaurantStore(product.vendor) && (
                <span
                  className={`inline-block w-1.5 h-1.5 rounded-full shrink-0 ${
                    isRestaurantOpenNow(product.vendor) ? 'bg-emerald-500' : 'bg-rose-500'
                  }`}
                />
              )}
              <span className="truncate">
                {product.vendor?.name || 'متجر محلي'}
              </span>
            </>
          )}
        </p>}

        {/* Color Swatches Preview (when product has >= 2 colors) */}
        {colorEntries.length > 1 && (
          <div className="flex items-center gap-1.5 pt-0.5 min-h-[18px]">
            {colorEntries.slice(0, 4).map(([colorName]) => {
              const hex = SWATCH_HEX_MAP[colorName] || '#9CA3AF';
              const isSelected = activeColor === colorName;
              return (
                <button
                  key={colorName}
                  type="button"
                  title={colorName}
                  aria-label={`معاينة لون ${colorName}`}
                  aria-pressed={isSelected}
                  onMouseEnter={() => {
                    setImgFailed(false);
                    setActiveColor(colorName);
                  }}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setImgFailed(false);
                    setActiveColor((prev) =>
                      prev === colorName ? null : colorName
                    );
                  }}
                  style={{ backgroundColor: hex }}
                  className={`w-3.5 h-3.5 rounded-full border transition-transform cursor-pointer p-0 ${
                    isSelected
                      ? 'ring-2 ring-brand-primary ring-offset-1 border-brand-primary scale-110'
                      : 'border-brand-border hover:scale-110'
                  }`}
                />
              );
            })}
            {colorEntries.length > 4 && (
              <span className="text-[10px] text-brand-muted font-bold">
                +{colorEntries.length - 4}
              </span>
            )}
          </div>
        )}

        {/* Signal Row (Rating or Low Stock) */}
        {(hasRating || isLowStock) && (
          <div className="h-[18px] flex items-center text-[11px] leading-[1.3] whitespace-nowrap truncate">
            {hasRating ? (
              <span
                className="inline-flex items-center gap-1 text-[#63687C]"
                aria-label={`التقييم ${product.rating?.toFixed(1)} من 5، من ${product.reviewsCount} مراجعة`}
              >
                <IconStar size={11} className="text-[#E9A01E] shrink-0" aria-hidden="true" />
                <bdi className="font-bold text-[#151731] tabular-nums">
                  {product.rating?.toFixed(1)}
                </bdi>
                <span className="tabular-nums">(<bdi>{product.reviewsCount}</bdi>)</span>
              </span>
            ) : (
              <span className="text-[var(--brand-warning)] font-semibold">
                متبقٍ {totalStock} فقط
              </span>
            )}
          </div>
        )}

        {/* Buy Area: V6 Price + Dark Pill CTA */}
        <div className="mt-auto pt-2.5 flex items-center justify-between gap-1.5">
          <div className="flex-1 min-w-0 leading-[1.35]">
            {priceVaries && (
              <span className="text-[10px] text-[#63687C] font-medium block">من</span>
            )}
            <strong className="block text-[15px] min-[801px]:text-[18px] font-extrabold text-[#12152C] tabular-nums whitespace-nowrap">
              <bdi>{displayPrice.toLocaleString('en-US')} ₪</bdi>
            </strong>
            {hasDiscount && compareAtPrice && (
              <del
                className="block text-[10px] leading-[1.2] text-[#787E92] font-normal tabular-nums whitespace-nowrap"
                aria-label={`السعر السابق ${compareAtPrice} شيكل`}
              >
                <bdi>{compareAtPrice.toLocaleString('en-US')} ₪</bdi>
              </del>
            )}
          </div>

          {!product.inStock ? (
            <button
              type="button"
              disabled
              className="shrink-0 h-[35px] min-[801px]:h-[38px] px-3 rounded-[24px] border border-[#EEEEF4] bg-[#F6F6F8] text-[#787E92] text-[11px] font-bold cursor-not-allowed"
            >
              نفد
            </button>
          ) : isRestaurantStore(product.vendor) && !isRestaurantOpenNow(product.vendor) ? (
            <Link
              href={productHref}
              className="shrink-0 inline-flex items-center justify-center h-[35px] min-[801px]:h-[38px] px-3 rounded-[24px] border border-rose-200 bg-rose-50 text-rose-700 text-[11px] font-bold no-underline"
            >
              مغلق
            </Link>
          ) : hasOptions ? (
            <Link
              href={productHref}
              aria-label={`عرض خيارات ${product.title}`}
              className="shrink-0 inline-flex items-center justify-center gap-1 h-[35px] min-[801px]:h-[38px] px-3 min-[801px]:px-3.5 rounded-[24px] bg-[#171931] hover:bg-[var(--brand-primary)] text-white text-[11px] min-[801px]:text-[13px] font-semibold transition-colors no-underline"
            >
              <span>عرض</span>
              <IconChevronLeft size={14} className="shrink-0" aria-hidden="true" />
            </Link>
          ) : (
            <button
              type="button"
              disabled={isAdding}
              onClick={handleAddToCart}
              aria-label={`أضف للسلة: ${product.title}`}
              className="shrink-0 inline-flex items-center justify-center gap-1 h-[35px] min-[801px]:h-[38px] px-[11px] min-[801px]:px-[15px] rounded-[24px] bg-[#171931] hover:bg-[var(--brand-primary)] active:scale-95 text-white text-[11px] min-[801px]:text-[13px] font-semibold transition-all cursor-pointer disabled:opacity-60 border-0"
            >
              <IconShoppingBag size={14} className="shrink-0" aria-hidden="true" />
              <span>أضف</span>
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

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
  IconChevronLeft,
} from '@/components/ui/icons';

interface ProductCardProps {
  product: Product | CatalogProduct;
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
      className="group min-w-0 bg-white border border-[var(--brand-border)] hover:border-[var(--brand-primary-border)] rounded-[22px] overflow-hidden flex flex-col text-right transition-all duration-200 shadow-[0_4px_18px_rgba(13,18,48,0.05)] hover:shadow-[0_14px_30px_rgba(13,18,48,0.10)] hover:-translate-y-0.5"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {/* Inset Studio Thumbnail Stage (1:1 aspect ratio) */}
      <div className="p-2 pb-0">
        <div className="relative aspect-square shrink-0 w-full overflow-hidden rounded-[16px] bg-[var(--brand-bg)] border border-[var(--brand-border-subtle)]">
          <Link
            href={productHref}
            className="block w-full h-full p-2 focus-visible:outline-2 focus-visible:outline-brand-primary focus-visible:-outline-offset-2"
            aria-label={`تفاصيل ${product.title}`}
          >
            {!imgFailed ? (
              <img
                className="w-full h-full object-contain transition-transform duration-300 group-hover:scale-[1.05]"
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
              <span className="px-3 py-1 rounded-full bg-[#0D1230] text-white text-[11px] font-extrabold shadow-xs">
                نفد المخزون
              </span>
            </div>
          )}

          {/* Top-Start Badges Stack: Discount + Featured */}
          <div className="absolute top-2 start-2 z-10 flex flex-col items-start gap-1 max-w-[calc(100%-48px)] pointer-events-none">
            {hasDiscount && discountPercent > 0 && (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[var(--brand-trust)] text-white text-[10.5px] font-extrabold shadow-xs tabular-nums">
                خصم {discountPercent}%
              </span>
            )}
            {product.isFeatured && !hasDiscount && (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#0D1230]/85 text-[#FFCF5C] backdrop-blur-sm text-[10.5px] font-extrabold shadow-xs">
                الأكثر طلباً
              </span>
            )}
          </div>

          {/* Option Count Chip (for products with multiple variants) */}
          {hasOptions && product.inStock && optionCount > 0 && (
            <span className="absolute bottom-2 start-2 z-10 max-w-[calc(100%-16px)] truncate pointer-events-none px-2.5 py-0.5 rounded-full bg-white/95 backdrop-blur-sm border border-[var(--brand-border)] text-[#0D1230] text-[10px] font-extrabold shadow-xs">
              {optionsLabel}
            </span>
          )}

          {/* Wishlist Toggle (44x44 touch target) */}
          {showWishlist && (
            <button
              type="button"
              className="absolute top-0.5 end-0.5 z-10 w-[42px] h-[42px] grid place-items-center bg-transparent border-0 cursor-pointer group/fav"
              aria-label={
                isWishlistPage
                  ? `إزالة ${product.title} من المفضلة`
                  : `${activeWish ? 'إزالة' : 'إضافة'} ${product.title} ${activeWish ? 'من' : 'إلى'} المفضلة`
              }
              aria-pressed={activeWish}
              onClick={handleToggleWish}
            >
              <span
                className={`w-8 h-8 rounded-full border shadow-xs flex items-center justify-center transition-all ${
                  activeWish
                    ? 'bg-[var(--brand-rose-soft)] border-[var(--brand-rose)] text-[var(--brand-rose)] scale-105'
                    : 'bg-white/95 border-[var(--brand-border)] text-[var(--brand-muted)] group-hover/fav:text-[var(--brand-rose)] group-hover/fav:border-[var(--brand-rose-border)]'
                }`}
              >
                <IconHeart size={15} filled={activeWish} aria-hidden="true" />
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Product Body */}
      <div className="p-3 min-[801px]:p-3.5 pt-2.5 flex flex-col flex-1 min-w-0 gap-1.5">
        {/* Title */}
        <h3 className="m-0 font-almarai text-[13px] min-[801px]:text-[14px] font-extrabold leading-[1.5] text-[#0D1230]">
          <Link
            href={productHref}
            title={product.title}
            className="block line-clamp-2 min-h-[3em] text-inherit hover:text-[var(--brand-primary)] transition-colors no-underline"
          >
            {product.title}
          </Link>
        </h3>

        {/* Store / Vendor Row */}
        <p
          className="m-0 text-[11px] leading-[1.5] text-[var(--brand-muted)] truncate flex items-center gap-1"
          title={
            product.isAnonymousVendor
              ? 'توريد مباشر عبر سَدِيم'
              : product.vendor?.name
          }
        >
          {product.isAnonymousVendor ? (
            <span className="text-[var(--brand-trust)] font-bold">
              توريد مباشر عبر سَدِيم
            </span>
          ) : (
            <>
              {isRestaurantStore(product.vendor) && (
                <span
                  className={`inline-block w-1.5 h-1.5 rounded-full shrink-0 ${
                    isRestaurantOpenNow(product.vendor) ? 'bg-emerald-500' : 'bg-rose-500'
                  }`}
                />
              )}
              <span className="truncate">
                {product.vendor?.name || 'متجر محلي'}
                {product.vendor?.city ? ` · ${product.vendor.city}` : ''}
              </span>
            </>
          )}
        </p>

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

        {/* Fixed-Height Signal Row (Rating -> Low Stock -> Featured -> Category) */}
        <div className="h-[20px] min-h-[20px] flex items-center text-[11px] leading-[1.4] whitespace-nowrap truncate">
          {hasRating ? (
            <span
              className="inline-flex items-center gap-1 text-[var(--brand-muted)]"
              aria-label={`التقييم ${product.rating?.toFixed(1)} من 5، من ${product.reviewsCount} مراجعة`}
            >
              <IconStar size={12} className="text-amber-500 shrink-0" aria-hidden="true" />
              <bdi className="font-extrabold text-[#0D1230] tabular-nums">
                {product.rating?.toFixed(1)}
              </bdi>
              <span className="tabular-nums">(<bdi>{product.reviewsCount}</bdi>)</span>
            </span>
          ) : isLowStock ? (
            <span className="text-[var(--brand-warning)] font-bold">
              متبقٍ {totalStock} فقط
            </span>
          ) : product.isFeatured ? (
            <span className="text-[var(--brand-primary)] font-bold">
              اختيار سَدِيم المميّز
            </span>
          ) : product.category ? (
            <span className="text-[var(--brand-subtle)] truncate">{product.category}</span>
          ) : null}
        </div>

        {/* Buy Area: Price + High-Contrast Pill Action */}
        <div className="mt-auto pt-2.5 border-t border-[var(--brand-border-subtle)] flex items-center justify-between gap-2">
          <div className="flex-1 min-w-0 flex items-baseline flex-wrap gap-x-1.5 gap-y-0">
            {priceVaries && (
              <span className="text-[10px] text-[var(--brand-muted)] font-medium">من</span>
            )}
            <strong className="text-[15px] min-[360px]:text-[16px] leading-[1.3] font-black text-[#0D1230] tabular-nums whitespace-nowrap">
              <bdi>{displayPrice.toLocaleString('en-US')} ₪</bdi>
            </strong>
            {hasDiscount && compareAtPrice && (
              <del
                className="text-[11px] leading-[1.3] text-[var(--brand-muted)] tabular-nums whitespace-nowrap"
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
              className="shrink-0 min-h-[36px] px-3 rounded-full border border-[var(--brand-border)] bg-[var(--brand-bg)] text-[var(--brand-muted)] text-[11px] font-bold cursor-not-allowed"
            >
              نفد
            </button>
          ) : isRestaurantStore(product.vendor) && !isRestaurantOpenNow(product.vendor) ? (
            <Link
              href={productHref}
              className="shrink-0 inline-flex items-center justify-center min-h-[36px] px-3 rounded-full border border-rose-200 bg-rose-50 text-rose-700 text-[11px] font-bold no-underline"
            >
              مغلق
            </Link>
          ) : hasOptions ? (
            <Link
              href={productHref}
              aria-label={`عرض خيارات ${product.title}`}
              className="shrink-0 inline-flex items-center justify-center gap-1 min-h-[36px] px-3 sm:px-3.5 rounded-full bg-[#0D1230] hover:bg-[var(--brand-primary)] text-white text-[11px] sm:text-xs font-extrabold transition-colors no-underline shadow-xs"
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
              className="shrink-0 inline-flex items-center justify-center gap-1 min-h-[36px] px-3 sm:px-3.5 rounded-full bg-[#0D1230] hover:bg-[var(--brand-primary)] active:bg-[var(--brand-primary-hover)] text-white text-[11px] sm:text-xs font-extrabold transition-colors cursor-pointer disabled:opacity-60 shadow-xs"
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

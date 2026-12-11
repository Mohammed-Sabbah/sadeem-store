'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import type { Product } from '@/types';
import type { CatalogProduct } from '@/features/catalog/catalog.service';
import { useCart } from '@/context/CartContext';
import { useWishlist } from '@/context/WishlistContext';
import { useToast } from '@/components/ui/toast';
import { Badge } from '@/components/ui/badge';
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
  const availableVariants = catalogProduct
    ? catalogProduct.variants.filter((v) => (Number(v.stock) || 0) > 0)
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
  const isLowStock = product.inStock && totalStock > 0 && totalStock <= 5;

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
      className="group min-w-0 bg-brand-surface border border-brand-border rounded-card overflow-hidden flex flex-col text-right transition-all duration-200 hover:border-brand-primary-border hover:shadow-card"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {/* Thumbnail Stage (1:1 aspect ratio) */}
      <div className="relative aspect-square shrink-0 w-full overflow-hidden bg-brand-surface-alt">
        <Link
          href={productHref}
          className="block w-full h-full focus-visible:outline-2 focus-visible:outline-brand-primary focus-visible:-outline-offset-2"
          aria-label={`تفاصيل ${product.title}`}
        >
          {!imgFailed ? (
            <img
              className="w-full h-full object-contain transition-transform duration-300 group-hover:scale-[1.03]"
              src={displayImage}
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
          <div className="absolute inset-0 bg-brand-surface/65 flex items-center justify-center pointer-events-none">
            <Badge variant="neutral" size="sm" className="bg-brand-surface shadow-subtle">
              نفد المخزون
            </Badge>
          </div>
        )}

        {/* Top-Start Badges Stack: Discount + Featured */}
        <div className="absolute top-2 start-2 z-10 flex flex-col items-start gap-1 max-w-[calc(100%-56px)] pointer-events-none">
          {hasDiscount && discountPercent > 0 && (
            <Badge variant="discount" shape="chip" size="sm" className="font-extrabold">
              خصم {discountPercent}%
            </Badge>
          )}
          {product.isFeatured && !hasDiscount && (
            <Badge variant="primary" shape="chip" size="sm">
              الأكثر طلباً
            </Badge>
          )}
        </div>

        {/* Option Count Chip (for products with multiple variants) */}
        {hasOptions && product.inStock && optionCount > 0 && (
          <Badge
            variant="primary"
            shape="chip"
            size="sm"
            className="absolute bottom-2 start-2 z-10 max-w-[calc(100%-24px)] truncate pointer-events-none"
          >
            {optionsLabel}
          </Badge>
        )}

        {/* Wishlist Toggle (44x44 touch target) */}
        {showWishlist && (
          <button
            type="button"
            className="absolute top-1 end-1 z-10 w-[44px] h-[44px] grid place-items-center bg-transparent border-0 cursor-pointer group/fav"
            aria-label={
              isWishlistPage
                ? `إزالة ${product.title} من المفضلة`
                : `${activeWish ? 'إزالة' : 'إضافة'} ${product.title} ${activeWish ? 'من' : 'إلى'} المفضلة`
            }
            aria-pressed={activeWish}
            onClick={handleToggleWish}
          >
            <span
              className={`w-8 h-8 rounded-full border flex items-center justify-center transition-colors ${
                activeWish
                  ? 'bg-brand-rose-soft border-brand-rose text-brand-rose'
                  : 'bg-brand-surface border-brand-border text-brand-muted group-hover/fav:text-brand-rose group-hover/fav:border-brand-rose-border'
              }`}
            >
              <IconHeart size={16} filled={activeWish} aria-hidden="true" />
            </span>
          </button>
        )}
      </div>

      {/* Product Body */}
      <div className="p-2.5 min-[801px]:p-3 flex flex-col flex-1 min-w-0 gap-1">
        {/* Title */}
        <h3 className="m-0 font-almarai text-[13px] min-[801px]:text-[14px] font-bold leading-[1.6] text-brand-dark">
          <Link
            href={productHref}
            title={product.title}
            className="block truncate min-[801px]:whitespace-normal min-[801px]:line-clamp-2 min-[801px]:min-h-[3.2em] text-inherit hover:text-brand-primary transition-colors no-underline"
          >
            {product.title}
          </Link>
        </h3>

        {/* Store / Vendor Row */}
        <p
          className="m-0 text-[11px] leading-[1.6] text-brand-muted truncate flex items-center gap-1"
          title={
            product.isAnonymousVendor
              ? 'توريد مباشر عبر سَدِيم'
              : product.vendor?.name
          }
        >
          {product.isAnonymousVendor ? (
            <span className="text-brand-trust font-bold">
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
          <div className="flex items-center gap-1.5 pt-0.5 min-h-[20px]">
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

        {/* Fixed-Height Positive Signal Row (Rating -> Low Stock -> Featured -> Category) */}
        <div className="h-[22px] min-h-[22px] flex items-center text-[11px] leading-[1.6] whitespace-nowrap truncate">
          {hasRating ? (
            <span
              className="inline-flex items-center gap-1 text-brand-muted"
              aria-label={`التقييم ${product.rating?.toFixed(1)} من 5، من ${product.reviewsCount} مراجعة`}
            >
              <IconStar size={12} className="text-brand-primary" aria-hidden="true" />
              <bdi className="font-bold text-brand-dark tabular-nums">
                {product.rating?.toFixed(1)}
              </bdi>
              <span className="tabular-nums">(<bdi>{product.reviewsCount}</bdi>)</span>
            </span>
          ) : isLowStock ? (
            <span className="text-brand-warning font-bold">
              متبقٍ {totalStock} فقط
            </span>
          ) : product.isFeatured ? (
            <span className="text-brand-primary-hover font-bold">
              اختيار سَدِيم المميّز
            </span>
          ) : product.category ? (
            <span className="text-brand-subtle truncate">{product.category}</span>
          ) : null}
        </div>

        {/* Buy Area: Price + Touch-Safe Action */}
        <div className="mt-auto pt-1.5 flex items-center justify-between flex-wrap gap-1.5">
          <div className="flex-1 min-w-0 flex items-baseline flex-wrap gap-x-1.5 gap-y-0">
            {priceVaries && (
              <span className="text-[10px] text-brand-muted font-medium">من</span>
            )}
            <strong className="text-[15px] min-[360px]:text-[17px] leading-[1.4] font-extrabold text-brand-dark tabular-nums whitespace-nowrap">
              <bdi>{displayPrice.toLocaleString('en-US')} ₪</bdi>
            </strong>
            {hasDiscount && compareAtPrice && (
              <del
                className="text-[11px] leading-[1.4] text-brand-muted tabular-nums whitespace-nowrap"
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
              className="shrink-0 min-h-[44px] px-3 rounded-btn border border-brand-border bg-brand-bg text-brand-muted text-xs font-bold cursor-not-allowed"
            >
              نفد
            </button>
          ) : isRestaurantStore(product.vendor) && !isRestaurantOpenNow(product.vendor) ? (
            <Link
              href={productHref}
              className="shrink-0 inline-flex items-center justify-center min-h-[44px] px-2.5 sm:px-3 rounded-btn border border-rose-200 bg-rose-50 text-rose-700 text-[11px] sm:text-xs font-bold no-underline"
            >
              مغلق
            </Link>
          ) : hasOptions ? (
            <Link
              href={productHref}
              aria-label={`عرض خيارات ${product.title}`}
              className="shrink-0 inline-flex items-center justify-center gap-1 min-h-[44px] px-2.5 sm:px-3 rounded-btn border border-brand-primary-border bg-brand-primary-soft hover:bg-brand-primary text-brand-primary-hover hover:text-white hover:border-brand-primary text-[11px] sm:text-xs font-bold transition-colors no-underline"
            >
              <span>عرض</span>
              <IconChevronLeft size={15} className="shrink-0" aria-hidden="true" />
            </Link>
          ) : (
            <button
              type="button"
              disabled={isAdding}
              onClick={handleAddToCart}
              aria-label={`أضف للسلة: ${product.title}`}
              className="shrink-0 inline-flex items-center justify-center gap-1 min-h-[44px] px-2.5 sm:px-3 rounded-btn border border-brand-primary-border bg-brand-primary-soft hover:bg-brand-primary active:bg-brand-primary-hover text-brand-primary-hover hover:text-white hover:border-brand-primary text-[11px] sm:text-xs font-bold transition-colors cursor-pointer disabled:opacity-60"
            >
              <IconShoppingBag size={15} className="shrink-0" aria-hidden="true" />
              <span>أضف</span>
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

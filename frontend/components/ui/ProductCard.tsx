'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { Product } from '@/types';
import type { CatalogProduct } from '@/features/catalog/catalog.service';
import { useCart } from '@/context/CartContext';
import { useToast } from '@/components/ui/toast';

interface ProductCardProps {
  product: Product | CatalogProduct;
  isWishlistPage?: boolean;
  showWishlist?: boolean;
  onRemoveFromWishlist?: (productId: string) => void;
}

function isCatalogProduct(product: Product | CatalogProduct): product is CatalogProduct {
  return 'variants' in product && Array.isArray(product.variants);
}

export function ProductCard({
  product,
  isWishlistPage = false,
  showWishlist = true,
  onRemoveFromWishlist,
}: ProductCardProps) {
  const { addToCart } = useCart();
  const { success, error } = useToast();
  const router = useRouter();
  const [isWished, setIsWished] = useState(isWishlistPage);
  const [imgFailed, setImgFailed] = useState(false);
  const [isAdding, setIsAdding] = useState(false);

  const catalogProduct = isCatalogProduct(product) ? product : null;
  const availableVariants = catalogProduct
    ? catalogProduct.variants.filter((v) => (Number(v.stock) || 0) > 0)
    : [];
  const hasOptions = catalogProduct
    ? !catalogProduct.isSimple && catalogProduct.variants.length > 0
    : false;
  const optionCount = availableVariants.length > 0 ? availableVariants.length : (catalogProduct?.variants.length ?? 0);

  const priceSet = new Set(
    availableVariants.map((v) => v.price).filter((p) => Number.isFinite(p) && p > 0)
  );
  const priceVaries = hasOptions && priceSet.size > 1;
  const displayPrice = priceSet.size > 0 ? Math.min(...priceSet) : product.price;

  const hasDiscount =
    !hasOptions &&
    typeof product.originalPrice === 'number' &&
    product.originalPrice > displayPrice &&
    displayPrice >= 0;
  const discountPercent = hasDiscount && product.originalPrice
    ? Math.round(((product.originalPrice - displayPrice) / product.originalPrice) * 100)
    : 0;

  const optionsLabel =
    optionCount === 1
      ? 'خيار واحد متاح'
      : optionCount === 2
      ? 'خياران متاحان'
      : `${optionCount} خيارات متاحة`;

  const hasRating =
    typeof product.rating === 'number' &&
    Number.isFinite(product.rating) &&
    product.rating > 0 &&
    (product.reviewsCount ?? 0) > 0;

  const handleAddToCart = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!product.inStock || isAdding) return;

    setIsAdding(true);
    try {
      const result = await addToCart(product, 1, undefined, undefined, product.variantId);
      if (result.success) {
        success('✓ أضيف إلى السلة', product.title, {
          label: 'عرض السلة',
          onClick: () => router.push('/cart'),
        });
      } else {
        error(result.message || 'تعذر حفظ السلة');
      }
    } finally {
      setIsAdding(false);
    }
  };

  const handleToggleWish = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (isWishlistPage && onRemoveFromWishlist) {
      onRemoveFromWishlist(product.id);
    } else {
      setIsWished((prev) => !prev);
    }
  };

  const activeWish = isWishlistPage ? true : isWished;
  const productHref = `/product/${product.id}`;
  const imgSrc = (product.image && product.image.trim()) || '/placeholder_product.svg';

  return (
    <article className="group min-w-0 bg-white border border-brand-border rounded-[14px] overflow-hidden flex flex-col text-right transition-colors hover:border-brand-primary/50">
      {/* Thumbnail Stage (Square 1:1 with object-contain per Demo IMG-03 / CARD-03) */}
      <div className="relative aspect-square shrink-0 w-full overflow-hidden bg-[#F0EFF4]">
        <Link
          href={productHref}
          className="block w-full h-full focus-visible:outline-2 focus-visible:outline-brand-primary focus-visible:-outline-offset-2"
          aria-label={`تفاصيل ${product.title}`}
        >
          {!imgFailed ? (
            <img
              className="w-full h-full object-contain transition-transform duration-300 group-hover:scale-[1.03]"
              src={imgSrc}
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

        {/* Out-of-stock overlay badge */}
        {!product.inStock && (
          <div className="absolute inset-0 bg-white/55 flex items-center justify-center pointer-events-none">
            <span className="text-xs font-bold text-brand-muted bg-white px-3 py-1 rounded-full border border-brand-border">
              نفد المخزون
            </span>
          </div>
        )}

        {/* Discount Badge (Rose DES-04) */}
        {hasDiscount && discountPercent > 0 && (
          <span className="absolute top-2 inset-inline-start-2 z-10 max-w-[calc(100%-64px)] px-1.5 py-0.5 rounded-[6px] bg-brand-rose-soft text-brand-rose text-[10px] font-extrabold leading-[1.6] select-none pointer-events-none">
            خصم {discountPercent}%
          </span>
        )}

        {/* Option Count Pill (CARD-03: shows count, selection lives on product page) */}
        {hasOptions && product.inStock && optionCount > 0 && (
          <span className="absolute bottom-2 inset-inline-start-2 z-10 max-w-[calc(100%-24px)] px-2 py-0.5 rounded-[6px] bg-brand-primary-soft border border-brand-primary text-brand-primary-hover text-[10px] font-bold leading-[1.6] pointer-events-none truncate">
            {optionsLabel}
          </span>
        )}

        {/* Wishlist Toggle (44x44px touch target, 32px inner visual circle) */}
        {showWishlist && (
          <button
            type="button"
            className="absolute top-1 inset-inline-end-1 z-10 w-[44px] h-[44px] grid place-items-center bg-transparent border-0 cursor-pointer group/fav"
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
                  : 'bg-white border-brand-border text-brand-muted group-hover/fav:text-brand-rose group-hover/fav:border-[#E6B2BF]'
              }`}
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill={activeWish ? 'currentColor' : 'none'}
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z" />
              </svg>
            </span>
          </button>
        )}
      </div>

      {/* Product Content */}
      <div className="p-2.5 min-[801px]:p-3 flex flex-col flex-1 min-w-0 gap-1">
        {/* Title: 1-line truncated on <=800px, 2-line clamped on desktop */}
        <h3 className="m-0 font-almarai text-[13px] min-[801px]:text-[14px] font-bold leading-[1.65] text-brand-dark">
          <Link
            href={productHref}
            title={product.title}
            className="block truncate min-[801px]:whitespace-normal min-[801px]:line-clamp-2 min-[801px]:min-h-[3.3em] text-inherit hover:text-brand-primary transition-colors no-underline"
          >
            {product.title}
          </Link>
        </h3>

        {/* Merchant Row */}
        <p
          className="m-0 text-[11px] leading-[1.7] text-[#494B60] truncate"
          title={product.isAnonymousVendor ? 'توريد مباشر وموثق عبر سَدِيم' : product.vendor?.name}
        >
          {product.isAnonymousVendor ? (
            <span className="text-brand-trust font-bold">توريد مباشر وموثق عبر سَدِيم</span>
          ) : (
            <span>
              {product.vendor?.name || 'متجر معتمد'}
              {product.vendor?.city ? ` · ${product.vendor.city}` : ''}
            </span>
          )}
        </p>

        {/* Rating Row (Always reserves 22px height for grid alignment) */}
        {hasRating ? (
          <p
            className="m-0 h-[22px] min-h-[22px] flex items-center gap-1 text-[11px] leading-[1.6] text-brand-muted whitespace-nowrap"
            aria-label={`التقييم ${product.rating?.toFixed(1)} من 5، من ${product.reviewsCount} مراجعة`}
          >
            <span className="text-brand-primary text-[13px]" aria-hidden="true">★</span>
            <bdi className="font-bold text-brand-dark">{product.rating?.toFixed(1)}</bdi>
            <span>(<bdi>{product.reviewsCount}</bdi>)</span>
          </p>
        ) : (
          <p className="m-0 h-[22px] min-h-[22px] flex items-center text-[11px] leading-[1.6] text-brand-muted whitespace-nowrap">
            لا تقييمات بعد
          </p>
        )}

        {/* Buy Area: Price + Compact Action */}
        <div className="mt-auto pt-1.5 flex items-center gap-1.5">
          <div className="flex-1 min-w-0 flex items-baseline flex-wrap gap-x-1.5 gap-y-0">
            {priceVaries && (
              <span className="text-[10px] text-brand-muted font-medium">من</span>
            )}
            <strong className="text-[15px] min-[360px]:text-[17px] leading-[1.5] font-extrabold text-brand-dark">
              <bdi>{displayPrice.toLocaleString('en-US')} ₪</bdi>
            </strong>
            {hasDiscount && product.originalPrice && (
              <del
                className="text-[11px] leading-[1.5] text-brand-muted"
                aria-label={`السعر السابق ${product.originalPrice} شيكل`}
              >
                <bdi>{product.originalPrice.toLocaleString('en-US')} ₪</bdi>
              </del>
            )}
          </div>

          {!product.inStock ? (
            <button
              type="button"
              disabled
              className="shrink-0 min-h-[44px] px-2.5 rounded-[8px] border border-brand-border bg-[#F0F1F5] text-brand-muted text-[11px] font-bold cursor-not-allowed"
            >
              نفد
            </button>
          ) : hasOptions ? (
            <Link
              href={productHref}
              aria-label={`عرض خيارات ${product.title}`}
              className="shrink-0 inline-flex items-center justify-center gap-1 min-h-[44px] px-2.5 rounded-[8px] border border-[#D6CCFA] bg-brand-primary-soft hover:bg-brand-primary text-brand-primary-hover hover:text-white hover:border-brand-primary text-[11px] font-bold transition-colors no-underline"
            >
              <span>عرض</span>
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M19 12H5m7-7-7 7 7 7" />
              </svg>
            </Link>
          ) : (
            <button
              type="button"
              disabled={isAdding}
              onClick={handleAddToCart}
              aria-label={`أضف للسلة: ${product.title}`}
              className="shrink-0 inline-flex items-center justify-center gap-1 min-h-[44px] px-2.5 rounded-[8px] border border-[#D6CCFA] bg-brand-primary-soft hover:bg-brand-primary active:bg-brand-primary-hover text-brand-primary-hover hover:text-white hover:border-brand-primary text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-60"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M3 3h2l2.5 11.5A2 2 0 0 0 9.5 16H18a2 2 0 0 0 2-1.6L21 7H6" />
                <circle cx="10" cy="20" r="1" />
                <circle cx="18" cy="20" r="1" />
              </svg>
              <span>أضف</span>
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

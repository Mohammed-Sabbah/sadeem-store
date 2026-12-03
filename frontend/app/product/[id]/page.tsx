'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCart } from '@/context/CartContext';
import { ProductCard } from '@/components/ui/ProductCard';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { useToast } from '@/components/ui/toast';
import { catalogService, type CatalogProduct } from '@/features/catalog/catalog.service';
import type { Product } from '@/types';
import {
  getAttributeKey,
  getAttributeDisplayName,
  isColorAttribute,
  isSizeAttribute,
} from '@/shared/lib/attributeUtils';

// Comprehensive palette color mapper for swatch colors
const COLOR_HEX_MAP: Record<string, string> = {
  // Whites & Neutrals
  'أبيض': '#FAF7F2',
  'أبيض عاجي': '#FAF7F2',
  'أبيض لؤلؤي': '#F8F9FA',
  'أوف وايت': '#F4EFEB',
  'بيج': '#D9CEBC',
  'بيج الفخار العاجي': '#D9CEBC',
  'كريمي': '#FFFDD0',
  'سكري': '#FDFBF7',

  // Grays & Blacks
  'أسود': '#17172A',
  'أسود فاحم': '#17172A',
  'أسود منجنيزي فاخر': '#2B2420',
  'فحمي': '#333333',
  'رمادي': '#6B6D80',
  'رمادي فاتح': '#D1D5DB',
  'رمادي غامق': '#4B5563',
  'رصاصي': '#6B7280',
  'فضي': '#C0C0C0',

  // Earth, Clay & Wood
  'صلصال': '#A85A3C',
  'طيني': '#A85A3C',
  'تراب الصلصال الدافئ': '#A85A3C',
  'بني': '#6E473B',
  'بني محروق': '#3E2723',
  'شوكولاتة': '#4E3629',
  'خردلي': '#D99B26',
  'عسلي': '#B8621B',
  'ذهبي': '#B08D57',

  // Greens
  'أخضر': '#107A50',
  'أخضر زيتي ملكي': '#5E6B4A',
  'أخضر زيتي': '#5E6B4A',
  'زيتي': '#5E6B4A',
  'زيتوني': '#5E6B4A',
  'أخضر صنوبري': '#2D5A42',
  'أخضر زمردي': '#10B981',
  'أخضر فاتح': '#86EFAC',
  'فستقي': '#A3E635',
  'مينت': '#6EE7B7',

  // Blues
  'أزرق': '#2563EB',
  'أزرق ملكي': '#1D4ED8',
  'كحلي': '#0B1120',
  'أزرق داكن': '#1E293B',
  'سماوي': '#38BDF8',
  'نيلي': '#312E81',
  'فيروزي': '#06B6D4',
  'تيفاني': '#2DD4BF',

  // Reds, Pinks & Purples
  'أحمر': '#C63855',
  'أحمر قاني': '#B91C1C',
  'ياقوتي': '#7C1E2D',
  'عنابي': '#800020',
  'خمري': '#722F37',
  'برتقالي': '#EA580C',
  'مشمشي': '#FB923C',
  'وردي': '#F472B6',
  'زهري': '#EC4899',
  'بنفسجي': '#7253E8',
  'ليلكي': '#C084FC',
  'لافندر': '#E9D5FF',
};

function resolveColorHex(val: string): string {
  const trimmed = (val || '').trim();
  if (trimmed.startsWith('#') || trimmed.startsWith('rgb')) return trimmed;
  if (COLOR_HEX_MAP[trimmed]) return COLOR_HEX_MAP[trimmed];
  const found = Object.entries(COLOR_HEX_MAP).find(([k]) => trimmed.includes(k) || k.includes(trimmed));
  return found ? found[1] : '#7253E8';
}

export default function ProductDetailPage() {
  const params = useParams();
  const id = params?.id as string;

  const { addToCart } = useCart();
  const { success: toastSuccess, error: toastError } = useToast();
  const [product, setProduct] = useState<CatalogProduct | Product | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [relatedProducts, setRelatedProducts] = useState<(CatalogProduct | Product)[]>([]);

  const [selectedImage, setSelectedImage] = useState<string>('');
  const [selectedAttributes, setSelectedAttributes] = useState<Record<string, string>>({});
  const [quantity, setQuantity] = useState(1);
  const [isWished, setIsWished] = useState(false);
  const [isAnonymousVendor, setIsAnonymousVendor] = useState(false);
  const [descExpanded, setDescExpanded] = useState(false);
  const [addedBanner, setAddedBanner] = useState<string | null>(null);

  // Mobile Bottom Sheet States
  const [sizeDrawerOpen, setSizeDrawerOpen] = useState(false);
  const [specsDrawerOpen, setSpecsDrawerOpen] = useState(false);

  // Fetch product from backend
  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setAddedBanner(null);

    catalogService
      .getProduct(id)
      .then((item) => {
        if (!active) return;
        setProduct(item);
        setIsAnonymousVendor(!!item.isAnonymousVendor);

        let initialVariant = null;
        if (item.variants && item.variants.length > 0) {
          initialVariant = item.variants.find((v) => (v.stock ?? 1) > 0) || item.variants[0];
          if (initialVariant?.attributes) {
            setSelectedAttributes(initialVariant.attributes);
          }
        }

        const initVariantImg = initialVariant?.image || (initialVariant?.images && initialVariant.images[0]);
        if (initVariantImg) {
          setSelectedImage(initVariantImg);
        } else if (item.image) {
          setSelectedImage(item.image);
        } else {
          setSelectedImage('/placeholder_product.svg');
        }
      })
      .catch(() => {
        if (active) setProduct(null);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id]);

  // Fetch related products
  useEffect(() => {
    if (!product) return;
    let active = true;
    const catId = 'categoryId' in product ? product.categoryId : undefined;

    if (catId) {
      catalogService
        .getProducts({ categoryId: catId, excludeId: product.id })
        .then((items) => {
          if (active) setRelatedProducts(items.slice(0, 4));
        })
        .catch(() => {
          if (active) setRelatedProducts([]);
        });
    } else {
      setRelatedProducts([]);
    }

    return () => {
      active = false;
    };
  }, [product]);

  // Helper to match a variant against selected attributes robustly
  const isVariantMatch = (
    variant: { attributes?: Record<string, string> },
    selected: Record<string, string>,
    requireAll = true
  ) => {
    if (!variant || !variant.attributes || typeof variant.attributes !== 'object') return false;
    const vEntries = Object.entries(variant.attributes);
    if (vEntries.length === 0) return false;

    const checkEntry = ([vk, vv]: [string, unknown]) => {
      const trimmedVal = String(vv ?? '').trim().toLowerCase();
      const selectedVal =
        selected[vk] ??
        selected[vk.toLowerCase()] ??
        selected[getAttributeKey(vk)] ??
        selected[getAttributeDisplayName(vk)];

      if (selectedVal === undefined || selectedVal === null) {
        return false;
      }
      return String(selectedVal).trim().toLowerCase() === trimmedVal;
    };

    return requireAll ? vEntries.every(checkEntry) : vEntries.some(checkEntry);
  };

  // Derive active variant based on user selection
  const selectedVariant = useMemo(() => {
    if (!product || !('variants' in product) || !product.variants?.length) return null;

    const exactMatch = product.variants.find((v) => isVariantMatch(v, selectedAttributes, true));
    if (exactMatch) return exactMatch;

    const partialMatch = product.variants.find((v) => isVariantMatch(v, selectedAttributes, false));
    return partialMatch || product.variants[0];
  }, [product, selectedAttributes]);

  const currentPrice = selectedVariant?.price ?? product?.price ?? 0;
  const currentOriginalPrice = selectedVariant?.compareAtPrice ?? product?.originalPrice;
  const currentDiscount =
    currentOriginalPrice && currentOriginalPrice > currentPrice
      ? Math.round(currentOriginalPrice - currentPrice)
      : product?.discountAmount;
  const currentDiscountPercent =
    currentOriginalPrice && currentOriginalPrice > currentPrice
      ? Math.round(((currentOriginalPrice - currentPrice) / currentOriginalPrice) * 100)
      : 0;
  const currentStock =
    selectedVariant?.stock ??
    (product && 'stock' in product ? product.stock : product?.inStock ? 10 : 0);
  const isOutOfStock = currentStock <= 0;

  const isSimpleProduct = Boolean(
    (product && 'isSimple' in product && product.isSimple) ||
      !(product && 'variantDefinitions' in product && product.variantDefinitions?.length)
  );

  const variantDefinitions =
    product && 'variantDefinitions' in product && product.variantDefinitions
      ? product.variantDefinitions
      : null;

  // Full gallery
  const gallery = useMemo(() => {
    if (!product) return ['/placeholder_product.svg'];
    const list: string[] = [];

    if (product.image && product.image.trim() && product.image !== '/placeholder_product.svg') {
      list.push(product.image.trim());
    }
    if (product.gallery && product.gallery.length > 0) {
      product.gallery.forEach((img) => {
        if (img && img.trim() && !list.includes(img.trim()) && img !== '/placeholder_product.svg') {
          list.push(img.trim());
        }
      });
    }
    if ('variants' in product && product.variants?.length) {
      product.variants.forEach((v) => {
        if (v.images && v.images.length > 0) {
          v.images.forEach((img) => {
            if (img && img.trim() && !list.includes(img.trim()) && img !== '/placeholder_product.svg') {
              list.push(img.trim());
            }
          });
        }
      });
    }
    if ('colorImageMap' in product && product.colorImageMap) {
      Object.values(product.colorImageMap).forEach((img) => {
        if (img && img.trim() && !list.includes(img.trim()) && img !== '/placeholder_product.svg') {
          list.push(img.trim());
        }
      });
    }

    return list.length > 0 ? list : ['/placeholder_product.svg'];
  }, [product]);

  const handleSelectAttribute = (attrKey: string, val: string, displayName?: string) => {
    const nextAttrs = {
      ...selectedAttributes,
      [attrKey]: val,
      ...(displayName ? { [displayName]: val } : {}),
      [attrKey.toLowerCase()]: val,
    };
    setSelectedAttributes(nextAttrs);

    if (product && 'variants' in product && product.variants?.length) {
      const match = product.variants.find((v) => isVariantMatch(v, nextAttrs, true));
      const vImg = match?.image || (match?.images && match.images[0]);
      if (vImg) {
        setSelectedImage(vImg);
        return;
      }
    }

    const isColor = isColorAttribute(attrKey) || (displayName && isColorAttribute(displayName));
    if (isColor && product && 'colorImageMap' in product && product.colorImageMap?.[val]) {
      setSelectedImage(product.colorImageMap[val]);
    }
  };

  const handleSelectImage = (img: string) => {
    setSelectedImage(img);
    if (product && 'colorImageMap' in product && product.colorImageMap) {
      const entry = Object.entries(product.colorImageMap).find(([, mappedUrl]) => mappedUrl === img);
      if (entry) {
        const [colorName] = entry;
        const colorKey = Object.keys(selectedAttributes).find((k) => isColorAttribute(k)) || 'اللون';
        setSelectedAttributes((prev) => ({ ...prev, [colorKey]: colorName }));
        return;
      }
    }
    if (product && 'variants' in product && product.variants?.length) {
      const match = product.variants.find(
        (v) => (v.image && v.image === img) || (v.images && v.images.includes(img))
      );
      if (match?.attributes) {
        setSelectedAttributes((prev) => ({ ...prev, ...match.attributes }));
      }
    }
  };

  const handleQuantity = (delta: number) => {
    setQuantity((prev) => {
      const next = prev + delta;
      if (next < 1) return 1;
      if (currentStock > 0 && next > currentStock) return currentStock;
      return next;
    });
  };

  const handleAddToCart = async () => {
    if (!product) return;
    if (isOutOfStock) {
      toastError('غير متوفر حالياً', 'هذا الخيار نفد من المخزون مؤقتاً');
      return;
    }

    const colorVal = Object.entries(selectedAttributes).find(([k]) => k.includes('لون') || k === 'اللون')?.[1];
    const sizeVal = Object.entries(selectedAttributes).find(([k]) => k.includes('مقاس') || k === 'المقاس')?.[1];
    const activeImage =
      selectedVariant?.image ||
      (selectedVariant?.images && selectedVariant.images[0]) ||
      selectedImage ||
      product.image;

    const result = await addToCart(
      {
        ...product,
        image: activeImage,
        price: currentPrice,
        originalPrice: currentOriginalPrice,
        variantId: selectedVariant?._id,
        variantAttributes: selectedAttributes,
      },
      quantity,
      colorVal,
      sizeVal,
      selectedVariant?._id
    );
    if (!result.success) {
      toastError(result.message || 'تعذر حفظ السلة');
      return;
    }

    const attrSummary = [colorVal, sizeVal].filter(Boolean).join(' · ');
    setAddedBanner(
      `✓ أضيفت ${quantity} قطعة${attrSummary ? ` (${attrSummary})` : ''} إلى السلة.`
    );
    toastSuccess(`تمت إضافة (${quantity}) من "${product.title.substring(0, 24)}" للسلة`);
  };

  const shareProduct = () => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      navigator
        .share({
          title: product?.title || 'سَدِيم',
          url: window.location.href,
        })
        .catch(() => {});
    } else if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(window.location.href);
      toastSuccess('تم نسخ رابط المنتج إلى الحافظة');
    }
  };

  const handleWishlistToggle = () => {
    const next = !isWished;
    setIsWished(next);
    toastSuccess(next ? 'تم حفظ المنتج في المفضلة' : 'تمت الإزالة من المفضلة');
  };

  if (isLoading && !product) {
    return (
      <main className="max-w-[var(--container-max)] mx-auto px-4 min-[801px]:px-8 py-10 font-almarai">
        <div className="grid grid-cols-1 min-[801px]:grid-cols-[1.2fr_1fr] gap-6 animate-pulse">
          <div className="aspect-square max-h-[460px] rounded-[14px] bg-[#E9ECF2]" />
          <div className="rounded-[14px] border border-brand-border bg-white p-6 space-y-4">
            <div className="h-6 w-2/3 bg-[#E9ECF2] rounded" />
            <div className="h-4 w-1/3 bg-[#E9ECF2] rounded" />
            <div className="h-10 w-1/4 bg-[#E9ECF2] rounded" />
            <div className="h-24 w-full bg-[#E9ECF2] rounded" />
            <div className="h-12 w-full bg-[#E9ECF2] rounded-[8px]" />
          </div>
        </div>
      </main>
    );
  }

  if (!product) {
    return (
      <main className="max-w-[var(--container-max)] mx-auto px-4 min-[801px]:px-8 py-16 text-center font-almarai">
        <div className="max-w-md mx-auto bg-white border border-brand-border rounded-[14px] p-8">
          <h1 className="font-alexandria text-lg font-bold text-brand-dark mb-2 m-0">
            عذراً، المنتج غير متوفر حالياً
          </h1>
          <p className="text-xs text-brand-muted mb-5">
            ربما انتهت كمية هذا المنتج أو تم إخفاؤه من قبل المتجر.
          </p>
          <Link
            href="/explore"
            className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-[8px] bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-bold no-underline transition-colors"
          >
            العودة لتصفح المنتجات
          </Link>
        </div>
      </main>
    );
  }

  const hasRating =
    typeof product.rating === 'number' &&
    product.rating > 0 &&
    typeof product.reviewsCount === 'number' &&
    product.reviewsCount > 0;
  const descriptionText =
    product.description ||
    'منتج أصلي معتمد خاضع لميثاق سَدِيم للمعاينة عند الاستلام، متاح للتوصيل في طرد موحد لجميع مناطق المحافظة الوسطى.';
  const isLongDescription = descriptionText.length > 150;

  return (
    <main className="max-w-[var(--container-max)] mx-auto px-4 min-[801px]:px-8 pt-2 pb-20 min-[801px]:pb-12 font-almarai">
      {/* Top Back Navigation */}
      <div className="mb-2">
        <Link
          href="/explore"
          className="inline-flex items-center gap-1.5 min-h-[44px] text-xs font-bold text-brand-primary-hover hover:underline underline-offset-4 no-underline"
        >
          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M5 12h14m-7-7 7 7-7 7" />
          </svg>
          <span>العودة للمنتجات</span>
        </Link>
      </div>

      {/* Main Product Detail Layout (PDP-02 / Demo Grid) */}
      <article className="bg-white min-[801px]:bg-transparent border border-brand-border min-[801px]:border-0 rounded-[16px] px-3 pb-4 pt-3 min-[801px]:p-0 grid grid-cols-1 min-[801px]:grid-cols-[minmax(0,1.22fr)_minmax(310px,1fr)] min-[801px]:grid-rows-[auto_1fr] min-[801px]:gap-x-8 items-start">
        {/* 1. IDENTITY & PRICE (Mobile top, Desktop top-end) */}
        <div className="min-[801px]:col-start-2 min-[801px]:row-start-1 pb-3 min-[801px]:px-6 min-[801px]:pt-4 min-[801px]:pb-4 min-[801px]:bg-white min-[801px]:border min-[801px]:border-b-0 min-[801px]:border-brand-border min-[801px]:rounded-t-[14px]">
          <div className="flex items-start justify-between gap-2 mb-1.5">
            <h1 className="font-alexandria text-[20px] min-[801px]:text-[24px] font-bold leading-[1.4] text-brand-dark m-0">
              {product.title}
            </h1>
            <button
              type="button"
              onClick={shareProduct}
              aria-label="مشاركة رابط المنتج"
              title="مشاركة"
              className="inline-flex items-center justify-center w-[40px] h-[40px] rounded-[8px] border border-brand-border bg-white text-brand-muted hover:text-brand-primary-hover hover:border-brand-primary shrink-0 cursor-pointer transition-colors"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="18" cy="5" r="3" />
                <circle cx="6" cy="12" r="3" />
                <circle cx="18" cy="19" r="3" />
                <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
                <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
              </svg>
            </button>
          </div>

          {/* Merchant + Rating Meta Row */}
          <div className="flex items-center justify-between flex-wrap gap-x-3 gap-y-1 text-xs text-brand-muted mb-2.5">
            <p className="m-0 flex items-center flex-wrap gap-x-2">
              {isAnonymousVendor ? (
                <span className="font-bold text-brand-trust">توريد مباشر وموثق عبر سَدِيم</span>
              ) : (
                <>
                  <Link
                    href={`/store/${product.vendor?.id || ''}`}
                    className="inline-flex items-center gap-1 min-h-[32px] font-bold text-brand-primary-hover hover:underline no-underline"
                  >
                    <span>{product.vendor?.name || 'متجر معتمد'}</span>
                    <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  </Link>
                  <span>· {product.vendor?.city || 'المحافظة الوسطى'}</span>
                </>
              )}
            </p>

            <button
              type="button"
              onClick={() => document.getElementById('reviews-section')?.scrollIntoView({ behavior: 'smooth' })}
              className="inline-flex items-center gap-1 bg-transparent border-0 p-0 text-xs text-brand-muted hover:underline cursor-pointer"
            >
              {hasRating ? (
                <>
                  <span className="text-brand-primary" aria-hidden="true">★</span>
                  <bdi className="font-extrabold text-brand-dark">{product.rating?.toFixed(1)}</bdi>
                  <span>({product.reviewsCount} تقييم)</span>
                </>
              ) : (
                <span>لا تقييمات بعد</span>
              )}
            </button>
          </div>

          {/* Price Row (Dedicated row per PDP Demo) */}
          <div className="pt-2.5 border-t border-brand-border flex items-baseline flex-wrap gap-2">
            <strong className="text-[26px] min-[801px]:text-[30px] leading-[1.2] font-extrabold text-brand-dark">
              <bdi>{currentPrice.toLocaleString('en-US')} ₪</bdi>
            </strong>
            {currentOriginalPrice && currentOriginalPrice > currentPrice && (
              <del className="text-sm text-brand-muted">
                <bdi>{currentOriginalPrice.toLocaleString('en-US')} ₪</bdi>
              </del>
            )}
            {currentDiscount && currentDiscount > 0 && (
              <span className="px-2 py-0.5 rounded-[6px] bg-brand-rose-soft text-brand-rose text-xs font-extrabold">
                {currentDiscountPercent > 0 ? `خصم ${currentDiscountPercent}%` : `وفر ${currentDiscount} ₪`}
              </span>
            )}
            {isOutOfStock && (
              <span className="px-2 py-0.5 rounded-[6px] bg-brand-bg text-brand-dark text-xs font-bold">
                غير متوفر
              </span>
            )}
          </div>

          {/* Expandable Product Description near Price (PDP-10) */}
          <div className="mt-2">
            <p
              className={`text-[13px] min-[801px]:text-sm leading-[1.6] text-brand-muted m-0 whitespace-pre-line ${
                !descExpanded && isLongDescription ? 'line-clamp-3' : ''
              }`}
            >
              {descriptionText}
            </p>
            {isLongDescription && (
              <button
                type="button"
                onClick={() => setDescExpanded((prev) => !prev)}
                className="min-h-[36px] bg-transparent border-0 p-0 mt-1 text-xs font-bold text-brand-primary-hover underline underline-offset-4 cursor-pointer"
              >
                {descExpanded ? 'عرض أقل' : 'اقرأ الوصف كاملاً'}
              </button>
            )}
          </div>
        </div>

        {/* 2. MEDIA GALLERY (Thumbnails on start side + square object-contain photo) */}
        <div className="min-[801px]:col-start-1 min-[801px]:row-start-1 min-[801px]:row-span-2 grid grid-cols-[auto_minmax(0,1fr)] gap-2 min-[801px]:gap-3 items-start my-1 min-[801px]:my-0">
          {gallery.length > 1 && (
            <div className="flex flex-col gap-1.5 min-[801px]:gap-2 max-h-[280px] min-[801px]:max-h-[460px] overflow-y-auto p-0.5">
              {gallery.map((img, idx) => {
                const active = selectedImage === img;
                return (
                  <button
                    key={idx}
                    type="button"
                    aria-pressed={active}
                    aria-label={`عرض الصورة ${idx + 1}`}
                    onClick={() => handleSelectImage(img)}
                    className={`w-[44px] h-[44px] min-[801px]:w-[56px] min-[801px]:h-[56px] rounded-[8px] p-0.5 bg-white border overflow-hidden cursor-pointer transition-colors ${
                      active
                        ? 'border-brand-primary bg-brand-primary-soft ring-1 ring-brand-primary'
                        : 'border-brand-border hover:border-brand-primary/50'
                    }`}
                  >
                    <img src={img} alt="" className="w-full h-full object-contain" />
                  </button>
                );
              })}
            </div>
          )}

          <div
            className={`relative rounded-[12px] min-[801px]:rounded-[14px] border border-brand-border bg-brand-bg overflow-hidden grid place-items-center h-[clamp(210px,58vw,300px)] min-[801px]:h-[clamp(320px,40vw,520px)] ${
              gallery.length <= 1 ? 'col-span-2' : ''
            }`}
          >
            <img
              src={(selectedImage && selectedImage.trim()) || (product.image && product.image.trim()) || '/placeholder_product.svg'}
              alt={product.title}
              className="w-full h-full object-contain p-2"
            />
          </div>
        </div>

        {/* 3. OPTIONS & PURCHASE CARD (Mobile bottom, Desktop bottom-end) */}
        <div className="min-[801px]:col-start-2 min-[801px]:row-start-2 mt-3 min-[801px]:mt-0 pt-2 min-[801px]:pt-0 min-[801px]:px-6 min-[801px]:pb-6 border-t min-[801px]:border min-[801px]:border-t-0 border-brand-border min-[801px]:bg-white min-[801px]:rounded-b-[14px]">
          {/* Dynamic Variant Options */}
          {!isSimpleProduct && variantDefinitions && variantDefinitions.length > 0 && (
            <div className="divide-y divide-brand-border">
              {variantDefinitions.map((definition) => {
                const values = definition.values || [];
                const attrKey = definition.key || definition.name;
                const displayName = definition.name || definition.key || '';
                const isColor = isColorAttribute(attrKey) || isColorAttribute(displayName);
                const isSize = isSizeAttribute(attrKey) || isSizeAttribute(displayName);

                const currentSelected =
                  selectedAttributes[attrKey] ||
                  selectedAttributes[displayName] ||
                  selectedAttributes[attrKey.toLowerCase()] ||
                  values[0] ||
                  '';

                return (
                  <div
                    key={attrKey}
                    className="grid grid-cols-[5.5rem_minmax(0,1fr)] min-[801px]:grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-2 py-3 min-[801px]:border-t min-[801px]:border-brand-border"
                  >
                    <div>
                      <h2 className="m-0 text-[13px] min-[801px]:text-sm font-extrabold text-brand-dark">
                        {displayName}
                      </h2>
                      {isSize && (
                        <button
                          type="button"
                          onClick={() => setSizeDrawerOpen(true)}
                          className="min-h-[36px] p-0 border-0 bg-transparent text-[11px] font-bold text-brand-primary-hover underline underline-offset-3 cursor-pointer"
                        >
                          دليل المقاسات
                        </button>
                      )}
                    </div>

                    <div className="flex items-stretch flex-wrap gap-1.5">
                      {isColor
                        ? values.map((val) => {
                            const isActive =
                              String(currentSelected).trim().toLowerCase() ===
                              String(val).trim().toLowerCase();
                            const hex = resolveColorHex(val);
                            return (
                              <button
                                key={val}
                                type="button"
                                aria-pressed={isActive}
                                onClick={() => handleSelectAttribute(attrKey, val, displayName)}
                                className={`grid place-content-center justify-items-center gap-1 w-[56px] min-h-[54px] p-1 rounded-[8px] bg-transparent border-0 cursor-pointer ${
                                  isActive ? 'font-bold text-brand-dark' : 'text-brand-muted'
                                }`}
                              >
                                <span
                                  className={`block w-[30px] h-[30px] rounded-full border-2 border-white transition-shadow ${
                                    isActive
                                      ? 'ring-2 ring-brand-primary'
                                      : 'ring-1 ring-brand-border'
                                  }`}
                                  style={{ backgroundColor: hex }}
                                />
                                <small className="text-[11px] leading-tight truncate max-w-full">
                                  {val}
                                </small>
                              </button>
                            );
                          })
                        : values.map((val) => {
                            const isActive =
                              String(currentSelected).trim().toLowerCase() ===
                              String(val).trim().toLowerCase();
                            return (
                              <button
                                key={val}
                                type="button"
                                aria-pressed={isActive}
                                onClick={() => handleSelectAttribute(attrKey, val, displayName)}
                                className={`min-w-[48px] min-h-[44px] px-3 py-1.5 rounded-[8px] border text-[13px] font-bold cursor-pointer transition-colors ${
                                  isActive
                                    ? 'border-brand-primary bg-brand-primary-soft text-brand-primary-hover ring-1 ring-brand-primary'
                                    : 'border-brand-border bg-white text-brand-dark hover:border-brand-primary/50'
                                }`}
                              >
                                {val}
                              </button>
                            );
                          })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Availability + Quantity + Primary Add CTA */}
          <div className="pt-3 border-t border-brand-border">
            {!isOutOfStock ? (
              <p className="flex items-center gap-1.5 text-xs font-bold text-brand-trust mb-2.5 m-0">
                <span className="w-1.5 h-1.5 rounded-full bg-brand-trust" />
                <span>متوفر وجاهز للتوصيل ({currentStock} قطعة)</span>
              </p>
            ) : (
              <p className="text-xs font-bold text-brand-rose mb-2.5 m-0">
                نفد المخزون مؤقتاً لهذا الخيار
              </p>
            )}

            <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-stretch gap-2">
              {/* Quantity Stepper (44px touch targets) */}
              {!isOutOfStock && (
                <div className="grid grid-cols-[44px_minmax(24px,auto)_44px] items-center border border-brand-border rounded-[8px] bg-white text-center font-bold">
                  <button
                    type="button"
                    aria-label="تقليل الكمية"
                    disabled={quantity <= 1}
                    onClick={() => handleQuantity(-1)}
                    className="min-h-[48px] border-0 rounded-[8px] bg-transparent text-brand-dark hover:bg-brand-primary-soft disabled:opacity-45 cursor-pointer text-lg"
                  >
                    −
                  </button>
                  <bdi className="text-sm font-extrabold text-brand-dark">{quantity}</bdi>
                  <button
                    type="button"
                    aria-label="زيادة الكمية"
                    disabled={currentStock > 0 && quantity >= currentStock}
                    onClick={() => handleQuantity(1)}
                    className="min-h-[48px] border-0 rounded-[8px] bg-transparent text-brand-dark hover:bg-brand-primary-soft disabled:opacity-45 cursor-pointer text-lg"
                  >
                    +
                  </button>
                </div>
              )}

              {/* Primary Add to Cart CTA */}
              <button
                type="button"
                disabled={isOutOfStock}
                onClick={handleAddToCart}
                className={`${
                  isOutOfStock ? 'col-span-2' : ''
                } min-h-[50px] px-4 rounded-[8px] bg-brand-primary-hover hover:bg-brand-primary disabled:bg-brand-border disabled:text-brand-muted text-white text-sm font-extrabold border-0 cursor-pointer disabled:cursor-not-allowed transition-colors`}
              >
                {!isOutOfStock
                  ? `أضف للسلة — ${(currentPrice * quantity).toLocaleString('en-US')} ₪`
                  : 'غير متوفر حالياً'}
              </button>

              {/* Wishlist Toggle */}
              <button
                type="button"
                aria-label={isWished ? 'إزالة من المفضلة' : 'حفظ في المفضلة'}
                aria-pressed={isWished}
                onClick={handleWishlistToggle}
                className={`w-[50px] h-[50px] grid place-items-center rounded-[8px] border cursor-pointer transition-colors ${
                  isWished
                    ? 'bg-brand-rose-soft border-brand-rose text-brand-rose'
                    : 'bg-white border-brand-border text-brand-muted hover:text-brand-rose hover:border-[#E6B2BF]'
                }`}
              >
                <svg
                  className="w-5 h-5"
                  viewBox="0 0 24 24"
                  fill={isWished ? 'currentColor' : 'none'}
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z" />
                </svg>
              </button>
            </div>

            {/* Post-Add Feedback with View Cart link (PDP-Demo 2026-11-23) */}
            {addedBanner && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2" role="status">
                <p className="m-0 text-xs font-bold text-brand-trust">{addedBanner}</p>
                <Link
                  href="/cart"
                  className="inline-flex items-center min-h-[36px] text-xs font-extrabold text-brand-primary-hover underline underline-offset-4"
                >
                  عرض السلة
                </Link>
              </div>
            )}

            {/* Specs & Inspection Charter */}
            <div className="mt-4 pt-3 border-t border-brand-border space-y-2 text-xs text-brand-muted">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-brand-trust font-bold">
                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                  <span>معاينة وتجربة عند الباب قبل الاستلام</span>
                </span>
                <button
                  type="button"
                  onClick={() => setSpecsDrawerOpen(true)}
                  className="bg-transparent border-0 p-0 text-xs font-bold text-brand-primary-hover underline underline-offset-3 cursor-pointer"
                >
                  المواصفات والضمان
                </button>
              </div>
            </div>
          </div>
        </div>
      </article>

      {/* REVIEWS SECTION (PDP-09: Dynamic data only, no hardcoded fake reviews) */}
      <section
        id="reviews-section"
        className="mt-5 p-4 min-[801px]:p-6 rounded-[14px] border border-brand-border bg-white scroll-mt-24"
      >
        <div className="grid grid-cols-1 min-[801px]:grid-cols-[minmax(190px,1fr)_minmax(0,2.5fr)] gap-5">
          <div className="flex min-[801px]:flex-col items-center min-[801px]:items-start justify-between gap-3 min-[801px]:pe-6 min-[801px]:border-e min-[801px]:border-brand-border">
            <div>
              <h2 className="font-alexandria text-lg font-bold text-brand-dark m-0 mb-2">
                تقييمات المنتج
              </h2>
              {hasRating ? (
                <div className="flex items-center gap-3">
                  <strong className="text-[38px] font-extrabold leading-none text-brand-dark">
                    <bdi>{product.rating?.toFixed(1)}</bdi>
                  </strong>
                  <div className="text-xs text-brand-muted">
                    <div className="text-brand-primary-hover text-sm tracking-wider" aria-hidden="true">
                      ★★★★★
                    </div>
                    <span>من {product.reviewsCount} مراجعة موثقة</span>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-brand-muted m-0">
                  لا توجد تقييمات منشورة لهذا المنتج بعد.
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={() => toastSuccess('إضافة التقييمات متاحة للمشترين الموثقين من سجل الطلبات')}
              className="min-h-[44px] px-3.5 py-2 rounded-[8px] border border-brand-border bg-white hover:border-brand-primary hover:bg-brand-primary-soft text-xs font-bold text-brand-primary-hover cursor-pointer transition-colors"
            >
              أضف تقييمك
            </button>
          </div>

          <div className="flex items-center">
            <p className="text-xs sm:text-sm text-brand-muted leading-relaxed m-0">
              {hasRating
                ? `يستند التقييم الظاهر إلى ${product.reviewsCount} تجربة شراء حقيقية موثقة عبر سَدِيم.`
                : 'كن أول من يشارك تجربته بعد استلام ومعاينة هذا المنتج.'}
            </p>
          </div>
        </div>
      </section>

      {/* SIMILAR PRODUCTS */}
      {relatedProducts.length > 0 && (
        <section className="mt-8 pt-6 border-t border-brand-border">
          <div className="flex items-center justify-between gap-3 mb-4">
            <h2 className="font-alexandria text-lg font-bold text-brand-dark m-0">
              منتجات من الفئة نفسها
            </h2>
            <Link
              href="/explore"
              className="inline-flex items-center gap-1 min-h-[44px] text-xs font-bold text-brand-primary-hover hover:underline no-underline"
            >
              <span>مشاهدة الكل</span>
              <span aria-hidden="true">←</span>
            </Link>
          </div>

          <div className="grid grid-cols-2 min-[700px]:grid-cols-3 min-[1100px]:grid-cols-4 gap-3 min-[801px]:gap-5">
            {relatedProducts.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}

      {/* SIZE GUIDE DRAWER / MODAL */}
      <BottomSheet
        isOpen={sizeDrawerOpen}
        onClose={() => setSizeDrawerOpen(false)}
        title="دليل المقاسات ومطابقة القياس"
      >
        <p className="text-xs text-brand-muted mb-4">
          جدول المقاسات الاسترشادي للقطع اليومية والشتوية:
        </p>
        <div className="overflow-x-auto mb-4 border border-brand-border rounded-[10px]">
          <table className="w-full text-center text-xs">
            <thead>
              <tr className="bg-brand-bg border-b border-brand-border">
                <th className="p-2.5 font-bold text-brand-dark">المقاس</th>
                <th className="p-2.5 font-bold text-brand-dark">الوزن التقريبي</th>
                <th className="p-2.5 font-bold text-brand-dark">محيط الصدر</th>
                <th className="p-2.5 font-bold text-brand-dark">الطول</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-brand-border">
              <tr><td className="p-2 font-bold">S</td><td className="p-2 text-brand-muted">50 - 65 كجم</td><td className="p-2 text-brand-muted">102 سم</td><td className="p-2 text-brand-muted">68 سم</td></tr>
              <tr><td className="p-2 font-bold">M</td><td className="p-2 text-brand-muted">65 - 75 كجم</td><td className="p-2 text-brand-muted">108 سم</td><td className="p-2 text-brand-muted">70 سم</td></tr>
              <tr><td className="p-2 font-bold">L</td><td className="p-2 text-brand-muted">75 - 85 كجم</td><td className="p-2 text-brand-muted">114 سم</td><td className="p-2 text-brand-muted">72 سم</td></tr>
              <tr><td className="p-2 font-bold">XL</td><td className="p-2 text-brand-muted">85 - 95 كجم</td><td className="p-2 text-brand-muted">120 سم</td><td className="p-2 text-brand-muted">74 سم</td></tr>
              <tr><td className="p-2 font-bold">XXL</td><td className="p-2 text-brand-muted">95 - 110 كجم</td><td className="p-2 text-brand-muted">126 سم</td><td className="p-2 text-brand-muted">76 سم</td></tr>
            </tbody>
          </table>
        </div>
        <div className="bg-brand-trust-soft border border-[#BDE5D1] rounded-[10px] p-3.5 text-xs text-brand-dark leading-relaxed">
          <strong className="text-brand-trust block mb-1">✓ ميزة تجربة القياس عند الباب:</strong>
          يحق لك فحص وتجربة المقاس عند الاستلام بحضور المندوب، مع إمكانية الاستبدال المجاني خلال 3 أيام.
        </div>
      </BottomSheet>

      {/* SPECS & INSPECTION CHARTER DRAWER */}
      <BottomSheet
        isOpen={specsDrawerOpen}
        onClose={() => setSpecsDrawerOpen(false)}
        title="المواصفات وميثاق المعاينة"
      >
        <div className="flex flex-col gap-2.5 mb-4 text-xs">
          <div className="flex justify-between items-center p-2.5 bg-brand-bg rounded-[8px]">
            <span className="text-brand-muted">القسم والتصنيف:</span>
            <strong className="text-brand-dark">{product.category || 'متجر سَدِيم'}</strong>
          </div>
          <div className="flex justify-between items-center p-2.5 bg-brand-bg rounded-[8px]">
            <span className="text-brand-muted">المتجر والمنشأ:</span>
            <strong className="text-brand-dark">
              {isAnonymousVendor
                ? 'توريد مباشر وموثق عبر سَدِيم'
                : `${product.vendor?.name || 'متجر معتمد'} · ${product.vendor?.city || 'المحافظة الوسطى'}`}
            </strong>
          </div>
          <div className="flex justify-between items-center p-2.5 bg-brand-bg rounded-[8px]">
            <span className="text-brand-muted">حالة التوفر:</span>
            <strong className={isOutOfStock ? 'text-brand-rose' : 'text-brand-trust'}>
              {!isOutOfStock ? `متوفر (${currentStock} قطعة)` : 'غير متوفر حالياً'}
            </strong>
          </div>
        </div>

        <div className="bg-brand-bg border border-brand-border rounded-[10px] p-4 text-xs leading-relaxed text-brand-muted space-y-1.5">
          <h4 className="font-bold text-brand-dark m-0 mb-1">ميثاق المعاينة والاستبدال</h4>
          <p className="m-0">1. فحص الخامة وتجربة القياس والتشغيل مكفول عند الاستلام.</p>
          <p className="m-0">2. استبدال مجاني للمقاس خلال 3 أيام عبر مندوب سَدِيم الميداني.</p>
          <p className="m-0">3. شحنة موحدة تجمع طلباتك من متاجر الوسطى بسعر توصيل موحد.</p>
        </div>
      </BottomSheet>
    </main>
  );
}

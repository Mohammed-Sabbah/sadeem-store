'use client';

import { productImageUrl, productDetailImage } from '@/shared/lib/productImages';
import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCart } from '@/context/CartContext';
import { useWishlist } from '@/context/WishlistContext';
import { ProductCard } from '@/components/ui/ProductCard';
import { Breadcrumbs } from '@/components/ui/Breadcrumbs';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import {
  IconChevronLeft,
  IconHeart,
  IconMinus,
  IconPackage,
  IconPlus,
  IconRotateCcw,
  IconShare2,
  IconShoppingBag,
  IconStar,
  IconStore,
  IconTruck,
  IconX,
  IconZoomIn,
} from '@/components/ui/icons';
import { SITE_BRAND } from '@/config/siteConfig';
import {
  catalogService,
  type CatalogProduct,
} from '@/features/catalog/catalog.service';
import type { Product } from '@/types';
import { RestaurantStatusBadge } from '@/components/store/RestaurantStatusBadge';
import {
  isRestaurantOpenNow,
  isRestaurantStore,
} from '@/features/store/utils/restaurantHours';
import {
  getAttributeKey,
  getAttributeDisplayName,
  isColorAttribute,
  isSizeAttribute,
} from '@/shared/lib/attributeUtils';
import { ColorSwatch } from '@/components/ui/ColorSwatch';

interface VariantDefLike {
  key?: string;
  name: string;
  values: string[];
}

function getAttrLabel(def: Pick<VariantDefLike, 'key' | 'name'>): string {
  return (def.name || def.key || '').trim();
}

function getAttrValueFromMap(
  attrs: Record<string, string> | undefined,
  def: Pick<VariantDefLike, 'key' | 'name'>
): string | undefined {
  if (!attrs || typeof attrs !== 'object') return undefined;
  const defKey = (def.key || '').trim();
  const defName = (def.name || '').trim();
  const canonKey = getAttributeKey(def).trim();
  const canonName = getAttributeDisplayName(def).trim();
  const targets = new Set(
    [defKey, defName, canonKey, canonName]
      .filter(Boolean)
      .map((s) => s.toLowerCase())
  );
  const defIsColor = isColorAttribute(defKey) || isColorAttribute(defName);
  const defIsSize = isSizeAttribute(defKey) || isSizeAttribute(defName);

  for (const [k, v] of Object.entries(attrs)) {
    const kl = k.trim().toLowerCase();
    if (
      targets.has(kl) ||
      (defIsColor && isColorAttribute(kl)) ||
      (defIsSize && isSizeAttribute(kl))
    ) {
      const str = String(v ?? '').trim();
      if (str) return str;
    }
  }
  return undefined;
}

function sortDefinitionsColorFirst(defs: VariantDefLike[]): VariantDefLike[] {
  if (defs.length <= 1) return defs;
  const colorIdx = defs.findIndex(
    (d) => isColorAttribute(d.key || '') || isColorAttribute(d.name || '')
  );
  if (colorIdx <= 0) return defs;
  return [defs[colorIdx], ...defs.slice(0, colorIdx), ...defs.slice(colorIdx + 1)];
}

function buildCanonicalAttributes(
  defs: VariantDefLike[],
  rawAttrs: Record<string, string> | undefined
): Record<string, string> {
  if (!rawAttrs) return {};
  if (defs.length === 0) return { ...rawAttrs };
  const result: Record<string, string> = {};
  for (const def of defs) {
    const val = getAttrValueFromMap(rawAttrs, def);
    const label = getAttrLabel(def);
    if (label && val) {
      result[label] = val;
    }
  }
  return Object.keys(result).length > 0 ? result : { ...rawAttrs };
}

function ProductDetailInner({ id }: { id: string }) {
  const { addToCart } = useCart();
  const { isWished: checkIsWished, toggleWishlist } = useWishlist();
  const { success: toastSuccess, error: toastError } = useToast();

  const [product, setProduct] = useState<CatalogProduct | Product | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [relatedProducts, setRelatedProducts] = useState<(CatalogProduct | Product)[]>([]);

  const [selectedImage, setSelectedImage] = useState<string>('');
  const [loadingPhotoSrc, setLoadingPhotoSrc] = useState<string | null>(null);
  const [selectedAttributes, setSelectedAttributes] = useState<Record<string, string>>({});
  const [quantity, setQuantity] = useState(1);
  const isWished = product ? checkIsWished(product.id) : false;
  const [isAnonymousVendor, setIsAnonymousVendor] = useState(false);
  const [descExpanded, setDescExpanded] = useState(false);
  const [addedBanner, setAddedBanner] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState(false);

  // Modals & Bottom Sheets
  const [specsDrawerOpen, setSpecsDrawerOpen] = useState(false);
  const [zoomOpen, setZoomOpen] = useState(false);

  // Fetch product & related products
  useEffect(() => {
    let active = true;

    catalogService
      .getProduct(id)
      .then((item) => {
        if (!active) return;
        setProduct(item);
        setIsAnonymousVendor(Boolean(item.isAnonymousVendor));

        let initialVariant = null;
        if (item.variants && item.variants.length > 0) {
          initialVariant =
            (isRestaurantStore(item.vendor)
              ? item.variants[0]
              : item.variants.find((v) => (Number(v.stock) || 0) > 0)) ||
            item.variants[0];
          const rawDefs =
            'variantDefinitions' in item && Array.isArray(item.variantDefinitions)
              ? item.variantDefinitions
              : [];
          const orderedDefs = sortDefinitionsColorFirst(rawDefs);
          if (initialVariant?.attributes) {
            setSelectedAttributes(
              buildCanonicalAttributes(orderedDefs, initialVariant.attributes)
            );
          }
        }

        const initVariantImg =
          initialVariant?.image ||
          (initialVariant?.images && initialVariant.images[0]);
        if (initVariantImg) {
          setSelectedImage(initVariantImg);
        } else if (item.image) {
          setSelectedImage(item.image);
        } else {
          setSelectedImage('/placeholder_product.svg');
        }

        const catId = 'categoryId' in item ? item.categoryId : undefined;
        if (catId) {
          catalogService
            .getProducts({ categoryId: catId, excludeId: item.id })
            .then((items) => {
              if (active) setRelatedProducts(items.slice(0, 4));
            })
            .catch(() => {
              if (active) setRelatedProducts([]);
            });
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

  // Close lightbox on Escape key
  useEffect(() => {
    if (!zoomOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setZoomOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [zoomOpen]);

  const rawVariantDefinitions = useMemo(
    () =>
      product && 'variantDefinitions' in product && product.variantDefinitions
        ? product.variantDefinitions
        : [],
    [product]
  );

  const orderedDefinitions = useMemo(
    () => sortDefinitionsColorFirst(rawVariantDefinitions),
    [rawVariantDefinitions]
  );

  const productVariants = useMemo(
    () =>
      product && 'variants' in product && Array.isArray(product.variants)
        ? product.variants
        : [],
    [product]
  );

  const isSimpleProduct = Boolean(
    (product && 'isSimple' in product && product.isSimple) ||
      orderedDefinitions.length === 0
  );
  const hasStockLimit = !isRestaurantStore(product?.vendor);

  const cascadingSteps = useMemo(() => {
    if (orderedDefinitions.length === 0) return [];
    let runningVariants = productVariants;

    return orderedDefinitions.map((def) => {
      const displayName = getAttrLabel(def);
      const presentValuesMap = new Map<string, string>();

      if (runningVariants.length > 0) {
        const rawUnique: string[] = [];
        const seenLower = new Set<string>();
        for (const v of runningVariants) {
          const val = getAttrValueFromMap(v.attributes, def);
          if (val && !seenLower.has(val.toLowerCase())) {
            seenLower.add(val.toLowerCase());
            rawUnique.push(val);
          }
        }

        // Preserve category/product defined ordering first, then append any additional variant values
        for (const dv of def.values || []) {
          const matched = rawUnique.find(
            (rv) => rv.toLowerCase() === dv.trim().toLowerCase()
          );
          if (matched && !presentValuesMap.has(matched.toLowerCase())) {
            presentValuesMap.set(matched.toLowerCase(), matched);
          }
        }
        for (const rv of rawUnique) {
          if (!presentValuesMap.has(rv.toLowerCase())) {
            presentValuesMap.set(rv.toLowerCase(), rv);
          }
        }
      } else {
        for (const dv of def.values || []) {
          const trimmed = dv.trim();
          if (trimmed && !presentValuesMap.has(trimmed.toLowerCase())) {
            presentValuesMap.set(trimmed.toLowerCase(), trimmed);
          }
        }
      }

      const values = Array.from(presentValuesMap.values());
      const rawSelected = getAttrValueFromMap(selectedAttributes, def);
      const activeValue =
        (rawSelected &&
          values.find((v) => v.toLowerCase() === rawSelected.toLowerCase())) ||
        values[0] ||
        '';

      const optionStates = values.map((val) => {
        const matchingForOption = runningVariants.filter((v) => {
          const vVal = getAttrValueFromMap(v.attributes, def);
          return vVal?.toLowerCase() === val.toLowerCase();
        });
        const inStock =
          !hasStockLimit ||
          runningVariants.length === 0 ||
          matchingForOption.some((v) => (Number(v.stock) || 0) > 0);
        return {
          value: val,
          inStock,
        };
      });

      if (activeValue && runningVariants.length > 0) {
        runningVariants = runningVariants.filter((v) => {
          const vVal = getAttrValueFromMap(v.attributes, def);
          return vVal?.toLowerCase() === activeValue.toLowerCase();
        });
      }

      return {
        def,
        attrKey: def.key || def.name,
        displayName,
        isColor: isColorAttribute(def.key || '') || isColorAttribute(displayName),
        activeValue,
        options: optionStates,
      };
    });
  }, [hasStockLimit, orderedDefinitions, productVariants, selectedAttributes]);

  const selectedVariant = useMemo(() => {
    if (productVariants.length === 0) return null;
    if (cascadingSteps.length === 0) {
      return (
        (hasStockLimit
          ? productVariants.find((v) => (Number(v.stock) || 0) > 0)
          : productVariants[0]) ||
        productVariants[0]
      );
    }

    const matching = productVariants.filter((v) =>
      cascadingSteps.every((step) => {
        if (!step.activeValue) return true;
        const vVal = getAttrValueFromMap(v.attributes, step.def);
        return vVal?.toLowerCase() === step.activeValue.toLowerCase();
      })
    );

    if (matching.length > 0) {
      return (hasStockLimit
        ? matching.find((v) => (Number(v.stock) || 0) > 0)
        : matching[0]) || matching[0];
    }

    // Fallback to matching at least the primary attribute if variant matrix is sparse
    const firstStep = cascadingSteps[0];
    if (firstStep?.activeValue) {
      const primaryMatch = productVariants.find((v) => {
        const vVal = getAttrValueFromMap(v.attributes, firstStep.def);
        return vVal?.toLowerCase() === firstStep.activeValue.toLowerCase();
      });
      if (primaryMatch) return primaryMatch;
    }

    return productVariants[0];
  }, [hasStockLimit, productVariants, cascadingSteps]);

  const currentPrice = selectedVariant?.price ?? product?.price ?? 0;
  const selectedMeal = !hasStockLimit && selectedVariant;
  const currentOriginalPrice = selectedMeal
    ? selectedMeal.compareAtPrice ?? undefined
    : selectedVariant?.compareAtPrice ?? product?.originalPrice;
  const currentDiscount =
    currentOriginalPrice && currentOriginalPrice > currentPrice
      ? Math.round(currentOriginalPrice - currentPrice)
      : selectedMeal ? undefined : product?.discountAmount;
  const currentDiscountPercent =
    currentOriginalPrice && currentOriginalPrice > currentPrice
      ? Math.round(
          ((currentOriginalPrice - currentPrice) / currentOriginalPrice) * 100
        )
      : 0;
  const currentStock =
    selectedVariant?.stock ??
    (product && 'stock' in product ? product.stock : product?.inStock ? 10 : 0);
  const isOutOfStock = hasStockLimit && currentStock <= 0;

  const gallery = useMemo(() => {
    if (!product) return ['/placeholder_product.svg'];
    const list: string[] = [];

    if (
      product.image &&
      product.image.trim() &&
      product.image !== '/placeholder_product.svg'
    ) {
      list.push(product.image.trim());
    }
    if (product.gallery && product.gallery.length > 0) {
      product.gallery.forEach((img) => {
        if (
          img &&
          img.trim() &&
          !list.includes(img.trim()) &&
          img !== '/placeholder_product.svg'
        ) {
          list.push(img.trim());
        }
      });
    }
    if ('variants' in product && product.variants?.length) {
      product.variants.forEach((v) => {
        if (v.images && v.images.length > 0) {
          v.images.forEach((img) => {
            if (
              img &&
              img.trim() &&
              !list.includes(img.trim()) &&
              img !== '/placeholder_product.svg'
            ) {
              list.push(img.trim());
            }
          });
        }
      });
    }
    if ('colorImageMap' in product && product.colorImageMap) {
      Object.values(product.colorImageMap).forEach((img) => {
        if (
          img &&
          img.trim() &&
          !list.includes(img.trim()) &&
          img !== '/placeholder_product.svg'
        ) {
          list.push(img.trim());
        }
      });
    }

    return list.length > 0 ? list : ['/placeholder_product.svg'];
  }, [product]);

  const handleSelectAttributeAtStep = (stepIdx: number, val: string) => {
    const nextAttrs: Record<string, string> = {};
    let runningVariants = productVariants;

    for (let i = 0; i < orderedDefinitions.length; i += 1) {
      const def = orderedDefinitions[i];
      const label = getAttrLabel(def);

      let chosenVal = '';
      if (i < stepIdx) {
        const existing = getAttrValueFromMap(selectedAttributes, def);
        const candidates = runningVariants
          .map((v) => getAttrValueFromMap(v.attributes, def))
          .filter((x): x is string => Boolean(x));
        chosenVal =
          (existing &&
            candidates.find((c) => c.toLowerCase() === existing.toLowerCase())) ||
          candidates[0] ||
          '';
      } else if (i === stepIdx) {
        chosenVal = val;
      } else {
        const candidates: string[] = [];
        const seen = new Set<string>();
        for (const v of runningVariants) {
          const vVal = getAttrValueFromMap(v.attributes, def);
          if (vVal && !seen.has(vVal.toLowerCase())) {
            seen.add(vVal.toLowerCase());
            candidates.push(vVal);
          }
        }

        const prevVal = getAttrValueFromMap(selectedAttributes, def);
        const prevMatchingInStock = !hasStockLimit || (prevVal
          ? runningVariants.some(
              (v) =>
                getAttrValueFromMap(v.attributes, def)?.toLowerCase() ===
                  prevVal.toLowerCase() && (Number(v.stock) || 0) > 0
            )
          : false);

        if (
          prevVal &&
          candidates.some((c) => c.toLowerCase() === prevVal.toLowerCase()) &&
          (!hasStockLimit ||
            prevMatchingInStock ||
            !runningVariants.some((v) => (Number(v.stock) || 0) > 0))
        ) {
          chosenVal =
            candidates.find((c) => c.toLowerCase() === prevVal.toLowerCase()) ||
            prevVal;
        } else {
          const inStockCandidate = hasStockLimit ? candidates.find((c) =>
            runningVariants.some(
              (v) =>
                getAttrValueFromMap(v.attributes, def)?.toLowerCase() ===
                  c.toLowerCase() && (Number(v.stock) || 0) > 0
            )
          ) : candidates[0];
          chosenVal = inStockCandidate || candidates[0] || '';
        }
      }

      if (label && chosenVal) {
        nextAttrs[label] = chosenVal;
        if (runningVariants.length > 0) {
          runningVariants = runningVariants.filter((v) => {
            const vVal = getAttrValueFromMap(v.attributes, def);
            return vVal?.toLowerCase() === chosenVal.toLowerCase();
          });
        }
      }
    }

    setSelectedAttributes(nextAttrs);

    const resolvedVariant =
      (hasStockLimit
        ? runningVariants.find((v) => (Number(v.stock) || 0) > 0)
        : runningVariants[0]) || runningVariants[0];
    if (hasStockLimit && resolvedVariant && (Number(resolvedVariant.stock) || 0) > 0) {
      setQuantity((q) => Math.min(q, Number(resolvedVariant.stock)));
    }

    const vImg =
      resolvedVariant?.image ||
      (resolvedVariant?.images && resolvedVariant.images[0]);
    if (vImg) {
      setSelectedImage(vImg);
      return;
    }

    const colorStep = orderedDefinitions.find(
      (d) => isColorAttribute(d.key || '') || isColorAttribute(d.name || '')
    );
    const chosenColor = colorStep
      ? getAttrValueFromMap(nextAttrs, colorStep)
      : undefined;
    if (
      chosenColor &&
      product &&
      'colorImageMap' in product &&
      product.colorImageMap?.[chosenColor]
    ) {
      const nextImg = product.colorImageMap[chosenColor];
      if (nextImg !== selectedImage) {
        setLoadingPhotoSrc(productDetailImage(nextImg).src);
      }
      setSelectedImage(nextImg);
    }
  };

  const handleSelectImage = (img: string) => {
    if (img !== selectedImage) {
      setLoadingPhotoSrc(productDetailImage(img).src);
    }
    setSelectedImage(img);
    if (productVariants.length > 0) {
      const matchingVariants = productVariants.filter(
        (v) =>
          (v.image && v.image === img) || (v.images && v.images.includes(img))
      );
      const match =
        (hasStockLimit
          ? matchingVariants.find((v) => (Number(v.stock) || 0) > 0)
          : matchingVariants[0]) ||
        matchingVariants[0];
      if (match?.attributes) {
        setSelectedAttributes(
          buildCanonicalAttributes(orderedDefinitions, match.attributes)
        );
        return;
      }
    }
    if (product && 'colorImageMap' in product && product.colorImageMap) {
      const entry = Object.entries(product.colorImageMap).find(
        ([, mappedUrl]) => mappedUrl === img
      );
      if (entry) {
        const [colorName] = entry;
        const colorStepIdx = orderedDefinitions.findIndex(
          (d) => isColorAttribute(d.key || '') || isColorAttribute(d.name || '')
        );
        if (colorStepIdx >= 0) {
          handleSelectAttributeAtStep(colorStepIdx, colorName);
        }
      }
    }
  };

  const handleQuantity = (delta: number) => {
    setQuantity((prev) => {
      const next = prev + delta;
      if (next < 1) return 1;
      if (hasStockLimit && currentStock > 0 && next > currentStock) return currentStock;
      return hasStockLimit ? next : Math.min(next, 1000);
    });
  };

  const handleAddToCart = async () => {
    if (!product || isAdding) return;
    if (isRestaurantStore(product.vendor) && !isRestaurantOpenNow(product.vendor)) {
      toastError('المطعم مغلق حالياً', 'لا يمكن إضافة وجبات من مطعم مغلق في الوقت الحالي');
      return;
    }
    if (isOutOfStock) {
      toastError('غير متوفر حالياً', 'هذا الخيار نفد من المخزون مؤقتاً');
      return;
    }

    setIsAdding(true);
    try {
      const colorVal = Object.entries(selectedAttributes).find(
        ([k]) => isColorAttribute(k)
      )?.[1];
      const sizeVal = Object.entries(selectedAttributes).find(
        ([k]) => isSizeAttribute(k)
      )?.[1];
      const activeImage =
        selectedVariant?.image ||
        (selectedVariant?.images && selectedVariant.images[0]) ||
        selectedImage ||
        product.image;

      const canonicalVariantAttrs = buildCanonicalAttributes(
        orderedDefinitions,
        selectedVariant?.attributes || selectedAttributes
      );

      const result = await addToCart(
        {
          ...product,
          image: activeImage,
          price: currentPrice,
          originalPrice: currentOriginalPrice,
          discountAmount: currentDiscount,
          variantId: selectedVariant?._id,
          variantAttributes: canonicalVariantAttrs,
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

      const attrSummary = Object.values(canonicalVariantAttrs).filter(Boolean).join(' · ');
      setAddedBanner(
        `✓ أضيفت ${quantity} قطعة${attrSummary ? ` (${attrSummary})` : ''} إلى السلة.`
      );
      toastSuccess(
        `تمت إضافة (${quantity}) من "${product.title.substring(0, 24)}" للسلة`
      );
    } finally {
      setIsAdding(false);
    }
  };

  const shareProduct = () => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      navigator
        .share({
          title: product?.title || SITE_BRAND.name,
          url: window.location.href,
        })
        .catch(() => {});
    } else if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(window.location.href);
      toastSuccess('تم نسخ رابط المنتج إلى الحافظة');
    }
  };
  const handleWishlistToggle = async () => {
    if (!product) return;
    const res = await toggleWishlist(product);
    if (!res.success) {
      toastError(res.message || '\u062a\u0639\u0630\u0631 \u062a\u062d\u062f\u064a\u062b \u0627\u0644\u0645\u0641\u0636\u0644\u0629');
      return;
    }
    toastSuccess(
      res.added
        ? '\u062a\u0645 \u062d\u0641\u0638 \u0627\u0644\u0645\u0646\u062a\u062c \u0641\u064a \u0627\u0644\u0645\u0641\u0636\u0644\u0629'
        : '\u062a\u0645\u062a \u0627\u0644\u0625\u0632\u0627\u0644\u0629 \u0645\u0646 \u0627\u0644\u0645\u0641\u0636\u0644\u0629'
    );
  };

  if (isLoading && !product) {
    return (
      <main className="w-full max-w-[var(--container-max)] mx-auto px-4 min-[801px]:px-6 py-8">
        <div className="grid grid-cols-1 min-[801px]:grid-cols-[1.2fr_1fr] gap-6 animate-pulse">
          <div className="aspect-square max-h-[460px] rounded-[14px] bg-[var(--brand-surface-alt)]" />
          <div className="rounded-[14px] border border-[var(--brand-border)] bg-[var(--brand-surface)] p-6 space-y-4">
            <div className="h-6 w-2/3 bg-[var(--brand-surface-alt)] rounded" />
            <div className="h-4 w-1/3 bg-[var(--brand-surface-alt)] rounded" />
            <div className="h-10 w-1/4 bg-[var(--brand-surface-alt)] rounded" />
            <div className="h-24 w-full bg-[var(--brand-surface-alt)] rounded" />
            <div className="h-12 w-full bg-[var(--brand-surface-alt)] rounded-[8px]" />
          </div>
        </div>
      </main>
    );
  }

  if (!product) {
    return (
      <main className="w-full max-w-[var(--container-max)] mx-auto px-4 min-[801px]:px-6 py-16 text-center">
        <div className="max-w-md mx-auto bg-[var(--brand-surface)] border border-[var(--brand-border)] rounded-[14px] p-8 flex flex-col items-center gap-3.5">
          <div className="w-12 h-12 rounded-full bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] flex items-center justify-center">
            <IconPackage size={22} aria-hidden="true" />
          </div>
          <h1 className="font-alexandria text-lg font-bold text-[var(--brand-dark)] m-0">
            عذراً، المنتج غير متوفر حالياً
          </h1>
          <p className="text-[13px] text-[var(--brand-muted)] m-0">
            ربما انتهت كمية هذا المنتج أو تم إخفاؤه من قبل المتجر.
          </p>
          <Link
            href="/explore"
            className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-[var(--radius-btn)] bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-xs font-bold no-underline transition-colors"
          >
            العودة لتصفح المنتجات
          </Link>
        </div>
      </main>
    );
  }

  const activePhoto =
    (selectedImage && selectedImage.trim()) ||
    (product.image && product.image.trim()) ||
    '/placeholder_product.svg';
  const mainImgProps = productDetailImage(activePhoto);
  const isPhotoLoading =
    loadingPhotoSrc !== null && loadingPhotoSrc === mainImgProps.src;
  const hasRating =
    typeof product.rating === 'number' &&
    product.rating > 0 &&
    typeof product.reviewsCount === 'number' &&
    product.reviewsCount > 0;
  const soldCount =
    'soldCount' in product && typeof product.soldCount === 'number'
      ? product.soldCount
      : 0;
  const descriptionText =
    product.description ||
    'متوفر للطلب والتوصيل عبر سَدِيم.';
  const isLongDescription = descriptionText.length > 150;

  return (
    <div className="min-h-[80vh] bg-[var(--brand-bg)]">
    <main className="w-full min-w-0 max-w-[var(--container-max)] mx-auto px-3.5 min-[801px]:px-6 pt-3 pb-24 min-[801px]:pb-12 overflow-x-clip min-[801px]:overflow-visible">
      <Breadcrumbs
        items={[
          { label: 'الرئيسية', href: '/' },
          { label: 'المنتجات', href: '/explore' },
          ...(('categoryTitle' in product && product.categoryTitle) || product.category
            ? [{
                label: ('categoryTitle' in product && product.categoryTitle) || product.category || '',
                href: 'categoryId' in product && product.categoryId ? `/explore?category=${encodeURIComponent(product.categoryId)}` : '/explore',
              }]
            : []),
          { label: product.title },
        ]}
        className="mb-3"
      />

      {/* Sadeem V6 Modern Product Detail Layout */}
      <div className="grid grid-cols-1 min-[860px]:grid-cols-[minmax(0,1.08fr)_minmax(360px,0.92fr)] gap-5 min-[860px]:gap-8 items-start">
        {/* 1. MEDIA GALLERY (Sticky on Desktop) */}
        <section
          aria-label="معرض صور المنتج"
          className="min-w-0 min-[860px]:sticky min-[860px]:top-24 bg-white rounded-[24px] border border-[#EEEEF4] p-3.5 sm:p-5 shadow-[0_6px_24px_rgba(23,25,49,0.04)]"
        >
          <div className="flex flex-col-reverse min-[801px]:grid min-[801px]:grid-cols-[auto_minmax(0,1fr)] gap-3 items-stretch min-[801px]:items-start">
            {gallery.length > 1 && (
              <div className="flex flex-row min-[801px]:flex-col gap-2 max-w-full overflow-x-auto min-[801px]:overflow-x-visible min-[801px]:overflow-y-auto min-[801px]:max-h-[450px] p-0.5 no-scrollbar">
                {gallery.map((img, idx) => {
                  const active = activePhoto === img;
                  return (
                    <button
                      key={idx}
                      type="button"
                      aria-pressed={active}
                      aria-label={`عرض الصورة ${idx + 1}`}
                      onClick={() => handleSelectImage(img)}
                      className={`w-[56px] h-[56px] min-[801px]:w-[62px] min-[801px]:h-[62px] shrink-0 rounded-[14px] p-1 bg-[#FAFAFD] border overflow-hidden cursor-pointer transition-all ${
                        active
                          ? 'border-[var(--brand-primary)] bg-[#EFEDFF] ring-2 ring-[var(--brand-primary)]/25'
                          : 'border-[#EEEEF4] hover:border-[#D8D4F9]'
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={productImageUrl(img, 'thumbnail')} alt="" className="w-full h-full object-contain" />
                    </button>
                  );
                })}
              </div>
            )}

            <div
              className={`relative w-full rounded-[18px] bg-[#F7F7FB] overflow-hidden h-[310px] sm:h-[390px] min-[860px]:h-[450px] ${
                gallery.length <= 1 ? 'min-[801px]:col-span-2' : ''
              }`}
            >
              {currentDiscountPercent > 0 && (
                <div className="absolute top-3.5 start-3.5 z-10 pointer-events-none">
                  <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#147964] text-white text-xs font-extrabold shadow-xs">
                    خصم {currentDiscountPercent}%
                  </span>
                </div>
              )}

              {gallery.length > 1 && (
                <div className="absolute top-3.5 end-3.5 z-10 pointer-events-none">
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-white/90 backdrop-blur-xs border border-[#EEEEF4] text-[11px] font-bold text-[#151731] tabular-nums">
                    {Math.max(1, gallery.indexOf(activePhoto) + 1)} / {gallery.length}
                  </span>
                </div>
              )}

              <button
                type="button"
                onClick={() => setZoomOpen(true)}
                aria-label="تكبير الصورة"
                className="absolute bottom-3.5 end-3.5 z-10 w-10 h-10 rounded-full bg-[#171931]/85 hover:bg-[#171931] text-white shadow-sm flex items-center justify-center border-0 cursor-pointer transition-transform hover:scale-105"
              >
                <IconZoomIn size={16} aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => setZoomOpen(true)}
                aria-label={`معاينة صورة ${product.title}`}
                className="absolute inset-0 w-full h-full flex items-center justify-center bg-transparent border-0 p-5 cursor-zoom-in"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  {...mainImgProps}
                  alt={product.title}
                  onLoad={() => setLoadingPhotoSrc(null)}
                  onError={() => setLoadingPhotoSrc(null)}
                  className={`w-full h-full object-contain transition-all duration-300 hover:scale-[1.03] ${
                    isPhotoLoading ? 'opacity-40 blur-[1px]' : 'opacity-100'
                  }`}
                />
                {isPhotoLoading && (
                  <span
                    role="status"
                    aria-label="جارٍ تحميل الصورة"
                    className="absolute inset-0 flex items-center justify-center bg-white/45 backdrop-blur-[2px] pointer-events-none"
                  >
                    <span className="w-9 h-9 rounded-full border-3 border-[#4936D7] border-t-transparent animate-spin shadow-xs" />
                  </span>
                )}
              </button>
            </div>
          </div>
        </section>

        {/* 2. UNIFIED BUY BOX & PRODUCT DETAILS */}
        <article className="min-w-0 bg-white rounded-[24px] border border-[#EEEEF4] p-4 sm:p-6 min-[860px]:p-7 shadow-[0_6px_24px_rgba(23,25,49,0.04)] space-y-5">
          {/* Store + Social Proof + Share */}
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center flex-wrap gap-2">
              {isAnonymousVendor ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E9F7F3] text-[#147964] text-xs font-extrabold">
                  <span>توريد مباشر عبر {SITE_BRAND.name}</span>
                </span>
              ) : (
                <>
                  <Link
                    href={`/store/${product.vendor?.id || ''}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EFEDFF] text-[#4936D7] text-xs font-extrabold hover:bg-[#E5E1FF] transition-colors no-underline"
                  >
                    <IconStore size={13} aria-hidden="true" />
                    <span>{product.vendor?.name || 'متجر محلي'}</span>
                  </Link>
                  {product.vendor?.city ? (
                    <span className="text-xs text-[#63687C] font-medium">· {product.vendor.city}</span>
                  ) : null}
                  <RestaurantStatusBadge store={product.vendor} size="sm" />
                </>
              )}
            </div>

            <div className="flex items-center gap-2">
              {hasRating && (
                <button
                  type="button"
                  onClick={() =>
                    document
                      .getElementById('reviews-section')
                      ?.scrollIntoView({ behavior: 'smooth' })
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FFF7E2] border border-[#F3DFB1] text-xs font-bold text-[#151731] cursor-pointer"
                >
                  <IconStar size={13} className="text-[#F59E0B]" aria-hidden="true" />
                  <bdi className="font-extrabold">{product.rating?.toFixed(1)}</bdi>
                  <span className="text-[#63687C]">({product.reviewsCount})</span>
                </button>
              )}
              <button
                type="button"
                onClick={shareProduct}
                aria-label="مشاركة رابط المنتج"
                title="مشاركة"
                className="inline-flex items-center justify-center w-[38px] h-[38px] rounded-full border border-[#EEEEF4] bg-[#FAFAFD] text-[#63687C] hover:text-[#4936D7] hover:border-[#D8D4F9] shrink-0 cursor-pointer transition-colors"
              >
                <IconShare2 size={15} aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Product Title */}
          <div>
            <h1 className="font-alexandria text-[20px] sm:text-[24px] min-[860px]:text-[26px] font-extrabold leading-[1.35] text-[#151731] m-0">
              {product.title}
            </h1>
            {soldCount > 0 && (
              <span className="inline-flex items-center gap-1.5 mt-2 text-[11.5px] font-bold text-[#4936D7]">
                <IconShoppingBag size={12} aria-hidden="true" />
                <span>طُلب {soldCount} مرة عبر {SITE_BRAND.name}</span>
              </span>
            )}
          </div>

          {/* Price Showcase Box */}
          <div className="rounded-[18px] bg-[#FAFAFD] border border-[#EEEEF4] px-4 py-3.5 flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-baseline flex-wrap gap-2.5">
              <strong className="font-alexandria text-[28px] min-[860px]:text-[32px] leading-none font-black text-[#151731] tabular-nums">
                <bdi>{currentPrice.toLocaleString('en-US')} ₪</bdi>
              </strong>
              {currentOriginalPrice && currentOriginalPrice > currentPrice && (
                <del className="text-sm text-[#63687C] tabular-nums">
                  <bdi>{currentOriginalPrice.toLocaleString('en-US')} ₪</bdi>
                </del>
              )}
              {currentDiscount && currentDiscount > 0 && (
                <Badge variant="trust" size="sm" className="font-extrabold">
                  {currentDiscountPercent > 0
                    ? `وفر ${currentDiscountPercent}%`
                    : `وفر ${currentDiscount} ₪`}
                </Badge>
              )}
            </div>

            {!isOutOfStock ? (
              isRestaurantStore(product.vendor) && !isRestaurantOpenNow(product.vendor) ? (
                <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-rose-50 border border-rose-200 text-[11px] font-bold text-rose-700">
                  المطعم مغلق حالياً
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#E9F7F3] text-[#147964] text-[11.5px] font-extrabold">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#147964]" />
                  <span>
                    {isRestaurantStore(product.vendor)
                      ? 'جاهز للتحضير'
                      : `متوفر (${currentStock})`}
                  </span>
                </span>
              )
            ) : (
              <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-[#FFF0F3] text-[#EC466D] text-[11.5px] font-extrabold">
                نفد المخزون
              </span>
            )}
          </div>

          {/* Expandable Product Description */}
          <div>
            <p
              className={`text-[13px] sm:text-sm leading-[1.7] text-[#63687C] m-0 whitespace-pre-line ${
                !descExpanded && isLongDescription ? 'line-clamp-3' : ''
              }`}
            >
              {descriptionText}
            </p>
            {isLongDescription && (
              <button
                type="button"
                onClick={() => setDescExpanded((prev) => !prev)}
                className="min-h-[34px] bg-transparent border-0 p-0 mt-1 text-xs font-bold text-[#4936D7] underline underline-offset-4 cursor-pointer"
              >
                {descExpanded ? 'عرض أقل' : 'اقرأ الوصف كاملاً'}
              </button>
            )}
          </div>

          {/* Dynamic Cascading Variant Options */}
          {!isSimpleProduct && cascadingSteps.length > 0 && (
            <div className="space-y-4 pt-4 border-t border-[#EEEEF4]">
              {cascadingSteps.map((step, stepIdx) => (
                <div key={step.attrKey} className="space-y-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="m-0 text-[13px] sm:text-sm font-extrabold text-[#151731]">
                      {step.displayName}
                    </h2>
                    {step.activeValue && (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#EFEDFF] text-[#4936D7] text-[11px] font-bold">
                        {step.activeValue}
                      </span>
                    )}
                  </div>

                  <div className="flex items-stretch flex-wrap gap-2">
                    {step.isColor
                      ? step.options.map((opt) => {
                          const isActive =
                            step.activeValue.toLowerCase() === opt.value.toLowerCase();
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              aria-pressed={isActive}
                              onClick={() =>
                                handleSelectAttributeAtStep(stepIdx, opt.value)
                              }
                              className={`relative flex flex-col items-center gap-1 min-w-[60px] max-w-[110px] min-h-[56px] p-1.5 rounded-[14px] border cursor-pointer transition-all ${
                                isActive
                                  ? 'bg-[#EFEDFF] border-[#4936D7] font-extrabold text-[#151731]'
                                  : 'bg-white border-[#EEEEF4] hover:border-[#D8D4F9] text-[#63687C]'
                              } ${!opt.inStock ? 'opacity-55' : ''}`}
                            >
                              <ColorSwatch value={opt.value} size="lg" active={isActive} />
                              <small dir="auto" className="text-[11px] leading-tight text-center [overflow-wrap:anywhere] max-w-full">
                                {opt.value}
                              </small>
                            </button>
                          );
                        })
                      : step.options.map((opt) => {
                          const isActive =
                            step.activeValue.toLowerCase() === opt.value.toLowerCase();
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              aria-pressed={isActive}
                              onClick={() =>
                                handleSelectAttributeAtStep(stepIdx, opt.value)
                              }
                              className={`min-w-[54px] min-h-[40px] px-4 py-1.5 rounded-full border text-[13px] font-bold cursor-pointer transition-all ${
                                isActive
                                  ? 'border-[#171931] bg-[#171931] text-white shadow-xs'
                                  : opt.inStock
                                  ? 'border-[#EEEEF4] bg-[#FAFAFD] text-[#151731] hover:border-[#D8D4F9]'
                                  : 'border-dashed border-[#EEEEF4] bg-[#FAFAFD] text-[#63687C] opacity-60 line-through'
                              }`}
                            >
                              {opt.value}
                            </button>
                          );
                        })}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Availability + Quantity + Primary Add CTA */}
          <div className="pt-4 border-t border-[#EEEEF4]">
            {!isOutOfStock && isRestaurantStore(product.vendor) && !isRestaurantOpenNow(product.vendor) && (
              <p className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-[12px] px-3.5 py-2.5 mb-3 m-0">
                المطعم مغلق حالياً — يمكنك الطلب مجدداً ضمن ساعات العمل الموضّحة أعلاه.
              </p>
            )}

            <div className="flex flex-wrap min-[801px]:grid min-[801px]:grid-cols-[auto_minmax(0,1fr)_auto] items-stretch gap-2.5">
              {!isOutOfStock && !(isRestaurantStore(product.vendor) && !isRestaurantOpenNow(product.vendor)) && (
                <div className="grid grid-cols-[44px_minmax(24px,auto)_44px] items-center border border-[#EEEEF4] rounded-full bg-[#FAFAFD] text-center font-bold order-1 min-[801px]:order-none">
                  <button
                    type="button"
                    aria-label="تقليل الكمية"
                    disabled={quantity <= 1}
                    onClick={() => handleQuantity(-1)}
                    className="min-h-[48px] border-0 rounded-full bg-transparent text-[#151731] hover:bg-[#EFEDFF] disabled:opacity-45 cursor-pointer flex items-center justify-center"
                  >
                    <IconMinus size={15} aria-hidden="true" />
                  </button>
                  <bdi className="text-sm font-extrabold text-[#151731] tabular-nums">
                    {quantity}
                  </bdi>
                  <button
                    type="button"
                    aria-label="زيادة الكمية"
                    disabled={(!hasStockLimit && quantity >= 1000) || (hasStockLimit && currentStock > 0 && quantity >= currentStock)}
                    onClick={() => handleQuantity(1)}
                    className="min-h-[48px] border-0 rounded-full bg-transparent text-[#151731] hover:bg-[#EFEDFF] disabled:opacity-45 cursor-pointer flex items-center justify-center"
                  >
                    <IconPlus size={15} aria-hidden="true" />
                  </button>
                </div>
              )}

              <Button
                variant="glow"
                size="lg"
                disabled={
                  isOutOfStock ||
                  (isRestaurantStore(product.vendor) && !isRestaurantOpenNow(product.vendor))
                }
                isLoading={isAdding}
                onClick={handleAddToCart}
                className={
                  isOutOfStock ||
                  (isRestaurantStore(product.vendor) && !isRestaurantOpenNow(product.vendor))
                    ? 'min-[801px]:col-span-2 flex-1 order-1 min-[801px]:order-none min-h-[50px] rounded-full'
                    : 'order-3 min-[801px]:order-none w-full min-[801px]:w-auto min-h-[50px] rounded-full'
                }
              >
                {isOutOfStock
                  ? 'غير متوفر حالياً'
                  : isRestaurantStore(product.vendor) && !isRestaurantOpenNow(product.vendor)
                  ? 'المطعم مغلق حالياً'
                  : `أضف للسلة — ${(currentPrice * quantity).toLocaleString('en-US')} ₪`}
              </Button>

              <button
                type="button"
                aria-label={isWished ? 'إزالة من المفضلة' : 'حفظ في المفضلة'}
                aria-pressed={isWished}
                onClick={handleWishlistToggle}
                className={`w-[50px] h-[50px] shrink-0 grid place-items-center rounded-full border cursor-pointer transition-colors ${
                  isOutOfStock ? 'order-2 min-[801px]:order-none' : 'order-2 min-[801px]:order-none ms-auto min-[801px]:ms-0'
                } ${
                  isWished
                    ? 'bg-[#FFF0F3] border-[#EC466D] text-[#EC466D]'
                    : 'bg-[#FAFAFD] border-[#EEEEF4] text-[#63687C] hover:text-[#EC466D] hover:border-[#F7B8C8]'
                }`}
              >
                <IconHeart size={20} filled={isWished} aria-hidden="true" />
              </button>
            </div>

            {addedBanner && (
              <div
                className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-3 px-3.5 py-2 rounded-[14px] bg-[#E9F7F3] border border-[#BBE4D9]"
                role="status"
              >
                <p className="m-0 text-xs font-bold text-[#147964]">
                  {addedBanner}
                </p>
                <Link
                  href="/cart"
                  className="inline-flex items-center min-h-[32px] text-xs font-extrabold text-[#4936D7] underline underline-offset-4"
                >
                  عرض السلة
                </Link>
              </div>
            )}

            {/* Trust Highlights & Specs Trigger */}
            <div className="mt-4 pt-3.5 border-t border-[#EEEEF4] flex items-center justify-between flex-wrap gap-2 text-[11.5px] text-[#63687C]">
              <div className="flex items-center flex-wrap gap-3">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <IconTruck size={14} className="text-[#147964]" aria-hidden="true" />
                  <span>توصيل مباشر</span>
                </span>
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <IconRotateCcw size={14} className="text-[#4936D7]" aria-hidden="true" />
                  <span>سياسة استرجاع واضحة</span>
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSpecsDrawerOpen(true)}
                className="bg-[#EFEDFF] hover:bg-[#E5E1FF] border-0 px-3 py-1.5 rounded-full text-[11.5px] font-bold text-[#4936D7] cursor-pointer transition-colors"
              >
                المواصفات والضمان
              </button>
            </div>
          </div>
        </article>
      </div>

      {/* REVIEWS SECTION */}
      <section
        id="reviews-section"
        className="mt-6 p-5 min-[801px]:p-6 rounded-[22px] border border-[var(--brand-border)] bg-[var(--brand-surface)] shadow-[var(--shadow-subtle)] scroll-mt-24"
      >
        <div className="grid grid-cols-1 min-[801px]:grid-cols-[minmax(190px,1fr)_minmax(0,2.5fr)] gap-5">
          <div className="flex min-[801px]:flex-col items-center min-[801px]:items-start justify-between gap-3 min-[801px]:pe-6 min-[801px]:border-e min-[801px]:border-[var(--brand-border)]">
            <div>
              <h2 className="font-alexandria text-lg font-bold text-[var(--brand-dark)] m-0 mb-2">
                تقييمات المنتج
              </h2>
              {hasRating ? (
                <div className="flex items-center gap-3">
                  <strong className="text-[36px] font-extrabold leading-none text-[var(--brand-dark)] tabular-nums">
                    <bdi>{product.rating?.toFixed(1)}</bdi>
                  </strong>
                  <div className="text-xs text-[var(--brand-muted)]">
                    <div
                      className="inline-flex items-center gap-0.5 text-[var(--brand-primary)]"
                      aria-hidden="true"
                    >
                      <IconStar size={14} />
                      <IconStar size={14} />
                      <IconStar size={14} />
                      <IconStar size={14} />
                      <IconStar size={14} />
                    </div>
                    <div>من {product.reviewsCount} تقييم</div>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-[var(--brand-muted)] m-0">
                  لا توجد تقييمات منشورة لهذا المنتج بعد.
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={() =>
                toastSuccess(
                  'إضافة التقييمات متاحة بعد استلام الطلب من صفحة طلباتي'
                )
              }
              className="min-h-[44px] px-3.5 py-2 rounded-[8px] border border-[var(--brand-border)] bg-white hover:border-[var(--brand-primary)] hover:bg-[var(--brand-primary-soft)] text-xs font-bold text-[var(--brand-primary-hover)] cursor-pointer transition-colors"
            >
              أضف تقييمك
            </button>
          </div>

          <div className="flex items-center">
            <p className="text-xs sm:text-sm text-[var(--brand-muted)] leading-relaxed m-0">
              {hasRating
                ? `يستند التقييم الظاهر إلى ${product.reviewsCount} مراجعة من مشترين سابقين عبر ${SITE_BRAND.name}.`
                : 'كن أول من يشارك تجربته بعد استلام هذا المنتج.'}
            </p>
          </div>
        </div>
      </section>

      {/* SIMILAR PRODUCTS */}
      {relatedProducts.length > 0 && (
        <section className="mt-8 pt-6 border-t border-[var(--brand-border)]">
          <div className="flex items-center justify-between gap-3 mb-4">
            <h2 className="font-alexandria text-lg font-bold text-[var(--brand-dark)] m-0">
              منتجات من الفئة نفسها
            </h2>
            <Link
              href="/explore"
              className="inline-flex items-center gap-1 min-h-[44px] text-xs font-bold text-[var(--brand-primary-hover)] hover:underline no-underline"
            >
              <span>مشاهدة الكل</span>
              <IconChevronLeft size={14} aria-hidden="true" />
            </Link>
          </div>

          <div className="grid grid-cols-2 min-[700px]:grid-cols-3 min-[1100px]:grid-cols-4 gap-3 min-[801px]:gap-5">
            {relatedProducts.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}

      {/* IMAGE ZOOM LIGHTBOX MODAL */}
      {zoomOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`معاينة صورة ${product.title}`}
          onClick={() => setZoomOpen(false)}
          className="fixed inset-0 z-[var(--z-modal)] bg-black/85 backdrop-blur-xs flex flex-col items-center justify-center p-4"
        >
          <button
            type="button"
            onClick={() => setZoomOpen(false)}
            aria-label="إغلاق المعاينة"
            className="absolute top-4 end-4 w-11 h-11 rounded-full bg-white/95 text-[var(--brand-dark)] flex items-center justify-center border-0 cursor-pointer shadow-md"
          >
            <IconX size={20} aria-hidden="true" />
          </button>

          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-3xl w-full max-h-[82vh] flex flex-col items-center gap-4"
          >
            <div className="w-full h-[58vh] sm:h-[68vh] rounded-[14px] bg-white p-3 sm:p-5 flex items-center justify-center overflow-hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={productImageUrl(activePhoto, 'zoom')}
                alt={product.title}
                className="w-full h-full object-contain"
              />
            </div>

            {gallery.length > 1 && (
              <div className="flex items-center gap-2 overflow-x-auto max-w-full p-1">
                {gallery.map((img, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSelectImage(img)}
                    className={`w-14 h-14 rounded-lg overflow-hidden border-2 bg-white p-0.5 cursor-pointer shrink-0 ${
                      activePhoto === img
                        ? 'border-[var(--brand-primary)]'
                        : 'border-white/40 opacity-75 hover:opacity-100'
                    }`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={productImageUrl(img, 'thumbnail')} alt="" className="w-full h-full object-contain" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SPECS & INSPECTION CHARTER DRAWER */}
      <BottomSheet
        isOpen={specsDrawerOpen}
        onClose={() => setSpecsDrawerOpen(false)}
        title="المواصفات والتوصيل"
      >
        <div className="flex flex-col gap-2.5 mb-4 text-xs">
          <div className="flex justify-between items-center p-2.5 bg-[var(--brand-surface-alt)] rounded-[8px]">
            <span className="text-[var(--brand-muted)]">القسم والتصنيف:</span>
            <strong className="text-[var(--brand-dark)]">
              {product.category || `متجر ${SITE_BRAND.name}`}
            </strong>
          </div>
          <div className="flex justify-between items-center p-2.5 bg-[var(--brand-surface-alt)] rounded-[8px]">
            <span className="text-[var(--brand-muted)]">المتجر والمنشأ:</span>
            <strong className="text-[var(--brand-dark)]">
              {isAnonymousVendor
                ? `توريد مباشر عبر ${SITE_BRAND.name}`
                : product.vendor?.city
                ? `${product.vendor?.name || 'متجر محلي'} · ${product.vendor.city}`
                : product.vendor?.name || 'متجر محلي'}
            </strong>
          </div>
          <div className="flex justify-between items-center p-2.5 bg-[var(--brand-surface-alt)] rounded-[8px]">
            <span className="text-[var(--brand-muted)]">حالة التوفر:</span>
            <strong
              className={
                isOutOfStock
                  ? 'text-[var(--brand-rose)]'
                  : 'text-[var(--brand-trust-deep)]'
              }
            >
              {!isOutOfStock
                ? isRestaurantStore(product.vendor)
                  ? 'متوفر للطلب'
                  : `متوفر (${currentStock} قطعة)`
                : 'غير متوفر حالياً'}
            </strong>
          </div>
        </div>

        <div className="bg-[var(--brand-surface-alt)] border border-[var(--brand-border)] rounded-[10px] p-4 text-xs leading-relaxed text-[var(--brand-muted)] space-y-1.5">
          <h4 className="font-bold text-[var(--brand-dark)] m-0 mb-1 flex items-center gap-1.5">
            <IconRotateCcw
              size={14}
              className="text-[var(--brand-primary)]"
              aria-hidden="true"
            />
            <span>الاستبدال والتوصيل</span>
          </h4>
          <p className="m-0">1. استبدال مجاني للمقاس خلال 3 أيام عبر مندوب {SITE_BRAND.name}.</p>
          <p className="m-0 flex items-center gap-1">
            <IconTruck size={13} aria-hidden="true" />
            <span>
              2. تُحسب أجرة التوصيل حسب المسافة وعنوانك عند إتمام الطلب.
            </span>
          </p>
        </div>
      </BottomSheet>
    </main>
    </div>
  );
}

export default function ProductDetailPage() {
  const params = useParams();
  const id = String(params?.id || '');

  return <ProductDetailInner key={id} id={id} />;
}

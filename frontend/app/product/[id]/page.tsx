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

// Comprehensive palette color mapper for swatch colors
const COLOR_HEX_MAP: Record<string, string> = {
  // Whites & Neutrals
  أبيض: '#FAF7F2',
  'أبيض عاجي': '#FAF7F2',
  'أبيض لؤلؤي': '#F8F9FA',
  'أوف وايت': '#F4EFEB',
  بيج: '#D9CEBC',
  'بيج الفخار العاجي': '#D9CEBC',
  كريمي: '#FFFDD0',
  سكري: '#FDFBF7',

  // Grays & Blacks
  أسود: '#17172A',
  'أسود فاحم': '#17172A',
  'أسود منجنيزي فاخر': '#2B2420',
  فحمي: '#333333',
  رمادي: '#6B6D80',
  'رمادي فاتح': '#D1D5DB',
  'رمادي غامق': '#4B5563',
  رصاصي: '#6B7280',
  فضي: '#C0C0C0',

  // Earth, Clay & Wood
  صلصال: '#A85A3C',
  طيني: '#A85A3C',
  'تراب الصلصال الدافئ': '#A85A3C',
  بني: '#6E473B',
  'بني محروق': '#3E2723',
  شوكولاتة: '#4E3629',
  خردلي: '#D99B26',
  عسلي: '#B8621B',
  ذهبي: '#B08D57',

  // Greens
  أخضر: '#107A50',
  'أخضر زيتي ملكي': '#5E6B4A',
  'أخضر زيتي': '#5E6B4A',
  زيتي: '#5E6B4A',
  زيتوني: '#5E6B4A',
  'أخضر صنوبري': '#2D5A42',
  'أخضر زمردي': '#10B981',
  'أخضر فاتح': '#86EFAC',
  فستقي: '#A3E635',
  مينت: '#6EE7B7',

  // Blues
  أزرق: '#2563EB',
  'أزرق ملكي': '#1D4ED8',
  كحلي: '#0B1120',
  'أزرق داكن': '#1E293B',
  سماوي: '#38BDF8',
  نيلي: '#312E81',
  فيروزي: '#06B6D4',
  تيفاني: '#2DD4BF',

  // Reds, Pinks & Purples
  أحمر: '#C63855',
  'أحمر قاني': '#B91C1C',
  ياقوتي: '#7C1E2D',
  عنابي: '#800020',
  خمري: '#722F37',
  برتقالي: '#EA580C',
  مشمشي: '#FB923C',
  وردي: '#F472B6',
  زهري: '#EC4899',
  بنفسجي: '#7253E8',
  ليلكي: '#C084FC',
  لافندر: '#E9D5FF',
};

function resolveColorHex(val: string): string {
  const trimmed = (val || '').trim();
  if (trimmed.startsWith('#') || trimmed.startsWith('rgb')) return trimmed;
  if (COLOR_HEX_MAP[trimmed]) return COLOR_HEX_MAP[trimmed];
  const found = Object.entries(COLOR_HEX_MAP).find(
    ([k]) => trimmed.includes(k) || k.includes(trimmed)
  );
  return found ? found[1] : '#4B3BE0';
}

interface VariantDefLike {
  key?: string;
  name: string;
  values: string[];
}

const CLOTHING_KEYWORDS = [
  'ملابس',
  'أزياء',
  'ازياء',
  'لباس',
  'بلايز',
  'بلوز',
  'تيشيرت',
  'قميص',
  'بنطلون',
  'جينز',
  'جاكيت',
  'معطف',
  'هودي',
  'كنزة',
  'سويت',
  'فستان',
  'عباية',
  'بيجاما',
  'جلباب',
  'clothing',
  'apparel',
  'fashion',
  'shirt',
  'hoodie',
  'jacket',
  'pants',
  'dress',
];

function isClothingProduct(product: CatalogProduct | Product | null): boolean {
  if (!product) return false;
  if (isRestaurantStore(product.vendor)) return false;
  const catText = `${product.category || ''} ${
    'categoryTitle' in product ? product.categoryTitle || '' : ''
  }`.toLowerCase();
  const titleText = (product.title || '').toLowerCase();
  const combined = `${catText} ${titleText}`;
  return CLOTHING_KEYWORDS.some((kw) => combined.includes(kw));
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
  const [selectedAttributes, setSelectedAttributes] = useState<Record<string, string>>({});
  const [quantity, setQuantity] = useState(1);
  const isWished = product ? checkIsWished(product.id) : false;
  const [isAnonymousVendor, setIsAnonymousVendor] = useState(false);
  const [descExpanded, setDescExpanded] = useState(false);
  const [addedBanner, setAddedBanner] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState(false);

  // Modals & Bottom Sheets
  const [sizeDrawerOpen, setSizeDrawerOpen] = useState(false);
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
        isSize: isSizeAttribute(def.key || '') || isSizeAttribute(displayName),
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
  const currentOriginalPrice =
    selectedVariant?.compareAtPrice ?? product?.originalPrice;
  const currentDiscount =
    currentOriginalPrice && currentOriginalPrice > currentPrice
      ? Math.round(currentOriginalPrice - currentPrice)
      : product?.discountAmount;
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
      setSelectedImage(product.colorImageMap[chosenColor]);
    }
  };

  const handleSelectImage = (img: string) => {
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

      {/* Redesigned Modern Product Detail Layout */}
      <article className="bg-[var(--brand-surface)] min-[801px]:bg-transparent border border-[var(--brand-border)] min-[801px]:border-0 rounded-[22px] p-3.5 min-[801px]:p-0 grid grid-cols-1 min-[801px]:grid-cols-[minmax(0,1.18fr)_minmax(330px,1fr)] min-[801px]:grid-rows-[auto_1fr] gap-y-3 min-[801px]:gap-y-0 min-[801px]:gap-x-7 items-start shadow-[var(--shadow-subtle)] min-[801px]:shadow-none">
        {/* 1. IDENTITY & PRICE */}
        <div className="order-2 min-[801px]:order-none min-w-0 min-[801px]:col-start-2 min-[801px]:row-start-1 min-[801px]:overflow-hidden min-[801px]:bg-[var(--brand-surface)] min-[801px]:border min-[801px]:border-b-0 min-[801px]:border-[var(--brand-border)] min-[801px]:rounded-t-[22px]">
          <div aria-hidden="true" className="hidden min-[801px]:block h-[3px] w-full [background:var(--sd-wave-gradient)]" />
          <div className="min-[801px]:px-6 min-[801px]:pt-5 min-[801px]:pb-4">
          <div className="flex items-start justify-between gap-2 mb-2">
            <h1 className="font-alexandria text-[19px] min-[801px]:text-[24px] font-bold leading-[1.4] text-[var(--brand-dark)] m-0">
              {product.title}
            </h1>
            <button
              type="button"
              onClick={shareProduct}
              aria-label="مشاركة رابط المنتج"
              title="مشاركة"
              className="inline-flex items-center justify-center w-[40px] h-[40px] rounded-full border border-[var(--brand-border)] bg-[var(--brand-bg)] text-[var(--brand-muted)] hover:text-[var(--brand-primary)] hover:border-[var(--brand-primary-border)] shrink-0 cursor-pointer transition-colors"
            >
              <IconShare2 size={16} aria-hidden="true" />
            </button>
          </div>

          {/* Merchant + Positive Social Signals Row */}
          <div className="flex items-center justify-between flex-wrap gap-x-3 gap-y-1.5 text-xs text-[var(--brand-muted)] mb-3">
            <div className="flex items-center flex-wrap gap-2">
              {isAnonymousVendor ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--brand-trust-soft)] text-[var(--brand-trust-deep)] font-bold">
                  <span>توريد مباشر عبر {SITE_BRAND.name}</span>
                </span>
              ) : (
                <>
                  <Link
                    href={`/store/${product.vendor?.id || ''}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] font-extrabold hover:bg-[var(--brand-primary-hover-soft)] transition-colors no-underline"
                  >
                    <IconStore size={13} aria-hidden="true" />
                    <span>{product.vendor?.name || 'متجر محلي'}</span>
                  </Link>
                  {product.vendor?.city ? (
                    <span className="font-medium">· {product.vendor.city}</span>
                  ) : null}
                  <RestaurantStatusBadge store={product.vendor} size="sm" />
                </>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              {soldCount > 0 && (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--brand-primary)]">
                  <IconShoppingBag size={12} aria-hidden="true" />
                  <span>طُلب {soldCount} مرة</span>
                </span>
              )}
              {hasRating && (
                <button
                  type="button"
                  onClick={() =>
                    document
                      .getElementById('reviews-section')
                      ?.scrollIntoView({ behavior: 'smooth' })
                  }
                  className="inline-flex items-center gap-1 bg-transparent border-0 p-0 text-xs text-[var(--brand-muted)] hover:underline cursor-pointer"
                >
                  <IconStar
                    size={13}
                    className="text-[#F59E0B]"
                    aria-hidden="true"
                  />
                  <bdi className="font-extrabold text-[var(--brand-dark)]">
                    {product.rating?.toFixed(1)}
                  </bdi>
                  <span>({product.reviewsCount})</span>
                </button>
              )}
            </div>
          </div>

          {/* Crisp Price Row */}
          <div className="pt-3 border-t border-[var(--brand-border-subtle)] flex items-baseline flex-wrap gap-2.5">
            <strong className="font-alexandria text-[26px] min-[801px]:text-[32px] leading-[1.2] font-black text-[var(--brand-dark)] tabular-nums">
              <bdi>{currentPrice.toLocaleString('en-US')} ₪</bdi>
            </strong>
            {currentOriginalPrice && currentOriginalPrice > currentPrice && (
              <del className="text-sm text-[var(--brand-muted)] tabular-nums">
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
            {isOutOfStock && (
              <Badge variant="neutral" size="sm">
                غير متوفر
              </Badge>
            )}
          </div>

          {/* Expandable Product Description near Price */}
          <div className="mt-2.5">
            <p
              className={`text-[13px] min-[801px]:text-sm leading-[1.65] text-[var(--brand-muted)] m-0 whitespace-pre-line ${
                !descExpanded && isLongDescription ? 'line-clamp-3' : ''
              }`}
            >
              {descriptionText}
            </p>
            {isLongDescription && (
              <button
                type="button"
                onClick={() => setDescExpanded((prev) => !prev)}
                className="min-h-[36px] bg-transparent border-0 p-0 mt-1 text-xs font-bold text-[var(--brand-primary)] underline underline-offset-4 cursor-pointer"
              >
                {descExpanded ? 'عرض أقل' : 'اقرأ الوصف كاملاً'}
              </button>
            )}
          </div>
          </div>
        </div>

        {/* 2. MEDIA GALLERY */}
        <div className="order-1 min-[801px]:order-none min-w-0 min-[801px]:col-start-1 min-[801px]:row-start-1 min-[801px]:row-span-2 flex flex-col-reverse min-[801px]:grid min-[801px]:grid-cols-[auto_minmax(0,1fr)] gap-2.5 min-[801px]:gap-3 items-stretch min-[801px]:items-start min-[801px]:sticky min-[801px]:top-24">
          {gallery.length > 1 && (
            <div className="flex flex-row min-[801px]:flex-col gap-2 max-w-full overflow-x-auto min-[801px]:overflow-x-visible min-[801px]:overflow-y-auto min-[801px]:max-h-[480px] p-0.5 no-scrollbar">
              {gallery.map((img, idx) => {
                const active = activePhoto === img;
                return (
                  <button
                    key={idx}
                    type="button"
                    aria-pressed={active}
                    aria-label={`عرض الصورة ${idx + 1}`}
                    onClick={() => handleSelectImage(img)}
                    className={`w-[54px] h-[54px] min-[801px]:w-[60px] min-[801px]:h-[60px] shrink-0 rounded-[14px] p-1 bg-white border overflow-hidden cursor-pointer transition-all ${
                      active
                        ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)] ring-2 ring-[var(--brand-primary)]/30'
                        : 'border-[var(--brand-border)] hover:border-[var(--brand-primary-border)]'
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
            className={`relative w-full rounded-[20px] min-[801px]:rounded-[22px] border border-[var(--brand-border)] bg-white shadow-[var(--shadow-subtle)] overflow-hidden h-[320px] sm:h-[380px] min-[801px]:h-[480px] ${
              gallery.length <= 1 ? 'min-[801px]:col-span-2' : ''
            }`}
          >
            {currentDiscountPercent > 0 && (
              <div className="absolute top-3 start-3 z-10 pointer-events-none">
                <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#0D1230] text-[#FFCF5C] text-xs font-extrabold shadow-sm">
                  خصم {currentDiscountPercent}%
                </span>
              </div>
            )}

            <button
              type="button"
              onClick={() => setZoomOpen(true)}
              aria-label="تكبير الصورة"
              className="absolute bottom-3 end-3 z-10 w-10 h-10 rounded-full bg-[#0D1230]/80 hover:bg-[#0D1230] text-white shadow-sm flex items-center justify-center border-0 cursor-pointer transition-transform hover:scale-105"
            >
              <IconZoomIn size={16} aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setZoomOpen(true)}
              aria-label={`معاينة صورة ${product.title}`}
              className="absolute inset-0 w-full h-full flex items-center justify-center bg-transparent border-0 p-4 cursor-zoom-in"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                {...productDetailImage(activePhoto)}
                alt={product.title}
                className="w-full h-full object-contain"
              />
            </button>
          </div>
        </div>

        {/* 3. OPTIONS & PURCHASE CARD */}
        <div className="order-3 min-[801px]:order-none min-w-0 min-[801px]:col-start-2 min-[801px]:row-start-2 pt-3 min-[801px]:pt-0 min-[801px]:px-6 min-[801px]:pb-6 border-t min-[801px]:border min-[801px]:border-t-0 border-[var(--brand-border)] min-[801px]:bg-[var(--brand-surface)] min-[801px]:rounded-b-[22px]">
          {/* Dynamic Cascading Variant Options (e.g. Color -> Available Sizes/Attributes for that Color) */}
          {!isSimpleProduct && cascadingSteps.length > 0 && (
            <div className="divide-y divide-[var(--brand-border)]">
              {cascadingSteps.map((step, stepIdx) => (
                <div
                  key={step.attrKey}
                  className="flex flex-col items-start min-[801px]:grid min-[801px]:grid-cols-[7.5rem_minmax(0,1fr)] min-[801px]:items-center gap-2.5 py-3.5 min-[801px]:border-t min-[801px]:border-[var(--brand-border)]"
                >
                  <div className="flex min-[801px]:block items-center justify-between w-full min-[801px]:w-auto gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <h2 className="m-0 text-[13px] min-[801px]:text-sm font-extrabold text-[var(--brand-dark)]">
                        {step.displayName}
                      </h2>
                      {step.activeValue && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[var(--brand-bg)] border border-[var(--brand-border)] text-[11px] font-bold text-[#0D1230]">
                          {step.activeValue}
                        </span>
                      )}
                    </div>
                    {step.isSize && isClothingProduct(product) && (
                      <button
                        type="button"
                        onClick={() => setSizeDrawerOpen(true)}
                        className="min-h-[28px] mt-0.5 p-0 border-0 bg-transparent text-xs font-bold text-[var(--brand-primary-hover)] underline underline-offset-3 cursor-pointer block"
                      >
                        دليل المقاسات
                      </button>
                    )}
                  </div>

                  <div className="flex items-stretch flex-wrap gap-2">
                    {step.isColor
                      ? step.options.map((opt) => {
                          const isActive =
                            step.activeValue.toLowerCase() === opt.value.toLowerCase();
                          const hex = resolveColorHex(opt.value);
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              aria-pressed={isActive}
                              onClick={() =>
                                handleSelectAttributeAtStep(stepIdx, opt.value)
                              }
                              className={`relative grid place-content-center justify-items-center gap-1 w-[60px] min-h-[56px] p-1.5 rounded-[14px] border cursor-pointer transition-all ${
                                isActive
                                  ? 'bg-[var(--brand-primary-soft)] border-[var(--brand-primary)] font-extrabold text-[#0D1230]'
                                  : 'bg-white border-[var(--brand-border)] hover:border-[var(--brand-primary-border)] text-[var(--brand-muted)]'
                              } ${!opt.inStock ? 'opacity-55' : ''}`}
                            >
                              <span
                                className={`block w-[28px] h-[28px] rounded-full border-2 border-white shadow-xs transition-transform ${
                                  isActive
                                    ? 'ring-2 ring-[var(--brand-primary)] scale-105'
                                    : 'ring-1 ring-[var(--brand-border)]'
                                }`}
                                style={{ backgroundColor: hex }}
                              />
                              <small className="text-[10.5px] leading-tight truncate max-w-full">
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
                                  ? 'border-[#0D1230] bg-[#0D1230] text-white shadow-xs'
                                  : opt.inStock
                                  ? 'border-[var(--brand-border)] bg-white text-[var(--brand-dark)] hover:border-[var(--brand-primary-border)]'
                                  : 'border-dashed border-[var(--brand-border)] bg-[var(--brand-bg)] text-[var(--brand-muted)] opacity-60 line-through'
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
          <div className="pt-3 border-t border-[var(--brand-border)]">
            {!isOutOfStock ? (
              isRestaurantStore(product.vendor) && !isRestaurantOpenNow(product.vendor) ? (
                <p className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-[8px] px-3 py-2 mb-2.5 m-0">
                  المطعم مغلق حالياً — يمكنك الطلب مجدداً ضمن ساعات العمل الموضّحة أعلاه.
                </p>
              ) : (
                <p className="flex items-center gap-1.5 text-xs font-bold text-[var(--brand-trust)] mb-2.5 m-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--brand-trust)]" />
                  <span>
                    {isRestaurantStore(product.vendor)
                      ? 'متوفر للتحضير والتوصيل المباشر'
                      : `متوفر وجاهز للتوصيل (${currentStock} قطعة)`}
                  </span>
                </p>
              )
            ) : (
              <p className="text-xs font-bold text-[var(--brand-rose)] mb-2.5 m-0">
                نفد المخزون مؤقتاً لهذا الخيار
              </p>
            )}

            <div className="flex flex-wrap min-[801px]:grid min-[801px]:grid-cols-[auto_minmax(0,1fr)_auto] items-stretch gap-2.5 min-[801px]:gap-2">
              {!isOutOfStock && !(isRestaurantStore(product.vendor) && !isRestaurantOpenNow(product.vendor)) && (
                <div className="grid grid-cols-[44px_minmax(24px,auto)_44px] items-center border border-[var(--brand-border)] rounded-full bg-[var(--brand-bg)] text-center font-bold order-1 min-[801px]:order-none">
                  <button
                    type="button"
                    aria-label="تقليل الكمية"
                    disabled={quantity <= 1}
                    onClick={() => handleQuantity(-1)}
                    className="min-h-[48px] border-0 rounded-full bg-transparent text-[var(--brand-dark)] hover:bg-[var(--brand-primary-soft)] disabled:opacity-45 cursor-pointer flex items-center justify-center"
                  >
                    <IconMinus size={15} aria-hidden="true" />
                  </button>
                  <bdi className="text-sm font-extrabold text-[var(--brand-dark)] tabular-nums">
                    {quantity}
                  </bdi>
                  <button
                    type="button"
                    aria-label="زيادة الكمية"
                    disabled={(!hasStockLimit && quantity >= 1000) || (hasStockLimit && currentStock > 0 && quantity >= currentStock)}
                    onClick={() => handleQuantity(1)}
                    className="min-h-[48px] border-0 rounded-full bg-transparent text-[var(--brand-dark)] hover:bg-[var(--brand-primary-soft)] disabled:opacity-45 cursor-pointer flex items-center justify-center"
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
                    ? 'bg-[var(--brand-rose-soft)] border-[var(--brand-rose)] text-[var(--brand-rose)]'
                    : 'bg-white border-[var(--brand-border)] text-[var(--brand-muted)] hover:text-[var(--brand-rose)] hover:border-[var(--brand-rose-border)]'
                }`}
              >
                <IconHeart size={20} filled={isWished} aria-hidden="true" />
              </button>
            </div>

            {addedBanner && (
              <div
                className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2.5"
                role="status"
              >
                <p className="m-0 text-xs font-bold text-[var(--brand-trust)]">
                  {addedBanner}
                </p>
                <Link
                  href="/cart"
                  className="inline-flex items-center min-h-[36px] text-xs font-extrabold text-[var(--brand-primary-hover)] underline underline-offset-4"
                >
                  عرض السلة
                </Link>
              </div>
            )}

            {/* Compact Specs Line */}
            <div className="mt-4 pt-3 border-t border-[var(--brand-border)] flex items-center justify-end text-xs text-[var(--brand-muted)]">
              <button
                type="button"
                onClick={() => setSpecsDrawerOpen(true)}
                className="bg-transparent border-0 p-0 text-xs font-bold text-[var(--brand-primary-hover)] underline underline-offset-3 cursor-pointer"
              >
                المواصفات والضمان
              </button>
            </div>
          </div>
        </div>
      </article>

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

      {/* SIZE GUIDE DRAWER / MODAL (Clothing products only) */}
      {isClothingProduct(product) && (
        <BottomSheet
          isOpen={sizeDrawerOpen}
          onClose={() => setSizeDrawerOpen(false)}
          title="دليل المقاسات ومطابقة القياس"
        >
        <p className="text-xs text-[var(--brand-muted)] mb-4">
          جدول المقاسات الاسترشادي للقطع اليومية والشتوية:
        </p>
        <div className="overflow-x-auto mb-4 border border-[var(--brand-border)] rounded-[10px]">
          <table className="w-full text-center text-xs">
            <thead>
              <tr className="bg-[var(--brand-surface-alt)] border-b border-[var(--brand-border)]">
                <th className="p-2.5 font-bold text-[var(--brand-dark)]">المقاس</th>
                <th className="p-2.5 font-bold text-[var(--brand-dark)]">الوزن التقريبي</th>
                <th className="p-2.5 font-bold text-[var(--brand-dark)]">محيط الصدر</th>
                <th className="p-2.5 font-bold text-[var(--brand-dark)]">الطول</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--brand-border)]">
              <tr>
                <td className="p-2 font-bold">S</td>
                <td className="p-2 text-[var(--brand-muted)]">50 - 65 كجم</td>
                <td className="p-2 text-[var(--brand-muted)]">102 سم</td>
                <td className="p-2 text-[var(--brand-muted)]">68 سم</td>
              </tr>
              <tr>
                <td className="p-2 font-bold">M</td>
                <td className="p-2 text-[var(--brand-muted)]">65 - 75 كجم</td>
                <td className="p-2 text-[var(--brand-muted)]">108 سم</td>
                <td className="p-2 text-[var(--brand-muted)]">70 سم</td>
              </tr>
              <tr>
                <td className="p-2 font-bold">L</td>
                <td className="p-2 text-[var(--brand-muted)]">75 - 85 كجم</td>
                <td className="p-2 text-[var(--brand-muted)]">114 سم</td>
                <td className="p-2 text-[var(--brand-muted)]">72 سم</td>
              </tr>
              <tr>
                <td className="p-2 font-bold">XL</td>
                <td className="p-2 text-[var(--brand-muted)]">85 - 95 كجم</td>
                <td className="p-2 text-[var(--brand-muted)]">120 سم</td>
                <td className="p-2 text-[var(--brand-muted)]">74 سم</td>
              </tr>
              <tr>
                <td className="p-2 font-bold">XXL</td>
                <td className="p-2 text-[var(--brand-muted)]">95 - 110 كجم</td>
                <td className="p-2 text-[var(--brand-muted)]">126 سم</td>
                <td className="p-2 text-[var(--brand-muted)]">76 سم</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div className="bg-[var(--brand-trust-soft)] border border-[var(--brand-trust-border)] rounded-[10px] p-3.5 text-xs text-[var(--brand-dark)] leading-relaxed">
          <strong className="text-[var(--brand-trust-deep)] block mb-1">
            ✓ ميزة تجربة القياس عند الباب:
          </strong>
          يحق لك فحص وتجربة المقاس عند الاستلام بحضور المندوب، مع إمكانية الاستبدال المجاني خلال 3 أيام.
        </div>
        </BottomSheet>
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

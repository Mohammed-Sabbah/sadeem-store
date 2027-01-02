import { formatCity } from '@/shared/lib/formatters';
import { RESTAURANT_FOOD_SLUG } from '@/shared/lib/restaurantCategory';
import { getRequest } from '@/shared/lib/coreApi';
import { getStoreType, isRestaurantOpenNow } from '@/features/store/utils/restaurantHours';
import type { Product, Store } from '@/types';
import { getAttributeKey, getAttributeDisplayName } from '@/shared/lib/attributeUtils';

export interface ApiCategory {
  _id: string;
  title: string;
  slug: string;
  image?: string;
  variantAttributes: {
    key?: string;
    name: string;
    type?: string;
    values: string[];
  }[];
}

export interface ApiVariant {
  _id: string;
  sku?: string;
  attributes: Record<string, string>;
  price: number;
  compareAtPrice?: number | null;
  stock?: number;
  status?: 'active' | 'inActive';
  approveStatus?: 'pending' | 'approved' | 'rejected';
  isDeleted?: boolean;
  images?: string[];
  image?: string;
}

import type { StoreSection } from '@/features/store/utils/storeSections';

export interface ApiProduct {
  sectionId?: string | null;
  _id: string;
  title: string;
  name?: string;
  description: string;
  image: string;
  images?: string[];
  options?: {
    key?: string;
    name: string;
    label?: string;
    type?: string;
    values: string[];
    unit?: string | null;
  }[];
  categoryId: string | {
    _id: string;
    title: string;
    slug: string;
    icon?: string;
    variantAttributes?: {
      key?: string;
      name: string;
      type?: string;
      values: string[];
    }[];
  };
  storeId: string | {
    _id: string;
    name: string;
    logo?: string;
    description?: string;
    address?: { governorate?: string; city?: string; detailedAddress?: string };
    storeType?: 'general' | 'restaurant';
    openingTime?: string | null;
    closingTime?: string | null;
    isOpen?: boolean;
  };
  isAnonymousVendor?: boolean;
  isFeatured?: boolean;
  soldCount?: number;
  status?: 'active' | 'inActive';
  approveStatus?: 'pending' | 'approved' | 'rejected';
  variants?: ApiVariant[];
  createdAt?: string;
  ratingAverage?: number;
  ratingCount?: number;
  ratingsAverage?: number;
  ratingsQuantity?: number;
  price?: number;
  minPrice?: number;
  compareAtPrice?: number | null;
  stock?: number;
  totalStock?: number;
}

export interface ApiStore {
  sections?: StoreSection[];
  _id: string;
  name: string;
  logo?: string;
  description?: string;
  address?: { governorate?: string; city?: string; detailedAddress?: string };
  productsCount?: number;
  ordersCount?: number;
  categories?: Array<{ _id: string; title: string; slug?: string }>;
  storeType?: 'general' | 'restaurant';
  openingTime?: string | null;
  closingTime?: string | null;
  isOpen?: boolean;
  createdAt?: string;
}

export interface ProductsPagination {
  page: number;
  limit: number;
  total: number;
  pages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export interface CatalogProduct extends Product {
  sectionId?: string | null;
  categoryId: string;
  categoryTitle: string;
  variants: ApiVariant[];
  variantDefinitions: { key?: string; name: string; values: string[] }[];
  colorImageMap: Record<string, string>;
  isSimple: boolean;
  stock: number;
}

export interface CatalogStore extends Store {
  sections?: StoreSection[];
  id: string;
}

const DEFAULT_CATALOG_PRODUCT_IMAGE = '/placeholder_product.svg';
const DEFAULT_CATALOG_STORE_IMAGE = '/canaan_store_fashion_cover.jpg';
const DEFAULT_PRODUCTS_PAGE_LIMIT = 100;

export function mapCatalogProduct(product: ApiProduct): CatalogProduct | null {
  if (!product || !product._id) return null;

  const rawVariants = Array.isArray(product.variants) ? product.variants : [];
  const store = typeof product.storeId === 'object' ? product.storeId : null;
  const isRestaurantProduct = store?.storeType === 'restaurant';
  const validVariants = rawVariants.filter(
    (v) =>
      !v.isDeleted &&
      v.status !== 'inActive' &&
      (!v.approveStatus || v.approveStatus === 'approved')
  );

  const resolvedImage =
    (product.image && product.image.trim()) ||
    product.images?.find((img) => img && img.trim()) ||
    DEFAULT_CATALOG_PRODUCT_IMAGE;

  const hasValidVariants = validVariants.length > 0;
  const fallbackVariant: ApiVariant = {
    _id: product._id,
    price: Number(product.price ?? product.minPrice ?? 0),
    compareAtPrice: product.compareAtPrice ?? null,
    stock: Number(product.totalStock ?? product.stock ?? 0),
    attributes: {},
    images: product.images && product.images.length > 0 ? product.images : [resolvedImage],
  };

  const variants = hasValidVariants ? validVariants : [fallbackVariant];
  const available = isRestaurantProduct
    ? variants[0]
    : variants.find((v) => (Number(v.stock) || 0) > 0) || variants[0];

  // 1. Build complete Gallery
  const gallerySet = new Set<string>();
  if (resolvedImage && resolvedImage !== DEFAULT_CATALOG_PRODUCT_IMAGE) {
    gallerySet.add(resolvedImage);
  }
  if (Array.isArray(product.images)) {
    product.images.forEach((img) => {
      if (img && img.trim()) gallerySet.add(img.trim());
    });
  }
  variants.forEach((v) => {
    if (v.image && v.image.trim()) {
      gallerySet.add(v.image.trim());
    }
    if (Array.isArray(v.images)) {
      v.images.forEach((img) => {
        if (img && img.trim()) gallerySet.add(img.trim());
      });
    }
  });
  const gallery = gallerySet.size > 0 ? Array.from(gallerySet) : [DEFAULT_CATALOG_PRODUCT_IMAGE];

  // 2. Build color-to-image map
  const colorImageMap: Record<string, string> = {};
  variants.forEach((v) => {
    const colorVal =
      v.attributes?.['اللون'] ||
      v.attributes?.['color'] ||
      v.attributes?.['Color'] ||
      v.attributes?.['لون'];
    const vImg = v.image || v.images?.[0];
    if (colorVal && vImg && !colorImageMap[colorVal]) {
      colorImageMap[colorVal] = vImg;
    }
  });

  // 3. Derive variant definitions
  let definitions: { key?: string; name: string; values: string[] }[] = [];

  const sourceCategory = typeof product.categoryId === 'object' ? product.categoryId : null;
  const catVariantAttrs = sourceCategory?.variantAttributes;
  const category = sourceCategory?.slug === RESTAURANT_FOOD_SLUG ? null : sourceCategory;

  const catAttrMap = new Map<string, { key: string; name: string }>();
  if (Array.isArray(catVariantAttrs)) {
    catVariantAttrs.forEach((ca) => {
      const k = (ca.key || ca.name || '').trim();
      const n = (ca.name || ca.key || '').trim();
      if (k) catAttrMap.set(k.toLowerCase(), { key: k, name: n });
      if (n) catAttrMap.set(n.toLowerCase(), { key: k || n, name: n });
    });
  }

  const standardNameMap: Record<string, string> = {
    color: 'اللون',
    colour: 'اللون',
    size: 'المقاس',
    material: 'الخامة',
    weight: 'الوزن',
    capacity: 'السعة',
    flavor: 'النكهة',
    style: 'النمط',
  };

  if (Array.isArray(product.options) && product.options.length > 0) {
    definitions = product.options
      .filter((o) => o.values && o.values.length > 0)
      .map((o) => {
        const rawName = o.name || o.label || o.key || '';
        const k = getAttributeKey(o.key || rawName);
        const catInfo = catAttrMap.get(k.toLowerCase());
        return {
          key: catInfo?.key || k,
          name: catInfo?.name || standardNameMap[k.toLowerCase()] || getAttributeDisplayName(rawName),
          values: o.values,
        };
      });
  }

  if (definitions.length === 0) {
    const attrMap: Record<string, { key: string; name: string; values: Set<string> }> = {};
    variants.forEach((v) => {
      if (v.attributes && typeof v.attributes === 'object') {
        Object.entries(v.attributes).forEach(([k, val]) => {
          if (k && val && String(val).trim()) {
            const rawKey = k.trim();
            const lowerKey = rawKey.toLowerCase();
            const catInfo = catAttrMap.get(lowerKey);
            const canonicalKey = catInfo?.key || rawKey;
            const displayName =
              catInfo?.name ||
              standardNameMap[lowerKey] ||
              getAttributeDisplayName(rawKey);

            if (!attrMap[canonicalKey]) {
              attrMap[canonicalKey] = {
                key: canonicalKey,
                name: displayName,
                values: new Set(),
              };
            }
            attrMap[canonicalKey].values.add(String(val).trim());
          }
        });
      }
    });

    definitions = Object.values(attrMap).map((item) => ({
      key: item.key,
      name: item.name,
      values: Array.from(item.values),
    }));
  }

  const isSimple = definitions.length === 0;
  const cheapestAvailable =
    variants
      .filter((v) => (isRestaurantProduct || (Number(v.stock) || 0) > 0) && Number(v.price) > 0)
      .sort((a, b) => Number(a.price) - Number(b.price))[0] || available;
  const price = Number(cheapestAvailable.price || product.minPrice || 0);
  const compareAtPrice = isRestaurantProduct && hasValidVariants
    ? cheapestAvailable.compareAtPrice
    : cheapestAvailable.compareAtPrice ?? available.compareAtPrice ?? product.compareAtPrice ?? null;

  const originalPrice = compareAtPrice && compareAtPrice > price ? compareAtPrice : undefined;
  const discountAmount = originalPrice ? Math.round(originalPrice - price) : undefined;
  const totalStock = variants.reduce((sum, v) => sum + (Number(v.stock) || 0), 0);

  return {
    id: product._id,
    title: product.title || product.name || '',
    price,
    originalPrice,
    discountAmount,
    currency: '₪',
    image: resolvedImage,
    gallery,
    vendor: {
      id: store?._id || (typeof product.storeId === 'string' ? product.storeId : ''),
      name: product.isAnonymousVendor ? 'توريد مباشر عبر سَدِيم' : (store?.name || 'متجر محلي'),
      city: product.isAnonymousVendor ? '' : formatCity(store?.address?.city),
      verified: true,
      storeType: getStoreType(store?.storeType),
      openingTime: store?.openingTime ?? null,
      closingTime: store?.closingTime ?? null,
      isOpen: store ? isRestaurantOpenNow(store) : true,
    },
    sectionId: product.sectionId,
    category: category?.title || '',
    categoryId: category?._id || (typeof product.categoryId === 'string' ? product.categoryId : ''),
    categoryTitle: category?.title || '',
    inStock: isRestaurantProduct
      ? product.status !== 'inActive' && product.approveStatus !== 'rejected'
      : hasValidVariants && (totalStock > 0 || variants.some((v) => (Number(v.stock) || 0) > 0)),
    stock: totalStock,
    description: product.description || '',
    variantId: hasValidVariants ? available._id : undefined,
    variantAttributes: available.attributes || {},
    variants: hasValidVariants ? validVariants : [],
    variantDefinitions: definitions,
    colorImageMap,
    isSimple,
    isFeatured: Boolean(product.isFeatured),
    soldCount: Number(product.soldCount) || 0,
    isAnonymousVendor: Boolean(product.isAnonymousVendor),
    rating: Number(product.ratingAverage) || 0,
    reviewsCount: Number(product.ratingCount) || 0,
    createdAt: product.createdAt,
  };
}

function mapCatalogStore(store: ApiStore): CatalogStore {
  const storeType = getStoreType(store.storeType);
  return {
    id: store._id,
    name: store.name,
    city: formatCity(store.address?.city),
    address: store.address?.detailedAddress || '',
    verified: true,
    image: (store.logo && store.logo.trim()) || DEFAULT_CATALOG_STORE_IMAGE,
    description: store.description || '',
    sections: store.sections,
    productsCount: Number(store.productsCount) || 0,
    ordersCount: Number(store.ordersCount) || 0,
    categories: Array.isArray(store.categories) ? store.categories : [],
    storeType,
    openingTime: store.openingTime ?? null,
    closingTime: store.closingTime ?? null,
    isOpen: isRestaurantOpenNow({ ...store, storeType }),
    createdAt: store.createdAt,
  };
}

async function requestData<T>(path: string): Promise<T> {
  const response = await getRequest<T>(path);
  if (!response.success || response.data === undefined || response.data === null) {
    throw new Error(response.message || 'تعذر تحميل البيانات');
  }
  return response.data;
}

export const catalogService = {
  async getProducts(
    params: {
      storeId?: string;
      categoryId?: string;
      excludeId?: string;
      page?: number;
      limit?: number;
    } = {}
  ) {
    const fetchPage = async (page: number, limit: number) => {
      const query = new URLSearchParams();
      if (params.storeId) query.set('storeId', params.storeId);
      if (params.categoryId) query.set('categoryId', params.categoryId);
      query.set('page', String(page));
      query.set('limit', String(limit));
      return requestData<{ products: ApiProduct[]; pagination?: ProductsPagination }>(
        `/api/products?${query.toString()}`
      );
    };

    const hasExplicitPagination = params.page !== undefined || params.limit !== undefined;
    if (hasExplicitPagination) {
      const pageData = await fetchPage(
        params.page ?? 1,
        params.limit ?? DEFAULT_PRODUCTS_PAGE_LIMIT
      );
      return pageData.products
        .filter((product) => product._id !== params.excludeId)
        .map(mapCatalogProduct)
        .filter((product): product is CatalogProduct => product !== null);
    }

    const allRaw: ApiProduct[] = [];
    let currentPage = 1;
    let hasNext = true;

    while (hasNext) {
      const pageData = await fetchPage(currentPage, DEFAULT_PRODUCTS_PAGE_LIMIT);
      allRaw.push(...pageData.products);
      hasNext = Boolean(pageData.pagination?.hasNextPage) && pageData.products.length > 0;
      currentPage += 1;
    }

    return allRaw
      .filter((product) => product._id !== params.excludeId)
      .map(mapCatalogProduct)
      .filter((product): product is CatalogProduct => product !== null);
  },

  async getProduct(productId: string) {
    const data = await requestData<{ product: ApiProduct }>(`/api/products/${productId}`);
    const product = mapCatalogProduct(data.product);
    if (!product) throw new Error('المنتج غير متاح حالياً');
    return product;
  },

  async getStore(storeId: string) {
    const data = await requestData<{ store: ApiStore }>(`/api/stores/${storeId}`);
    return mapCatalogStore(data.store);
  },

  async getStores() {
    const data = await requestData<{ stores: ApiStore[] }>('/api/stores');
    return data.stores.map(mapCatalogStore);
  },

  async getCategories() {
    const data = await requestData<{ categories: ApiCategory[] }>('/api/categories');
    return data.categories.filter(category => category.slug !== RESTAURANT_FOOD_SLUG);
  },

  async getHeroSlider(): Promise<Array<{ product: CatalogProduct; badge: string }>> {
    const data = await requestData<{ slides: Array<{ product: ApiProduct; badge?: string }> }>(
      '/api/products/hero-slider'
    );
    return (data.slides || [])
      .map((entry) => {
        const product = mapCatalogProduct(entry.product);
        if (!product) return null;
        return {
          product,
          badge: typeof entry.badge === 'string' ? entry.badge.trim() : '',
        };
      })
      .filter((item): item is { product: CatalogProduct; badge: string } => item !== null);
  },
};

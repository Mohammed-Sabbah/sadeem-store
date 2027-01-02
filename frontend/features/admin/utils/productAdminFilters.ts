import type { AdminProductItem, AdminProductVariant } from '../types/admin.types';

export type AdminProductTab = 'all' | 'pending' | 'approved' | 'rejected' | 'out_of_stock' | 'featured';

export interface AdminProductFilterState {
  query: string;
  tab: AdminProductTab;
  storeId?: string;
  categoryId?: string;
}

export interface AdminProductMetrics {
  total: number;
  pending: number;
  approved: number;
  rejected: number;
  outOfStock: number;
  featured: number;
}

export function getProductTotalStock(p: AdminProductItem): number {
  if (Array.isArray(p?.variants) && p.variants.length > 0) {
    return p.variants
      .filter((v: AdminProductVariant) => !v.isDeleted)
      .reduce((sum: number, v: AdminProductVariant) => sum + Number(v.stock || 0), 0);
  }
  return Number(p?.totalStock ?? p?.stock ?? 0);
}

function isRestaurantProduct(product: AdminProductItem): boolean {
  return typeof product.storeId === 'object' && product.storeId?.storeType === 'restaurant';
}

export function computeAdminProductMetrics(products: AdminProductItem[]): AdminProductMetrics {
  let pending = 0;
  let approved = 0;
  let rejected = 0;
  let outOfStock = 0;
  let featured = 0;

  for (const p of products) {
    if (p.approveStatus === 'rejected') {
      rejected += 1;
    } else if (p.approveStatus === 'pending') {
      pending += 1;
    } else {
      approved += 1;
    }

    if (p.isFeatured) {
      featured += 1;
    }

    const stock = getProductTotalStock(p);
    const inStock = p.inStock !== false && stock > 0;
    if (!isRestaurantProduct(p) && !inStock) {
      outOfStock += 1;
    }
  }

  return {
    total: products.length,
    pending,
    approved,
    rejected,
    outOfStock,
    featured,
  };
}

export function filterAdminProducts(
  products: AdminProductItem[],
  filters: AdminProductFilterState
): AdminProductItem[] {
  const query = (filters.query || '').trim().toLowerCase();
  const tab = filters.tab || 'all';
  const storeId = filters.storeId || 'all';
  const categoryId = filters.categoryId || 'all';

  return products.filter((p) => {
    // 1. Tab filter
    if (tab === 'pending' && p.approveStatus !== 'pending') return false;
    if (tab === 'approved' && p.approveStatus !== 'approved') return false;
    if (tab === 'rejected' && p.approveStatus !== 'rejected') return false;
    if (tab === 'featured' && !p.isFeatured) return false;
    if (tab === 'out_of_stock') {
      if (isRestaurantProduct(p)) return false;
      const stock = getProductTotalStock(p);
      const inStock = p.inStock !== false && stock > 0;
      if (inStock) return false;
    }

    // 2. Store filter
    if (storeId && storeId !== 'all') {
      const pStoreId = typeof p.storeId === 'object' ? p.storeId?._id : p.storeId;
      if (String(pStoreId) !== String(storeId)) return false;
    }

    // 3. Category filter
    if (categoryId && categoryId !== 'all') {
      const pCatId = typeof p.categoryId === 'object' ? p.categoryId?._id : p.categoryId;
      if (String(pCatId) !== String(categoryId)) return false;
    }

    // 4. Search query
    if (query) {
      const name = (p.title || p.name || '').toLowerCase();
      const desc = (p.description || '').toLowerCase();
      const storeName = (typeof p.storeId === 'object' ? p.storeId?.name || '' : '').toLowerCase();
      const catName = (typeof p.categoryId === 'object' ? p.categoryId?.title || '' : '').toLowerCase();

      const match =
        name.includes(query) ||
        desc.includes(query) ||
        storeName.includes(query) ||
        catName.includes(query);

      if (!match) return false;
    }

    return true;
  });
}

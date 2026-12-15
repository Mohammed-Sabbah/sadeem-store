import { getOrThrow, patchOrThrow } from '@/shared/lib/coreApi';
import type { SellerProduct } from './product.service';

export interface ProductListResponse {
  products: SellerProduct[];
  count: number;
  pagination: { page: number; totalPages: number; hasNextPage: boolean; hasPreviousPage: boolean };
}

export const merchantInventoryService = {
  list(query: string) {
    return getOrThrow<ProductListResponse>(`/api/products/seller?${query}`);
  },
  setVariantsStock(id: string, updates: { variantId: string; stock: number; expectedStock: number }[]) {
    return patchOrThrow(`/api/products/${id}/variants`, updates);
  },
  setVisibility(id: string, status: 'active' | 'inActive') {
    return patchOrThrow(`/api/products/${id}`, { status });
  },
};

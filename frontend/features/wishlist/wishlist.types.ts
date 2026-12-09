import type { Product } from '@/types';
import type { CatalogProduct } from '@/features/catalog/catalog.service';

export type WishlistProduct = Product | CatalogProduct;

export interface ServerWishlistItem {
  productId: string;
  product: Product;
  unavailableReason?: string;
}

export interface ServerWishlist {
  ownerId: string;
  revision: number;
  items: ServerWishlistItem[];
}

export interface WishlistResult {
  success: boolean;
  added?: boolean;
  message?: string;
}

export interface WishlistMutation {
  ownerId: string;
  revision: number;
  action: 'add' | 'remove' | 'clear';
  productId?: string;
}

export function wishlistItems(wishlist: ServerWishlist): WishlistProduct[] {
  return wishlist.items.map((item) => ({
    ...item.product,
    id: item.product.id || item.productId,
  }));
}

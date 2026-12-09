import { getRequest, patchRequest, postRequest } from '@/shared/lib/coreApi';
import type { ServerWishlist, WishlistMutation } from './wishlist.types';

export const wishlistService = {
  get: () => getRequest<{ wishlist: ServerWishlist }>('/api/wishlist'),
  mutate: (mutation: WishlistMutation) =>
    patchRequest<{ wishlist: ServerWishlist }>('/api/wishlist', mutation),
  import: (
    ownerId: string,
    revision: number,
    items: Array<{ productId: string }>
  ) =>
    postRequest<{ wishlist: ServerWishlist }>('/api/wishlist/import', {
      ownerId,
      revision,
      items,
    }),
};

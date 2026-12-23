export const REVIEW_QUERY_KEYS = {
  all: ['reviews'] as const,
  product: (productId: string) => ['reviews', 'product', productId] as const,
  myReviews: ['reviews', 'mine'] as const,
  eligibleProducts: ['reviews', 'eligible'] as const,
};

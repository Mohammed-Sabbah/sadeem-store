import { deleteOrThrow, getOrThrow, patchOrThrow, postOrThrow } from '@/shared/lib/coreApi';
import type {
  CreateReviewInput,
  EligibleProductsResponse,
  MyReviewsResponse,
  ProductReviewsResponse,
  Review,
  ReviewWriteResponse,
  UpdateReviewInput,
} from '../types/review.types';

const DEFAULT_PAGE_SIZE = 10;

export const reviewService = {
  getProductReviews(productId: string, page = 1, limit = DEFAULT_PAGE_SIZE) {
    const query = new URLSearchParams({ page: String(page), limit: String(limit) });
    return getOrThrow<ProductReviewsResponse>(
      `/api/reviews/product/${encodeURIComponent(productId)}?${query.toString()}`
    );
  },

  getMyReviews(page = 1, limit = DEFAULT_PAGE_SIZE) {
    const query = new URLSearchParams({ page: String(page), limit: String(limit) });
    return getOrThrow<MyReviewsResponse>(`/api/reviews/my-reviews?${query.toString()}`);
  },

  getEligibleProducts(page = 1, limit = DEFAULT_PAGE_SIZE) {
    const query = new URLSearchParams({ page: String(page), limit: String(limit) });
    return getOrThrow<EligibleProductsResponse>(
      `/api/reviews/eligible-products?${query.toString()}`
    );
  },

  createReview(input: CreateReviewInput) {
    return postOrThrow<ReviewWriteResponse>('/api/reviews', input);
  },

  updateReview(reviewId: string, input: UpdateReviewInput) {
    return patchOrThrow<ReviewWriteResponse>(
      `/api/reviews/${encodeURIComponent(reviewId)}`,
      input
    );
  },

  deleteReview(reviewId: string) {
    return deleteOrThrow<{ message: string }>(
      `/api/reviews/${encodeURIComponent(reviewId)}`
    );
  },

  async findEligibleProduct(productId: string) {
    let page = 1;
    let hasNextPage = true;

    while (hasNextPage) {
      const response = await this.getEligibleProducts(page, 50);
      const match = response.products.find((product) => product.productId === productId);
      if (match) return match;
      hasNextPage = response.pagination.hasNextPage;
      page += 1;
    }

    return null;
  },

  async findMyReviewForProduct(productId: string): Promise<Review | null> {
    let page = 1;
    let hasNextPage = true;

    while (hasNextPage) {
      const response = await this.getMyReviews(page, 50);
      const match = response.reviews.find((review) => {
        const reviewedProductId =
          typeof review.productId === 'string'
            ? review.productId
            : review.productId?._id;
        return reviewedProductId === productId;
      });
      if (match) return match;
      hasNextPage = response.pagination.hasNextPage;
      page += 1;
    }

    return null;
  },
};

import { deleteOrThrow, getOrThrow, patchOrThrow, postOrThrow } from '@/shared/lib/coreApi';
import type {
  CreateReviewInput,
  EligibleProductsResponse,
  MyReviewsResponse,
  ProductReviewsResponse,
  ProductReviewStatus,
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

  getProductReviewStatus(productId: string) {
    return getOrThrow<ProductReviewStatus>(
      `/api/reviews/product/${encodeURIComponent(productId)}/status`
    );
  },
};

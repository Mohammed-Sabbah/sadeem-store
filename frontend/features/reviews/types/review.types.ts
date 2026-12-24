export interface ReviewPagination {
  page: number;
  limit: number;
  total: number;
  pages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export interface ReviewUser {
  _id: string;
  name?: string;
}

export interface ReviewProduct {
  _id: string;
  title: string;
  images?: string[];
}

export interface Review {
  _id: string;
  productId: string | ReviewProduct;
  userId?: string | ReviewUser;
  orderId?: string;
  rating: number;
  comment?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface ProductReviewsResponse {
  reviews: Review[];
  rating: {
    average: number;
    count: number;
  };
  pagination: ReviewPagination;
}

export interface MyReviewsResponse {
  reviews: Review[];
  pagination: ReviewPagination;
}

export interface EligibleReviewProduct {
  productId: string;
  orderId: string;
  orderNumber?: string;
  title: string;
  image?: string;
  deliveredAt?: string;
}

export interface EligibleProductsResponse {
  products: EligibleReviewProduct[];
  pagination: ReviewPagination;
}

export type ProductReviewStatus =
  | { status: 'eligible'; orderId: string }
  | { status: 'reviewed'; review: Review }
  | { status: 'ineligible' };

export interface ReviewWriteResponse {
  review: Review;
}

export interface CreateReviewInput {
  productId: string;
  orderId: string;
  rating: number;
  comment?: string;
}

export interface UpdateReviewInput {
  rating?: number;
  comment?: string;
}

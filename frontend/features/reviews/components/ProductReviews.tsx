'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/ui/toast';
import { Button } from '@/components/ui/button';
import { IconEdit, IconStar, IconTrash } from '@/components/ui/icons';
import { reviewService } from '../services/review.service';
import { REVIEW_QUERY_KEYS } from '../queries/review.keys';
import type { EligibleReviewProduct, Review } from '../types/review.types';
import { ReviewDeleteDrawer } from './ReviewDeleteDrawer';
import { ReviewFormDrawer } from './ReviewFormDrawer';
import { StarRating } from './StarRating';

interface ProductReviewsProps {
  productId: string;
  productTitle: string;
  onRatingChange?: (rating: { average: number; count: number }) => void;
}

function getReviewerId(review: Review) {
  return typeof review.userId === 'string' ? review.userId : review.userId?._id;
}

function formatReviewDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('ar', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date);
}

export function ProductReviews({
  productId,
  productTitle,
  onRatingChange,
}: ProductReviewsProps) {
  const { user, isAuthenticated, isLoading: isAuthLoading } = useAuth();
  const { success, error } = useToast();
  const queryClient = useQueryClient();
  const [formOpen, setFormOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [selectedReview, setSelectedReview] = useState<Review | null>(null);
  const [eligibleProduct, setEligibleProduct] = useState<EligibleReviewProduct | null>(null);
  const [isCheckingEligibility, setIsCheckingEligibility] = useState(false);

  const reviewsQuery = useInfiniteQuery({
    queryKey: REVIEW_QUERY_KEYS.product(productId),
    queryFn: ({ pageParam }) => reviewService.getProductReviews(productId, pageParam),
    initialPageParam: 1,
    getNextPageParam: (lastPage) =>
      lastPage.pagination.hasNextPage ? lastPage.pagination.page + 1 : undefined,
    enabled: Boolean(productId),
  });

  const ownReview = useMemo(
    () =>
      reviewsQuery.data?.pages
        .flatMap((page) => page.reviews)
        .find((review) => user?.id && getReviewerId(review) === user.id) ?? null,
    [reviewsQuery.data, user?.id]
  );
  const summary = reviewsQuery.data?.pages[0]?.rating;

  useEffect(() => {
    if (summary) onRatingChange?.(summary);
  }, [summary, onRatingChange]);

  const saveMutation = useMutation({
    mutationFn: async (value: { rating: number; comment: string }) => {
      if (selectedReview) {
        return reviewService.updateReview(selectedReview._id, value);
      }
      if (!eligibleProduct) throw new Error('تعذر تحديد الطلب المؤهل للتقييم.');
      return reviewService.createReview({
        productId,
        orderId: eligibleProduct.orderId,
        ...value,
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: REVIEW_QUERY_KEYS.all });
      success('تم حفظ تقييمك بنجاح');
      setFormOpen(false);
      setSelectedReview(null);
      setEligibleProduct(null);
    },
    onError: (cause: Error) => error(cause.message || 'تعذر حفظ التقييم'),
  });

  const deleteMutation = useMutation({
    mutationFn: (reviewId: string) => reviewService.deleteReview(reviewId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: REVIEW_QUERY_KEYS.all });
      success('تم حذف تقييمك');
      setDeleteOpen(false);
      setSelectedReview(null);
    },
    onError: (cause: Error) => error(cause.message || 'تعذر حذف التقييم'),
  });

  async function startReview() {
    if (!isAuthenticated || user?.role !== 'customer' || isCheckingEligibility) return;
    setIsCheckingEligibility(true);
    try {
      const eligible = await reviewService.findEligibleProduct(productId);
      if (eligible) {
        setEligibleProduct(eligible);
        setSelectedReview(null);
        setFormOpen(true);
        return;
      }

      const existing = await reviewService.findMyReviewForProduct(productId);
      if (existing) {
        setSelectedReview(existing);
        setFormOpen(true);
        return;
      }
      error('يظهر التقييم بعد تسليم طلب يحتوي على هذا المنتج.');
    } catch (cause) {
      error(cause instanceof Error ? cause.message : 'تعذر التحقق من أهلية التقييم');
    } finally {
      setIsCheckingEligibility(false);
    }
  }

  const pages = reviewsQuery.data?.pages ?? [];
  const displayedReviews = pages.flatMap((page) => page.reviews);
  const count = summary?.count ?? 0;
  const average = summary?.average ?? 0;

  return (
    <section
      id="reviews-section"
      aria-labelledby="product-reviews-heading"
      className="mt-6 scroll-mt-24 rounded-[22px] border border-[var(--brand-border)] bg-[var(--brand-surface)] p-4 shadow-[var(--shadow-subtle)] sm:p-6"
    >
      <div className="grid grid-cols-1 gap-5 min-[801px]:grid-cols-[minmax(190px,1fr)_minmax(0,2.5fr)]">
        <div className="flex items-center justify-between gap-3 min-[801px]:flex-col min-[801px]:items-start min-[801px]:justify-start min-[801px]:border-e min-[801px]:border-[var(--brand-border)] min-[801px]:pe-6">
          <div>
            <h2
              id="product-reviews-heading"
              className="m-0 mb-2 font-alexandria text-lg font-bold text-[var(--brand-dark)]"
            >
              تقييمات المنتج
            </h2>
            {reviewsQuery.isPending ? (
              <div className="h-14 w-36 animate-pulse rounded-lg bg-[var(--brand-bg)]" aria-label="جارٍ تحميل التقييمات" />
            ) : reviewsQuery.isError ? (
              <p className="m-0 text-xs text-[var(--brand-muted)]">تعذر تحميل ملخص التقييم.</p>
            ) : count > 0 ? (
              <div className="flex items-center gap-3">
                <strong className="text-[36px] font-extrabold leading-none text-[var(--brand-dark)] tabular-nums">
                  <bdi>{average.toFixed(1)}</bdi>
                </strong>
                <div className="space-y-1 text-xs text-[var(--brand-muted)]">
                  <StarRating value={average} size={14} />
                  <div>من {count} تقييم</div>
                </div>
              </div>
            ) : (
              <p className="m-0 text-xs text-[var(--brand-muted)]">
                لا توجد تقييمات منشورة لهذا المنتج بعد.
              </p>
            )}
          </div>

          {isAuthLoading ? (
            <span className="h-10 w-28 animate-pulse rounded-full bg-[var(--brand-bg)]" aria-label="جارٍ التحقق من الحساب" />
          ) : !isAuthenticated ? (
            <Link
              href={`/auth/login?redirect=${encodeURIComponent(`/product/${productId}`)}`}
              className="inline-flex min-h-[44px] items-center justify-center rounded-[8px] border border-[var(--brand-border)] bg-white px-3.5 py-2 text-xs font-bold text-[var(--brand-primary-hover)] no-underline hover:border-[var(--brand-primary)] hover:bg-[var(--brand-primary-soft)]"
            >
              سجّل الدخول للتقييم
            </Link>
          ) : user?.role !== 'customer' ? null : ownReview ? (
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setSelectedReview(ownReview);
                  setFormOpen(true);
                }}
              >
                <IconEdit size={14} aria-hidden="true" />
                تعديل
              </Button>
              <Button
                type="button"
                size="sm"
                variant="danger"
                aria-label="حذف تقييمك"
                onClick={() => {
                  setSelectedReview(ownReview);
                  setDeleteOpen(true);
                }}
              >
                <IconTrash size={14} aria-hidden="true" />
                حذف
              </Button>
            </div>
          ) : (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={isCheckingEligibility}
              isLoading={isCheckingEligibility}
              onClick={() => void startReview()}
            >
              أضف تقييمك
            </Button>
          )}
        </div>

        <div className="min-w-0">
          {reviewsQuery.isPending ? (
            <div className="space-y-3" aria-label="جارٍ تحميل المراجعات">
              {[0, 1, 2].map((item) => (
                <div key={item} className="h-20 animate-pulse rounded-xl bg-[var(--brand-bg)]" />
              ))}
            </div>
          ) : reviewsQuery.isError ? (
            <div className="rounded-xl border border-[var(--brand-border)] bg-[var(--brand-bg)] p-4 text-center">
              <p className="m-0 mb-3 text-sm text-[var(--brand-muted)]">تعذر تحميل المراجعات.</p>
              <Button type="button" size="sm" variant="outline" onClick={() => void reviewsQuery.refetch()}>
                إعادة المحاولة
              </Button>
            </div>
          ) : displayedReviews.length === 0 ? (
            <div className="rounded-xl bg-[var(--brand-bg)] px-4 py-6 text-center">
              <IconStar size={22} className="mx-auto mb-2 text-[#E9A01E]" aria-hidden="true" />
              <p className="m-0 text-sm font-bold text-[var(--brand-dark)]">كن أول من يقيّم هذا المنتج</p>
              <p className="m-0 mt-1 text-xs text-[var(--brand-muted)]">
                يمكنك إضافة تقييم بعد استلام طلبك.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[var(--brand-border-subtle)]">
              {displayedReviews.map((review) => (
                <article key={review._id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                    <div className="flex min-w-0 items-center gap-2">
                      <strong className="truncate text-sm font-bold text-[var(--brand-dark)]">
                        {typeof review.userId === 'object' && review.userId?.name
                          ? review.userId.name
                          : 'مستخدم'}
                      </strong>
                      <StarRating value={review.rating} size={13} />
                    </div>
                    <time
                      dateTime={review.createdAt}
                      className="text-[11px] text-[var(--brand-muted)]"
                    >
                      {formatReviewDate(review.createdAt)}
                    </time>
                  </div>
                  {review.comment?.trim() ? (
                    <p className="mb-0 mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-[var(--brand-muted)]">
                      {review.comment}
                    </p>
                  ) : (
                    <p className="mb-0 mt-2 text-xs text-[var(--brand-muted)]">بدون تعليق</p>
                  )}
                  {user?.id && getReviewerId(review) === user.id && (
                    <span className="mt-2 inline-flex rounded-full bg-[var(--brand-primary-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--brand-primary-hover)]">
                      تقييمك
                    </span>
                  )}
                </article>
              ))}
            </div>
          )}

          {reviewsQuery.hasNextPage && (
            <div className="mt-4 text-center">
              <Button
                type="button"
                size="sm"
                variant="outline"
                isLoading={reviewsQuery.isFetchingNextPage}
                onClick={() => void reviewsQuery.fetchNextPage()}
              >
                عرض المزيد من التقييمات
              </Button>
            </div>
          )}
          {summary && summary.count > 0 && (
            <p className="mb-0 mt-4 text-xs leading-relaxed text-[var(--brand-muted)]">
              يستند متوسط التقييم إلى {summary.count} مراجعة.
            </p>
          )}
        </div>
      </div>

      <ReviewFormDrawer
        key={`${formOpen}-${selectedReview?._id || 'new'}`}
        isOpen={formOpen}
        onClose={() => {
          setFormOpen(false);
          setSelectedReview(null);
          setEligibleProduct(null);
        }}
        productTitle={productTitle}
        review={selectedReview}
        isSaving={saveMutation.isPending}
        onSubmit={(value) => saveMutation.mutate(value)}
      />
      <ReviewDeleteDrawer
        isOpen={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        isDeleting={deleteMutation.isPending}
        onConfirm={() => {
          if (selectedReview) deleteMutation.mutate(selectedReview._id);
        }}
      />
    </section>
  );
}

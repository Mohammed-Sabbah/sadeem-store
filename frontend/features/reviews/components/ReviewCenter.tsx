'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { productImageUrl } from '@/shared/lib/productImages';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/ui/toast';
import { IconEdit, IconStar, IconTrash } from '@/components/ui/icons';
import { REVIEW_QUERY_KEYS } from '../queries/review.keys';
import { reviewService } from '../services/review.service';
import type { EligibleReviewProduct, Review } from '../types/review.types';
import { ReviewDeleteDrawer } from './ReviewDeleteDrawer';
import { ReviewFormDrawer } from './ReviewFormDrawer';
import { StarRating } from './StarRating';

type ReviewTab = 'eligible' | 'mine';

function getReviewedProduct(review: Review) {
  return typeof review.productId === 'string' ? null : review.productId;
}

function formatReviewDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('ar', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(date);
}

function Pagination({
  page,
  pages,
  onChange,
}: {
  page: number;
  pages: number;
  onChange: (page: number) => void;
}) {
  // Allow recovery if another tab shrinks the result set between requests.
  if (page > Math.max(1, pages)) {
    return (
      <Button type="button" size="sm" variant="outline" onClick={() => onChange(Math.max(1, pages))}>
        العودة إلى آخر صفحة
      </Button>
    );
  }
  if (pages <= 1) return null;
  return (
    <div className="flex items-center justify-center gap-3 pt-3" dir="rtl">
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
      >
        السابق
      </Button>
      <span className="text-xs text-[var(--brand-muted)] tabular-nums">
        {page} / {pages}
      </span>
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={page >= pages}
        onClick={() => onChange(page + 1)}
      >
        التالي
      </Button>
    </div>
  );
}

export function ReviewCenter() {
  const { user, isAuthenticated, isLoading: isAuthLoading } = useAuth();
  const [tab, setTab] = useState<ReviewTab>('eligible');
  const [eligiblePage, setEligiblePage] = useState(1);
  const [myPage, setMyPage] = useState(1);
  const [selectedProduct, setSelectedProduct] = useState<EligibleReviewProduct | null>(null);
  const [selectedReview, setSelectedReview] = useState<Review | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const queryClient = useQueryClient();
  const { success, error } = useToast();

  const eligibleQuery = useQuery({
    queryKey: [...REVIEW_QUERY_KEYS.eligibleProducts, eligiblePage],
    queryFn: () => reviewService.getEligibleProducts(eligiblePage),
    enabled: tab === 'eligible' && isAuthenticated && user?.role === 'customer' && !isAuthLoading,
  });
  const myReviewsQuery = useQuery({
    queryKey: [...REVIEW_QUERY_KEYS.myReviews, myPage],
    queryFn: () => reviewService.getMyReviews(myPage),
    enabled: tab === 'mine' && isAuthenticated && user?.role === 'customer' && !isAuthLoading,
  });

  const saveMutation = useMutation({
    mutationFn: (value: { rating: number; comment: string }) => {
      if (selectedReview) {
        return reviewService.updateReview(selectedReview._id, value);
      }
      if (!selectedProduct) throw new Error('تعذر تحديد المنتج المؤهل للتقييم.');
      return reviewService.createReview({
        productId: selectedProduct.productId,
        orderId: selectedProduct.orderId,
        ...value,
      });
    },
    onSuccess: async () => {
      if (!selectedReview && eligiblePage > 1 && eligibleQuery.data?.products.length === 1) {
        setEligiblePage(eligiblePage - 1);
      }
      await queryClient.invalidateQueries({ queryKey: REVIEW_QUERY_KEYS.all });
      success('تم حفظ تقييمك بنجاح');
      setFormOpen(false);
      setSelectedReview(null);
      setSelectedProduct(null);
    },
    onError: (cause: Error) => error(cause.message || 'تعذر حفظ التقييم'),
  });

  const deleteMutation = useMutation({
    mutationFn: (reviewId: string) => reviewService.deleteReview(reviewId),
    onSuccess: async () => {
      if (myPage > 1 && myReviewsQuery.data?.reviews.length === 1) {
        setMyPage(myPage - 1);
      }
      await queryClient.invalidateQueries({ queryKey: REVIEW_QUERY_KEYS.all });
      success('تم حذف تقييمك');
      setDeleteOpen(false);
      setSelectedReview(null);
    },
    onError: (cause: Error) => error(cause.message || 'تعذر حذف التقييم'),
  });

  function showError(queryError: Error | null) {
    return queryError?.message || 'تعذر تحميل التقييمات.';
  }

  if (isAuthLoading) {
    return <div className="h-40 animate-pulse rounded-2xl bg-white" aria-label="جارٍ التحقق من الحساب" />;
  }

  if (!isAuthenticated) {
    return (
      <div className="rounded-2xl border border-[var(--brand-border)] bg-white p-8 text-center">
        <p className="mb-4 text-sm text-[var(--brand-muted)]">سجّل الدخول للوصول إلى تقييماتك.</p>
        <Link
          href="/auth/login?redirect=%2Faccount%2Freviews"
          className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-[var(--brand-primary)] px-5 text-sm font-bold text-white no-underline"
        >
          تسجيل الدخول
        </Link>
      </div>
    );
  }

  if (user?.role !== 'customer') {
    return (
      <div className="rounded-2xl border border-[var(--brand-border)] bg-white p-8 text-center text-sm text-[var(--brand-muted)]">
        هذه الصفحة متاحة لحسابات العملاء.
      </div>
    );
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="قوائم التقييمات">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'eligible'}
          aria-controls="review-tabpanel-eligible"
          onClick={() => setTab('eligible')}
          className={`min-h-[42px] rounded-full border px-4 text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-brand-primary focus-visible:outline-offset-2 ${
            tab === 'eligible'
              ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)] text-[var(--brand-primary-hover)]'
              : 'border-[var(--brand-border)] bg-white text-[var(--brand-muted)] hover:border-[var(--brand-primary)]'
          }`}
        >
          منتجات بانتظار تقييمك
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'mine'}
          aria-controls="review-tabpanel-mine"
          onClick={() => setTab('mine')}
          className={`min-h-[42px] rounded-full border px-4 text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-brand-primary focus-visible:outline-offset-2 ${
            tab === 'mine'
              ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)] text-[var(--brand-primary-hover)]'
              : 'border-[var(--brand-border)] bg-white text-[var(--brand-muted)] hover:border-[var(--brand-primary)]'
          }`}
        >
          تقييماتي
        </button>
      </div>

      {tab === 'eligible' && (
        <div id="review-tabpanel-eligible" role="tabpanel" className="space-y-3">
          {eligibleQuery.isPending ? (
            <div className="space-y-3" aria-label="جارٍ تحميل المنتجات المؤهلة">
              {[0, 1, 2].map((item) => (
                <div key={item} className="h-24 animate-pulse rounded-2xl bg-white" />
              ))}
            </div>
          ) : eligibleQuery.isError ? (
            <div className="rounded-2xl border border-[var(--brand-border)] bg-white p-6 text-center">
              <p className="mb-3 text-sm text-[var(--brand-muted)]">{showError(eligibleQuery.error)}</p>
              <Button type="button" size="sm" variant="outline" onClick={() => void eligibleQuery.refetch()}>
                إعادة المحاولة
              </Button>
            </div>
          ) : eligibleQuery.data.products.length === 0 ? (
            <div className="rounded-2xl border border-[var(--brand-border)] bg-white px-5 py-10 text-center">
              <IconStar size={26} className="mx-auto mb-2 text-[#E9A01E]" aria-hidden="true" />
              <h2 className="m-0 text-sm font-bold text-[var(--brand-dark)]">لا توجد منتجات بانتظار التقييم</h2>
              <p className="mb-0 mt-1 text-xs text-[var(--brand-muted)]">
                ستظهر المنتجات هنا بعد تسليم طلبك.
              </p>
            </div>
          ) : (
            eligibleQuery.data.products.map((product) => (
              <article
                key={`${product.productId}-${product.orderId}`}
                className="flex min-w-0 items-center gap-3 rounded-2xl border border-[var(--brand-border)] bg-white p-3 sm:p-4"
              >
                <Link
                  href={`/product/${product.productId}`}
                  className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-[var(--brand-border)] bg-[var(--brand-bg)]"
                  aria-label={`عرض ${product.title}`}
                >
                  <Image
                    src={productImageUrl(product.image || '/placeholder_product.svg', 'thumbnail')}
                    alt={product.title}
                    width={64}
                    height={64}
                    unoptimized
                    className="h-full w-full object-contain p-1"
                  />
                </Link>
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/product/${product.productId}`}
                    className="line-clamp-2 text-sm font-bold text-[var(--brand-dark)] no-underline hover:text-[var(--brand-primary-hover)]"
                  >
                    {product.title}
                  </Link>
                  {product.orderNumber && (
                    <p className="mb-0 mt-1 text-[11px] text-[var(--brand-muted)]">
                      الطلب <bdi>{product.orderNumber}</bdi>
                    </p>
                  )}
                  {product.deliveredAt && (
                    <p className="mb-0 mt-1 text-[11px] text-[var(--brand-muted)]">
                      تم التسليم {formatReviewDate(product.deliveredAt)}
                    </p>
                  )}
                </div>
                <Button
                  type="button"
                  size="sm"
                  className="shrink-0"
                  onClick={() => {
                    setSelectedProduct(product);
                    setSelectedReview(null);
                    setFormOpen(true);
                  }}
                >
                  قيّم المنتج
                </Button>
              </article>
            ))
          )}
          {eligibleQuery.data && (
            <Pagination
              page={eligibleQuery.data.pagination.page}
              pages={eligibleQuery.data.pagination.pages}
              onChange={setEligiblePage}
            />
          )}
        </div>
      )}

      {tab === 'mine' && (
        <div id="review-tabpanel-mine" role="tabpanel" className="space-y-3">
          {myReviewsQuery.isPending ? (
            <div className="space-y-3" aria-label="جارٍ تحميل تقييماتك">
              {[0, 1, 2].map((item) => (
                <div key={item} className="h-28 animate-pulse rounded-2xl bg-white" />
              ))}
            </div>
          ) : myReviewsQuery.isError ? (
            <div className="rounded-2xl border border-[var(--brand-border)] bg-white p-6 text-center">
              <p className="mb-3 text-sm text-[var(--brand-muted)]">{showError(myReviewsQuery.error)}</p>
              <Button type="button" size="sm" variant="outline" onClick={() => void myReviewsQuery.refetch()}>
                إعادة المحاولة
              </Button>
            </div>
          ) : myReviewsQuery.data.reviews.length === 0 ? (
            <div className="rounded-2xl border border-[var(--brand-border)] bg-white px-5 py-10 text-center">
              <IconStar size={26} className="mx-auto mb-2 text-[#E9A01E]" aria-hidden="true" />
              <h2 className="m-0 text-sm font-bold text-[var(--brand-dark)]">لم تضف أي تقييم بعد</h2>
              <p className="mb-0 mt-1 text-xs text-[var(--brand-muted)]">
                ستجد هنا التقييمات التي أضفتها إلى المنتجات.
              </p>
            </div>
          ) : (
            myReviewsQuery.data.reviews.map((review) => {
              const product = getReviewedProduct(review);
              const productTitle = product?.title || 'منتج';
              const productId = product?._id;
              return (
                <article
                  key={review._id}
                  className="flex min-w-0 items-start gap-3 rounded-2xl border border-[var(--brand-border)] bg-white p-3 sm:p-4"
                >
                  {productId ? (
                    <Link
                      href={`/product/${productId}`}
                      className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-[var(--brand-border)] bg-[var(--brand-bg)]"
                      aria-label={`عرض ${productTitle}`}
                    >
                      <Image
                        src={productImageUrl(product?.images?.[0] || '/placeholder_product.svg', 'thumbnail')}
                        alt={productTitle}
                        width={64}
                        height={64}
                        unoptimized
                        className="h-full w-full object-contain p-1"
                      />
                    </Link>
                  ) : (
                    <span className="grid h-16 w-16 shrink-0 place-items-center rounded-xl border border-[var(--brand-border)] bg-[var(--brand-bg)] text-[10px] text-[var(--brand-muted)]">
                      صورة المنتج
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    {productId ? (
                      <Link
                        href={`/product/${productId}`}
                        className="line-clamp-2 text-sm font-bold text-[var(--brand-dark)] no-underline hover:text-[var(--brand-primary-hover)]"
                      >
                        {productTitle}
                      </Link>
                    ) : (
                      <strong className="text-sm font-bold text-[var(--brand-dark)]">{productTitle}</strong>
                    )}
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                      <StarRating value={review.rating} size={14} />
                      <time
                        dateTime={review.createdAt}
                        className="text-[11px] text-[var(--brand-muted)]"
                      >
                        {formatReviewDate(review.createdAt)}
                      </time>
                    </div>
                    <p className="mb-0 mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-[var(--brand-muted)]">
                      {review.comment?.trim() || 'بدون تعليق'}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col gap-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      aria-label={`تعديل تقييم ${productTitle}`}
                      onClick={() => {
                        setSelectedReview(review);
                        setSelectedProduct(null);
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
                      aria-label={`حذف تقييم ${productTitle}`}
                      onClick={() => {
                        setSelectedReview(review);
                        setDeleteOpen(true);
                      }}
                    >
                      <IconTrash size={14} aria-hidden="true" />
                      حذف
                    </Button>
                  </div>
                </article>
              );
            })
          )}
          {myReviewsQuery.data && (
            <Pagination
              page={myReviewsQuery.data.pagination.page}
              pages={myReviewsQuery.data.pagination.pages}
              onChange={setMyPage}
            />
          )}
        </div>
      )}

      <ReviewFormDrawer
        key={`${formOpen}-${selectedReview?._id || 'new'}`}
        isOpen={formOpen}
        onClose={() => {
          setFormOpen(false);
          setSelectedReview(null);
          setSelectedProduct(null);
        }}
        productTitle={selectedReview
          ? getReviewedProduct(selectedReview)?.title || 'منتج'
          : selectedProduct?.title || 'منتج'}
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

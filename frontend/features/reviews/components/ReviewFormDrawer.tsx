'use client';

import React, { useState } from 'react';
import { Drawer } from '@/components/ui/drawer';
import { Button } from '@/components/ui/button';
import { StarRating } from './StarRating';
import type { Review } from '../types/review.types';

interface ReviewFormDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  productTitle: string;
  review?: Review | null;
  isSaving: boolean;
  onSubmit: (value: { rating: number; comment: string }) => void;
}

export function ReviewFormDrawer({
  isOpen,
  onClose,
  productTitle,
  review,
  isSaving,
  onSubmit,
}: ReviewFormDrawerProps) {
  const [rating, setRating] = useState(review?.rating ?? 0);
  const [comment, setComment] = useState(review?.comment ?? '');

  return (
    <Drawer
      isOpen={isOpen}
      onClose={() => {
        if (!isSaving) onClose();
      }}
      title={review ? 'تعديل تقييمك' : 'قيّم المنتج'}
      description={productTitle}
      size="sm"
      containFocus
      dismissOnBackdrop={!isSaving}
      showCloseButton={!isSaving}
      footer={
        <div className="flex gap-2">
          <Button type="button" variant="outline" className="flex-1" disabled={isSaving} onClick={onClose}>
            إلغاء
          </Button>
          <Button
            type="button"
            className="flex-1"
            disabled={rating < 1 || rating > 5}
            isLoading={isSaving}
            onClick={() => onSubmit({ rating, comment: comment.trim() })}
          >
            {review ? 'حفظ التعديلات' : 'إرسال التقييم'}
          </Button>
        </div>
      }
    >
      <form
        className="space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          if (rating >= 1 && rating <= 5 && !isSaving) {
            onSubmit({ rating, comment: comment.trim() });
          }
        }}
      >
        <fieldset className="m-0 border-0 p-0 space-y-2">
          <legend className="text-sm font-bold text-[var(--brand-dark)]">تقييمك</legend>
          <div className="flex items-center gap-3">
            <StarRating value={rating} onChange={setRating} label="اختر عدد النجوم" />
            <span className="text-xs font-bold text-[var(--brand-muted)] tabular-nums">
              {rating ? `${rating} من 5` : 'اختر تقييماً'}
            </span>
          </div>
        </fieldset>

        <div className="space-y-1.5">
          <label htmlFor="review-comment" className="text-sm font-bold text-[var(--brand-dark)]">
            تعليقك <span className="text-xs font-normal text-[var(--brand-muted)]">(اختياري)</span>
          </label>
          <textarea
            id="review-comment"
            value={comment}
            onChange={(event) => setComment(event.target.value.slice(0, 1000))}
            maxLength={1000}
            rows={4}
            placeholder="شاركنا تجربتك مع المنتج..."
            className="w-full resize-y rounded-[var(--radius-btn)] border border-[var(--brand-border)] bg-[var(--brand-bg)] px-3 py-2.5 text-sm text-[var(--brand-dark)] placeholder:text-[var(--brand-muted)] focus:bg-white focus:border-[var(--brand-primary)] focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary/30"
          />
          <p className="m-0 text-end text-[11px] text-[var(--brand-muted)] tabular-nums">
            {comment.length}/1000
          </p>
        </div>
      </form>
    </Drawer>
  );
}

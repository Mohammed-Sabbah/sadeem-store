'use client';

import React from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { productListHref } from '../../utils/productReturn';
import { Button } from '@/components/ui/button';
import type { ProductEditorMode } from '../../types/product-studio.types';

interface ProductStickyBottomBarProps {
  adminHref?: string;
  mode: ProductEditorMode;
  hasVariantsUnderTheHood: boolean;
  enabledVariantsCount: number;
  isDirty: boolean;
  isSubmitting: boolean;
  hasPendingOptions?: boolean;
}

export function ProductStickyBottomBar({
  mode, adminHref,
  hasVariantsUnderTheHood,
  enabledVariantsCount,
  isDirty,
  isSubmitting,
  hasPendingOptions = false,
}: ProductStickyBottomBarProps) {
  const returnQuery = useSearchParams().get('returnQuery');
  const listHref = productListHref(returnQuery);
  const isEdit = mode === 'edit';

  return (
    <div
      className={`fixed bottom-0 left-0 right-0 z-30 border-t border-brand-border/80 bg-white/95 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-lg backdrop-blur-md sm:p-4 ${isEdit ? 'lg:right-68' : ''}`}
    >
      <div className="mx-auto flex w-full max-w-[1500px] items-center gap-3 font-almarai text-right">
        {isEdit ? (
          <div className="hidden min-w-0 items-center gap-2.5 sm:flex">
            <span className="text-xs font-black text-brand-dark">
              {hasVariantsUnderTheHood ? `الأصناف المعروضة: ${enabledVariantsCount}` : 'صنف موحد'}
            </span>
            {isDirty ? (
              <span className="flex items-center gap-1.5 rounded-full border border-brand-warning-border bg-brand-warning-soft px-2.5 py-0.5 text-[11px] font-bold text-brand-warning">
                <span className="size-1.5 rounded-full bg-brand-warning" />
                <span>توجد تعديلات غير محفوظة</span>
              </span>
            ) : (
              <span className="flex items-center gap-1 rounded-full border border-brand-trust-border bg-brand-trust-soft px-2.5 py-0.5 text-[11px] font-bold text-brand-trust">
                <span>✓ كافة التعديلات محفوظة</span>
              </span>
            )}
          </div>
        ) : (
          <p className="hidden text-xs font-bold text-brand-muted sm:block">راجع البيانات ثم أضف المنتج للمتجر.</p>
        )}

        <div className="flex w-full items-center gap-2 sm:ms-auto sm:w-auto">
          {(
            <Link
              href={adminHref ?? listHref}
              onClick={e => { if (adminHref && (isSubmitting || (isDirty && !window.confirm('تجاهل التعديلات غير المحفوظة؟')))) e.preventDefault(); }}
              className="inline-flex min-h-11 flex-1 items-center justify-center rounded-btn border border-brand-border px-5 text-sm font-bold text-brand-dark transition-colors hover:bg-brand-primary-soft focus-visible:outline-2 focus-visible:outline-brand-primary focus-visible:outline-offset-2 sm:flex-none"
            >
              إلغاء
            </Link>
          )}
          <Button
            type="submit"
            isLoading={isSubmitting}
            disabled={(isEdit && !isDirty) || hasPendingOptions}
            className="flex-1 sm:flex-none"
          >
            {adminHref ? 'حفظ' : isEdit ? 'حفظ التعديلات' : 'إضافة المنتج'}
          </Button>
          {adminHref && !isEdit && <button type="submit" value="another" disabled={isSubmitting || hasPendingOptions}
            className="min-h-11 rounded-xl border border-brand-primary px-2 text-xs font-bold text-brand-primary disabled:opacity-50">
            حفظ وإضافة منتج آخر
          </button>}
        </div>
      </div>
    </div>
  );
}

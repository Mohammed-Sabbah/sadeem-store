'use client';

import React from 'react';
import { Breadcrumbs } from '@/components/ui/Breadcrumbs';
import { ReviewCenter } from '@/features/reviews/components/ReviewCenter';

export default function AccountReviewsPage() {
  return (
    <main className="min-h-[70vh] bg-[var(--brand-bg)] px-3.5 py-6 sm:px-6">
      <div className="mx-auto max-w-[var(--container-max)] space-y-5">
        <Breadcrumbs
          items={[
            { label: 'الرئيسية', href: '/' },
            { label: 'حسابي', href: '/account' },
            { label: 'تقييماتي' },
          ]}
        />
        <header className="space-y-1">
          <h1 className="m-0 font-alexandria text-xl font-extrabold text-[var(--brand-dark)] sm:text-2xl">
            تقييمات المنتجات
          </h1>
          <p className="m-0 text-sm text-[var(--brand-muted)]">
            تابع المنتجات المؤهلة للتقييم وأدر تقييماتك السابقة.
          </p>
        </header>
        <ReviewCenter />
      </div>
    </main>
  );
}

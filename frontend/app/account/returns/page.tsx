'use client';

import React from 'react';
import { Breadcrumbs } from '@/components/ui/Breadcrumbs';
import { CustomerReturnsCenter } from '@/features/returns/components/CustomerReturnsCenter';

export default function AccountReturnsPage() {
  return (
    <main className="min-h-[75vh] bg-[var(--brand-bg)] px-3.5 py-6 sm:px-6 pb-24 text-right">
      <div className="mx-auto max-w-[var(--container-max)] space-y-5">
        <Breadcrumbs
          items={[
            { label: 'الرئيسية', href: '/' },
            { label: 'حسابي', href: '/account' },
            { label: 'طلبات الاستبدال والترجيع' },
          ]}
        />
        <header className="space-y-1">
          <h1 className="m-0 font-alexandria text-xl font-extrabold text-[var(--brand-dark)] sm:text-2xl">
            طلبات الاستبدال والترجيع
          </h1>
          <p className="m-0 text-sm text-[var(--brand-muted)]">
            تابع حالة طلباتك خطوة بخطوة وراجع قرارات المراجعة والتسوية المالية بالمحفظة.
          </p>
        </header>
        <CustomerReturnsCenter />
      </div>
    </main>
  );
}

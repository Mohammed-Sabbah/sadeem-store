'use client';

import type { UserProfile } from '@/context/AuthContext';

export default function MerchantStoreOwnerSection({ user }: { user: UserProfile | null }) {
  return (
    <section className="rounded-[14px] border border-brand-border bg-brand-surface px-4 py-3.5 sm:px-5 sm:py-4" aria-labelledby="merchant-store-owner-heading">
      <h2 id="merchant-store-owner-heading" className="m-0 mb-2.5 text-sm font-black text-brand-dark sm:text-base">بيانات صاحب الحساب</h2>
      <dl className="m-0 grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-x-5">
        <div>
          <dt className="text-xs text-brand-muted">الاسم الكامل</dt>
          <dd className="m-0 mt-0.5 break-words text-sm font-bold text-brand-dark">{user?.name || '—'}</dd>
        </div>
        <div>
          <dt className="text-xs text-brand-muted">جوال التواصل مع سَدِيم</dt>
          <dd className="m-0 mt-0.5 break-words text-sm text-brand-dark"><bdi dir="ltr">{user?.phone || '—'}</bdi></dd>
        </div>
      </dl>
      <p className="m-0 mt-3 text-[11px] leading-5 text-brand-muted">
        بيانات صاحب الحساب تُعرَض من جلسة الدخول الحالية.
      </p>
    </section>
  );
}

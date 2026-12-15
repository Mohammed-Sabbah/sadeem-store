'use client';

import { useSyncExternalStore } from 'react';
import Link from 'next/link';
import { SITE_BRAND } from '@/config/siteConfig';
import { readApplicationStatus } from '@/features/auth/utils/merchantApplicationStatus';

function subscribe(onChange: () => void) {
  const timer = window.setInterval(onChange, 15_000);
  window.addEventListener('pageshow', onChange);
  return () => {
    window.clearInterval(timer);
    window.removeEventListener('pageshow', onChange);
  };
}

export default function MerchantPendingApprovalPage() {
  const status = useSyncExternalStore(subscribe, readApplicationStatus, () => null);
  const rejected = status === 'rejected';
  const adminPhoneHref = SITE_BRAND.adminPhoneHref;

  return (
    <section dir="rtl" className="mx-auto max-w-xl space-y-5 rounded-2xl border border-brand-border bg-brand-surface p-6 text-right font-almarai sm:p-10">
      <h1 className="m-0 text-xl font-bold text-brand-dark">
        {rejected ? 'لم تتم الموافقة على طلب المتجر' : status === 'pending' ? 'طلب المتجر قيد المراجعة' : 'متابعة طلب المتجر'}
      </h1>
      <p className="m-0 text-sm leading-7 text-brand-muted">
        {rejected ? 'يرجى التواصل مع الإدارة لمتابعة الطلب.' : status === 'pending'
          ? 'تم استلام طلبك وهو بانتظار مراجعة الإدارة. سجل الدخول للتحقق من أحدث حالة.'
          : 'سجل الدخول للتحقق من حالة طلبك.'}
      </p>
      <div className="flex flex-wrap gap-3">
        <Link href="/auth/login?redirect=%2Fmerchant%2Fdashboard" className="inline-flex min-h-11 items-center rounded-lg bg-brand-primary px-4 text-sm font-bold text-white">تسجيل الدخول للتحقق</Link>
        {adminPhoneHref && (
          <a href={adminPhoneHref} className="inline-flex min-h-11 items-center text-sm font-bold text-brand-primary">
            التواصل مع الإدارة ({SITE_BRAND.adminPhone})
          </a>
        )}
        <Link href="/" className="inline-flex min-h-11 items-center text-sm font-bold text-brand-muted">الرئيسية</Link>
      </div>
    </section>
  );
}

'use client';

import React from 'react';
import Link from 'next/link';

export default function RootError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="min-h-[70vh] flex items-center justify-center bg-[var(--brand-bg)] px-4 py-12 text-right font-almarai" dir="rtl">
      <div className="w-full max-w-md rounded-[22px] bg-white border border-[var(--brand-border)] shadow-sm p-6 sm:p-8 text-center space-y-4">
        <h1 className="text-lg sm:text-xl font-black text-[var(--brand-dark)] m-0">
          حدث خطأ غير متوقع
        </h1>
        <p className="text-xs sm:text-sm text-[var(--brand-muted)] m-0 leading-relaxed">
          {error?.message || 'نعتذر، تعذر تحميل هذه الصفحة مؤقتاً. يمكنك إعادة المحاولة أو العودة للرئيسية.'}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={reset}
            className="min-h-[42px] px-5 rounded-full bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-xs sm:text-sm font-bold cursor-pointer transition-colors"
          >
            إعادة المحاولة
          </button>
          <Link
            href="/"
            className="inline-flex items-center justify-center min-h-[42px] px-5 rounded-full border border-[var(--brand-border)] text-[var(--brand-dark)] text-xs sm:text-sm font-bold no-underline hover:bg-[var(--brand-bg)] transition-colors"
          >
            الرئيسية
          </Link>
        </div>
      </div>
    </div>
  );
}

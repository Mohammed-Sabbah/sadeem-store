'use client';

import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

export default function MerchantDashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="max-w-md mx-auto py-16 text-center font-almarai space-y-4">
      <div className="inline-flex items-center gap-2 text-sm font-bold text-[var(--rose)]">
        <AlertCircle className="w-5 h-5" aria-hidden="true" />
        <span>حدث خطأ غير متوقع في الرئيسية</span>
      </div>
      <p className="text-xs text-[var(--muted)] m-0">
        {error?.message || 'يرجى إعادة المحاولة أو تحديث الصفحة.'}
      </p>
      <button
        type="button"
        onClick={reset}
        className="inline-flex items-center gap-2 px-4 min-h-[44px] rounded-[8px] bg-[var(--primary)] hover:bg-[var(--hover)] text-[var(--palette-on-primary)] text-xs font-bold cursor-pointer"
      >
        <RefreshCw className="w-4 h-4" aria-hidden="true" />
        <span>إعادة المحاولة</span>
      </button>
    </div>
  );
}

'use client';

import React from 'react';

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="ar" dir="rtl">
      <body className="min-h-screen flex items-center justify-center bg-[#f8f9fc] text-[#0d1230] px-4 font-sans">
        <div className="w-full max-w-md rounded-2xl bg-white border border-[#e5e7eb] p-6 sm:p-8 text-center space-y-4 shadow-sm">
          <h1 className="text-xl font-bold m-0">حدث خطأ غير متوقع</h1>
          <p className="text-sm text-[#64748b] m-0 leading-relaxed">
            تعذر إكمال عرض الصفحة حالياً. يرجى إعادة المحاولة.
          </p>
          <button
            type="button"
            onClick={reset}
            className="min-h-[44px] px-6 rounded-full bg-[#4b3be0] text-white text-sm font-bold cursor-pointer border-0"
          >
            إعادة المحاولة
          </button>
        </div>
      </body>
    </html>
  );
}

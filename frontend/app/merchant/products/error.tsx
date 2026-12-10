'use client';

export default function ProductsError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div role="alert" className="max-w-md mx-auto py-16 text-center space-y-4">
      <h1 className="font-bold text-[var(--rose)]">تعذر عرض المنتجات</h1>
      <p className="text-sm text-[var(--muted)]">حدث خطأ غير متوقع. حاول مرة أخرى.</p>
      <button type="button" onClick={reset} className="min-h-11 px-4 rounded-lg bg-[var(--primary)] text-[var(--palette-on-primary)]">إعادة المحاولة</button>
    </div>
  );
}

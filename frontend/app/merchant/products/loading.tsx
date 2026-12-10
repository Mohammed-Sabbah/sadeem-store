export default function ProductsLoading() {
  return (
    <div className="space-y-5 animate-pulse" role="status" aria-label="جارٍ تحميل المنتجات">
      <div className="h-8 w-48 rounded-lg bg-[var(--border)]" />
      <div className="rounded-[14px] bg-[var(--surface)] border border-[var(--border)] p-5 space-y-4">
        <div className="h-11 rounded-lg bg-[var(--canvas)]" />
        {[0, 1, 2].map((row) => <div key={row} className="h-16 rounded-lg bg-[var(--canvas)]" />)}
      </div>
    </div>
  );
}

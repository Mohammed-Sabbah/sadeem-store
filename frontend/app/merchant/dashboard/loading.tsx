export default function DashboardLoading() {
  return (
    <div className="space-y-4 sm:space-y-5 font-almarai animate-pulse" aria-busy="true" aria-label="جارٍ تحميل الرئيسية">
      <div className="h-8 w-28 rounded-[8px] bg-[var(--border)]" />

      <div className="rounded-[14px] bg-[var(--surface)] border border-[var(--border)] overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--border)]">
          <div className="h-5 w-28 rounded bg-[var(--border)]" />
        </div>
        <div className="divide-y divide-[var(--border)]">
          {[0, 1, 2].map((idx) => (
            <div key={idx} className="px-4 py-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-[34px] h-[34px] rounded-[8px] bg-[var(--canvas)] border border-[var(--border)]" />
                <div className="space-y-1.5">
                  <div className="h-4 w-36 rounded bg-[var(--border)]" />
                  <div className="h-3 w-24 rounded bg-[var(--border)]" />
                </div>
              </div>
              <div className="h-4 w-8 rounded bg-[var(--border)]" />
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-7 rounded-[14px] bg-[var(--surface)] border border-[var(--border)] h-64" />
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-[14px] bg-[var(--surface)] border border-[var(--border)] h-44" />
          <div className="rounded-[14px] bg-[var(--surface)] border border-[var(--border)] h-28" />
        </div>
      </div>
    </div>
  );
}

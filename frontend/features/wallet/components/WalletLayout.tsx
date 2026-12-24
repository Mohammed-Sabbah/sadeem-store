import { Breadcrumbs } from '@/components/ui/Breadcrumbs';

export function WalletLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="w-full max-w-[var(--container-max)] mx-auto px-3.5 min-[801px]:px-6 py-5 sm:py-8 pb-24 text-right space-y-6">
      <Breadcrumbs
        items={[
          { label: 'الرئيسية', href: '/' },
          { label: 'حسابي', href: '/account' },
          { label: 'المحفظة' },
        ]}
      />

      {/* Quiet Editorial Header */}
      <header>
        <h1 className="font-alexandria text-xl sm:text-2xl font-bold text-[var(--brand-dark)] tracking-tight m-0">
          المحفظة
        </h1>
        <p className="text-xs sm:text-[13px] text-[var(--brand-muted)] mt-0.5 m-0">
          الرصيد المتاح وسجل الحركات المالية
        </p>
      </header>

      {/* Clean Senior Fintech Layout (4:8) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {children}
      </div>
    </main>
  );
}

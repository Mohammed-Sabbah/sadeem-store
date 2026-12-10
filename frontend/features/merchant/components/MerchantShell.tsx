'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { MerchantProvider } from '../context/MerchantContext';
import MerchantSidebar from './MerchantSidebar';
import MerchantMobileHeader from './MerchantMobileHeader';
import MerchantMobileDrawer from './MerchantMobileDrawer';

function MerchantShellContent({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isIsolatedPage = pathname === '/merchant/pending-approval' || pathname === '/merchant/join';

  if (isIsolatedPage) {
    return (
      <div className="min-h-dvh bg-brand-bg text-brand-dark">
        <main className="mx-auto w-full max-w-[1280px] px-4 py-6">{children}</main>
      </div>
    );
  }

  return (
    <div className="relative min-h-dvh bg-brand-bg text-brand-dark min-[1100px]:grid min-[1100px]:grid-cols-[224px_minmax(0,1fr)] min-[1100px]:grid-rows-[60px_minmax(calc(100dvh_-_60px),auto)]">
      <MerchantMobileHeader />

      <aside
        className="hidden min-w-0 border-e border-brand-border min-[1100px]:col-start-1 min-[1100px]:row-start-2 min-[1100px]:block"
        aria-label="التنقّل الجانبي"
      >
        <MerchantSidebar />
      </aside>

      <MerchantMobileDrawer />

      <div className="flex min-h-[calc(100dvh_-_60px)] min-w-0 flex-col min-[1100px]:col-start-2 min-[1100px]:row-start-2">
        <main className="mx-auto w-full max-w-[1280px] flex-1 px-3 py-5 min-[700px]:p-6 min-[1100px]:px-7 min-[1100px]:py-6">
          {children}
        </main>

        <footer className="hidden items-center justify-between gap-3 border-t border-brand-border px-7 py-3.5 text-[0.72rem] text-brand-muted min-[1100px]:flex">
          <span>
            <strong className="text-brand-dark">سَدِيم للتجار</strong> · إدارة المتجر والطلبات والمستحقات
          </span>
          <span>بوابة الشركاء</span>
        </footer>
      </div>
    </div>
  );
}

export default function MerchantShell({ children }: { children: React.ReactNode }) {
  return <MerchantProvider><MerchantShellContent>{children}</MerchantShellContent></MerchantProvider>;
}

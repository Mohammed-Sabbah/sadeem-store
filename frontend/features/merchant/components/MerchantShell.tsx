'use client';

import React, { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import { MerchantCacheActiveContext, MerchantPublicQueryClientContext } from '../queries/merchantPublicClient';
import Link from 'next/link';
import { MerchantProvider } from '../context/MerchantContext';
import MerchantSidebar from './MerchantSidebar';
import MerchantMobileHeader from './MerchantMobileHeader';
import MerchantMobileDrawer from './MerchantMobileDrawer';
import { MerchantOrderAlert } from './MerchantOrderAlert';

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

function MerchantCache({ children }: { children: React.ReactNode }) {
  const publicClient = useQueryClient();
  const [client] = useState(() => new QueryClient({
    defaultOptions: {
      queries: { staleTime: 60_000, retry: 1, refetchOnWindowFocus: false },
    },
  }));
  const lifecycle = useRef(0);
  const active = useRef(true);
  useEffect(() => {
    const lifecycleRef = lifecycle;
    active.current = true;
    lifecycleRef.current++;
    return () => {
      active.current = false;
      const generation = ++lifecycleRef.current;
      queueMicrotask(() => {
        if (lifecycleRef.current !== generation) return;
        void client.cancelQueries();
        client.clear();
      });
    };
  }, [client]);
  return (
    <MerchantPublicQueryClientContext.Provider value={publicClient}>
      <MerchantCacheActiveContext.Provider value={() => active.current}>
        <QueryClientProvider client={client}>
          <MerchantProvider>
            <MerchantOrderAlert />
            <MerchantShellContent>{children}</MerchantShellContent>
          </MerchantProvider>
        </QueryClientProvider>
      </MerchantCacheActiveContext.Provider>
    </MerchantPublicQueryClientContext.Provider>
  );
}

export default function MerchantShell({ children }: { children: React.ReactNode }) {
  const { verifiedMerchant, isLoading, checkSession } = useAuth();
  const pathname = usePathname();
  if (pathname === '/merchant/join' || pathname === '/merchant/pending-approval') {
    return <MerchantShellContent>{children}</MerchantShellContent>;
  }
  if (!verifiedMerchant) {
    return (
      <main className="p-6 text-center" dir="rtl" role={isLoading ? 'status' : 'alert'}>
        {isLoading ? 'جارٍ التحقق من الجلسة…' : (
          <>
            تعذر التحقق من جلسة التاجر.{' '}
            <button type="button" className="min-h-11 underline" onClick={() => void checkSession()}>
              إعادة المحاولة
            </button>{' '}
            <Link className="inline-flex min-h-11 items-center underline" href="/auth/login">
              تسجيل الدخول
            </Link>
          </>
        )}
      </main>
    );
  }
  const { accountId, storeId, generation } = verifiedMerchant;
  return <MerchantCache key={JSON.stringify([accountId, storeId, generation])}>{children}</MerchantCache>;
}

'use client';

import React, { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { MerchantProvider } from '../context/MerchantContext';
import MerchantSidebar from './MerchantSidebar';
import MerchantMobileHeader from './MerchantMobileHeader';
import MerchantMobileDrawer from './MerchantMobileDrawer';

function MerchantShellSkeleton() {
  return (
    <div className="min-h-screen bg-[var(--canvas)] font-almarai p-4 sm:p-6">
      <div className="max-w-[1200px] mx-auto space-y-5 animate-pulse">
        <div className="h-8 w-36 rounded-[8px] bg-[var(--border)]" />
        <div className="h-48 rounded-[14px] bg-[var(--surface)] border border-[var(--border)]" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="h-56 rounded-[14px] bg-[var(--surface)] border border-[var(--border)]" />
          <div className="h-56 rounded-[14px] bg-[var(--surface)] border border-[var(--border)]" />
        </div>
      </div>
    </div>
  );
}

function MerchantShellContent({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isAuthenticated, isLoading } = useAuth();
  const isIsolatedPage = pathname === '/merchant/pending-approval' || pathname === '/merchant/join';

  useEffect(() => {
    if (isLoading || isIsolatedPage) return;

    if (!isAuthenticated) {
      router.replace(`/auth/login?redirect=${encodeURIComponent(pathname || '/merchant/dashboard')}`);
      return;
    }

    const isSeller = user?.role === 'merchant' || user?.role === 'seller';
    if (!isSeller) {
      router.replace('/merchant/join');
    }
  }, [isLoading, isAuthenticated, user, isIsolatedPage, pathname, router]);

  if (isIsolatedPage) {
    return (
      <div className="min-h-screen bg-[var(--canvas)] text-[var(--ink)] font-almarai antialiased flex flex-col">
        <main className="flex-1 w-full max-w-7xl mx-auto px-4 py-8">{children}</main>
      </div>
    );
  }

  if (isLoading) {
    return <MerchantShellSkeleton />;
  }

  const isSeller = user?.role === 'merchant' || user?.role === 'seller';
  if (!isAuthenticated || !isSeller) {
    return null;
  }

  return (
    <div className="min-h-screen bg-[var(--canvas)] text-[var(--ink)] font-almarai antialiased flex flex-col selection:bg-[var(--soft)] selection:text-[var(--primary)]">
      <div className="hidden min-[1100px]:block fixed top-0 right-0 bottom-0 w-[272px] z-30">
        <MerchantSidebar />
      </div>

      <MerchantMobileHeader />
      <MerchantMobileDrawer />

      <div className="flex-1 min-w-0 flex flex-col justify-between min-[1100px]:mr-[272px]">
        <main className="w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7 flex-1">
          {children}
        </main>

        <footer className="hidden min-[1100px]:flex w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-4 border-t border-[var(--border)] items-center justify-between gap-3 text-xs text-[var(--muted)]">
          <div className="flex items-center gap-2">
            <span className="font-bold text-[var(--ink)]">سَدِيم للتجار</span>
            <span aria-hidden="true">•</span>
            <span>إدارة المتجر والطلبيات والمستحقات</span>
          </div>
          <span>بوابة الشركاء</span>
        </footer>
      </div>
    </div>
  );
}

export default function MerchantShell({ children }: { children: React.ReactNode }) {
  return (
    <MerchantProvider>
      <MerchantShellContent>{children}</MerchantShellContent>
    </MerchantProvider>
  );
}

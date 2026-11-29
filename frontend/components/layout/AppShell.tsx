'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { Header } from '@/components/layout/Header';
import { BottomNav } from '@/components/layout/BottomNav';
import { Footer } from '@/components/layout/Footer';

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  const isAuthPage = pathname?.startsWith('/auth');
  const isMerchantPortal = pathname?.startsWith('/merchant');
  const isAdminPortal = pathname?.startsWith('/admin');
  const isTransactional = pathname === '/checkout' || pathname === '/order-success' || pathname === '/tracking';

  // Isolate merchant/admin/auth portals from customer storefront chrome
  const showBottomNav = !isTransactional && !isAuthPage && !isMerchantPortal && !isAdminPortal;
  const showHeaderFooter = !isAuthPage && !isMerchantPortal && !isAdminPortal;

  return (
    <div
      id="root-wrapper"
      className={`min-h-screen flex flex-col bg-brand-bg text-brand-dark font-almarai antialiased selection:bg-brand-primary-soft selection:text-brand-primary ${
        showBottomNav ? 'pb-16 md:pb-0' : ''
      }`}
    >
      {/* Skip to content link for keyboard accessibility */}
      {showHeaderFooter && (
        <a
          href="#main-content"
          className="fixed top-2 start-4 z-50 px-3 py-2 rounded-lg bg-white text-brand-primary-hover text-xs font-bold shadow-md -translate-y-24 focus:translate-y-0 transition-transform"
        >
          انتقل إلى المحتوى
        </a>
      )}

      {/* Universal Sadeem consumer header */}
      {showHeaderFooter && <Header />}

      {/* Main page content */}
      <div id="main-content" className="flex-1 w-full flex flex-col">
        {children}
      </div>

      {/* Sadeem consumer footer */}
      {showHeaderFooter && <Footer />}

      {/* Mobile bottom navigation (4 tabs per ADR-0017) */}
      {showBottomNav && <BottomNav />}
    </div>
  );
}

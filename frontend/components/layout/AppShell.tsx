'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { Header } from '@/components/layout/Header';
import { BottomNav } from '@/components/layout/BottomNav';
import { Footer } from '@/components/layout/Footer';
import { CartQuickDrawer } from '@/components/cart/CartQuickDrawer';
import { isIsolatedPortalPath, isTransactionalPath } from '@/config/siteConfig';

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  const isPortal = isIsolatedPortalPath(pathname);
  const isTransactional = isTransactionalPath(pathname);

  // Isolate merchant/admin/auth portals from customer storefront chrome
  const showBottomNav = !isTransactional && !isPortal;
  const showHeaderFooter = !isPortal;

  return (
    <div
      id="root-wrapper"
      className={`min-h-screen flex flex-col bg-[var(--brand-bg)] text-[var(--brand-dark)] font-almarai antialiased selection:bg-[var(--brand-primary-soft)] selection:text-[var(--brand-primary)] ${
        showBottomNav
          ? 'pb-[calc(var(--bottom-nav-height)+env(safe-area-inset-bottom))] min-[801px]:pb-0'
          : ''
      }`}
    >
      {/* Skip to content link for keyboard accessibility */}
      {showHeaderFooter && (
        <a
          href="#main-content"
          className="fixed top-2 start-4 z-[var(--z-toast)] px-3 py-2 rounded-[var(--radius-btn)] bg-[var(--brand-surface)] text-[var(--brand-primary-hover)] text-xs font-bold shadow-[var(--shadow-card)] -translate-y-24 focus:translate-y-0 transition-transform"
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

      {/* Quick slide-up / modal cart drawer */}
      {!isPortal && <CartQuickDrawer />}

      {/* Mobile bottom navigation */}
      {showBottomNav && <BottomNav />}
    </div>
  );
}

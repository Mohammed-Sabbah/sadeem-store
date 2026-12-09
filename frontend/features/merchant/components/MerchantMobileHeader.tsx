'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu } from 'lucide-react';
import { useMerchantContext } from '../context/MerchantContext';

function getPageBreadcrumb(pathname: string | null) {
  if (!pathname) return null;
  if (pathname === '/merchant/products/new') {
    return { parentHref: '/merchant/products', parentLabel: 'المنتجات والمخزون', currentLabel: 'إضافة منتج' };
  }
  if (pathname.startsWith('/merchant/products/') && pathname !== '/merchant/products') {
    return { parentHref: '/merchant/products', parentLabel: 'المنتجات والمخزون', currentLabel: 'تعديل منتج' };
  }
  return null;
}

export default function MerchantMobileHeader() {
  const pathname = usePathname();
  const { store, isDrawerOpen, setIsDrawerOpen, drawerTriggerRef } = useMerchantContext();
  const breadcrumb = getPageBreadcrumb(pathname);

  return (
    <header className="min-[1100px]:hidden sticky top-0 z-40 bg-[var(--surface)]/95 backdrop-blur-xl border-b border-[var(--border)] px-4 h-14 flex items-center justify-between gap-3 font-almarai text-right select-none">
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          ref={drawerTriggerRef}
          type="button"
          onClick={() => setIsDrawerOpen(true)}
          className="min-w-[44px] min-h-[44px] rounded-[8px] bg-[var(--canvas)] hover:bg-[var(--soft)] text-[var(--ink)] flex items-center justify-center transition-colors cursor-pointer border border-[var(--border)] shrink-0"
          aria-label="فتح قائمة التاجر"
          aria-haspopup="dialog"
          aria-controls="merchant-nav-drawer"
          aria-expanded={isDrawerOpen}
        >
          <Menu className="w-5 h-5" aria-hidden="true" />
        </button>

        <div className="min-w-0">
          {breadcrumb ? (
            <nav aria-label="مسار الصفحة" className="flex items-center gap-1.5 text-xs font-bold">
              <Link
                href={breadcrumb.parentHref}
                className="text-[var(--primary)] hover:underline no-underline truncate"
              >
                <span aria-hidden="true">→ </span>
                {breadcrumb.parentLabel}
              </Link>
              <span className="text-[var(--muted)]" aria-hidden="true">‹</span>
              <span className="text-[var(--ink)] truncate" aria-current="page">
                {breadcrumb.currentLabel}
              </span>
            </nav>
          ) : (
            <>
              <strong className="text-[13px] font-extrabold text-[var(--ink)] block truncate leading-tight">
                {store?.name || 'سَدِيم للشركاء'}
              </strong>
              <small className="text-[11px] text-[var(--muted)] block truncate leading-tight">
                لوحة التاجر
              </small>
            </>
          )}
        </div>
      </div>

      <Link
        href="/merchant/dashboard"
        className="w-8 h-8 rounded-[8px] bg-[var(--primary)] text-[var(--palette-on-primary)] flex items-center justify-center font-black text-sm shrink-0 no-underline"
        aria-label="سَدِيم — الرئيسية"
      >
        س
      </Link>
    </header>
  );
}

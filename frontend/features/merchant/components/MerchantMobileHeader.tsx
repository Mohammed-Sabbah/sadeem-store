'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { productListHref } from '../utils/productReturn';
import { Menu } from 'lucide-react';
import { useMerchantContext } from '../context/MerchantContext';
import NotificationBell from '@/features/notifications/components/NotificationBell';

function getEditorLabel(pathname: string | null) {
  if (pathname === '/merchant/products/new') return 'إضافة منتج';
  if (pathname?.startsWith('/merchant/products/') && pathname !== '/merchant/products') return 'تعديل منتج';
  return null;
}

const breadcrumbBase =
  'flex min-w-0 items-center gap-[7px] text-xs font-bold min-[1100px]:text-[0.85rem]';

function ProductBreadcrumb({ label, className }: { label: string; className: string }) {
  const href = productListHref(useSearchParams().get('returnQuery'));
  return <nav className={`${breadcrumbBase} ${className}`} aria-label="مسار الصفحة">
    <Link href={href} className="inline-flex min-h-11 min-w-11 items-center gap-1 text-brand-primary underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-2 focus-visible:outline-brand-primary">
      <span>المنتجات والمخزون</span>
    </Link>
    <span className="truncate text-brand-muted" aria-hidden="true">‹</span>
    <span className="truncate" aria-current="page">{label}</span>
  </nav>;
}

export default function MerchantMobileHeader() {
  const pathname = usePathname();
  const { store, isDrawerOpen, setIsDrawerOpen, drawerTriggerRef } = useMerchantContext();
  const editorLabel = getEditorLabel(pathname);

  const breadcrumb = (className: string) => editorLabel && (
    <Suspense fallback={<span className="min-h-11" />}><ProductBreadcrumb label={editorLabel} className={className} /></Suspense>
  );

  return (
    <header className="sticky top-0 z-30 flex min-h-[60px] items-center justify-between gap-[10px] border-b border-brand-border bg-brand-surface px-3 py-[6px] min-[700px]:px-6 min-[1100px]:static min-[1100px]:col-span-full min-[1100px]:row-start-1 min-[1100px]:grid min-[1100px]:min-h-[60px] min-[1100px]:grid-cols-[224px_minmax(0,1fr)] min-[1100px]:p-0">
      <div className="flex min-w-0 items-center gap-[10px] min-[1100px]:hidden">
        <button
          ref={drawerTriggerRef}
          type="button"
          onClick={() => setIsDrawerOpen(true)}
          className="inline-grid h-11 w-11 flex-none cursor-pointer place-items-center rounded-[8px] border border-brand-border bg-brand-bg p-0 text-brand-dark hover:bg-brand-primary-soft"
          aria-label="فتح قائمة التاجر"
          aria-haspopup="dialog"
          aria-controls="merchant-nav-drawer"
          aria-expanded={isDrawerOpen}
        ><Menu aria-hidden="true" /></button>

        {editorLabel ? breadcrumb('flex-1') : (
          <div className="flex min-w-0 flex-col items-start gap-0.5">
            <strong className="max-w-[min(58vw,280px)] truncate text-sm">{store?.name || 'سَدِيم للشركاء'}</strong>
            <small className="text-[0.7rem] text-brand-muted">لوحة التاجر</small>
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 min-[1100px]:hidden">
        <NotificationBell pollUnread={false} align="end" />
        <Image className="h-9 w-9 object-contain" src="/images/sadeem-mark.svg" width={36} height={36} alt="سَدِيم" priority />
      </div>
      <Image className="hidden h-11 w-[132px] object-contain min-[1100px]:ms-5 min-[1100px]:me-auto min-[1100px]:block" src="/images/logo/beside-light.png" width={132} height={44} alt="سَدِيم" priority />

      <div className="hidden items-center gap-4 min-[1100px]:flex min-[1100px]:justify-between min-[1100px]:px-7">
        {editorLabel ? breadcrumb('') : <span className="text-[0.9rem] font-bold">لوحة التاجر</span>}
        <NotificationBell pollUnread={true} align="end" />
      </div>
    </header>
  );
}

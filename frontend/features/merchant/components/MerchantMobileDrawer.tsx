'use client';

import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { useMerchantContext } from '../context/MerchantContext';
import MerchantSidebar from './MerchantSidebar';

export default function MerchantMobileDrawer() {
  const { isDrawerOpen, setIsDrawerOpen, drawerTriggerRef } = useMerchantContext();
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isDrawerOpen && !dialog.open) dialog.showModal();
    if (!isDrawerOpen && dialog.open) dialog.close();
  }, [isDrawerOpen]);

  const close = () => {
    const dialog = dialogRef.current;
    if (dialog?.open) dialog.close();
    setIsDrawerOpen(false);
    requestAnimationFrame(() => drawerTriggerRef.current?.focus({ preventScroll: true }));
  };

  return (
    <dialog
      ref={dialogRef}
      id="merchant-nav-drawer"
      className={`fixed inset-y-0 start-0 end-auto m-0 h-dvh max-h-none w-[min(288px,calc(100%_-_32px))] border-y-0 border-s-0 border-e border-brand-border bg-brand-surface px-[14px] pb-[max(16px,env(safe-area-inset-bottom))] pt-[max(10px,env(safe-area-inset-top))] text-brand-dark shadow-[0_12px_36px_color-mix(in_srgb,var(--brand-dark)_16%,transparent)] overscroll-contain [&::backdrop]:bg-brand-dark/[0.38] min-[1100px]:hidden ${
        isDrawerOpen ? 'max-[1099px]:grid grid-rows-[auto_minmax(0,1fr)] gap-3' : ''
      }`}
      aria-labelledby="merchant-nav-title"
      onClose={() => setIsDrawerOpen(false)}
      onClick={(event) => { if (event.target === event.currentTarget) close(); }}
    >
      <header className="flex min-h-12 items-center justify-between gap-2 [&>strong]:text-[0.95rem]">
        <strong id="merchant-nav-title">قائمة التاجر</strong>
        <button
          type="button"
          className="inline-grid h-11 w-11 flex-none cursor-pointer place-items-center rounded-[8px] border border-brand-border bg-brand-bg p-0 text-brand-dark hover:bg-brand-primary-soft"
          onClick={close}
          aria-label="إغلاق القائمة"
        >
          <X aria-hidden="true" />
        </button>
      </header>
      <MerchantSidebar onNavigate={close} />
    </dialog>
  );
}

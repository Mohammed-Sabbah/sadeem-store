'use client';

import React, { useEffect, useRef } from 'react';
import { useMerchantContext } from '../context/MerchantContext';
import MerchantSidebar from './MerchantSidebar';

export default function MerchantMobileDrawer() {
  const { isDrawerOpen, setIsDrawerOpen, drawerTriggerRef } = useMerchantContext();
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isDrawerOpen) {
      document.body.style.overflow = '';
      return;
    }

    document.body.style.overflow = 'hidden';

    const closeBtn = panelRef.current?.querySelector<HTMLElement>('button, a');
    closeBtn?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsDrawerOpen(false);
        drawerTriggerRef.current?.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isDrawerOpen, setIsDrawerOpen, drawerTriggerRef]);

  const handleClose = () => {
    setIsDrawerOpen(false);
    requestAnimationFrame(() => {
      drawerTriggerRef.current?.focus();
    });
  };

  if (!isDrawerOpen) return null;

  return (
    <div
      id="merchant-nav-drawer"
      className="min-[1100px]:hidden fixed inset-0 z-50 font-almarai"
      role="dialog"
      aria-modal="true"
      aria-label="قائمة لوحة التاجر"
    >
      <div
        className="fixed inset-0 bg-black/40 backdrop-blur-xs transition-opacity duration-200 cursor-pointer"
        onClick={handleClose}
        aria-hidden="true"
      />

      <div
        ref={panelRef}
        className="fixed top-0 right-0 bottom-0 w-[85%] max-w-[300px] bg-[var(--surface)] h-full z-10 flex flex-col border-l border-[var(--border)] shadow-2xl"
      >
        <MerchantSidebar onCloseDrawer={handleClose} isMobileDrawer={true} />
      </div>
    </div>
  );
}

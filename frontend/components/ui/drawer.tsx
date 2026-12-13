'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { IconX } from '@/components/ui/icons';

let activeDrawerLocks = 0;
let previousBodyOverflow = '';

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg' | 'xl', string> = {
  sm: 'md:max-w-md',
  md: 'md:max-w-lg',
  lg: 'md:max-w-xl',
  xl: 'md:max-w-2xl',
};

export interface DrawerProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  description?: string;
  footer?: React.ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  dismissOnBackdrop?: boolean;
  showCloseButton?: boolean;
  containFocus?: boolean;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}

/**
 * Adaptive bottom sheet on mobile viewports and centered modal dialog on desktop.
 * Backed directly by CSS design tokens in tokens.css.
 */
export function Drawer({
  isOpen,
  onClose,
  title,
  description,
  footer,
  size = 'lg',
  dismissOnBackdrop = true,
  showCloseButton = true,
  containFocus = false,
  children,
  className,
  bodyClassName,
}: DrawerProps) {
  const [startY, setStartY] = useState<number | null>(null);
  const [currentY, setCurrentY] = useState<number>(0);
  const onCloseRef = useRef(onClose);
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!isOpen || !containFocus || !dialog) return;

    const opener = document.activeElement;
    dialog.focus();

    function keepFocusInside(event: KeyboardEvent) {
      if (event.key !== 'Tab' || !dialog) return;

      const controls = Array.from(dialog.querySelectorAll<HTMLElement>(
        'a[href], button, input, select, textarea, [tabindex]',
      )).filter(element => element.tabIndex >= 0 && !element.matches(':disabled') && element.getClientRects().length > 0);
      const first = controls[0];
      const last = controls.at(-1);
      const active = document.activeElement;
      if (!first || !last) {
        event.preventDefault();
        dialog.focus();
      } else if (active === dialog || !dialog.contains(active) || active === (event.shiftKey ? first : last)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    }

    document.addEventListener('keydown', keepFocusInside);
    return () => {
      document.removeEventListener('keydown', keepFocusInside);
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, [containFocus, isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    if (activeDrawerLocks === 0) {
      previousBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    activeDrawerLocks += 1;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseRef.current();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      activeDrawerLocks = Math.max(0, activeDrawerLocks - 1);
      if (activeDrawerLocks === 0) {
        document.body.style.overflow = previousBodyOverflow;
      }
    };
  }, [isOpen]);

  const handleTouchStart = (e: React.TouchEvent) => {
    setStartY(e.touches[0].clientY);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (startY === null) return;
    const diff = e.touches[0].clientY - startY;
    if (diff > 0) {
      setCurrentY(diff);
    }
  };

  const handleTouchEnd = () => {
    if (currentY > 100) {
      setStartY(null);
      setCurrentY(0);
      onCloseRef.current();
      return;
    }
    setStartY(null);
    setCurrentY(0);
  };

  if (!isOpen) return null;

  const dragBackdropOpacity = currentY > 0 ? Math.max(0.25, 1 - currentY / 320) : 1;

  return (
    <div
      className="fixed inset-0 z-[var(--z-modal)] flex items-end md:items-center md:justify-center md:p-4 animate-in fade-in duration-200 outline-none"
      ref={dialogRef}
      tabIndex={containFocus ? -1 : undefined}
      role="dialog"
      aria-modal="true"
      aria-labelledby={title ? titleId : undefined}
      aria-describedby={description ? descriptionId : undefined}
      aria-label={!title ? 'نافذة تفصيلية' : undefined}
    >
      {/* Tokenized Backdrop */}
      <div
        style={{ opacity: dragBackdropOpacity }}
        className="fixed inset-0 bg-[var(--sd-backdrop)] backdrop-blur-xs transition-opacity"
        onClick={dismissOnBackdrop ? () => onCloseRef.current() : undefined}
        aria-hidden="true"
      />

      {/* Responsive Surface Sheet */}
      <div
        style={{
          transform: currentY > 0 ? `translateY(${currentY}px)` : undefined,
          transition:
            startY === null ? 'transform 0.25s cubic-bezier(0.22, 1, 0.36, 1)' : 'none',
        }}
        className={cn(
          'relative z-10 w-full bg-[var(--brand-surface)] rounded-t-[var(--radius-sheet)] md:rounded-[var(--radius-lg)] border border-[var(--brand-border)] shadow-[var(--shadow-sheet)] flex flex-col max-h-[88dvh] md:max-h-[85vh] font-almarai overflow-hidden text-right',
          SIZE_CLASSES[size],
          className
        )}
      >
        {/* Mobile Drag-to-Dismiss Handle + Swipeable Header */}
        <div
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={handleTouchEnd}
        >
          <div className="pt-2.5 pb-1 flex justify-center md:hidden cursor-grab active:cursor-grabbing select-none">
            <div className="w-11 h-1.5 rounded-full bg-[var(--brand-border)]" aria-hidden="true" />
          </div>

          <div className="flex items-start justify-between gap-3 px-5 py-3.5 border-b border-[var(--brand-border-subtle)]">
            <div className="min-w-0 flex-1">
              {title && (
                <h3
                  id={titleId}
                  className="text-sm sm:text-base font-extrabold text-[var(--brand-dark)] leading-snug m-0"
                >
                  {title}
                </h3>
              )}
              {description && (
                <p
                  id={descriptionId}
                  className="text-xs text-[var(--brand-muted)] mt-1 leading-relaxed m-0"
                >
                  {description}
                </p>
              )}
            </div>

            {showCloseButton && <button
              type="button"
              onClick={() => onCloseRef.current()}
              className="min-w-[44px] min-h-[44px] md:min-w-0 md:min-h-0 md:w-9 md:h-9 -m-1.5 md:m-0 rounded-full flex items-center justify-center text-[var(--brand-muted)] hover:text-[var(--brand-dark)] hover:bg-[var(--brand-surface-alt)] transition-colors cursor-pointer shrink-0 border-0 bg-transparent"
              aria-label="إغلاق"
            >
              <IconX size={18} />
            </button>}
          </div>
        </div>

        {/* Scrollable Content */}
        <div
          className={cn(
            'p-5 overflow-y-auto overscroll-contain flex-1 text-sm text-[var(--brand-dark)] leading-relaxed',
            !footer && 'pb-[calc(1.25rem+env(safe-area-inset-bottom))] md:pb-5',
            bodyClassName
          )}
        >
          {children}
        </div>

        {/* Optional Sticky Footer Slot */}
        {footer && (
          <div className="px-5 py-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom))] md:pb-3.5 border-t border-[var(--brand-border-subtle)] bg-[var(--brand-surface)] shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

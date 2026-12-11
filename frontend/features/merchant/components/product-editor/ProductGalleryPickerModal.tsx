'use client';

import React, { useEffect, useRef } from 'react';
import { Drawer } from '@/components/ui/drawer';
import { Button } from '@/components/ui/button';

interface ProductGalleryPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  images: string[];
  currentImage?: string;
  onSelectImage: (imgUrl: string) => void;
  onClearImage: () => void;
}

export function ProductGalleryPickerModal({
  isOpen,
  onClose,
  images,
  currentImage,
  onSelectImage,
  onClearImage,
}: ProductGalleryPickerModalProps) {
  const contentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dialog = contentRef.current?.closest<HTMLElement>('[role="dialog"]');
    const buttons = () => Array.from(dialog?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') || []);
    (contentRef.current?.querySelector<HTMLButtonElement>('button') || buttons()[0])?.focus();

    const trapFocus = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;
      const focusable = buttons();
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || !dialog?.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !dialog?.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', trapFocus);
    return () => {
      document.removeEventListener('keydown', trapFocus);
      if (trigger?.isConnected) trigger.focus();
    };
  }, [isOpen]);

  return (
    <Drawer isOpen={isOpen} onClose={onClose} title="اختر صورة لهذا الصنف من المعرض" size="sm" className="[&_button]:min-h-11 [&_button]:min-w-11" footer={
      <div className="flex items-center justify-between gap-2">
        {currentImage ? <Button type="button" variant="danger" onClick={() => { onClearImage(); onClose(); }}>إلغاء تخصيص الصورة</Button> : <span />}
        <Button type="button" variant="outline" onClick={onClose}>إغلاق</Button>
      </div>
    }>
        <div ref={contentRef} className="space-y-3">
          {images.length === 0 ? (
            <div className="p-4 rounded-xl bg-brand-canvas text-center text-xs text-brand-muted font-bold">
              لا توجد صور مرفوعة في المعرض بعد. أضف صوراً أولاً في قسم صور المنتج.
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2.5 max-h-60 overflow-y-auto p-1">
              {images.map((imgUrl, i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={`اختيار الصورة ${new Intl.NumberFormat('ar').format(i + 1)}${currentImage === imgUrl ? '، المختارة حالياً' : ''}`}
                  aria-pressed={currentImage === imgUrl}
                  onClick={() => {
                    onSelectImage(imgUrl);
                    onClose();
                  }}
                  className={`relative aspect-square rounded-xl overflow-hidden border-2 cursor-pointer transition-all hover:scale-102 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary ${
                    currentImage === imgUrl
                      ? 'border-brand-primary ring-2 ring-brand-primary/30'
                      : 'border-brand-border hover:border-brand-primary/60'
                  }`}
                >
                  <img src={imgUrl} alt="" className="w-full h-full object-cover" />
                  {currentImage === imgUrl && (
                    <span className="absolute top-1 right-1 bg-brand-primary text-white text-[9px] font-black px-1 rounded-sm">
                      ✓
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
    </Drawer>
  );
}

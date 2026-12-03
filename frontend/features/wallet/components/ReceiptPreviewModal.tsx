'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { IconMinus, IconPlus, IconX } from '@/components/ui/icons';
import { formatFileSize } from '../utils/imageCompression';

interface ReceiptPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  imageUrl: string;
  originalSize?: number;
  compressedSize?: number;
  savedPercentage?: number;
  title?: string;
}

function ReceiptPreviewContent({
  onClose,
  imageUrl,
  originalSize,
  compressedSize,
  savedPercentage,
  title,
}: Omit<ReceiptPreviewModalProps, 'isOpen'>) {
  const [zoomLevel, setZoomLevel] = useState<number>(1);
  const onCloseRef = useRef(onClose);
  const titleId = useId();

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopImmediatePropagation();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, []);

  const handleZoomIn = () => setZoomLevel((prev) => Math.min(prev + 0.5, 3));
  const handleZoomOut = () => setZoomLevel((prev) => Math.max(prev - 0.5, 1));
  const handleResetZoom = () => setZoomLevel(1);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-[calc(var(--z-modal)+10)] flex items-center justify-center p-3 sm:p-5 pb-[calc(0.75rem+env(safe-area-inset-bottom))] bg-[var(--sd-backdrop)] backdrop-blur-sm animate-in fade-in duration-200 font-almarai text-right"
      onClick={() => onCloseRef.current()}
    >
      <div
        className="bg-[var(--brand-surface)] rounded-[var(--radius-lg)] border border-[var(--brand-border)] shadow-[var(--shadow-sheet)] max-w-2xl w-full max-h-[92dvh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-2 p-3.5 sm:p-4 border-b border-[var(--brand-border-subtle)] bg-[var(--brand-surface)] flex-wrap">
          <div className="space-y-1 min-w-0 flex-1">
            <h3 id={titleId} className="text-sm font-black text-[var(--brand-dark)] m-0 truncate">
              {title}
            </h3>
            {originalSize !== undefined && compressedSize !== undefined && (
              <div className="flex items-center flex-wrap gap-2 text-[11px] text-[var(--brand-muted)] tabular-nums">
                <span>
                  الحجم قبل: <strong className="text-[var(--brand-dark)]">{formatFileSize(originalSize)}</strong>
                </span>
                <span>←</span>
                <span>
                  بعد الضغط: <strong className="text-[var(--brand-trust)]">{formatFileSize(compressedSize)}</strong>
                </span>
                {savedPercentage !== undefined && savedPercentage > 0 && (
                  <Badge variant="trust" size="sm">
                    وفر {savedPercentage}%
                  </Badge>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Touch-Friendly Zoom Controls */}
            <div className="flex items-center rounded-[var(--radius-btn)] border border-[var(--brand-border)] bg-[var(--brand-bg)] p-0.5 shadow-[var(--shadow-subtle)]">
              <button
                type="button"
                onClick={handleZoomOut}
                disabled={zoomLevel <= 1}
                aria-label="تصغير الصورة"
                title="تصغير"
                className="min-w-[40px] min-h-[40px] sm:min-w-[34px] sm:min-h-[34px] flex items-center justify-center rounded-[var(--radius-chip)] text-[var(--brand-muted)] hover:text-[var(--brand-dark)] hover:bg-[var(--brand-surface)] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer bg-transparent border-0"
              >
                <IconMinus size={15} />
              </button>
              <button
                type="button"
                onClick={handleResetZoom}
                aria-label="إعادة ضبط التكبير"
                title="إعادة ضبط"
                className="min-h-[40px] sm:min-h-[34px] px-2 text-[11px] font-black text-[var(--brand-dark)] hover:text-[var(--brand-primary)] tabular-nums cursor-pointer bg-transparent border-0"
              >
                {Math.round(zoomLevel * 100)}%
              </button>
              <button
                type="button"
                onClick={handleZoomIn}
                disabled={zoomLevel >= 3}
                aria-label="تكبير الصورة"
                title="تكبير"
                className="min-w-[40px] min-h-[40px] sm:min-w-[34px] sm:min-h-[34px] flex items-center justify-center rounded-[var(--radius-chip)] text-[var(--brand-muted)] hover:text-[var(--brand-dark)] hover:bg-[var(--brand-surface)] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer bg-transparent border-0"
              >
                <IconPlus size={15} />
              </button>
            </div>

            <button
              type="button"
              onClick={() => onCloseRef.current()}
              aria-label="إغلاق المعاينة"
              title="إغلاق"
              className="min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] rounded-[var(--radius-btn)] border border-[var(--brand-border)] bg-[var(--brand-surface)] text-[var(--brand-muted)] hover:text-[var(--brand-dark)] hover:bg-[var(--brand-surface-alt)] flex items-center justify-center transition-colors cursor-pointer"
            >
              <IconX size={18} />
            </button>
          </div>
        </div>

        {/* Modal Body / Image Viewport */}
        <div className="relative flex-1 overflow-auto p-4 flex items-center justify-center bg-[var(--brand-bg)] min-h-[280px] max-h-[68vh]">
          <div
            className="transition-transform duration-200 ease-out origin-center"
            style={{ transform: `scale(${zoomLevel})` }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={imageUrl}
              alt="إشعار التحويل المالي"
              className="max-w-full max-h-[64vh] object-contain rounded-[var(--radius-md)] shadow-[var(--shadow-card)] border border-[var(--brand-border)]"
              loading="lazy"
            />
          </div>
        </div>

        {/* Modal Footer Note */}
        <div className="p-3 border-t border-[var(--brand-border-subtle)] bg-[var(--brand-surface)] text-center">
          <p className="text-[11px] text-[var(--brand-muted)] m-0 leading-relaxed">
            تأكد من وضوح رقم المعاملة المرجعي وقيمة المبلغ المالي وتاريخ التحويل قبل إرسال الطلب لضمان الاعتماد الفوري.
          </p>
        </div>
      </div>
    </div>
  );
}

export const ReceiptPreviewModal: React.FC<ReceiptPreviewModalProps> = ({
  isOpen,
  imageUrl,
  title = 'معاينة إشعار التحويل المالي',
  ...props
}) => {
  if (!isOpen || !imageUrl) return null;

  return <ReceiptPreviewContent key={imageUrl} imageUrl={imageUrl} title={title} {...props} />;
};

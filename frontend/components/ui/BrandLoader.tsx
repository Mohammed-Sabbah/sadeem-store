import React from 'react';
import { SITE_BRAND } from '@/config/siteConfig';

interface BrandLoaderProps {
  label?: string;
  fullScreen?: boolean;
  className?: string;
}

export function BrandLoader({
  label,
  fullScreen = false,
  className = '',
}: BrandLoaderProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label || 'جارٍ التحميل'}
      className={`flex flex-col items-center justify-center gap-4 px-4 ${
        fullScreen ? 'min-h-[75vh]' : 'min-h-[42vh] py-16'
      } ${className}`}
    >
      <div className="relative flex items-center justify-center">
        <span
          aria-hidden="true"
          className="absolute -inset-2.5 rounded-3xl bg-[var(--brand-primary)]/10 sadeem-soft-pulse"
        />
        <div className="relative w-14 h-14 rounded-2xl bg-white border border-[var(--brand-primary-border)] shadow-[var(--shadow-subtle)] flex items-center justify-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/logo/mark-light.png"
            alt={SITE_BRAND.name}
            width={34}
            height={34}
            className="w-8 h-8 object-contain"
          />
        </div>
      </div>

      <div className="w-32 h-1 rounded-full bg-[var(--brand-primary-soft)] overflow-hidden" aria-hidden="true">
        <div className="h-full w-1/2 rounded-full bg-[var(--brand-primary)] sadeem-bar-slide" />
      </div>

      {label && (
        <span className="text-xs font-bold text-[var(--brand-muted)]">
          {label}
        </span>
      )}
    </div>
  );
}

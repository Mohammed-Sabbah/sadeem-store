import React from 'react';
import Link from 'next/link';
import { IconChevronLeft } from '@/components/ui/icons';

interface SectionHeaderProps {
  id: string;
  title: string;
  subtitle?: string;
  href?: string;
  linkLabel?: string;
  accentClass?: string;
  icon?: React.ReactNode;
}

export function SectionHeader({
  id,
  title,
  subtitle,
  href,
  linkLabel = 'عرض الكل',
  accentClass = 'bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] border-[var(--brand-primary-border)]',
  icon,
}: SectionHeaderProps) {
  return (
    <div className="flex items-center justify-between gap-3 pb-3.5 mb-4 border-b border-[var(--brand-border)]/75">
      <div className="flex items-center gap-2.5 min-w-0">
        {icon ? (
          <span
            className={`w-9 h-9 rounded-[12px] border flex items-center justify-center shrink-0 ${accentClass}`}
            aria-hidden="true"
          >
            {icon}
          </span>
        ) : (
          <span
            className="w-1.5 h-7 rounded-full [background:var(--sd-wave-gradient)] shrink-0"
            aria-hidden="true"
          />
        )}
        <div className="min-w-0">
          <h2
            id={id}
            className="font-alexandria text-[17px] min-[801px]:text-[20px] font-extrabold text-[var(--brand-dark)] leading-[1.35] m-0 truncate"
          >
            {title}
          </h2>
          {subtitle && (
            <p className="text-[11.5px] sm:text-xs text-[var(--brand-muted)] mt-0.5 m-0 truncate">
              {subtitle}
            </p>
          )}
        </div>
      </div>

      {href && (
        <Link
          href={href}
          className="inline-flex items-center gap-1 min-h-[36px] px-3.5 rounded-full bg-white hover:bg-[var(--brand-primary)] border border-[var(--brand-border)] hover:border-[var(--brand-primary)] text-[12px] font-extrabold text-[var(--brand-dark)] hover:text-white shadow-[var(--shadow-subtle)] whitespace-nowrap no-underline transition-colors shrink-0"
        >
          <span>{linkLabel}</span>
          <IconChevronLeft size={14} aria-hidden="true" />
        </Link>
      )}
    </div>
  );
}

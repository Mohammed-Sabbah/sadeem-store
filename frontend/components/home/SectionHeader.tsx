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
  tone?: 'light' | 'dark';
}

export function SectionHeader({
  id,
  title,
  href,
  linkLabel = 'عرض الكل',
  tone = 'light',
}: SectionHeaderProps) {
  const isDark = tone === 'dark';

  return (
    <div className="flex items-center justify-between gap-3 mb-3.5">
      <h2
        id={id}
        className={`text-[16.5px] min-[801px]:text-[21px] font-bold leading-[1.35] tracking-[-0.02em] m-0 truncate ${
          isDark ? 'text-white' : 'text-[#151731]'
        }`}
      >
        {title}
      </h2>

      {href && (
        <Link
          href={href}
          className={`inline-flex items-center gap-1 text-[11.5px] min-[801px]:text-[13px] font-semibold whitespace-nowrap no-underline transition-opacity hover:opacity-80 shrink-0 ${
            isDark ? 'text-[#FFDF86]' : 'text-[var(--brand-primary)]'
          }`}
        >
          <span>{linkLabel}</span>
          <IconChevronLeft size={14} aria-hidden="true" />
        </Link>
      )}
    </div>
  );
}

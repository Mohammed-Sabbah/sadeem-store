import React from 'react';
import Link from 'next/link';
import { IconChevronLeft } from '@/components/ui/icons';

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

interface BreadcrumbsProps {
  items: BreadcrumbItem[];
  className?: string;
  tone?: 'light' | 'dark';
}

export function Breadcrumbs({ items, className = '', tone = 'light' }: BreadcrumbsProps) {
  const isDark = tone === 'dark';
  return (
    <nav
      aria-label="مسار التنقل"
      className={`flex w-full max-w-full min-w-0 items-center py-1 text-[13px] sm:text-sm overflow-x-auto whitespace-nowrap no-scrollbar ${
        isDark ? 'text-[#DCE3FA]' : 'text-[var(--brand-muted)]'
      } ${className}`}
    >
      <ol className="flex items-center gap-2 sm:gap-2.5 m-0 p-0 list-none">
        {items.map((item, idx) => {
          const isLast = idx === items.length - 1;
          return (
            <li key={`${item.label}-${idx}`} className="flex items-center gap-2 sm:gap-2.5 min-w-0">
              {idx > 0 && (
                <IconChevronLeft
                  size={14}
                  className={isDark ? 'text-[#A8B2D8] shrink-0' : 'text-[var(--brand-muted)]/75 shrink-0'}
                  aria-hidden="true"
                />
              )}
              {item.href && !isLast ? (
                <Link
                  href={item.href}
                  className={`px-1 py-0.5 rounded font-bold transition-colors no-underline ${
                    isDark
                      ? 'text-[#DCE3FA] hover:text-white'
                      : 'text-[var(--brand-muted)] hover:text-[var(--brand-primary-hover)]'
                  }`}
                >
                  {item.label}
                </Link>
              ) : (
                <span
                  aria-current={isLast ? 'page' : undefined}
                  className={`px-1 py-0.5 truncate max-w-[240px] sm:max-w-[380px] font-bold ${
                    isLast
                      ? isDark
                        ? 'text-white'
                        : 'text-[var(--brand-dark)]'
                      : isDark
                      ? 'text-[#DCE3FA]'
                      : 'text-[var(--brand-muted)]'
                  }`}
                >
                  {item.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { MOBILE_BOTTOM_NAV_ITEMS, type MobileNavIconKey } from '@/config/siteConfig';
import {
  IconGrid,
  IconHeart,
  IconHome,
  IconReceipt,
  IconUser,
} from '@/components/ui/icons';

function renderTabIcon(icon: MobileNavIconKey, isActive: boolean) {
  switch (icon) {
    case 'home':
      return <IconHome size={20} filled={isActive} aria-hidden="true" />;
    case 'explore':
      return <IconGrid size={20} aria-hidden="true" />;
    case 'wishlist':
      return <IconHeart size={20} filled={isActive} aria-hidden="true" />;
    case 'orders':
      return <IconReceipt size={20} aria-hidden="true" />;
    case 'account':
      return <IconUser size={20} aria-hidden="true" />;
  }
}

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav
      className="min-[801px]:hidden fixed bottom-0 inset-x-0 z-[var(--z-bottom-nav)] bg-[var(--brand-surface)]/95 backdrop-blur-md border-t border-[var(--brand-border)] px-1 pt-1 pb-[calc(4px+env(safe-area-inset-bottom))] shadow-[0_-2px_12px_rgba(23,23,42,0.06)]"
      aria-label="تنقل الجوال"
    >
      <div className="max-w-lg mx-auto grid grid-cols-5">
        {MOBILE_BOTTOM_NAV_ITEMS.map((item) => {
          const isActive = item.matchPrefix
            ? Boolean(pathname?.startsWith(item.href))
            : pathname === item.href;

          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center min-w-0 min-h-[54px] gap-0.5 py-0.5 text-[10.5px] min-[375px]:text-[11px] whitespace-nowrap transition-colors no-underline select-none ${
                isActive
                  ? 'text-[var(--brand-primary-hover)] font-extrabold'
                  : 'text-[var(--brand-muted)] hover:text-[var(--brand-primary-hover)] font-medium'
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 w-7 h-0.5 rounded-full bg-[var(--brand-primary)]"
                />
              )}
              <span
                className={`inline-flex items-center justify-center px-2.5 py-1 rounded-[var(--radius-field)] transition-colors ${
                  isActive ? 'bg-[var(--brand-primary-soft)]' : ''
                }`}
              >
                {renderTabIcon(item.icon, isActive)}
              </span>
              <span className="leading-tight">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

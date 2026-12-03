'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { useActiveOrdersCountQuery } from '@/features/orders/hooks/useActiveOrdersIndicator';
import { MOBILE_BOTTOM_NAV_ITEMS, type MobileNavIconKey } from '@/config/siteConfig';
import {
  IconGrid,
  IconHeart,
  IconHome,
  IconReceipt,
  IconUser,
} from '@/components/ui/icons';

function renderTabIcon(icon: MobileNavIconKey, isActive: boolean, elevated?: boolean) {
  const iconSize = elevated ? 21 : 20;
  switch (icon) {
    case 'home':
      return <IconHome size={iconSize} filled={isActive} aria-hidden="true" />;
    case 'explore':
      return <IconGrid size={iconSize} aria-hidden="true" />;
    case 'orders':
      return <IconReceipt size={iconSize} aria-hidden="true" />;
    case 'wishlist':
      return <IconHeart size={iconSize} filled={isActive} aria-hidden="true" />;
    case 'account':
      return <IconUser size={iconSize} aria-hidden="true" />;
  }
}

export function BottomNav() {
  const pathname = usePathname();
  const { isAuthenticated } = useAuth();
  const { data: activeOrdersCount = 0 } = useActiveOrdersCountQuery({
    enabled: Boolean(isAuthenticated),
  });

  return (
    <nav
      className="min-[801px]:hidden fixed bottom-0 inset-x-0 z-[var(--z-bottom-nav)] bg-[var(--brand-surface)]/95 backdrop-blur-xl border-t border-[var(--brand-border)]/80 px-1.5 pt-1 pb-[calc(6px+env(safe-area-inset-bottom))] shadow-[0_-6px_24px_rgba(23,23,42,0.08)]"
      aria-label="تنقل الجوال"
    >
      <div className="max-w-lg mx-auto grid grid-cols-5 items-end">
        {MOBILE_BOTTOM_NAV_ITEMS.map((item) => {
          const isActive = item.matchPrefix
            ? Boolean(pathname?.startsWith(item.href))
            : pathname === item.href;

          if (item.elevated) {
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? 'page' : undefined}
                aria-label={
                  activeOrdersCount > 0
                    ? `${item.label} (${activeOrdersCount} طلب نشط)`
                    : item.label
                }
                className={`relative flex flex-col items-center justify-end min-w-0 min-h-[54px] pb-0.5 text-[11px] whitespace-nowrap transition-all no-underline select-none active:scale-95 ${
                  isActive
                    ? 'text-[var(--brand-primary-hover)] font-extrabold'
                    : 'text-[var(--brand-dark)] font-bold'
                }`}
              >
                <span
                  className={`relative -mt-5 mb-0.5 inline-flex items-center justify-center w-12 h-12 rounded-full text-white ring-4 ring-[var(--brand-surface)] shadow-[var(--shadow-cta)] transition-all duration-200 ${
                    isActive
                      ? 'bg-[var(--brand-primary-hover)] scale-105'
                      : 'bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)]'
                  }`}
                >
                  {renderTabIcon(item.icon, isActive, true)}
                  {activeOrdersCount > 0 && (
                    <span aria-hidden="true" className="absolute -top-0.5 -start-0.5 flex items-center justify-center">
                      <span className="animate-ping absolute inline-flex h-4 w-4 rounded-full bg-[var(--brand-trust)] opacity-75" />
                      <span className="relative inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--brand-trust)] text-white text-[10px] leading-none font-black ring-2 ring-[var(--brand-surface)] tabular-nums">
                        {activeOrdersCount > 9 ? '9+' : activeOrdersCount}
                      </span>
                    </span>
                  )}
                </span>
                <span className="leading-tight">{item.label}</span>
              </Link>
            );
          }

          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive ? 'page' : undefined}
              className={`flex flex-col items-center justify-end min-w-0 min-h-[54px] gap-0.5 pb-0.5 text-[11px] whitespace-nowrap transition-all no-underline select-none active:scale-95 ${
                isActive
                  ? 'text-[var(--brand-primary-hover)] font-extrabold'
                  : 'text-[var(--brand-muted)] hover:text-[var(--brand-dark)] font-medium'
              }`}
            >
              <span
                className={`inline-flex items-center justify-center w-11 h-7 rounded-full transition-all duration-200 ${
                  isActive
                    ? 'bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] scale-105'
                    : 'bg-transparent'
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

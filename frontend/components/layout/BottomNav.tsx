'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { useWishlist } from '@/context/WishlistContext';
import { useActiveOrdersCountQuery } from '@/features/orders/hooks/useActiveOrdersIndicator';
import { MOBILE_BOTTOM_NAV_ITEMS, type MobileNavIconKey } from '@/config/siteConfig';
import {
  IconHeart,
  IconHome,
  IconReceipt,
  IconShoppingBag,
  IconUser,
} from '@/components/ui/icons';

function renderTabIcon(icon: MobileNavIconKey, isActive: boolean, elevated?: boolean) {
  const iconSize = elevated ? 22 : 19;
  switch (icon) {
    case 'home':
      return <IconHome size={iconSize} filled={isActive} aria-hidden="true" />;
    case 'explore':
      return <IconShoppingBag size={iconSize} aria-hidden="true" />;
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
  const { totalWished } = useWishlist();
  const { data: activeOrdersCount = 0 } = useActiveOrdersCountQuery({
    enabled: Boolean(isAuthenticated),
  });

  return (
    <nav
      className="min-[801px]:hidden fixed bottom-0 inset-x-0 z-[var(--z-bottom-nav)] bg-white/95 backdrop-blur-xl border-t border-[var(--brand-border)] rounded-t-[22px] px-2 pt-1.5 pb-[calc(8px+env(safe-area-inset-bottom))] shadow-[0_-10px_30px_rgba(13,18,48,0.10)]"
      aria-label="تنقل الجوال"
    >
      {/* Subtle Sadeem Logo Wave Hairline Accent */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 inset-x-8 h-[2px] rounded-full opacity-75 [background:var(--sd-wave-gradient)]"
      />

      <div className="max-w-lg mx-auto grid grid-cols-5 items-end">
        {MOBILE_BOTTOM_NAV_ITEMS.map((item) => {
          const isActive = item.matchPrefix
            ? Boolean(pathname?.startsWith(item.href))
            : pathname === item.href;
          const showOrdersDot = item.icon === 'orders' && activeOrdersCount > 0;
          const showWishlistBadge = item.icon === 'wishlist' && totalWished > 0;

          if (item.elevated) {
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? 'page' : undefined}
                aria-label={item.label}
                className={`relative flex flex-col items-center justify-end min-w-0 min-h-[54px] pb-0.5 text-[11px] whitespace-nowrap transition-all no-underline select-none active:scale-95 ${
                  isActive
                    ? 'text-[#0D1230] font-extrabold'
                    : 'text-[var(--brand-dark)] font-bold'
                }`}
              >
                <span
                  className={`relative -mt-5 mb-0.5 inline-flex items-center justify-center w-[50px] h-[50px] rounded-full text-white ring-4 ring-white transition-all duration-200 ${
                    isActive
                      ? '[background:var(--sd-brand-gradient)] scale-105 shadow-[0_8px_22px_rgba(75,59,224,0.38)]'
                      : 'bg-[#0D1230] hover:bg-[var(--brand-primary)] shadow-[0_6px_18px_rgba(13,18,48,0.28)]'
                  }`}
                >
                  {renderTabIcon(item.icon, isActive, true)}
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
              aria-label={
                showOrdersDot
                  ? `${item.label} (${activeOrdersCount} طلب نشط)`
                  : showWishlistBadge
                  ? `${item.label} (${totalWished})`
                  : item.label
              }
              className={`relative flex flex-col items-center justify-end min-w-0 min-h-[54px] gap-0.5 pb-0.5 text-[11px] whitespace-nowrap transition-all no-underline select-none active:scale-95 ${
                isActive
                  ? 'text-[#0D1230] font-extrabold'
                  : 'text-[var(--brand-muted)] hover:text-[var(--brand-dark)] font-medium'
              }`}
            >
              <span
                className={`relative inline-flex items-center justify-center w-11 h-7 rounded-full transition-all duration-200 ${
                  isActive
                    ? 'bg-[#0D1230] text-white shadow-[0_4px_12px_rgba(13,18,48,0.20)] scale-105'
                    : 'bg-transparent'
                }`}
              >
                {renderTabIcon(item.icon, isActive)}
                {showOrdersDot && (
                  <span
                    aria-hidden="true"
                    className="absolute -top-1 end-0.5 inline-flex items-center justify-center min-w-[16px] h-[16px] px-1 rounded-full bg-[var(--brand-glow)] text-[#09121F] text-[9px] leading-none font-black ring-2 ring-white tabular-nums"
                  >
                    {activeOrdersCount > 9 ? '9+' : activeOrdersCount}
                  </span>
                )}
                {showWishlistBadge && (
                  <span
                    aria-hidden="true"
                    className="absolute -top-1 end-0.5 inline-flex items-center justify-center min-w-[16px] h-[16px] px-1 rounded-full bg-[var(--brand-rose)] text-white text-[9px] leading-none font-black ring-2 ring-white tabular-nums"
                  >
                    {totalWished > 99 ? '99+' : totalWished}
                  </span>
                )}
              </span>
              <span className="leading-tight truncate max-w-full">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

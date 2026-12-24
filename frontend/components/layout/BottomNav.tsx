'use client';

import { useOfflineData } from '@/features/pwa/OfflineContext';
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
  const iconSize = elevated ? 22 : 21;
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
  const livePath = usePathname();
  const offline = useOfflineData();
  const pathname = offline?.path === '/tracking' ? '/orders' : offline?.path ?? livePath;
  const { isAuthenticated } = useAuth();
  const { totalWished } = useWishlist();
  const { data: activeOrdersCount = 0 } = useActiveOrdersCountQuery({
    enabled: Boolean(isAuthenticated),
  });

  return (
    <nav
      className="min-[801px]:hidden fixed bottom-0 inset-x-0 z-[var(--z-bottom-nav)] bg-white border-t border-[#E8E9F1] rounded-t-[22px] px-1.5 pb-[env(safe-area-inset-bottom)] shadow-[0_-5px_20px_rgba(22,20,71,0.05)]"
      aria-label="تنقل الجوال"
    >
      <div className="max-w-[490px] mx-auto grid grid-cols-5 items-end">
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
                className="relative flex flex-col items-center justify-end min-w-0 min-h-[65px] pt-[37px] pb-2 text-[10px] font-bold text-[var(--brand-primary)] whitespace-nowrap transition-transform no-underline select-none active:scale-95"
              >
                <span
                  className={`absolute -top-[15px] inline-flex items-center justify-center w-[48px] h-[48px] rounded-full text-white ring-4 ring-white transition-transform duration-200 ${
                    isActive
                      ? 'scale-105 shadow-[0_6px_16px_rgba(77,55,203,0.34)]'
                      : 'shadow-[0_4px_11px_rgba(77,55,203,0.25)]'
                  }`}
                  style={{
                    background: 'linear-gradient(130deg, #7862FF, #3E29C2)',
                  }}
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
              className={`relative flex flex-col items-center justify-center min-w-0 min-h-[65px] gap-1 pt-2.5 pb-2 text-[10px] whitespace-nowrap transition-colors no-underline select-none active:scale-95 ${
                isActive
                  ? 'text-[var(--brand-primary)] font-bold'
                  : 'text-[#697086] hover:text-[var(--brand-dark)] font-medium'
              }`}
            >
              <span className="relative inline-flex items-center justify-center w-9 h-6">
                {renderTabIcon(item.icon, isActive)}
                {showOrdersDot && (
                  <span
                    aria-hidden="true"
                    className="absolute -top-1 end-0 inline-flex items-center justify-center min-w-[16px] h-[16px] px-1 rounded-full bg-[var(--brand-primary)] text-white text-[10px] leading-none font-bold ring-2 ring-white tabular-nums"
                  >
                    {activeOrdersCount > 9 ? '9+' : activeOrdersCount}
                  </span>
                )}
                {showWishlistBadge && (
                  <span
                    aria-hidden="true"
                    className="absolute -top-1 end-0 inline-flex items-center justify-center min-w-[16px] h-[16px] px-1 rounded-full bg-[var(--brand-primary)] text-white text-[10px] leading-none font-bold ring-2 ring-white tabular-nums"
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

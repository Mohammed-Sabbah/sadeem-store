'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ClipboardList, Clock, ExternalLink, Home, LayoutGrid, ListTree, LogOut, RotateCcw, Store, Wallet } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useMerchantContext } from '../context/MerchantContext';
import { PENDING_ORDERS_QUERY, useMerchantOrders } from '../queries/useMerchantOrders';
import { countUnseenPendingOrders, pendingOrdersBadgeLabel } from './merchantDashboardDisplay';
import { formatWorkingHoursRange, isRestaurantOpenNow } from '@/features/store/utils/restaurantHours';
import RestaurantHoursModal from './RestaurantHoursModal';

const LINKS = [
  { title: 'الرئيسية', href: '/merchant/dashboard', icon: Home },
  { title: 'المنتجات والمخزون', href: '/merchant/products', icon: LayoutGrid },
  { title: 'أقسام المتجر', href: '/merchant/sections', icon: ListTree },
  { title: 'طلبات المتجر', href: '/merchant/orders', icon: ClipboardList },
  { title: 'الاستبدال والترجيع', href: '/merchant/returns', icon: RotateCcw },
  { title: 'المحفظة والمستحقات', href: '/merchant/wallet', icon: Wallet },
  { title: 'بيانات المتجر', href: '/merchant/store-details', icon: Store },
];

interface MerchantSidebarProps { onNavigate?: () => void }

function readLastSeenOrdersAt(storeId: string): string | null {
  if (!storeId || typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(`sadeem-orders-last-seen:${storeId}`);
  } catch {
    return null;
  }
}

const linkBase =
  'flex min-h-11 items-center gap-[10px] rounded-[8px] border border-transparent px-[10px] py-2 text-[0.8rem] font-bold no-underline text-brand-dark';
const activeLink = 'border-brand-primary-border bg-brand-primary-soft text-brand-primary-hover';

export default function MerchantSidebar({ onNavigate }: MerchantSidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { logout } = useAuth();
  const { store, handleToggleStoreStatus, isTogglingStoreStatus } = useMerchantContext();
  const [hoursModalOpen, setHoursModalOpen] = useState(false);
  const storeId = store?._id || '';
  const pendingOrdersQuery = useMerchantOrders(
    PENDING_ORDERS_QUERY,
    store?.approveStatus === 'approved',
  );

  // Unread badge: clear it when the merchant opens the orders page from
  // the sidebar, then count only pending orders created after that visit.
  const [seenOrdersNow, setSeenOrdersNow] = useState<string | null>(null);
  const lastSeenOrdersAt = seenOrdersNow ?? readLastSeenOrdersAt(storeId);
  const markOrdersSeen = () => {
    if (!storeId) return;
    const now = new Date().toISOString();
    setSeenOrdersNow(now);
    try {
      window.localStorage.setItem(`sadeem-orders-last-seen:${storeId}`, now);
    } catch {
      // Private mode: the in-memory marker still clears the badge for this session.
    }
  };

  const unseenPendingOrdersCount = countUnseenPendingOrders(
    pendingOrdersQuery.data?.orders ?? [],
    pendingOrdersQuery.data?.pagination.totalOrders ?? 0,
    lastSeenOrdersAt,
  );
  const pendingBadgeLabel = pendingOrdersBadgeLabel(unseenPendingOrdersCount);
  const isStoreActive = store?.status === 'active' && store?.approveStatus === 'approved';
  const isPaused = isStoreActive && Boolean(store?.isTemporarilyPaused);
  const isRestaurant = store?.storeType === 'restaurant';
  const [now, setNow] = useState(() => new Date());
  React.useEffect(() => {
    if (!isRestaurant) return;
    const tick = () => setNow(new Date());
    const timer = window.setInterval(tick, 30_000);
    window.addEventListener('focus', tick);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', tick);
    };
  }, [isRestaurant]);
  // The profile's isOpen flag is a snapshot and can outlive a shift boundary.
  const isOpen = isStoreActive && !isPaused && isRestaurantOpenNow({
    storeType: store?.storeType, openingTime: store?.openingTime, closingTime: store?.closingTime,
  }, now);
  const openingHoursLabel = formatWorkingHoursRange(store?.openingTime, store?.closingTime);

  return (
    <nav
      className="flex min-h-full flex-col gap-4 min-[1100px]:sticky min-[1100px]:top-0 min-[1100px]:min-h-[calc(100dvh_-_60px)] min-[1100px]:px-3 min-[1100px]:py-[18px]"
      aria-label="أقسام لوحة التاجر"
    >
      {store && (
        <div className="min-w-0 border-b border-brand-border/60 pb-3">
          <div className="grid min-w-0 gap-0.5 px-2.5">
            <strong className="text-[14px] font-bold leading-5 text-brand-dark [overflow-wrap:anywhere]">{store.name}</strong>
            <span className="text-[11px] leading-4 text-brand-muted">
              {isRestaurant ? 'مطعم' : 'متجر'} · {isOpen ? 'مفتوح الآن' : isPaused ? 'مغلق مؤقتًا' : 'مغلق الآن'}
            </span>
          </div>

          {isStoreActive && isRestaurant && (
            <>
              <button
                type="button"
                onClick={() => setHoursModalOpen(true)}
                className="mt-1.5 flex min-h-11 w-full cursor-pointer items-center gap-[10px] rounded-[8px] border border-transparent px-[10px] py-2 text-start transition-colors hover:bg-brand-bg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
              >
                <Clock className="h-[18px] w-[18px] flex-none text-brand-muted" strokeWidth={1.8} aria-hidden="true" />
                <span className="grid min-w-0 flex-1 gap-0.5">
                  <span className="text-[0.8rem] font-bold leading-4 text-brand-dark">ساعات العمل</span>
                  <span className="text-[11px] leading-4 text-brand-muted">
                    {openingHoursLabel ? <bdi dir="ltr" className="tabular-nums">{openingHoursLabel}</bdi> : 'ساعات العمل غير محددة'}
                  </span>
                </span>
              </button>
              {hoursModalOpen && <RestaurantHoursModal
                store={store}
                isOpen
                onClose={() => setHoursModalOpen(false)}
              />}
            </>
          )}
          {isStoreActive && (!isRestaurant || isPaused) && (
            <button
              type="button"
              disabled={isTogglingStoreStatus}
              onClick={() => void handleToggleStoreStatus()}
              className="mt-1.5 flex min-h-11 w-full cursor-pointer items-center gap-[10px] rounded-[8px] border border-transparent px-[10px] py-2 text-start text-[0.8rem] font-bold text-brand-dark transition-colors hover:bg-brand-bg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Store className="h-[18px] w-[18px] flex-none text-brand-muted" strokeWidth={1.8} aria-hidden="true" />
              <span>{isPaused ? 'استئناف استقبال الطلبات' : 'إيقاف استقبال الطلبات مؤقتًا'}</span>
            </button>
          )}
        </div>
      )}

      <div className="grid gap-1">
        {LINKS.map(({ title, href, icon: Icon }) => {
          const active = href === '/merchant/dashboard'
            ? pathname === href
            : pathname?.startsWith(href) ?? false;
          return (
            <Link
              key={href}
              href={href}
              onClick={() => {
                if (href === '/merchant/orders') markOrdersSeen();
                onNavigate?.();
              }}
              aria-label={href === '/merchant/orders' && unseenPendingOrdersCount > 0 ? `${title}، ${unseenPendingOrdersCount} طلبات جديدة لم تُفتح بعد` : undefined}
              aria-current={active ? pathname === href ? 'page' : 'location' : undefined}
              className={`${linkBase} hover:bg-brand-bg ${active ? activeLink : ''}`}
            >
              <Icon className="h-[18px] w-[18px] flex-none" strokeWidth={1.8} aria-hidden="true" />
              <span>{isRestaurant && href === '/merchant/products' ? 'قائمة الطعام'
                : isRestaurant && href === '/merchant/sections' ? 'أقسام القائمة' : title}</span>
              {href === '/merchant/orders' && pendingBadgeLabel && (
                <span className="ms-auto grid h-5 min-w-5 place-items-center rounded-full bg-[var(--rose)] px-1 text-[10px] font-extrabold tabular-nums text-white" aria-hidden="true">
                  {pendingBadgeLabel}
                </span>
              )}
            </Link>
          );
        })}
      </div>

      <div className="mt-auto grid gap-[2px] border-t border-brand-border pt-[10px]">
        <Link
          href="/"
          target="_blank"
          rel="noopener noreferrer"
          onClick={onNavigate}
          className={`${linkBase} text-brand-muted hover:bg-brand-bg`}
        >
          <span>معاينة السوق</span>
          <ExternalLink className="ms-auto h-[15px] w-[15px] flex-none" aria-hidden="true" />
        </Link>
        <button
          type="button"
          onClick={() => { onNavigate?.(); void logout().then(() => router.replace('/auth/login')); }}
          className={`${linkBase} w-full cursor-pointer bg-transparent text-start hover:bg-brand-rose-soft hover:text-brand-rose`}
        >
          <LogOut className="h-[18px] w-[18px] flex-none" strokeWidth={1.8} aria-hidden="true" /><span>تسجيل الخروج</span>
        </button>
      </div>
    </nav>
  );
}

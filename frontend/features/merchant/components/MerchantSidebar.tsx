'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ClipboardList, ExternalLink, Home, LayoutGrid, LogOut, Store, Wallet } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useMerchantContext } from '../context/MerchantContext';
import { RestaurantStatusBadge } from '@/components/store/RestaurantStatusBadge';
import { useMerchantOrders } from '../queries/useMerchantOrders';
import { countUnseenPendingOrders, pendingOrdersBadgeLabel } from './merchantDashboardDisplay';
import RestaurantHoursModal from './RestaurantHoursModal';

const CITY_LABELS: Record<string, string> = {
  deir_albalah: 'دير البلح', nuseirat: 'النصيرات', zawayda: 'الزوايدة',
  bureij: 'البريج', maghazi: 'المغازي',
};

const LINKS = [
  { title: 'الرئيسية', href: '/merchant/dashboard', icon: Home },
  { title: 'المنتجات والمخزون', href: '/merchant/products', icon: LayoutGrid },
  { title: 'طلبات المتجر', href: '/merchant/orders', icon: ClipboardList },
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
    'status=pending&page=1&limit=50&sortBy=createdAt&sortOrder=desc',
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
  const city = store?.address?.city || '';
  const isStoreActive = store?.status === 'active' && !store?.isTemporarilyPaused;
  const isRestaurant = store?.storeType === 'restaurant';

  return (
    <nav
      className="flex min-h-full flex-col gap-4 min-[1100px]:sticky min-[1100px]:top-0 min-[1100px]:min-h-[calc(100dvh_-_60px)] min-[1100px]:px-3 min-[1100px]:py-[18px]"
      aria-label="أقسام لوحة التاجر"
    >
      {store && (
        <div className="space-y-2.5 rounded-[10px] border border-brand-border bg-brand-bg p-[10px]">
          <div className="flex min-w-0 items-center gap-[10px]">
            <span className="grid h-[38px] w-[38px] flex-none place-items-center rounded-[9px] border border-brand-primary-border bg-brand-primary-soft font-extrabold text-brand-primary" aria-hidden="true">
              {store.name.slice(0, 1)}
            </span>
            <span className="grid min-w-0 gap-1">
              <strong className="truncate text-[0.8rem]">{store.name}</strong>
              <small className="flex items-center gap-1.5 text-[0.7rem] text-brand-muted">
                {CITY_LABELS[city] || city || 'المحافظة الوسطى'}
                {store.approveStatus === 'approved' && <span className="font-bold text-brand-trust-deep">معتمد</span>}
              </small>
            </span>
          </div>

          {store.approveStatus === 'approved' && (
            isRestaurant ? (
              <div className="space-y-2 border-t border-brand-border/60 pt-2">
                <RestaurantStatusBadge store={store} showHours={true} size="sm" />
                <button
                  type="button"
                  onClick={() => setHoursModalOpen(true)}
                  className="flex min-h-11 w-full cursor-pointer items-center justify-between rounded-btn border border-brand-warning-border bg-brand-warning-soft px-2.5 py-1.5 text-[11px] font-bold text-brand-warning transition-colors hover:opacity-90"
                >
                  <span>تعديل ساعات العمل</span>
                  <span dir="ltr" className="font-mono text-[10px]">
                    {store.openingTime || '—'} - {store.closingTime || '—'}
                  </span>
                </button>
                {hoursModalOpen && <RestaurantHoursModal
                  store={store}
                  isOpen
                  onClose={() => setHoursModalOpen(false)}
                />}
              </div>
            ) : (
              <button
                type="button"
                disabled={isTogglingStoreStatus}
                onClick={() => void handleToggleStoreStatus()}
                className={`flex min-h-11 w-full cursor-pointer items-center justify-between rounded-btn border px-2.5 py-1.5 text-[11px] font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                  isStoreActive
                    ? 'border-brand-trust-border bg-brand-trust-soft text-brand-trust'
                    : 'border-brand-warning-border bg-brand-warning-soft text-brand-warning'
                }`}
                title="اضغط لتبديل حالة استقبال الطلبات"
              >
                <span className="flex items-center gap-1.5">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      isStoreActive ? 'bg-brand-trust' : 'bg-brand-warning'
                    }`}
                  />
                  <span>{isStoreActive ? 'المتجر مفتوح' : 'المتجر مغلق مؤقتاً'}</span>
                </span>
                <span className="text-[10px] opacity-80">
                  {isStoreActive ? 'إغلاق' : 'فتح'}
                </span>
              </button>
            )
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
              <span>{title}</span>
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

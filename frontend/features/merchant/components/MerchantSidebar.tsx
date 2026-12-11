'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { useMerchantContext } from '../context/MerchantContext';
import { RestaurantStatusBadge } from '@/components/store/RestaurantStatusBadge';
import RestaurantHoursModal from './RestaurantHoursModal';
import NotificationBell from '@/features/notifications/components/NotificationBell';

interface MerchantSidebarProps {
  onCloseDrawer?: () => void;
  isMobileDrawer?: boolean;
}

export default function MerchantSidebar({
  onCloseDrawer,
  isMobileDrawer = false,
}: MerchantSidebarProps) {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const { store, metrics, handleToggleStoreStatus } = useMerchantContext();
  const [hoursModalOpen, setHoursModalOpen] = useState(false);

  const isStoreActive = store?.status === 'active' && !store?.isTemporarilyPaused;
  const isRestaurant = store?.storeType === 'restaurant';

  const navItems = [
    {
      title: 'المنتجات والمخزون',
      href: '/merchant/dashboard',
      count: metrics.totalProducts,
      isActive: pathname === '/merchant/dashboard',
      icon: (
        <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
        </svg>
      ),
    },
    {
      title: 'الطلبيات والطرود',
      href: '/merchant/orders',
      isActive: pathname === '/merchant/orders',
      icon: (
        <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
        </svg>
      ),
    },
    {
      title: 'المحفظة والمستحقات',
      href: '/merchant/wallet',
      isActive: pathname === '/merchant/wallet',
      icon: (
        <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
        </svg>
      ),
    },
  ];

  return (
    <aside
      className={`h-full flex flex-col justify-between font-almarai text-right select-none overflow-y-auto no-scrollbar ${
        isMobileDrawer
          ? 'w-full p-5 bg-brand-card'
          : 'w-68 border-l border-brand-border bg-brand-card p-5'
      }`}
    >
      {/* 1. Header & Store Capsule */}
      <div className="space-y-5">
        {/* Brand Bar */}
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-brand-border/60">
          <Link
            href="/merchant/dashboard"
            onClick={onCloseDrawer}
            className="flex items-center gap-2.5 no-underline group"
          >
            <div className="w-8 h-8 rounded-xl bg-brand-primary text-white flex items-center justify-center font-black text-sm shadow-xs group-hover:scale-105 transition-transform">
              س
            </div>
            <div className="flex flex-col">
              <div className="flex items-center gap-1.5 leading-none">
                <span className="font-almarai font-black text-sm text-brand-dark tracking-tight">
                  سَدِيم
                </span>
                <span className="text-[9px] font-black uppercase px-1.5 py-0.2 rounded bg-brand-surface text-brand-muted border border-brand-border">
                  الشركاء
                </span>
              </div>
              <span className="text-[10px] font-medium text-brand-muted mt-0.5">
                لوحة التاجر والمخزون
              </span>
            </div>
          </Link>

          {isMobileDrawer && onCloseDrawer && (
            <button
              type="button"
              onClick={onCloseDrawer}
              className="p-1.5 rounded-lg text-brand-muted hover:text-brand-dark hover:bg-brand-surface text-sm cursor-pointer transition-colors"
              aria-label="إغلاق القائمة"
            >
              ✕
            </button>
          )}
          {!isMobileDrawer && (
            <NotificationBell pollUnread={true} align="start" />
          )}
          {isMobileDrawer && (
            <NotificationBell pollUnread={false} align="start" />
          )}
        </div>

        {/* Store Profile Card & Status Switch */}
        {store && (
          <div className="rounded-xl bg-brand-surface border border-brand-border p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <h3 className="text-xs font-black text-brand-dark truncate m-0">
                  {store.name}
                </h3>
                <span className="text-[10px] font-medium text-brand-muted block truncate">
                  {store.address?.city === 'deir_albalah' ? 'دير البلح' : store.address?.city || 'المحافظة الوسطى'}
                </span>
              </div>
              <div className="w-7 h-7 rounded-lg bg-brand-card border border-brand-border text-brand-primary flex items-center justify-center font-black text-xs shrink-0 shadow-2xs">
                {store.name.slice(0, 1)}
              </div>
            </div>

            {isRestaurant ? (
              <div className="space-y-2">
                <RestaurantStatusBadge store={store} showHours={true} size="sm" />
                <button
                  type="button"
                  onClick={() => setHoursModalOpen(true)}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[11px] font-bold border border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100/70 transition-colors cursor-pointer"
                >
                  <span>تعديل ساعات العمل</span>
                  <span dir="ltr" className="font-mono text-[10px]">
                    {store.openingTime || '—'} - {store.closingTime || '—'}
                  </span>
                </button>
                <RestaurantHoursModal
                  store={store}
                  isOpen={hoursModalOpen}
                  onClose={() => setHoursModalOpen(false)}
                />
              </div>
            ) : (
              <button
                type="button"
                onClick={() => void handleToggleStoreStatus()}
                className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                  isStoreActive
                    ? 'bg-brand-trust-soft text-brand-trust border-brand-trust/25 hover:bg-emerald-100/70'
                    : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100/70'
                }`}
                title="اضغط لتبديل حالة استقبال الطلبات"
              >
                <div className="flex items-center gap-1.5">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      isStoreActive ? 'bg-brand-trust' : 'bg-amber-500'
                    }`}
                  />
                  <span>{isStoreActive ? 'المتجر مفتوح' : 'المتجر مغلق مؤقتاً'}</span>
                </div>
                <span className="text-[10px] opacity-80">
                  {isStoreActive ? 'إغلاق' : 'فتح'}
                </span>
              </button>
            )}
          </div>
        )}

        {/* 2. Main Navigation Links */}
        <nav className="space-y-1">
          {navItems.map((item) => (
              <Link
                key={item.title}
                href={item.href}
                onClick={onCloseDrawer}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-bold transition-all duration-150 no-underline ${
                  item.isActive
                    ? 'bg-brand-dark text-white shadow-xs'
                    : 'text-brand-muted hover:text-brand-dark hover:bg-brand-surface active:scale-98'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  {item.icon}
                  <span>{item.title}</span>
                </div>

                {item.count !== undefined && (
                  <span
                    className={`text-[10px] font-extrabold px-1.5 py-0.2 rounded-md ${
                      item.isActive
                        ? 'bg-white/20 text-white'
                        : 'bg-brand-surface text-brand-muted'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </Link>
          ))}
        </nav>
      </div>

      {/* 3. Bottom Utility & Operational Assurance */}
      <div className="space-y-3 pt-4 border-t border-brand-border/60 shrink-0">
        <div className="rounded-xl bg-brand-surface border border-brand-border p-2.5 space-y-1 text-right">
          <div className="text-[11px] font-black text-brand-dark">بوابة شركاء سَدِيم</div>
          <p className="text-[10px] text-brand-muted m-0 leading-tight">
            إدارة المنتجات والطلبيات ومستحقات المتجر في مكان واحد
          </p>
        </div>

        {/* Storefront Guest Preview */}
        <Link
          href="/"
          target="_blank"
          rel="noopener noreferrer"
          className="w-full inline-flex items-center justify-center gap-2 text-xs font-bold text-brand-dark bg-brand-card hover:bg-brand-surface border border-brand-border px-3 py-2 rounded-xl transition-all duration-150 no-underline shadow-2xs active:scale-98"
          title="تصفح متجر سَدِيم كما يراه الزبون العادي في المتجر"
        >
          <span>معاينة كمتسوق (ضيف)</span>
          <span className="text-[10px] text-brand-muted">↗</span>
        </Link>

        {/* User details and logout */}
        <div className="flex items-center justify-between pt-1 px-1 text-xs">
          <div className="min-w-0">
            <span className="text-[11px] font-bold text-brand-muted truncate block">
              {user?.name || user?.phone || 'التاجر'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              onCloseDrawer?.();
              logout();
            }}
            className="text-[11px] font-bold text-brand-muted hover:text-red-600 transition-colors cursor-pointer select-none"
          >
            خروج
          </button>
        </div>
      </div>
    </aside>
  );
}

'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Home,
  LayoutGrid,
  ClipboardList,
  Wallet,
  Store,
  ExternalLink,
  LogOut,
  X,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useMerchantContext } from '../context/MerchantContext';

interface MerchantSidebarProps {
  onCloseDrawer?: () => void;
  isMobileDrawer?: boolean;
}

const CITY_LABELS: Record<string, string> = {
  deir_albalah: 'دير البلح',
  nuseirat: 'النصيرات',
  zawayda: 'الزوايدة',
  bureij: 'البريج',
  maghazi: 'المغازي',
};

export default function MerchantSidebar({
  onCloseDrawer,
  isMobileDrawer = false,
}: MerchantSidebarProps) {
  const pathname = usePathname();
  const { logout } = useAuth();
  const { store } = useMerchantContext();

  const navItems = [
    {
      title: 'الرئيسية',
      href: '/merchant/dashboard',
      isActive: pathname === '/merchant/dashboard',
      icon: Home,
    },
    {
      title: 'المنتجات والمخزون',
      href: '/merchant/products',
      isActive: pathname?.startsWith('/merchant/products') ?? false,
      icon: LayoutGrid,
    },
    {
      title: 'طلبات المتجر',
      href: '/merchant/orders',
      isActive: pathname?.startsWith('/merchant/orders') ?? false,
      icon: ClipboardList,
    },
    {
      title: 'المحفظة والمستحقات',
      href: '/merchant/wallet',
      isActive: pathname?.startsWith('/merchant/wallet') ?? false,
      icon: Wallet,
    },
    {
      title: 'بيانات المتجر',
      href: '/merchant/store',
      isActive: pathname?.startsWith('/merchant/store') ?? false,
      icon: Store,
    },
  ];

  const cityCode = store?.address?.city || '';
  const cityLabel = CITY_LABELS[cityCode] || cityCode || 'المحافظة الوسطى';

  return (
    <aside
      className={`h-full flex flex-col justify-between font-almarai text-right select-none overflow-y-auto ${
        isMobileDrawer
          ? 'w-full p-5 bg-[var(--surface)]'
          : 'w-[272px] border-l border-[var(--border)] bg-[var(--surface)] p-5'
      }`}
      aria-label="التنقّل الجانبي"
    >
      <div className="space-y-5">
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-[var(--border)]">
          <Link
            href="/merchant/dashboard"
            onClick={onCloseDrawer}
            className="flex items-center gap-2.5 no-underline group min-h-[44px]"
          >
            <div className="w-8 h-8 rounded-[8px] bg-[var(--primary)] text-[var(--palette-on-primary)] flex items-center justify-center font-black text-sm">
              س
            </div>
            <div className="flex flex-col">
              <div className="flex items-center gap-1.5 leading-none">
                <span className="font-black text-sm text-[var(--ink)]">سَدِيم</span>
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[var(--canvas)] text-[var(--muted)] border border-[var(--border)]">
                  الشركاء
                </span>
              </div>
              <span className="text-[11px] font-medium text-[var(--muted)] mt-0.5">
                لوحة التاجر
              </span>
            </div>
          </Link>

          {isMobileDrawer && onCloseDrawer && (
            <button
              type="button"
              onClick={onCloseDrawer}
              className="min-w-[44px] min-h-[44px] rounded-[8px] text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--soft)] flex items-center justify-center cursor-pointer transition-colors"
              aria-label="إغلاق القائمة"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          )}
        </div>

        {store && (
          <div className="rounded-[12px] bg-[var(--canvas)] border border-[var(--border)] p-3 flex items-center gap-3">
            <div className="w-9 h-9 rounded-[8px] bg-[var(--soft)] border border-[var(--palette-border)] text-[var(--hover)] flex items-center justify-center font-black text-sm shrink-0">
              {store.name.slice(0, 1)}
            </div>
            <div className="min-w-0 flex-1">
              <strong className="text-[13px] font-extrabold text-[var(--ink)] block truncate">
                {store.name}
              </strong>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span className="text-[11px] text-[var(--muted)] truncate">{cityLabel}</span>
                {store.approveStatus === 'approved' && (
                  <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-[var(--palette-success-soft)] text-[var(--success)] border border-[var(--palette-success-border)]">
                    معتمد
                  </span>
                )}
              </div>
            </div>
          </div>
        )}

        <nav className="space-y-1" aria-label="أقسام لوحة التاجر">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onCloseDrawer}
                aria-current={item.isActive ? 'page' : undefined}
                className={`flex items-center gap-3 px-3 min-h-[44px] rounded-[8px] text-[13px] transition-colors no-underline ${
                  item.isActive
                    ? 'bg-[var(--soft)] text-[var(--hover)] font-extrabold border border-[var(--palette-border)]'
                    : 'text-[var(--ink)] hover:bg-[var(--canvas)] font-bold border border-transparent'
                }`}
              >
                <Icon className="w-[17px] h-[17px] shrink-0" strokeWidth={1.8} aria-hidden="true" />
                <span>{item.title}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="pt-4 mt-4 border-t border-[var(--border)] space-y-1.5">
        <Link
          href="/"
          target="_blank"
          rel="noopener noreferrer"
          onClick={onCloseDrawer}
          className="flex items-center justify-between gap-2 px-3 min-h-[44px] rounded-[8px] text-[13px] font-bold text-[var(--ink)] hover:bg-[var(--canvas)] transition-colors no-underline"
        >
          <span className="flex items-center gap-2.5">
            <Store className="w-[17px] h-[17px] text-[var(--muted)]" strokeWidth={1.8} aria-hidden="true" />
            <span>معاينة السوق</span>
          </span>
          <ExternalLink className="w-3.5 h-3.5 text-[var(--muted)]" aria-hidden="true" />
        </Link>

        <button
          type="button"
          onClick={() => {
            onCloseDrawer?.();
            void logout();
          }}
          className="w-full flex items-center gap-2.5 px-3 min-h-[44px] rounded-[8px] text-[13px] font-bold text-[var(--rose)] hover:bg-[var(--palette-sale-soft)] transition-colors cursor-pointer"
        >
          <LogOut className="w-[17px] h-[17px]" strokeWidth={1.8} aria-hidden="true" />
          <span>تسجيل الخروج</span>
        </button>
      </div>
    </aside>
  );
}

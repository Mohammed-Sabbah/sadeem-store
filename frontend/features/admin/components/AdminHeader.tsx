'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ExternalLink, LogOut, Menu } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import NotificationBell from '@/features/notifications/components/NotificationBell';
import { ADMIN_NAV_ITEMS } from '../utils/adminNavigation';

interface AdminHeaderProps {
  onOpenMobile: () => void;
}

export const AdminHeader: React.FC<AdminHeaderProps> = ({ onOpenMobile }) => {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();

  const currentItem = ADMIN_NAV_ITEMS.find((item) => {
    if (item.href === '/admin') return pathname === '/admin';
    return pathname?.startsWith(item.href);
  }) || { label: 'لوحة الإدارة' };

  const handleLogout = async () => {
    await logout();
    router.replace('/auth/login');
  };

  return (
    <header className="h-16 bg-white/85 backdrop-blur-xs border-b border-brand-border/60 px-4 sm:px-6 flex items-center justify-between shrink-0 select-none font-almarai sticky top-0 z-20">
      {/* 1. Right side (RTL): Mobile Trigger & Route Title */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobile}
          className="lg:hidden w-9 h-9 rounded-xl border border-brand-border/80 bg-brand-bg text-brand-dark flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
          aria-label="فتح القائمة الجانبية"
        >
          <Menu className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2.5">
          <h2 className="text-sm sm:text-base font-bold text-brand-dark tracking-tight truncate max-w-[160px] sm:max-w-none m-0">
            {currentItem.label}
          </h2>
        </div>
      </div>

      {/* 2. Left side (RTL): Actions, Notifications, User & Session */}
      <div className="flex items-center gap-2 sm:gap-2.5">
        {/* Admin Notification Bell */}
        <NotificationBell pollUnread={true} align="end" />

        <Link
          href="/"
          target="_blank"
          className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-brand-border/80 bg-white hover:bg-brand-bg text-xs font-medium text-brand-dark transition-colors no-underline"
          title="معاينة المتجر العام"
        >
          <span className="hidden sm:inline">معاينة المتجر</span>
          <ExternalLink className="w-3.5 h-3.5 text-brand-muted" />
        </Link>

        {/* User Pill */}
        <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-brand-bg border border-brand-border/60">
          <div className="w-6 h-6 rounded-lg bg-brand-primary-soft text-brand-primary flex items-center justify-center font-bold text-[11px] shrink-0">
            {user?.name ? user.name.charAt(0) : 'م'}
          </div>
          <span className="hidden sm:inline text-xs font-medium text-brand-dark truncate max-w-[120px]">
            {user?.name || 'مسؤول النظام'}
          </span>
        </div>

        {/* Logout Button */}
        <button
          type="button"
          onClick={() => void handleLogout()}
          className="w-9 h-9 rounded-xl border border-brand-border/80 hover:border-red-200 bg-white hover:bg-red-50 text-brand-muted hover:text-red-600 flex items-center justify-center transition-colors cursor-pointer"
          title="تسجيل الخروج"
          aria-label="تسجيل الخروج"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
};

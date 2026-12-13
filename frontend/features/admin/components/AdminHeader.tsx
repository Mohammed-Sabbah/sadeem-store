'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Bell, ExternalLink, LogOut, Menu } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getRequest, patchRequest } from '@/shared/lib/coreApi';
import { useAuth } from '@/context/AuthContext';
import { ADMIN_NAV_ITEMS } from '../utils/adminNavigation';

interface AdminHeaderProps {
  onOpenMobile: () => void;
}

export const AdminHeader: React.FC<AdminHeaderProps> = ({ onOpenMobile }) => {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, logout } = useAuth();
  const [notifOpen, setNotifOpen] = useState(false);

  const { data: unreadCount = 0 } = useQuery({
    queryKey: ['admin', 'notifications', 'unread'],
    queryFn: async () => {
      const res = await getRequest<{ unreadCount: number }>('/api/notifications/unread-count');
      return res.data?.unreadCount || 0;
    },
    enabled: Boolean(user?.id),
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
  });

  const { data: notifications = [] } = useQuery({
    queryKey: ['admin', 'notifications', 'list'],
    queryFn: async () => {
      const res = await getRequest<{ notifications: any[] }>('/api/notifications?limit=10');
      return res.data?.notifications || [];
    },
    enabled: Boolean(user?.id) && notifOpen,
  });

  const handleMarkRead = async (id: string) => {
    await patchRequest(`/api/notifications/${id}/read`, {});
    void queryClient.invalidateQueries({ queryKey: ['admin', 'notifications'] });
  };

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
        <div className="relative">
          <button
            type="button"
            onClick={() => setNotifOpen((p) => !p)}
            aria-label="إشعارات الإدارة"
            className="relative w-9 h-9 rounded-xl border border-brand-border/80 bg-white hover:bg-brand-bg text-brand-dark flex items-center justify-center cursor-pointer"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-white text-[10px] font-black flex items-center justify-center">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute left-0 top-full mt-2 w-80 bg-brand-card border border-brand-border rounded-xl shadow-xl p-3 z-40 space-y-2 text-right">
              <div className="flex items-center justify-between border-b border-brand-border pb-2 text-xs">
                <span className="font-black text-brand-dark">إشعارات الإدارة ({unreadCount})</span>
                <button
                  type="button"
                  onClick={() => setNotifOpen(false)}
                  className="text-brand-muted hover:text-brand-dark cursor-pointer"
                >
                  ✕
                </button>
              </div>
              {notifications.length === 0 ? (
                <p className="text-xs text-brand-muted py-4 text-center m-0">لا توجد إشعارات حالياً.</p>
              ) : (
                <ul className="m-0 p-0 list-none space-y-1.5 max-h-64 overflow-y-auto">
                  {notifications.map((n: any) => (
                    <li
                      key={n._id}
                      className={`p-2.5 rounded-lg border text-xs space-y-1 ${
                        n.isRead ? 'bg-brand-surface/40 border-brand-border/60' : 'bg-blue-50/60 border-brand-primary/40'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <strong className="text-brand-dark">{n.title}</strong>
                        {!n.isRead && (
                          <button
                            type="button"
                            onClick={() => void handleMarkRead(n._id)}
                            className="text-[11px] font-bold text-brand-primary hover:underline cursor-pointer"
                          >
                            تعليم كمقروء
                          </button>
                        )}
                      </div>
                      <p className="text-[11px] text-brand-muted m-0">{n.message}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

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

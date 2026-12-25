'use client';

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { Bell, Package, RefreshCw, Truck } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/ui/toast';
import { notificationService } from '../services/notification.service';
import { NOTIFICATION_QUERY_KEYS, useUnreadNotificationCount } from '../hooks/useNotifications';
import type { AppNotification } from '../types/notification.types';

interface NotificationBellProps {
  pollUnread?: boolean;
  align?: 'start' | 'end';
}

function formatNotificationTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const diffSeconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSeconds < 60) return 'الآن';
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `منذ ${diffMinutes} دقيقة`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `منذ ${diffHours} ساعة`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `منذ ${diffDays} يوم`;
  return new Intl.DateTimeFormat('ar-PS', {
    day: '2-digit',
    month: 'short',
  }).format(date);
}

export default function NotificationBell({
  pollUnread = true,
  align = 'end',
}: NotificationBellProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const toast = useToast();
  const unreadQuery = useUnreadNotificationCount(pollUnread);

  const [isOpen, setIsOpen] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [pendingReadIds, setPendingReadIds] = useState<Set<string>>(new Set());
  const wrapperRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const [dropdownStyle, setDropdownStyle] = useState<{ top: number; left: number; width: number } | null>(null);
  const loadRequestRef = useRef(false);
  const unreadCount = unreadQuery.data?.data?.unreadCount ?? 0;
  const userId = user?.id || '';

  useEffect(() => {
    setNotifications([]);
    setNextCursor(null);
    setHasMore(false);
    setErrorMessage('');
    setIsOpen(false);
  }, [userId]);

  const loadFirstPage = useCallback(async () => {
    if (!userId || loadRequestRef.current) return;
    loadRequestRef.current = true;
    setIsLoading(true);
    setErrorMessage('');
    try {
      const res = await notificationService.getNotifications({ limit: 20 });
      if (res.success && res.data) {
        setNotifications(res.data.notifications);
        setNextCursor(res.data.pagination.nextCursor);
        setHasMore(res.data.pagination.hasMore);
      } else {
        setNotifications([]);
        setErrorMessage(res.message || 'تعذر تحميل الإشعارات');
      }
    } finally {
      loadRequestRef.current = false;
      setIsLoading(false);
    }
  }, [userId]);

  const loadMore = useCallback(async () => {
    if (!nextCursor || isLoadingMore || loadRequestRef.current) return;
    loadRequestRef.current = true;
    setIsLoadingMore(true);
    setErrorMessage('');
    try {
      const res = await notificationService.getNotifications({
        limit: 20,
        cursor: nextCursor,
      });
      if (res.success && res.data) {
        setNotifications((current) => {
          const knownIds = new Set(current.map((item) => item._id));
          const additions = res.data!.notifications.filter(
            (item) => !knownIds.has(item._id)
          );
          return [...current, ...additions];
        });
        setNextCursor(res.data.pagination.nextCursor);
        setHasMore(res.data.pagination.hasMore);
      } else {
        setErrorMessage(res.message || 'تعذر تحميل المزيد من الإشعارات');
      }
    } finally {
      loadRequestRef.current = false;
      setIsLoadingMore(false);
    }
  }, [nextCursor, isLoadingMore]);

  useEffect(() => {
    if (!isOpen) return;
    void loadFirstPage();
  }, [isOpen, userId, loadFirstPage]);

  useEffect(() => {
    const handleOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      const inWrapper = wrapperRef.current?.contains(target);
      const inDropdown = dropdownRef.current?.contains(target);
      if (!inWrapper && !inDropdown) {
        setIsOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, []);

  const updatePosition = useCallback(() => {
    const btn = buttonRef.current;
    if (!btn || typeof window === 'undefined') return;
    const rect = btn.getBoundingClientRect();
    const width = Math.min(360, window.innerWidth - 32);
    const preferredLeft = align === 'start' ? rect.right - width : rect.left;
    const left = Math.max(16, Math.min(preferredLeft, window.innerWidth - width - 16));
    const top = Math.min(rect.bottom + 8, window.innerHeight - 120);
    setDropdownStyle({ top, left, width });
  }, [align]);

  useLayoutEffect(() => {
    if (!isOpen) return;
    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [isOpen, updatePosition]);

  const navigateToNotification = (notification: AppNotification) => {
    if (notification.type === 'PROMO_CAMPAIGN') {
      const target = typeof notification.targetUrl === 'string' &&
        notification.targetUrl.startsWith('/') &&
        !notification.targetUrl.startsWith('//')
        ? notification.targetUrl
        : '/';
      router.push(target);
      return;
    }
    if (notification.type === 'DELIVERY_TASK_CANCELLED' && notification.reference.model === 'DeliveryTask') {
      router.push('/driver');
      return;
    }
    if (
      notification.type === 'DELIVERY_TASK_ASSIGNED' &&
      notification.reference.model === 'DeliveryTask'
    ) {
      router.push(`/driver/tasks/${encodeURIComponent(notification.reference.id)}`);
      return;
    }
    if (
      notification.type === 'STORE_NEW_ORDER' &&
      notification.reference.model === 'Order'
    ) {
      router.push(`/merchant/orders?orderId=${encodeURIComponent(notification.reference.id)}`);
      return;
    }
    if (
      notification.type === 'ADMIN_NEW_DEPOSIT' ||
      notification.type === 'ADMIN_NEW_WITHDRAWAL'
    ) {
      router.push('/admin/wallet');
      return;
    }
    if (notification.type === 'ADMIN_TASK_FAILED') {
      router.push('/admin/delivery');
      return;
    }
    toast.error('لا يمكن فتح هذا الإشعار');
  };

  const handleNotificationClick = async (notification: AppNotification) => {
    if (pendingReadIds.has(notification._id)) return;

    if (!notification.isRead) {
      setPendingReadIds((current) => new Set(current).add(notification._id));
      const res = await notificationService.markAsRead(notification._id);
      setPendingReadIds((current) => {
        const next = new Set(current);
        next.delete(notification._id);
        return next;
      });

      if (res.success && res.data?.notification) {
        setNotifications((current) =>
          current.map((item) =>
            item._id === notification._id
              ? { ...item, ...res.data!.notification }
              : item
          )
        );
        queryClient.setQueryData(
          NOTIFICATION_QUERY_KEYS.unreadCount(userId),
          (current: typeof unreadQuery.data | undefined) => {
            if (!current?.data) return current;
            return {
              ...current,
              data: {
                unreadCount: Math.max(0, current.data.unreadCount - 1),
              },
            };
          }
        );
      } else {
        toast.error(res.message || 'تعذر تحديث حالة الإشعار');
      }
    }

    setIsOpen(false);
    navigateToNotification(notification);
  };

  return (
    <div ref={wrapperRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setIsOpen((open) => !open)}
        className="relative w-9 h-9 rounded-xl border border-brand-border/80 bg-brand-card text-brand-muted hover:text-brand-dark hover:bg-brand-surface flex items-center justify-center transition-colors cursor-pointer"
        aria-label="الإشعارات"
        aria-expanded={isOpen}
      >
        <Bell size={18} strokeWidth={2} />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-brand-rose text-white text-[9px] leading-4 font-black text-center shadow-sm">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen &&
        dropdownStyle &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={dropdownRef}
            dir="rtl"
            style={{
              top: `${dropdownStyle.top}px`,
              left: `${dropdownStyle.left}px`,
              width: `${dropdownStyle.width}px`,
            }}
            className="fixed z-[9999] max-h-[min(520px,70vh)] overflow-hidden rounded-2xl border border-brand-border bg-brand-card shadow-[0_18px_45px_rgba(23,23,42,0.18)]"
            role="dialog"
            aria-label="قائمة الإشعارات"
          >
          <div className="h-12 px-4 flex items-center justify-between border-b border-brand-border/70">
            <h2 className="text-sm font-black text-brand-dark m-0">الإشعارات</h2>
            <button
              type="button"
              onClick={() => void loadFirstPage()}
              className="p-1.5 rounded-lg text-brand-muted hover:text-brand-dark hover:bg-brand-surface"
              aria-label="تحديث الإشعارات"
            >
              <RefreshCw size={15} className={isLoading ? 'animate-spin' : ''} />
            </button>
          </div>

          {isLoading ? (
            <div className="py-12 text-center text-xs font-bold text-brand-muted">
              جارٍ تحميل الإشعارات...
            </div>
          ) : errorMessage ? (
            <div className="p-5 text-center space-y-3">
              <p className="text-xs font-bold text-brand-rose m-0">{errorMessage}</p>
              <button
                type="button"
                onClick={() => void loadFirstPage()}
                className="px-3 py-1.5 rounded-lg bg-brand-dark text-white text-xs font-bold"
              >
                إعادة المحاولة
              </button>
            </div>
          ) : notifications.length === 0 ? (
            <div className="py-12 px-5 text-center">
              <Bell size={22} className="mx-auto mb-2 text-brand-muted/50" />
              <p className="text-sm font-bold text-brand-muted m-0">
                لا توجد إشعارات حالياً
              </p>
            </div>
          ) : (
            <div className="max-h-[430px] overflow-y-auto">
              {notifications.map((notification) => {
                const isTask = notification.reference.model === 'DeliveryTask';
                const pending = pendingReadIds.has(notification._id);
                return (
                  <button
                    key={notification._id}
                    type="button"
                    disabled={pending}
                    onClick={() => void handleNotificationClick(notification)}
                    className={`w-full px-4 py-3.5 flex items-start gap-3 text-right border-b border-brand-border/50 transition-colors cursor-pointer disabled:cursor-wait ${
                      notification.isRead
                        ? 'bg-brand-card hover:bg-brand-surface'
                        : 'bg-brand-primary-soft/35 hover:bg-brand-primary-soft/60'
                    }`}
                  >
                    <span
                      className={`w-9 h-9 shrink-0 rounded-xl flex items-center justify-center ${
                        isTask
                          ? 'bg-brand-primary-soft text-brand-primary'
                          : 'bg-brand-trust-soft text-brand-trust'
                      }`}
                    >
                      {isTask ? <Truck size={17} /> : <Package size={17} />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span
                          className={`text-xs ${
                            notification.isRead
                              ? 'font-bold text-brand-dark'
                              : 'font-black text-brand-dark'
                          }`}
                        >
                          {notification.title}
                        </span>
                        {!notification.isRead && (
                          <span className="w-2 h-2 rounded-full bg-brand-primary shrink-0" />
                        )}
                      </span>
                      <span className="block mt-1 text-[11px] leading-5 text-brand-muted">
                        {notification.message}
                      </span>
                      {notification.createdAt && (
                        <span className="block mt-1 text-[9px] text-brand-muted/80">
                          {formatNotificationTime(notification.createdAt)}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}

              {hasMore && (
                <button
                  type="button"
                  disabled={isLoadingMore}
                  onClick={() => void loadMore()}
                  className="w-full h-11 text-xs font-bold text-brand-primary hover:bg-brand-surface disabled:text-brand-muted"
                >
                  {isLoadingMore ? 'جارٍ التحميل...' : 'تحميل المزيد'}
                </button>
              )}
            </div>
          )}
          </div>,
          document.body
        )}
    </div>
  );
}

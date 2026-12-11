'use client';

import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import { notificationService } from '../services/notification.service';

export const NOTIFICATION_QUERY_KEYS = {
  unreadCount: (userId: string) => ['notifications', 'unread-count', userId] as const,
};

export function useUnreadNotificationCount(enabled = true) {
  const { user, isAuthenticated } = useAuth();
  const userId = user?.id || '';
  const eligibleRole =
    user?.role === 'courier' || user?.role === 'merchant' || user?.role === 'seller';

  const query = useQuery({
    queryKey: NOTIFICATION_QUERY_KEYS.unreadCount(userId),
    queryFn: notificationService.getUnreadCount,
    enabled: Boolean(enabled && isAuthenticated && eligibleRole && userId),
    staleTime: 15_000,
    refetchInterval: () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
        return false;
      }
      return 30_000;
    },
    refetchIntervalInBackground: false,
  });

  useEffect(() => {
    if (!enabled || !isAuthenticated || !eligibleRole) return;

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void query.refetch();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [enabled, isAuthenticated, eligibleRole, query]);

  return query;
}

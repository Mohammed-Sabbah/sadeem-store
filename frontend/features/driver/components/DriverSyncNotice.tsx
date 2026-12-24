'use client';

import React, { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import { NOTIFICATION_QUERY_KEYS } from '@/features/notifications/hooks/useNotifications';
import { useToast } from '@/components/ui/toast';
import { DRIVER_QUERY_KEYS, useDriverOfflineSync } from '../queries/useDriverQueries';

export function DriverSyncNotice() {
  const toast = useToast();
  const client = useQueryClient();
  const { user } = useAuth();
  useEffect(() => {
    if (!user || !('serviceWorker' in navigator)) return;
    function onTask({ data }: MessageEvent) {
      if (data?.recipientId !== user?.id ||
          !['DELIVERY_TASK_ASSIGNED', 'DELIVERY_TASK_CANCELLED'].includes(data?.type)) return;
      void client.invalidateQueries({ queryKey: DRIVER_QUERY_KEYS.all });
      void client.invalidateQueries({ queryKey: NOTIFICATION_QUERY_KEYS.unreadCount(data.recipientId) });
    }
    navigator.serviceWorker.addEventListener('message', onTask);
    return () => navigator.serviceWorker.removeEventListener('message', onTask);
  }, [client, user]);
  const { isOnline, pendingCount, isSyncing, syncNow } = useDriverOfflineSync({
    onSynced: (count) => {
      toast.success(`تمت مزامنة ${count} إجراء معلق بنجاح`);
    },
    onSyncError: (msg) => {
      toast.error(msg);
    },
  });

  if (isOnline && pendingCount === 0) {
    return null;
  }

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 pt-3 space-y-2">
      {!isOnline && (
        <div className="rounded-xl bg-amber-50 border border-amber-200/80 px-3.5 py-2.5 text-xs text-amber-900 flex items-center justify-between gap-2">
          <span>
            أنت بدون إنترنت. افتح بوابة المندوب عند عودة الاتصال لمزامنة الإجراءات المحفوظة.
          </span>
        </div>
      )}

      {pendingCount > 0 && (
        <div className="rounded-xl bg-brand-primary-soft border border-brand-primary-border px-3.5 py-2.5 text-xs text-brand-primary flex items-center justify-between gap-3">
          <span className="font-bold">
            {isSyncing
              ? 'جارٍ مزامنة الإجراءات المعلقة...'
              : `يوجد ${pendingCount} إجراء بانتظار المزامنة`}
          </span>
          {isOnline && !isSyncing && (
            <button
              type="button"
              onClick={() => void syncNow()}
              className="px-3 py-1 rounded-lg bg-brand-primary text-white text-[11px] font-bold shrink-0"
            >
              مزامنة الآن
            </button>
          )}
        </div>
      )}
    </div>
  );
}

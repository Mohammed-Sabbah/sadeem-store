'use client';

import React, { useEffect, useState } from 'react';
import { useToast } from '@/components/ui/toast';
import { useDriverOfflineSync } from '../queries/useDriverQueries';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function DriverPwaRegister() {
  const toast = useToast();
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [dismissedInstall, setDismissedInstall] = useState(false);

  const { isOnline, pendingCount, isSyncing, syncNow } = useDriverOfflineSync({
    onSynced: (count) => {
      toast.success(`تمت مزامنة ${count} إجراء معلق بنجاح`);
    },
    onSyncError: (msg) => {
      toast.error(msg);
    },
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/sw.js')
        .catch(() => {
          // non-fatal SW registration error
        });
    }

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
    };
  }, []);

  const handleInstall = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const { outcome } = await installPrompt.userChoice;
    if (outcome === 'accepted') {
      setInstallPrompt(null);
    }
  };

  if (isOnline && pendingCount === 0 && (!installPrompt || dismissedInstall)) {
    return null;
  }

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 pt-3 space-y-2">
      {!isOnline && (
        <div className="rounded-xl bg-amber-50 border border-amber-200/80 px-3.5 py-2.5 text-xs text-amber-900 flex items-center justify-between gap-2">
          <span>
            وضع عدم الاتصال — تُعرض المهام المحفوظة وتُحفظ إجراءاتك للمزامنة التلقائية.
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

      {installPrompt && !dismissedInstall && (
        <div className="rounded-xl bg-white border border-stone-200 px-3.5 py-2.5 text-xs text-stone-800 flex items-center justify-between gap-3">
          <span className="font-semibold">
            ثبّت تطبيق المندوب على جهازك لفتح أسرع
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setDismissedInstall(true)}
              className="text-stone-400 hover:text-stone-600 px-2 py-1"
            >
              لاحقاً
            </button>
            <button
              type="button"
              onClick={() => void handleInstall()}
              className="px-3 py-1 rounded-lg bg-stone-900 text-white text-[11px] font-bold"
            >
              تثبيت
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

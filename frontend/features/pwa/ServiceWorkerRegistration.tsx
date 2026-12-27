'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { RefreshCw } from 'lucide-react';
import { isTransactionalPath } from '@/config/siteConfig';
import { activateWaitingWorker, checkInterval, fetchVersion } from './appUpdate';
import { schedulePwaStartup } from './startup';

export function ServiceWorkerRegistration() {
  const pathname = usePathname();
  const registration = useRef<ServiceWorkerRegistration | null>(null);
  const deferredUntil = useRef(0);
  const [available, setAvailable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return;
    let disposed = false;
    let checking = false;
    let installing: ServiceWorker | null = null;

    function offer() {
      if (!disposed && Date.now() >= deferredUntil.current) setAvailable(true);
    }

    function installed() {
      if (installing?.state === 'installed' && registration.current?.active) offer();
    }

    function trackWorker() {
      installing?.removeEventListener('statechange', installed);
      installing = registration.current?.installing ?? null;
      installing?.addEventListener('statechange', installed);
      if (registration.current?.waiting) offer();
    }

    let registering = false;
    function register() {
      if (registering || !('serviceWorker' in navigator)) return;
      registering = true;
      navigator.serviceWorker.register('/sw.js?v=' + process.env.NEXT_PUBLIC_SADEEM_BUILD, { scope: '/', updateViaCache: 'none' })
        .then((reg) => {
          if (disposed) return;
          registration.current = reg;
          reg.addEventListener('updatefound', trackWorker);
          trackWorker();
        })
        .catch((error) => console.warn('Sadeem service worker registration failed', error))
        .finally(() => { registering = false; });
    }

    async function check() {
      if (checking || document.hidden || !navigator.onLine) return;
      checking = true;
      const reg = registration.current;
      if (!reg) register();
      else if (reg.waiting) offer();
      else if (!reg.installing) void reg.update().catch(() => {});
      try {
        if (await fetchVersion() !== process.env.NEXT_PUBLIC_SADEEM_BUILD) offer();
      } catch {
        // A failed network probe should not interrupt browsing.
      } finally {
        checking = false;
      }
    }

    let timer: number | undefined;
    const cancelStartup = schedulePwaStartup(() => {
      register();
      void check();
      timer = window.setInterval(check, checkInterval);
      document.addEventListener('visibilitychange', check);
      window.addEventListener('online', check);
    });
    return () => {
      disposed = true;
      cancelStartup();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('online', check);
      registration.current?.removeEventListener('updatefound', trackWorker);
      installing?.removeEventListener('statechange', installed);
    };
  }, []);

  if (!available || isTransactionalPath(pathname) || pathname.startsWith('/auth') ||
      pathname.startsWith('/driver/tasks') || pathname === '/launch') return null;

  async function refresh() {
    const url = location.href;
    setBusy(true);
    setFailed(false);
    try {
      await fetchVersion();
      await activateWaitingWorker(registration.current?.waiting);
      // Do not refresh a different screen if the user navigated during activation.
      if (location.href === url && navigator.onLine && !document.hidden) location.reload();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  function later() {
    deferredUntil.current = Date.now() + checkInterval;
    setAvailable(false);
    setFailed(false);
  }

  return (
    <aside data-update="available" aria-label="تحديث سديم"
      className="peer fixed inset-x-3 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] min-[801px]:bottom-5 z-40 mx-auto max-w-sm rounded-2xl border border-brand-border bg-white p-4 text-sm text-brand-dark shadow-lg">
      <div role="status" className="flex items-center gap-2 font-bold">
        <RefreshCw aria-hidden size={17} className="text-brand-primary" />
        {failed ? 'تعذّر التحديث، حاول مرة أخرى' : 'تحديث جديد لسديم'}
      </div>
      <p className="mt-1 text-brand-muted">سيُعاد تحميل الصفحة. احفظ تغييراتك أولًا.</p>
      <div className="mt-3 flex gap-2">
        <button type="button" disabled={busy} onClick={refresh} className="min-h-11 rounded-xl bg-brand-primary px-4 font-bold text-white disabled:opacity-60">
          {busy ? 'جارٍ التحديث…' : 'تحديث الآن'}
        </button>
        <button type="button" disabled={busy} onClick={later} className="min-h-11 px-4">لاحقًا</button>
      </div>
    </aside>
  );
}

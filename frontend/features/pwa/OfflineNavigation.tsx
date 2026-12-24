'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { useCart } from '@/context/CartContext';
import { offlineRoutes } from './offlineRoutes';
import { offlineOwner, saveOffline } from './offlinePages';

const customerRoute = /^\/(?:orders|tracking|cart|account\/wallet)$/;

export function OfflineNavigation() {
  const { user, isLoading } = useAuth();
  const { items, status } = useCart();
  const pathname = usePathname();
  const [offline, setOffline] = useState(false);
  const owner = !user ? 'guest' : user.role === 'customer' ? 'customer:' + user.id : null;

  useEffect(() => {
    if (isLoading || status !== 'ready' || !owner) return;
    saveOffline('cart', owner, items);
  }, [isLoading, items, status, owner]);

  useEffect(() => {
    if (pathname === '/offline-view') return;
    function onStorage(event: StorageEvent) {
      if (event.key === offlineOwner) location.reload();
    }
    let navigating = false;
    let reconnectTimer: number | undefined;
    function update() {
      window.clearTimeout(reconnectTimer);
      setOffline(!navigator.onLine);
    }
    function restore() {
      navigating = false;
      update();
    }
    function reconnect() {
      update();
      // Chrome can briefly signal online while handing off an offline navigation.
      if (navigating || !customerRoute.test(location.pathname)) return;
      reconnectTimer = window.setTimeout(() => {
        if (!navigating && navigator.onLine && location.pathname === pathname) location.reload();
      }, 250);
    }
    function navigate(event: MouseEvent) {
      if (navigator.onLine || !navigator.serviceWorker?.controller || event.button !== 0 ||
          event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element && event.target.closest('a');
      if (!link || link.target || link.origin !== location.origin || !offlineRoutes.test(link.pathname)) return;
      event.preventDefault();
      event.stopPropagation();
      navigating = true;
      window.clearTimeout(reconnectTimer);
      location.assign(link.href);
    }
    update();
    window.addEventListener('pageshow', restore);
    window.addEventListener('offline', update);
    window.addEventListener('online', reconnect);
    window.addEventListener('storage', onStorage);
    document.addEventListener('click', navigate, true);
    return () => {
      window.clearTimeout(reconnectTimer);
      window.removeEventListener('pageshow', restore);
      window.removeEventListener('offline', update);
      window.removeEventListener('online', reconnect);
      window.removeEventListener('storage', onStorage);
      document.removeEventListener('click', navigate, true);
    };
  }, [pathname]);

  if (!offline || !navigator.serviceWorker?.controller || pathname === '/offline-view' ||
      pathname.startsWith('/driver') || pathname.startsWith('/checkout') || pathname.startsWith('/auth') ||
      pathname.startsWith('/merchant') || pathname.startsWith('/admin')) return null;
  return (
    <div className="offline-notice" role="status">
      <span>بدون اتصال بالإنترنت</span>
      <button type="button" className="underline p-2" onClick={() => location.reload()}>إعادة المحاولة</button>
    </div>
  );
}

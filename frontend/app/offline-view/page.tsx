'use client';

import { useEffect, useState } from 'react';
import { fetchVersion } from '@/features/pwa/appUpdate';
import { offlineRoutes } from '@/features/pwa/offlineRoutes';
import { StorefrontFrame } from '@/components/layout/AppShell';
import { DriverShell } from '@/features/driver/components/DriverShell';
import { HeroSlider } from '@/components/home/HeroSlider';
import { ShoppingMenu } from '@/components/layout/ShoppingMenu';
import { WalletLayout } from '@/features/wallet/components/WalletLayout';
import { OfflineUnavailable } from '@/features/pwa/OfflineUnavailable';
import ExplorePage from '../explore/page';
import WishlistPage from '../wishlist/page';
import OrdersPage from '../orders/page';
import TrackingPage from '../tracking/page';
import CartPage from '../cart/page';
import DriverTasksPage from '../driver/page';
import DriverTaskDetailsPage from '../driver/tasks/[id]/page';
import { BalanceCard } from '@/features/wallet/components/BalanceCard';
import { OfflineContext, type OfflineData } from '@/features/pwa/OfflineContext';
import { offlineOwner, readOffline } from '@/features/pwa/offlinePages';
import { getCachedDriverTasks, setDriverStorageOwner } from '@/features/driver/services/driverStorage';

function destination() {
  const from = new URLSearchParams(location.search).get('from') || '/launch';
  const [path, query] = from.split('?');
  if (!offlineRoutes.test(path)) return '/launch';
  return path === '/tracking' && /^orderId=[\w-]+$/.test(query) ? path + '?' + query : path;
}

async function loadDevice(owner: string) {
  const driver = readOffline('driver', owner);
  const tasks = driver ? await getCachedDriverTasks(owner.slice('courier:'.length)) : undefined;
  const orders = readOffline('orders', owner);
  const cart = readOffline('cart', owner);
  const balance = readOffline('balance', owner);
  return { driver, orders, cart, balance, tasks, courier: owner.startsWith('courier:') };
}

export default function OfflineView() {
  const [route, setRoute] = useState('/launch');
  const [device, setDevice] = useState<Awaited<ReturnType<typeof loadDevice>>>();
  const [unavailable, setUnavailable] = useState(false);
  useEffect(() => {
    // Only the worker's network-failure response has this marker.
    const resume = () => {
      document.body.hidden = true;
      location.replace(destination());
    };
    if (!document.querySelector('meta[name="sadeem-offline"]')) {
      resume();
      return;
    }
    let active = true;
    // A network outage may not change navigator.onLine (e.g. Wi-Fi without internet).
    async function checkConnection() {
      if (document.hidden || !navigator.onLine) return;
      try {
        await fetchVersion();
        if (active) resume();
      } catch { /* Still unreachable. */ }
    }
    const timer = window.setInterval(checkConnection, 15000);
    document.addEventListener('visibilitychange', checkConnection);
    let owner = '';
    try { owner = localStorage.getItem(offlineOwner) || ''; } catch { /* private mode */ }
    void loadDevice(owner).then(result => {
      if (!active) return;
      if (result.driver) setDriverStorageOwner(owner.slice('courier:'.length));
      setRoute(destination());
      setDevice(result);
    });
    function changed(event: StorageEvent) {
      if (event.key === null || event.key === offlineOwner) {
        active = false;
        setDriverStorageOwner(null);
        setDevice(undefined);
        setUnavailable(true);
      }
    }
    function navigate(event: MouseEvent) {
      const link = event.target instanceof Element && event.target.closest('a');
      if (!link || link.origin !== location.origin || link.hash === '#main-content') return;
      event.preventDefault();
      event.stopPropagation();
      if (!offlineRoutes.test(link.pathname)) return;
      const from = link.pathname + (link.pathname === '/tracking' ? link.search : '');
      if (from !== destination()) {
        history.pushState(null, '', '/offline-view?from=' + encodeURIComponent(from));
        changePage();
      }
    }
    function changePage() {
      setRoute(destination());
      window.scrollTo(0, 0);
    }
    function placeholder(event: Event) {
      const image = event.target;
      if (image instanceof HTMLImageElement && !image.src.endsWith('/placeholder_product.svg')) {
        image.removeAttribute('srcset');
        image.src = '/placeholder_product.svg';
      }
    }
    document.addEventListener('error', placeholder, true);
    function restore(event: PageTransitionEvent) { if (event.persisted) resume(); }
    function hide() { document.body.hidden = true; }
    window.addEventListener('popstate', changePage);
    window.addEventListener('pageshow', restore);
    window.addEventListener('pagehide', hide);
    window.addEventListener('storage', changed);
    window.addEventListener('online', resume);
    document.addEventListener('click', navigate, true);
    return () => {
      active = false;
      setDriverStorageOwner(null);
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', checkConnection);
      window.removeEventListener('popstate', changePage);
      window.removeEventListener('pageshow', restore);
      window.removeEventListener('pagehide', hide);
      window.removeEventListener('storage', changed);
      window.removeEventListener('online', resume);
      document.removeEventListener('click', navigate, true);
      document.removeEventListener('error', placeholder, true);
    };
  }, []);

  if (!device) return <p className="p-6">{unavailable ? 'تغيّر الحساب. أعد فتح سديم.' : 'جارٍ فتح سديم…'}</p>;
  const { driver, orders, cart, balance, tasks } = device;
  const url = new URL(route, location.origin);
  const path = route === '/launch' ? (device.courier ? '/driver' : '/') : url.pathname;
  const isDriver = path.startsWith('/driver');
  const data: OfflineData = {
    path, tasks, taskId: path.split('/')[3], orders: orders?.value,
    orderId: url.searchParams.get('orderId') || undefined, cart: cart?.value, balance: balance?.value,
  };
  const selected = path === '/orders' || path === '/tracking' ? orders :
    path === '/cart' ? cart : path === '/account/wallet' ? balance :
    isDriver && path !== '/driver/balance' ? driver : undefined;
  return (
    <OfflineContext.Provider value={data}>
      <div className="offline-notice" role="status">
        <span className="leading-4">بدون اتصال
          {selected && <span className="block sm:inline sm:ms-2 text-[11px]">
            آخر تحديث {new Date(selected.saved).toLocaleString('ar-PS', { dateStyle: 'short', timeStyle: 'short' })}
          </span>}
        </span>
        <button className="underline p-2 shrink-0" onClick={() => location.replace(destination())}>إعادة المحاولة</button>
      </div>
      {isDriver ? (
        <DriverShell>
          {path === '/driver/balance' ? <OfflineUnavailable>اتصل بالإنترنت لعرض رصيد المندوب.</OfflineUnavailable>
            : !driver ? <OfflineUnavailable>افتح مهامك عند الاتصال لحفظها على هذا الجهاز.</OfflineUnavailable>
            : <>
              <p className="mb-3 text-sm">تُحفظ الإجراءات على الجهاز. افتح بوابة المندوب عند الاتصال للمزامنة.</p>
              {data.taskId ? <DriverTaskDetailsPage key={path} /> : <DriverTasksPage />}
            </>}
        </DriverShell>
      ) : (
        <StorefrontFrame pathname={path} offline>
          <CustomerContent key={route} data={data} />
        </StorefrontFrame>
      )}
    </OfflineContext.Provider>
  );
}

function CustomerContent({ data }: { data: OfflineData }) {
  switch (data.path) {
    case '/': return (
      <main className="min-h-screen bg-[var(--brand-bg)] pb-12">
        <HeroSlider />
        <OfflineUnavailable>اتصل بالإنترنت لعرض المنتجات والعروض الحالية.</OfflineUnavailable>
      </main>
    );
    case '/explore': return <ExplorePage />;
    case '/wishlist': return <WishlistPage />;
    case '/cart': return <CartPage />;
    case '/orders': return <OrdersPage />;
    case '/tracking': return data.orders && data.orderId ? <TrackingPage /> : <OrdersPage />;
    case '/account': return (
      <main className="w-full max-w-2xl mx-auto px-4 py-6 space-y-5">
        <h1 className="font-alexandria text-xl font-bold">حسابي</h1>
        <ShoppingMenu offline />
        <OfflineUnavailable>اتصل بالإنترنت لعرض بيانات الحساب وتعديلها.</OfflineUnavailable>
      </main>
    );
    case '/account/wallet': return (
      <WalletLayout>
        <aside className="lg:col-span-4 space-y-3">
          {data.balance && <BalanceCard {...data.balance} />}
        </aside>
        <div className="lg:col-span-8">
          <OfflineUnavailable>{data.balance
            ? 'هذا آخر رصيد محفوظ. اتصل بالإنترنت للتحقق من الرصيد الحالي وإجراء العمليات.'
            : 'افتح المحفظة عند الاتصال لحفظ رصيدك على هذا الجهاز.'}</OfflineUnavailable>
        </div>
      </WalletLayout>
    );
    default: return <OfflineUnavailable>اتصل بالإنترنت لعرض تفاصيل {data.path.startsWith('/store/') ? 'المتجر' : 'المنتج'}.</OfflineUnavailable>;
  }
}

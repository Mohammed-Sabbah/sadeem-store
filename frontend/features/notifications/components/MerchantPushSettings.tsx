'use client';

import { useEffect, useState } from 'react';
import { BellRing } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { getRequest, postRequest } from '@/shared/lib/coreApi';
import { PUSH_OWNER, releaseMerchantPush } from '../services/pushLifecycle';

const path = '/api/notifications/push';

function applicationServerKey(key: string) {
  const binary = atob(key.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(binary, char => char.charCodeAt(0));
}

export function MerchantPushSettings() {
  const { user } = useAuth();
  if (!user || user.role !== 'merchant') return null;
  return <DeviceSettings key={user.id} account={user.id} />;
}

function DeviceSettings({ account }: { account: string }) {
  const [key, setKey] = useState('');
  const [subscription, setSubscription] = useState<PushSubscription | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [help, setHelp] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      const config = await getRequest<{ publicKey: string | null }>(path, { cache: 'no-store' });
      const publicKey = config.data?.publicKey;
      if (!active || !publicKey) return;
      const ios = /iPhone|iPad|iPod/.test(navigator.userAgent)
        || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      if (ios && !window.matchMedia('(display-mode: standalone)').matches) {
        setHelp('أضف سديم إلى الشاشة الرئيسية من قائمة المشاركة في Safari، ثم افتحه من الأيقونة لتفعيل الإشعارات.');
        return;
      }
      if (!('Notification' in window && 'PushManager' in window && 'serviceWorker' in navigator)) {
        setHelp('هذا المتصفح لا يدعم إشعارات الطلبات في الخلفية.');
        return;
      }
      if (Notification.permission === 'denied') {
        setHelp('اسمح بإشعارات سديم من إعدادات الجهاز أو المتصفح، ثم أعد تحميل الصفحة.');
        return;
      }
      const registration = await navigator.serviceWorker.ready;
      if (!active) return;
      const current = await registration.pushManager.getSubscription();
      if (current && active && localStorage.getItem(PUSH_OWNER) === account) {
        const result = await postRequest(path, current.toJSON());
        if (active && result.success) setSubscription(current);
      }
      if (active) setKey(publicKey);
    }
    if (process.env.NODE_ENV === 'production') {
      void load().catch(() => { if (active) setHelp('تعذّر التحقق من إعدادات الإشعارات. أعد تحميل الصفحة.'); });
    }
    return () => { active = false; };
  }, [account]);

  async function run(action: 'enable' | 'disable' | 'test') {
    setBusy(true);
    setMessage('');
    try {
      if (action === 'enable') {
        // iOS requires requestPermission directly in the user gesture.
        if (await Notification.requestPermission() !== 'granted') {
          setMessage('لتلقّي التنبيهات، اسمح بإشعارات سديم من إعدادات المتصفح أو الجهاز.');
          return;
        }
        const { pushManager } = await navigator.serviceWorker.ready;
        const previous = await pushManager.getSubscription();
        if (previous) await previous.unsubscribe();
        localStorage.setItem(PUSH_OWNER, account);
        const next = await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: applicationServerKey(key) });
        if (localStorage.getItem(PUSH_OWNER) !== account) {
          await next.unsubscribe();
          return;
        }
        const result = await postRequest(path, next.toJSON());
        if (!result.success) {
          await releaseMerchantPush();
          throw new Error();
        }
        setSubscription(next);
      } else if (subscription) {
        const result = await postRequest(path + (action === 'test' ? '/test' : '/remove'), { endpoint: subscription.endpoint });
        if (!result.success) throw new Error();
        if (action === 'test') setMessage('أُرسل إشعار تجريبي. تحقّق من إشعارات الجهاز.');
        else {
          await releaseMerchantPush();
          setSubscription(null);
        }
      }
    } catch {
      setMessage('تعذّر تنفيذ الطلب. تحقّق من الاتصال وإذن الإشعارات وحاول مجددًا.');
    } finally {
      setBusy(false);
    }
  }

  if (!key && !help) return null;
  return (
    <section aria-label="إشعارات الطلبات" className="flex flex-wrap items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 text-xs">
      <BellRing size={20} aria-hidden className="text-[var(--primary)]" />
      <div className="min-w-44 flex-1">
        <strong className="text-sm">إشعارات الطلبات</strong>
        <p className="mt-1 leading-5 text-[var(--muted)]">{help || (subscription ? 'مفعّلة على هذا الجهاز' : 'تلقَّ إشعارًا عند وصول طلب جديد حتى لو كان سديم مغلقًا.')}</p>
        <span role="status">{message}</span>
      </div>
      {!help && (
        <div className="flex gap-3">
          <button type="button" disabled={busy} onClick={() => void run(subscription ? 'test' : 'enable')}
            className="min-h-11 rounded-lg bg-[var(--primary)] px-4 font-bold text-[var(--palette-on-primary)] disabled:opacity-60">
            {subscription ? 'إرسال إشعار تجريبي' : 'تفعيل الإشعارات'}
          </button>
          {subscription && <button type="button" disabled={busy} onClick={() => void run('disable')}>إيقاف</button>}
        </div>
      )}
    </section>
  );
}

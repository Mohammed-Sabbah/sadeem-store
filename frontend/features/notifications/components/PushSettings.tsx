'use client';

import { useEffect, useRef, useState } from 'react';
import { BellRing } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { getRequest, postRequest } from '@/shared/lib/coreApi';
import {
  PUSH_OWNER,
  PUSH_UPDATED_EVENT,
  applicationServerKey,
  hasSyncedPushInSession,
  markSyncedPushInSession,
  releaseDevicePush,
  restoreDevicePush,
  setPushPreference,
} from '../services/pushLifecycle';

const path = '/api/notifications/push';

const topics = {
  merchant: { title: 'إشعارات الطلبات', description: 'تلقَّ إشعارًا عند وصول طلب جديد حتى لو كان سديم مغلقًا.' },
  courier: { title: 'إشعارات التوصيل', description: 'تلقَّ إشعارًا عند إسناد مهمة إليك أو إلغائها.' },
  customer: { title: 'إشعارات الطلبات والمحفظة', description: 'تابع حالة طلباتك واعتماد شحن محفظتك على هذا الجهاز.' },
};
type PushRole = keyof typeof topics;

export function PushSettings({ role }: { role: PushRole }) {
  const { user } = useAuth();
  if (!user || user.role !== role || user.status !== 'active') return null;
  return <DeviceSettings key={user.id} account={user.id} role={role} />;
}

function DeviceSettings({ account, role }: { account: string; role: PushRole }) {
  const { title, description } = topics[role];
  const [key, setKey] = useState('');
  const [subscription, setSubscription] = useState<PushSubscription | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [help, setHelp] = useState('');
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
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
        setHelp('هذا المتصفح لا يدعم الإشعارات في الخلفية.');
        return;
      }
      if (Notification.permission === 'denied') {
        setHelp('اسمح بإشعارات سديم من إعدادات الجهاز أو المتصفح، ثم أعد تحميل الصفحة.');
        return;
      }
      await restoreDevicePush(account);
      if (!active) return;
      const registration = await navigator.serviceWorker.ready;
      if (!active) return;
      const current = await registration.pushManager.getSubscription();
      if (current && active && Notification.permission === 'granted') {
        let owner: string | null = null;
        try { owner = localStorage.getItem(PUSH_OWNER); } catch {}
        if (owner === account) {
          setPushPreference(account, true);
          setSubscription(current);
          if (!hasSyncedPushInSession(account, current.endpoint)) {
            const result = await postRequest(path, current.toJSON());
            if (!active) return;
            if (result.success) {
              markSyncedPushInSession(account, current.endpoint);
            } else if (result.statusCode === 409) {
              try { localStorage.removeItem(PUSH_OWNER); } catch {}
              markSyncedPushInSession(account);
              setSubscription(null);
            }
          }
        } else if (!owner) {
          const result = await postRequest(path, current.toJSON());
          if (!active) return;
          if (result.success) {
            try { localStorage.setItem(PUSH_OWNER, account); } catch {}
            setPushPreference(account, true);
            markSyncedPushInSession(account, current.endpoint);
            setSubscription(current);
          }
        }
      }
      if (active) setKey(publicKey);
    }
    if (process.env.NODE_ENV === 'production') {
      void load().catch(() => { if (active) setHelp('تعذّر التحقق من إعدادات الإشعارات. أعد تحميل الصفحة.'); });
    }
    function handleUpdated(event: Event) {
      const detail = (event as CustomEvent<{ accountId?: string }>).detail;
      if (detail?.accountId === account && process.env.NODE_ENV === 'production') {
        void load().catch(() => {});
      }
    }
    window.addEventListener(PUSH_UPDATED_EVENT, handleUpdated);
    return () => {
      active = false;
      mounted.current = false;
      window.removeEventListener(PUSH_UPDATED_EVENT, handleUpdated);
    };
  }, [account]);

  async function run(action: 'enable' | 'disable') {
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
        if (!mounted.current) return;
        if (previous) await previous.unsubscribe();
        if (!mounted.current) return;
        localStorage.setItem(PUSH_OWNER, account);
        const next = await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: applicationServerKey(key) });
        if (localStorage.getItem(PUSH_OWNER) !== account) {
          await next.unsubscribe();
          return;
        }
        const result = await postRequest(path, next.toJSON());
        if (!result.success) {
          if (localStorage.getItem(PUSH_OWNER) === account) await releaseDevicePush();
          throw new Error();
        }
        markSyncedPushInSession(account, next.endpoint);
        setPushPreference(account, true);
        setSubscription(next);
      } else if (subscription) {
        const result = await postRequest(path + '/remove', { endpoint: subscription.endpoint });
        if (!result.success) throw new Error();
        if (localStorage.getItem(PUSH_OWNER) === account) await releaseDevicePush();
        markSyncedPushInSession(account);
        setPushPreference(account, false);
        setSubscription(null);
      }
    } catch {
      setMessage('تعذّر تنفيذ الطلب. تحقّق من الاتصال وإذن الإشعارات وحاول مجددًا.');
    } finally {
      setBusy(false);
    }
  }

  if (!key && !help) return null;
  return (
    <section aria-label={title} className="flex flex-wrap items-center gap-3 rounded-2xl border border-[var(--brand-border)] bg-[var(--brand-surface)] p-4 text-xs">
      <BellRing size={20} aria-hidden className="text-[var(--brand-primary)]" />
      <div className="min-w-44 flex-1">
        <strong className="text-sm">{title}</strong>
        <p className="mt-1 leading-5 text-[var(--brand-muted)]">{help || (subscription ? 'مفعّلة على هذا الجهاز' : description)}</p>
        <span role="status">{message}</span>
      </div>
      {!help && (
        <div className="flex gap-3">
          <button type="button" disabled={busy} onClick={() => void run(subscription ? 'disable' : 'enable')}
            className="min-h-11 rounded-lg bg-[var(--brand-primary)] px-4 font-bold text-white disabled:opacity-60">
            {subscription ? 'إيقاف الإشعارات' : 'تفعيل الإشعارات'}
          </button>
        </div>
      )}
    </section>
  );
}

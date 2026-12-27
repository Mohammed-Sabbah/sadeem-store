import { getRequest, postRequest } from '@/shared/lib/coreApi';

// Keep the legacy marker name to preserve existing seller subscriptions across updates.
export const PUSH_OWNER = 'sadeem:merchant-push-owner';
const PUSH_ENDPOINT = '/api/notifications/push';
const PUSH_SYNC_KEY = 'sadeem:push-synced';
const PUSH_PREF_PREFIX = 'sadeem:push-pref:';

let restoreInFlight: { accountId: string; promise: Promise<void> } | null = null;
let releaseInFlight: Promise<void> | null = null;
let authGeneration = 0;

export function applicationServerKey(key: string) {
  const binary = atob(key.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(binary, char => char.charCodeAt(0));
}

export function hasSyncedPushInSession(account: string, endpoint: string) {
  try {
    return sessionStorage.getItem(PUSH_SYNC_KEY) === `${account}:${endpoint}`;
  } catch {
    return false;
  }
}

export function markSyncedPushInSession(account: string, endpoint?: string) {
  try {
    if (endpoint) sessionStorage.setItem(PUSH_SYNC_KEY, `${account}:${endpoint}`);
    else sessionStorage.removeItem(PUSH_SYNC_KEY);
  } catch {
    // Storage may be unavailable in restricted browser contexts.
  }
}

export const PUSH_UPDATED_EVENT = 'sadeem:push-updated';

function notifyPushUpdated(accountId: string) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(PUSH_UPDATED_EVENT, { detail: { accountId } }));
  }
}

export function getPushPreference(account: string) {
  try {
    return localStorage.getItem(PUSH_PREF_PREFIX + account) === 'enabled';
  } catch {
    return false;
  }
}

export function setPushPreference(account: string, enabled: boolean) {
  try {
    if (enabled) localStorage.setItem(PUSH_PREF_PREFIX + account, 'enabled');
    else localStorage.removeItem(PUSH_PREF_PREFIX + account);
  } catch {
    // Storage may be unavailable in restricted browser contexts.
  }
}

export function releaseDevicePush(nextUserId?: string) {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return Promise.resolve();
  const run = (async () => {
    try {
      const previous = localStorage.getItem(PUSH_OWNER);
      if (!nextUserId || (previous && previous !== nextUserId)) authGeneration++;
      if (!previous || previous === nextUserId) return;
      localStorage.removeItem(PUSH_OWNER);
      markSyncedPushInSession(previous);
      const registration = await navigator.serviceWorker.getRegistration('/');
      if (!registration || localStorage.getItem(PUSH_OWNER)) return;
      const subscription = await registration.pushManager.getSubscription();
      if (localStorage.getItem(PUSH_OWNER)) return;
      await Promise.allSettled([
        subscription?.unsubscribe(),
        registration.getNotifications().then(entries => {
          entries.filter(entry => entry.tag.startsWith('sadeem-')).forEach(entry => entry.close());
        }),
      ]);
    } catch {
      // A missing registration or blocked storage must never prevent logout.
    }
  })();
  const tracked = run.finally(() => {
    if (releaseInFlight === tracked) releaseInFlight = null;
  });
  releaseInFlight = tracked;
  return tracked;
}

export function restoreDevicePush(accountId: string): Promise<void> {
  if (
    process.env.NODE_ENV !== 'production' ||
    typeof window === 'undefined' ||
    !('Notification' in window && 'PushManager' in window && 'serviceWorker' in navigator) ||
    Notification.permission !== 'granted' ||
    !getPushPreference(accountId)
  ) {
    return Promise.resolve();
  }
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (ios && !window.matchMedia('(display-mode: standalone)').matches) {
    return Promise.resolve();
  }
  if (restoreInFlight?.accountId === accountId) {
    return restoreInFlight.promise;
  }

  const generation = authGeneration;
  const promise = (async () => {
    try {
      if (releaseInFlight) await releaseInFlight;
      if (generation !== authGeneration || !getPushPreference(accountId)) return;

      const registration = await navigator.serviceWorker.ready;
      if (generation !== authGeneration) return;

      const existing = await registration.pushManager.getSubscription();
      if (existing) {
        const currentOwner = localStorage.getItem(PUSH_OWNER);
        if (currentOwner === accountId && hasSyncedPushInSession(accountId, existing.endpoint)) {
          return;
        }
        const res = await postRequest(PUSH_ENDPOINT, existing.toJSON());
        if (generation !== authGeneration) return;
        if (res.success) {
          localStorage.setItem(PUSH_OWNER, accountId);
          markSyncedPushInSession(accountId, existing.endpoint);
          notifyPushUpdated(accountId);
          return;
        }
        if (res.statusCode !== 409) return;
        await existing.unsubscribe();
        if (generation !== authGeneration) return;
      }

      const config = await getRequest<{ publicKey: string | null }>(PUSH_ENDPOINT, { cache: 'no-store' });
      const publicKey = config.data?.publicKey;
      if (!publicKey || generation !== authGeneration || !getPushPreference(accountId)) return;

      const next = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: applicationServerKey(publicKey),
      });
      if (generation !== authGeneration) {
        await next.unsubscribe();
        return;
      }
      const saved = await postRequest(PUSH_ENDPOINT, next.toJSON());
      if (!saved.success || generation !== authGeneration) {
        if (!saved.success) await next.unsubscribe().catch(() => {});
        return;
      }
      localStorage.setItem(PUSH_OWNER, accountId);
      markSyncedPushInSession(accountId, next.endpoint);
      notifyPushUpdated(accountId);
    } catch {
      // Background restore must never interrupt login or navigation.
    } finally {
      if (restoreInFlight?.accountId === accountId) restoreInFlight = null;
    }
  })();

  restoreInFlight = { accountId, promise };
  return promise;
}

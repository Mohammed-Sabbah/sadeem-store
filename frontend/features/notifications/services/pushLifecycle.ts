// Keep the legacy marker name to preserve existing seller subscriptions across updates.
export const PUSH_OWNER = 'sadeem:merchant-push-owner';

export async function releaseDevicePush(nextUserId?: string) {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  try {
    const previous = localStorage.getItem(PUSH_OWNER);
    if (!previous || previous === nextUserId) return;
    localStorage.removeItem(PUSH_OWNER);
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
}

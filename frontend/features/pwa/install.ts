type Device = Pick<Navigator, 'userAgent' | 'platform' | 'maxTouchPoints'> & { standalone?: boolean };

export function installMode(device: Device, standalone: boolean) {
  if (standalone || device.standalone === true) return 'installed';
  const ua = device.userAgent;
  const ios = /iPhone|iPad|iPod/i.test(ua)
    || (device.platform === 'MacIntel' && device.maxTouchPoints > 1);
  const android = /Android/i.test(ua);
  if (/Instagram|FBAN|FBAV|FB_IAB|Messenger|TikTok|musical_ly|BytedanceWebview|Telegram|WhatsApp|; wv\)/i.test(ua)) {
    return ios ? 'embedded-ios' : android ? 'embedded-android' : 'embedded';
  }
  if (ios) return /Version\/.*Safari\//i.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua)
    ? 'safari' : 'ios';
  return android ? 'android' : 'browser';
}

export function isPublicInstallPage(path: string) {
  return path === '/' || path === '/explore' || /^\/(product|store)\/[a-f0-9]{24}$/i.test(path);
}

// Rebuild from public catalog fields only. Account and portal links fall back to home.
export function publicInstallUrl(current: URL, siteUrl: string) {
  const link = new URL('/', siteUrl);
  if (!isPublicInstallPage(current.pathname)) return link.href;
  link.pathname = current.pathname;
  for (const [key, value] of current.searchParams) {
    const campaign = /^utm_(source|medium|campaign|term|content|id)$/.test(key);
    const filter = current.pathname === '/explore' && ['q', 'category', 'type', 'tab', 'deals'].includes(key);
    if ((campaign || filter) && /^[\p{L}\p{M}\p{N} _.-]{1,100}$/u.test(value)) {
      link.searchParams.set(key, value);
    }
  }
  if (current.hash === '#main-content' ||
    (current.pathname.startsWith('/store/') && /^#store-section-[a-f0-9]{24}$/i.test(current.hash))) {
    link.hash = current.hash;
  }
  return link.href;
}

export async function copyInstallUrl(link: string) {
  try {
    await navigator.clipboard.writeText(link);
    return 'copied';
  } catch {
    return 'manual';
  }
}

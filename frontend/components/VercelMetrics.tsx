'use client';

import { Analytics } from '@vercel/analytics/next';
import { SpeedInsights } from '@vercel/speed-insights/next';

function cleanUrl<T extends { url: string }>(event: T) {
  const url = new URL(event.url, window.location.origin);
  url.search = '';
  url.hash = '';
  if (url.pathname !== '/merchant/products/new') {
    url.pathname = url.pathname.replace(/^\/(admin\/products|merchant\/products|driver\/tasks)\/[^/]+$/, '/$1/[id]');
  }
  return { ...event, url: url.href };
}

export function VercelMetrics() {
  return (
    <>
      <Analytics beforeSend={cleanUrl} />
      <SpeedInsights beforeSend={cleanUrl} />
    </>
  );
}

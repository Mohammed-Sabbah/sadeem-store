'use client';

import { timingLabel } from '@/features/orders/orderTiming';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/components/ui/toast';
import { NOTIFICATION_QUERY_KEYS } from '@/features/notifications/hooks/useNotifications';
import { useMerchantKeys } from '../queries/useMerchantKeys';
import { PENDING_ORDERS_QUERY, useMerchantOrders } from '../queries/useMerchantOrders';
import { createOrderAlertTracker } from './orderAlertTracker';

export function MerchantOrderAlert() {
  const router = useRouter();
  const { info } = useToast();
  const client = useQueryClient();
  const { owner, keys } = useMerchantKeys();
  const [tracker] = useState(createOrderAlertTracker);
  const audio = useRef<AudioContext | null>(null);
  // Passive observer only. The sidebar owns the polling interval.
  const { data } = useMerchantOrders(PENDING_ORDERS_QUERY, false);

  useEffect(() => {
    function unlock() {
      if (!window.AudioContext) return;
      try {
        audio.current ??= new AudioContext();
        if (audio.current.state !== 'running') void audio.current.resume().catch(() => {});
      } catch { /* Visual alerts still work when audio is blocked. */ }
    }
    window.addEventListener('click', unlock);
    window.addEventListener('keydown', unlock);
    return () => {
      window.removeEventListener('click', unlock);
      window.removeEventListener('keydown', unlock);
      void audio.current?.close();
      audio.current = null;
    };
  }, []);

  const announce = useCallback((ids: string[], timing?: string) => {
    if (!ids.length || document.visibilityState !== 'visible' || !document.hasFocus()) return;
    const url = ids.length === 1 ? '/merchant/orders?orderId=' + encodeURIComponent(ids[0]) : '/merchant/orders';
    info(ids.length === 1 ? 'وصلك طلب جديد' : 'وصلتك طلبات جديدة', timing ? 'بانتظار التجهيز · ' + timing : 'بانتظار التجهيز', {
      label: ids.length === 1 ? 'عرض الطلب' : 'عرض الطلبات',
      onClick: () => router.push(url),
    });
    const ctx = audio.current;
    if (ctx?.state !== 'running') return;
    const tone = ctx.createOscillator();
    const gain = ctx.createGain();
    const now = ctx.currentTime;
    tone.frequency.value = 880;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);
    tone.connect(gain).connect(ctx.destination);
    tone.start(now);
    tone.stop(now + 0.66);
  }, [info, router]);

  useEffect(() => {
    if (!data) return;
    const ids = tracker.observe(data.orders);
    const labels = data.orders.filter(order => ids.includes(order._id)).map(order => timingLabel(order.orderGroup));
    announce(ids, labels.join('، '));
  }, [data, announce, tracker]);

  useEffect(() => {
    if (!owner || !('serviceWorker' in navigator)) return;
    const receive = ({ data: event }: MessageEvent) => {
      if (event?.type !== 'STORE_NEW_ORDER' || event.recipientId !== owner.accountId ||
          typeof event.orderId !== 'string' || !tracker.accept(event.orderId)) return;
      announce([event.orderId], event.message);
      for (const queryKey of [keys.orders(), keys.dashboardRoot(), keys.collectingQueues(),
        NOTIFICATION_QUERY_KEYS.unreadCount(owner.accountId)]) {
        void client.invalidateQueries({ queryKey });
      }
    };
    navigator.serviceWorker.addEventListener('message', receive);
    return () => navigator.serviceWorker.removeEventListener('message', receive);
  }, [owner, keys, announce, client, tracker]);

  return null;
}

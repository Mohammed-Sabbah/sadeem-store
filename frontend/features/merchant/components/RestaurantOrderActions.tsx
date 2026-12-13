'use client';

import { useState } from 'react';
import { CheckCircle2, ChefHat, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { orderService } from '@/features/orders/services/order.service';
import type { BackendOrder } from '@/features/orders/types/order.types';
import { restaurantActionsForStatus } from './merchantOrderDisplay';

interface RestaurantOrderActionsProps {
  order: BackendOrder;
  onStatusUpdated: (orderId: string, nextStatus: BackendOrder['status']) => void;
  onError?: (message: string) => void;
}

export default function RestaurantOrderActions({
  order,
  onStatusUpdated,
  onError,
}: RestaurantOrderActionsProps) {
  const [loadingAction, setLoadingAction] = useState<'accept' | 'ready' | 'cancel' | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);

  const handleAccept = async () => {
    if (loadingAction) return;
    setLoadingAction('accept');
    const res = await orderService.acceptRestaurantOrder(order._id);
    setLoadingAction(null);
    if (res.success) {
      onStatusUpdated(order._id, res.data?.status || 'preparing');
    } else {
      onError?.(res.message || 'تعذر بدء تحضير الطلب');
    }
  };

  const handleMarkReady = async () => {
    if (loadingAction) return;
    setLoadingAction('ready');
    const res = await orderService.markRestaurantOrderReady(order._id);
    setLoadingAction(null);
    if (res.success) {
      onStatusUpdated(order._id, res.data?.status || 'ready');
    } else {
      onError?.(res.message || 'تعذر تحديد الطلب كجاهز');
    }
  };

  const handleCancelOrder = async () => {
    if (loadingAction) return;
    setLoadingAction('cancel');
    const res = await orderService.cancelRestaurantStoreOrder(order._id);
    setLoadingAction(null);
    setConfirmCancel(false);
    if (res.success) {
      onStatusUpdated(order._id, 'cancelled');
    } else {
      onError?.(res.message || 'تعذر إلغاء الطلب');
    }
  };

  const actions = restaurantActionsForStatus(order.status);

  if (actions.includes('accept')) {
    if (confirmCancel) {
      return (
        <div className="space-y-2 rounded-[10px] border border-brand-rose-border bg-brand-surface p-2.5">
          <p className="m-0 text-xs font-bold leading-5 text-brand-rose">إلغاء الطلب يعيد المبلغ إلى الزبون. تأكيد الإلغاء؟</p>
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant="danger"
              size="sm"
              className="w-full whitespace-normal px-2"
              disabled={loadingAction !== null}
              onClick={() => void handleCancelOrder()}
            >
              {loadingAction === 'cancel' ? 'جارٍ الإلغاء…' : 'تأكيد الإلغاء'}
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="w-full"
              disabled={loadingAction !== null}
              onClick={() => setConfirmCancel(false)}
            >
              تراجع
            </Button>
          </div>
        </div>
      );
    }

    return (
      <div className="grid grid-cols-2 gap-2">
        <Button
          type="button"
          size="sm"
          className="w-full whitespace-normal px-2"
          disabled={loadingAction !== null}
          onClick={() => void handleAccept()}
        >
          <ChefHat className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{loadingAction === 'accept' ? 'جارٍ التأكيد…' : 'قبول وبدء التحضير'}</span>
        </Button>
        <Button
          type="button"
          variant="danger"
          size="sm"
          className="w-full whitespace-normal px-2"
          disabled={loadingAction !== null}
          onClick={() => setConfirmCancel(true)}
        >
          <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>اعتذار / إلغاء</span>
        </Button>
      </div>
    );
  }

  if (actions.includes('ready')) {
    return (
      <Button
        type="button"
        variant="trust"
        size="sm"
        className="w-full whitespace-normal"
        disabled={loadingAction !== null}
        onClick={() => void handleMarkReady()}
      >
        <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{loadingAction === 'ready' ? 'جارٍ التحديث…' : 'الطلب جاهز للتوصيل'}</span>
      </Button>
    );
  }

  return null;
}

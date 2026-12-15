'use client';

import { useRef, useState } from 'react';
import { CheckCircle2, ChefHat, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { orderService } from '@/features/orders/services/order.service';
import type { BackendOrder } from '@/features/orders/types/order.types';
import { restaurantActionsForStatus } from './merchantOrderDisplay';

interface RestaurantOrderActionsProps {
  order: BackendOrder;
  disabled?: boolean;
  onStart: () => boolean;
  onSettled: (result: { success: boolean; message?: string }) => Promise<void>;
}

export default function RestaurantOrderActions({
  order,
  disabled,
  onStart,
  onSettled,
}: RestaurantOrderActionsProps) {
  const [loadingAction, setLoadingAction] = useState<'accept' | 'ready' | 'cancel' | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const lock = useRef(false);

  const execute = async (action: 'accept' | 'ready' | 'cancel') => {
    if (lock.current || disabled || !onStart()) return;
    lock.current = true;
    setLoadingAction(action);
    try {
      let result: { success: boolean; message?: string };
      try {
        result = action === 'accept' ? await orderService.acceptRestaurantOrder(order._id)
          : action === 'ready' ? await orderService.markRestaurantOrderReady(order._id)
          : await orderService.cancelRestaurantStoreOrder(order._id);
      } catch {
        result = { success: false, message: 'تعذر تأكيد العملية' };
      }
      await onSettled(result);
    } finally {
      lock.current = false;
      setLoadingAction(null);
      setConfirmCancel(false);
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
              disabled={disabled || loadingAction !== null}
              onClick={() => void execute('cancel')}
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
          disabled={disabled || loadingAction !== null}
          onClick={() => void execute('accept')}
        >
          <ChefHat className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{loadingAction === 'accept' ? 'جارٍ التأكيد…' : 'قبول وبدء التحضير'}</span>
        </Button>
        <Button
          type="button"
          variant="danger"
          size="sm"
          className="w-full whitespace-normal px-2"
          disabled={disabled || loadingAction !== null}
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
        disabled={disabled || loadingAction !== null}
        onClick={() => void execute('ready')}
      >
        <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{loadingAction === 'ready' ? 'جارٍ التحديث…' : 'الطلب جاهز للتوصيل'}</span>
      </Button>
    );
  }

  return null;
}

'use client';

import React, { useState } from 'react';
import { CheckCircle2, ChefHat, XCircle } from 'lucide-react';
import { orderService } from '@/features/orders/services/order.service';
import type { BackendOrder } from '@/features/orders/types/order.types';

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

  if (order.status === 'pending') {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void handleAccept()}
          disabled={loadingAction !== null}
          className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-60 inline-flex items-center gap-1.5"
        >
          <ChefHat className="w-3.5 h-3.5" />
          <span>{loadingAction === 'accept' ? 'جارٍ التأكيد...' : 'قبول وبدء التحضير'}</span>
        </button>

        {!confirmCancel ? (
          <button
            type="button"
            onClick={() => setConfirmCancel(true)}
            disabled={loadingAction !== null}
            className="px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold transition-colors cursor-pointer disabled:opacity-60 inline-flex items-center gap-1"
          >
            <XCircle className="w-3.5 h-3.5" />
            <span>اعتذار / إلغاء</span>
          </button>
        ) : (
          <div className="inline-flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void handleCancelOrder()}
              disabled={loadingAction !== null}
              className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              {loadingAction === 'cancel' ? 'جارٍ الإلغاء...' : 'تأكيد الإلغاء'}
            </button>
            <button
              type="button"
              onClick={() => setConfirmCancel(false)}
              disabled={loadingAction !== null}
              className="px-2 py-1.5 rounded-lg border border-brand-border bg-white text-xs font-bold text-brand-muted cursor-pointer"
            >
              تراجع
            </button>
          </div>
        )}
      </div>
    );
  }

  if (order.status === 'preparing') {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void handleMarkReady()}
          disabled={loadingAction !== null}
          className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-60 inline-flex items-center gap-1.5"
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>{loadingAction === 'ready' ? 'جارٍ التحديث...' : 'الطلب جاهز للتوصيل'}</span>
        </button>
      </div>
    );
  }

  return null;
}

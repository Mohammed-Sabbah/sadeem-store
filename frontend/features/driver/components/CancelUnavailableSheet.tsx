'use client';

import React, { useState } from 'react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { useToast } from '@/components/ui/toast';
import { useCancelUnavailableItem } from '../queries/useDriverQueries';
import type { DeliveryTaskItem } from '../types/driver.types';
import { formatShortId } from '../utils/driverFormatters';

interface CancelUnavailableSheetProps {
  taskId: string;
  taskItem: DeliveryTaskItem | null;
  onClose: () => void;
}

export function CancelUnavailableSheet({
  taskId,
  taskItem,
  onClose,
}: CancelUnavailableSheetProps) {
  return (
    <BottomSheet
      isOpen={Boolean(taskItem)}
      onClose={onClose}
      title={`إلغاء صنف غير متوفر (${
        taskItem?.orderNumber || (taskItem ? formatShortId(taskItem.orderId) : '')
      })`}
    >
      {taskItem ? (
        <CancelUnavailableForm
          key={taskItem.orderId}
          taskId={taskId}
          taskItem={taskItem}
          onClose={onClose}
        />
      ) : null}
    </BottomSheet>
  );
}

function CancelUnavailableForm({
  taskId,
  taskItem,
  onClose,
}: {
  taskId: string;
  taskItem: DeliveryTaskItem;
  onClose: () => void;
}) {
  const toast = useToast();
  const cancelMutation = useCancelUnavailableItem(taskId);
  const orderItems = taskItem.orderItems || [];
  const [variantId, setVariantId] = useState(() => orderItems[0]?.variantId || '');
  const [reason, setReason] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!variantId.trim()) {
      toast.error('يرجى اختيار الصنف غير المتوفر');
      return;
    }
    if (reason.trim().length < 3) {
      toast.error('يرجى كتابة سبب الإلغاء (3 أحرف على الأقل)');
      return;
    }

    cancelMutation.mutate(
      {
        orderId: taskItem.orderId,
        variantId: variantId.trim(),
        cancellationReason: reason.trim(),
      },
      {
        onSuccess: (res) => {
          if (res.success) {
            toast.success(
              res.offline
                ? res.message || 'تم حفظ الإلغاء محلياً للمزامنة'
                : 'تم تسجيل إلغاء الصنف غير المتوفر'
            );
            setVariantId('');
            setReason('');
            onClose();
          } else {
            toast.error(res.message || 'تعذر إلغاء الصنف');
          }
        },
        onError: () => {
          toast.error('حدث خطأ أثناء إلغاء الصنف');
        },
      }
    );
  };

  return (
      <form onSubmit={handleSubmit} className="space-y-4 font-almarai text-right">
        {orderItems.length > 0 ? (
          <div className="space-y-2">
            <label className="block text-xs font-bold text-[var(--brand-dark)]">
              اختر الصنف غير المتوفر في المتجر
            </label>
            <div className="space-y-1.5">
              {orderItems.map((oi) => {
                const selected = variantId === oi.variantId;
                return (
                  <button
                    key={oi.variantId}
                    type="button"
                    onClick={() => setVariantId(oi.variantId)}
                    className={`w-full text-right px-3.5 py-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      selected
                        ? 'border-brand-rose bg-brand-rose-soft/50 text-brand-rose font-bold'
                        : 'border-[var(--brand-border)] bg-white text-[var(--brand-dark)]'
                    }`}
                  >
                    <span className="truncate">{oi.productTitle}</span>
                    <span className="shrink-0 text-[11px] text-[var(--brand-muted)]">
                      الكمية: {oi.quantity}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-[var(--brand-dark)]">
              معرّف الصنف (Variant ID)
            </label>
            <input
              type="text"
              value={variantId}
              onChange={(e) => setVariantId(e.target.value)}
              placeholder="أدخل معرّف الصنف"
              dir="ltr"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--brand-border)] bg-white text-xs font-mono focus:outline-none focus:border-brand-primary"
            />
          </div>
        )}

        <div className="space-y-1.5">
          <label className="block text-xs font-bold text-[var(--brand-dark)]">
            سبب عدم التوفر
          </label>
          <textarea
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="مثال: الصنف نفد من المتجر"
            className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--brand-border)] bg-white text-xs focus:outline-none focus:border-brand-primary resize-none"
          />
        </div>

        <div className="flex items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-[42px] py-2.5 rounded-full border border-[var(--brand-border)] bg-white text-xs font-bold text-[var(--brand-muted)] hover:text-[var(--brand-dark)] cursor-pointer"
          >
            تراجع
          </button>
          <button
            type="submit"
            disabled={cancelMutation.isPending}
            className="flex-2 min-h-[42px] py-2.5 px-4 rounded-full bg-brand-rose text-white text-xs font-extrabold disabled:opacity-60 border-0 cursor-pointer"
          >
            {cancelMutation.isPending ? 'جارٍ الإلغاء...' : 'تأكيد إلغاء الصنف'}
          </button>
        </div>
      </form>
  );
}

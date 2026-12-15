'use client';

import React, { useMemo, useState } from 'react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { useToast } from '@/components/ui/toast';
import { IconCheck, IconLock, IconX } from '@/components/ui/icons';
import { useCompleteDriverTask } from '../queries/useDriverQueries';
import type {
  CompleteTaskItemInput,
  DeliveryTaskItem,
  DriverDeliveryTask,
} from '../types/driver.types';
import {
  formatShortId,
  formatTaskLocation,
  getPendingTaskItems,
  requiresOrderGroupIdForCompletion,
  requiresVerificationCode,
} from '../utils/driverFormatters';
import { useRegionCatalog } from '@/features/regions/hooks/useRegionCatalog';

interface CompleteTaskSheetProps {
  task: DriverDeliveryTask;
  isOpen: boolean;
  onClose: () => void;
}

export function CompleteTaskSheet({
  task,
  isOpen,
  onClose,
}: CompleteTaskSheetProps) {
  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      title="إتمام المهمة وتسجيل النتائج"
    >
      {isOpen ? (
        <CompleteTaskSheetForm key={task._id} task={task} onClose={onClose} />
      ) : null}
    </BottomSheet>
  );
}

function CompleteTaskSheetForm({
  task,
  onClose,
}: {
  task: DriverDeliveryTask;
  onClose: () => void;
}) {
  const { regions } = useRegionCatalog();
  const toast = useToast();
  const completeMutation = useCompleteDriverTask(task._id);
  const pendingItems = useMemo(() => getPendingTaskItems(task), [task]);
  const needsCode = requiresVerificationCode(task);
  const needsOrderGroup = requiresOrderGroupIdForCompletion(task);

  const orderGroupOptions = useMemo(() => {
    const groups = new Map<string, { id: string; label: string; items: DeliveryTaskItem[] }>();
    for (const item of pendingItems) {
      const gid = item.orderGroupId || '';
      if (!gid) continue;
      if (!groups.has(gid)) {
        const customerName = item.customer?.name || 'زبون';
        const orderRef = item.orderNumber || formatShortId(item.orderId);
        groups.set(gid, {
          id: gid,
          label: `${customerName} (${orderRef})`,
          items: [],
        });
      }
      groups.get(gid)!.items.push(item);
    }
    return Array.from(groups.values());
  }, [pendingItems]);

  const [selectedOrderGroupId, setSelectedOrderGroupId] = useState(
    () => orderGroupOptions[0]?.id || ''
  );
  const [outcomes, setOutcomes] = useState<Record<string, 'succeeded' | 'failed'>>(() => {
    const initial: Record<string, 'succeeded' | 'failed'> = {};
    for (const item of pendingItems) {
      initial[item.orderId] = 'succeeded';
    }
    return initial;
  });
  const [verificationCode, setVerificationCode] = useState('');

  const visibleItems = useMemo(() => {
    if (!needsOrderGroup || !selectedOrderGroupId) return pendingItems;
    const matching = pendingItems.filter(
      (item) => item.orderGroupId === selectedOrderGroupId
    );
    return matching.length > 0 ? matching : pendingItems;
  }, [needsOrderGroup, selectedOrderGroupId, pendingItems]);

  const handleToggleOutcome = (orderId: string, value: 'succeeded' | 'failed') => {
    setOutcomes((prev) => ({ ...prev, [orderId]: value }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const itemsPayload: CompleteTaskItemInput[] = visibleItems.map((item) => ({
      orderId: item.orderId,
      outcome: outcomes[item.orderId] || 'succeeded',
    }));

    const hasSucceededItem = itemsPayload.some((item) => item.outcome === 'succeeded');

    if (needsCode && hasSucceededItem && !/^\d{6}$/.test(verificationCode.trim())) {
      toast.error('يرجى إدخال كود التحقق المكون من 6 أرقام');
      return;
    }

    const resolvedGroupId =
      selectedOrderGroupId || visibleItems[0]?.orderGroupId || '';

    if (needsOrderGroup && !resolvedGroupId) {
      toast.error('تعذر تحديد مجموعة الطلب لهذه المهمة');
      return;
    }

    completeMutation.mutate(
      {
        items: itemsPayload,
        ...(needsCode && verificationCode.trim()
          ? { verificationCode: verificationCode.trim() }
          : {}),
        ...(needsOrderGroup && resolvedGroupId
          ? { orderGroupId: resolvedGroupId }
          : {}),
      },
      {
        onSuccess: (res) => {
          if (res.success) {
            toast.success(
              res.offline
                ? res.message || 'تم حفظ إتمام المهمة محلياً للمزامنة'
                : 'تم تسجيل نتائج المهمة بنجاح'
            );
            onClose();
          } else {
            toast.error(res.message || 'تعذر إتمام المهمة');
          }
        },
        onError: () => {
          toast.error('حدث خطأ أثناء إتمام المهمة');
        },
      }
    );
  };

  return (
      <form onSubmit={handleSubmit} className="space-y-4 font-almarai text-right">
        {/* If multiple OrderGroups exist in one LOCAL/FINAL task, let driver pick which customer */}
        {needsOrderGroup && orderGroupOptions.length > 1 && (
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-[var(--brand-dark)]">
              اختر الزبون المطلوب تسليم طلبه الآن
            </label>
            <div className="space-y-1.5">
              {orderGroupOptions.map((grp) => (
                <button
                  key={grp.id}
                  type="button"
                  onClick={() => setSelectedOrderGroupId(grp.id)}
                  className={`w-full text-right px-3.5 py-2.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                    selectedOrderGroupId === grp.id
                      ? 'border-brand-primary bg-brand-primary-soft/60 text-brand-primary'
                      : 'border-[var(--brand-border)] bg-white text-[var(--brand-dark)]'
                  }`}
                >
                  {grp.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Item Outcomes */}
        <div className="space-y-2.5">
          <p className="text-xs font-bold text-[var(--brand-muted)]">
            حدد حالة كل طلب:
          </p>
          {visibleItems.map((item) => {
            const current = outcomes[item.orderId] || 'succeeded';
            return (
              <div
                key={item.orderId}
                className="p-3 rounded-[16px] border border-[var(--brand-border)] bg-[var(--brand-bg)] space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[var(--brand-dark)]">
                    {item.orderNumber || `طلب ${formatShortId(item.orderId)}`}
                  </span>
                  <span className="text-[11px] text-[var(--brand-muted)] truncate max-w-[200px]">
                    {formatTaskLocation(item.destination, item.destinationDetails, regions)}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleToggleOutcome(item.orderId, 'succeeded')}
                    className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                      current === 'succeeded'
                        ? 'bg-brand-trust text-white border-brand-trust'
                        : 'bg-white text-[var(--brand-muted)] border-[var(--brand-border)]'
                    }`}
                  >
                    <IconCheck size={14} />
                    <span>تم بنجاح</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleOutcome(item.orderId, 'failed')}
                    className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                      current === 'failed'
                        ? 'bg-brand-rose text-white border-brand-rose'
                        : 'bg-white text-[var(--brand-muted)] border-[var(--brand-border)]'
                    }`}
                  >
                    <IconX size={14} />
                    <span>تعذر التسليم</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Verification Code (COLLECTING, HUB_TRANSFER, FINAL_DELIVERY, RESTAURANT_DIRECT) */}
        {needsCode && (
          <div className="space-y-1.5">
            <label className="flex items-center gap-1.5 text-xs font-bold text-[var(--brand-dark)]">
              <IconLock size={14} className="text-brand-primary" />
              <span>كود التحقق (6 أرقام)</span>
            </label>
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={verificationCode}
              onChange={(e) => setVerificationCode(e.target.value.replace(/\D/g, ''))}
              placeholder="000000"
              dir="ltr"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--brand-border)] bg-white text-sm font-extrabold tracking-[0.25em] text-center focus:outline-none focus:border-brand-primary"
            />
            <p className="text-[11px] text-[var(--brand-muted)]">
              {task.type === 'RESTAURANT_DIRECT'
                ? 'اطلب كود التحقق الخاص بطلب المطعم لإتمام التوصيل المباشر.'
                : needsOrderGroup
                ? 'اطلب كود التسليم النهائي من الزبون لإتمام التسليم.'
                : 'اطلب كود الاستلام من مسؤول مركز التجميع (Hub).'}
            </p>
          </div>
        )}

        {/* Actions */}
        <div className="flex items-center gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-[42px] py-2.5 rounded-full border border-[var(--brand-border)] bg-white text-xs font-bold text-[var(--brand-muted)] hover:text-[var(--brand-dark)] cursor-pointer"
          >
            إلغاء
          </button>
          <button
            type="submit"
            disabled={completeMutation.isPending}
            className="flex-2 min-h-[42px] py-2.5 px-4 rounded-full bg-brand-trust text-white text-xs font-extrabold hover:bg-brand-trust-deep disabled:opacity-60 transition-colors border-0 cursor-pointer"
          >
            {completeMutation.isPending ? 'جارٍ الحفظ...' : 'تأكيد وإتمام المهمة'}
          </button>
        </div>
      </form>
  );
}

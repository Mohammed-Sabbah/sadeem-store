'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { BrandLoader } from '@/components/ui/BrandLoader';
import { useToast } from '@/components/ui/toast';
import {
  IconCheck,
  IconChevronRight,
  IconMapPin,
  IconPhone,
} from '@/components/ui/icons';
import { CancelUnavailableSheet } from '@/features/driver/components/CancelUnavailableSheet';
import { CompleteTaskSheet } from '@/features/driver/components/CompleteTaskSheet';
import {
  useConfirmOrderPickup,
  useDriverTask,
  useStartDriverTask,
} from '@/features/driver/queries/useDriverQueries';
import type { DeliveryTaskItem } from '@/features/driver/types/driver.types';
import { useRegionCatalog } from '@/features/regions/hooks/useRegionCatalog';
import {
  canReportUnavailableItem,
  canStartTask,
  formatDateTime,
  formatMoney,
  formatShortId,
  formatTaskLocation,
  getItemOutcomeMeta,
  getPendingTaskItems,
  getTaskStatusMeta,
  getTaskTypeMeta,
  hasPendingPickupConfirm,
  isTaskInProgress,
  requiresPickupConfirm,
} from '@/features/driver/utils/driverFormatters';

export default function DriverTaskDetailsPage() {
  const params = useParams<{ id: string }>();
  const taskId = params?.id || '';
  const toast = useToast();
  const { regions } = useRegionCatalog();

  const { data, isLoading, isError, refetch } = useDriverTask(taskId);
  const startMutation = useStartDriverTask(taskId);
  const pickupMutation = useConfirmOrderPickup(taskId);

  const [isCompleteOpen, setIsCompleteOpen] = useState(false);
  const [cancelTaskItem, setCancelTaskItem] = useState<DeliveryTaskItem | null>(null);
  const [confirmingOrderId, setConfirmingOrderId] = useState<string | null>(null);

  if (isLoading) {
    return (
      <div className="py-20 flex justify-center">
        <BrandLoader label="جارٍ تحميل تفاصيل المهمة..." />
      </div>
    );
  }

  const task = data?.task;

  if (isError || !data?.success || !task) {
    return (
      <div className="bg-white border border-stone-200 rounded-2xl p-6 text-center space-y-3">
        <p className="text-sm font-bold text-brand-rose">
          {data?.message || 'تعذر العثور على هذه المهمة'}
        </p>
        <div className="flex items-center justify-center gap-2">
          <Link
            href="/driver"
            className="px-4 py-2 rounded-xl border border-stone-200 text-xs font-bold text-stone-700"
          >
            العودة للمهام
          </Link>
          <button
            type="button"
            onClick={() => void refetch()}
            className="px-4 py-2 rounded-xl bg-stone-900 text-white text-xs font-bold"
          >
            إعادة المحاولة
          </button>
        </div>
      </div>
    );
  }

  const typeMeta = getTaskTypeMeta(task.type);
  const statusMeta = getTaskStatusMeta(task.status);
  const pendingItems = getPendingTaskItems(task);
  const pickupBlocked = hasPendingPickupConfirm(task);
  const showStart = canStartTask(task);
  const showComplete = isTaskInProgress(task) && pendingItems.length > 0;

  const handleStart = () => {
    startMutation.mutate(undefined, {
      onSuccess: (res) => {
        if (res.success) {
          toast.success(
            res.offline
              ? res.message || 'تم حفظ بدء المهمة محلياً للمزامنة'
              : 'تم بدء المهمة بنجاح'
          );
        } else {
          toast.error(res.message || 'تعذر بدء المهمة');
        }
      },
      onError: () => {
        toast.error('حدث خطأ أثناء بدء المهمة');
      },
    });
  };

  const handlePickupConfirm = (orderId: string) => {
    setConfirmingOrderId(orderId);
    pickupMutation.mutate(orderId, {
      onSuccess: (res) => {
        if (res.success) {
          toast.success(
            res.offline
              ? res.message || 'تم حفظ تأكيد الاستلام محلياً للمزامنة'
              : 'تم تأكيد استلام الطلب من المتجر'
          );
        } else {
          toast.error(res.message || 'تعذر تأكيد الاستلام');
        }
      },
      onSettled: () => {
        setConfirmingOrderId(null);
      },
    });
  };

  return (
    <div className="space-y-5">
      {/* Back Link */}
      <Link
        href="/driver"
        className="inline-flex items-center gap-1 text-xs font-bold text-stone-500 hover:text-stone-900"
      >
        <IconChevronRight size={15} />
        <span>العودة للمهام</span>
      </Link>

      {/* Task Header */}
      <section className="bg-white border border-stone-200/90 rounded-2xl p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <h1 className="text-lg font-extrabold text-stone-900">
              {typeMeta.label}
            </h1>
            <p className="text-xs text-stone-500">
              <span className="font-mono">{formatShortId(task._id)}</span> •{' '}
              {formatDateTime(task.assignedAt || task.createdAt)}
            </p>
          </div>

          <span
            className={`shrink-0 px-3 py-1 rounded-full text-xs font-bold ${statusMeta.badgeClass}`}
          >
            {statusMeta.label}
          </span>
        </div>

        <div className="flex items-center justify-between pt-3 border-t border-stone-100 text-xs">
          <div className="text-stone-500">
            عدد الطلبات:{' '}
            <span className="font-bold text-stone-900">{task.items.length}</span>
          </div>
          <div className="text-stone-500">
            أجر المهمة:{' '}
            <span className="text-sm font-extrabold text-brand-trust">
              {formatMoney(task.driverEarning)}
            </span>
          </div>
        </div>

        {task.failureReason && (
          <p className="text-xs text-brand-rose bg-brand-rose-soft/60 px-3.5 py-2.5 rounded-xl">
            سبب الفشل: {task.failureReason}
          </p>
        )}
      </section>

      {/* Quiet Pickup Notice */}
      {isTaskInProgress(task) && requiresPickupConfirm(task) && pickupBlocked && (
        <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200/70 rounded-xl px-4 py-3 leading-relaxed">
          يرجى تأكيد استلام الطلب من المتجر أولاً قبل إتمام التسليم للزبون.
        </p>
      )}

      {/* Items */}
      <section className="space-y-3">
        <h2 className="text-xs font-bold text-stone-500 px-1">
          تفاصيل المسار والطلبات
        </h2>

        {task.items.map((item) => {
          const outcomeMeta = getItemOutcomeMeta(item.outcome);
          const coords = item.destination.address?.coordinates;
          const hasCoords =
            typeof coords?.lat === 'number' && typeof coords?.lng === 'number';
          const isPending = item.outcome === 'pending';
          const needsPickup =
            isTaskInProgress(task) &&
            requiresPickupConfirm(task) &&
            isPending &&
            !item.pickedUpAt;

          return (
            <div
              key={`${item.orderId}-${item.legId}`}
              className="bg-white border border-stone-200/90 rounded-2xl p-4 sm:p-5 space-y-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-stone-900">
                    {item.orderNumber || `طلب ${formatShortId(item.orderId)}`}
                  </span>
                  <span className="text-xs font-bold text-stone-500">
                    ({formatMoney(item.driverEarning)})
                  </span>
                </div>

                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${outcomeMeta.badgeClass}`}
                >
                  {outcomeMeta.label}
                </span>
              </div>

              <div className="py-3 border-y border-stone-100 space-y-2.5 text-xs leading-relaxed">
                <div className="flex items-baseline gap-2">
                  <span className="text-stone-400 w-14 shrink-0">الاستلام</span>
                  <div className="space-y-1 min-w-0">
                    <p className="font-semibold text-stone-800">
                      {formatTaskLocation(item.origin, item.originDetails, regions)}
                    </p>
                    {item.originDetails?.storePhone && (
                      <a
                        href={`tel:${item.originDetails.storePhone}`}
                        className="inline-flex items-center gap-1 text-brand-primary font-bold hover:underline"
                        dir="ltr"
                      >
                        <IconPhone size={12} />
                        <span>{item.originDetails.storePhone}</span>
                      </a>
                    )}
                  </div>
                </div>

                <div className="flex items-baseline gap-2">
                  <span className="text-stone-400 w-14 shrink-0">التسليم</span>
                  <div className="space-y-1 min-w-0">
                    <p className="font-semibold text-stone-800">
                      {formatTaskLocation(item.destination, item.destinationDetails, regions)}
                    </p>
                    {item.customer && (item.customer.name || item.customer.phone) && (
                      <div className="flex items-center gap-3 flex-wrap text-stone-600">
                        {item.customer.name && (
                          <span className="font-semibold">{item.customer.name}</span>
                        )}
                        {item.customer.phone && (
                          <a
                            href={`tel:${item.customer.phone}`}
                            className="inline-flex items-center gap-1 text-brand-primary font-bold hover:underline"
                            dir="ltr"
                          >
                            <IconPhone size={12} />
                            <span>{item.customer.phone}</span>
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {hasCoords && (
                  <div className="pt-0.5">
                    <a
                      href={`https://maps.google.com/?q=${coords!.lat},${coords!.lng}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 text-brand-primary font-bold hover:underline"
                    >
                      <IconMapPin size={14} />
                      <span>فتح الموقع على الخريطة</span>
                    </a>
                  </div>
                )}
              </div>

              {/* Order Products */}
              {item.orderItems && item.orderItems.length > 0 && (
                <div className="space-y-1 text-xs">
                  <p className="text-stone-400 font-bold">محتويات الطلب:</p>
                  <ul className="space-y-1 text-stone-700">
                    {item.orderItems.map((oi, idx) => (
                      <li
                        key={`${oi.variantId}-${idx}`}
                        className="flex items-center justify-between gap-2"
                      >
                        <span className="truncate">{oi.productTitle}</span>
                        <span className="text-stone-500 shrink-0">× {oi.quantity}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {item.pickedUpAt && (
                <p className="text-xs font-semibold text-brand-trust flex items-center gap-1.5">
                  <IconCheck size={14} />
                  <span>تم الاستلام في {formatDateTime(item.pickedUpAt)}</span>
                </p>
              )}

              {isPending && (needsPickup || canReportUnavailableItem(task)) && (
                <div className="flex items-center gap-2.5 flex-wrap pt-1">
                  {needsPickup && (
                    <button
                      type="button"
                      disabled={
                        pickupMutation.isPending && confirmingOrderId === item.orderId
                      }
                      onClick={() => handlePickupConfirm(item.orderId)}
                      className="flex-1 min-w-[160px] py-2.5 px-4 rounded-xl bg-brand-primary text-white text-xs font-bold hover:bg-brand-primary-hover disabled:opacity-60 transition-colors"
                    >
                      {pickupMutation.isPending && confirmingOrderId === item.orderId
                        ? 'جارٍ التأكيد...'
                        : 'تأكيد الاستلام من المتجر'}
                    </button>
                  )}

                  {canReportUnavailableItem(task) && (
                    <button
                      type="button"
                      onClick={() => setCancelTaskItem(item)}
                      className="py-2.5 px-3.5 rounded-xl border border-stone-200 text-brand-rose text-xs font-bold hover:bg-brand-rose-soft/40 transition-colors"
                    >
                      إلغاء صنف غير متوفر
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </section>

      {/* Primary Action */}
      {(showStart || showComplete) && (
        <div className="pt-2">
          {showStart && (
            <button
              type="button"
              disabled={startMutation.isPending}
              onClick={handleStart}
              className="w-full py-3.5 rounded-xl bg-brand-primary text-white text-sm font-bold hover:bg-brand-primary-hover disabled:opacity-60 transition-colors"
            >
              {startMutation.isPending ? 'جارٍ البدء...' : 'بدء المهمة'}
            </button>
          )}

          {showComplete && (
            <button
              type="button"
              disabled={pickupBlocked}
              onClick={() => setIsCompleteOpen(true)}
              className="w-full py-3.5 rounded-xl bg-brand-trust text-white text-sm font-bold hover:bg-brand-trust-deep disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
            >
              {pickupBlocked
                ? 'أكّد استلام الطلب أولاً لإتمام المهمة'
                : 'إتمام المهمة وتسجيل التسليم'}
            </button>
          )}
        </div>
      )}

      <CompleteTaskSheet
        task={task}
        isOpen={isCompleteOpen}
        onClose={() => setIsCompleteOpen(false)}
      />

      <CancelUnavailableSheet
        taskId={task._id}
        taskItem={cancelTaskItem}
        onClose={() => setCancelTaskItem(null)}
      />
    </div>
  );
}

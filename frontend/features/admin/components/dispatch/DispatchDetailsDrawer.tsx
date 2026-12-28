'use client';

import { OrderTimingBadge } from '@/features/orders/components/OrderTimingBadge';
import React, { useState, useEffect } from 'react';
import { Phone, Route } from 'lucide-react';
import type {
  AdminDeliveryTask,
  BoardDriver,
  BoardReadyOrder,
  DeliveryBoardResponse,
} from '../../types/admin.types';
import { formatRelativeMinutes, getTaskTypeBadge } from '../../utils/deliveryErrors';

export type DispatchDrawerMode =
  | { kind: 'task'; task: AdminDeliveryTask }
  | { kind: 'order'; order: BoardReadyOrder }
  | { kind: 'failed'; tasks: AdminDeliveryTask[] }
  | { kind: 'completed'; tasks: AdminDeliveryTask[] }
  | {
      kind: 'transfers';
      inTransit: DeliveryBoardResponse['wayToHub']['inTransit'];
      arrivedCount: number;
    }
  | { kind: 'drivers'; drivers: BoardDriver[] }
  | null;

interface DispatchDetailsDrawerProps {
  mode: DispatchDrawerMode;
  drivers: BoardDriver[];
  isSubmitting: boolean;
  onClose: () => void;
  onSelectTask?: (task: AdminDeliveryTask) => void;
  onAssignDriver: (taskId: string, driverId: string) => void;
  onCancelTask: (taskId: string) => void;
  onRetryTask: (taskId: string) => void;
  onQuickAssignOrder: (orderIds: string[]) => void;
}

const FAILURE_REASON_LABELS: Record<string, string> = {
  customer_no_answer: 'الزبون لم يرد',
  wrong_address: 'عنوان خاطئ',
  customer_refused: 'رفض الاستلام',
  other: 'سبب آخر',
};

const TASK_STATUS_META: Record<AdminDeliveryTask['status'], { label: string; cls: string }> = {
  pending: { label: 'بانتظار سائق', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  assigned: { label: 'مسندة للسائق', cls: 'bg-sky-50 text-sky-800 border-sky-200' },
  inprogress: { label: 'جارية في الطريق', cls: 'bg-brand-primary-soft text-brand-primary border-brand-primary-border' },
  completed: { label: 'مكتملة', cls: 'bg-brand-trust-soft text-brand-trust border-brand-trust-border' },
  failed: { label: 'فاشلة', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  cancelled: { label: 'ملغاة', cls: 'bg-stone-100 text-stone-600 border-stone-200' },
};

const DELIVERY_MODE_LABELS: Record<string, string> = {
  LOCAL_ONLY: 'توصيل محلي مباشر',
  MIXED_EXTERNAL: 'خارجي عبر المراكز',
  COLLECTING_FINAL: 'تجميع ثم تسليم نهائي',
  RESTAURANT_DIRECT: 'توصيل مطعم مباشر',
};

export const DispatchDetailsDrawer: React.FC<DispatchDetailsDrawerProps> = (props) => {
  if (!props.mode) return null;
  const drawerKey =
    props.mode.kind === 'task'
      ? `task-${props.mode.task._id}`
      : props.mode.kind === 'order'
      ? `order-${props.mode.order.orderId}`
      : props.mode.kind;

  return <DispatchDetailsDrawerBody key={drawerKey} {...props} mode={props.mode} />;
};

const DispatchDetailsDrawerBody: React.FC<
  Omit<DispatchDetailsDrawerProps, 'mode'> & { mode: Exclude<DispatchDrawerMode, null> }
> = ({
  mode,
  drivers,
  isSubmitting,
  onClose,
  onSelectTask,
  onAssignDriver,
  onCancelTask,
  onRetryTask,
  onQuickAssignOrder,
}) => {
  const [showCode, setShowCode] = useState(false);
  const [showEarning, setShowEarning] = useState(true);
  const [inlineConfirm, setInlineConfirm] = useState<'cancel' | 'reassign' | null>(null);
  const [reassignDriverId, setReassignDriverId] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const copyToClipboard = (val: string, key: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(val);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1500);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-2xs font-almarai text-right"
      onClick={onClose}
    >
      <aside
        className="w-full max-w-[460px] bg-brand-card h-full shadow-2xl border-l border-brand-border flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-brand-border flex items-center justify-between gap-3">
          <h2 className="text-base font-extrabold text-brand-dark m-0">
            {mode.kind === 'task' && `تفاصيل المهمة T-${mode.task._id.slice(-4)}`}
            {mode.kind === 'order' && `تفاصيل الطلب ${mode.order.orderNumber}`}
            {mode.kind === 'failed' && `المهام الفاشلة (${mode.tasks.length})`}
            {mode.kind === 'completed' && `المهام المكتملة اليوم (${mode.tasks.length})`}
            {mode.kind === 'transfers' && `التحويلات بين المراكز (${mode.inTransit.length})`}
            {mode.kind === 'drivers' && `مناديب التوصيل النشطون (${mode.drivers.length})`}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق اللوحة"
            className="w-9 h-9 rounded-xl border border-brand-border hover:bg-brand-bg flex items-center justify-center cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-sm">
          {mode.kind === 'task' &&
            (() => {
              const t = mode.task;
              const badge = getTaskTypeBadge(t.type);
              const statusMeta = TASK_STATUS_META[t.status] || {
                label: t.status,
                cls: 'bg-brand-bg text-brand-dark border-brand-border',
              };
              const isLocal = t.type === 'LOCAL_DELIVERY';
              const routeLabel =
                t.originRegionName || t.destinationRegionName
                  ? t.originRegionName === t.destinationRegionName
                    ? t.originRegionName
                    : `${t.originRegionName || '—'} ← ${t.destinationRegionName || '—'}`
                  : null;

              const codesList =
                t.verificationCodes && t.verificationCodes.length > 0
                  ? t.verificationCodes.map((vc) => {
                      const matchingItems = (t.items || []).filter(
                        (it) => it.orderGroupId && it.orderGroupId === vc.orderGroupId
                      );
                      const customerLabel =
                        matchingItems[0]?.customerName ||
                        matchingItems.map((m) => m.orderNumber).filter(Boolean).join('، ') ||
                        `مجموعة ${vc.orderGroupId.slice(-4)}`;
                      return { key: vc.orderGroupId, label: customerLabel, code: vc.code };
                    })
                  : t.verificationCode
                  ? [{ key: 'task-code', label: 'رمز المهمة', code: t.verificationCode }]
                  : [];

              return (
                <>
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className={`text-xs font-bold px-2.5 py-1 rounded-lg border ${badge.cls}`}>
                      {badge.label}
                    </span>
                    <span className={`text-xs font-bold px-2.5 py-1 rounded-lg border ${statusMeta.cls}`}>
                      {statusMeta.label}
                    </span>
                  </div>

                  {/* Timeline */}
                  <div className="bg-brand-bg/70 rounded-xl p-3 border border-brand-border/70 grid grid-cols-4 gap-2 text-center text-[11px]">
                    {[
                      { label: 'أُنشئت', time: t.createdAt },
                      { label: 'مكلّفة', time: t.assignedAt },
                      { label: 'بدأت', time: t.startedAt },
                      { label: 'انتهت', time: t.completedAt || t.failedAt || t.cancelledAt },
                    ].map((step) => (
                      <div key={step.label} className="space-y-0.5">
                        <div className={`font-bold ${step.time ? 'text-brand-dark' : 'text-brand-muted'}`}>
                          {step.label}
                        </div>
                        <div className="text-brand-muted tabular-nums">
                          {step.time
                            ? new Date(step.time).toLocaleTimeString('ar-EG', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })
                            : '—'}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Route & Failure note */}
                  {routeLabel && (
                    <div className="rounded-xl border border-brand-border/80 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-brand-muted inline-flex items-center gap-1.5">
                        <Route className="w-3.5 h-3.5 text-brand-primary" />
                        المسار
                      </span>
                      <span className="font-extrabold text-brand-dark">{routeLabel}</span>
                    </div>
                  )}

                  {t.status === 'failed' && t.failureReason && (
                    <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-700">
                      سبب تعثر المهمة: {FAILURE_REASON_LABELS[t.failureReason] || t.failureReason}
                    </div>
                  )}

                  {/* Driver */}
                  <div className="border border-brand-border/80 rounded-xl p-3.5 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-brand-muted">المندوب المكلّف</span>
                      {t.driver?.phoneNumber && (
                        <a
                          href={`tel:${t.driver.phoneNumber}`}
                          className="text-xs font-bold text-brand-primary hover:underline inline-flex items-center gap-1"
                        >
                          <Phone className="w-3 h-3" />
                          <span dir="ltr" className="font-mono">
                            {t.driver.phoneNumber}
                          </span>
                        </a>
                      )}
                    </div>
                    <div className="font-extrabold text-brand-dark text-sm">
                      {t.driver?.name || 'لم يُعيّن سائق بعد'}
                    </div>
                  </div>

                  {/* Verification Code (Admin only) */}
                  {!['completed', 'cancelled'].includes(t.status) && (
                    <div className="border border-brand-border/80 rounded-xl p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-brand-dark">
                          {isLocal ? 'آلية التأكيد' : 'رمز التحقق (للإدارة فقط)'}
                        </span>
                        {!t.codeUnavailable && codesList.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setShowCode((p) => !p)}
                            className="text-xs font-bold text-brand-primary hover:underline cursor-pointer"
                          >
                            {showCode ? 'إخفاء الرمز' : 'إظهار الرمز'}
                          </button>
                        )}
                      </div>
                      {isLocal ? (
                        <p className="text-xs text-brand-muted m-0">
                          التوصيل المحلي يعتمد على تأكيد استلام المندوب من التاجر دون رمز تحقق.
                        </p>
                      ) : t.codeUnavailable ? (
                        <div className="text-xs text-rose-700 font-bold">تعذر عرض رمز التحقق</div>
                      ) : codesList.length > 0 ? (
                        <div className="space-y-2">
                          {codesList.map((entry) => (
                            <div
                              key={entry.key}
                              className="flex items-center justify-between gap-2 rounded-lg bg-brand-bg/70 px-3 py-2 border border-brand-border/60"
                            >
                              <div className="min-w-0">
                                <span className="text-[11px] text-brand-muted block truncate">
                                  {entry.label}
                                </span>
                                <span className="text-base font-mono font-black tracking-widest text-brand-dark">
                                  {showCode ? entry.code : '••••••'}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => copyToClipboard(entry.code, entry.key)}
                                className="text-xs font-bold text-brand-dark bg-white border border-brand-border rounded-lg px-2.5 py-1 cursor-pointer hover:bg-brand-bg shrink-0"
                              >
                                {copiedKey === entry.key ? 'تم النسخ' : 'نسخ'}
                              </button>
                            </div>
                          ))}
                          <p className="text-[11px] text-brand-muted m-0">
                            {['COLLECTING', 'HUB_TRANSFER'].includes(t.type)
                              ? 'يُسلّم لمسؤول المركز عند استلام الشحنة.'
                              : 'يُعطى للزبون لتأكيد الاستلام النهائي.'}
                          </p>
                        </div>
                      ) : (
                        <div className="text-xs text-brand-muted">لا يوجد رمز تحقق نشط حالياً</div>
                      )}
                    </div>
                  )}

                  {/* Orders inside task */}
                  <div className="space-y-2">
                    <div className="text-xs font-extrabold text-brand-dark">
                      الطلبات ضمن المهمة ({t.items?.length || 0})
                    </div>
                    <div className="space-y-2">
                      {(t.items || []).map((item, idx) => (
                        <div
                          key={idx}
                          className="p-3 rounded-xl border border-brand-border/80 bg-brand-bg/50 space-y-1.5 text-xs"
                        >
                          <OrderTimingBadge timing={item} />
                          <div className="flex items-center justify-between font-bold text-brand-dark gap-2">
                            <span className="truncate">
                              {item.orderNumber || `#${String(item.orderId).slice(-5)}`} ·{' '}
                              {item.storeName}
                            </span>
                            <span
                              className={`shrink-0 px-2 py-0.5 rounded text-[10px] font-extrabold ${
                                item.outcome === 'succeeded'
                                  ? 'bg-brand-trust-soft text-brand-trust'
                                  : item.outcome === 'failed'
                                  ? 'bg-rose-50 text-rose-700'
                                  : item.outcome === 'cancelled'
                                  ? 'bg-stone-100 text-stone-600'
                                  : 'bg-amber-50 text-amber-800'
                              }`}
                            >
                              {item.outcome === 'succeeded'
                                ? '✓ تم'
                                : item.outcome === 'failed'
                                ? '✗ فشل'
                                : item.outcome === 'cancelled'
                                ? 'ملغي'
                                : 'قيد التنفيذ'}
                            </span>
                          </div>
                          <div className="text-brand-muted flex items-center justify-between gap-2">
                            <span>
                              الزبون: <strong className="text-brand-dark">{item.customerName}</strong>
                            </span>
                            {item.customerPhone && (
                              <a
                                href={`tel:${item.customerPhone}`}
                                className="font-mono text-[11px] text-brand-primary hover:underline"
                                dir="ltr"
                              >
                                {item.customerPhone}
                              </a>
                            )}
                          </div>
                          {(item.cityName || item.address) && (
                            <div className="text-[11px] text-brand-muted">
                              العنوان: {[item.cityName, item.address].filter(Boolean).join(' — ')}
                            </div>
                          )}
                          <div className="flex items-center justify-between text-[11px] text-brand-muted pt-1 border-t border-brand-border/40">
                            {typeof item.subtotal === 'number' && item.subtotal > 0 ? (
                              <span>قيمة الطلب: {item.subtotal.toLocaleString('en-US')} ₪</span>
                            ) : (
                              <span />
                            )}
                            <span className="font-bold text-brand-trust tabular-nums">
                              أجر المندوب: {(item.driverEarning || 0).toFixed(2)} ₪
                            </span>
                          </div>
                          {t.type === 'LOCAL_DELIVERY' && item.pickedUpAt && (
                            <div className="text-brand-trust font-bold text-[11px]">
                              ✓ تم تأكيد الاستلام من التاجر ({formatRelativeMinutes(item.pickedUpAt).text})
                            </div>
                          )}
                          {item.outcome === 'failed' && (
                            <div className="text-rose-700 font-bold text-[11px]">
                              السبب: {FAILURE_REASON_LABELS[item.failureReason || ''] || 'غير محدد'}
                              {item.failureNote ? ` (${item.failureNote})` : ''}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Driver Earning */}
                  <div className="border border-brand-border/80 rounded-xl p-3">
                    <button
                      type="button"
                      onClick={() => setShowEarning((p) => !p)}
                      className="w-full flex items-center justify-between text-xs font-bold text-brand-dark cursor-pointer"
                    >
                      <span>إجمالي أجر المندوب للمهمة</span>
                      <span>{showEarning ? '▲' : '▼'}</span>
                    </button>
                    {showEarning && (
                      <div className="pt-2 text-sm font-extrabold text-brand-trust tabular-nums">
                        {(t.driverEarning || 0).toFixed(2)} ₪
                      </div>
                    )}
                  </div>

                  {/* Inline Confirmations */}
                  {inlineConfirm === 'reassign' && (
                    <div className="p-3.5 rounded-xl border border-brand-primary bg-brand-primary-soft/40 space-y-2.5">
                      <div className="text-xs font-extrabold text-brand-dark">اختر المندوب الجديد</div>
                      <select
                        value={reassignDriverId}
                        onChange={(e) => setReassignDriverId(e.target.value)}
                        className="w-full h-10 px-2.5 rounded-lg border border-brand-border bg-brand-card text-xs font-bold"
                      >
                        <option value="">اختر المندوب...</option>
                        {drivers.map((d) => (
                          <option key={d._id} value={d._id}>
                            {d.isAvailable ? '● متاح' : '○ مشغول'} · {d.name} ({d.activeTasksCount} مهام)
                            {d.phoneNumber ? ` · ${d.phoneNumber}` : ''}
                          </option>
                        ))}
                      </select>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={!reassignDriverId || isSubmitting}
                          onClick={() => {
                            onAssignDriver(t._id, reassignDriverId);
                            setInlineConfirm(null);
                          }}
                          className="h-9 px-4 rounded-lg bg-brand-primary text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                        >
                          تأكيد الإسناد
                        </button>
                        <button
                          type="button"
                          onClick={() => setInlineConfirm(null)}
                          className="h-9 px-3 rounded-lg border border-brand-border bg-white text-xs font-bold cursor-pointer"
                        >
                          تراجع
                        </button>
                      </div>
                    </div>
                  )}

                  {inlineConfirm === 'cancel' && (
                    <div className="p-3.5 rounded-xl border border-rose-300 bg-rose-50 space-y-2.5">
                      <div className="text-xs font-extrabold text-rose-800">
                        تأكيد إلغاء المهمة؟ ستعود الطلبات إلى قائمة الجاهزة للإسناد.
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={isSubmitting}
                          onClick={() => {
                            onCancelTask(t._id);
                            setInlineConfirm(null);
                          }}
                          className="h-9 px-4 rounded-lg bg-rose-600 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                        >
                          نعم، إلغاء المهمة
                        </button>
                        <button
                          type="button"
                          onClick={() => setInlineConfirm(null)}
                          className="h-9 px-3 rounded-lg border border-brand-border bg-brand-card text-xs font-bold cursor-pointer"
                        >
                          تراجع
                        </button>
                      </div>
                    </div>
                  )}
                </>
              );
            })()}

          {mode.kind === 'order' &&
            (() => {
              const o = mode.order;
              const badge = getTaskTypeBadge(o.legType);
              return (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-xs font-bold px-2.5 py-1 rounded-lg border ${badge.cls}`}>
                      {badge.label}
                    </span>
                    {o.deliveryMode && (
                      <span className="text-xs font-bold text-brand-muted">
                        {DELIVERY_MODE_LABELS[o.deliveryMode] || o.deliveryMode}
                      </span>
                    )}
                  </div>

                  <OrderTimingBadge timing={o} />
                  <div className="p-4 rounded-xl border border-brand-border bg-brand-bg/60 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-extrabold text-sm text-brand-dark">{o.customerName}</span>
                      {o.customerPhone && (
                        <a
                          href={`tel:${o.customerPhone}`}
                          className="font-mono font-bold text-brand-primary hover:underline inline-flex items-center gap-1"
                          dir="ltr"
                        >
                          <Phone className="w-3 h-3" />
                          {o.customerPhone}
                        </a>
                      )}
                    </div>
                    <div className="text-brand-muted">
                      المتجر: <strong className="text-brand-dark">{o.storeName}</strong>
                      {o.originRegionName ? ` (${o.originRegionName})` : ''}
                    </div>
                    <div className="text-brand-muted">
                      الوجهة:{' '}
                      <strong className="text-brand-dark">
                        {[o.destinationRegionName, o.destinationCity].filter(Boolean).join(' · ')}
                      </strong>
                    </div>
                    {o.detailedAddress && (
                      <div className="text-brand-muted">العنوان التفصيلي: {o.detailedAddress}</div>
                    )}
                    <div className="flex items-center justify-between pt-2 border-t border-brand-border/60">
                      <span className="font-bold text-brand-dark tabular-nums">
                        القيمة: {(o.subtotal || 0).toLocaleString('en-US')} ₪ ({o.itemsCount || 0} صنف)
                      </span>
                      <span className="text-brand-muted">
                        {!o.canSelect && o.orderTiming === 'scheduled' ? 'بانتظار الموعد' : 'ينتظر: ' + formatRelativeMinutes(o.waitingSince).text}
                      </span>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl border border-brand-border space-y-2 text-xs">
                    <div className="font-extrabold text-brand-dark">
                      اكتمال المجموعة: {o.groupProgress.readyCount} من {o.groupProgress.totalCount}
                    </div>
                    {o.requiresFullGroup && (
                      <div className="text-brand-primary font-bold">
                        ملاحظة: هذه المرحلة تتطلب إسناد كافة طلبات المجموعة النشطة معاً.
                      </div>
                    )}
                    {o.groupProgress.missingStores.length > 0 && (
                      <div className="text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2.5 font-medium">
                        المتاجر المنتظرة: {o.groupProgress.missingStores.join('، ')}
                      </div>
                    )}
                    {o.blockedReason && (
                      <div className="text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2.5 font-bold">
                        {o.blockedReason}
                      </div>
                    )}
                    {o.incomingTransfer && (
                      <div className="text-purple-800 bg-purple-50 border border-purple-200 rounded-lg p-2.5 font-bold">
                        قيد التحويل من {o.incomingTransfer.fromRegionName || o.incomingTransfer.fromRegionId}{' '}
                        &larr; {o.incomingTransfer.toRegionName || o.incomingTransfer.toRegionId} · مع{' '}
                        {o.incomingTransfer.driverName}
                      </div>
                    )}
                  </div>

                  {!o.incomingTransfer && (o.canSelect || o.orderTiming === 'scheduled') && (
                    <button
                      disabled={!o.canSelect}
                      type="button"
                      onClick={() => {
                        onQuickAssignOrder(
                          o.requiresFullGroup && o.groupOrderIds?.length
                            ? o.groupOrderIds
                            : [o.orderId]
                        );
                        onClose();
                      }}
                      className="w-full h-11 rounded-xl bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-extrabold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {o.requiresFullGroup
                        ? `تحديد المجموعة (${o.groupOrderIds?.length || 1} طلبات) للإسناد`
                        : 'تحديد للإسناد السريع'}
                    </button>
                  )}
                </div>
              );
            })()}

          {mode.kind === 'failed' && (
            <div className="space-y-3">
              {mode.tasks.length === 0 ? (
                <p className="text-xs text-brand-muted text-center py-8">لا توجد مهام فاشلة.</p>
              ) : (
                mode.tasks.map((t) => (
                  <div
                    key={t._id}
                    className="p-3.5 rounded-xl border border-rose-200 bg-rose-50/40 space-y-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between font-extrabold text-brand-dark">
                      <span>
                        T-{t._id.slice(-4)} · {t.driver?.name || '—'}
                      </span>
                      <span className="text-rose-700">
                        {t.items?.filter((i) => i.outcome === 'failed').length || 0} طلب فاشل
                      </span>
                    </div>
                    <div className="text-brand-muted leading-relaxed">
                      {(t.items || [])
                        .filter((i) => i.outcome === 'failed')
                        .map(
                          (i) =>
                            `${i.orderNumber} (${
                              FAILURE_REASON_LABELS[i.failureReason || ''] ||
                              t.failureReason ||
                              'فشل التسليم'
                            })`
                        )
                        .join('، ')}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => onRetryTask(t._id)}
                        className="h-9 px-4 rounded-lg bg-brand-primary text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                      >
                        إعادة محاولة
                      </button>
                      {onSelectTask && (
                        <button
                          type="button"
                          onClick={() => onSelectTask(t)}
                          className="h-9 px-3 rounded-lg border border-brand-border bg-white text-xs font-bold text-brand-dark cursor-pointer"
                        >
                          التفاصيل
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {mode.kind === 'completed' && (
            <div className="space-y-2.5">
              {mode.tasks.length === 0 ? (
                <p className="text-xs text-brand-muted text-center py-8">لا توجد مهام مكتملة اليوم.</p>
              ) : (
                mode.tasks.map((t) => {
                  const badge = getTaskTypeBadge(t.type);
                  return (
                    <button
                      type="button"
                      key={t._id}
                      onClick={() => onSelectTask?.(t)}
                      className="w-full text-right p-3.5 rounded-xl border border-brand-border bg-brand-bg/50 hover:bg-brand-bg flex items-center justify-between gap-2 text-xs cursor-pointer transition-colors"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-brand-dark">
                            T-{t._id.slice(-4)}
                          </span>
                          <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${badge.cls}`}>
                            {badge.label}
                          </span>
                          <span className="font-bold text-brand-dark truncate">
                            {t.driver?.name || '—'}
                          </span>
                        </div>
                        <div className="text-brand-muted">
                          {t.totalItemsCount || t.items?.length || 0} طلب · أجر:{' '}
                          {(t.driverEarning || 0).toFixed(2)} ₪
                        </div>
                      </div>
                      <span className="text-brand-trust font-extrabold shrink-0 tabular-nums">
                        {t.completedAt
                          ? new Date(t.completedAt).toLocaleTimeString('ar-EG', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : 'تم'}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          )}

          {mode.kind === 'transfers' && (
            <div className="space-y-3">
              <div className="p-3 rounded-xl bg-brand-bg border border-brand-border text-xs font-bold text-brand-dark">
                وصل للهَب وبانتظار الإطلاق النهائي: {mode.arrivedCount} طلب
              </div>
              {mode.inTransit.length === 0 ? (
                <p className="text-xs text-brand-muted text-center py-8">
                  لا توجد شحنات تحويل جارية بين المراكز حالياً.
                </p>
              ) : (
                mode.inTransit.map((tr) => (
                  <div
                    key={tr.taskId}
                    className="p-3.5 rounded-xl border border-purple-200 bg-purple-50/40 space-y-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between font-extrabold text-brand-dark">
                      <span>
                        {tr.fromRegionName || tr.fromRegionId} &larr;{' '}
                        {tr.toRegionName || tr.toRegionId}
                      </span>
                      <span className="font-mono text-brand-muted">T-{tr.taskId.slice(-4)}</span>
                    </div>
                    <div className="flex items-center justify-between text-brand-muted">
                      <span>
                        المندوب: <strong className="text-brand-dark">{tr.driverName}</strong> ·{' '}
                        {tr.ordersCount} طلب
                      </span>
                      <span>{formatRelativeMinutes(tr.startedAt).text}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {mode.kind === 'drivers' && (
            <div className="space-y-2.5">
              {mode.drivers.length === 0 ? (
                <p className="text-xs text-brand-muted text-center py-8">لا يوجد مناديب نشطون.</p>
              ) : (
                mode.drivers.map((d) => (
                  <div
                    key={d._id}
                    className="p-3.5 rounded-xl border border-brand-border bg-brand-bg/50 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="font-extrabold text-brand-dark truncate">{d.name}</div>
                      {d.phoneNumber && (
                        <a
                          href={`tel:${d.phoneNumber}`}
                          className="font-mono text-brand-primary hover:underline inline-flex items-center gap-1"
                          dir="ltr"
                        >
                          <Phone className="w-3 h-3" />
                          {d.phoneNumber}
                        </a>
                      )}
                    </div>
                    <div className="text-left shrink-0 space-y-1">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                          d.isAvailable
                            ? 'bg-brand-trust-soft text-brand-trust border-brand-trust-border'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}
                      >
                        {d.isAvailable ? 'متاح' : `${d.activeTasksCount} مهام نشطة`}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Sticky Footer Actions for Task */}
        {mode.kind === 'task' && (
          <div className="p-4 border-t border-brand-border bg-brand-bg/60 flex flex-wrap gap-2">
            {mode.task.canAssign && (
              <button
                type="button"
                onClick={() => setInlineConfirm('reassign')}
                className="flex-1 min-h-[44px] px-4 rounded-xl bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-extrabold cursor-pointer"
              >
                {mode.task.driver ? 'تغيير السائق' : 'إسناد سائق'}
              </button>
            )}
            {mode.task.canCancel && (
              <button
                type="button"
                onClick={() => setInlineConfirm('cancel')}
                className="min-h-[44px] px-4 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-extrabold cursor-pointer"
              >
                إلغاء المهمة
              </button>
            )}
            {mode.task.status === 'failed' && (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => onRetryTask(mode.task._id)}
                className="flex-1 min-h-[44px] px-4 rounded-xl bg-brand-primary text-white text-xs font-extrabold cursor-pointer"
              >
                إعادة محاولة بالطلبات الفاشلة
              </button>
            )}
          </div>
        )}
      </aside>
    </div>
  );
};

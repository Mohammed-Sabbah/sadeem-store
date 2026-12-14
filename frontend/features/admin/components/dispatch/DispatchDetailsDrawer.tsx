'use client';

import React, { useState, useEffect } from 'react';
import type { AdminDeliveryTask, BoardDriver, BoardReadyOrder } from '../../types/admin.types';
import { formatRelativeMinutes, getTaskTypeBadge } from '../../utils/deliveryErrors';

export type DispatchDrawerMode =
  | { kind: 'task'; task: AdminDeliveryTask }
  | { kind: 'order'; order: BoardReadyOrder }
  | { kind: 'failed'; tasks: AdminDeliveryTask[] }
  | { kind: 'completed'; tasks: AdminDeliveryTask[] }
  | null;

interface DispatchDetailsDrawerProps {
  mode: DispatchDrawerMode;
  drivers: BoardDriver[];
  isSubmitting: boolean;
  onClose: () => void;
  onAssignDriver: (taskId: string, driverId: string) => void;
  onCancelTask: (taskId: string) => void;
  onRetryTask: (taskId: string) => void;
  onQuickAssignOrder: (orderId: string) => void;
}

const FAILURE_REASON_LABELS: Record<string, string> = {
  customer_no_answer: 'الزبون لم يرد',
  wrong_address: 'عنوان خاطئ',
  customer_refused: 'رفض الاستلام',
  other: 'سبب آخر',
};

export const DispatchDetailsDrawer: React.FC<DispatchDetailsDrawerProps> = ({
  mode,
  drivers,
  isSubmitting,
  onClose,
  onAssignDriver,
  onCancelTask,
  onRetryTask,
  onQuickAssignOrder,
}) => {
  const [showCode, setShowCode] = useState(false);
  const [showEarning, setShowEarning] = useState(false);
  const [inlineConfirm, setInlineConfirm] = useState<'cancel' | 'reassign' | null>(null);
  const [reassignDriverId, setReassignDriverId] = useState('');
  const [copiedText, setCopiedText] = useState(false);

  useEffect(() => {
    setShowCode(false);
    setInlineConfirm(null);
    setReassignDriverId('');
    setCopiedText(false);
  }, [mode]);

  useEffect(() => {
    if (!mode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode, onClose]);

  if (!mode) return null;

  const copyToClipboard = (val: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(val);
      setCopiedText(true);
      setTimeout(() => setCopiedText(false), 1500);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-2xs font-almarai text-right" onClick={onClose}>
      <aside
        className="w-full max-w-[440px] bg-brand-card h-full shadow-2xl border-r border-brand-border flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-brand-border flex items-center justify-between gap-3">
          <h2 className="text-base font-black text-brand-dark m-0">
            {mode.kind === 'task' && `تفاصيل المهمة T-${mode.task._id.slice(-4)}`}
            {mode.kind === 'order' && `تفاصيل الطلب ${mode.order.orderNumber}`}
            {mode.kind === 'failed' && `المهام الفاشلة (${mode.tasks.length})`}
            {mode.kind === 'completed' && `المكتملة اليوم (${mode.tasks.length})`}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق اللوحة"
            className="w-9 h-9 rounded-lg border border-brand-border hover:bg-brand-surface flex items-center justify-center cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-sm">
          {mode.kind === 'task' && (() => {
            const t = mode.task;
            const badge = getTaskTypeBadge(t.type);
            const codeValue = t.verificationCode || t.verificationCodes?.map((c) => c.code).join(' / ');

            return (
              <>
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-xs font-bold px-2.5 py-1 rounded border ${badge.cls}`}>{badge.label}</span>
                  <span className="text-xs text-brand-muted">الحالة: {t.status}</span>
                </div>

                {/* Timeline */}
                <div className="bg-brand-surface rounded-xl p-3 border border-brand-border grid grid-cols-4 gap-2 text-center text-[11px]">
                  {[
                    { label: 'أُنشئت', time: t.createdAt },
                    { label: 'مكلّفة', time: t.assignedAt },
                    { label: 'بدأت', time: t.startedAt },
                    { label: 'انتهت', time: t.completedAt || t.failedAt || t.cancelledAt },
                  ].map((step) => (
                    <div key={step.label} className="space-y-0.5">
                      <div className={`font-bold ${step.time ? 'text-brand-dark' : 'text-brand-muted'}`}>{step.label}</div>
                      <div className="text-brand-muted tabular-nums">
                        {step.time ? new Date(step.time).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }) : '—'}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Driver */}
                <div className="border border-brand-border rounded-xl p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-brand-muted">المندوب</span>
                    {t.driver?.phoneNumber && (
                      <a href={`tel:${t.driver.phoneNumber}`} className="text-xs font-bold text-brand-primary hover:underline">
                        اتصال: {t.driver.phoneNumber}
                      </a>
                    )}
                  </div>
                  <div className="font-black text-brand-dark">{t.driver?.name || 'بدون سائق'}</div>
                </div>

                {/* Verification Code (Admin only) */}
                {!['completed', 'cancelled'].includes(t.status) && (
                  <div className="border border-brand-border rounded-xl p-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-brand-dark">رمز التحقق (للإدارة فقط)</span>
                      {!t.codeUnavailable && codeValue && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setShowCode((p) => !p)}
                            className="text-xs font-bold text-brand-primary hover:underline cursor-pointer"
                          >
                            {showCode ? 'إخفاء' : 'إظهار'}
                          </button>
                          <button
                            type="button"
                            onClick={() => copyToClipboard(codeValue)}
                            className="text-xs font-bold text-brand-dark border border-brand-border rounded px-2 py-0.5 cursor-pointer"
                          >
                            {copiedText ? 'تم النسخ' : 'نسخ'}
                          </button>
                        </div>
                      )}
                    </div>
                    {t.codeUnavailable ? (
                      <div className="text-xs text-red-700 font-bold">تعذر عرض الرمز</div>
                    ) : codeValue ? (
                      <div className="text-lg font-mono font-black tracking-widest text-brand-dark">
                        {showCode ? codeValue : '••••••'}
                      </div>
                    ) : (
                      <div className="text-xs text-brand-muted">لا يتطلب هذا المسار رمز تحقق</div>
                    )}
                    <p className="text-[12px] text-brand-muted m-0">
                      {['COLLECTING', 'HUB_TRANSFER'].includes(t.type)
                        ? 'يُعطى لمسؤول الهب أو التاجر عند التسليم.'
                        : 'يُعطى للزبون لتأكيد الاستلام النهائي.'}
                    </p>
                  </div>
                )}

                {/* Orders inside task */}
                <div className="space-y-2">
                  <div className="text-xs font-black text-brand-dark">الطلبات ({t.items?.length || 0})</div>
                  <div className="space-y-2">
                    {(t.items || []).map((item, idx) => (
                      <div key={idx} className="p-3 rounded-xl border border-brand-border bg-brand-surface/50 space-y-1 text-xs">
                        <div className="flex items-center justify-between font-bold text-brand-dark">
                          <span>{item.orderNumber || `#${String(item.orderId).slice(-5)}`} · {item.storeName}</span>
                          <span>
                            {item.outcome === 'succeeded' ? '✓ تم' : item.outcome === 'failed' ? '✗ فشل' : 'بانتظار'}
                          </span>
                        </div>
                        <div className="text-brand-muted">الزبون: {item.customerName} {item.address ? `— ${item.address}` : ''}</div>
                        {t.type === 'LOCAL_DELIVERY' && item.pickedUpAt && (
                          <div className="text-emerald-700 font-bold">
                            تم تأكيد الاستلام من التاجر ({formatRelativeMinutes(item.pickedUpAt).text})
                          </div>
                        )}
                        {item.outcome === 'failed' && (
                          <div className="text-red-700 font-bold">
                            السبب: {FAILURE_REASON_LABELS[item.failureReason || ''] || 'غير محدد'}
                            {item.failureNote ? ` (${item.failureNote})` : ''}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Collapsible Earning */}
                <div className="border border-brand-border rounded-xl p-3">
                  <button
                    type="button"
                    onClick={() => setShowEarning((p) => !p)}
                    className="w-full flex items-center justify-between text-xs font-bold text-brand-dark cursor-pointer"
                  >
                    <span>الأجر المتوقع للمندوب</span>
                    <span>{showEarning ? '▲' : '▼'}</span>
                  </button>
                  {showEarning && (
                    <div className="pt-2 text-sm font-black text-emerald-700 tabular-nums">
                      {(t.driverEarning || 0).toFixed(2)} ₪
                    </div>
                  )}
                </div>

                {/* Inline Confirmations */}
                {inlineConfirm === 'reassign' && (
                  <div className="p-3.5 rounded-xl border border-brand-primary bg-blue-50/50 space-y-2.5">
                    <div className="text-xs font-black text-brand-dark">اختر المندوب الجديد</div>
                    <select
                      value={reassignDriverId}
                      onChange={(e) => setReassignDriverId(e.target.value)}
                      className="w-full h-10 px-2.5 rounded-lg border border-brand-border bg-brand-card text-xs font-bold"
                    >
                      <option value="">اختر المندوب...</option>
                      {drivers.map((d) => (
                        <option key={d._id} value={d._id}>
                          {d.name} ({d.activeTasksCount} مهام)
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
                        className="h-9 px-4 rounded-lg bg-brand-primary text-white text-xs font-black cursor-pointer disabled:opacity-50"
                      >
                        تأكيد الإسناد
                      </button>
                      <button
                        type="button"
                        onClick={() => setInlineConfirm(null)}
                        className="h-9 px-3 rounded-lg border border-brand-border text-xs font-bold cursor-pointer"
                      >
                        تراجع
                      </button>
                    </div>
                  </div>
                )}

                {inlineConfirm === 'cancel' && (
                  <div className="p-3.5 rounded-xl border border-red-300 bg-red-50 space-y-2.5">
                    <div className="text-xs font-black text-red-800">
                      تأكيد إلغاء المهمة؟ ستعود الطلبات إلى قائمة الجاهزة للإسناد.
                    </div>
                    {t.status === 'inprogress' && (
                      <p className="text-[12px] text-red-700 m-0">تنبيه: لا يمكن إلغاء مهمة أُنجز منها طلب.</p>
                    )}
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => {
                          onCancelTask(t._id);
                          setInlineConfirm(null);
                        }}
                        className="h-9 px-4 rounded-lg bg-red-600 text-white text-xs font-black cursor-pointer disabled:opacity-50"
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

          {mode.kind === 'order' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl border border-brand-border bg-brand-surface space-y-2 text-xs">
                <div className="font-black text-sm text-brand-dark">{mode.order.customerName}</div>
                <div className="text-brand-muted">المتجر: {mode.order.storeName}</div>
                <div className="text-brand-muted">الوجهة: {mode.order.destinationCity || mode.order.destinationRegionId}</div>
                <div className="text-brand-dark font-bold">
                  اكتمال المجموعة: {mode.order.groupProgress.readyCount} من {mode.order.groupProgress.totalCount}
                </div>
                {mode.order.blockedReason && (
                  <div className="text-amber-800 bg-amber-50 border border-amber-200 rounded p-2 font-bold">
                    {mode.order.blockedReason}
                  </div>
                )}
              </div>

              {mode.order.canSelect && !mode.order.incomingTransfer && (
                <button
                  type="button"
                  onClick={() => {
                    onQuickAssignOrder(mode.order.orderId);
                    onClose();
                  }}
                  className="w-full h-11 rounded-xl bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-black cursor-pointer"
                >
                  إسناد سريع (تحديد وفتح شريط الإسناد)
                </button>
              )}
            </div>
          )}

          {mode.kind === 'failed' && (
            <div className="space-y-3">
              {mode.tasks.length === 0 ? (
                <p className="text-xs text-brand-muted text-center py-8">لا توجد مهام فاشلة.</p>
              ) : (
                mode.tasks.map((t) => (
                  <div key={t._id} className="p-3.5 rounded-xl border border-red-200 bg-red-50/40 space-y-2 text-xs">
                    <div className="flex items-center justify-between font-black text-brand-dark">
                      <span>T-{t._id.slice(-4)} · {t.driver?.name || '—'}</span>
                      <span className="text-red-700">{t.items?.filter((i) => i.outcome === 'failed').length || 0} طلب فاشل</span>
                    </div>
                    <div className="text-brand-muted">
                      {(t.items || [])
                        .filter((i) => i.outcome === 'failed')
                        .map((i) => `${i.orderNumber} (${FAILURE_REASON_LABELS[i.failureReason || ''] || t.failureReason || 'فشل التسليم'})`)
                        .join('، ')}
                    </div>
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => onRetryTask(t._id)}
                      className="h-9 px-4 rounded-lg bg-brand-primary text-white text-xs font-black cursor-pointer disabled:opacity-50"
                    >
                      إعادة محاولة بالطلبات الفاشلة
                    </button>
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
                mode.tasks.map((t) => (
                  <div key={t._id} className="p-3 rounded-xl border border-brand-border bg-brand-surface/40 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-black text-brand-dark">T-{t._id.slice(-4)} · {t.driver?.name || '—'}</div>
                      <div className="text-brand-muted">{t.totalItemsCount || t.items?.length || 0} طلبات</div>
                    </div>
                    <span className="text-emerald-700 font-bold">
                      {t.completedAt ? new Date(t.completedAt).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }) : 'تم'}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Sticky Footer Actions for Task */}
        {mode.kind === 'task' && (
          <div className="p-4 border-t border-brand-border bg-brand-surface/40 flex flex-wrap gap-2">
            {mode.task.canAssign && (
              <button
                type="button"
                onClick={() => setInlineConfirm('reassign')}
                className="flex-1 min-h-[44px] px-4 rounded-xl bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-black cursor-pointer"
              >
                {mode.task.driver ? 'تغيير السائق' : 'إسناد سائق'}
              </button>
            )}
            {mode.task.canCancel && (
              <button
                type="button"
                onClick={() => setInlineConfirm('cancel')}
                className="min-h-[44px] px-4 rounded-xl border border-red-300 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-black cursor-pointer"
              >
                إلغاء المهمة
              </button>
            )}
            {mode.task.status === 'failed' && (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => onRetryTask(mode.task._id)}
                className="flex-1 min-h-[44px] px-4 rounded-xl bg-brand-primary text-white text-xs font-black cursor-pointer"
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

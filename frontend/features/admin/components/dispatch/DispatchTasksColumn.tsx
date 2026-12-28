'use client';

import { OrderTimingBadge } from '@/features/orders/components/OrderTimingBadge';
import React from 'react';
import { Check, Clock, Truck, X } from 'lucide-react';
import type { AdminDeliveryTask } from '../../types/admin.types';
import { formatRelativeMinutes, getTaskTypeBadge } from '../../utils/deliveryErrors';

interface DispatchTasksColumnProps {
  title: string;
  subtitle: string;
  variant: 'pending' | 'inprogress';
  tasks: AdminDeliveryTask[];
  isLoading: boolean;
  emptyText: string;
  onOpenTask: (task: AdminDeliveryTask) => void;
  onQuickReassign?: (task: AdminDeliveryTask) => void;
  onQuickCancel?: (task: AdminDeliveryTask) => void;
}

export const DispatchTasksColumn: React.FC<DispatchTasksColumnProps> = ({
  title,
  subtitle,
  variant,
  tasks,
  isLoading,
  emptyText,
  onOpenTask,
  onQuickReassign,
  onQuickCancel,
}) => {
  return (
    <section className="bg-brand-bg/90 rounded-2xl border border-brand-border/80 flex flex-col max-h-[calc(100vh-260px)] min-h-[360px] overflow-hidden font-almarai text-right">
      {/* Sticky Header */}
      <div className="sticky top-0 z-10 bg-brand-bg/95 backdrop-blur-xs px-3.5 py-3 border-b border-brand-border/80 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-extrabold text-brand-dark m-0">{title}</h2>
          <p className="text-[11px] text-brand-muted m-0">{subtitle}</p>
        </div>
        <span className="bg-brand-card border border-brand-border rounded-full px-2.5 py-0.5 text-xs font-extrabold text-brand-dark tabular-nums">
          {tasks.length}
        </span>
      </div>

      {/* Cards Body */}
      <div className="p-2.5 space-y-2.5 overflow-y-auto flex-1">
        {isLoading ? (
          Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-28 rounded-xl bg-brand-card animate-pulse" />
          ))
        ) : tasks.length === 0 ? (
          <div className="py-12 text-center text-xs text-brand-muted">{emptyText}</div>
        ) : (
          tasks.map((task) => {
            const typeBadge = getTaskTypeBadge(task.type);
            const items = task.items || [];
            const previewItems = items.slice(0, 2);
            const remainingCount = Math.max(0, items.length - 2);

            const unstartedMinutes =
              variant === 'pending' && task.status === 'assigned' && task.assignedAt
                ? formatRelativeMinutes(task.assignedAt).minutes
                : 0;
            const delayedMinutes =
              variant === 'inprogress' && task.startedAt
                ? formatRelativeMinutes(task.startedAt).minutes
                : 0;
            const isException = unstartedMinutes > 30 || delayedMinutes > 120;

            const completedCount =
              task.completedItemsCount ?? items.filter((i) => i.outcome === 'succeeded').length;
            const pickedUpCount = items.filter((i) => Boolean(i.pickedUpAt)).length;
            const totalCount = task.totalItemsCount ?? items.length;
            const progressPct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;
            const isLocal = task.type === 'LOCAL_DELIVERY';
            const routeText =
              task.originRegionName || task.destinationRegionName
                ? task.originRegionName === task.destinationRegionName
                  ? task.originRegionName
                  : `${task.originRegionName || '—'} ← ${task.destinationRegionName || '—'}`
                : null;

            return (
              <div
                key={task._id}
                className={`bg-brand-card rounded-xl p-3.5 border shadow-2xs space-y-2.5 transition-colors ${
                  isException
                    ? 'border-rose-400 border-r-4'
                    : 'border-brand-border/80 hover:border-brand-primary/50'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onOpenTask(task)}
                  className="w-full text-right space-y-2 cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Truck className="w-4 h-4 text-brand-primary shrink-0" />
                      {task.driver ? (
                        <span className="text-[13px] font-extrabold text-brand-dark truncate">
                          {task.driver.name}
                        </span>
                      ) : (
                        <span className="text-[11px] font-extrabold px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                          بدون سائق
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] font-mono font-bold text-brand-muted shrink-0">
                      T-{task._id.slice(-4)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded border ${typeBadge.cls}`}
                      >
                        {typeBadge.label}
                      </span>
                      <span className="text-brand-dark font-bold">{totalCount} طلب</span>
                      {typeof task.driverEarning === 'number' && task.driverEarning > 0 && (
                        <span className="text-[11px] font-bold text-brand-trust tabular-nums">
                          · {task.driverEarning.toFixed(2)} ₪
                        </span>
                      )}
                    </div>
                    {variant === 'pending' && (
                      <span
                        className={`text-[11px] inline-flex items-center gap-1 ${
                          unstartedMinutes > 30 ? 'text-rose-700 font-bold' : 'text-brand-muted'
                        }`}
                      >
                        <Clock className="w-3 h-3" />
                        {task.assignedAt
                          ? formatRelativeMinutes(task.assignedAt).text
                          : formatRelativeMinutes(task.createdAt).text}
                      </span>
                    )}
                    {variant === 'inprogress' && task.startedAt && (
                      <span
                        className={`text-[11px] inline-flex items-center gap-1 ${
                          delayedMinutes > 120 ? 'text-rose-700 font-bold' : 'text-brand-muted'
                        }`}
                      >
                        <Clock className="w-3 h-3" />
                        {formatRelativeMinutes(task.startedAt).text}
                      </span>
                    )}
                  </div>

                  {routeText && (
                    <div className="text-[11px] font-medium text-brand-muted truncate">
                      المسار: {routeText}
                    </div>
                  )}

                  {/* First 2 orders preview */}
                  <div className="space-y-1 text-[11px] text-brand-muted border-t border-brand-border/50 pt-2">
                    {previewItems.map((it, idx) => (
                      <div key={idx} className="flex items-center justify-between gap-2">
                        <span className="truncate">
                          {it.orderNumber || `#${String(it.orderId).slice(-5)}`} ·{' '}
                          {it.storeName || 'متجر'} &larr; {it.customerName || 'زبون'}
                          <OrderTimingBadge timing={it} />
                        </span>
                        {it.outcome === 'succeeded' ? (
                          <Check className="w-3.5 h-3.5 text-brand-trust shrink-0" />
                        ) : it.outcome === 'failed' ? (
                          <X className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                        ) : null}
                      </div>
                    ))}
                    {remainingCount > 0 && (
                      <div className="font-bold text-brand-primary">+{remainingCount} طلبات أخرى</div>
                    )}
                  </div>
                </button>

                {/* Column-specific footer */}
                {variant === 'pending' && (
                  <div className="flex items-center gap-2 pt-1.5 border-t border-brand-border/60">
                    {task.canAssign !== false && onQuickReassign && (
                      <button
                        type="button"
                        onClick={() => onQuickReassign(task)}
                        className="min-h-[34px] px-2.5 rounded-lg border border-brand-border bg-brand-bg hover:bg-brand-border/40 text-xs font-bold text-brand-dark cursor-pointer"
                      >
                        {task.driver ? 'تغيير السائق' : 'إسناد سائق'}
                      </button>
                    )}
                    {task.canCancel !== false && onQuickCancel && (
                      <button
                        type="button"
                        onClick={() => onQuickCancel(task)}
                        className="min-h-[34px] px-2.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-bold text-rose-700 cursor-pointer"
                      >
                        إلغاء
                      </button>
                    )}
                  </div>
                )}

                {variant === 'inprogress' && (
                  <div className="space-y-1.5 pt-1.5 border-t border-brand-border/60">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-brand-dark tabular-nums">
                        {completedCount} من {totalCount} تم
                      </span>
                      {isLocal ? (
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                            pickedUpCount === totalCount
                              ? 'bg-brand-trust-soft text-brand-trust border-brand-trust-border'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}
                        >
                          {pickedUpCount === totalCount
                            ? 'تم الاستلام من المتجر'
                            : `استلام المتجر: ${pickedUpCount}/${totalCount}`}
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                          {task.verificationCode || task.verificationCodes?.length
                            ? 'بانتظار رمز التحقق'
                            : 'قيد التسليم'}
                        </span>
                      )}
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-brand-bg overflow-hidden">
                      <div
                        className="h-full bg-brand-primary transition-all"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </section>
  );
};

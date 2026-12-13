'use client';

import React from 'react';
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
    <section className="bg-[#eceef1] rounded-xl border border-brand-border flex flex-col max-h-[calc(100vh-240px)] min-h-[320px] overflow-hidden font-almarai text-right">
      {/* Sticky Header */}
      <div className="sticky top-0 z-10 bg-[#eceef1] px-3.5 py-2.5 border-b border-brand-border flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-black text-brand-dark m-0">{title}</h2>
          <p className="text-[12px] text-brand-muted m-0">{subtitle}</p>
        </div>
        <span className="bg-brand-card border border-brand-border rounded-full px-2.5 py-0.5 text-xs font-bold text-brand-dark">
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

            const completedCount = task.completedItemsCount ?? items.filter((i) => i.outcome === 'succeeded').length;
            const totalCount = task.totalItemsCount ?? items.length;
            const progressPct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

            return (
              <div
                key={task._id}
                className={`bg-brand-card rounded-xl p-3.5 border shadow-2xs space-y-2.5 transition-colors ${
                  isException ? 'border-red-400 border-r-4' : 'border-brand-border'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onOpenTask(task)}
                  className="w-full text-right space-y-2 cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span aria-hidden="true">🚚</span>
                      {task.driver ? (
                        <span className="text-[14px] font-black text-brand-dark truncate">{task.driver.name}</span>
                      ) : (
                        <span className="text-xs font-black px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                          بدون سائق
                        </span>
                      )}
                    </div>
                    <span className="text-xs font-mono font-bold text-brand-muted shrink-0">
                      T-{task._id.slice(-4)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1.5">
                      <span className={`text-[11px] font-bold px-2 py-0.5 rounded border ${typeBadge.cls}`}>
                        {typeBadge.label}
                      </span>
                      <span className="text-brand-dark font-bold">{totalCount} طلبات</span>
                    </div>
                    {variant === 'pending' && task.assignedAt && (
                      <span className={`text-[12px] ${unstartedMinutes > 30 ? 'text-red-700 font-bold' : 'text-brand-muted'}`}>
                        {formatRelativeMinutes(task.assignedAt).text}
                      </span>
                    )}
                    {variant === 'inprogress' && task.startedAt && (
                      <span className={`text-[12px] ${delayedMinutes > 120 ? 'text-red-700 font-bold' : 'text-brand-muted'}`}>
                        {formatRelativeMinutes(task.startedAt).text}
                      </span>
                    )}
                  </div>

                  {/* First 2 orders preview */}
                  <div className="space-y-0.5 text-[12px] text-brand-muted border-t border-brand-border/50 pt-1.5">
                    {previewItems.map((it, idx) => (
                      <div key={idx} className="truncate">
                        {it.orderNumber || `#${String(it.orderId).slice(-5)}`} · {it.storeName || 'متجر'} ← {it.customerName || 'زبون'}
                      </div>
                    ))}
                    {remainingCount > 0 && <div className="font-bold">+{remainingCount} آخر</div>}
                  </div>
                </button>

                {/* Column-specific footer */}
                {variant === 'pending' && (
                  <div className="flex items-center gap-2 pt-1.5 border-t border-brand-border/60">
                    {task.canAssign !== false && onQuickReassign && (
                      <button
                        type="button"
                        onClick={() => onQuickReassign(task)}
                        className="min-h-[34px] px-2.5 rounded-lg border border-brand-border bg-brand-surface hover:bg-brand-border/30 text-xs font-bold text-brand-dark cursor-pointer"
                      >
                        {task.driver ? 'تغيير السائق' : 'إسناد سائق'}
                      </button>
                    )}
                    {task.canCancel !== false && onQuickCancel && (
                      <button
                        type="button"
                        onClick={() => onQuickCancel(task)}
                        className="min-h-[34px] px-2.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-xs font-bold text-red-700 cursor-pointer"
                      >
                        إلغاء
                      </button>
                    )}
                  </div>
                )}

                {variant === 'inprogress' && (
                  <div className="space-y-1.5 pt-1.5 border-t border-brand-border/60">
                    <div className="flex items-center justify-between text-[12px]">
                      <span className="font-bold text-brand-dark">
                        {completedCount} من {totalCount} تم
                      </span>
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                        بانتظار الرمز
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-brand-surface overflow-hidden">
                      <div className="h-full bg-brand-primary transition-all" style={{ width: `${progressPct}%` }} />
                    </div>
                    <div className="text-[11px] text-brand-muted">الإلغاء من التفاصيل</div>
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

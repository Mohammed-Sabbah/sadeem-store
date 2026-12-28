'use client';

import { OrderTimingBadge } from '@/features/orders/components/OrderTimingBadge';
import React, { useState, useMemo } from 'react';
import { Lock, Package } from 'lucide-react';
import type { BoardReadyOrder } from '../../types/admin.types';
import { formatRelativeMinutes, getTaskTypeBadge } from '../../utils/deliveryErrors';

interface DispatchReadyColumnProps {
  orders: BoardReadyOrder[];
  selectedOrderIds: string[];
  onToggleOrder: (orderId: string, groupOrderIds?: string[]) => void;
  onSelectAllInRegion: (regionId: string, orderIds: string[]) => void;
  onOpenOrderDetails: (order: BoardReadyOrder) => void;
  isLoading: boolean;
}

export const DispatchReadyColumn: React.FC<DispatchReadyColumnProps> = ({
  orders,
  selectedOrderIds,
  onToggleOrder,
  onSelectAllInRegion,
  onOpenOrderDetails,
  isLoading,
}) => {
  const [sortOrder, setSortOrder] = useState<'oldest' | 'newest'>('newest');
  const [groupByRegion, setGroupByRegion] = useState(false);
  const [showIncompatible, setShowIncompatible] = useState(false);

  const sortedOrders = useMemo(() => {
    const copy = [...orders];
    copy.sort((a, b) => {
      const ta = new Date(a.waitingSince).getTime();
      const tb = new Date(b.waitingSince).getTime();
      return sortOrder === 'oldest' ? ta - tb : tb - ta;
    });
    return copy;
  }, [orders, sortOrder]);

  const hasSelection = selectedOrderIds.length > 0;
  const incompatibleCount = useMemo(
    () =>
      hasSelection
        ? sortedOrders.filter((o) => !o.isCompatible && !selectedOrderIds.includes(o.orderId)).length
        : 0,
    [hasSelection, sortedOrders, selectedOrderIds]
  );

  const visibleOrders = useMemo(() => {
    if (!hasSelection || showIncompatible) return sortedOrders;
    return sortedOrders.filter((o) => o.isCompatible || selectedOrderIds.includes(o.orderId));
  }, [hasSelection, showIncompatible, sortedOrders, selectedOrderIds]);

  const groupedByRegion = useMemo(() => {
    if (!groupByRegion) return [['all', 'الكل', visibleOrders] as const];
    const map = new Map<string, { label: string; items: BoardReadyOrder[] }>();
    for (const o of visibleOrders) {
      const key = o.destinationRegionId || 'other';
      const label = o.destinationRegionName || o.destinationRegionId || 'أخرى';
      const existing = map.get(key) || { label, items: [] };
      existing.items.push(o);
      map.set(key, existing);
    }
    return Array.from(map.entries()).map(([key, val]) => [key, val.label, val.items] as const);
  }, [groupByRegion, visibleOrders]);

  return (
    <section className="bg-brand-bg/90 rounded-2xl border border-brand-border/80 flex flex-col max-h-[calc(100vh-260px)] min-h-[360px] overflow-hidden font-almarai text-right">
      {/* Sticky Header */}
      <div className="sticky top-0 z-10 bg-brand-bg/95 backdrop-blur-xs px-3.5 py-3 border-b border-brand-border/80 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-extrabold text-brand-dark m-0">طلبات جاهزة للإسناد</h2>
            <p className="text-[11px] text-brand-muted m-0">اختر طلباً أو مجموعة متوافقة لإسنادها لسائق</p>
          </div>
          <span className="bg-brand-card border border-brand-border rounded-full px-2.5 py-0.5 text-xs font-extrabold text-brand-dark tabular-nums">
            {orders.length}
          </span>
        </div>

        {/* Tools */}
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <select
            aria-label="ترتيب الطلبات"
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value as 'oldest' | 'newest')}
            className="h-8 px-2.5 rounded-lg border border-brand-border bg-brand-card text-brand-dark font-bold cursor-pointer"
          >
            <option value="oldest">الأقدم انتظاراً أولاً</option>
            <option value="newest">الأحدث أولاً</option>
          </select>

          <button
            type="button"
            onClick={() => setGroupByRegion((p) => !p)}
            className={`h-8 px-2.5 rounded-lg border font-bold cursor-pointer transition-colors ${
              groupByRegion
                ? 'bg-brand-primary text-white border-brand-primary'
                : 'bg-brand-card text-brand-dark border-brand-border'
            }`}
          >
            تجميع حسب الوجهة
          </button>
        </div>

        {incompatibleCount > 0 && (
          <div className="text-[11px] text-brand-muted bg-brand-card rounded-lg px-2.5 py-1.5 border border-brand-border/60 flex items-center justify-between gap-2">
            <span>{incompatibleCount} طلبات مخفية لعدم توافق المسار/النوع مع التحديد</span>
            <button
              type="button"
              onClick={() => setShowIncompatible((p) => !p)}
              className="text-brand-primary font-bold hover:underline cursor-pointer shrink-0"
            >
              {showIncompatible ? 'إخفاء' : 'عرض الكل'}
            </button>
          </div>
        )}
      </div>

      {/* Body */}
      <div className="p-2.5 space-y-2 overflow-y-auto flex-1">
        {isLoading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-20 rounded-xl bg-brand-card animate-pulse" />
          ))
        ) : visibleOrders.length === 0 ? (
          <div className="py-12 text-center text-xs text-brand-muted">
            لا توجد طلبات جاهزة للإسناد حالياً.
          </div>
        ) : (
          groupedByRegion.map(([regionKey, regionLabel, items]) => {
            const selectableIds = items
              .filter((o) => o.canSelect && !o.incomingTransfer && o.isCompatible)
              .map((o) => o.orderId);

            return (
              <div key={regionKey} className="space-y-1.5">
                {groupByRegion && (
                  <div className="flex items-center justify-between px-1.5 pt-1 text-[11px]">
                    <span className="font-extrabold text-brand-dark">
                      الوجهة: {regionLabel} ({items.length})
                    </span>
                    {selectableIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => onSelectAllInRegion(regionKey, selectableIds)}
                        className="text-brand-primary font-bold hover:underline cursor-pointer"
                      >
                        تحديد المتاح ({selectableIds.length})
                      </button>
                    )}
                  </div>
                )}

                {items.map((ord) => {
                  const isSelected = selectedOrderIds.includes(ord.orderId);
                  const isIncoming = Boolean(ord.incomingTransfer);
                  const isBlocked =
                    !ord.canSelect ||
                    isIncoming ||
                    (hasSelection && !ord.isCompatible && !isSelected);
                  const wait = formatRelativeMinutes(ord.waitingSince);
                  const waitColor =
                    wait.minutes > 120
                      ? 'text-rose-700 font-bold'
                      : wait.minutes > 60
                      ? 'text-amber-700 font-bold'
                      : 'text-brand-muted';
                  const typeBadge = getTaskTypeBadge(ord.legType);

                  return (
                    <div
                      key={ord.orderId}
                      className={`rounded-xl px-3 py-2.5 border transition-colors flex items-start gap-2.5 ${
                        isSelected
                          ? 'bg-brand-primary-soft/50 border-brand-primary'
                          : isBlocked
                          ? 'bg-brand-card/60 border-brand-border/60 opacity-70'
                          : 'bg-brand-card border-brand-border/80 hover:border-brand-primary/50'
                      }`}
                    >
                      {/* Checkbox or Lock */}
                      <div className="pt-0.5 shrink-0">
                        {isIncoming ? (
                          <span title="قادم من هب آخر" className="text-brand-muted block pt-0.5">
                            <Lock className="w-3.5 h-3.5" />
                          </span>
                        ) : (
                          <input
                            type="checkbox"
                            aria-label={`تحديد الطلب ${ord.orderNumber}`}
                            disabled={isBlocked}
                            checked={isSelected}
                            onChange={() =>
                              onToggleOrder(
                                ord.orderId,
                                ord.requiresFullGroup ? ord.groupOrderIds : undefined
                              )
                            }
                            className="w-4 h-4 accent-brand-primary cursor-pointer disabled:cursor-not-allowed"
                          />
                        )}
                      </div>

                      {/* Order Row Content */}
                      <button
                        type="button"
                        onClick={() => onOpenOrderDetails(ord)}
                        className="flex-1 text-right space-y-1.5 cursor-pointer min-w-0"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <Package className="w-3.5 h-3.5 text-brand-primary shrink-0" />
                            <span className="text-[13px] font-bold text-brand-dark truncate">
                              {ord.customerName}
                            </span>
                            <span className="text-xs font-mono font-bold text-brand-dark tabular-nums shrink-0">
                              {ord.orderNumber}
                            </span>
                          </div>
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded border shrink-0 ${typeBadge.cls}`}
                          >
                            {typeBadge.label}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="text-brand-muted truncate">
                            {ord.storeName}
                            {ord.originRegionName ? ` (${ord.originRegionName})` : ''} &larr;{' '}
                            {ord.destinationCity || ord.destinationRegionName || ord.destinationRegionId}
                          </span>
                          <span className={`shrink-0 tabular-nums ${waitColor}`}>{!ord.canSelect && ord.orderTiming === 'scheduled' ? 'بانتظار الموعد' : wait.text}</span>
                        </div>

                        <OrderTimingBadge timing={ord} />
                        {/* Subtotal, items count & group hint */}
                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                          {typeof ord.subtotal === 'number' && ord.subtotal > 0 && (
                            <span className="font-bold text-brand-dark tabular-nums">
                              {ord.subtotal.toLocaleString('en-US')} ₪
                            </span>
                          )}
                          {typeof ord.itemsCount === 'number' && ord.itemsCount > 0 && (
                            <span className="text-brand-muted">({ord.itemsCount} صنف)</span>
                          )}
                          {ord.requiresFullGroup && (
                            <span className="px-1.5 py-0.5 rounded bg-brand-primary-soft text-brand-primary text-[10px] font-bold">
                              مجموعة ({ord.groupProgress.totalCount} طلبات معاً)
                            </span>
                          )}
                        </div>

                        {/* Group / Transfer / Blocked Badges */}
                        {isIncoming && ord.incomingTransfer && (
                          <div className="text-[11px] text-purple-800 bg-purple-50 border border-purple-200 rounded-md px-2 py-0.5 inline-block font-medium">
                            تحويل جاري: {ord.incomingTransfer.fromRegionName || ord.incomingTransfer.fromRegionId} &larr;{' '}
                            {ord.incomingTransfer.toRegionName || ord.incomingTransfer.toRegionId} ·{' '}
                            {ord.incomingTransfer.driverName}
                          </div>
                        )}

                        {ord.groupProgress.hasCancelledOrder && (
                          <div className="text-[11px] text-rose-700 bg-rose-50 border border-rose-200 rounded-md px-2 py-0.5 inline-block font-bold">
                            يتضمن طلب ملغي — المتبقي {ord.groupProgress.readyCount} من{' '}
                            {ord.groupProgress.totalCount}
                          </div>
                        )}

                        {!ord.canSelect && ord.blockedReason && (
                          <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2 py-1 font-medium">
                            {ord.blockedReason}
                          </div>
                        )}

                        {hasSelection && !ord.isCompatible && ord.incompatibleReason && (
                          <div className="text-[11px] text-brand-muted">
                            غير متوافق: {ord.incompatibleReason}
                          </div>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            );
          })
        )}
      </div>
    </section>
  );
};

'use client';

import React, { useState, useMemo } from 'react';
import type { BoardReadyOrder } from '../../types/admin.types';
import { formatRelativeMinutes, getTaskTypeBadge } from '../../utils/deliveryErrors';

interface DispatchReadyColumnProps {
  orders: BoardReadyOrder[];
  selectedOrderIds: string[];
  onToggleOrder: (orderId: string) => void;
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
  const [sortOrder, setSortOrder] = useState<'oldest' | 'newest'>('oldest');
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
    () => (hasSelection ? sortedOrders.filter((o) => !o.isCompatible && !selectedOrderIds.includes(o.orderId)).length : 0),
    [hasSelection, sortedOrders, selectedOrderIds]
  );

  const visibleOrders = useMemo(() => {
    if (!hasSelection || showIncompatible) return sortedOrders;
    return sortedOrders.filter((o) => o.isCompatible || selectedOrderIds.includes(o.orderId));
  }, [hasSelection, showIncompatible, sortedOrders, selectedOrderIds]);

  const groupedByRegion = useMemo(() => {
    if (!groupByRegion) return [['all', visibleOrders] as const];
    const map = new Map<string, BoardReadyOrder[]>();
    for (const o of visibleOrders) {
      const reg = o.destinationRegionId || 'أخرى';
      if (!map.has(reg)) map.set(reg, []);
      map.get(reg)!.push(o);
    }
    return Array.from(map.entries());
  }, [groupByRegion, visibleOrders]);

  return (
    <section className="bg-[#eceef1] rounded-xl border border-brand-border flex flex-col max-h-[calc(100vh-240px)] min-h-[320px] overflow-hidden font-almarai text-right">
      {/* Sticky Header */}
      <div className="sticky top-0 z-10 bg-[#eceef1] px-3.5 py-2.5 border-b border-brand-border space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-black text-brand-dark m-0">طلبات جاهزة للإسناد</h2>
            <p className="text-[12px] text-brand-muted m-0">اختر طلبات ثم أسندها لسائق</p>
          </div>
          <span className="bg-brand-card border border-brand-border rounded-full px-2.5 py-0.5 text-xs font-bold text-brand-dark">
            {orders.length}
          </span>
        </div>

        {/* Tools */}
        <div className="flex flex-wrap items-center gap-2 text-[12px]">
          <select
            aria-label="ترتيب الطلبات"
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value as 'oldest' | 'newest')}
            className="h-8 px-2 rounded-lg border border-brand-border bg-brand-card text-brand-dark font-bold cursor-pointer"
          >
            <option value="oldest">الأقدم أولاً</option>
            <option value="newest">الأحدث أولاً</option>
          </select>

          <button
            type="button"
            onClick={() => setGroupByRegion((p) => !p)}
            className={`h-8 px-2.5 rounded-lg border font-bold cursor-pointer ${
              groupByRegion
                ? 'bg-brand-primary text-white border-brand-primary'
                : 'bg-brand-card text-brand-dark border-brand-border'
            }`}
          >
            تجميع حسب الوجهة
          </button>
        </div>

        {incompatibleCount > 0 && (
          <div className="text-[12px] text-brand-muted bg-brand-card/70 rounded-lg px-2.5 py-1.5 flex items-center justify-between gap-2">
            <span>{incompatibleCount} طلبات مخفية لأنها لا تتوافق مع الاختيار</span>
            <button
              type="button"
              onClick={() => setShowIncompatible((p) => !p)}
              className="text-brand-primary font-bold hover:underline cursor-pointer"
            >
              {showIncompatible ? 'إخفاءها' : 'عرضها'}
            </button>
          </div>
        )}
      </div>

      {/* Body */}
      <div className="p-2.5 space-y-2 overflow-y-auto flex-1">
        {isLoading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-16 rounded-lg bg-brand-card/70 animate-pulse" />
          ))
        ) : visibleOrders.length === 0 ? (
          <div className="py-12 text-center text-xs text-brand-muted">
            لا توجد طلبات جاهزة للإسناد حالياً.
          </div>
        ) : (
          groupedByRegion.map(([regionKey, items]) => {
            const selectableIds = items
              .filter((o) => o.canSelect && !o.incomingTransfer && o.isCompatible)
              .map((o) => o.orderId);

            return (
              <div key={regionKey} className="space-y-1.5">
                {groupByRegion && (
                  <div className="flex items-center justify-between px-1.5 pt-1 text-[12px]">
                    <span className="font-black text-brand-dark">الوجهة: {regionKey} ({items.length})</span>
                    {selectableIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => onSelectAllInRegion(regionKey, selectableIds)}
                        className="text-brand-primary font-bold hover:underline cursor-pointer"
                      >
                        تحديد كل المتاح في هذه المنطقة
                      </button>
                    )}
                  </div>
                )}

                {items.map((ord) => {
                  const isSelected = selectedOrderIds.includes(ord.orderId);
                  const isIncoming = Boolean(ord.incomingTransfer);
                  const isBlocked = !ord.canSelect || isIncoming || (hasSelection && !ord.isCompatible && !isSelected);
                  const wait = formatRelativeMinutes(ord.waitingSince);
                  const waitColor = wait.minutes > 120 ? 'text-red-700 font-bold' : wait.minutes > 60 ? 'text-amber-700 font-bold' : 'text-brand-muted';
                  const typeBadge = getTaskTypeBadge(ord.legType);

                  return (
                    <div
                      key={ord.orderId}
                      className={`rounded-lg px-3 py-2.5 border transition-colors flex items-start gap-2.5 ${
                        isSelected
                          ? 'bg-blue-50/70 border-brand-primary'
                          : isBlocked
                          ? 'bg-brand-card/50 border-brand-border/60 opacity-65'
                          : 'bg-brand-card/90 border-brand-border hover:bg-brand-card'
                      }`}
                    >
                      {/* Checkbox or Lock */}
                      <div className="pt-0.5 shrink-0">
                        {isIncoming ? (
                          <span title="قادم من هب آخر" className="text-sm">🔒</span>
                        ) : (
                          <input
                            type="checkbox"
                            aria-label={`تحديد الطلب ${ord.orderNumber}`}
                            disabled={isBlocked}
                            checked={isSelected}
                            onChange={() => onToggleOrder(ord.orderId)}
                            className="w-4 h-4 accent-brand-primary cursor-pointer disabled:cursor-not-allowed"
                          />
                        )}
                      </div>

                      {/* Order Row Content */}
                      <button
                        type="button"
                        onClick={() => onOpenOrderDetails(ord)}
                        className="flex-1 text-right space-y-1 cursor-pointer min-w-0"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span aria-hidden="true">📦</span>
                            <span className="text-[13px] font-bold text-brand-dark truncate">{ord.customerName}</span>
                            <span className="text-[13px] font-black text-brand-dark tabular-nums">{ord.orderNumber}</span>
                          </div>
                          <span className={`text-[11px] px-1.5 py-0.5 rounded border shrink-0 ${typeBadge.cls}`}>
                            {typeBadge.label}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2 text-[12px]">
                          <span className="text-brand-muted truncate">
                            {ord.storeName} ← {ord.destinationCity || ord.destinationRegionId}
                          </span>
                          <span className={`shrink-0 ${waitColor}`}>{wait.text}</span>
                        </div>

                        {/* Group / Transfer / Blocked Badges */}
                        {isIncoming && ord.incomingTransfer && (
                          <div className="text-[11px] text-brand-muted bg-brand-surface rounded px-2 py-0.5 inline-block">
                            قادم من هب {ord.incomingTransfer.fromRegionId} · مع {ord.incomingTransfer.driverName}
                          </div>
                        )}

                        {ord.groupProgress.hasCancelledOrder && (
                          <div className="text-[11px] text-red-700 bg-red-50 border border-red-200 rounded px-2 py-0.5 inline-block font-bold">
                            طلب ملغي — صار {ord.groupProgress.readyCount} من {ord.groupProgress.totalCount}
                          </div>
                        )}

                        {!ord.canSelect && ord.blockedReason && (
                          <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-0.5">
                            {ord.blockedReason} — لا يمكن الإسناد قبل وصول كل طلبات المجموعة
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

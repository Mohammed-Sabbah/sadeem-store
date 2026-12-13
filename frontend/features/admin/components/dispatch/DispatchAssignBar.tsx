'use client';

import React, { useState } from 'react';
import type { BoardDriver, BoardReadyOrder } from '../../types/admin.types';

interface DispatchAssignBarProps {
  selectedOrders: BoardReadyOrder[];
  drivers: BoardDriver[];
  isSubmitting: boolean;
  onAssignAndCreate: (driverId: string) => void;
  onCreateWithoutDriver: () => void;
  onClearSelection: () => void;
}

export const DispatchAssignBar: React.FC<DispatchAssignBarProps> = ({
  selectedOrders,
  drivers,
  isSubmitting,
  onAssignAndCreate,
  onCreateWithoutDriver,
  onClearSelection,
}) => {
  const [driverId, setDriverId] = useState('');

  if (selectedOrders.length === 0) return null;

  const uniqueStoresCount = new Set(selectedOrders.map((o) => o.storeName)).size;

  const formatTasksCount = (count: number) => {
    if (count === 0) return 'متاح';
    if (count === 1) return 'مهمة واحدة';
    if (count === 2) return 'مهمتان';
    return `${count} مهام`;
  };

  return (
    <div className="sticky bottom-3 z-20 bg-brand-card border-2 border-brand-primary rounded-2xl shadow-lg p-3.5 flex flex-wrap items-center justify-between gap-3 font-almarai text-right">
      <div className="text-sm font-black text-brand-dark">
        تم اختيار {selectedOrders.length} طلبات من {uniqueStoresCount} متاجر
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <select
          aria-label="اختر السائق"
          value={driverId}
          onChange={(e) => setDriverId(e.target.value)}
          className="h-11 px-3 rounded-xl border border-brand-border bg-brand-surface text-xs font-bold text-brand-dark min-w-[220px] cursor-pointer"
        >
          <option value="">اختر السائق...</option>
          {drivers.map((d) => (
            <option key={d._id} value={d._id}>
              {d.isAvailable ? '🟢' : '🟠'} {d.name} — {formatTasksCount(d.activeTasksCount)}
            </option>
          ))}
        </select>

        <button
          type="button"
          disabled={isSubmitting || !driverId}
          onClick={() => onAssignAndCreate(driverId)}
          className="min-h-[44px] px-4 rounded-xl bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-black transition-colors disabled:opacity-50 cursor-pointer"
        >
          {isSubmitting ? 'جارٍ التنفيذ...' : 'إنشاء وإسناد'}
        </button>

        <button
          type="button"
          disabled={isSubmitting}
          onClick={onCreateWithoutDriver}
          className="min-h-[44px] px-4 rounded-xl border border-brand-border bg-brand-surface hover:bg-brand-border/40 text-brand-dark text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer"
        >
          إنشاء بدون إسناد
        </button>

        <button
          type="button"
          disabled={isSubmitting}
          onClick={onClearSelection}
          className="min-h-[44px] px-3 rounded-xl text-xs font-bold text-brand-muted hover:text-brand-dark cursor-pointer"
        >
          إلغاء التحديد
        </button>
      </div>
    </div>
  );
};

'use client';

import React from 'react';
import Link from 'next/link';
import type { DeliveryBoardResponse } from '../../types/admin.types';

interface DispatchBoardHeaderProps {
  board?: DeliveryBoardResponse;
  hubRegionId: string;
  onHubChange: (val: string) => void;
  typeFilter: string;
  onTypeChange: (val: string) => void;
  attentionFilter: string;
  onAttentionToggle: (val: string) => void;
  search: string;
  onSearchChange: (val: string) => void;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  onManualRefresh: () => void;
  isFetching: boolean;
  dataUpdatedAt: number;
}

const TYPE_CHIPS = [
  { id: '', label: 'الكل' },
  { id: 'COLLECTING', label: 'تجميع' },
  { id: 'HUB_TRANSFER', label: 'تحويل' },
  { id: 'FINAL_DELIVERY', label: 'نهائي' },
  { id: 'LOCAL_DELIVERY', label: 'محلي' },
  { id: 'RESTAURANT_DIRECT', label: 'مطعم' },
];

export const DispatchBoardHeader: React.FC<DispatchBoardHeaderProps> = ({
  board,
  hubRegionId,
  onHubChange,
  typeFilter,
  onTypeChange,
  attentionFilter,
  onAttentionToggle,
  search,
  onSearchChange,
  searchInputRef,
  onManualRefresh,
  isFetching,
  dataUpdatedAt,
}) => {
  const counts = board?.attentionCounts || { failed: 0, delayed: 0, unstarted: 0, incompleteGroup: 0 };
  const inTransitCount = board?.wayToHub.inTransit.length || 0;
  const completedCount = board?.completedTodayTasks.length || 0;
  const lastUpdatedText = dataUpdatedAt
    ? new Date(dataUpdatedAt).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })
    : '—';

  const attentionPills = [
    { id: 'delayed', label: 'متأخرة (>2س)', count: counts.delayed, cls: 'border-red-300 bg-red-50 text-red-700' },
    { id: 'unstarted', label: 'لم تبدأ (>30د)', count: counts.unstarted, cls: 'border-amber-300 bg-amber-50 text-amber-800' },
    { id: 'incomplete_group', label: 'مجموعة ناقصة', count: counts.incompleteGroup, cls: 'border-amber-300 bg-amber-50 text-amber-800' },
  ].filter((c) => c.count > 0);

  return (
    <div className="bg-brand-card rounded-xl border border-brand-border p-3 space-y-2.5 font-almarai text-right">
      {/* Row 1: Title, Hub, Search, Archive Links, Refresh */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="flex items-center gap-2">
          <h1 className="text-base sm:text-lg font-black text-brand-dark m-0">لوحة التوصيل</h1>
          <select
            aria-label="اختيار الهب"
            value={hubRegionId}
            onChange={(e) => onHubChange(e.target.value)}
            className="h-9 px-2.5 rounded-lg border border-brand-border bg-brand-surface text-xs font-bold text-brand-dark cursor-pointer"
          >
            <option value="">كل الهبات</option>
            {(board?.hubs || []).map((h) => (
              <option key={h._id} value={h.regionId}>
                {h.name} ({h.regionId})
              </option>
            ))}
          </select>
        </div>

        <div className="relative flex-1 min-w-[200px] max-w-xs">
          <input
            ref={searchInputRef}
            type="text"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="بحث: طلب، زبون، سائق، متجر..."
            className="w-full h-9 pr-3 pl-8 rounded-lg border border-brand-border bg-brand-surface text-xs text-brand-dark focus:outline-none focus:border-brand-primary"
          />
          <kbd className="absolute left-2 top-2 text-[11px] text-brand-muted border border-brand-border rounded px-1 bg-brand-card">
            /
          </kbd>
        </div>

        <div className="mr-auto flex flex-wrap items-center gap-1.5 text-xs">
          <Link
            href="/admin/delivery/archive?tab=failed"
            className={`min-h-[36px] px-2.5 rounded-lg border font-bold inline-flex items-center no-underline ${
              counts.failed > 0
                ? 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
                : 'border-brand-border bg-brand-surface text-brand-muted'
            }`}
          >
            فشلت ({counts.failed})
          </Link>
          <Link
            href="/admin/delivery/archive?tab=transfers"
            className="min-h-[36px] px-2.5 rounded-lg border border-brand-border bg-brand-surface hover:bg-brand-border/40 text-brand-dark font-bold inline-flex items-center no-underline"
          >
            تحويلات ({inTransitCount})
          </Link>
          <Link
            href="/admin/delivery/archive?tab=completed"
            className="min-h-[36px] px-2.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold inline-flex items-center no-underline"
          >
            مكتملة اليوم ({completedCount})
          </Link>
          <button
            type="button"
            onClick={onManualRefresh}
            disabled={isFetching}
            title={`آخر تحديث: ${lastUpdatedText}`}
            className="min-h-[36px] px-3 rounded-lg border border-brand-border bg-brand-card hover:bg-brand-surface text-xs font-bold text-brand-dark cursor-pointer disabled:opacity-60"
          >
            {isFetching ? 'تحديث...' : `تحديث (${lastUpdatedText})`}
          </button>
        </div>
      </div>

      {/* Row 2: Type Segmented Filter + Optional Attention Pills */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-brand-border/60">
        <div className="flex flex-wrap items-center gap-1 bg-brand-surface p-1 rounded-lg border border-brand-border/70">
          {TYPE_CHIPS.map((chip) => {
            const active = typeFilter === chip.id;
            return (
              <button
                key={chip.id || 'all'}
                type="button"
                onClick={() => onTypeChange(chip.id)}
                className={`h-7 px-2.5 rounded-md text-xs font-bold cursor-pointer transition-colors ${
                  active
                    ? 'bg-brand-primary text-white shadow-2xs'
                    : 'text-brand-dark hover:bg-brand-card'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>

        {attentionPills.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-brand-muted">تنبيهات:</span>
            {attentionPills.map((chip) => {
              const active = attentionFilter === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => onAttentionToggle(chip.id)}
                  className={`h-7 px-2.5 rounded-full border text-[11px] font-bold cursor-pointer ${
                    active ? 'ring-2 ring-brand-primary ' + chip.cls : chip.cls
                  }`}
                >
                  {chip.label} ({chip.count})
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

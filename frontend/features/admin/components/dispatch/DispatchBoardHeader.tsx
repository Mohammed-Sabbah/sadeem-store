'use client';

import React from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  MapPin,
  PackageCheck,
  RefreshCw,
  Route,
  Users,
} from 'lucide-react';
import type { DeliveryBoardResponse } from '../../types/admin.types';
import type { DispatchDrawerMode } from './DispatchDetailsDrawer';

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
  onOpenDrawer: (mode: Exclude<DispatchDrawerMode, null>) => void;
  isFetching: boolean;
  dataUpdatedAt: number;
}

const TYPE_CHIPS = [
  { id: '', label: 'الكل' },
  { id: 'COLLECTING', label: 'تجميع' },
  { id: 'HUB_TRANSFER', label: 'تحويل هب' },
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
  onOpenDrawer,
  isFetching,
  dataUpdatedAt,
}) => {
  const counts = board?.attentionCounts || {
    failed: 0,
    delayed: 0,
    unstarted: 0,
    incompleteGroup: 0,
  };
  const inTransit = board?.wayToHub.inTransit || [];
  const arrivedCount = board?.wayToHub.arrivedCount || 0;
  const readySelectCount = board?.wayToHub.readyCount || 0;
  const completedTasks = board?.completedTodayTasks || [];
  const failedTasks = board?.failedTasks || [];
  const drivers = board?.drivers || [];
  const availableDriversCount = drivers.filter((d) => d.isAvailable).length;

  const updatedTimestamp = board?.generatedAt ? new Date(board.generatedAt).getTime() : dataUpdatedAt;
  const lastUpdatedText = updatedTimestamp
    ? new Date(updatedTimestamp).toLocaleTimeString('ar-EG', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : '—';

  const attentionPills = [
    {
      id: 'delayed',
      label: 'متأخرة (>2س)',
      count: counts.delayed,
      cls: 'border-rose-200 bg-rose-50 text-rose-700',
    },
    {
      id: 'unstarted',
      label: 'لم تبدأ (>30د)',
      count: counts.unstarted,
      cls: 'border-amber-200 bg-amber-50 text-amber-800',
    },
    {
      id: 'incomplete_group',
      label: 'بانتظار بقية المجموعة',
      count: counts.incompleteGroup,
      cls: 'border-amber-200 bg-amber-50 text-amber-800',
    },
  ].filter((c) => c.count > 0);

  return (
    <div className="bg-brand-card rounded-2xl border border-brand-border/80 p-3.5 sm:p-4 space-y-3 shadow-[0_1px_3px_rgba(23,23,42,0.03)] font-almarai text-right">
      {/* Row 1: Title, Hub Select, Search, Archive & Refresh */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="flex items-center gap-2.5">
          <h1 className="text-base sm:text-lg font-extrabold text-brand-dark m-0">
            لوحة التوصيل
          </h1>
          <select
            aria-label="اختيار الهب"
            value={hubRegionId}
            onChange={(e) => onHubChange(e.target.value)}
            className="h-9 px-2.5 rounded-xl border border-brand-border bg-brand-bg text-xs font-bold text-brand-dark cursor-pointer"
          >
            <option value="">كل المراكز والهبات</option>
            {(board?.hubs || []).map((h) => (
              <option key={h._id} value={h.regionId}>
                {h.name} · {h.regionName || h.regionId}
              </option>
            ))}
          </select>
        </div>

        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <input
            ref={searchInputRef}
            type="text"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="بحث: رقم طلب، زبون، سائق، متجر، مدينة..."
            className="w-full h-9 pr-3 pl-8 rounded-xl border border-brand-border bg-brand-bg text-xs text-brand-dark focus:outline-none focus:border-brand-primary"
          />
          <kbd className="absolute left-2 top-2 text-[11px] text-brand-muted border border-brand-border rounded px-1 bg-brand-card">
            /
          </kbd>
        </div>

        <div className="mr-auto flex flex-wrap items-center gap-2 text-xs">
          <Link
            href="/admin/delivery/archive"
            className="h-9 px-3 rounded-xl border border-brand-border/80 bg-white hover:bg-brand-bg text-brand-dark font-bold inline-flex items-center gap-1.5 no-underline transition-colors"
          >
            <Archive className="w-3.5 h-3.5 text-brand-muted" />
            <span>السجل الكامل</span>
          </Link>

          <button
            type="button"
            onClick={onManualRefresh}
            disabled={isFetching}
            title={`آخر تحديث: ${lastUpdatedText}`}
            className="h-9 px-3 rounded-xl border border-brand-border/80 bg-white hover:bg-brand-bg text-xs font-bold text-brand-dark cursor-pointer disabled:opacity-60 inline-flex items-center gap-1.5 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-brand-muted ${isFetching ? 'animate-spin' : ''}`} />
            <span>{isFetching ? 'تحديث...' : lastUpdatedText}</span>
          </button>
        </div>
      </div>

      {/* Row 2: Live Logistics Telemetry (Surfacing wayToHub, drivers, completedToday, failed) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 pt-2 border-t border-brand-border/50 text-xs">
        <div className="rounded-xl bg-brand-bg/70 border border-brand-border/60 px-3 py-2 flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-brand-muted inline-flex items-center gap-1">
            <PackageCheck className="w-3.5 h-3.5 text-brand-primary" />
            جاهز للإسناد
          </span>
          <strong className="text-sm font-extrabold text-brand-dark tabular-nums">
            {readySelectCount}
          </strong>
        </div>

        <div className="rounded-xl bg-brand-bg/70 border border-brand-border/60 px-3 py-2 flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-brand-muted inline-flex items-center gap-1">
            <MapPin className="w-3.5 h-3.5 text-sky-600" />
            وصلت للهَب
          </span>
          <strong className="text-sm font-extrabold text-brand-dark tabular-nums">
            {arrivedCount}
          </strong>
        </div>

        <button
          type="button"
          onClick={() => onOpenDrawer({ kind: 'transfers', inTransit, arrivedCount })}
          className="rounded-xl bg-brand-bg/70 hover:bg-brand-primary-soft/60 border border-brand-border/60 px-3 py-2 flex items-center justify-between gap-2 cursor-pointer transition-colors text-right"
        >
          <span className="text-[11px] font-medium text-brand-muted inline-flex items-center gap-1">
            <Route className="w-3.5 h-3.5 text-purple-600" />
            تحويلات جارية
          </span>
          <strong className="text-sm font-extrabold text-brand-primary tabular-nums">
            {inTransit.length}
          </strong>
        </button>

        <button
          type="button"
          onClick={() => onOpenDrawer({ kind: 'drivers', drivers })}
          className="rounded-xl bg-brand-bg/70 hover:bg-brand-primary-soft/60 border border-brand-border/60 px-3 py-2 flex items-center justify-between gap-2 cursor-pointer transition-colors text-right"
        >
          <span className="text-[11px] font-medium text-brand-muted inline-flex items-center gap-1">
            <Users className="w-3.5 h-3.5 text-brand-trust" />
            مناديب متاحون
          </span>
          <strong className="text-sm font-extrabold text-brand-dark tabular-nums">
            {availableDriversCount}/{drivers.length}
          </strong>
        </button>

        <button
          type="button"
          onClick={() => onOpenDrawer({ kind: 'completed', tasks: completedTasks })}
          className="rounded-xl bg-brand-trust-soft/50 hover:bg-brand-trust-soft border border-brand-trust-border/70 px-3 py-2 flex items-center justify-between gap-2 cursor-pointer transition-colors text-right"
        >
          <span className="text-[11px] font-bold text-brand-trust inline-flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" />
            مكتملة اليوم
          </span>
          <strong className="text-sm font-extrabold text-brand-trust tabular-nums">
            {completedTasks.length}
          </strong>
        </button>

        <button
          type="button"
          onClick={() => onOpenDrawer({ kind: 'failed', tasks: failedTasks })}
          className={`rounded-xl border px-3 py-2 flex items-center justify-between gap-2 cursor-pointer transition-colors text-right ${
            counts.failed > 0
              ? 'bg-rose-50 hover:bg-rose-100 border-rose-200 text-rose-700'
              : 'bg-brand-bg/70 hover:bg-brand-bg border-brand-border/60 text-brand-muted'
          }`}
        >
          <span className="text-[11px] font-bold inline-flex items-center gap-1">
            <AlertTriangle className="w-3.5 h-3.5" />
            مهام فاشلة
          </span>
          <strong className="text-sm font-extrabold tabular-nums">{counts.failed}</strong>
        </button>
      </div>

      {/* Row 3: Type Segmented Filter + Attention Pills */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-brand-border/50">
        <div className="flex flex-wrap items-center gap-1 bg-brand-bg p-1 rounded-xl border border-brand-border/70">
          {TYPE_CHIPS.map((chip) => {
            const active = typeFilter === chip.id;
            return (
              <button
                key={chip.id || 'all'}
                type="button"
                onClick={() => onTypeChange(chip.id)}
                className={`h-7 px-2.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                  active
                    ? 'bg-brand-primary text-white shadow-2xs'
                    : 'text-brand-dark hover:bg-white'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>

        {attentionPills.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-brand-muted">تصفية التنبيهات:</span>
            {attentionPills.map((chip) => {
              const active = attentionFilter === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => onAttentionToggle(chip.id)}
                  className={`h-7 px-2.5 rounded-full border text-[11px] font-bold cursor-pointer transition-all ${
                    active ? `ring-2 ring-brand-primary ${chip.cls}` : chip.cls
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

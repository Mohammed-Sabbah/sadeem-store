'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { AlertTriangle } from 'lucide-react';
import {
  useDeliveryBoardQuery,
  useDeliveryBoardMutations,
} from '@/features/admin/queries/useDeliveryBoard';
import { DispatchBoardHeader } from '@/features/admin/components/dispatch/DispatchBoardHeader';
import { DispatchReadyColumn } from '@/features/admin/components/dispatch/DispatchReadyColumn';
import { DispatchTasksColumn } from '@/features/admin/components/dispatch/DispatchTasksColumn';
import { DispatchAssignBar } from '@/features/admin/components/dispatch/DispatchAssignBar';
import {
  DispatchDetailsDrawer,
  type DispatchDrawerMode,
} from '@/features/admin/components/dispatch/DispatchDetailsDrawer';
import type { AdminDeliveryTask } from '@/features/admin/types/admin.types';

export default function AdminDeliveryBoardPage() {
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const [hubRegionId, setHubRegionId] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [attentionFilter, setAttentionFilter] = useState('');
  const [search, setSearch] = useState('');
  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);
  const [mobileTab, setMobileTab] = useState<'ready' | 'pending' | 'inprogress'>('ready');
  const [drawerMode, setDrawerMode] = useState<DispatchDrawerMode>(null);

  const {
    data: board,
    isLoading,
    isFetching,
    error,
    refetch,
    dataUpdatedAt,
  } = useDeliveryBoardQuery({
    hubRegionId,
    type: typeFilter,
    search,
    attention: attentionFilter,
    selectedOrderIds,
  });

  const {
    createTaskMutation,
    assignDriverMutation,
    cancelTaskMutation,
    retryTaskMutation,
  } = useDeliveryBoardMutations(() => setSelectedOrderIds([]));

  useEffect(() => {
    if (!board) return;
    const generated = Date.parse(board.generatedAt);
    const upcoming = board.readyOrders
      .filter(o => !o.canSelect && o.orderTiming === 'scheduled' && o.scheduledAt)
      .map(o => Date.parse(o.scheduledAt!) - generated)
      .filter(delay => delay > 0);
    if (!upcoming.length) return;
    const timer = setTimeout(() => void refetch(), Math.min(...upcoming));
    return () => clearTimeout(timer);
  }, [board, refetch]);

  // Keyboard shortcut "/" to focus search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Keep selectedOrderIds synced with currently selectable orders on the board
  const effectiveSelectedOrderIds = useMemo(() => {
    if (!board || selectedOrderIds.length === 0) return selectedOrderIds;
    const availableIds = new Set(
      board.readyOrders
        .filter((o) => o.canSelect && !o.incomingTransfer)
        .map((o) => o.orderId)
    );
    return selectedOrderIds.filter((id) => availableIds.has(id));
  }, [board, selectedOrderIds]);

  // Keep open drawer live-synced on poll
  const activeDrawerMode = useMemo<DispatchDrawerMode>(() => {
    if (!board || !drawerMode) return drawerMode;
    if (drawerMode.kind === 'order') {
      const order = board.readyOrders.find(o => o.orderId === drawerMode.order.orderId);
      return order ? { kind: 'order', order } : null;
    }
    if (drawerMode.kind === 'task') {
      const allTasks = [
        ...board.pendingTasks,
        ...board.inProgressTasks,
        ...board.failedTasks,
        ...board.completedTodayTasks,
      ];
      const updated = allTasks.find((t) => t._id === drawerMode.task._id);
      return updated ? { kind: 'task', task: updated } : drawerMode;
    }
    if (drawerMode.kind === 'failed') {
      return { kind: 'failed', tasks: board.failedTasks };
    }
    if (drawerMode.kind === 'completed') {
      return { kind: 'completed', tasks: board.completedTodayTasks };
    }
    if (drawerMode.kind === 'transfers') {
      return {
        kind: 'transfers',
        inTransit: board.wayToHub.inTransit,
        arrivedCount: board.wayToHub.arrivedCount,
      };
    }
    if (drawerMode.kind === 'drivers') {
      return { kind: 'drivers', drivers: board.drivers };
    }
    return drawerMode;
  }, [board, drawerMode]);

  const selectedOrders = useMemo(() => {
    if (!board) return [];
    const set = new Set(effectiveSelectedOrderIds);
    return board.readyOrders.filter((o) => set.has(o.orderId));
  }, [board, effectiveSelectedOrderIds]);

  const toggleOrderSelection = (orderId: string, groupOrderIds?: string[]) => {
    const targetIds = groupOrderIds && groupOrderIds.length > 1 ? groupOrderIds : [orderId];
    setSelectedOrderIds((prev) => {
      const isSelected = prev.includes(orderId);
      if (isSelected) {
        return prev.filter((id) => !targetIds.includes(id));
      }
      return Array.from(new Set([...prev, ...targetIds]));
    });
  };

  const handleSelectAllInRegion = (_regionId: string, orderIds: string[]) => {
    setSelectedOrderIds((prev) => Array.from(new Set([...prev, ...orderIds])));
  };

  const handleQuickCancel = (task: AdminDeliveryTask) => {
    setDrawerMode({ kind: 'task', task });
  };

  const isMutating =
    createTaskMutation.isPending ||
    assignDriverMutation.isPending ||
    cancelTaskMutation.isPending ||
    retryTaskMutation.isPending;

  const failedTasks = board?.failedTasks || [];

  return (
    <div className="space-y-4 pb-20 font-almarai text-right">
      <DispatchBoardHeader
        board={board}
        hubRegionId={hubRegionId}
        onHubChange={(val) => {
          setHubRegionId(val);
          setSelectedOrderIds([]);
        }}
        typeFilter={typeFilter}
        onTypeChange={setTypeFilter}
        attentionFilter={attentionFilter}
        onAttentionToggle={(val) => setAttentionFilter((prev) => (prev === val ? '' : val))}
        search={search}
        onSearchChange={setSearch}
        searchInputRef={searchInputRef}
        onManualRefresh={() => void refetch()}
        onOpenDrawer={(mode) => setDrawerMode(mode)}
        isFetching={isFetching}
        dataUpdatedAt={dataUpdatedAt}
      />

      {failedTasks.length > 0 && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 font-bold text-rose-800">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              يوجد {failedTasks.length} مهام توصيل فاشلة تتطلب مراجعة وإعادة محاولة.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setDrawerMode({ kind: 'failed', tasks: failedTasks })}
            className="h-8 px-3 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer transition-colors"
          >
            مراجعة ومعالجة الفشل
          </button>
        </div>
      )}

      {error && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 flex items-center justify-between gap-3 text-xs">
          <span className="font-bold text-rose-700">
            {(error as Error).message || 'تعذر تحميل لوحة التوصيل'}
          </span>
          <button
            type="button"
            onClick={() => void refetch()}
            className="h-9 px-4 rounded-lg bg-rose-600 text-white font-extrabold cursor-pointer"
          >
            إعادة المحاولة
          </button>
        </div>
      )}

      {/* Mobile Column Switcher */}
      <div className="lg:hidden flex gap-1.5 bg-brand-card p-1.5 rounded-xl border border-brand-border text-xs font-bold">
        <button
          type="button"
          onClick={() => setMobileTab('ready')}
          className={`flex-1 min-h-[40px] rounded-lg cursor-pointer ${
            mobileTab === 'ready' ? 'bg-brand-primary text-white' : 'text-brand-dark'
          }`}
        >
          جاهزة ({board?.readyOrders.length || 0})
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('pending')}
          className={`flex-1 min-h-[40px] rounded-lg cursor-pointer ${
            mobileTab === 'pending' ? 'bg-brand-primary text-white' : 'text-brand-dark'
          }`}
        >
          بانتظار البدء ({board?.pendingTasks.length || 0})
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('inprogress')}
          className={`flex-1 min-h-[40px] rounded-lg cursor-pointer ${
            mobileTab === 'inprogress' ? 'bg-brand-primary text-white' : 'text-brand-dark'
          }`}
        >
          جارية ({board?.inProgressTasks.length || 0})
        </button>
      </div>

      {/* 3 Columns Grid: 40fr / 30fr / 30fr on Desktop */}
      <div className="grid grid-cols-1 lg:grid-cols-[40fr_30fr_30fr] gap-3.5 items-start">
        <div className={mobileTab === 'ready' ? 'block' : 'hidden lg:block'}>
          <DispatchReadyColumn
            orders={board?.readyOrders || []}
            selectedOrderIds={effectiveSelectedOrderIds}
            onToggleOrder={toggleOrderSelection}
            onSelectAllInRegion={handleSelectAllInRegion}
            onOpenOrderDetails={(order) => setDrawerMode({ kind: 'order', order })}
            isLoading={isLoading}
          />
        </div>

        <div className={mobileTab === 'pending' ? 'block' : 'hidden lg:block'}>
          <DispatchTasksColumn
            title="مهام بانتظار البدء"
            subtitle="بدون سائق أو مُسندة ولم تبدأ بعد"
            variant="pending"
            tasks={board?.pendingTasks || []}
            isLoading={isLoading}
            emptyText="لا توجد مهام بانتظار البدء."
            onOpenTask={(task) => setDrawerMode({ kind: 'task', task })}
            onQuickReassign={(task) => setDrawerMode({ kind: 'task', task })}
            onQuickCancel={handleQuickCancel}
          />
        </div>

        <div className={mobileTab === 'inprogress' ? 'block' : 'hidden lg:block'}>
          <DispatchTasksColumn
            title="مهام جارية"
            subtitle="المندوب في الطريق للتنفيذ"
            variant="inprogress"
            tasks={board?.inProgressTasks || []}
            isLoading={isLoading}
            emptyText="لا توجد مهام جارية حالياً."
            onOpenTask={(task) => setDrawerMode({ kind: 'task', task })}
          />
        </div>
      </div>

      {/* Sticky Bottom Assignment Bar */}
      <DispatchAssignBar
        selectedOrders={selectedOrders}
        drivers={board?.drivers || []}
        isSubmitting={createTaskMutation.isPending}
        onAssignAndCreate={(driverId) =>
          createTaskMutation.mutate({ orderIds: effectiveSelectedOrderIds, driverId })
        }
        onCreateWithoutDriver={() =>
          createTaskMutation.mutate({ orderIds: effectiveSelectedOrderIds, driverId: null })
        }
        onClearSelection={() => setSelectedOrderIds([])}
      />

      {/* Slide-over Details Drawer */}
      <DispatchDetailsDrawer
        mode={activeDrawerMode}
        drivers={board?.drivers || []}
        isSubmitting={isMutating}
        onClose={() => setDrawerMode(null)}
        onSelectTask={(task) => setDrawerMode({ kind: 'task', task })}
        onAssignDriver={(taskId, driverId) => assignDriverMutation.mutate({ taskId, driverId })}
        onCancelTask={(taskId) => {
          cancelTaskMutation.mutate(taskId);
          setDrawerMode(null);
        }}
        onRetryTask={(taskId) => {
          retryTaskMutation.mutate(taskId);
          setDrawerMode(null);
        }}
        onQuickAssignOrder={(orderIds) =>
          setSelectedOrderIds((prev) => Array.from(new Set([...prev, ...orderIds])))
        }
      />
    </div>
  );
}

'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useToast } from '@/components/ui/toast';
import { useDeliveryBoardQuery, useDeliveryBoardMutations } from '@/features/admin/queries/useDeliveryBoard';
import { DispatchBoardHeader } from '@/features/admin/components/dispatch/DispatchBoardHeader';
import { DispatchReadyColumn } from '@/features/admin/components/dispatch/DispatchReadyColumn';
import { DispatchTasksColumn } from '@/features/admin/components/dispatch/DispatchTasksColumn';
import { DispatchAssignBar } from '@/features/admin/components/dispatch/DispatchAssignBar';
import { DispatchDetailsDrawer, type DispatchDrawerMode } from '@/features/admin/components/dispatch/DispatchDetailsDrawer';
import type { AdminDeliveryTask } from '@/features/admin/types/admin.types';

export default function AdminDeliveryBoardPage() {
  const toast = useToast();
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

  // Keyboard shortcut "/" to focus search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === '/' && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Keep selectedOrderIds synced if an order disappears during polling
  useEffect(() => {
    if (!board || selectedOrderIds.length === 0) return;
    const availableIds = new Set(board.readyOrders.filter((o) => o.canSelect && !o.incomingTransfer).map((o) => o.orderId));
    const kept = selectedOrderIds.filter((id) => availableIds.has(id));
    if (kept.length !== selectedOrderIds.length) {
      setSelectedOrderIds(kept);
      toast.info('تم تحديث التحديد بعد تغيّر حالة بعض الطلبات.');
    }
  }, [board, selectedOrderIds, toast]);

  // Keep open task drawer updated on poll
  useEffect(() => {
    if (!board || drawerMode?.kind !== 'task') return;
    const allTasks = [
      ...board.pendingTasks,
      ...board.inProgressTasks,
      ...board.failedTasks,
      ...board.completedTodayTasks,
    ];
    const updated = allTasks.find((t) => t._id === drawerMode.task._id);
    if (updated && updated.status !== drawerMode.task.status) {
      setDrawerMode({ kind: 'task', task: updated });
    }
  }, [board, drawerMode]);

  const selectedOrders = useMemo(() => {
    if (!board) return [];
    const set = new Set(selectedOrderIds);
    return board.readyOrders.filter((o) => set.has(o.orderId));
  }, [board, selectedOrderIds]);

  const toggleOrderSelection = (orderId: string) => {
    setSelectedOrderIds((prev) =>
      prev.includes(orderId) ? prev.filter((id) => id !== orderId) : [...prev, orderId]
    );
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
        isFetching={isFetching}
        dataUpdatedAt={dataUpdatedAt}
      />

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-center justify-between gap-3 text-xs">
          <span className="font-bold text-red-700">{(error as Error).message || 'تعذر تحميل لوحة التوصيل'}</span>
          <button
            type="button"
            onClick={() => void refetch()}
            className="h-9 px-4 rounded-lg bg-red-600 text-white font-black cursor-pointer"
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
          className={`flex-1 min-h-[40px] rounded-lg cursor-pointer ${mobileTab === 'ready' ? 'bg-brand-primary text-white' : 'text-brand-dark'}`}
        >
          جاهزة ({board?.readyOrders.length || 0})
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('pending')}
          className={`flex-1 min-h-[40px] rounded-lg cursor-pointer ${mobileTab === 'pending' ? 'bg-brand-primary text-white' : 'text-brand-dark'}`}
        >
          بانتظار البدء ({board?.pendingTasks.length || 0})
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('inprogress')}
          className={`flex-1 min-h-[40px] rounded-lg cursor-pointer ${mobileTab === 'inprogress' ? 'bg-brand-primary text-white' : 'text-brand-dark'}`}
        >
          جارية ({board?.inProgressTasks.length || 0})
        </button>
      </div>

      {/* 3 Columns Grid: 40fr / 30fr / 30fr on Desktop */}
      <div className="grid grid-cols-1 lg:grid-cols-[40fr_30fr_30fr] gap-3.5 items-start">
        <div className={mobileTab === 'ready' ? 'block' : 'hidden lg:block'}>
          <DispatchReadyColumn
            orders={board?.readyOrders || []}
            selectedOrderIds={selectedOrderIds}
            onToggleOrder={toggleOrderSelection}
            onSelectAllInRegion={handleSelectAllInRegion}
            onOpenOrderDetails={(order) => setDrawerMode({ kind: 'order', order })}
            isLoading={isLoading}
          />
        </div>

        <div className={mobileTab === 'pending' ? 'block' : 'hidden lg:block'}>
          <DispatchTasksColumn
            title="مهام بانتظار البدء"
            subtitle="مُسندة والسائق لم يبدأ"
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
            subtitle="السائق في الطريق"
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
          createTaskMutation.mutate({ orderIds: selectedOrderIds, driverId })
        }
        onCreateWithoutDriver={() =>
          createTaskMutation.mutate({ orderIds: selectedOrderIds, driverId: null })
        }
        onClearSelection={() => setSelectedOrderIds([])}
      />

      {/* Slide-over Details Drawer */}
      <DispatchDetailsDrawer
        mode={drawerMode}
        drivers={board?.drivers || []}
        isSubmitting={isMutating}
        onClose={() => setDrawerMode(null)}
        onAssignDriver={(taskId, driverId) => assignDriverMutation.mutate({ taskId, driverId })}
        onCancelTask={(taskId) => {
          cancelTaskMutation.mutate(taskId);
          setDrawerMode(null);
        }}
        onRetryTask={(taskId) => {
          retryTaskMutation.mutate(taskId);
          setDrawerMode(null);
        }}
        onQuickAssignOrder={(orderId) => setSelectedOrderIds([orderId])}
      />
    </div>
  );
}

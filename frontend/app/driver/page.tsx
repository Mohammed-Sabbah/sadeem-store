'use client';

import { PushSettings } from '@/features/notifications/components/PushSettings';

import React, { useMemo, useState } from 'react';
import { BrandLoader } from '@/components/ui/BrandLoader';
import { IconTruck } from '@/components/ui/icons';
import { TaskCard } from '@/features/driver/components/TaskCard';
import { useOfflineTasks } from '@/features/driver/queries/useOfflineTasks';
import { useOfflineData } from '@/features/pwa/OfflineContext';
import { useDriverTasks } from '@/features/driver/queries/useDriverQueries';

type FilterTab = 'all' | 'assigned' | 'inprogress' | 'completed' | 'failed';

const FILTER_TABS: Array<{ key: FilterTab; label: string }> = [
  { key: 'all', label: 'الكل' },
  { key: 'assigned', label: 'مسندة' },
  { key: 'inprogress', label: 'قيد التنفيذ' },
  { key: 'completed', label: 'مكتملة' },
  { key: 'failed', label: 'فاشلة' },
];

export default function DriverTasksPage() {
  const [statusFilter, setStatusFilter] = useState<FilterTab>('all');
  const offline = useOfflineData();

  const { data: liveTasks, dataUpdatedAt, isLoading, isError, refetch } = useDriverTasks({
    limit: 50,
  });

  const allTasksRes = offline ? { success: true, tasks: offline.tasks, message: '' } : liveTasks;
  const allTasks = useMemo(() => allTasksRes?.tasks ?? [], [allTasksRes?.tasks]);
  useOfflineTasks(liveTasks, dataUpdatedAt);

  const counts = useMemo(() => {
    let assigned = 0;
    let inprogress = 0;
    for (const task of allTasks) {
      if (task.status === 'assigned') assigned += 1;
      else if (task.status === 'inprogress') inprogress += 1;
    }
    return { assigned, inprogress };
  }, [allTasks]);

  const filteredTasks = useMemo(() => {
    if (statusFilter === 'all') return allTasks;
    return allTasks.filter((task) => task.status === statusFilter);
  }, [allTasks, statusFilter]);

  return (
    <div className="space-y-5">
      {/* Sadeem Cosmic Driver Hero Header */}
      <header className="relative overflow-hidden rounded-[22px] [background:var(--sd-brand-gradient)] text-white p-5 shadow-[0_14px_34px_-14px_rgba(13,18,48,0.42)]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-12 -start-10 w-36 h-36 rounded-full bg-[#6E52F0]/35 blur-2xl"
        />
        <div className="relative flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <h1 className="font-alexandria text-xl font-extrabold text-white m-0">مهام التوصيل</h1>
            <p className="text-xs text-[#DCE3FA] m-0">
              متابعة المسارات المسندة وتأكيد الاستلام والتسليم
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white text-[#0D1230] text-[11px] font-extrabold tabular-nums">
              <span>{counts.assigned}</span>
              <span>مسندة</span>
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFCF5C] text-[#0D1230] text-[11px] font-extrabold tabular-nums">
              <span>{counts.inprogress}</span>
              <span>قيد التنفيذ</span>
            </span>
          </div>
        </div>
      </header>

      {!offline && <PushSettings role="courier" />}

      {/* Cosmic Navy Filter Pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
        {FILTER_TABS.map((tab) => {
          const active = statusFilter === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={`min-h-[38px] px-4 rounded-full text-xs font-extrabold whitespace-nowrap transition-colors cursor-pointer ${
                active
                  ? 'bg-[#0D1230] text-white border border-[#0D1230] shadow-xs'
                  : 'bg-[var(--brand-surface)] text-[var(--brand-dark)] border border-[var(--brand-border)] hover:border-[var(--brand-primary-border)]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tasks List */}
      {isLoading ? (
        <div className="py-16 flex justify-center">
          <BrandLoader label="جارٍ تحميل المهام..." />
        </div>
      ) : isError || allTasksRes?.success === false ? (
        <div className="bg-[var(--brand-surface)] border border-[var(--brand-border)] rounded-[20px] p-6 text-center space-y-3 shadow-[var(--shadow-subtle)]">
          <p className="text-sm font-bold text-brand-rose">
            {allTasksRes?.message || 'تعذر تحميل قائمة المهام'}
          </p>
          <button
            type="button"
            onClick={() => void refetch()}
            className="min-h-[40px] px-5 rounded-full bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-xs font-bold border-0 cursor-pointer"
          >
            إعادة المحاولة
          </button>
        </div>
      ) : filteredTasks.length === 0 ? (
        <div className="bg-[var(--brand-surface)] border border-[var(--brand-border)] rounded-[20px] p-12 text-center space-y-2 shadow-[var(--shadow-subtle)]">
          <div className="w-12 h-12 rounded-2xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] flex items-center justify-center mx-auto mb-2">
            <IconTruck size={22} />
          </div>
          <p className="text-sm font-bold text-[var(--brand-dark)]">
            لا توجد مهام ضمن هذا التصنيف
          </p>
          <p className="text-xs text-[var(--brand-muted)]">
            ستظهر هنا المهام فور إسنادها إليك من الإدارة.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredTasks.map((task) => (
            <TaskCard key={task._id} task={task} />
          ))}
        </div>
      )}
    </div>
  );
}

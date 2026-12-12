'use client';

import React, { useMemo, useState } from 'react';
import { BrandLoader } from '@/components/ui/BrandLoader';
import { IconTruck } from '@/components/ui/icons';
import { TaskCard } from '@/features/driver/components/TaskCard';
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

  const { data: allTasksRes, isLoading, isError, refetch } = useDriverTasks({
    limit: 50,
  });

  const allTasks = allTasksRes?.tasks || [];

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
      {/* Clean Page Title */}
      <header className="space-y-1">
        <h1 className="text-xl font-extrabold text-stone-900">مهام التوصيل</h1>
        <p className="text-xs text-stone-500">
          {counts.assigned} مهام مسندة • {counts.inprogress} قيد التنفيذ
        </p>
      </header>

      {/* Quiet Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
        {FILTER_TABS.map((tab) => {
          const active = statusFilter === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-colors ${
                active
                  ? 'bg-stone-900 text-white'
                  : 'bg-white text-stone-600 border border-stone-200 hover:border-stone-300'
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
        <div className="bg-white border border-stone-200 rounded-2xl p-6 text-center space-y-3">
          <p className="text-sm font-bold text-brand-rose">
            {allTasksRes?.message || 'تعذر تحميل قائمة المهام'}
          </p>
          <button
            type="button"
            onClick={() => void refetch()}
            className="px-4 py-2 rounded-xl bg-stone-900 text-white text-xs font-bold"
          >
            إعادة المحاولة
          </button>
        </div>
      ) : filteredTasks.length === 0 ? (
        <div className="bg-white border border-stone-200 rounded-2xl p-12 text-center space-y-2">
          <IconTruck size={22} className="mx-auto text-stone-300" />
          <p className="text-sm font-bold text-stone-700">
            لا توجد مهام ضمن هذا التصنيف
          </p>
          <p className="text-xs text-stone-400">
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

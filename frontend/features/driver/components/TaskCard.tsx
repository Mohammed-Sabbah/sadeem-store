'use client';

import React from 'react';
import Link from 'next/link';
import { IconChevronLeft } from '@/components/ui/icons';
import type { DriverDeliveryTask } from '../types/driver.types';
import {
  formatDateTime,
  formatMoney,
  formatShortId,
  formatTaskLocation,
  getTaskStatusMeta,
  getTaskTypeMeta,
} from '../utils/driverFormatters';
import { useRegionCatalog } from '@/features/regions/hooks/useRegionCatalog';

export function TaskCard({ task }: { task: DriverDeliveryTask }) {
  const { regions } = useRegionCatalog();
  const typeMeta = getTaskTypeMeta(task.type);
  const statusMeta = getTaskStatusMeta(task.status);
  const primaryOrigin = task.origin || task.origins?.[0];
  const primaryDestination = task.destination || task.destinations?.[0];

  return (
    <Link
      href={`/driver/tasks/${task._id}`}
      className="block bg-white border border-stone-200/90 rounded-2xl p-4 sm:p-5 hover:border-stone-300 transition-colors"
    >
      {/* Top Row: Type + ID on right, Status on left */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-sm font-bold text-stone-900 truncate">
            {typeMeta.label}
          </span>
          <span className="text-xs font-mono text-stone-400 shrink-0">
            {formatShortId(task._id)}
          </span>
        </div>

        <span
          className={`shrink-0 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${statusMeta.badgeClass}`}
        >
          {statusMeta.label}
        </span>
      </div>

      {/* Route: Clean whitespace, no nested boxes */}
      <div className="my-3.5 py-3 border-y border-stone-100 space-y-2 text-xs leading-relaxed">
        <div className="flex items-baseline gap-2">
          <span className="text-stone-400 w-7 shrink-0">من</span>
          <span className="font-semibold text-stone-800 break-words">
            {formatTaskLocation(primaryOrigin, task.originDetails, regions)}
          </span>
        </div>
        <div className="flex items-baseline gap-2">
          <span className="text-stone-400 w-7 shrink-0">إلى</span>
          <span className="font-semibold text-stone-800 break-words">
            {formatTaskLocation(primaryDestination, task.destinationDetails, regions)}
          </span>
        </div>
      </div>

      {/* Footer: Meta on right, Earning + Arrow on left */}
      <div className="flex items-center justify-between gap-3 text-xs">
        <span className="text-stone-500">
          {task.items.length} طلب • {formatDateTime(task.assignedAt || task.createdAt)}
        </span>

        <div className="flex items-center gap-1.5 text-stone-900 font-extrabold">
          <span>{formatMoney(task.driverEarning)}</span>
          <IconChevronLeft size={15} className="text-stone-400" />
        </div>
      </div>
    </Link>
  );
}

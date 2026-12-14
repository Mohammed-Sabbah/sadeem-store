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
      className="group block bg-[var(--brand-surface)] border border-[var(--brand-border)] hover:border-[var(--brand-primary-border)] rounded-[20px] p-4 sm:p-5 shadow-[var(--shadow-subtle)] hover:shadow-[var(--shadow-card)] hover:-translate-y-0.5 transition-all no-underline"
    >
      {/* Top Row: Type + ID on right, Status on left */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-alexandria text-sm font-bold text-[var(--brand-dark)] group-hover:text-[var(--brand-primary)] truncate transition-colors">
            {typeMeta.label}
          </span>
          <span className="text-xs font-mono text-[var(--brand-subtle)] shrink-0">
            {formatShortId(task._id)}
          </span>
        </div>

        <span
          className={`shrink-0 px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${statusMeta.badgeClass}`}
        >
          {statusMeta.label}
        </span>
      </div>

      {/* Route: Clean whitespace with Sadeem Indigo -> Mint dots */}
      <div className="my-3.5 py-3 border-y border-[var(--brand-border-subtle)] space-y-2 text-xs leading-relaxed">
        <div className="flex items-baseline gap-2.5">
          <span className="inline-flex items-center gap-1.5 text-[var(--brand-muted)] w-9 shrink-0 font-semibold">
            <span className="w-2 h-2 rounded-full bg-[var(--brand-primary)] shrink-0" />
            <span>من</span>
          </span>
          <span className="font-bold text-[var(--brand-dark)] break-words">
            {formatTaskLocation(primaryOrigin, task.originDetails, regions)}
          </span>
        </div>
        <div className="flex items-baseline gap-2.5">
          <span className="inline-flex items-center gap-1.5 text-[var(--brand-muted)] w-9 shrink-0 font-semibold">
            <span className="w-2 h-2 rounded-full bg-[var(--brand-glow)] shrink-0" />
            <span>إلى</span>
          </span>
          <span className="font-bold text-[var(--brand-dark)] break-words">
            {formatTaskLocation(primaryDestination, task.destinationDetails, regions)}
          </span>
        </div>
      </div>

      {/* Footer: Meta on right, Earning + Arrow on left */}
      <div className="flex items-center justify-between gap-3 text-xs">
        <span className="text-[var(--brand-muted)] font-medium">
          {task.items.length} طلب • {formatDateTime(task.assignedAt || task.createdAt)}
        </span>

        <div className="flex items-center gap-1.5 text-[var(--brand-trust)] font-extrabold">
          <span className="px-2.5 py-0.5 rounded-full bg-[var(--brand-trust-soft)] border border-[var(--brand-trust-border)] tabular-nums">
            {formatMoney(task.driverEarning)}
          </span>
          <IconChevronLeft size={15} className="text-[var(--brand-muted)] group-hover:text-[var(--brand-primary)] transition-colors" />
        </div>
      </div>
    </Link>
  );
}

'use client';

import React from 'react';
import { Drawer } from '@/components/ui/drawer';
import { Button } from '@/components/ui/button';
import {
  RETURN_REASON_LABELS,
  RETURN_STATUS_META,
  type ReturnRequestRecord,
} from '../types/return.types';
import {
  formatReturnDate,
  getReturnDriverInfo,
  getReturnOrderInfo,
  getReturnStoreInfo,
} from '../utils/returnCalculations';
import { ReturnFinancialCard } from './ReturnFinancialCard';
import { ReturnItemsSummary } from './ReturnItemsSummary';
import { ReturnFaultBadge, ReturnStatusBadge, ReturnTypeBadge } from './ReturnStatusBadge';
import { ReturnTimeline } from './ReturnTimeline';

interface CustomerReturnDetailDrawerProps {
  record: ReturnRequestRecord | null;
  onClose: () => void;
}

export function CustomerReturnDetailDrawer({
  record,
  onClose,
}: CustomerReturnDetailDrawerProps) {
  if (!record) return null;

  const store = getReturnStoreInfo(record);
  const order = getReturnOrderInfo(record);
  const driver = getReturnDriverInfo(record);
  const statusMeta = RETURN_STATUS_META[record.status];
  const reasonLabel = record.reason ? RETURN_REASON_LABELS[record.reason] : null;

  return (
    <Drawer
      isOpen={Boolean(record)}
      onClose={onClose}
      size="lg"
      title={`سجل ${record.returnNumber}`}
      description={`${store?.name || 'متجر'} · الطلب #${order?.orderNumber || '—'}`}
      bodyClassName="space-y-4"
      footer={
        <Button variant="secondary" size="md" className="w-full" onClick={onClose}>
          إغلاق
        </Button>
      }
    >
      {/* Status Banner & Meta */}
      <section className="rounded-2xl border border-[var(--brand-border)] bg-white p-4 space-y-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <ReturnTypeBadge type={record.type} />
          <ReturnStatusBadge status={record.status} />
          <ReturnFaultBadge faultParty={record.adminDecision?.faultParty} />
        </div>
        <p className="text-xs text-[var(--brand-dark)] m-0 leading-relaxed font-semibold">
          {statusMeta.description}
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-[11px] text-[var(--brand-muted)]">
          {reasonLabel && (
            <div>
              <strong>تصنيف الإدارة:</strong> {reasonLabel}
            </div>
          )}
          <div>
            <strong>تاريخ التسوية:</strong> {formatReturnDate(record.settledAt || record.createdAt)}
          </div>
          {driver?.name && (
            <div className="sm:col-span-2 text-[var(--brand-primary-hover)] font-bold">
              <strong>مندوب الاستلام:</strong> {driver.name}{' '}
              {driver.phoneNumber ? <bdi dir="ltr">({driver.phoneNumber})</bdi> : ''}
            </div>
          )}
        </div>
      </section>

      <ReturnTimeline record={record} />
      <ReturnItemsSummary record={record} />
      <ReturnFinancialCard
        role="customer"
        type={record.type}
        faultParty={record.adminDecision?.faultParty}
        liabilityParty={record.liabilityParty}
        breakdown={record.financialBreakdown}
        settledAt={record.settledAt}
      />
    </Drawer>
  );
}

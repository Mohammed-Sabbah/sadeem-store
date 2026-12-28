'use client';

import React from 'react';
import { Truck } from 'lucide-react';
import { Drawer } from '@/components/ui/drawer';
import { Button } from '@/components/ui/button';
import {
  LIABILITY_PARTY_META,
  RETURN_REASON_LABELS,
  RETURN_STATUS_META,
  RETURN_TYPE_META,
  type ReturnRequestRecord,
} from '../types/return.types';
import {
  formatReturnDate,
  getReturnDriverInfo,
  getReturnOrderInfo,
  getReturnUserInfo,
} from '../utils/returnCalculations';
import { ReturnFinancialCard } from './ReturnFinancialCard';
import { ReturnItemsSummary } from './ReturnItemsSummary';
import { ReturnFaultBadge, ReturnStatusBadge, ReturnTypeBadge } from './ReturnStatusBadge';
import { ReturnTimeline } from './ReturnTimeline';

interface MerchantReturnDetailDrawerProps {
  record: ReturnRequestRecord | null;
  onClose: () => void;
}

export function MerchantReturnDetailDrawer({
  record,
  onClose,
}: MerchantReturnDetailDrawerProps) {
  if (!record) return null;

  const order = getReturnOrderInfo(record);
  const customer = getReturnUserInfo(record);
  const driver = getReturnDriverInfo(record);
  const statusMeta = RETURN_STATUS_META[record.status];

  return (
    <Drawer
      isOpen={Boolean(record)}
      onClose={onClose}
      size="lg"
      title={`تفاصيل التسوية ${record.returnNumber}`}
      description={`${RETURN_TYPE_META[record.type].shortLabel} · الطلب #${order?.orderNumber || '—'}`}
      bodyClassName="space-y-4"
      footer={
        <Button variant="secondary" size="md" className="w-full" onClick={onClose}>
          إغلاق
        </Button>
      }
    >
      {/* Header Summary Card */}
      <section className="rounded-2xl border border-[var(--brand-border)] bg-white p-4 space-y-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <ReturnTypeBadge type={record.type} />
          <ReturnStatusBadge status={record.status} />
          <ReturnFaultBadge faultParty={record.adminDecision?.faultParty} />
        </div>
        <p className="text-xs font-bold text-[var(--brand-dark)] m-0 leading-relaxed">
          {statusMeta.description}
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-[11px] text-[var(--brand-muted)]">
          <div>
            <strong>الزبون:</strong> {customer?.name || 'عميل سديم'}
          </div>
          {record.reason && RETURN_REASON_LABELS[record.reason] && (
            <div>
              <strong>تصنيف الإدارة:</strong> {RETURN_REASON_LABELS[record.reason]}
            </div>
          )}
          {record.liabilityParty && (
            <div>
              <strong>التحمل المالي:</strong> {LIABILITY_PARTY_META[record.liabilityParty].label}
            </div>
          )}
          <div>
            <strong>تاريخ التسوية:</strong> {formatReturnDate(record.settledAt || record.createdAt)}
          </div>
          {driver?.name && (
            <div className="flex items-center gap-1 text-[var(--brand-primary-hover)] font-bold">
              <Truck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>السائق: {driver.name}</span>
            </div>
          )}
        </div>
      </section>

      <ReturnTimeline record={record} />
      <ReturnItemsSummary record={record} />

      <ReturnFinancialCard
        role="merchant"
        type={record.type}
        faultParty={record.adminDecision?.faultParty}
        liabilityParty={record.liabilityParty}
        breakdown={record.financialBreakdown}
        settledAt={record.settledAt}
      />
    </Drawer>
  );
}

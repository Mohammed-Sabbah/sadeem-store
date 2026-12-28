'use client';

import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ShieldAlert, Store, Truck, User } from 'lucide-react';
import { Drawer } from '@/components/ui/drawer';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { RETURN_QUERY_KEYS, returnRequestService } from '../services/returnRequest.service';
import {
  LIABILITY_PARTY_META,
  OPEN_RETURN_STATUSES,
  RETURN_REASON_LABELS,
  RETURN_STATUS_META,
  RETURN_TYPE_META,
  type ReturnRequestRecord,
} from '../types/return.types';
import {
  formatReturnDate,
  getReturnDriverInfo,
  getReturnOrderInfo,
  getReturnStoreInfo,
  getReturnUserInfo,
} from '../utils/returnCalculations';
import { ReturnFinancialCard } from './ReturnFinancialCard';
import { ReturnItemsSummary } from './ReturnItemsSummary';
import { ReturnFaultBadge, ReturnStatusBadge, ReturnTypeBadge } from './ReturnStatusBadge';
import { ReturnTimeline } from './ReturnTimeline';

interface AdminReturnDetailDrawerProps {
  record: ReturnRequestRecord | null;
  onClose: () => void;
  onUpdated: (updated: ReturnRequestRecord) => void;
}

export function AdminReturnDetailDrawer({
  record,
  onClose,
  onUpdated,
}: AdminReturnDetailDrawerProps) {
  if (!record) return null;
  return (
    <AdminReturnDetailDrawerInner
      key={`${record._id}:${record.status}:${record.updatedAt || ''}`}
      record={record}
      onClose={onClose}
      onUpdated={onUpdated}
    />
  );
}

function AdminReturnDetailDrawerInner({
  record,
  onClose,
  onUpdated,
}: {
  record: ReturnRequestRecord;
  onClose: () => void;
  onUpdated: (updated: ReturnRequestRecord) => void;
}) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [closeNote, setCloseNote] = useState('');

  const closeMutation = useMutation({
    mutationFn: () =>
      returnRequestService.closeLegacyReturnRequest(record._id, closeNote.trim() || undefined),
    onSuccess: (closed) => {
      toast.success('تم إغلاق السجل القديم وفك أي تجميد مرتبط به');
      void queryClient.invalidateQueries({ queryKey: RETURN_QUERY_KEYS.admin });
      void queryClient.invalidateQueries({ queryKey: RETURN_QUERY_KEYS.merchant });
      onUpdated(closed);
    },
    onError: (err: Error) => toast.error(err.message || 'تعذر إغلاق السجل'),
  });

  const customer = getReturnUserInfo(record);
  const store = getReturnStoreInfo(record);
  const order = getReturnOrderInfo(record);
  const assignedDriver = getReturnDriverInfo(record);
  const statusMeta = RETURN_STATUS_META[record.status];
  const isLegacyOpen = OPEN_RETURN_STATUSES.includes(record.status);

  return (
    <Drawer
      isOpen={Boolean(record)}
      onClose={onClose}
      size="xl"
      title={`تفاصيل التسوية ${record.returnNumber}`}
      description={`${RETURN_TYPE_META[record.type].label}${
        record.reason && RETURN_REASON_LABELS[record.reason]
          ? ` · ${RETURN_REASON_LABELS[record.reason]}`
          : ''
      }`}
      bodyClassName="space-y-5"
      footer={
        <Button variant="secondary" size="md" className="w-full" onClick={onClose}>
          إغلاق
        </Button>
      }
    >
      <section className="rounded-2xl border border-[var(--brand-border)] bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <ReturnTypeBadge type={record.type} />
          <ReturnStatusBadge status={record.status} />
          <ReturnFaultBadge faultParty={record.adminDecision?.faultParty} />
        </div>

        <p className="text-xs font-bold text-[var(--brand-dark)] m-0 leading-relaxed">
          {statusMeta.description}
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 text-xs">
          <div className="rounded-xl bg-[var(--brand-bg)] border border-[var(--brand-border-subtle)] p-2.5 space-y-0.5">
            <span className="text-[10px] font-bold text-[var(--brand-muted)] flex items-center gap-1">
              <User className="w-3 h-3" aria-hidden="true" /> الزبون
            </span>
            <strong className="text-[var(--brand-dark)] block">
              {customer?.name || '—'}
            </strong>
            {customer?.phoneNumber && (
              <bdi dir="ltr" className="text-[11px] text-[var(--brand-muted)] block">
                {customer.phoneNumber}
              </bdi>
            )}
          </div>

          <div className="rounded-xl bg-[var(--brand-bg)] border border-[var(--brand-border-subtle)] p-2.5 space-y-0.5">
            <span className="text-[10px] font-bold text-[var(--brand-muted)] flex items-center gap-1">
              <Store className="w-3 h-3" aria-hidden="true" /> المتجر والطلب
            </span>
            <strong className="text-[var(--brand-dark)] block">{store?.name || '—'}</strong>
            <span className="text-[11px] text-[var(--brand-muted)] block">
              الطلب #{order?.orderNumber || '—'} · {formatReturnDate(record.settledAt || record.createdAt)}
            </span>
          </div>

          {record.liabilityParty && (
            <div className="sm:col-span-2 rounded-xl bg-[var(--brand-bg)] border border-[var(--brand-border-subtle)] p-2.5 text-xs">
              <strong>جهة التحمل المالي:</strong> {LIABILITY_PARTY_META[record.liabilityParty].label}
            </div>
          )}

          {assignedDriver?.name && (
            <div className="sm:col-span-2 rounded-xl bg-[var(--brand-primary-soft)]/50 border border-[var(--brand-primary-border)] p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="flex items-center gap-1.5 font-bold text-[var(--brand-primary-hover)]">
                <Truck className="w-4 h-4" aria-hidden="true" />
                <span>المندوب: {assignedDriver.name}</span>
              </span>
              {assignedDriver.phoneNumber && (
                <bdi dir="ltr" className="text-[11px] font-bold text-[var(--brand-dark)]">
                  {assignedDriver.phoneNumber}
                </bdi>
              )}
            </div>
          )}
        </div>
      </section>

      <ReturnTimeline record={record} />
      <ReturnItemsSummary record={record} />
      <ReturnFinancialCard
        role="admin"
        type={record.type}
        faultParty={record.adminDecision?.faultParty}
        liabilityParty={record.liabilityParty}
        breakdown={record.financialBreakdown}
        settledAt={record.settledAt}
      />

      {isLegacyOpen && (
        <section className="rounded-2xl border border-rose-200 bg-rose-50/50 p-4 space-y-3">
          <div className="flex items-center gap-1.5 text-xs font-black text-rose-900">
            <ShieldAlert className="w-4 h-4" />
            <span>سجل قديم مفتوح — إغلاق وفك التجميد</span>
          </div>
          <textarea
            rows={2}
            value={closeNote}
            onChange={(e) => setCloseNote(e.target.value)}
            placeholder="ملاحظة الإغلاق..."
            className="w-full p-2.5 rounded-xl border border-[var(--brand-border)] bg-white text-xs"
          />
          <Button
            variant="danger"
            size="sm"
            isLoading={closeMutation.isPending}
            onClick={() => closeMutation.mutate()}
          >
            إغلاق السجل القديم الآن
          </Button>
        </section>
      )}
    </Drawer>
  );
}

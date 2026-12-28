'use client';

import React from 'react';
import { Wallet } from 'lucide-react';
import {
  LIABILITY_PARTY_META,
  REFUND_TARGET_LABELS,
  RETURN_FAULT_META,
  type ReturnFaultParty,
  type ReturnFinancialBreakdown,
  type ReturnLiabilityParty,
  type ReturnRequestType,
} from '../types/return.types';
import { formatReturnPrice, roundMoney } from '../utils/returnCalculations';

interface ReturnFinancialCardProps {
  role: 'customer' | 'merchant' | 'admin';
  type: ReturnRequestType;
  faultParty?: ReturnFaultParty | null;
  liabilityParty?: ReturnLiabilityParty;
  breakdown: ReturnFinancialBreakdown;
  isPreview?: boolean;
  settledAt?: string | null;
}

function Row({
  label,
  value,
  highlight = 'default',
  hint,
}: {
  label: string;
  value: string;
  highlight?: 'default' | 'trust' | 'rose' | 'primary';
  hint?: string;
}) {
  const valueClass =
    highlight === 'trust'
      ? 'text-[var(--brand-trust)] font-black'
      : highlight === 'rose'
      ? 'text-[var(--brand-rose)] font-black'
      : highlight === 'primary'
      ? 'text-[var(--brand-primary-hover)] font-black'
      : 'text-[var(--brand-dark)] font-bold';

  return (
    <div className="flex items-start justify-between gap-3 py-1.5 text-xs">
      <div className="text-[var(--brand-muted)] leading-snug">
        <span>{label}</span>
        {hint && <span className="block text-[10px] text-[var(--brand-muted)]/85 mt-0.5">{hint}</span>}
      </div>
      <span className={`tabular-nums shrink-0 ${valueClass}`}>{value}</span>
    </div>
  );
}

export function ReturnFinancialCard({
  role,
  type,
  faultParty,
  liabilityParty = 'merchant',
  breakdown,
  isPreview = false,
  settledAt,
}: ReturnFinancialCardProps) {
  const customerOwes =
    type === 'exchange'
      ? roundMoney(Math.max(0, breakdown.exchangePriceDifference + breakdown.customerDeliveryDeduction))
      : 0;

  const isMerchantFault = faultParty === 'merchant';
  const refundTargetLabel =
    REFUND_TARGET_LABELS[breakdown.refundTarget || 'storeCredit'];

  return (
    <section className="rounded-2xl border border-[var(--brand-border)] bg-[var(--brand-bg)]/70 p-4 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--brand-border)]">
        <div className="flex items-center gap-1.5">
          <Wallet className="w-4 h-4 text-[var(--brand-primary)]" aria-hidden="true" />
          <h4 className="text-xs font-black text-[var(--brand-dark)] m-0">
            {isPreview ? 'معاينة التسوية المالية' : 'الملخص المالي للتسوية'}
          </h4>
        </div>
        <span className="text-[11px] font-bold text-[var(--brand-muted)]">
          {settledAt
            ? 'مُنفّذة بالمحفظة'
            : type === 'compensation'
            ? LIABILITY_PARTY_META[liabilityParty].label
            : faultParty
            ? RETURN_FAULT_META[faultParty].shortLabel
            : 'تقديري'}
        </span>
      </div>

      <div className="divide-y divide-[var(--brand-border-subtle)]">
        {type !== 'compensation' && (
          <Row
            label="قيمة الأصناف المشمولة (الصافي المدفوع)"
            value={formatReturnPrice(breakdown.netPaidItemsAmount)}
            hint={
              breakdown.grossItemsAmount !== breakdown.netPaidItemsAmount
                ? `القيمة قبل خصم الكوبون: ${formatReturnPrice(breakdown.grossItemsAmount)}`
                : undefined
            }
          />
        )}

        {type === 'exchange' && (
          <>
            <Row
              label="قيمة الأصناف البديلة المختارة"
              value={formatReturnPrice(breakdown.exchangeNewItemsAmount)}
            />
            <Row
              label="فرق السعر في الاستبدال"
              value={
                breakdown.exchangePriceDifference > 0
                  ? `+${formatReturnPrice(breakdown.exchangePriceDifference)} (على الزبون)`
                  : breakdown.exchangePriceDifference < 0
                  ? `−${formatReturnPrice(Math.abs(breakdown.exchangePriceDifference))} (فائض للزبون)`
                  : '0 ₪ (متساوي)'
              }
              highlight={
                breakdown.exchangePriceDifference > 0
                  ? 'rose'
                  : breakdown.exchangePriceDifference < 0
                  ? 'trust'
                  : 'default'
              }
            />
          </>
        )}

        {type !== 'compensation' && (role === 'customer' || role === 'admin') && (
          <Row
            label="رسوم التوصيل على الزبون"
            value={
              breakdown.customerDeliveryDeduction > 0
                ? formatReturnPrice(breakdown.customerDeliveryDeduction)
                : '0 ₪ (مُعفى)'
            }
            hint={
              faultParty === 'merchant' || faultParty === 'platform'
                ? 'تم الإعفاء وفق قرار المراجعة المعتمد'
                : 'تُطبق وفق شروط التوصيل المعتمدة'
            }
            highlight={breakdown.customerDeliveryDeduction === 0 ? 'trust' : 'default'}
          />
        )}

        {(role === 'merchant' || role === 'admin') && (
          <>
            {type !== 'compensation' && (
              <>
                <Row
                  label="أجر السائق (70% من التوصيل)"
                  value={formatReturnPrice(breakdown.driverDeliveryShare)}
                />
                <Row
                  label="حصة المنصة من التوصيل (30%)"
                  value={
                    isMerchantFault || faultParty === 'platform'
                      ? '0 ₪ (معفاة)'
                      : formatReturnPrice(breakdown.platformDeliveryShare)
                  }
                  highlight={isMerchantFault || faultParty === 'platform' ? 'trust' : 'default'}
                />
                <Row
                  label="تحمّل التاجر من رسوم التوصيل"
                  value={formatReturnPrice(breakdown.merchantDeliveryDeduction)}
                  highlight={breakdown.merchantDeliveryDeduction > 0 ? 'rose' : 'default'}
                />
                <Row
                  label="العمولة المعكوسة للمنصة"
                  value={formatReturnPrice(breakdown.platformCommissionReversed)}
                />
              </>
            )}

            <Row
              label={
                type === 'compensation'
                  ? 'مبلغ التعويض المخصوم من المتجر'
                  : 'إجمالي الخصم من مستحقات المتجر'
              }
              value={formatReturnPrice(breakdown.storeNetDeduction)}
              highlight={breakdown.storeNetDeduction > 0 ? 'rose' : 'trust'}
              hint={
                liabilityParty === 'platform' && type !== 'exchange'
                  ? 'تتحمل المنصة التكلفة دون خصم على المتجر'
                  : 'إذا لم يكفِ الرصيد المتاح، يُسجل الفرق تلقائياً في ذمم المتجر ويُخصم من مبيعاته القادمة'
              }
            />
          </>
        )}
      </div>

      {/* Bottom Outcome Highlight */}
      {(role === 'customer' || role === 'admin') && (
        <div
          className={`rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${
            customerOwes > 0
              ? 'bg-[var(--brand-rose-soft)]/70 border-[var(--brand-rose-border)] text-[var(--brand-rose)]'
              : 'bg-[var(--brand-trust-soft)] border-[var(--brand-trust-border)] text-[var(--brand-trust-deep)]'
          }`}
        >
          <div className="space-y-0.5">
            <strong className="block font-extrabold">
              {customerOwes > 0
                ? 'المبلغ المطلوب خصمه من محفظة الزبون'
                : type === 'compensation'
                ? 'مبلغ التعويض المودع لمحفظة الزبون'
                : 'المبلغ المسترد لمحفظة الزبون'}
            </strong>
            {breakdown.customerRefundAmount > 0 && (
              <span className="text-[11px] opacity-90 block">{refundTargetLabel}</span>
            )}
          </div>
          <strong className="text-base font-black tabular-nums">
            {customerOwes > 0
              ? formatReturnPrice(customerOwes)
              : formatReturnPrice(breakdown.customerRefundAmount)}
          </strong>
        </div>
      )}
    </section>
  );
}

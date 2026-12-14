'use client';

import React, { useState } from 'react';
import { IconCheck, IconCopy } from '@/components/ui/icons';
import { PAYMENT_RAILS, PaymentRailId } from '../constants/paymentRails';
import { usePublicPaymentAccountsQuery } from '../hooks/useUserWallet';

interface DepositAccountCardProps {
  railId: PaymentRailId;
}

export const DepositAccountCard: React.FC<DepositAccountCardProps> = ({ railId }) => {
  const [copiedAccount, setCopiedAccount] = useState(false);
  const [copiedIban, setCopiedIban] = useState(false);

  const { data: liveAccounts = [] } = usePublicPaymentAccountsQuery();
  const baseRail = PAYMENT_RAILS[railId];
  const liveMatch = liveAccounts.find(
    (acc: any) => acc.code === railId || acc.provider === baseRail.backendProvider
  );
  const rail = liveMatch
    ? {
        ...baseRail,
        name: liveMatch.name || baseRail.name,
        depositAccount: liveMatch.accountNumber || baseRail.depositAccount,
        depositIban: liveMatch.iban || baseRail.depositIban,
        depositAccountHolder: liveMatch.accountHolder || baseRail.depositAccountHolder,
        depositInstruction: liveMatch.instruction || baseRail.depositInstruction,
      }
    : baseRail;
  const { theme } = rail;

  const copyToClipboard = async (text: string, setCopiedState: (v: boolean) => void) => {
    try {
      if (navigator?.clipboard) {
        await navigator.clipboard.writeText(text);
        setCopiedState(true);
        setTimeout(() => setCopiedState(false), 2200);
      }
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  return (
    <div
      style={{
        borderTopColor: theme.primary,
        borderTopWidth: '3px',
      }}
      className="bg-[var(--brand-card-inset)] rounded-[var(--radius-md)] border border-[var(--brand-border)] p-3.5 sm:p-4 space-y-3 font-almarai text-right shadow-[var(--shadow-subtle)] relative transition-all"
    >
      {/* Header: Monogram & Official Provider Name */}
      <div className="flex items-center gap-2 border-b border-[var(--brand-border-subtle)] pb-2.5">
        <span
          style={{
            backgroundColor: theme.primary,
            color: '#FFFFFF',
          }}
          className="w-6 h-6 rounded-[var(--radius-chip)] text-[10px] font-black tracking-wide flex items-center justify-center shrink-0 shadow-[var(--shadow-subtle)]"
        >
          {theme.monogram}
        </span>
        <h4 className="text-xs font-black text-[var(--brand-dark)] m-0 truncate">
          {rail.name}
        </h4>
      </div>

      {/* Account Number Box with 1-Click Copy */}
      <div
        style={{
          borderColor: theme.borderSoft,
        }}
        className="bg-[var(--brand-surface)] rounded-[var(--radius-sm)] p-2.5 border flex items-center justify-between gap-3 shadow-[var(--shadow-subtle)] flex-wrap"
      >
        <div className="min-w-0">
          <span className="text-[10px] text-[var(--brand-muted)] block font-medium">
            {rail.accountLabel}
          </span>
          <bdi
            dir="ltr"
            className="text-sm sm:text-base font-black text-[var(--brand-dark)] tabular-nums tracking-wider inline-block"
          >
            {rail.depositAccount}
          </bdi>
        </div>

        <button
          type="button"
          onClick={() => copyToClipboard(rail.depositAccount, setCopiedAccount)}
          aria-label={`نسخ ${rail.accountLabel}`}
          style={
            copiedAccount
              ? {
                  backgroundColor: theme.primary,
                  borderColor: theme.primary,
                  color: '#FFFFFF',
                }
              : undefined
          }
          className={`min-h-[44px] sm:min-h-[38px] px-3 rounded-[var(--radius-chip)] text-xs font-bold transition-all inline-flex items-center gap-1.5 cursor-pointer active:scale-95 shadow-[var(--shadow-subtle)] shrink-0 ${
            copiedAccount
              ? 'text-white border'
              : 'bg-[var(--brand-surface-alt)] text-[var(--brand-dark)] border border-[var(--brand-border)] hover:border-[var(--brand-primary)]'
          }`}
        >
          {copiedAccount ? (
            <>
              <IconCheck size={14} />
              <span>تم النسخ</span>
            </>
          ) : (
            <>
              <IconCopy size={14} className="text-[var(--brand-muted)]" />
              <span>نسخ الرقم</span>
            </>
          )}
        </button>
      </div>

      {/* IBAN Row if Bank */}
      {rail.depositIban && (
        <div className="bg-[var(--brand-bg)] rounded-[var(--radius-sm)] p-2.5 border border-[var(--brand-border)] flex items-center justify-between text-xs gap-2 flex-wrap">
          <div className="min-w-0 flex-1">
            <span className="text-[10px] text-[var(--brand-muted)] block font-medium">الآيبان (IBAN)</span>
            <bdi
              dir="ltr"
              className="tabular-nums text-[11px] font-bold text-[var(--brand-dark)] block truncate"
            >
              {rail.depositIban}
            </bdi>
          </div>
          <button
            type="button"
            onClick={() => copyToClipboard(rail.depositIban || '', setCopiedIban)}
            aria-label="نسخ رقم الآيبان"
            className="min-h-[40px] sm:min-h-[34px] text-[11px] font-bold px-2.5 rounded-[var(--radius-chip)] border border-[var(--brand-border)] bg-[var(--brand-surface)] text-[var(--brand-dark)] hover:border-[var(--brand-primary)] transition-all shrink-0 active:scale-95 cursor-pointer shadow-[var(--shadow-subtle)] inline-flex items-center gap-1"
          >
            {copiedIban ? (
              <>
                <IconCheck size={12} className="text-[var(--brand-trust)]" />
                <span className="text-[var(--brand-trust)]">تم النسخ</span>
              </>
            ) : (
              <>
                <IconCopy size={12} className="text-[var(--brand-muted)]" />
                <span>نسخ الآيبان</span>
              </>
            )}
          </button>
        </div>
      )}

      {/* Beneficiary Name (Plain Text, No Copy Button) */}
      <div className="text-[11px] text-[var(--brand-muted)] flex items-center gap-1.5 pt-0.5">
        <span>المستفيد:</span>
        <strong className="text-[var(--brand-dark)] font-bold">{rail.depositAccountHolder}</strong>
      </div>

      {/* Instruction */}
      <p className="text-[10px] sm:text-[11px] text-[var(--brand-muted)] leading-relaxed m-0 border-t border-[var(--brand-border-subtle)] pt-2">
        {rail.depositInstruction}
      </p>
    </div>
  );
};

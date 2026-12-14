'use client';

import React, { useState } from 'react';
import { IconCheck, IconCopy } from '@/components/ui/icons';
import { resolveAccountTheme } from './PaymentRailSelector';
import type { PublicPaymentAccount } from '../types/wallet.types';

interface DepositAccountCardProps {
  account: PublicPaymentAccount | null;
  isLoading?: boolean;
}

export const DepositAccountCard: React.FC<DepositAccountCardProps> = ({
  account,
  isLoading = false,
}) => {
  const [copiedAccount, setCopiedAccount] = useState(false);
  const [copiedIban, setCopiedIban] = useState(false);

  if (isLoading && !account) {
    return (
      <div
        aria-busy="true"
        className="bg-[var(--brand-bg)] rounded-[14px] border border-[var(--brand-border)] p-4 space-y-3 animate-pulse"
      >
        <div className="h-4 w-1/2 rounded bg-white" />
        <div className="h-12 w-full rounded bg-white" />
        <div className="h-3 w-2/3 rounded bg-white" />
      </div>
    );
  }

  if (!account) {
    return null;
  }

  const theme = resolveAccountTheme(account);
  const accountLabel =
    account.accountLabel?.trim() ||
    (account.type === 'bank' ? 'رقم الحساب البنكي' : 'رقم الحساب / المحفظة');
  const typeLabel = account.type === 'bank' ? 'حساب بنكي' : 'محفظة إلكترونية';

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
      className="bg-white rounded-[16px] border border-[var(--brand-border)] p-3.5 sm:p-4 space-y-3 font-almarai text-right shadow-[var(--shadow-subtle)] relative transition-all"
    >
      {/* Header: Monogram, Name & Live DB Classification */}
      <div className="flex items-center justify-between gap-2 border-b border-[var(--brand-border-subtle)] pb-2.5 flex-wrap">
        <div className="flex items-center gap-2 min-w-0">
          <span
            style={{
              backgroundColor: theme.primary,
              color: '#FFFFFF',
            }}
            className="w-7 h-7 rounded-[8px] text-[10px] font-black tracking-wide flex items-center justify-center shrink-0 shadow-[var(--shadow-subtle)]"
          >
            {theme.monogram}
          </span>
          <div className="min-w-0">
            <h4 className="text-xs sm:text-[13px] font-black text-[var(--brand-dark)] m-0 truncate">
              {account.name}
            </h4>
            <span className="text-[10.5px] text-[var(--brand-muted)] block truncate">
              {typeLabel}
              {account.badge ? ` · ${account.badge}` : ''}
            </span>
          </div>
        </div>

        <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-[var(--brand-bg)] border border-[var(--brand-border)] text-[var(--brand-muted)] shrink-0">
          {account.code}
        </span>
      </div>

      {/* Account Number Box with 1-Click Copy */}
      <div
        style={{
          borderColor: theme.borderSoft,
        }}
        className="bg-[var(--brand-bg)] rounded-[12px] p-2.5 border flex items-center justify-between gap-3 flex-wrap"
      >
        <div className="min-w-0">
          <span className="text-[10.5px] text-[var(--brand-muted)] block font-medium">
            {accountLabel}
          </span>
          <bdi
            dir="ltr"
            className="text-sm sm:text-base font-black text-[var(--brand-dark)] tabular-nums tracking-wider inline-block"
          >
            {account.accountNumber}
          </bdi>
        </div>

        <button
          type="button"
          onClick={() => copyToClipboard(account.accountNumber, setCopiedAccount)}
          aria-label={`نسخ ${accountLabel}`}
          style={
            copiedAccount
              ? {
                  backgroundColor: theme.primary,
                  borderColor: theme.primary,
                  color: '#FFFFFF',
                }
              : undefined
          }
          className={`min-h-[40px] sm:min-h-[36px] px-3 rounded-full text-xs font-bold transition-all inline-flex items-center gap-1.5 cursor-pointer active:scale-95 shrink-0 ${
            copiedAccount
              ? 'text-white border'
              : 'bg-white text-[var(--brand-dark)] border border-[var(--brand-border)] hover:border-[var(--brand-primary)]'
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

      {/* IBAN Row whenever defined in DB */}
      {account.iban && account.iban.trim() !== '' && (
        <div className="bg-[var(--brand-bg)] rounded-[12px] p-2.5 border border-[var(--brand-border)] flex items-center justify-between text-xs gap-2 flex-wrap">
          <div className="min-w-0 flex-1">
            <span className="text-[10.5px] text-[var(--brand-muted)] block font-medium">
              الآيبان (IBAN)
            </span>
            <bdi
              dir="ltr"
              className="tabular-nums text-[11px] font-bold text-[var(--brand-dark)] block truncate"
            >
              {account.iban}
            </bdi>
          </div>
          <button
            type="button"
            onClick={() => copyToClipboard(account.iban || '', setCopiedIban)}
            aria-label="نسخ رقم الآيبان"
            className="min-h-[36px] text-[11px] font-bold px-3 rounded-full border border-[var(--brand-border)] bg-white text-[var(--brand-dark)] hover:border-[var(--brand-primary)] transition-all shrink-0 active:scale-95 cursor-pointer inline-flex items-center gap-1"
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

      {/* Beneficiary Name */}
      <div className="text-[11.5px] text-[var(--brand-muted)] flex items-center justify-between gap-2 flex-wrap pt-0.5">
        <span>
          اسم المستفيد:{' '}
          <strong className="text-[var(--brand-dark)] font-extrabold">
            {account.accountHolder}
          </strong>
        </span>
        {account.processingTime && (
          <span className="text-[10.5px] font-bold text-[var(--brand-trust)]">
            {account.processingTime}
          </span>
        )}
      </div>

      {/* Instruction */}
      {account.instruction && account.instruction.trim() !== '' && (
        <p className="text-[11px] text-[var(--brand-muted)] leading-relaxed m-0 border-t border-[var(--brand-border-subtle)] pt-2">
          {account.instruction}
        </p>
      )}
    </div>
  );
};

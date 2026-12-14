'use client';

import React from 'react';
import { IconCheck } from '@/components/ui/icons';
import {
  PAYMENT_RAILS,
  PAYMENT_RAILS_LIST,
  PaymentRailId,
  type PaymentRailTheme,
} from '../constants/paymentRails';
import type { PublicPaymentAccount } from '../types/wallet.types';

const DEFAULT_ACCOUNT_THEME: PaymentRailTheme = {
  primary: '#4B3BE0',
  primaryHover: '#3B2CC4',
  bgSoft: '#EFEFFD',
  borderSoft: '#CCC6F7',
  borderActive: '#4B3BE0',
  badgeBg: '#EFEFFD',
  badgeText: '#3B2CC4',
  monogram: 'SD',
  appHint: '',
};

export function resolveAccountTheme(account: Pick<PublicPaymentAccount, 'code' | 'provider' | 'shortName' | 'name'>): PaymentRailTheme {
  const upperCode = (account.code || '').toUpperCase();
  if (upperCode in PAYMENT_RAILS) {
    return PAYMENT_RAILS[upperCode as PaymentRailId].theme;
  }
  if (account.provider === 'jawwalpay') return PAYMENT_RAILS.JAWWAL_PAY.theme;
  if (account.provider === 'palpay') return PAYMENT_RAILS.PAL_PAY.theme;
  if (upperCode.includes('ISLAMIC') || upperCode.includes('PIB')) {
    return PAYMENT_RAILS.PALESTINE_ISLAMIC_BANK.theme;
  }
  if (account.provider === 'palestine') return PAYMENT_RAILS.BANK_OF_PALESTINE.theme;

  const monogram =
    upperCode
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 3) ||
    (account.shortName || account.name || 'SD').slice(0, 2).toUpperCase();

  return {
    ...DEFAULT_ACCOUNT_THEME,
    monogram,
  };
}

interface DepositAccountSelectorProps {
  accounts: PublicPaymentAccount[];
  selectedAccountId: string | null;
  onSelect: (account: PublicPaymentAccount) => void;
  isLoading?: boolean;
  isError?: boolean;
  onRetry?: () => void;
  label?: string;
}

export const DepositAccountSelector: React.FC<DepositAccountSelectorProps> = ({
  accounts,
  selectedAccountId,
  onSelect,
  isLoading = false,
  isError = false,
  onRetry,
  label = 'وسيلة التحويل:',
}) => {
  return (
    <div className="space-y-2.5 font-almarai text-right">
      {label && (
        <label className="block text-xs font-black text-[var(--brand-dark)]">
          {label}
        </label>
      )}

      {isLoading && accounts.length === 0 ? (
        <div className="grid grid-cols-2 gap-2.5 animate-pulse" aria-busy="true">
          {[1, 2].map((n) => (
            <div
              key={n}
              className="h-[68px] rounded-[var(--radius-field)] bg-[var(--brand-bg)] border border-[var(--brand-border)]"
            />
          ))}
        </div>
      ) : isError && accounts.length === 0 ? (
        <div className="rounded-[14px] border border-[var(--brand-rose-border)] bg-[var(--brand-rose-soft)] p-3.5 text-center space-y-2">
          <p className="m-0 text-xs font-bold text-[var(--brand-rose)]">
            تعذر تحميل حسابات الاستقبال من الخادم
          </p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="min-h-[34px] px-4 rounded-full bg-white border border-[var(--brand-rose-border)] text-xs font-bold text-[var(--brand-rose)] cursor-pointer"
            >
              إعادة المحاولة
            </button>
          )}
        </div>
      ) : accounts.length === 0 ? (
        <div className="rounded-[14px] border border-[var(--brand-border)] bg-[var(--brand-bg)] p-4 text-center text-xs font-bold text-[var(--brand-muted)]">
          لا توجد حسابات دفع مفعّلة حالياً لاستقبال الحوالات. يرجى التواصل مع الدعم.
        </div>
      ) : (
        <div
          className={`grid gap-2.5 ${
            accounts.length === 1
              ? 'grid-cols-1'
              : accounts.length === 2
              ? 'grid-cols-2'
              : 'grid-cols-2 sm:grid-cols-3'
          }`}
        >
          {accounts.map((acc) => {
            const isSelected = selectedAccountId === acc._id;
            const theme = resolveAccountTheme(acc);

            return (
              <button
                key={acc._id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onSelect(acc)}
                style={
                  isSelected
                    ? {
                        borderColor: theme.borderActive,
                        backgroundColor: theme.bgSoft,
                        boxShadow: `0 3px 10px -2px ${theme.primary}25`,
                      }
                    : undefined
                }
                className={`p-2.5 rounded-[var(--radius-field)] border text-right transition-all cursor-pointer active:scale-[0.98] relative flex flex-col justify-between min-h-[70px] group ${
                  isSelected
                    ? 'border-2 text-[var(--brand-dark)]'
                    : 'border-[var(--brand-border)] bg-white text-[var(--brand-muted)] hover:border-[var(--brand-primary-border)] hover:text-[var(--brand-dark)] shadow-[var(--shadow-subtle)]'
                }`}
              >
                <div className="flex items-center justify-between w-full mb-1.5 gap-1.5">
                  <span
                    style={{
                      backgroundColor: isSelected ? theme.primary : theme.badgeBg,
                      color: isSelected ? '#FFFFFF' : theme.badgeText,
                      borderColor: isSelected ? theme.primary : theme.borderSoft,
                    }}
                    className="text-[10px] font-black px-1.5 py-0.5 rounded-[var(--radius-xs)] border tracking-wider transition-colors shadow-[var(--shadow-subtle)]"
                  >
                    {theme.monogram}
                  </span>

                  <span
                    style={
                      isSelected
                        ? { backgroundColor: theme.primary, borderColor: theme.primary }
                        : undefined
                    }
                    className={`w-4 h-4 rounded-full border flex items-center justify-center transition-all shrink-0 ${
                      isSelected
                        ? 'border-transparent text-white shadow-[var(--shadow-subtle)]'
                        : 'border-[var(--brand-border)] bg-white group-hover:border-[var(--brand-primary)]'
                    }`}
                  >
                    {isSelected && <IconCheck size={10} />}
                  </span>
                </div>

                <div className="min-w-0">
                  <strong
                    style={isSelected ? { color: theme.primary } : undefined}
                    className={`block text-xs font-black leading-tight truncate transition-colors ${
                      isSelected ? '' : 'text-[var(--brand-dark)]'
                    }`}
                  >
                    {acc.shortName || acc.name}
                  </strong>
                  <span className="block text-[10px] text-[var(--brand-muted)] truncate mt-0.5">
                    {acc.type === 'bank' ? 'حساب بنكي' : 'محفظة إلكترونية'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

interface PaymentRailSelectorProps {
  selectedRail: PaymentRailId;
  onSelect: (id: PaymentRailId) => void;
  label?: string;
}

export const PaymentRailSelector: React.FC<PaymentRailSelectorProps> = ({
  selectedRail,
  onSelect,
  label = 'اختر وسيلة أو قناة التحويل المالي:',
}) => {
  return (
    <div className="space-y-2.5 font-almarai text-right">
      {label && (
        <label className="block text-xs font-black text-[var(--brand-dark)]">
          {label}
        </label>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {PAYMENT_RAILS_LIST.map((rail) => {
          const isSelected = selectedRail === rail.id;
          const { theme } = rail;

          return (
            <button
              key={rail.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onSelect(rail.id)}
              style={
                isSelected
                  ? {
                      borderColor: theme.borderActive,
                      backgroundColor: theme.bgSoft,
                      boxShadow: `0 3px 10px -2px ${theme.primary}25`,
                    }
                  : undefined
              }
              className={`p-2.5 rounded-[var(--radius-field)] border text-right transition-all cursor-pointer active:scale-[0.98] relative flex flex-col justify-between min-h-[68px] group ${
                isSelected
                  ? 'border-2 text-[var(--brand-dark)]'
                  : 'border-[var(--brand-border)] bg-[var(--brand-surface)] text-[var(--brand-muted)] hover:border-[var(--brand-border)]/80 hover:bg-[var(--brand-card-inset)] hover:text-[var(--brand-dark)] shadow-[var(--shadow-subtle)]'
              }`}
            >
              {/* Top: Brand Monogram Badge & Selection Indicator */}
              <div className="flex items-center justify-between w-full mb-1">
                <span
                  style={{
                    backgroundColor: isSelected ? theme.primary : theme.badgeBg,
                    color: isSelected ? '#FFFFFF' : theme.badgeText,
                    borderColor: isSelected ? theme.primary : theme.borderSoft,
                  }}
                  className="text-[10px] font-black px-1.5 py-0.5 rounded-[var(--radius-xs)] border tracking-wider transition-colors shadow-[var(--shadow-subtle)]"
                >
                  {theme.monogram}
                </span>

                <span
                  style={isSelected ? { backgroundColor: theme.primary, borderColor: theme.primary } : undefined}
                  className={`w-4 h-4 rounded-full border flex items-center justify-center transition-all ${
                    isSelected
                      ? 'border-transparent text-white shadow-[var(--shadow-subtle)]'
                      : 'border-[var(--brand-border)] bg-[var(--brand-surface)] group-hover:border-[var(--brand-primary)]'
                  }`}
                >
                  {isSelected && <IconCheck size={10} />}
                </span>
              </div>

              {/* Bank Name */}
              <strong
                style={isSelected ? { color: theme.primary } : undefined}
                className={`block text-xs font-black leading-tight transition-colors ${
                  isSelected ? '' : 'text-[var(--brand-dark)]'
                }`}
              >
                {rail.shortName}
              </strong>
            </button>
          );
        })}
      </div>
    </div>
  );
};

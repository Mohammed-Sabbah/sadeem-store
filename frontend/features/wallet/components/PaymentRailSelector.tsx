'use client';

import React from 'react';
import { IconCheck } from '@/components/ui/icons';
import { PAYMENT_RAILS_LIST, PaymentRailId } from '../constants/paymentRails';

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

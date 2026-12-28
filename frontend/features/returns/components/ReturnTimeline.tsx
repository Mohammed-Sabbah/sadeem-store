'use client';

import React from 'react';
import { AlertTriangle, Check, Clock, Minus } from 'lucide-react';
import type { ReturnRequestRecord } from '../types/return.types';
import { formatReturnDate, getReturnTimelineSteps } from '../utils/returnCalculations';

export function ReturnTimeline({ record }: { record: ReturnRequestRecord }) {
  const steps = getReturnTimelineSteps(record);

  return (
    <section className="rounded-2xl border border-[var(--brand-border)] bg-[var(--brand-bg)]/60 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-xs font-black text-[var(--brand-dark)] m-0">مسار المعالجة والتوثيق</h4>
        <span className="text-[11px] font-bold text-[var(--brand-muted)]">
          {steps.length} مراحل
        </span>
      </div>

      <ol className="m-0 p-0 list-none space-y-3">
        {steps.map((step, index) => {
          const isLast = index === steps.length - 1;
          const badgeStyle =
            step.state === 'completed'
              ? 'bg-[var(--brand-trust)] text-white border-[var(--brand-trust)]'
              : step.state === 'current'
              ? 'bg-[var(--brand-primary)] text-white border-[var(--brand-primary)] ring-4 ring-[var(--brand-primary)]/15'
              : step.state === 'error'
              ? 'bg-[var(--brand-rose)] text-white border-[var(--brand-rose)]'
              : 'bg-white text-[var(--brand-muted)] border-[var(--brand-border)]';

          return (
            <li key={step.key} className="relative flex items-start gap-3">
              {!isLast && (
                <span
                  aria-hidden="true"
                  className={`absolute top-7 right-[13px] bottom-[-12px] w-[2px] ${
                    step.state === 'completed'
                      ? 'bg-[var(--brand-trust)]/50'
                      : 'bg-[var(--brand-border)]'
                  }`}
                />
              )}

              <span
                className={`relative z-10 w-7 h-7 rounded-full border flex items-center justify-center shrink-0 ${badgeStyle}`}
                aria-hidden="true"
              >
                {step.state === 'completed' ? (
                  <Check className="w-3.5 h-3.5" />
                ) : step.state === 'current' ? (
                  <Clock className="w-3.5 h-3.5" />
                ) : step.state === 'error' ? (
                  <AlertTriangle className="w-3.5 h-3.5" />
                ) : (
                  <Minus className="w-3.5 h-3.5" />
                )}
              </span>

              <div className="min-w-0 flex-1 space-y-1 pb-0.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="text-xs font-extrabold text-[var(--brand-dark)]">
                    {step.title}
                  </strong>
                  {step.timestamp && (
                    <span className="text-[11px] text-[var(--brand-muted)] tabular-nums">
                      {formatReturnDate(step.timestamp)}
                    </span>
                  )}
                </div>
                <p className="text-xs text-[var(--brand-muted)] m-0 leading-relaxed">
                  {step.subtitle}
                </p>
                {step.note && (
                  <div className="rounded-xl bg-white border border-[var(--brand-border)] px-3 py-2 text-[11px] text-[var(--brand-dark)] leading-relaxed">
                    <strong>ملاحظة:</strong> {step.note}
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

'use client';

import React, { useState } from 'react';
import { IconCheck, IconCopy } from '@/components/ui/icons';
import type { AdminDeliveryTask } from '@/features/admin/types/admin.types';

interface TaskVerificationCodeProps {
  task: AdminDeliveryTask;
}

export function TaskVerificationCode({ task }: TaskVerificationCodeProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const verificationCodes = task.verificationCodes?.filter((item) =>
    /^\d{6}$/.test(item.code)
  );
  const codes =
    verificationCodes && verificationCodes.length > 0
      ? verificationCodes
      : task.verificationCode && /^\d{6}$/.test(task.verificationCode)
        ? [{ orderGroupId: '', code: task.verificationCode }]
        : [];

  if (codes.length === 0) return null;

  const copyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = code;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    setCopiedKey(code);
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {codes.map((item, index) => (
        <div
          key={item.orderGroupId || `${task._id}-${index}`}
          className="inline-flex items-center gap-2 rounded-lg border border-brand-primary-border bg-brand-primary-soft px-2.5 py-1.5"
          dir="ltr"
        >
          <span className="text-[11px] font-bold text-brand-muted" dir="rtl">
            رمز التحقق
          </span>
          <strong className="text-base leading-none tracking-[0.24em] text-brand-dark tabular-nums">
            {item.code}
          </strong>
          <button
            type="button"
            onClick={() => void copyCode(item.code)}
            className="grid size-7 place-items-center rounded-md border border-brand-primary-border bg-white text-brand-primary hover:bg-brand-primary-soft cursor-pointer"
            aria-label="نسخ رمز التحقق"
            title="نسخ الرمز"
          >
            {copiedKey === item.code ? (
              <IconCheck size={13} aria-hidden="true" />
            ) : (
              <IconCopy size={13} aria-hidden="true" />
            )}
          </button>
        </div>
      ))}
    </div>
  );
}

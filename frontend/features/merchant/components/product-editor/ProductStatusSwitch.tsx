'use client';

import { cn } from '@/lib/utils';

interface ProductStatusSwitchProps {
  checked: boolean;
  label: string;
  activeText: string;
  inactiveText: string;
  onToggle?: () => void;
  disabled?: boolean;
  variant?: 'plain' | 'pill';
  className?: string;
}

/**
 * Shared draft-only activation switch matching the inventory visibility switch styling.
 */
export function ProductStatusSwitch({
  checked,
  label,
  activeText,
  inactiveText,
  onToggle,
  disabled = false,
  variant = 'plain',
  className,
}: ProductStatusSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-label={label}
      aria-checked={checked}
      disabled={disabled}
      onClick={onToggle}
      className={cn(
        'inline-flex min-h-11 cursor-pointer items-center gap-2.5 rounded-btn text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:cursor-not-allowed disabled:opacity-60',
        variant === 'pill'
          ? 'border border-brand-border bg-brand-surface px-3 shadow-2xs hover:bg-brand-bg'
          : 'px-1.5',
        checked ? 'text-brand-dark' : 'text-brand-muted',
        className
      )}
    >
      <span
        aria-hidden="true"
        className={`relative h-6 w-11 flex-none rounded-full border transition-colors ${
          checked ? 'border-brand-primary bg-brand-primary' : 'border-brand-border bg-brand-bg'
        }`}
      >
        <span
          className={`absolute top-[2px] h-[18px] w-[18px] rounded-full border border-brand-border bg-brand-surface shadow-sm transition-all ${
            checked ? 'start-[22px]' : 'start-[2px]'
          }`}
        />
      </span>
      <span aria-hidden="true">{checked ? activeText : inactiveText}</span>
    </button>
  );
}

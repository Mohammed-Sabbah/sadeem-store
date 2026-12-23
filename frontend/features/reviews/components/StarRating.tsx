'use client';

import React, { useRef } from 'react';
import { IconStar } from '@/components/ui/icons';

interface StarRatingProps {
  value: number;
  onChange?: (value: number) => void;
  label?: string;
  size?: number;
}

export function StarRating({
  value,
  onChange,
  label = 'التقييم',
  size = 25,
}: StarRatingProps) {
  const buttons = useRef<Array<HTMLButtonElement | null>>([]);

  if (!onChange) {
    return (
      <span
        dir="ltr"
        className="inline-flex items-center gap-0.5 text-[#E9A01E]"
        aria-label={`${label}: ${value} من 5`}
        title={`${value} من 5`}
      >
        {[1, 2, 3, 4, 5].map((star) => (
          <IconStar
            key={star}
            size={size}
            className={star <= Math.round(value) ? '' : 'text-[var(--brand-border)]'}
            aria-hidden="true"
          />
        ))}
      </span>
    );
  }

  const setValue = onChange;

  function moveFocus(event: React.KeyboardEvent<HTMLDivElement>, current: number) {
    let next = current;
    if (event.key === 'ArrowRight' || event.key === 'ArrowUp') next = Math.min(5, current + 1);
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') next = Math.max(1, current - 1);
    else if (event.key === 'Home') next = 1;
    else if (event.key === 'End') next = 5;
    else return;

    event.preventDefault();
    setValue(next);
    buttons.current[next - 1]?.focus();
  }

  return (
    <div
      role="radiogroup"
      aria-label={label}
      dir="ltr"
      className="inline-flex items-center gap-1"
      onKeyDown={(event) => moveFocus(event, value || 1)}
    >
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          ref={(element) => {
            buttons.current[star - 1] = element;
          }}
          type="button"
          role="radio"
          aria-checked={value === star}
          aria-label={`${star} من 5 نجوم`}
          tabIndex={value === star || (value === 0 && star === 1) ? 0 : -1}
          onClick={() => onChange(star)}
          className="w-10 h-10 grid place-items-center rounded-lg bg-transparent border-0 text-[#E9A01E] hover:bg-[#FFF7E2] focus-visible:outline-2 focus-visible:outline-brand-primary focus-visible:outline-offset-1 cursor-pointer"
        >
          <IconStar
            size={size}
            className={star <= value ? '' : 'text-[var(--brand-border)]'}
            aria-hidden="true"
          />
        </button>
      ))}
    </div>
  );
}

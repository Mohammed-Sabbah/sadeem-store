import React from 'react';
import { cn } from '@/lib/utils';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: 'primary' | 'discount' | 'trust' | 'warning' | 'neutral' | 'glow' | 'outline';
  shape?: 'pill' | 'chip';
  size?: 'sm' | 'md';
}

export function Badge({
  className,
  variant = 'neutral',
  shape = 'pill',
  size = 'md',
  children,
  ...props
}: BadgeProps) {
  const baseStyles =
    'inline-flex items-center gap-1.5 font-bold tracking-tight transition-colors whitespace-nowrap';

  const shapes = {
    pill: 'rounded-badge',
    chip: 'rounded-chip',
  };

  const variants = {
    primary: 'bg-brand-primary-soft text-brand-primary-hover border border-brand-primary-border',
    glow: 'bg-brand-primary-soft text-brand-primary-hover border border-brand-primary-border',
    discount: 'bg-brand-rose-soft text-brand-rose border border-brand-rose-border',
    trust: 'bg-brand-trust-soft text-brand-trust border border-brand-trust-border',
    warning: 'bg-brand-warning-soft text-brand-warning border border-brand-warning-border',
    neutral: 'bg-brand-bg text-brand-muted border border-brand-border',
    outline: 'bg-transparent text-brand-dark border border-brand-border',
  };

  const sizes = {
    sm: 'text-[11px] px-2.5 py-0.5',
    md: 'text-xs px-3 py-1',
  };

  return (
    <span className={cn(baseStyles, shapes[shape], variants[variant], sizes[size], className)} {...props}>
      {children}
    </span>
  );
}

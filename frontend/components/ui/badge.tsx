import React from 'react';
import { cn } from '@/lib/utils';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: 'discount' | 'trust' | 'neutral' | 'glow' | 'outline';
  size?: 'sm' | 'md';
}

export function Badge({ className, variant = 'neutral', size = 'md', children, ...props }: BadgeProps) {
  const baseStyles = 'inline-flex items-center gap-1.5 font-bold tracking-tight rounded-[6px] transition-colors';

  const variants = {
    discount: 'bg-brand-rose-soft text-brand-rose border border-brand-rose-border',
    trust: 'bg-brand-trust-soft text-brand-trust border border-[#BDE5D1]',
    neutral: 'bg-brand-bg text-brand-muted border border-brand-border',
    glow: 'bg-brand-primary-soft text-brand-primary-hover border border-brand-primary-border',
    outline: 'bg-transparent text-brand-dark border border-brand-border',
  };

  const sizes = {
    sm: 'text-[11px] px-2 py-0.5',
    md: 'text-xs px-2.5 py-1',
  };

  return (
    <span className={cn(baseStyles, variants[variant], sizes[size], className)} {...props}>
      {children}
    </span>
  );
}

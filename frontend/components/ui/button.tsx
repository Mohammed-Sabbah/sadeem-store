import React from 'react';
import { cn } from '@/lib/utils';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'trust' | 'warning' | 'secondary' | 'hoverPrimary' | 'soft' | 'outline' | 'ghost' | 'danger' | 'glow';
  size?: 'sm' | 'md' | 'lg' | 'icon';
  isLoading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', isLoading = false, disabled, children, ...props }, ref) => {
    const baseStyles =
      'relative inline-flex items-center justify-center font-bold tracking-tight rounded-btn transition-colors duration-150 cursor-pointer select-none disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none active:scale-[0.98] outline-none focus-visible:outline-2 focus-visible:outline-brand-primary focus-visible:outline-offset-2';

    const variants = {
      primary:
        'bg-brand-primary text-white hover:bg-brand-primary-hover border border-brand-primary',
      glow:
        'bg-brand-primary text-white hover:bg-brand-primary-hover border border-brand-primary shadow-cta',
      trust:
        'bg-brand-trust text-white hover:bg-brand-trust-deep border border-brand-trust',
      warning:
        'bg-brand-warning-soft text-brand-warning hover:bg-brand-warning hover:text-white border border-brand-warning-border',
      secondary:
        'bg-brand-surface text-brand-dark hover:bg-brand-primary-soft border border-brand-border',
      hoverPrimary:
        'bg-brand-surface text-brand-dark hover:bg-brand-primary hover:text-white hover:border-brand-primary border border-brand-border',
      soft:
        'bg-brand-primary-soft text-brand-primary-hover hover:bg-brand-primary-hover-soft border border-brand-primary-border',
      outline:
        'bg-transparent text-brand-dark hover:bg-brand-primary-soft border border-brand-border hover:border-brand-primary',
      ghost:
        'bg-transparent text-brand-dark hover:bg-brand-primary-soft border border-transparent',
      danger:
        'bg-brand-rose-soft text-brand-rose hover:bg-brand-rose hover:text-white border border-brand-rose-border',
    };

    const sizes = {
      sm: 'min-h-[44px] md:min-h-[38px] px-3.5 text-xs gap-1.5',
      md: 'min-h-[44px] px-5 text-sm gap-2',
      lg: 'min-h-[48px] px-6 text-base gap-2.5',
      icon: 'h-11 w-11 p-0 text-sm shrink-0',
    };

    return (
      <button
        ref={ref}
        disabled={disabled || isLoading}
        className={cn(baseStyles, variants[variant], sizes[size], className)}
        {...props}
      >
        {isLoading ? (
          <span className="inline-flex items-center gap-2">
            <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
            <span>جارٍ التنفيذ...</span>
          </span>
        ) : (
          children
        )}
      </button>
    );
  }
);

Button.displayName = 'Button';

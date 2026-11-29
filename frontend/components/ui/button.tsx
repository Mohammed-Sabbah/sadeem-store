import React from 'react';
import { cn } from '@/lib/utils';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'trust' | 'secondary' | 'soft' | 'outline' | 'ghost' | 'danger' | 'glow';
  size?: 'sm' | 'md' | 'lg' | 'icon';
  isLoading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', isLoading = false, disabled, children, ...props }, ref) => {
    const baseStyles =
      'relative inline-flex items-center justify-center font-bold tracking-tight rounded-[8px] transition-colors duration-150 cursor-pointer select-none disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none active:scale-[0.98] outline-none focus-visible:outline-2 focus-visible:outline-brand-primary focus-visible:outline-offset-2';

    const variants = {
      primary:
        'bg-brand-primary text-white hover:bg-brand-primary-hover border border-brand-primary',
      trust:
        'bg-brand-trust text-white hover:bg-[#0B5D3C] border border-brand-trust',
      secondary:
        'bg-white text-brand-dark hover:bg-brand-primary-soft border border-brand-border',
      soft:
        'bg-brand-primary-soft text-brand-primary-hover hover:bg-[#E5DDFF] border border-brand-primary-border',
      outline:
        'bg-transparent text-brand-dark hover:bg-brand-primary-soft border border-brand-border hover:border-brand-primary',
      ghost:
        'bg-transparent text-brand-dark hover:bg-brand-primary-soft',
      danger:
        'bg-brand-rose-soft text-brand-rose hover:bg-brand-rose hover:text-white border border-brand-rose-border',
      glow:
        'bg-brand-primary text-white hover:bg-brand-primary-hover border border-brand-primary shadow-sm',
    };

    const sizes = {
      sm: 'min-h-[38px] px-3.5 text-xs gap-1.5',
      md: 'min-h-[44px] px-5 text-sm gap-2',
      lg: 'min-h-[48px] px-6 text-base gap-2.5',
      icon: 'h-11 w-11 p-0 text-sm',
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

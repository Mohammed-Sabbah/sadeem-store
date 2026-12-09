'use client';

import React, { createContext, useContext, useState, useCallback, useRef, useEffect } from 'react';
import { cn } from '@/lib/utils';
import {
  IconCheck,
  IconX,
  IconShieldCheck,
  IconAlertTriangle,
  IconInfo,
} from '@/components/ui/icons';

export type ToastVariant = 'success' | 'trust' | 'warning' | 'error' | 'info' | 'default';

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant?: ToastVariant;
  action?: {
    label: string;
    onClick: () => void;
  };
}

interface ToastContextType {
  toast: (item: Omit<ToastItem, 'id'>) => void;
  success: (title: string, description?: string, action?: ToastItem['action']) => void;
  trust: (title: string, description?: string, action?: ToastItem['action']) => void;
  warning: (title: string, description?: string, action?: ToastItem['action']) => void;
  error: (title: string, description?: string, action?: ToastItem['action']) => void;
  info: (title: string, description?: string, action?: ToastItem['action']) => void;
}

const ToastContext = createContext<ToastContextType | null>(null);

const TOAST_DURATION_MS = 4000;

const VARIANT_STYLES: Record<ToastVariant, { container: string; iconBg: string }> = {
  success: {
    container:
      'border-brand-primary-border border-s-4 border-s-brand-primary bg-brand-surface text-brand-dark shadow-[0_12px_28px_-6px_rgba(3,116,158,0.18)]',
    iconBg: 'bg-brand-primary text-white',
  },
  trust: {
    container:
      'border-brand-primary-border border-s-4 border-s-brand-primary bg-brand-primary-soft text-brand-dark shadow-[0_12px_28px_-6px_rgba(3,116,158,0.18)]',
    iconBg: 'bg-brand-primary text-white',
  },
  warning: {
    container:
      'border-brand-warning-border border-s-4 border-s-brand-warning bg-brand-surface text-brand-dark shadow-[0_12px_28px_-6px_rgba(23,23,42,0.14)]',
    iconBg: 'bg-brand-warning-soft text-brand-warning',
  },
  error: {
    container:
      'border-brand-rose-border border-s-4 border-s-brand-rose bg-brand-surface text-brand-dark shadow-[0_12px_28px_-6px_rgba(23,23,42,0.14)]',
    iconBg: 'bg-brand-rose-soft text-brand-rose',
  },
  info: {
    container:
      'border-brand-primary-border border-s-4 border-s-brand-primary bg-brand-surface text-brand-dark shadow-[0_12px_28px_-6px_rgba(3,116,158,0.18)]',
    iconBg: 'bg-brand-primary-soft text-brand-primary-hover',
  },
  default: {
    container:
      'border-brand-primary-border border-s-4 border-s-brand-primary bg-brand-surface text-brand-dark shadow-[0_12px_28px_-6px_rgba(3,116,158,0.16)]',
    iconBg: 'bg-brand-primary text-white',
  },
};

function renderVariantIcon(variant: ToastVariant = 'default') {
  switch (variant) {
    case 'trust':
      return <IconShieldCheck size={16} />;
    case 'warning':
      return <IconAlertTriangle size={16} />;
    case 'error':
      return <IconX size={16} />;
    case 'info':
      return <IconInfo size={16} />;
    case 'success':
    case 'default':
    default:
      return <IconCheck size={16} />;
  }
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const clearTimer = useCallback((id: string) => {
    const existing = timersRef.current.get(id);
    if (existing) {
      clearTimeout(existing);
      timersRef.current.delete(id);
    }
  }, []);

  const removeToast = useCallback(
    (id: string) => {
      clearTimer(id);
      setToasts((prev) => prev.filter((t) => t.id !== id));
    },
    [clearTimer]
  );

  const startTimer = useCallback(
    (id: string) => {
      clearTimer(id);
      const timer = setTimeout(() => removeToast(id), TOAST_DURATION_MS);
      timersRef.current.set(id, timer);
    },
    [clearTimer, removeToast]
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
    };
  }, []);

  const addToast = useCallback(
    (item: Omit<ToastItem, 'id'>) => {
      const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
      const newToast: ToastItem = { ...item, id };
      setToasts((prev) => [...prev.slice(-2), newToast]);
      startTimer(id);
    },
    [startTimer]
  );

  const success = useCallback(
    (title: string, description?: string, action?: ToastItem['action']) => {
      addToast({ title, description, variant: 'success', action });
    },
    [addToast]
  );

  const trust = useCallback(
    (title: string, description?: string, action?: ToastItem['action']) => {
      addToast({ title, description, variant: 'trust', action });
    },
    [addToast]
  );

  const warning = useCallback(
    (title: string, description?: string, action?: ToastItem['action']) => {
      addToast({ title, description, variant: 'warning', action });
    },
    [addToast]
  );

  const error = useCallback(
    (title: string, description?: string, action?: ToastItem['action']) => {
      addToast({ title, description, variant: 'error', action });
    },
    [addToast]
  );

  const info = useCallback(
    (title: string, description?: string, action?: ToastItem['action']) => {
      addToast({ title, description, variant: 'info', action });
    },
    [addToast]
  );

  return (
    <ToastContext.Provider value={{ toast: addToast, success, trust, warning, error, info }}>
      {children}

      <div
        aria-live="polite"
        className="fixed bottom-20 md:bottom-6 inset-x-0 mx-auto md:inset-x-auto md:end-6 z-[var(--z-toast)] flex flex-col gap-2 pointer-events-none w-[min(92vw,26rem)] font-almarai"
      >
        {toasts.map((t) => {
          const variant = t.variant || 'default';
          const styles = VARIANT_STYLES[variant];
          return (
            <div
              key={t.id}
              role={variant === 'error' ? 'alert' : 'status'}
              onMouseEnter={() => clearTimer(t.id)}
              onMouseLeave={() => startTimer(t.id)}
              className={cn(
                'pointer-events-auto flex items-start justify-between gap-2.5 p-3 rounded-[14px] border transition-all duration-200 animate-in fade-in slide-in-from-bottom-2 text-right',
                styles.container
              )}
            >
              <div className="flex items-start gap-2.5 flex-1 min-w-0">
                <div
                  className={cn(
                    'w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5',
                    styles.iconBg
                  )}
                  aria-hidden="true"
                >
                  {renderVariantIcon(variant)}
                </div>

                <div className="flex-1 min-w-0 py-0.5">
                  <p className="text-xs sm:text-[13px] font-extrabold leading-snug break-words m-0 text-brand-dark">
                    {t.title}
                  </p>
                  {t.description && (
                    <p className="text-[11px] sm:text-xs text-brand-muted leading-snug break-words m-0 mt-0.5">
                      {t.description}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0 self-center">
                {t.action && (
                  <button
                    type="button"
                    onClick={() => {
                      t.action?.onClick();
                      removeToast(t.id);
                    }}
                    className="min-h-[36px] shrink-0 text-xs font-extrabold text-brand-primary-hover px-2.5 rounded-btn bg-brand-primary-soft border border-brand-primary-border hover:bg-brand-primary hover:text-white transition-colors cursor-pointer"
                  >
                    {t.action.label}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => removeToast(t.id)}
                  className="min-w-[36px] min-h-[36px] flex items-center justify-center text-brand-muted hover:text-brand-dark hover:bg-brand-bg rounded-full transition-colors cursor-pointer bg-transparent border-0"
                  aria-label="إغلاق التنبيه"
                >
                  <IconX size={15} />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

const fallbackToast: ToastContextType = {
  toast: () => {},
  success: () => {},
  trust: () => {},
  warning: () => {},
  error: () => {},
  info: () => {},
};

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) {
    return fallbackToast;
  }
  return context;
}

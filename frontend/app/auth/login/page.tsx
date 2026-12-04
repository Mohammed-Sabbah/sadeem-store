'use client';

import React, { Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useLogin } from '@/features/auth/hooks/useLogin';
import { AuthShell } from '@/components/auth/AuthShell';
import { Button } from '@/components/ui/button';
import {
  IconAlertTriangle,
  IconChevronLeft,
  IconEye,
  IconEyeOff,
  IconStore,
} from '@/components/ui/icons';

function LoginForm() {
  const searchParams = useSearchParams();
  const redirectUrl = searchParams.get('redirect') || '/';
  const isFromCheckout = redirectUrl.includes('/checkout');

  const {
    register,
    handleSubmit,
    errors,
    isSubmitting,
    showPassword,
    setShowPassword,
  } = useLogin();

  return (
    <AuthShell
      backHref={isFromCheckout ? '/cart' : '/'}
      backLabel={isFromCheckout ? 'السلة' : 'الرئيسية'}
      title="تسجيل الدخول"
      subtitle={isFromCheckout ? 'سجّل دخولك لمتابعة إتمام الطلب.' : undefined}
      mode="login"
      redirectQuery={redirectUrl !== '/' ? redirectUrl : ''}
    >
      {errors.root && (
        <div
          role="alert"
          className="mb-4 px-3.5 py-3 rounded-xl bg-[var(--brand-rose-soft)] border border-[var(--brand-rose-border)] text-[var(--brand-rose)] text-[13px] font-bold flex items-center gap-2"
        >
          <IconAlertTriangle size={16} className="shrink-0" aria-hidden="true" />
          <span>{errors.root.message}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="login-email"
            className="block text-[13px] font-bold text-[var(--brand-dark)] mb-1.5"
          >
            البريد الإلكتروني
          </label>
          <input
            id="login-email"
            type="email"
            dir="ltr"
            placeholder="name@example.com"
            autoComplete="email"
            aria-invalid={Boolean(errors.email)}
            {...register('email')}
            className={`w-full min-h-[48px] px-3.5 rounded-xl border text-base sm:text-sm text-[var(--brand-dark)] bg-[#FBFBFD] focus:bg-white outline-none transition-all placeholder:text-[var(--brand-muted)]/60 ${
              errors.email
                ? 'border-[var(--brand-rose)] focus:ring-4 focus:ring-[var(--brand-rose-soft)]'
                : 'border-[#E2E0EC] focus:border-[var(--brand-primary)] focus:ring-4 focus:ring-[#7253E8]/12'
            }`}
          />
          {errors.email && (
            <p className="text-xs font-bold text-[var(--brand-rose)] mt-1.5 m-0">
              {errors.email.message}
            </p>
          )}
        </div>

        <div>
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <label
              htmlFor="login-password"
              className="text-[13px] font-bold text-[var(--brand-dark)] m-0"
            >
              كلمة المرور
            </label>
            <Link
              href={`/auth/forgot-password?redirect=${encodeURIComponent(redirectUrl)}`}
              className="text-xs font-bold text-[var(--brand-primary-hover)] hover:underline underline-offset-4 no-underline"
            >
              نسيت كلمة المرور؟
            </Link>
          </div>

          <div className="relative">
            <input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              dir="ltr"
              placeholder="••••••••"
              autoComplete="current-password"
              aria-invalid={Boolean(errors.password)}
              {...register('password')}
              className={`w-full min-h-[48px] ps-11 pe-3.5 rounded-xl border text-base sm:text-sm text-[var(--brand-dark)] bg-[#FBFBFD] focus:bg-white outline-none transition-all placeholder:text-[var(--brand-muted)]/60 ${
                errors.password
                  ? 'border-[var(--brand-rose)] focus:ring-4 focus:ring-[var(--brand-rose-soft)]'
                  : 'border-[#E2E0EC] focus:border-[var(--brand-primary)] focus:ring-4 focus:ring-[#7253E8]/12'
              }`}
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
              className="absolute inset-y-0 start-0.5 w-10 flex items-center justify-center bg-transparent border-0 text-[var(--brand-muted)] hover:text-[var(--brand-primary-hover)] cursor-pointer transition-colors"
            >
              {showPassword ? <IconEyeOff size={18} aria-hidden="true" /> : <IconEye size={18} aria-hidden="true" />}
            </button>
          </div>
          {errors.password && (
            <p className="text-xs font-bold text-[var(--brand-rose)] mt-1.5 m-0">
              {errors.password.message}
            </p>
          )}
        </div>

        <Button
          type="submit"
          variant="glow"
          size="lg"
          isLoading={isSubmitting}
          className="w-full"
        >
          تسجيل الدخول
        </Button>
      </form>

      <div className="mt-5 pt-4 border-t border-[#EFEBF8] flex items-center justify-between gap-2 text-xs">
        <Link
          href="/merchant/join"
          className="inline-flex items-center gap-1.5 font-bold text-[var(--brand-muted)] hover:text-[var(--brand-primary-hover)] transition-colors no-underline"
        >
          <IconStore size={14} aria-hidden="true" />
          <span>التسجيل كتاجر</span>
          <IconChevronLeft size={13} aria-hidden="true" />
        </Link>

        <Link
          href={`/auth/register?redirect=${encodeURIComponent(redirectUrl)}`}
          className="font-bold text-[var(--brand-primary-hover)] hover:underline underline-offset-4 no-underline"
        >
          إنشاء حساب
        </Link>
      </div>
    </AuthShell>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#FAF9FE] flex items-center justify-center text-xs text-[var(--brand-muted)]">
          جارٍ التحميل...
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}

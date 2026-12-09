'use client';

import React, { Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useRegister } from '@/features/auth/hooks/useRegister';
import { AuthShell } from '@/components/auth/AuthShell';
import { BrandLoader } from '@/components/ui/BrandLoader';
import { Button } from '@/components/ui/button';
import {
  IconAlertTriangle,
  IconChevronLeft,
  IconEye,
  IconEyeOff,
  IconStore,
} from '@/components/ui/icons';

function RegisterForm() {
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
    showConfirmPassword,
    setShowConfirmPassword,
  } = useRegister();

  return (
    <AuthShell
      backHref={isFromCheckout ? '/cart' : '/'}
      backLabel={isFromCheckout ? 'السلة' : 'الرئيسية'}
      title="إنشاء حساب جديد"
      mode="register"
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

      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="reg-name"
              className="block text-[13px] font-bold text-[var(--brand-dark)] mb-1"
            >
              الاسم الكامل
            </label>
            <input
              id="reg-name"
              type="text"
              placeholder="الاسم الكامل"
              autoComplete="name"
              aria-invalid={Boolean(errors.name)}
              {...register('name')}
              className={`w-full min-h-[48px] px-3.5 rounded-xl border text-base sm:text-sm text-[var(--brand-dark)] bg-[#FBFBFD] focus:bg-white outline-none transition-all placeholder:text-[var(--brand-muted)]/60 ${
                errors.name
                  ? 'border-[var(--brand-rose)] focus:ring-4 focus:ring-[var(--brand-rose-soft)]'
                  : 'border-[var(--brand-border)] focus:border-[var(--brand-primary)] focus:ring-4 focus:ring-[var(--brand-primary)]/15'
              }`}
            />
            {errors.name && (
              <p className="text-xs font-bold text-[var(--brand-rose)] mt-1 m-0">
                {errors.name.message}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="reg-phone"
              className="block text-[13px] font-bold text-[var(--brand-dark)] mb-1"
            >
              رقم الجوال
            </label>
            <input
              id="reg-phone"
              type="tel"
              dir="ltr"
              placeholder="0599123456"
              autoComplete="tel"
              aria-invalid={Boolean(errors.phoneNumber)}
              {...register('phoneNumber')}
              className={`w-full min-h-[48px] px-3.5 rounded-xl border text-base sm:text-sm font-mono text-[var(--brand-dark)] bg-[#FBFBFD] focus:bg-white outline-none transition-all placeholder:text-[var(--brand-muted)]/60 ${
                errors.phoneNumber
                  ? 'border-[var(--brand-rose)] focus:ring-4 focus:ring-[var(--brand-rose-soft)]'
                  : 'border-[var(--brand-border)] focus:border-[var(--brand-primary)] focus:ring-4 focus:ring-[var(--brand-primary)]/15'
              }`}
            />
            {errors.phoneNumber && (
              <p className="text-xs font-bold text-[var(--brand-rose)] mt-1 m-0">
                {errors.phoneNumber.message}
              </p>
            )}
          </div>
        </div>

        <div>
          <label
            htmlFor="reg-email"
            className="block text-[13px] font-bold text-[var(--brand-dark)] mb-1"
          >
            البريد الإلكتروني
          </label>
          <input
            id="reg-email"
            type="email"
            dir="ltr"
            placeholder="name@example.com"
            autoComplete="email"
            aria-invalid={Boolean(errors.email)}
            {...register('email')}
            className={`w-full min-h-[48px] px-3.5 rounded-xl border text-base sm:text-sm text-[var(--brand-dark)] bg-[#FBFBFD] focus:bg-white outline-none transition-all placeholder:text-[var(--brand-muted)]/60 ${
              errors.email
                ? 'border-[var(--brand-rose)] focus:ring-4 focus:ring-[var(--brand-rose-soft)]'
                : 'border-[var(--brand-border)] focus:border-[var(--brand-primary)] focus:ring-4 focus:ring-[var(--brand-primary)]/15'
            }`}
          />
          {errors.email && (
            <p className="text-xs font-bold text-[var(--brand-rose)] mt-1 m-0">
              {errors.email.message}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="reg-password"
              className="block text-[13px] font-bold text-[var(--brand-dark)] mb-1"
            >
              كلمة المرور
            </label>
            <div className="relative">
              <input
                id="reg-password"
                type={showPassword ? 'text' : 'password'}
                dir="ltr"
                placeholder="8 خانات فأكثر"
                autoComplete="new-password"
                aria-invalid={Boolean(errors.password)}
                {...register('password')}
                className={`w-full min-h-[48px] ps-11 pe-3.5 rounded-xl border text-base sm:text-sm text-[var(--brand-dark)] bg-[#FBFBFD] focus:bg-white outline-none transition-all placeholder:text-[var(--brand-muted)]/60 ${
                  errors.password
                    ? 'border-[var(--brand-rose)] focus:ring-4 focus:ring-[var(--brand-rose-soft)]'
                    : 'border-[var(--brand-border)] focus:border-[var(--brand-primary)] focus:ring-4 focus:ring-[var(--brand-primary)]/15'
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
              <p className="text-xs font-bold text-[var(--brand-rose)] mt-1 m-0">
                {errors.password.message}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="reg-confirm"
              className="block text-[13px] font-bold text-[var(--brand-dark)] mb-1"
            >
              تأكيد كلمة المرور
            </label>
            <div className="relative">
              <input
                id="reg-confirm"
                type={showConfirmPassword ? 'text' : 'password'}
                dir="ltr"
                placeholder="أعد كتابتها"
                autoComplete="new-password"
                aria-invalid={Boolean(errors.confirmPassword)}
                {...register('confirmPassword')}
                className={`w-full min-h-[48px] ps-11 pe-3.5 rounded-xl border text-base sm:text-sm text-[var(--brand-dark)] bg-[#FBFBFD] focus:bg-white outline-none transition-all placeholder:text-[var(--brand-muted)]/60 ${
                  errors.confirmPassword
                    ? 'border-[var(--brand-rose)] focus:ring-4 focus:ring-[var(--brand-rose-soft)]'
                    : 'border-[var(--brand-border)] focus:border-[var(--brand-primary)] focus:ring-4 focus:ring-[var(--brand-primary)]/15'
                }`}
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                aria-label={showConfirmPassword ? 'إخفاء تأكيد كلمة المرور' : 'إظهار تأكيد كلمة المرور'}
                className="absolute inset-y-0 start-0.5 w-10 flex items-center justify-center bg-transparent border-0 text-[var(--brand-muted)] hover:text-[var(--brand-primary-hover)] cursor-pointer transition-colors"
              >
                {showConfirmPassword ? (
                  <IconEyeOff size={18} aria-hidden="true" />
                ) : (
                  <IconEye size={18} aria-hidden="true" />
                )}
              </button>
            </div>
            {errors.confirmPassword && (
              <p className="text-xs font-bold text-[var(--brand-rose)] mt-1 m-0">
                {errors.confirmPassword.message}
              </p>
            )}
          </div>
        </div>

        <Button
          type="submit"
          variant="glow"
          size="lg"
          isLoading={isSubmitting}
          className="w-full mt-1"
        >
          إنشاء الحساب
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
          href={`/auth/login?redirect=${encodeURIComponent(redirectUrl)}`}
          className="font-bold text-[var(--brand-primary-hover)] hover:underline underline-offset-4 no-underline"
        >
          تسجيل الدخول
        </Link>
      </div>
    </AuthShell>
  );
}

export default function RegisterPage() {
  return (
    <Suspense
      fallback={<BrandLoader fullScreen />}
    >
      <RegisterForm />
    </Suspense>
  );
}

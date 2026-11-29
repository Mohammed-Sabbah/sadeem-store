'use client';

import React, { Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useLogin } from '@/features/auth/hooks/useLogin';
import { AuthShell } from '@/components/auth/AuthShell';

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
      backLabel={isFromCheckout ? 'العودة للسلة' : 'العودة للرئيسية'}
      title="تسجيل الدخول"
      subtitle={
        isFromCheckout
          ? 'سجّل دخولك للعودة مباشرة إلى إتمام طلبك مع حفظ محتويات سلتك.'
          : 'أدخل بريدك الإلكتروني وكلمة المرور للوصول إلى طلباتك ومحفظتك.'
      }
    >
      {errors.root && (
        <div
          role="alert"
          className="mb-4 px-3 py-2.5 rounded-[8px] bg-brand-rose-soft border border-brand-rose-border text-brand-rose text-xs sm:text-sm font-bold flex items-center gap-2"
        >
          <span aria-hidden="true">!</span>
          <span>{errors.root.message}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid gap-3">
        <div>
          <label htmlFor="login-email" className="block text-xs sm:text-sm font-bold text-brand-dark mb-1.5">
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
            className={`w-full min-h-[48px] px-3.5 rounded-[12px] border text-base sm:text-sm text-brand-dark bg-brand-bg/60 focus:bg-white outline-none transition-colors placeholder:text-brand-muted ${
              errors.email ? 'border-brand-rose' : 'border-brand-border focus:border-brand-primary'
            }`}
          />
          {errors.email && (
            <p className="text-xs font-bold text-brand-rose mt-1 m-0">{errors.email.message}</p>
          )}
        </div>

        <div>
          <div className="flex items-center justify-between flex-wrap gap-2 mb-1">
            <label htmlFor="login-password" className="text-xs sm:text-sm font-bold text-brand-dark m-0">
              كلمة المرور
            </label>
            <Link
              href={`/auth/forgot-password?redirect=${encodeURIComponent(redirectUrl)}`}
              className="inline-flex items-center min-h-[44px] text-xs sm:text-sm font-bold text-brand-primary-hover underline underline-offset-3"
            >
              نسيت كلمة المرور؟
            </Link>
          </div>

          <div className="relative">
            <input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              placeholder="••••••••"
              autoComplete="current-password"
              aria-invalid={Boolean(errors.password)}
              {...register('password')}
              className={`w-full min-h-[48px] ps-3.5 pe-16 rounded-[12px] border text-base sm:text-sm text-brand-dark bg-brand-bg/60 focus:bg-white outline-none transition-colors placeholder:text-brand-muted ${
                errors.password ? 'border-brand-rose' : 'border-brand-border focus:border-brand-primary'
              }`}
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
              className="absolute inset-y-0 inset-inline-end-1 min-w-[60px] min-h-[44px] bg-transparent border-0 rounded-[8px] text-xs sm:text-sm font-bold text-brand-primary-hover hover:text-brand-dark cursor-pointer"
            >
              {showPassword ? 'إخفاء' : 'إظهار'}
            </button>
          </div>
          {errors.password && (
            <p className="text-xs font-bold text-brand-rose mt-1 m-0">{errors.password.message}</p>
          )}
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full min-h-[48px] mt-2 rounded-[12px] bg-brand-primary hover:bg-brand-primary-hover disabled:opacity-60 text-white text-sm sm:text-base font-bold border-0 cursor-pointer transition-colors"
        >
          {isSubmitting ? 'جارٍ التحقق...' : 'تسجيل الدخول'}
        </button>
      </form>

      <div className="mt-5 pt-4 border-t border-brand-border flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-1.5 text-xs sm:text-sm text-brand-muted">
          <span>ليس لديك حساب؟</span>
          <Link
            href={`/auth/register?redirect=${encodeURIComponent(redirectUrl)}`}
            className="inline-flex items-center min-h-[44px] font-bold text-brand-primary-hover underline underline-offset-3"
          >
            إنشاء حساب جديد
          </Link>
        </div>

        <Link
          href="/merchant/join"
          className="inline-flex items-center justify-center min-h-[44px] px-3 rounded-[9px] border border-brand-border bg-brand-primary-soft hover:border-brand-primary-hover text-xs sm:text-sm font-bold text-brand-primary-hover no-underline transition-colors"
        >
          انضم كتاجر
        </Link>
      </div>
    </AuthShell>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-brand-bg flex items-center justify-center text-xs text-brand-muted font-almarai">
          جارٍ التحميل...
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}

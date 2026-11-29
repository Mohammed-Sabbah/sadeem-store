'use client';

import React, { Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useRegister } from '@/features/auth/hooks/useRegister';
import { AuthShell } from '@/components/auth/AuthShell';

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
      backLabel={isFromCheckout ? 'العودة للسلة' : 'العودة للرئيسية'}
      title="إنشاء حساب جديد"
      subtitle="أدخل بياناتك المطلوبة لتأكيد طلباتك ومتابعة محفظتك الرقمية."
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

      <p className="text-xs text-brand-muted mb-3 mt-0">
        جميع الحقول الخمسة أدناه <strong className="text-brand-dark">مطلوبة</strong> لإتمام التسجيل.
      </p>

      <form onSubmit={handleSubmit} className="grid gap-3">
        {/* Pair 1 on desktop: Name + Phone */}
        <div className="grid grid-cols-1 min-[800px]:grid-cols-2 gap-3">
          <div>
            <label htmlFor="reg-name" className="block text-xs sm:text-sm font-bold text-brand-dark mb-1">
              الاسم الكامل
            </label>
            <input
              id="reg-name"
              type="text"
              placeholder="مثال: أحمد سلامة"
              autoComplete="name"
              aria-invalid={Boolean(errors.name)}
              {...register('name')}
              className={`w-full min-h-[48px] px-3.5 rounded-[12px] border text-base sm:text-sm text-brand-dark bg-brand-bg/60 focus:bg-white outline-none transition-colors placeholder:text-brand-muted ${
                errors.name ? 'border-brand-rose' : 'border-brand-border focus:border-brand-primary'
              }`}
            />
            {errors.name && (
              <p className="text-xs font-bold text-brand-rose mt-1 m-0">{errors.name.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="reg-phone" className="block text-xs sm:text-sm font-bold text-brand-dark mb-1">
              رقم الجوال للتوصيل
            </label>
            <input
              id="reg-phone"
              type="tel"
              dir="ltr"
              placeholder="0599123456"
              autoComplete="tel"
              aria-invalid={Boolean(errors.phoneNumber)}
              {...register('phoneNumber')}
              className={`w-full min-h-[48px] px-3.5 rounded-[12px] border text-base sm:text-sm text-brand-dark bg-brand-bg/60 focus:bg-white outline-none transition-colors placeholder:text-brand-muted ${
                errors.phoneNumber ? 'border-brand-rose' : 'border-brand-border focus:border-brand-primary'
              }`}
            />
            {errors.phoneNumber && (
              <p className="text-xs font-bold text-brand-rose mt-1 m-0">{errors.phoneNumber.message}</p>
            )}
          </div>
        </div>

        {/* Email row */}
        <div className="pt-2 border-t border-brand-border">
          <label htmlFor="reg-email" className="block text-xs sm:text-sm font-bold text-brand-dark mb-1">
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
            className={`w-full min-h-[48px] px-3.5 rounded-[12px] border text-base sm:text-sm text-brand-dark bg-brand-bg/60 focus:bg-white outline-none transition-colors placeholder:text-brand-muted ${
              errors.email ? 'border-brand-rose' : 'border-brand-border focus:border-brand-primary'
            }`}
          />
          {errors.email && (
            <p className="text-xs font-bold text-brand-rose mt-1 m-0">{errors.email.message}</p>
          )}
        </div>

        {/* Pair 2 on desktop: Password + Confirm */}
        <div className="grid grid-cols-1 min-[800px]:grid-cols-2 gap-3">
          <div>
            <label htmlFor="reg-password" className="block text-xs sm:text-sm font-bold text-brand-dark mb-1">
              كلمة المرور
            </label>
            <div className="relative">
              <input
                id="reg-password"
                type={showPassword ? 'text' : 'password'}
                placeholder="8 خانات على الأقل"
                autoComplete="new-password"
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
                className="absolute inset-y-0 inset-inline-end-1 min-w-[60px] min-h-[44px] bg-transparent border-0 rounded-[8px] text-xs font-bold text-brand-primary-hover hover:text-brand-dark cursor-pointer"
              >
                {showPassword ? 'إخفاء' : 'إظهار'}
              </button>
            </div>
            {errors.password && (
              <p className="text-xs font-bold text-brand-rose mt-1 m-0">{errors.password.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="reg-confirm" className="block text-xs sm:text-sm font-bold text-brand-dark mb-1">
              تأكيد كلمة المرور
            </label>
            <div className="relative">
              <input
                id="reg-confirm"
                type={showConfirmPassword ? 'text' : 'password'}
                placeholder="أعد إدخال كلمة المرور"
                autoComplete="new-password"
                aria-invalid={Boolean(errors.confirmPassword)}
                {...register('confirmPassword')}
                className={`w-full min-h-[48px] ps-3.5 pe-16 rounded-[12px] border text-base sm:text-sm text-brand-dark bg-brand-bg/60 focus:bg-white outline-none transition-colors placeholder:text-brand-muted ${
                  errors.confirmPassword ? 'border-brand-rose' : 'border-brand-border focus:border-brand-primary'
                }`}
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                aria-label={showConfirmPassword ? 'إخفاء تأكيد كلمة المرور' : 'إظهار تأكيد كلمة المرور'}
                className="absolute inset-y-0 inset-inline-end-1 min-w-[60px] min-h-[44px] bg-transparent border-0 rounded-[8px] text-xs font-bold text-brand-primary-hover hover:text-brand-dark cursor-pointer"
              >
                {showConfirmPassword ? 'إخفاء' : 'إظهار'}
              </button>
            </div>
            {errors.confirmPassword && (
              <p className="text-xs font-bold text-brand-rose mt-1 m-0">{errors.confirmPassword.message}</p>
            )}
          </div>
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full min-h-[48px] mt-2 rounded-[12px] bg-brand-primary hover:bg-brand-primary-hover disabled:opacity-60 text-white text-sm sm:text-base font-bold border-0 cursor-pointer transition-colors"
        >
          {isSubmitting ? 'جارٍ إنشاء الحساب...' : 'إنشاء الحساب والمتابعة'}
        </button>
      </form>

      <div className="mt-5 pt-4 border-t border-brand-border flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-1.5 text-xs sm:text-sm text-brand-muted">
          <span>لديك حساب بالفعل؟</span>
          <Link
            href={`/auth/login?redirect=${encodeURIComponent(redirectUrl)}`}
            className="inline-flex items-center min-h-[44px] font-bold text-brand-primary-hover underline underline-offset-3"
          >
            تسجيل الدخول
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

export default function RegisterPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-brand-bg flex items-center justify-center text-xs text-brand-muted font-almarai">
          جارٍ التحميل...
        </div>
      }
    >
      <RegisterForm />
    </Suspense>
  );
}

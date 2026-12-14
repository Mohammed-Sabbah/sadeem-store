'use client';

import React, { useState, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { usePasswordRecovery } from '@/features/auth/hooks/usePasswordRecovery';
import { AuthShell } from '@/components/auth/AuthShell';
import { BrandLoader } from '@/components/ui/BrandLoader';
import { Button } from '@/components/ui/button';
import {
  IconAlertTriangle,
  IconCheck,
  IconEye,
  IconEyeOff,
} from '@/components/ui/icons';

function ForgotPasswordContent() {
  const searchParams = useSearchParams();
  const redirectUrl = searchParams.get('redirect') || '/';

  const {
    step,
    phoneNumber,
    loading,
    errorMsg,
    setErrorMsg,
    resendCooldown,
    requestOtp,
    verifyOtp,
    resetPassword,
    resendOtp,
  } = usePasswordRecovery();

  const [inputPhone, setInputPhone] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const handleRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await requestOtp(inputPhone);
  };

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await verifyOtp(otpCode);
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirmPassword) {
      setErrorMsg('كلمتا المرور غير متطابقتين');
      return;
    }
    await resetPassword(password);
  };

  const activeIdx = step === 'request' ? 0 : step === 'verify' ? 1 : 2;

  return (
    <AuthShell
      backHref={`/auth/login?redirect=${encodeURIComponent(redirectUrl)}`}
      backLabel="العودة لتسجيل الدخول"
      title="استعادة كلمة المرور"
      subtitle={
        step === 'request'
          ? 'أدخل رقم جوالك المسجل وسنرسل لك رمز تحقق من 6 أرقام عبر رسالة SMS.'
          : step === 'verify'
          ? `أدخل رمز التحقق (OTP) المُرسل للرقم (${phoneNumber})`
          : step === 'reset'
          ? 'عيّن كلمة مرور جديدة وآمنة لحسابك.'
          : 'تم تحديث كلمة المرور بنجاح.'
      }
      mode="recovery"
    >
      {/* Clean 3-Step Indicator Pills */}
      <ol className="grid grid-cols-3 gap-2 list-none p-0 m-0 mb-5" aria-label="خطوات الاستعادة">
        {['1. الحساب', '2. الرمز', '3. كلمة المرور'].map((label, idx) => {
          const isCurrent = idx === activeIdx && step !== 'success';
          const isDone = idx < activeIdx || step === 'success';
          return (
            <li
              key={label}
              className={`text-center py-2 px-2 rounded-xl border text-[12px] font-bold transition-colors ${
                isCurrent
                  ? 'bg-[var(--brand-primary-soft)] border-[var(--brand-primary)] text-[var(--brand-primary-hover)]'
                  : isDone
                  ? 'bg-[var(--brand-trust-soft)] border-[var(--brand-trust-border)] text-[var(--brand-trust-deep)]'
                  : 'bg-[var(--brand-bg)] border-[var(--brand-border)] text-[var(--brand-muted)]'
              }`}
            >
              {label}
            </li>
          );
        })}
      </ol>

      {errorMsg && (
        <div
          role="alert"
          className="mb-4 px-3.5 py-3 rounded-xl bg-[var(--brand-rose-soft)] border border-[var(--brand-rose-border)] text-[var(--brand-rose)] text-[13px] font-bold flex items-center gap-2"
        >
          <IconAlertTriangle size={16} className="shrink-0" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      {step === 'request' && (
        <form onSubmit={handleRequestSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="forgot-phone"
              className="block text-[13px] font-bold text-[var(--brand-dark)] mb-1.5"
            >
              رقم الجوال المسجل
            </label>
            <input
              id="forgot-phone"
              type="tel"
              dir="ltr"
              placeholder="0599123456"
              value={inputPhone}
              onChange={(e) => setInputPhone(e.target.value)}
              className="w-full min-h-[48px] px-3.5 rounded-xl border border-[var(--brand-border)] bg-[var(--brand-bg)] focus:bg-white focus:border-[var(--brand-primary)] focus:ring-4 focus:ring-[var(--brand-primary)]/15 text-base sm:text-sm font-mono text-[var(--brand-dark)] outline-none transition-all placeholder:text-[var(--brand-muted)]/60"
              required
            />
          </div>

          <Button type="submit" variant="glow" size="lg" isLoading={loading} className="w-full rounded-full">
            إرسال رمز التحقق
          </Button>
        </form>
      )}

      {step === 'verify' && (
        <form onSubmit={handleVerifySubmit} className="space-y-4">
          <div className="px-3.5 py-2.5 rounded-2xl bg-[var(--brand-bg)] border border-[var(--brand-border)] text-[13px] text-[var(--brand-muted)]">
            أُرسل الرمز للحساب{' '}
            <strong className="text-[var(--brand-dark)] font-mono" dir="ltr">
              {phoneNumber}
            </strong>
          </div>

          <div>
            <label
              htmlFor="forgot-otp"
              className="block text-[13px] font-bold text-[var(--brand-dark)] mb-1.5"
            >
              رمز التحقق (6 أرقام)
            </label>
            <input
              id="forgot-otp"
              type="text"
              dir="ltr"
              inputMode="numeric"
              maxLength={6}
              placeholder="123456"
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
              className="w-full min-h-[52px] px-4 rounded-xl border border-[var(--brand-border)] bg-[var(--brand-bg)] focus:bg-white focus:border-[var(--brand-primary)] focus:ring-4 focus:ring-[var(--brand-primary)]/15 text-center text-xl font-extrabold tracking-[0.35em] text-[var(--brand-dark)] outline-none font-mono"
              required
            />
          </div>

          <Button
            type="submit"
            variant="glow"
            size="lg"
            disabled={otpCode.length !== 6}
            isLoading={loading}
            className="w-full rounded-full"
          >
            تأكيد الرمز والمتابعة
          </Button>

          <div className="text-center text-xs text-[var(--brand-muted)]">
            {resendCooldown > 0 ? (
              <span>إعادة إرسال الرمز خلال {resendCooldown} ثانية</span>
            ) : (
              <button
                type="button"
                onClick={resendOtp}
                disabled={loading}
                className="min-h-[40px] font-bold text-[var(--brand-primary-hover)] hover:underline cursor-pointer bg-transparent border-0"
              >
                إعادة إرسال رمز التحقق
              </button>
            )}
          </div>
        </form>
      )}

      {step === 'reset' && (
        <form onSubmit={handleResetSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="forgot-new-pw"
              className="block text-[13px] font-bold text-[var(--brand-dark)] mb-1.5"
            >
              كلمة المرور الجديدة
            </label>
            <div className="relative">
              <input
                id="forgot-new-pw"
                type={showPassword ? 'text' : 'password'}
                dir="ltr"
                placeholder="8 خانات على الأقل (حرف ورقم)"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full min-h-[48px] ps-12 pe-3.5 rounded-xl border border-[var(--brand-border)] bg-[var(--brand-bg)] focus:bg-white focus:border-[var(--brand-primary)] focus:ring-4 focus:ring-[var(--brand-primary)]/15 text-base sm:text-sm text-[var(--brand-dark)] outline-none transition-all placeholder:text-[var(--brand-muted)]/60"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                className="absolute inset-y-0 start-1 w-10 flex items-center justify-center bg-transparent border-0 text-[var(--brand-muted)] hover:text-[var(--brand-primary-hover)] cursor-pointer transition-colors"
              >
                {showPassword ? <IconEyeOff size={18} aria-hidden="true" /> : <IconEye size={18} aria-hidden="true" />}
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="forgot-confirm-pw"
              className="block text-[13px] font-bold text-[var(--brand-dark)] mb-1.5"
            >
              تأكيد كلمة المرور الجديدة
            </label>
            <input
              id="forgot-confirm-pw"
              type={showPassword ? 'text' : 'password'}
              dir="ltr"
              placeholder="أعد إدخال كلمة المرور"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full min-h-[48px] px-3.5 rounded-xl border border-[var(--brand-border)] bg-[var(--brand-bg)] focus:bg-white focus:border-[var(--brand-primary)] focus:ring-4 focus:ring-[var(--brand-primary)]/15 text-base sm:text-sm text-[var(--brand-dark)] outline-none transition-all placeholder:text-[var(--brand-muted)]/60"
              required
            />
          </div>

          <Button
            type="submit"
            variant="glow"
            size="lg"
            disabled={password.length < 8}
            isLoading={loading}
            className="w-full rounded-full"
          >
            حفظ كلمة المرور الجديدة
          </Button>
        </form>
      )}

      {step === 'success' && (
        <div className="text-center py-6 space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-[var(--brand-trust-soft)] text-[var(--brand-trust)] border border-[var(--brand-trust-border)] flex items-center justify-center mx-auto">
            <IconCheck size={28} aria-hidden="true" />
          </div>
          <p className="text-sm text-[var(--brand-muted)] leading-relaxed m-0">
            تم تغيير كلمة المرور بنجاح. يمكنك الآن تسجيل الدخول بحسابك.
          </p>
          <Link
            href={`/auth/login?redirect=${encodeURIComponent(redirectUrl)}`}
            className="w-full min-h-[48px] rounded-full bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-sm font-extrabold flex items-center justify-center no-underline transition-colors shadow-[var(--shadow-cta)]"
          >
            الانتقال لتسجيل الدخول
          </Link>
        </div>
      )}
    </AuthShell>
  );
}

export default function ForgotPasswordPage() {
  return (
    <Suspense
      fallback={<BrandLoader fullScreen />}
    >
      <ForgotPasswordContent />
    </Suspense>
  );
}

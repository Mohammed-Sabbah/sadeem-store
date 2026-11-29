'use client';

import React, { useState, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { usePasswordRecovery } from '@/features/auth/hooks/usePasswordRecovery';
import { AuthShell } from '@/components/auth/AuthShell';

function ForgotPasswordContent() {
  const searchParams = useSearchParams();
  const redirectUrl = searchParams.get('redirect') || '/';

  const {
    step,
    email,
    loading,
    errorMsg,
    setErrorMsg,
    resendCooldown,
    requestOtp,
    verifyOtp,
    resetPassword,
    resendOtp,
  } = usePasswordRecovery();

  const [inputEmail, setInputEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const handleRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await requestOtp(inputEmail);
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

  return (
    <AuthShell
      backHref={`/auth/login?redirect=${encodeURIComponent(redirectUrl)}`}
      backLabel="العودة للدخول"
      title="استعادة كلمة المرور"
      subtitle={
        step === 'request'
          ? 'أدخل بريدك الإلكتروني المسجل لاستلام رمز التحقق'
          : step === 'verify'
          ? `أدخل رمز التحقق (OTP) المكوّن من 6 أرقام المُرسل إلى ${email}`
          : step === 'reset'
          ? 'عيّن كلمة مرور جديدة وقوية لحسابك'
          : 'تم تحديث كلمة المرور بنجاح'
      }
    >
      {/* Progress Steps */}
      <ol className="flex items-center flex-wrap gap-x-2.5 gap-y-1 list-none p-0 m-0 mb-4 text-xs text-brand-muted">
        <li className={step === 'request' ? 'text-brand-primary-hover font-bold' : ''}>1. البريد</li>
        <li aria-hidden="true">·</li>
        <li className={step === 'verify' ? 'text-brand-primary-hover font-bold' : ''}>2. رمز التحقق</li>
        <li aria-hidden="true">·</li>
        <li className={step === 'reset' || step === 'success' ? 'text-brand-primary-hover font-bold' : ''}>3. كلمة المرور</li>
      </ol>

      {errorMsg && (
        <div
          role="alert"
          className="mb-4 px-3 py-2.5 rounded-[8px] bg-brand-rose-soft border border-brand-rose-border text-brand-rose text-xs sm:text-sm font-bold flex items-center gap-2"
        >
          <span aria-hidden="true">!</span>
          <span>{errorMsg}</span>
        </div>
      )}

      {step === 'request' && (
        <form onSubmit={handleRequestSubmit} className="grid gap-3">
          <div>
            <label htmlFor="forgot-email" className="block text-xs sm:text-sm font-bold text-brand-dark mb-1.5">
              البريد الإلكتروني
            </label>
            <input
              id="forgot-email"
              type="email"
              dir="ltr"
              placeholder="name@example.com"
              value={inputEmail}
              onChange={(e) => setInputEmail(e.target.value)}
              className="w-full min-h-[48px] px-3.5 rounded-[12px] border border-brand-border bg-brand-bg/60 focus:bg-white focus:border-brand-primary text-base sm:text-sm text-brand-dark outline-none transition-colors placeholder:text-brand-muted"
              required
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[48px] mt-1 rounded-[12px] bg-brand-primary hover:bg-brand-primary-hover disabled:opacity-60 text-white text-sm sm:text-base font-bold border-0 cursor-pointer transition-colors"
          >
            {loading ? 'جارٍ الإرسال...' : 'إرسال رمز التحقق'}
          </button>
        </form>
      )}

      {step === 'verify' && (
        <form onSubmit={handleVerifySubmit} className="grid gap-3">
          <div className="px-3 py-2 rounded-[8px] bg-brand-bg text-xs sm:text-sm text-brand-muted">
            أُرسل الرمز إلى <strong className="text-brand-dark" dir="ltr">{email}</strong>
          </div>

          <div>
            <label htmlFor="forgot-otp" className="block text-xs sm:text-sm font-bold text-brand-dark mb-1.5">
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
              className="w-full min-h-[48px] px-3.5 rounded-[12px] border border-brand-border bg-brand-bg/60 focus:bg-white focus:border-brand-primary text-center text-lg font-extrabold tracking-widest text-brand-dark outline-none font-mono"
              required
            />
          </div>

          <button
            type="submit"
            disabled={loading || otpCode.length !== 6}
            className="w-full min-h-[48px] rounded-[12px] bg-brand-primary hover:bg-brand-primary-hover disabled:opacity-60 text-white text-sm sm:text-base font-bold border-0 cursor-pointer transition-colors"
          >
            {loading ? 'جارٍ التحقق...' : 'تأكيد الرمز والمتابعة'}
          </button>

          <div className="text-center text-xs text-brand-muted">
            {resendCooldown > 0 ? (
              <span>إعادة إرسال الرمز خلال {resendCooldown} ثانية</span>
            ) : (
              <button
                type="button"
                onClick={resendOtp}
                disabled={loading}
                className="min-h-[44px] font-bold text-brand-primary-hover underline cursor-pointer bg-transparent border-0"
              >
                إعادة إرسال رمز التحقق
              </button>
            )}
          </div>
        </form>
      )}

      {step === 'reset' && (
        <form onSubmit={handleResetSubmit} className="grid gap-3">
          <div>
            <label htmlFor="forgot-new-pw" className="block text-xs sm:text-sm font-bold text-brand-dark mb-1.5">
              كلمة المرور الجديدة
            </label>
            <div className="relative">
              <input
                id="forgot-new-pw"
                type={showPassword ? 'text' : 'password'}
                placeholder="8 خانات على الأقل"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full min-h-[48px] ps-3.5 pe-16 rounded-[12px] border border-brand-border bg-brand-bg/60 focus:bg-white focus:border-brand-primary text-base sm:text-sm text-brand-dark outline-none placeholder:text-brand-muted"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute inset-y-0 inset-inline-end-1 min-w-[60px] min-h-[44px] bg-transparent border-0 text-xs font-bold text-brand-primary-hover cursor-pointer"
              >
                {showPassword ? 'إخفاء' : 'إظهار'}
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="forgot-confirm-pw" className="block text-xs sm:text-sm font-bold text-brand-dark mb-1.5">
              تأكيد كلمة المرور الجديدة
            </label>
            <input
              id="forgot-confirm-pw"
              type={showPassword ? 'text' : 'password'}
              placeholder="أعد إدخال كلمة المرور"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full min-h-[48px] px-3.5 rounded-[12px] border border-brand-border bg-brand-bg/60 focus:bg-white focus:border-brand-primary text-base sm:text-sm text-brand-dark outline-none placeholder:text-brand-muted"
              required
            />
          </div>

          <button
            type="submit"
            disabled={loading || password.length < 8}
            className="w-full min-h-[48px] mt-1 rounded-[12px] bg-brand-primary hover:bg-brand-primary-hover disabled:opacity-60 text-white text-sm sm:text-base font-bold border-0 cursor-pointer transition-colors"
          >
            {loading ? 'جارٍ الحفظ...' : 'حفظ كلمة المرور الجديدة'}
          </button>
        </form>
      )}

      {step === 'success' && (
        <div className="text-center py-4 space-y-4">
          <div className="w-12 h-12 rounded-full bg-brand-trust-soft text-brand-trust border border-[#BDE5D1] flex items-center justify-center mx-auto text-lg font-extrabold">
            ✓
          </div>
          <p className="text-sm text-brand-muted leading-relaxed m-0">
            تم تغيير كلمة المرور بنجاح. يمكنك الآن تسجيل الدخول بحسابك.
          </p>
          <Link
            href={`/auth/login?redirect=${encodeURIComponent(redirectUrl)}`}
            className="w-full min-h-[48px] rounded-[12px] bg-brand-primary hover:bg-brand-primary-hover text-white text-sm font-bold flex items-center justify-center no-underline transition-colors"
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
      fallback={
        <div className="min-h-screen bg-brand-bg flex items-center justify-center text-xs text-brand-muted font-almarai">
          جارٍ التحميل...
        </div>
      }
    >
      <ForgotPasswordContent />
    </Suspense>
  );
}

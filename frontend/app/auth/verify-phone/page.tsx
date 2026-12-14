'use client';

import React, { useState, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useVerifyPhone } from '@/features/auth/hooks/useVerifyPhone';
import { AuthShell } from '@/components/auth/AuthShell';
import { BrandLoader } from '@/components/ui/BrandLoader';
import { Button } from '@/components/ui/button';
import {
  IconAlertTriangle,
  IconCheck,
  IconChevronLeft,
} from '@/components/ui/icons';

function VerifyPhoneContent() {
  const searchParams = useSearchParams();
  const redirectUrl = searchParams.get('redirect') || '/';

  const {
    step,
    targetContact,
    isReady,
    loading,
    errorMsg,
    infoMsg,
    resendCooldown,
    verifyCode,
    resendCode,
  } = useVerifyPhone();

  const [otpCode, setOtpCode] = useState('');

  if (!isReady) {
    return <BrandLoader fullScreen label="جارٍ التحقق من الجلسة..." />;
  }

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await verifyCode(otpCode);
  };

  return (
    <AuthShell
      backHref={`/auth/login?redirect=${encodeURIComponent(redirectUrl)}`}
      backLabel="العودة لتسجيل الدخول"
      title={
        step === 'seller_pending'
          ? 'تم توثيق الجوال بنجاح'
          : 'تأكيد رقم الجوال (OTP)'
      }
      subtitle={
        step === 'verify'
          ? 'أدخل رمز التحقق المكون من 6 أرقام لتفعيل حسابك فوراً.'
          : 'تم التحقق من رقم جوالك، وحساب المتجر الآن بانتظار اعتماد الإدارة.'
      }
      mode="recovery"
    >
      {errorMsg && (
        <div
          role="alert"
          className="mb-4 px-3.5 py-3 rounded-xl bg-[var(--brand-rose-soft)] border border-[var(--brand-rose-border)] text-[var(--brand-rose)] text-[13px] font-bold flex items-center gap-2"
        >
          <IconAlertTriangle size={16} className="shrink-0" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      {infoMsg && (
        <div
          role="status"
          className="mb-4 px-3.5 py-3 rounded-xl bg-[var(--brand-trust-soft)] border border-[var(--brand-trust-border)] text-[var(--brand-trust-deep)] text-[13px] font-bold flex items-center gap-2"
        >
          <IconCheck size={16} className="shrink-0" aria-hidden="true" />
          <span>{infoMsg}</span>
        </div>
      )}

      {step === 'verify' && (
        <form onSubmit={handleVerifySubmit} className="space-y-4">
          <div className="px-3.5 py-2.5 rounded-2xl bg-[var(--brand-bg)] border border-[var(--brand-border)] text-[13px] text-[var(--brand-muted)] flex items-center justify-between gap-2 flex-wrap">
            <span>
              رقم الجوال المسجل:{' '}
              <strong className="text-[var(--brand-dark)] font-mono" dir="ltr">
                {targetContact}
              </strong>
            </span>
          </div>

          <div>
            <label
              htmlFor="verify-otp-code"
              className="block text-[13px] font-bold text-[var(--brand-dark)] mb-1.5"
            >
              رمز التحقق (6 أرقام)
            </label>
            <input
              id="verify-otp-code"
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
            تأكيد الرمز وتفعيل الحساب
          </Button>

          <div className="text-center text-xs text-[var(--brand-muted)]">
            {resendCooldown > 0 ? (
              <span>إعادة إرسال الرمز خلال {resendCooldown} ثانية</span>
            ) : (
              <button
                type="button"
                onClick={() => void resendCode()}
                disabled={loading}
                className="min-h-[40px] font-bold text-[var(--brand-primary-hover)] hover:underline cursor-pointer bg-transparent border-0"
              >
                إعادة إرسال رمز التحقق الآن
              </button>
            )}
          </div>
        </form>
      )}

      {step === 'seller_pending' && (
        <div className="text-center py-6 space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-[var(--brand-trust-soft)] text-[var(--brand-trust)] border border-[var(--brand-trust-border)] flex items-center justify-center mx-auto">
            <IconCheck size={28} aria-hidden="true" />
          </div>
          <p className="text-sm text-[var(--brand-muted)] leading-relaxed m-0">
            تم توثيق رقم جوالك بنجاح. طلب انضمام متجرك الآن قيد المراجعة والاعتماد من فريق الإدارة.
          </p>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <Link
              href="/merchant/pending-approval"
              className="flex-1 min-h-[46px] rounded-full bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-sm font-extrabold flex items-center justify-center gap-1.5 no-underline transition-colors shadow-[var(--shadow-cta)]"
            >
              <span>متابعة حالة الطلب</span>
              <IconChevronLeft size={15} aria-hidden="true" />
            </Link>
            <Link
              href="/"
              className="min-h-[46px] px-5 rounded-full border border-[var(--brand-border)] bg-white hover:bg-[var(--brand-bg)] text-[var(--brand-dark)] text-sm font-bold flex items-center justify-center no-underline transition-colors"
            >
              الرئيسية
            </Link>
          </div>
        </div>
      )}
    </AuthShell>
  );
}

export default function VerifyPhonePage() {
  return (
    <Suspense fallback={<BrandLoader fullScreen />}>
      <VerifyPhoneContent />
    </Suspense>
  );
}

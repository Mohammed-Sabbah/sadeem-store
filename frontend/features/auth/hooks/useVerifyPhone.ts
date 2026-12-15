'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { authService } from '../services/auth.service';
import { normalizePalestinianPhoneClient } from '../schemas/auth.schema';
import { normalizePhoneDigits } from '@/shared/lib/geolocation';
import { useAuth } from '@/context/AuthContext';
import { resolvePostAuthDestination } from '../utils/authRedirect';
import { saveApplicationStatus } from '../utils/merchantApplicationStatus';

export const PENDING_VERIFY_PHONE_KEY = 'sadeem_pending_verify_phone';
export const PENDING_VERIFY_ROLE_KEY = 'sadeem_pending_verify_role';

export type VerifyPhoneStep = 'verify' | 'seller_pending';

function readStoredPending(): { phone: string; role: string } {
  if (typeof window === 'undefined') return { phone: '', role: 'user' };
  try {
    return {
      phone: window.sessionStorage.getItem(PENDING_VERIFY_PHONE_KEY) || '',
      role: window.sessionStorage.getItem(PENDING_VERIFY_ROLE_KEY) || 'user',
    };
  } catch {
    return { phone: '', role: 'user' };
  }
}

export function persistPendingVerification(phoneOrIdentifier: string, role = 'user') {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(PENDING_VERIFY_PHONE_KEY, phoneOrIdentifier);
    window.sessionStorage.setItem(PENDING_VERIFY_ROLE_KEY, role);
  } catch {}
}

export function clearPendingVerification() {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(PENDING_VERIFY_PHONE_KEY);
    window.sessionStorage.removeItem(PENDING_VERIFY_ROLE_KEY);
  } catch {}
}

function mapVerifyError(rawMsg: string): string {
  const lower = rawMsg.toLowerCase();
  if (lower.includes('session is required')) {
    return 'انتهت جلسة التحقق. اضغط "إعادة إرسال رمز التحقق الآن" لإرسال رمز جديد إلى جوالك.';
  }
  if (lower.includes('invalid or expired otp')) {
    return 'رمز التحقق غير صحيح أو انتهت صلاحيته. تأكد من الرمز أو اطلب رمزاً جديداً.';
  }
  return rawMsg || 'تعذر التحقق من الرمز، يرجى المحاولة مجدداً';
}

export function useVerifyPhone() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { setSessionUser } = useAuth();

  const paramPhone = searchParams.get('phone')?.trim() || '';
  const paramRole = searchParams.get('role')?.trim() || '';
  const paramSent = searchParams.get('sent') === '1';
  const redirectUrl = searchParams.get('redirect') || '/';

  const [step, setStep] = useState<VerifyPhoneStep>('verify');
  const [targetContact, setTargetContact] = useState(paramPhone);
  const [accountRole, setAccountRole] = useState(paramRole || 'user');
  const [storageChecked, setStorageChecked] = useState(Boolean(paramPhone));
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(
    paramSent && paramPhone ? 'تم إرسال رمز التحقق المكون من 6 أرقام إلى جوالك.' : null
  );
  const [resendCooldown, setResendCooldown] = useState(paramSent ? 60 : 0);

  useEffect(() => {
    if (paramPhone) {
      persistPendingVerification(paramPhone, paramRole || 'user');
      return;
    }
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      const stored = readStoredPending();
      if (stored.phone) {
        setTargetContact((prev) => prev || stored.phone);
        setAccountRole((prev) => (paramRole ? prev : stored.role || 'user'));
      }
      setStorageChecked(true);
    });
    return () => {
      active = false;
    };
  }, [paramPhone, paramRole]);

  useEffect(() => {
    if (!storageChecked) return;
    if (!targetContact && step !== 'seller_pending') {
      const loginPath =
        redirectUrl && redirectUrl !== '/'
          ? `/auth/login?redirect=${encodeURIComponent(redirectUrl)}`
          : '/auth/login';
      router.replace(loginPath);
    }
  }, [storageChecked, targetContact, step, redirectUrl, router]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  const sendCode = useCallback(
    async (rawPhone: string) => {
      const cleanTarget = normalizePalestinianPhoneClient(normalizePhoneDigits(rawPhone || '').trim());
      if (!cleanTarget) {
        setErrorMsg('تعذر تحديد رقم الجوال المسجل');
        return false;
      }

      setLoading(true);
      setErrorMsg(null);
      setInfoMsg(null);

      try {
        const res = await authService.resendVerification(cleanTarget);
        if (!res.success) {
          setErrorMsg(res.message || 'تعذر إرسال رمز التحقق');
          return false;
        }

        setTargetContact(cleanTarget);
        persistPendingVerification(cleanTarget, accountRole);
        setResendCooldown(60);
        setInfoMsg('تم إرسال رمز تحقق جديد إلى رقم الجوال المسجل في الحساب.');
        return true;
      } catch {
        setErrorMsg('حدث خطأ في الاتصال بالخادم، يرجى المحاولة لاحقاً');
        return false;
      } finally {
        setLoading(false);
      }
    },
    [accountRole]
  );

  const verifyCode = useCallback(
    async (otp: string) => {
      const cleanOtp = normalizePhoneDigits(otp || '').trim();
      if (!/^\d{6}$/.test(cleanOtp)) {
        setErrorMsg('رمز التحقق يجب أن يتكون من 6 أرقام');
        return false;
      }

      setLoading(true);
      setErrorMsg(null);
      setInfoMsg(null);

      try {
        const res = await authService.verifyPhone(cleanOtp);
        if (!res.success) {
          setErrorMsg(mapVerifyError(res.message || ''));
          return false;
        }

        clearPendingVerification();
        const verifiedUser = res.data?.user;
        if (!verifiedUser) {
          setErrorMsg('تعذر تأكيد نتيجة التحقق. يرجى تسجيل الدخول مجدداً.');
          return false;
        }
        const isSeller = verifiedUser?.role === 'seller';

        if (isSeller) {
          if (verifiedUser.status === 'pendingApproval') saveApplicationStatus('pending');
          setAccountRole('seller');
          setStep('seller_pending');
          return true;
        }

        if (verifiedUser) {
          setSessionUser(verifiedUser);
        }
        try {
          window.sessionStorage.setItem('sadeem_prompt_address_once', '1');
        } catch {}
        router.replace(resolvePostAuthDestination(verifiedUser?.role, redirectUrl));
        return true;
      } catch {
        setErrorMsg('حدث خطأ أثناء التحقق، يرجى المحاولة مجدداً');
        return false;
      } finally {
        setLoading(false);
      }
    },
    [redirectUrl, router, setSessionUser]
  );

  const resendCode = useCallback(async () => {
    if (resendCooldown > 0 || !targetContact) return false;
    return sendCode(targetContact);
  }, [resendCooldown, sendCode, targetContact]);

  return {
    step,
    targetContact,
    accountRole,
    redirectUrl,
    isReady: storageChecked && (Boolean(targetContact) || step === 'seller_pending'),
    loading,
    errorMsg,
    infoMsg,
    resendCooldown,
    verifyCode,
    resendCode,
  };
}

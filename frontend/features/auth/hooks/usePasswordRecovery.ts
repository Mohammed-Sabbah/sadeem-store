'use client';

import { useState, useEffect, useCallback } from 'react';
import { authService } from '../services/auth.service';
import { normalizePalestinianPhoneClient } from '../schemas/auth.schema';
import { normalizePhoneDigits } from '@/shared/lib/geolocation';

export type RecoveryStep = 'request' | 'verify' | 'reset' | 'success';

export function usePasswordRecovery() {
  const [step, setStep] = useState<RecoveryStep>('request');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  // Cooldown countdown timer
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  const requestOtp = useCallback(async (rawPhone: string) => {
    const cleanPhone = normalizePalestinianPhoneClient(normalizePhoneDigits(rawPhone || '').trim());
    if (!cleanPhone) {
      setErrorMsg('يرجى إدخال رقم جوال فلسطيني صالح (059xxxxxxx أو 056xxxxxxx)');
      return false;
    }

    setLoading(true);
    setErrorMsg(null);

    try {
      const res = await authService.forgotPassword(cleanPhone);
      if (!res.success) {
        const isNotFound =
          res.statusCode === 404 ||
          (res.message || '').toLowerCase().includes('no active account');
        setErrorMsg(
          isNotFound
            ? 'لا يوجد حساب مسجّل بهذا الرقم'
            : res.message || 'تعذر إرسال رمز التحقق'
        );
        return false;
      }

      setPhoneNumber(cleanPhone);
      setStep('verify');
      setResendCooldown(60);
      return true;
    } catch {
      setErrorMsg('حدث خطأ في الاتصال، يرجى المحاولة لاحقاً');
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  const verifyOtp = useCallback(async (otp: string) => {
    const cleanOtp = normalizePhoneDigits(otp || '').trim();
    if (!/^\d{6}$/.test(cleanOtp)) {
      setErrorMsg('رمز التحقق يجب أن يتكون من 6 أرقام');
      return false;
    }

    setLoading(true);
    setErrorMsg(null);

    try {
      const res = await authService.verifyOtp(cleanOtp);
      if (!res.success) {
        setErrorMsg(res.message || 'رمز التحقق غير صحيح أو انتهت صلاحيته');
        return false;
      }

      setStep('reset');
      return true;
    } catch {
      setErrorMsg('حدث خطأ أثناء التحقق، يرجى المحاولة مجدداً');
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  const resetPassword = useCallback(async (password: string) => {
    if (password.length < 8 || !/^(?=.*[A-Za-z])(?=.*\d)/.test(password)) {
      setErrorMsg('كلمة المرور يجب أن تكون 8 خانات على الأقل وتحتوي على حرف ورقم');
      return false;
    }

    setLoading(true);
    setErrorMsg(null);

    try {
      const res = await authService.resetPassword(password);
      if (!res.success) {
        setErrorMsg(res.message || 'تعذر إعادة تعيين كلمة المرور');
        return false;
      }

      setStep('success');
      return true;
    } catch {
      setErrorMsg('حدث خطأ أثناء تعيين كلمة المرور');
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  const resendOtp = useCallback(async () => {
    if (resendCooldown > 0 || !phoneNumber) return;
    await requestOtp(phoneNumber);
  }, [phoneNumber, resendCooldown, requestOtp]);

  return {
    step,
    setStep,
    phoneNumber,
    loading,
    errorMsg,
    setErrorMsg,
    resendCooldown,
    requestOtp,
    verifyOtp,
    resetPassword,
    resendOtp,
  };
}

'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  loginSchema,
  normalizePalestinianPhoneClient,
  type LoginFormValues,
} from '../schemas/auth.schema';
import { authService } from '../services/auth.service';
import { useAuth } from '@/context/AuthContext';
import { persistPendingVerification } from './useVerifyPhone';
import { resolvePostAuthDestination } from '../utils/authRedirect';
import { merchantReturnPath, merchantSessionMessage, merchantSessionSchema } from '../utils/merchantSession';
import { clearApplicationStatus, saveApplicationStatus } from '../utils/merchantApplicationStatus';

function mapLoginErrorMessage(rawMsg: string): string {
  const lower = rawMsg.toLowerCase();
  if (lower.includes('invalid credentials')) {
    return 'رقم الجوال أو كلمة المرور غير صحيحة';
  }
  if (lower.includes('not verified')) {
    return 'رقم الجوال غير موثّق بعد. سيتم توجيهك لتأكيد الرمز.';
  }
  if (lower.includes('store is not active')) {
    return 'متجرك موقوف مؤقتاً، يرجى التواصل مع الإدارة.';
  }
  if (lower.includes('not approved')) {
    return 'لم تتم الموافقة على طلب انضمام المتجر.';
  }
  if (lower.includes('user account is inactive')) {
    return 'حسابك غير مفعّل أو موقوف حالياً، يرجى التواصل مع الإدارة.';
  }
  return rawMsg || 'بيانات الدخول غير صحيحة';
}

export function useLogin() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectUrl = searchParams.get('redirect') || '/';
  const { setSessionUser, checkSession } = useAuth();
  const recoveryPath = searchParams.get('recovery') === 'merchant' ? merchantReturnPath(redirectUrl) : null;
  const [isRecovering, setIsRecovering] = useState(Boolean(recoveryPath));
  const [sessionMessage, setSessionMessage] = useState<string | null>(merchantSessionMessage(searchParams.get('session')));
  const recoveryStarted = useRef(false);

  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      phoneNumber: '',
      password: '',
    },
  });

  useEffect(() => {
    if (!recoveryPath || recoveryStarted.current) return;
    recoveryStarted.current = true;
    // Consume the recovery mode before awaiting: reload/back cannot repeat it.
    const url = new URL(window.location.href);
    url.searchParams.delete('recovery');
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}`);
    const recoveryLocation = window.location.href;
    void checkSession().then((result) => {
      if (window.location.href !== recoveryLocation) return;
      const parsed = result.success ? merchantSessionSchema.safeParse(result.data) : null;
      if (parsed?.success && parsed.data.user.role === 'seller' &&
          parsed.data.user.status === 'active' && !parsed.data.user.isDeleted &&
          parsed.data.store?.approveStatus === 'approved' && parsed.data.store.status === 'active' &&
          !parsed.data.store.isDeleted) {
        const destination = new URL(recoveryPath, window.location.origin);
        destination.searchParams.set('__merchant_recovery', '1');
        window.location.replace(destination.href);
        return;
      }
      setSessionMessage(merchantSessionMessage(result.statusCode === 403 ? 'access_denied' : null) ||
        (result.success || result.statusCode === 408 || !result.statusCode || result.statusCode >= 500
          ? 'تعذر الاتصال بخدمة التاجر. يرجى المحاولة لاحقاً.'
          : 'تعذر استعادة جلسة التاجر. يرجى تسجيل الدخول مجدداً.'));
      setIsRecovering(false);
    });
  }, [checkSession, recoveryPath]);

  const onSubmit = async (data: LoginFormValues) => {
    setSessionMessage(null);
    const res = await authService.login(data);

    if (!res.success) {
      const msg = res.message || 'بيانات الدخول غير صحيحة';
      const approval = res.details?.merchantApprovalStatus;
      if (res.statusCode === 403 && (approval === 'pending' || approval === 'rejected')) {
        saveApplicationStatus(approval);
        router.push('/merchant/pending-approval');
        return;
      }

      // الحساب مسجل ولم يُؤكد برمز OTP بعد: نرسله مباشرة لصفحة تأكيد OTP
      if (
        res.statusCode === 403 &&
        (res.details?.requiresVerification || msg.toLowerCase().includes('not verified'))
      ) {
        const pendingPhone =
          (res.details?.phoneNumber as string | undefined) ||
          normalizePalestinianPhoneClient(data.phoneNumber) ||
          '';
        const pendingRole = (res.details?.role as string | undefined) || 'user';
        if (pendingPhone) {
          persistPendingVerification(pendingPhone, pendingRole);
        }
        const qs = new URLSearchParams({
          ...(pendingPhone ? { phone: pendingPhone } : {}),
          role: pendingRole,
          sent: '1',
          ...(redirectUrl && redirectUrl !== '/' ? { redirect: redirectUrl } : {}),
        });
        router.push(`/auth/verify-phone?${qs.toString()}`);
        return;
      }

      setError('root', { message: mapLoginErrorMessage(msg) });
      return;
    }

    if (res.data?.user) {
      clearApplicationStatus();
      try {
        localStorage.removeItem('sadeem_last_order');
        // Guest cart is automatically and safely migrated to user cart by CartProvider
      } catch {}

      const loggedUser = res.data.user;
      setSessionUser(loggedUser);
      const isSeller = loggedUser.role === 'seller' || loggedUser.role === 'merchant';
      const destination = isSeller ? merchantReturnPath(redirectUrl) || '/merchant/dashboard' : resolvePostAuthDestination(loggedUser.role, redirectUrl);
      if (loggedUser.role === 'seller' || loggedUser.role === 'merchant') window.location.replace(destination);
      else router.replace(destination);
    }
  };

  return {
    register,
    handleSubmit: handleSubmit(onSubmit),
    errors,
    isSubmitting,
    showPassword,
    setShowPassword,
    isRecovering,
    sessionMessage,
  };
}

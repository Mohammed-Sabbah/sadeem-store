'use client';

import { useState } from 'react';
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
  const { setSessionUser } = useAuth();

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

  const onSubmit = async (data: LoginFormValues) => {
    const res = await authService.login(data);

    if (!res.success) {
      const msg = res.message || 'بيانات الدخول غير صحيحة';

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

      // توجيه التاجر المعلق أو المرفوض مباشرة لصفحة حالة طلبه
      if (res.statusCode === 403) {
        const lowerMsg = msg.toLowerCase();
        if (lowerMsg.includes('not approved') || lowerMsg.includes('rejected')) {
          router.push('/merchant/pending-approval?status=rejected');
          return;
        }
        if (lowerMsg.includes('pending') || msg.includes('بانتظار') || msg.includes('موافقة')) {
          router.push('/merchant/pending-approval?status=pending');
          return;
        }
      }

      setError('root', { message: mapLoginErrorMessage(msg) });
      return;
    }

    if (res.data?.user) {
      try {
        localStorage.removeItem('sadeem_last_order');
        // Guest cart is automatically and safely migrated to user cart by CartProvider
      } catch {}

      const loggedUser = res.data.user;
      setSessionUser(loggedUser);
      router.replace(resolvePostAuthDestination(loggedUser.role, redirectUrl));
    }
  };

  return {
    register,
    handleSubmit: handleSubmit(onSubmit),
    errors,
    isSubmitting,
    showPassword,
    setShowPassword,
  };
}

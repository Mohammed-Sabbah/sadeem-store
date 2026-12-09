'use client';

import { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  normalizePalestinianPhoneClient,
  registerSchema,
  type RegisterFormValues,
} from '../schemas/auth.schema';
import { authService } from '../services/auth.service';
import { useAuth } from '@/context/AuthContext';
import { persistPendingVerification } from './useVerifyPhone';
import { resolvePostAuthDestination } from '../utils/authRedirect';

export function useRegister() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectUrl = searchParams.get('redirect') || '/';
  const { setSessionUser } = useAuth();

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      name: '',
      phoneNumber: '',
      password: '',
      confirmPassword: '',
    },
  });

  const redirectToVerifyPhone = (phone: string, role = 'user') => {
    persistPendingVerification(phone, role);
    const qs = new URLSearchParams({
      phone,
      role,
      sent: '1',
      ...(redirectUrl && redirectUrl !== '/' ? { redirect: redirectUrl } : {}),
    });
    router.push(`/auth/verify-phone?${qs.toString()}`);
  };

  const onSubmit = async (data: RegisterFormValues) => {
    const res = await authService.register({
      name: data.name,
      phoneNumber: data.phoneNumber,
      password: data.password,
    });

    if (!res.success) {
      if (res.details?.requiresVerification) {
        const pendingPhone =
          (res.details.phoneNumber as string | undefined) ||
          normalizePalestinianPhoneClient(data.phoneNumber) ||
          data.phoneNumber;
        const pendingRole = (res.details.role as string | undefined) || 'user';
        redirectToVerifyPhone(pendingPhone, pendingRole);
        return;
      }

      const rawMsg = res.message || '';
      const friendlyMsg = rawMsg.toLowerCase().includes('phone')
        ? 'عذراً، رقم الجوال مسجل بالفعل'
        : rawMsg || 'تعذر إنشاء الحساب';
      setError('root', { message: friendlyMsg });
      return;
    }

    if (res.data?.user) {
      try {
        localStorage.removeItem('sadeem_last_order');
      } catch {}

      const needsVerification =
        Boolean(res.data.requiresVerification) || res.data.user.status !== 'active';

      if (needsVerification) {
        const cleanPhone =
          res.data.user.phoneNumber ||
          normalizePalestinianPhoneClient(data.phoneNumber) ||
          data.phoneNumber;
        redirectToVerifyPhone(cleanPhone, res.data.user.role || 'user');
        return;
      }

      setSessionUser(res.data.user);
      router.replace(resolvePostAuthDestination(res.data.user.role, redirectUrl));
    }
  };

  return {
    register,
    handleSubmit: handleSubmit(onSubmit),
    errors,
    isSubmitting,
    showPassword,
    setShowPassword,
    showConfirmPassword,
    setShowConfirmPassword,
  };
}

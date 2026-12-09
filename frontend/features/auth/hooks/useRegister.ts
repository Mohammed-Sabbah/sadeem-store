'use client';

import { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { registerSchema, type RegisterFormValues } from '../schemas/auth.schema';
import { authService } from '../services/auth.service';
import { useAuth } from '@/context/AuthContext';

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
      email: '',
      password: '',
      confirmPassword: '',
    },
  });

  const onSubmit = async (data: RegisterFormValues) => {
    const res = await authService.register({
      name: data.name,
      phoneNumber: data.phoneNumber,
      email: data.email,
      password: data.password,
    });

    if (!res.success) {
      const rawMsg = res.message || '';
      const friendlyMsg = rawMsg.toLowerCase().includes('email')
        ? 'عذراً، البريد الإلكتروني مسجل بالفعل'
        : rawMsg.toLowerCase().includes('phone')
        ? 'عذراً، رقم الجوال مسجل بالفعل'
        : rawMsg || 'تعذر إنشاء الحساب';
      setError('root', { message: friendlyMsg });
      return;
    }

    if (res.data?.user) {
      try {
        localStorage.removeItem('sadeem_last_order');
      } catch {}
      setSessionUser(res.data.user);
      router.push(redirectUrl);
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

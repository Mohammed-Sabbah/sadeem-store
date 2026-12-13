'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  createMerchantJoinSchema,
  normalizePalestinianPhoneClient,
  type MerchantJoinFormValues,
} from '../schemas/auth.schema';
import { authService } from '../services/auth.service';
import { persistPendingVerification } from './useVerifyPhone';
import { useRegionCatalog } from '@/features/regions/hooks/useRegionCatalog';

export function useMerchantJoin() {
  const router = useRouter();
  const { activeRegions } = useRegionCatalog();
  const activeRegionsRef = useRef(activeRegions);
  activeRegionsRef.current = activeRegions;
  const [submitted, setSubmitted] = useState(false);
  const [registeredStoreName, setRegisteredStoreName] = useState('');
  const [registeredPhone, setRegisteredPhone] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const {
    register,
    handleSubmit,
    setError,
    setValue,
    clearErrors,
    trigger,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<MerchantJoinFormValues>({
    resolver: (values, context, options) =>
      zodResolver(createMerchantJoinSchema(activeRegionsRef.current))(
        values,
        context,
        options
      ),
    defaultValues: {
      name: '',
      phone: '',
      password: '',
      confirmPassword: '',
      storeName: '',
      storeType: 'general',
      openingTime: '09:00',
      closingTime: '23:00',
      category: '',
      governorate: '',
      city: '',
      storeAddress: '',
      lat: undefined as unknown as number,
      lng: undefined as unknown as number,
    },
  });

  const selectedLat = watch('lat');
  const selectedLng = watch('lng');
  const selectedGovernorate = watch('governorate');
  const selectedCity = watch('city');

  useEffect(() => {
    if (activeRegions.length === 0) return;
    const selectedRegion = activeRegions.find((region) => region.id === selectedGovernorate);
    if (!selectedRegion) {
      const firstRegion = activeRegions[0];
      setValue('governorate', firstRegion.id, { shouldValidate: false });
      setValue('city', firstRegion.cities[0]?.id || '', { shouldValidate: false });
    }
  }, [activeRegions, selectedGovernorate, setValue]);

  const setLocation = (
    lat?: number,
    lng?: number,
    suggestedCityId?: string,
    suggestedGovId?: string
  ) => {
    if (lat === undefined || lng === undefined) {
      setValue('lat', undefined as unknown as number, { shouldValidate: true });
      setValue('lng', undefined as unknown as number, { shouldValidate: true });
      setError('lat', {
        type: 'manual',
        message: 'موقع المتجر المحدد خارج نطاق المحافظات النشطة المتاحة حالياً',
      });
      return;
    }
    setValue('lat', lat, { shouldValidate: true });
    setValue('lng', lng, { shouldValidate: true });
    clearErrors(['lat', 'lng']);
    if (suggestedGovId) {
      setValue('governorate', suggestedGovId, { shouldValidate: true });
    }
    if (suggestedCityId) {
      setValue('city', suggestedCityId, { shouldValidate: true });
    }
  };

  const redirectSellerToVerify = (phone: string) => {
    persistPendingVerification(phone, 'seller');
    const qs = new URLSearchParams({
      phone,
      role: 'seller',
      sent: '1',
    });
    router.push(`/auth/verify-phone?${qs.toString()}`);
  };

  const onSubmit = async (data: MerchantJoinFormValues) => {
    const res = await authService.registerMerchant(data);

    if (!res.success) {
      if (res.details?.requiresVerification) {
        const pendingPhone =
          (res.details.phoneNumber as string | undefined) ||
          normalizePalestinianPhoneClient(data.phone) ||
          data.phone;
        redirectSellerToVerify(pendingPhone);
        return;
      }

      const rawMsg = res.message || '';
      const friendlyMsg = rawMsg.toLowerCase().includes('phone')
        ? 'عذراً، رقم الجوال مسجل مسبقاً'
        : rawMsg || 'تعذر إرسال طلب الانضمام، يرجى المحاولة لاحقاً';
      setError('root', { message: friendlyMsg });
      return;
    }

    const normalizedPhone =
      res.data?.user?.phoneNumber ||
      normalizePalestinianPhoneClient(data.phone) ||
      data.phone;

    if (res.data?.requiresVerification || res.data?.user?.status === 'inActive') {
      redirectSellerToVerify(normalizedPhone);
      return;
    }

    setRegisteredStoreName(data.storeName);
    setRegisteredPhone(normalizedPhone);
    setSubmitted(true);
  };

  return {
    register,
    handleSubmit: handleSubmit(onSubmit),
    errors,
    isSubmitting,
    submitted,
    registeredStoreName,
    registeredPhone,
    showPassword,
    setShowPassword,
    showConfirmPassword,
    setShowConfirmPassword,
    trigger,
    watch,
    setValue,
    clearErrors,
    selectedLat,
    selectedLng,
    selectedGovernorate,
    selectedCity,
    setLocation,
  };
}

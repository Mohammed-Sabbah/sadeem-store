'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { resolvePostAuthDestination } from '@/features/auth/utils/authRedirect';
import { BrandLoader } from '@/components/ui/BrandLoader';
import Link from 'next/link';
import { useMerchantJoin } from '@/features/auth/hooks/useMerchantJoin';
import { useStoreTaxonomy } from '@/features/store/hooks/useStoreTaxonomy';
import StoreMapPicker from '@/features/store/components/StoreMapPicker';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  IconAlertTriangle,
  IconCheck,
  IconChevronLeft,
  IconEye,
  IconEyeOff,
  IconMapPin,
  IconStore,
  IconUser,
} from '@/components/ui/icons';
import { SITE_BRAND } from '@/config/siteConfig';
import { Clock, UtensilsCrossed } from 'lucide-react';
import { formatWorkingHoursRange } from '@/features/store/utils/restaurantHours';

export default function MerchantJoinPage() {
  const {
    register,
    handleSubmit,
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
    setLocation,
  } = useMerchantJoin();

  const {
    categories,
    hubGovernorates,
    regions,
    getCitiesForGovernorate,
    isLoading: isLoadingTaxonomy,
  } = useStoreTaxonomy();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const router = useRouter();
  const { user, isAuthenticated, isLoading: isAuthLoading } = useAuth();
  const isMerchantOrAdmin =
    isAuthenticated &&
    (user?.role === 'merchant' || user?.role === 'seller' || user?.role === 'admin');

  useEffect(() => {
    if (isAuthLoading || !isMerchantOrAdmin) return;
    router.replace(resolvePostAuthDestination(user?.role));
  }, [isAuthLoading, isMerchantOrAdmin, user?.role, router]);

  const allowedHubIds =
    hubGovernorates.map((g) => g.id);

  const currentCities = getCitiesForGovernorate(selectedGovernorate || '');

  const storeNameValue = watch('storeName');
  const storeTypeValue = watch('storeType');
  const openingTimeValue = watch('openingTime');
  const closingTimeValue = watch('closingTime');
  const categoryIdValue = watch('category');
  const governorateValue = watch('governorate');
  const cityIdValue = watch('city');
  const storeAddressValue = watch('storeAddress');
  const ownerNameValue = watch('name');
  const ownerPhoneValue = watch('phone');

  const categoryLabel =
    categories.find((c) => c._id === categoryIdValue)?.title || 'غير محددة';
  const governorateLabel =
    hubGovernorates.find((g) => g.id === governorateValue)?.name ||
    SITE_BRAND.defaultRegionLabel;
  const cityLabel =
    currentCities.find((c) => c.id === cityIdValue)?.name ||
    cityIdValue ||
    'غير محدد';

  const hasStep1Error = Boolean(
    errors.storeName ||
      errors.storeType ||
      errors.openingTime ||
      errors.closingTime ||
      errors.category ||
      errors.lat ||
      errors.lng ||
      errors.governorate ||
      errors.city ||
      errors.storeAddress
  );
  const hasStep2Error = Boolean(
    errors.name ||
      errors.phone ||
      errors.password ||
      errors.confirmPassword
  );

  const stepItems = [
    {
      num: 1 as const,
      title: 'بيانات المتجر والموقع',
      desc: 'اسم المتجر، الفئة، وتحديد نقطة الاستلام على الخريطة',
      hasErr: hasStep1Error,
    },
    {
      num: 2 as const,
      title: 'بيانات التاجر والحساب',
      desc: 'بيانات التواصل وكلمة مرور لوحة التحكم',
      hasErr: hasStep2Error,
    },
    {
      num: 3 as const,
      title: 'المراجعة وتقديم الطلب',
      desc: 'التأكد من دقة التفاصيل قبل إرسال الطلب للإدارة',
      hasErr: false,
    },
  ];

  const inputBaseClass =
    'w-full min-h-[48px] px-3.5 rounded-xl border text-base sm:text-sm text-[var(--brand-dark)] bg-[#FBFBFD] focus:bg-white outline-none transition-all placeholder:text-[var(--brand-muted)]/60';

  if (isAuthLoading || isMerchantOrAdmin) {
    return <BrandLoader fullScreen label="\u062c\u0627\u0631\u064d \u0627\u0644\u062a\u062d\u0642\u0642 \u0645\u0646 \u0627\u0644\u062c\u0644\u0633\u0629..." />;
  }

  return (
    <div className="min-h-screen bg-[#FAF9FE] bg-[radial-gradient(ellipse_at_top,#F0EBFF_0%,#FAF9FE_55%,#FFFFFF_100%)] text-[var(--brand-dark)] flex flex-col justify-between">
      {/* Clean SaaS Partner Top Bar */}
      <header className="w-full border-b border-[#ECE8F7] bg-white/85 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-[1160px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link href="/" aria-label={`${SITE_BRAND.name} — الرئيسية`} className="no-underline">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/logo/beside-light.png"
                alt={SITE_BRAND.name}
                width={132}
                height={46}
                className="h-9 w-auto object-contain"
              />
            </Link>
            <span className="hidden sm:inline-block h-5 w-px bg-[var(--brand-border)]" />
            <span className="hidden sm:inline-block text-xs font-bold text-[var(--brand-muted)]">
              بوابة تسجيل المتاجر الشريكة
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <Link
              href="/auth/login"
              className="inline-flex items-center min-h-[40px] px-3 rounded-xl text-xs sm:text-[13px] font-bold text-[var(--brand-primary-hover)] hover:bg-[var(--brand-primary-soft)] transition-colors no-underline"
            >
              لديك متجر؟ تسجيل الدخول
            </Link>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-full border border-[var(--brand-border)] bg-white hover:border-[var(--brand-primary)] text-xs font-bold text-[var(--brand-dark)] transition-colors no-underline"
            >
              <IconChevronLeft size={14} className="rotate-180" aria-hidden="true" />
              <span className="hidden sm:inline">الرئيسية</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Partner Onboarding Workspace */}
      <main className="w-full max-w-[1160px] mx-auto px-4 sm:px-6 py-7 sm:py-10 pb-20 flex-1 text-right">
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)] gap-7 lg:gap-10 items-start">
          {/* START COLUMN: Clean Title + Vertical Stepper Only */}
          <aside className="space-y-6 lg:sticky lg:top-24">
            <div className="space-y-2">
              <Badge variant="primary" size="md">
                {SITE_BRAND.defaultRegionLabel}
              </Badge>
              <h1 className="font-alexandria text-2xl sm:text-[28px] font-bold text-[var(--brand-dark)] m-0 leading-snug">
                افتح متجرك على {SITE_BRAND.name}
              </h1>
            </div>

            {/* Vertical Stepper on Desktop */}
            {!submitted && (
              <ol
                className="hidden lg:block m-0 p-0 list-none space-y-1"
                aria-label="خطوات تسجيل المتجر"
              >
                {stepItems.map((item, idx) => {
                  const isCurrent = step === item.num;
                  const isComplete = step > item.num && !item.hasErr;
                  const isLast = idx === stepItems.length - 1;
                  return (
                    <li key={item.num} className="relative pb-5 last:pb-0">
                      {!isLast && (
                        <span
                          aria-hidden="true"
                          className={`absolute top-9 bottom-0 start-[17px] w-[2px] ${
                            isComplete ? 'bg-[var(--brand-primary)]' : 'bg-[#E6E1F4]'
                          }`}
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => setStep(item.num)}
                        aria-current={isCurrent ? 'step' : undefined}
                        className="w-full text-right flex items-start gap-3.5 bg-transparent border-0 p-1 rounded-xl cursor-pointer group"
                      >
                        <span
                          className={`relative z-10 w-9 h-9 rounded-full flex items-center justify-center text-xs font-extrabold shrink-0 transition-all ${
                            item.hasErr
                              ? 'bg-[var(--brand-rose)] text-white'
                              : isCurrent
                              ? 'bg-[var(--brand-primary)] text-white ring-4 ring-[var(--brand-primary-soft)]'
                              : isComplete
                              ? 'bg-[var(--brand-trust-soft)] text-[var(--brand-trust)] border border-[var(--brand-trust-border)]'
                              : 'bg-white border border-[#DFD8F5] text-[var(--brand-muted)] group-hover:border-[var(--brand-primary)]'
                          }`}
                        >
                          {item.hasErr ? '!' : isComplete ? <IconCheck size={15} aria-hidden="true" /> : item.num}
                        </span>
                        <div className="pt-0.5">
                          <strong
                            className={`block text-[13.5px] font-bold transition-colors ${
                              isCurrent
                                ? 'text-[var(--brand-primary-hover)]'
                                : item.hasErr
                                ? 'text-[var(--brand-rose)]'
                                : 'text-[var(--brand-dark)]'
                            }`}
                          >
                            {item.title}
                          </strong>
                          <span className="block text-xs text-[var(--brand-muted)] mt-0.5 leading-relaxed">
                            {item.desc}
                          </span>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ol>
            )}
          </aside>

          {/* END COLUMN: Luminous Onboarding Studio Card */}
          <section
            className="bg-white border border-[#E6E1F4] rounded-[24px] p-5 sm:p-8 shadow-[0_24px_60px_-18px_rgba(32,26,68,0.08)]"
            aria-labelledby="merchant-join-title"
          >
            {submitted ? (
              <div className="space-y-6 py-4 text-right">
                <div className="flex items-start gap-4">
                  <div className="w-14 h-14 rounded-2xl bg-[var(--brand-trust-soft)] border border-[var(--brand-trust-border)] flex items-center justify-center text-[var(--brand-trust)] shrink-0">
                    <IconCheck size={28} aria-hidden="true" />
                  </div>
                  <div>
                    <h2
                      id="merchant-join-title"
                      className="font-alexandria text-xl sm:text-2xl font-bold text-[var(--brand-dark)] m-0"
                    >
                      تم استلام طلب الانضمام بنجاح
                    </h2>
                    <p className="text-[13px] sm:text-sm text-[var(--brand-muted)] m-0 mt-1">
                      حسابك مسجل حالياً بحالة قيد المراجعة والاعتماد من فريق {SITE_BRAND.name}.
                    </p>
                  </div>
                </div>

                <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-2xl bg-[#FAF9FE] border border-[#EBE7F6] text-sm m-0">
                  <div className="p-3 rounded-xl bg-white border border-[#EBE7F6]">
                    <dt className="text-xs text-[var(--brand-muted)] mb-1">اسم المتجر</dt>
                    <dd className="m-0 font-bold text-[var(--brand-dark)] break-words">
                      {registeredStoreName || 'متجرك'}
                    </dd>
                  </div>
                  <div className="p-3 rounded-xl bg-white border border-[#EBE7F6]">
                    <dt className="text-xs text-[var(--brand-muted)] mb-1">حالة الطلب</dt>
                    <dd className="m-0 font-bold text-[var(--brand-primary-hover)]">
                      قيد مراجعة الإدارة
                    </dd>
                  </div>
                  <div className="p-3 rounded-xl bg-white border border-[#EBE7F6]">
                    <dt className="text-xs text-[var(--brand-muted)] mb-1">جوال التواصل</dt>
                    <dd className="m-0 font-mono font-bold text-[var(--brand-dark)]">
                      <bdi dir="ltr">{registeredPhone}</bdi>
                    </dd>
                  </div>
                </dl>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Link
                    href="/auth/login"
                    className="inline-flex items-center justify-center gap-1.5 min-h-[46px] px-6 rounded-[var(--radius-btn)] bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-sm font-bold no-underline transition-colors shadow-[var(--shadow-cta)]"
                  >
                    <span>الانتقال لتسجيل الدخول</span>
                    <IconChevronLeft size={15} aria-hidden="true" />
                  </Link>
                  <Link
                    href="/"
                    className="inline-flex items-center justify-center min-h-[46px] px-5 rounded-[var(--radius-btn)] border border-[var(--brand-border)] bg-white hover:bg-[#FAF9FE] text-[var(--brand-dark)] text-sm font-bold no-underline transition-colors"
                  >
                    العودة للرئيسية
                  </Link>
                </div>
              </div>
            ) : (
              <div>
                {/* Mobile / Tablet Compact 3-Step Switcher */}
                <ol
                  className="lg:hidden grid grid-cols-3 gap-1.5 sm:gap-2 p-1 m-0 mb-6 list-none rounded-xl bg-[#F5F3FB] border border-[#EBE7F6] text-xs"
                  aria-label="مراحل طلب الانضمام"
                >
                  {stepItems.map((item) => {
                    const isCurrent = step === item.num;
                    const isComplete = step > item.num && !item.hasErr;
                    return (
                      <li key={item.num}>
                        <button
                          type="button"
                          onClick={() => setStep(item.num)}
                          aria-current={isCurrent ? 'step' : undefined}
                          className={`w-full min-h-[44px] px-2 py-1.5 rounded-[9px] font-bold flex items-center justify-center gap-1.5 cursor-pointer border-0 transition-all ${
                            item.hasErr
                              ? 'bg-[var(--brand-rose-soft)] text-[var(--brand-rose)]'
                              : isCurrent
                              ? 'bg-white text-[var(--brand-dark)] shadow-2xs'
                              : isComplete
                              ? 'bg-transparent text-[var(--brand-trust-deep)]'
                              : 'bg-transparent text-[var(--brand-muted)]'
                          }`}
                        >
                          <span>{item.num}.</span>
                          <span className="truncate">
                            {item.num === 1 ? 'المتجر' : item.num === 2 ? 'الحساب' : 'المراجعة'}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ol>

                <header className="mb-6 pb-4 border-b border-[var(--brand-border)]/70">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <h2
                      id="merchant-join-title"
                      className="font-alexandria text-lg sm:text-xl font-bold text-[var(--brand-dark)] m-0"
                    >
                      {stepItems[step - 1].title}
                    </h2>
                    <span className="text-xs font-bold text-[var(--brand-muted)]">
                      الخطوة {step} من 3
                    </span>
                  </div>
                  <p className="text-[13px] text-[var(--brand-muted)] m-0 mt-1">
                    {stepItems[step - 1].desc}
                  </p>
                </header>

                <form onSubmit={handleSubmit} className="space-y-5">
                  {errors.root && (
                    <div
                      role="alert"
                      className="p-3.5 rounded-xl bg-[var(--brand-rose-soft)] border border-[var(--brand-rose-border)] text-[var(--brand-rose)] text-[13px] flex items-center gap-2.5 font-bold"
                    >
                      <IconAlertTriangle size={17} className="shrink-0" aria-hidden="true" />
                      <span>{errors.root.message}</span>
                    </div>
                  )}

                  {/* STEP 1: Store & Location */}
                  <div className={step === 1 ? 'space-y-5' : 'hidden'}>
                    <div className={`grid grid-cols-1 ${storeTypeValue !== 'restaurant' ? 'sm:grid-cols-2' : ''} gap-4`}>
                      <div>
                        <label className="block text-[13px] font-bold text-[var(--brand-dark)] mb-1.5">
                          اسم المتجر / المطعم <span className="text-[var(--brand-rose)]">*</span>
                        </label>
                        <input
                          type="text"
                          placeholder={`مثال: خيوط ${SITE_BRAND.name} للأزياء`}
                          {...register('storeName')}
                          className={`${inputBaseClass} ${
                            errors.storeName
                              ? 'border-[var(--brand-rose)] focus:ring-4 focus:ring-[var(--brand-rose-soft)]'
                              : 'border-[var(--brand-border)] focus:border-[var(--brand-primary)] focus:ring-4 focus:ring-[var(--brand-primary)]/15'
                          }`}
                        />
                        {errors.storeName && (
                          <p className="text-xs text-[var(--brand-rose)] mt-1.5 font-bold m-0">
                            {errors.storeName.message}
                          </p>
                        )}
                      </div>

                      {storeTypeValue !== 'restaurant' && (
                        <div>
                          <label className="block text-[13px] font-bold text-[var(--brand-dark)] mb-1.5">
                            فئة المتجر <span className="text-[var(--brand-rose)]">*</span>
                          </label>
                          <select
                            {...register('category')}
                            disabled={isLoadingTaxonomy}
                            className={`${inputBaseClass} ${
                              errors.category
                                ? 'border-[var(--brand-rose)] focus:ring-4 focus:ring-[var(--brand-rose-soft)]'
                                : 'border-[var(--brand-border)] focus:border-[var(--brand-primary)] focus:ring-4 focus:ring-[var(--brand-primary)]/15'
                            }`}
                          >
                            <option value="">
                              {isLoadingTaxonomy ? 'جارٍ تحميل التصنيفات...' : '-- اختر الفئة --'}
                            </option>
                            {categories.map((cat) => (
                              <option key={cat._id} value={cat._id}>
                                {cat.title}
                              </option>
                            ))}
                          </select>
                          {errors.category && (
                            <p className="text-xs text-[var(--brand-rose)] mt-1.5 font-bold m-0">
                              {errors.category.message}
                            </p>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Store Activity & Delivery Type */}
                    <section className="p-4 sm:p-5 rounded-2xl border border-[#EBE7F6] bg-[#FAF9FE] space-y-3.5">
                      <div>
                        <label className="block text-[13px] font-bold text-[var(--brand-dark)] mb-1">
                          نوع النشاط التجاري <span className="text-[var(--brand-rose)]">*</span>
                        </label>
                        <p className="text-xs text-[var(--brand-muted)] m-0">
                          اختر طبيعة النشاط لتفعيل آلية التوصيل وساعات العمل المناسبة.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <button
                          type="button"
                          onClick={() => setValue('storeType', 'general', { shouldValidate: true })}
                          className={`p-3.5 rounded-xl border text-right transition-all cursor-pointer flex items-start gap-3 ${
                            storeTypeValue !== 'restaurant'
                              ? 'bg-white border-[var(--brand-primary)] ring-2 ring-[var(--brand-primary)]/20'
                              : 'bg-white/70 border-[var(--brand-border)] hover:border-[var(--brand-primary)]/50'
                          }`}
                        >
                          <span className="w-9 h-9 rounded-lg bg-[var(--brand-primary-soft)] text-[var(--brand-primary-hover)] flex items-center justify-center shrink-0">
                            <IconStore size={18} aria-hidden="true" />
                          </span>
                          <div>
                            <strong className="block text-[13px] font-extrabold text-[var(--brand-dark)]">
                              متجر عام
                            </strong>
                            <span className="block text-[11px] text-[var(--brand-muted)] mt-0.5">
                              منتجات، ملابس، إلكترونيات أو مستلزمات عبر المستودع المركزي
                            </span>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setValue('storeType', 'restaurant', { shouldValidate: true });
                            setValue('category', '', { shouldValidate: false });
                            clearErrors('category');
                          }}
                          className={`p-3.5 rounded-xl border text-right transition-all cursor-pointer flex items-start gap-3 ${
                            storeTypeValue === 'restaurant'
                              ? 'bg-amber-50/70 border-amber-500 ring-2 ring-amber-500/20'
                              : 'bg-white/70 border-[var(--brand-border)] hover:border-amber-400'
                          }`}
                        >
                          <span className="w-9 h-9 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                            <UtensilsCrossed className="w-[18px] h-[18px]" aria-hidden="true" />
                          </span>
                          <div>
                            <strong className="block text-[13px] font-extrabold text-[var(--brand-dark)]">
                              مطعم / وجبات سريعة
                            </strong>
                            <span className="block text-[11px] text-[var(--brand-muted)] mt-0.5">
                              توصيل مباشر من المطعم إلى الزبون مع ساعات عمل يومية
                            </span>
                          </div>
                        </button>
                      </div>

                      {storeTypeValue === 'restaurant' && (
                        <div className="pt-2 border-t border-[#E6E1F4] space-y-3">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-amber-800">
                            <Clock className="w-4 h-4" aria-hidden="true" />
                            <span>ساعات عمل المطعم اليومية (توقيت غزة)</span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-xs font-bold text-[var(--brand-dark)] mb-1">
                                وقت الفتح <span className="text-[var(--brand-rose)]">*</span>
                              </label>
                              <input
                                type="time"
                                dir="ltr"
                                {...register('openingTime')}
                                className={`${inputBaseClass} ${
                                  errors.openingTime
                                    ? 'border-[var(--brand-rose)] focus:ring-4 focus:ring-[var(--brand-rose-soft)]'
                                    : 'border-[var(--brand-border)] focus:border-[var(--brand-primary)]'
                                }`}
                              />
                              {errors.openingTime && (
                                <p className="text-xs text-[var(--brand-rose)] mt-1 font-bold m-0">
                                  {errors.openingTime.message}
                                </p>
                              )}
                            </div>
                            <div>
                              <label className="block text-xs font-bold text-[var(--brand-dark)] mb-1">
                                وقت الإغلاق <span className="text-[var(--brand-rose)]">*</span>
                              </label>
                              <input
                                type="time"
                                dir="ltr"
                                {...register('closingTime')}
                                className={`${inputBaseClass} ${
                                  errors.closingTime
                                    ? 'border-[var(--brand-rose)] focus:ring-4 focus:ring-[var(--brand-rose-soft)]'
                                    : 'border-[var(--brand-border)] focus:border-[var(--brand-primary)]'
                                }`}
                              />
                              {errors.closingTime && (
                                <p className="text-xs text-[var(--brand-rose)] mt-1 font-bold m-0">
                                  {errors.closingTime.message}
                                </p>
                              )}
                            </div>
                          </div>
                        </div>
                      )}
                    </section>

                    {/* Map & Address Picker Frame */}
                    <section
                      className="p-4 sm:p-5 rounded-2xl border border-[#EBE7F6] bg-[#FAF9FE] space-y-4"
                      aria-labelledby="merchant-pickup-title"
                    >
                      <div className="flex items-start gap-2.5">
                        <span className="w-8 h-8 rounded-lg bg-white border border-[#E6E1F4] text-[var(--brand-primary-hover)] flex items-center justify-center shrink-0">
                          <IconMapPin size={16} aria-hidden="true" />
                        </span>
                        <div>
                          <h3
                            id="merchant-pickup-title"
                            className="font-alexandria text-sm sm:text-base font-bold text-[var(--brand-dark)] m-0"
                          >
                            نقطة استلام الطرود
                          </h3>
                          <p className="text-xs text-[var(--brand-muted)] m-0 mt-0.5">
                            ثبّت موقع متجرك على الخريطة ليسهل على المندوب الوصول لاستلام الطلبات.
                          </p>
                        </div>
                      </div>

                      <StoreMapPicker
                        initialLat={selectedLat}
                        initialLng={selectedLng}
                        allowedHubIds={allowedHubIds}
                        regions={regions}
                        onLocationSelect={(payload) => {
                          if (payload) {
                            setLocation(
                              payload.lat,
                              payload.lng,
                              payload.suggestedCityId,
                              payload.suggestedGovernorateId
                            );
                          } else {
                            setLocation(undefined, undefined);
                          }
                        }}
                        error={errors.lat?.message || errors.lng?.message}
                      />

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div>
                          <label className="block text-[13px] font-bold text-[var(--brand-dark)] mb-1.5">
                            المحافظة <span className="text-[var(--brand-rose)]">*</span>
                          </label>
                          <select
                            {...register('governorate')}
                            onChange={(event) => {
                              const selectedRegion = hubGovernorates.find(
                                (region) => region.id === event.target.value
                              );
                              setValue('governorate', event.target.value, { shouldValidate: true });
                              if (selectedRegion?.cities[0]) {
                                setValue('city', selectedRegion.cities[0].id, { shouldValidate: true });
                              }
                            }}
                            className={`${inputBaseClass} bg-white border-[var(--brand-border)] focus:border-[var(--brand-primary)] font-bold`}
                          >
                            {hubGovernorates.length > 0 ? (
                              hubGovernorates.map((gov) => (
                                <option key={gov.id} value={gov.id}>
                                  {gov.name}
                                </option>
                              ))
                            ) : (
                              <option value="">لا توجد محافظات متاحة حالياً</option>
                            )}
                          </select>
                          {errors.governorate && (
                            <p className="text-xs text-[var(--brand-rose)] mt-1 font-bold m-0">
                              {errors.governorate.message}
                            </p>
                          )}
                        </div>

                        <div>
                          <label className="block text-[13px] font-bold text-[var(--brand-dark)] mb-1.5">
                            المدينة أو المخيم <span className="text-[var(--brand-rose)]">*</span>
                          </label>
                          <select
                            {...register('city')}
                            className={`${inputBaseClass} bg-white ${
                              errors.city
                                ? 'border-[var(--brand-rose)]'
                                : 'border-[var(--brand-border)] focus:border-[var(--brand-primary)]'
                            }`}
                          >
                            {currentCities.length > 0 ? (
                              currentCities.map((city) => (
                                <option key={city.id} value={city.id}>
                                  {city.name}
                                </option>
                              ))
                            ) : (
                              <option value="">لا توجد مدن متاحة حالياً</option>
                            )}
                          </select>
                          {errors.city && (
                            <p className="text-xs text-[var(--brand-rose)] mt-1 font-bold m-0">
                              {errors.city.message}
                            </p>
                          )}
                        </div>
                      </div>

                      <div>
                        <label className="block text-[13px] font-bold text-[var(--brand-dark)] mb-1.5">
                          العنوان التفصيلي <span className="text-[var(--brand-rose)]">*</span>
                        </label>
                        <input
                          type="text"
                          placeholder="الشارع الرئيسي، بجوار معلم بارز"
                          {...register('storeAddress')}
                          className={`${inputBaseClass} bg-white ${
                            errors.storeAddress
                              ? 'border-[var(--brand-rose)] focus:ring-4 focus:ring-[var(--brand-rose-soft)]'
                              : 'border-[var(--brand-border)] focus:border-[var(--brand-primary)] focus:ring-4 focus:ring-[var(--brand-primary)]/15'
                          }`}
                        />
                        {errors.storeAddress && (
                          <p className="text-xs text-[var(--brand-rose)] mt-1 font-bold m-0">
                            {errors.storeAddress.message}
                          </p>
                        )}
                      </div>
                    </section>

                    <Button
                      type="button"
                      variant="glow"
                      size="lg"
                      onClick={async () => {
                        const valid = await trigger([
                          'storeName',
                          'storeType',
                          'openingTime',
                          'closingTime',
                          ...(storeTypeValue !== 'restaurant' ? (['category'] as const) : []),
                          'governorate',
                          'city',
                          'storeAddress',
                          'lat',
                          'lng',
                        ]);
                        if (valid) setStep(2);
                      }}
                      className="w-full"
                    >
                      <span>المتابعة إلى بيانات الحساب</span>
                      <IconChevronLeft size={16} aria-hidden="true" />
                    </Button>
                  </div>

                  {/* STEP 2: Owner & Account */}
                  <div className={step === 2 ? 'space-y-4' : 'hidden'}>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-[13px] font-bold text-[var(--brand-dark)] mb-1.5">
                          اسم صاحب المتجر <span className="text-[var(--brand-rose)]">*</span>
                        </label>
                        <input
                          type="text"
                          placeholder="الاسم الثلاثي"
                          {...register('name')}
                          className={`${inputBaseClass} ${
                            errors.name
                              ? 'border-[var(--brand-rose)] focus:ring-4 focus:ring-[var(--brand-rose-soft)]'
                              : 'border-[var(--brand-border)] focus:border-[var(--brand-primary)] focus:ring-4 focus:ring-[var(--brand-primary)]/15'
                          }`}
                        />
                        {errors.name && (
                          <p className="text-xs text-[var(--brand-rose)] mt-1 font-bold m-0">
                            {errors.name.message}
                          </p>
                        )}
                      </div>

                      <div>
                        <label className="block text-[13px] font-bold text-[var(--brand-dark)] mb-1.5">
                          رقم الجوال للتواصل <span className="text-[var(--brand-rose)]">*</span>
                        </label>
                        <input
                          type="tel"
                          dir="ltr"
                          placeholder="059XXXXXXXX"
                          {...register('phone')}
                          className={`${inputBaseClass} font-mono ${
                            errors.phone
                              ? 'border-[var(--brand-rose)] focus:ring-4 focus:ring-[var(--brand-rose-soft)]'
                              : 'border-[var(--brand-border)] focus:border-[var(--brand-primary)] focus:ring-4 focus:ring-[var(--brand-primary)]/15'
                          }`}
                        />
                        {errors.phone && (
                          <p className="text-xs text-[var(--brand-rose)] mt-1 font-bold m-0">
                            {errors.phone.message}
                          </p>
                        )}
                      </div>
                    </div>


                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-[13px] font-bold text-[var(--brand-dark)] mb-1.5">
                          كلمة المرور <span className="text-[var(--brand-rose)]">*</span>
                        </label>
                        <div className="relative">
                          <input
                            type={showPassword ? 'text' : 'password'}
                            dir="ltr"
                            placeholder="8 خانات على الأقل"
                            {...register('password')}
                            className={`${inputBaseClass} ps-11 ${
                              errors.password
                                ? 'border-[var(--brand-rose)] focus:ring-4 focus:ring-[var(--brand-rose-soft)]'
                                : 'border-[var(--brand-border)] focus:border-[var(--brand-primary)] focus:ring-4 focus:ring-[var(--brand-primary)]/15'
                            }`}
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
                            aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                            className="absolute inset-y-0 start-0.5 w-10 flex items-center justify-center bg-transparent border-0 text-[var(--brand-muted)] hover:text-[var(--brand-primary-hover)] cursor-pointer transition-colors"
                          >
                            {showPassword ? (
                              <IconEyeOff size={18} aria-hidden="true" />
                            ) : (
                              <IconEye size={18} aria-hidden="true" />
                            )}
                          </button>
                        </div>
                        {errors.password && (
                          <p className="text-xs text-[var(--brand-rose)] mt-1 font-bold m-0">
                            {errors.password.message}
                          </p>
                        )}
                      </div>

                      <div>
                        <label className="block text-[13px] font-bold text-[var(--brand-dark)] mb-1.5">
                          تأكيد كلمة المرور <span className="text-[var(--brand-rose)]">*</span>
                        </label>
                        <div className="relative">
                          <input
                            type={showConfirmPassword ? 'text' : 'password'}
                            dir="ltr"
                            placeholder="أعد كتابتها"
                            {...register('confirmPassword')}
                            className={`${inputBaseClass} ps-11 ${
                              errors.confirmPassword
                                ? 'border-[var(--brand-rose)] focus:ring-4 focus:ring-[var(--brand-rose-soft)]'
                                : 'border-[var(--brand-border)] focus:border-[var(--brand-primary)] focus:ring-4 focus:ring-[var(--brand-primary)]/15'
                            }`}
                          />
                          <button
                            type="button"
                            onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                            aria-label={
                              showConfirmPassword ? 'إخفاء تأكيد كلمة المرور' : 'إظهار تأكيد كلمة المرور'
                            }
                            className="absolute inset-y-0 start-0.5 w-10 flex items-center justify-center bg-transparent border-0 text-[var(--brand-muted)] hover:text-[var(--brand-primary-hover)] cursor-pointer transition-colors"
                          >
                            {showConfirmPassword ? (
                              <IconEyeOff size={18} aria-hidden="true" />
                            ) : (
                              <IconEye size={18} aria-hidden="true" />
                            )}
                          </button>
                        </div>
                        {errors.confirmPassword && (
                          <p className="text-xs text-[var(--brand-rose)] mt-1 font-bold m-0">
                            {errors.confirmPassword.message}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="lg"
                        onClick={() => setStep(1)}
                        className="sm:w-40"
                      >
                        السابق
                      </Button>
                      <Button
                        type="button"
                        variant="glow"
                        size="lg"
                        onClick={async () => {
                          const valid = await trigger([
                            'name',
                            'phone',
                            'password',
                            'confirmPassword',
                          ]);
                          if (valid) setStep(3);
                        }}
                        className="flex-1"
                      >
                        <span>مراجعة طلب الانضمام</span>
                        <IconChevronLeft size={16} aria-hidden="true" />
                      </Button>
                    </div>
                  </div>

                  {/* STEP 3: Review & Submit */}
                  <div className={step === 3 ? 'space-y-5' : 'hidden'}>
                    {(hasStep1Error || hasStep2Error) && (
                      <div
                        role="alert"
                        className="p-4 rounded-xl bg-[var(--brand-rose-soft)] border border-[var(--brand-rose-border)] text-[var(--brand-rose)] text-xs sm:text-[13px] space-y-2.5 font-bold"
                      >
                        <div className="flex items-center gap-2">
                          <IconAlertTriangle size={16} className="shrink-0" aria-hidden="true" />
                          <span>توجد بيانات ناقصة أو غير صالحة، يرجى مراجعتها قبل الإرسال:</span>
                        </div>
                        <ul className="m-0 pr-5 space-y-1 text-[11px] font-medium">
                          {[
                            errors.storeName?.message,
                            errors.storeType?.message,
                            errors.openingTime?.message,
                            errors.closingTime?.message,
                            errors.category?.message,
                            errors.governorate?.message,
                            errors.city?.message,
                            errors.storeAddress?.message,
                            errors.lat?.message,
                            errors.lng?.message,
                            errors.name?.message,
                            errors.phone?.message,
                            errors.password?.message,
                            errors.confirmPassword?.message,
                          ]
                            .filter(Boolean)
                            .map((msg, i) => (
                              <li key={i}>{msg}</li>
                            ))}
                        </ul>
                        <div className="flex flex-wrap gap-2">
                          {hasStep1Error && (
                            <Button type="button" variant="outline" size="sm" onClick={() => setStep(1)}>
                              تصحيح بيانات المتجر
                            </Button>
                          )}
                          {hasStep2Error && (
                            <Button type="button" variant="outline" size="sm" onClick={() => setStep(2)}>
                              تصحيح بيانات الحساب
                            </Button>
                          )}
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {/* Store Review Box */}
                      <section className="p-4 rounded-2xl border border-[#EBE7F6] bg-[#FAF9FE] space-y-3">
                        <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E6E1F4]">
                          <h3 className="font-alexandria text-sm font-bold text-[var(--brand-dark)] m-0 inline-flex items-center gap-1.5">
                            <IconStore size={15} className="text-[var(--brand-primary)]" aria-hidden="true" />
                            <span>بيانات المتجر</span>
                          </h3>
                          <button
                            type="button"
                            onClick={() => setStep(1)}
                            className="text-xs font-bold text-[var(--brand-primary-hover)] hover:underline cursor-pointer bg-transparent border-0 p-0"
                          >
                            تعديل
                          </button>
                        </div>

                        <dl className="space-y-2 text-xs m-0">
                          <div>
                            <dt className="text-[var(--brand-muted)]">اسم المتجر</dt>
                            <dd className="m-0 font-bold text-[var(--brand-dark)] mt-0.5">
                              {storeNameValue || 'غير مدخل'}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[var(--brand-muted)]">نوع النشاط</dt>
                            <dd className="m-0 font-bold text-[var(--brand-dark)] mt-0.5">
                              {storeTypeValue === 'restaurant' ? 'مطعم / وجبات سريعة' : 'متجر عام'}
                              {storeTypeValue === 'restaurant' &&
                              formatWorkingHoursRange(openingTimeValue, closingTimeValue)
                                ? ` (${formatWorkingHoursRange(openingTimeValue, closingTimeValue)})`
                                : ''}
                            </dd>
                          </div>
                          {storeTypeValue !== 'restaurant' && (
                            <div>
                              <dt className="text-[var(--brand-muted)]">التصنيف</dt>
                              <dd className="m-0 font-bold text-[var(--brand-dark)] mt-0.5">
                                {categoryLabel}
                              </dd>
                            </div>
                          )}
                          <div>
                            <dt className="text-[var(--brand-muted)]">العنوان</dt>
                            <dd className="m-0 font-bold text-[var(--brand-dark)] mt-0.5">
                              {governorateLabel} · {cityLabel}
                              {storeAddressValue ? ` — ${storeAddressValue}` : ''}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[var(--brand-muted)]">إحداثيات الاستلام</dt>
                            <dd className="m-0 font-mono font-bold text-[var(--brand-dark)] mt-0.5" dir="ltr">
                              {selectedLat && selectedLng
                                ? `${selectedLat.toFixed(4)}, ${selectedLng.toFixed(4)}`
                                : 'غير محددة'}
                            </dd>
                          </div>
                        </dl>
                      </section>

                      {/* Owner Review Box */}
                      <section className="p-4 rounded-2xl border border-[#EBE7F6] bg-[#FAF9FE] space-y-3">
                        <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E6E1F4]">
                          <h3 className="font-alexandria text-sm font-bold text-[var(--brand-dark)] m-0 inline-flex items-center gap-1.5">
                            <IconUser size={15} className="text-[var(--brand-primary)]" aria-hidden="true" />
                            <span>بيانات الحساب</span>
                          </h3>
                          <button
                            type="button"
                            onClick={() => setStep(2)}
                            className="text-xs font-bold text-[var(--brand-primary-hover)] hover:underline cursor-pointer bg-transparent border-0 p-0"
                          >
                            تعديل
                          </button>
                        </div>

                        <dl className="space-y-2 text-xs m-0">
                          <div>
                            <dt className="text-[var(--brand-muted)]">اسم التاجر</dt>
                            <dd className="m-0 font-bold text-[var(--brand-dark)] mt-0.5">
                              {ownerNameValue || 'غير مدخل'}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[var(--brand-muted)]">جوال التواصل</dt>
                            <dd className="m-0 font-mono font-bold text-[var(--brand-dark)] mt-0.5">
                              <bdi dir="ltr">{ownerPhoneValue || 'غير مدخل'}</bdi>
                            </dd>
                          </div>
                        </dl>
                      </section>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                      <Button
                        type="button"
                        variant="outline"
                        size="lg"
                        onClick={() => setStep(2)}
                        className="sm:w-40"
                      >
                        السابق
                      </Button>
                      <Button
                        type="submit"
                        variant="glow"
                        size="lg"
                        isLoading={isSubmitting}
                        className="flex-1"
                      >
                        <span>تقديم طلب الانضمام لشبكة {SITE_BRAND.name}</span>
                        <IconChevronLeft size={16} aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                </form>
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}

'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useMerchantJoin } from '@/features/auth/hooks/useMerchantJoin';
import { useStoreTaxonomy } from '@/features/store/hooks/useStoreTaxonomy';
import StoreMapPicker from '@/features/store/components/StoreMapPicker';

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
    watch,
    selectedLat,
    selectedLng,
    selectedGovernorate,
    setLocation,
  } = useMerchantJoin();

  const {
    categories,
    allGovernorates,
    hubGovernorates,
    getCitiesForGovernorate,
    isLoading: isLoadingTaxonomy,
  } = useStoreTaxonomy();

  const [step, setStep] = useState<1 | 2 | 3>(1);

  const allowedHubIds = hubGovernorates.length > 0
    ? hubGovernorates.map((g) => g.code)
    : ['central'];

  const currentCities = getCitiesForGovernorate(selectedGovernorate || 'central');

  const storeNameValue = watch('storeName');
  const categoryIdValue = watch('category');
  const governorateValue = watch('governorate');
  const cityIdValue = watch('city');
  const storeAddressValue = watch('storeAddress');
  const ownerNameValue = watch('name');
  const ownerPhoneValue = watch('phone');
  const ownerEmailValue = watch('email');

  const categoryLabel =
    categories.find((c) => c._id === categoryIdValue)?.title || 'غير محددة';
  const governorateLabel =
    allGovernorates.find((g) => g.code === governorateValue)?.name || 'المحافظة الوسطى';
  const cityLabel =
    currentCities.find((c) => c.id === cityIdValue)?.name || cityIdValue || 'غير محدد';

  const hasStep1Error = Boolean(
    errors.storeName ||
      errors.category ||
      errors.lat ||
      errors.lng ||
      errors.governorate ||
      errors.city ||
      errors.storeAddress
  );
  const hasStep2Error = Boolean(
    errors.name || errors.phone || errors.email || errors.password || errors.confirmPassword
  );

  return (
    <div className="min-h-screen bg-brand-bg text-brand-dark font-almarai">
      <main className="max-w-[68rem] mx-auto px-4 pt-6 sm:pt-10 lg:pt-[clamp(40px,7vh,76px)] pb-24 text-right">
        <div className="grid grid-cols-1 md:grid-cols-[minmax(0,4fr)_minmax(0,7fr)] gap-6 md:gap-10 items-start">
          {/* Masthead Column (Demo MERCHANT-JOIN-01) */}
          <header className="space-y-5 md:sticky md:top-8">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-[8px] bg-brand-surface border border-brand-border text-xs sm:text-sm font-bold text-brand-muted hover:text-brand-primary hover:border-brand-primary transition-colors no-underline"
            >
              <span>العودة للرئيسية</span>
            </Link>

            <Link href="/" className="block w-fit" aria-label="سَدِيم، الرئيسية">
              <img
                src="/images/logo/beside-light.png"
                alt="سَدِيم"
                className="h-12 w-auto object-contain"
              />
            </Link>

            <div className="hidden md:block max-w-[18rem]">
              <p className="text-base text-brand-dark leading-relaxed m-0">
                انضم لمتاجر سَدِيم <strong className="font-extrabold">في المحافظة الوسطى</strong>
              </p>
              <dl className="mt-5 pt-4 border-t border-brand-border space-y-3 text-sm">
                <div>
                  <dt className="font-bold text-brand-dark">من وين بنستلم الطرود؟</dt>
                  <dd className="m-0 mt-1 text-brand-muted leading-relaxed">
                    من نقطة الاستلام اللي بتثبّتها عبر الـ GPS عند مدخل متجرك.
                  </dd>
                </div>
                <div>
                  <dt className="font-bold text-brand-dark">متى بتقدر تدخل حساب التاجر؟</dt>
                  <dd className="m-0 mt-1 text-brand-muted leading-relaxed">
                    بعد مراجعة طلبك واعتماد المتجر من الإدارة والتحقق الميداني.
                  </dd>
                </div>
              </dl>
            </div>
          </header>

          {/* Wizard Card */}
          <section
            className="bg-brand-surface border border-brand-border rounded-[16px] p-5 sm:p-8 shadow-card"
            aria-labelledby="merchant-join-title"
          >
            {submitted ? (
              <div className="space-y-5 py-4">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-brand-trust-soft border border-brand-trust-border flex items-center justify-center text-brand-trust shrink-0">
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  </div>
                  <div>
                    <h1 id="merchant-join-title" className="font-alexandria text-lg sm:text-xl font-bold text-brand-dark m-0">
                      تم استلام طلب الانضمام بنجاح
                    </h1>
                    <p className="text-xs sm:text-sm text-brand-muted m-0 mt-0.5">
                      حسابك مسجل حالياً بحالة قيد المراجعة والاعتماد.
                    </p>
                  </div>
                </div>

                <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2.5 p-4 rounded-[12px] bg-brand-primary-soft border border-brand-primary-border text-sm m-0">
                  <dt className="font-bold text-brand-dark">المتجر</dt>
                  <dd className="m-0 text-brand-dark break-words">{registeredStoreName || 'متجرك'}</dd>
                  <dt className="font-bold text-brand-dark">حالة الطلب</dt>
                  <dd className="m-0 text-brand-primary-hover font-bold">قيد مراجعة الإدارة</dd>
                  <dt className="font-bold text-brand-dark">جوال التواصل</dt>
                  <dd className="m-0 font-mono text-brand-dark">
                    <bdi dir="ltr">{registeredPhone}</bdi>
                  </dd>
                </dl>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Link
                    href="/auth/login"
                    className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-[8px] bg-brand-primary hover:bg-brand-primary-hover text-white text-sm font-bold no-underline transition-colors"
                  >
                    تسجيل الدخول لحساب التاجر
                  </Link>
                  <Link
                    href="/"
                    className="inline-flex items-center justify-center min-h-[44px] px-4 rounded-[8px] border border-brand-border bg-brand-surface hover:bg-brand-bg text-brand-dark text-sm font-bold no-underline transition-colors"
                  >
                    العودة للرئيسية
                  </Link>
                </div>
              </div>
            ) : (
              <div>
                {/* 3-Step Indicator */}
                <ol
                  className="grid grid-cols-3 gap-1.5 sm:gap-2 p-0 m-0 mb-5 list-none text-[13px]"
                  aria-label="مراحل طلب الانضمام"
                >
                  {(
                    [
                      { num: 1, arNum: '١', label: 'بيانات المتجر', hasErr: hasStep1Error },
                      { num: 2, arNum: '٢', label: 'بيانات الحساب', hasErr: hasStep2Error },
                      { num: 3, arNum: '٣', label: 'مراجعة الطلب', hasErr: false },
                    ] as const
                  ).map((item) => {
                    const isCurrent = step === item.num;
                    const isComplete = step > item.num && !item.hasErr;
                    return (
                      <li key={item.num}>
                        <button
                          type="button"
                          onClick={() => setStep(item.num)}
                          aria-current={isCurrent ? 'step' : undefined}
                          className={`w-full flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 min-h-[60px] sm:min-h-[44px] px-1.5 py-1.5 rounded-[10px] border text-center leading-tight cursor-pointer transition-colors ${
                            item.hasErr
                              ? 'border-brand-rose bg-brand-rose-soft text-brand-rose font-bold'
                              : isCurrent
                              ? 'border-brand-primary-hover bg-brand-primary-soft text-brand-primary-hover font-bold'
                              : isComplete
                              ? 'border-brand-border bg-brand-surface text-brand-primary-hover font-bold'
                              : 'border-brand-border bg-brand-surface text-brand-muted'
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className={`grid place-items-center w-[22px] h-[22px] rounded-full text-xs font-bold shrink-0 ${
                              item.hasErr
                                ? 'bg-brand-rose text-white'
                                : isCurrent
                                ? 'bg-brand-primary-hover text-white'
                                : isComplete
                                ? 'bg-brand-primary-soft text-brand-primary-hover'
                                : 'bg-brand-bg text-inherit'
                            }`}
                          >
                            {isComplete ? '✓' : item.arNum}
                          </span>
                          <span>{item.label}</span>
                        </button>
                      </li>
                    );
                  })}
                </ol>

                <header className="mb-5">
                  <h1 id="merchant-join-title" className="font-alexandria text-xl sm:text-2xl font-bold text-brand-dark m-0">
                    انضم كتاجر
                  </h1>
                  <p className="text-xs sm:text-sm text-brand-muted m-0 mt-1">
                    {step === 1
                      ? 'أدخل اسم المتجر، التصنيف، وحدد نقطة استلام الطرود عبر الخريطة.'
                      : step === 2
                      ? 'أدخل بيانات صاحب المتجر وبيانات الدخول الخاصة بلوحة التحكم.'
                      : 'راجع تفاصيل المتجر والحساب قبل تقديم طلب الانضمام.'}
                  </p>
                </header>

                <form onSubmit={handleSubmit} className="space-y-4">
                  {errors.root && (
                    <div className="p-3.5 rounded-[10px] bg-brand-rose-soft border border-brand-rose-border text-brand-rose text-xs sm:text-sm flex items-center gap-2.5 font-bold">
                      <span className="w-5 h-5 rounded-full bg-brand-rose text-white flex items-center justify-center text-[11px] shrink-0">
                        !
                      </span>
                      <span>{errors.root.message}</span>
                    </div>
                  )}

                  {/* Step 1: Store & Location */}
                  <div className={step === 1 ? 'space-y-4' : 'hidden'}>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label className="block text-xs sm:text-sm font-bold text-brand-dark mb-1.5">
                          اسم المتجر <span className="text-brand-primary">*</span>
                        </label>
                        <input
                          type="text"
                          placeholder="مثال: خيوط سَدِيم للأزياء"
                          {...register('storeName')}
                          className={`w-full min-h-[48px] px-3 rounded-[12px] border bg-brand-bg/55 text-sm text-brand-dark outline-none transition-colors ${
                            errors.storeName
                              ? 'border-brand-rose focus:border-brand-rose'
                              : 'border-brand-border focus:border-brand-primary-hover'
                          }`}
                        />
                        {errors.storeName && (
                          <p className="text-xs text-brand-rose mt-1 font-bold m-0">{errors.storeName.message}</p>
                        )}
                      </div>

                      <div>
                        <label className="block text-xs sm:text-sm font-bold text-brand-dark mb-1.5">
                          فئة المتجر <span className="text-brand-primary">*</span>
                        </label>
                        <select
                          {...register('category')}
                          disabled={isLoadingTaxonomy}
                          className={`w-full min-h-[48px] px-3 rounded-[12px] border bg-brand-bg/55 text-sm text-brand-dark outline-none transition-colors ${
                            errors.category
                              ? 'border-brand-rose focus:border-brand-rose'
                              : 'border-brand-border focus:border-brand-primary-hover'
                          }`}
                        >
                          <option value="">
                            {isLoadingTaxonomy ? 'جاري تحميل التصنيفات...' : '-- اختر الفئة --'}
                          </option>
                          {categories.map((cat) => (
                            <option key={cat._id} value={cat._id}>
                              {cat.title}
                            </option>
                          ))}
                        </select>
                        {errors.category && (
                          <p className="text-xs text-brand-rose mt-1 font-bold m-0">{errors.category.message}</p>
                        )}
                      </div>
                    </div>

                    {/* Location & Pickup Block */}
                    <section className="p-3 sm:p-4 rounded-[14px] border border-brand-border space-y-3" aria-labelledby="merchant-pickup-title">
                      <div>
                        <h2 id="merchant-pickup-title" className="text-base font-bold text-brand-dark m-0">
                          نقطة استلام الطرود
                        </h2>
                        <p className="text-xs text-brand-muted m-0 mt-0.5">
                          حدّد مدخل المتجر حتى يعرف المندوب من وين يستلم الطرود.
                        </p>
                      </div>

                      <StoreMapPicker
                        initialLat={selectedLat}
                        initialLng={selectedLng}
                        allowedHubIds={allowedHubIds}
                        onLocationSelect={(payload) => {
                          if (payload) {
                            setLocation(payload.lat, payload.lng, payload.suggestedCityId, payload.suggestedGovernorateId);
                          } else {
                            setLocation(undefined, undefined);
                          }
                        }}
                        error={errors.lat?.message || errors.lng?.message}
                      />

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs sm:text-sm font-bold text-brand-dark mb-1.5">
                            المحافظة <span className="text-brand-primary">*</span>
                          </label>
                          <select
                            {...register('governorate')}
                            className="w-full min-h-[48px] px-3 rounded-[12px] border border-brand-border bg-brand-bg/55 text-sm text-brand-dark outline-none font-bold"
                          >
                            {allGovernorates.length > 0 ? (
                              allGovernorates.map((gov) => {
                                const isHub = gov.status === 'hub';
                                const isDeliveryOnly = gov.status === 'delivery_only';
                                let labelSuffix = '(قريباً)';
                                if (isHub) labelSuffix = '(مركز معتمد - متاحة حالياً)';
                                else if (isDeliveryOnly) labelSuffix = '(توصيل طلبات فقط حالياً)';

                                return (
                                  <option key={gov.code} value={gov.code} disabled={!isHub}>
                                    {gov.name} {labelSuffix}
                                  </option>
                                );
                              })
                            ) : (
                              <>
                                <option value="central">المحافظة الوسطى (مركز معتمد - متاحة حالياً)</option>
                                <option value="khan_younis" disabled>خان يونس (توصيل طلبات فقط حالياً)</option>
                                <option value="gaza" disabled>مدينة غزة (قريباً)</option>
                                <option value="north" disabled>شمال غزة (قريباً)</option>
                                <option value="rafah" disabled>رفح (قريباً)</option>
                              </>
                            )}
                          </select>
                          {errors.governorate && (
                            <p className="text-xs text-brand-rose mt-1 font-bold m-0">{errors.governorate.message}</p>
                          )}
                        </div>

                        <div>
                          <label className="block text-xs sm:text-sm font-bold text-brand-dark mb-1.5">
                            المدينة أو المخيم <span className="text-brand-primary">*</span>
                          </label>
                          <select
                            {...register('city')}
                            className={`w-full min-h-[48px] px-3 rounded-[12px] border bg-brand-bg/55 text-sm text-brand-dark outline-none ${
                              errors.city ? 'border-brand-rose' : 'border-brand-border focus:border-brand-primary-hover'
                            }`}
                          >
                            {currentCities.length > 0 ? (
                              currentCities.map((city) => (
                                <option key={city.id} value={city.id}>
                                  {city.name}
                                </option>
                              ))
                            ) : (
                              <>
                                <option value="deir_albalah">دير البلح</option>
                                <option value="nuseirat">مخيم النصيرات</option>
                                <option value="zawayda">الزوايدة</option>
                                <option value="maghazi">مخيم المغازي</option>
                                <option value="bureij">مخيم البريج</option>
                              </>
                            )}
                          </select>
                          {errors.city && (
                            <p className="text-xs text-brand-rose mt-1 font-bold m-0">{errors.city.message}</p>
                          )}
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs sm:text-sm font-bold text-brand-dark mb-1.5">
                          العنوان التفصيلي <span className="text-brand-primary">*</span>
                        </label>
                        <input
                          type="text"
                          placeholder="الشارع أو أقرب معلم"
                          {...register('storeAddress')}
                          className={`w-full min-h-[48px] px-3 rounded-[12px] border bg-brand-bg/55 text-sm text-brand-dark outline-none ${
                            errors.storeAddress ? 'border-brand-rose' : 'border-brand-border focus:border-brand-primary-hover'
                          }`}
                        />
                        {errors.storeAddress && (
                          <p className="text-xs text-brand-rose mt-1 font-bold m-0">{errors.storeAddress.message}</p>
                        )}
                      </div>
                    </section>

                    <button
                      type="button"
                      onClick={() => setStep(2)}
                      className="w-full min-h-[48px] rounded-[10px] bg-brand-primary hover:bg-brand-primary-hover text-white text-sm font-bold cursor-pointer border-0 transition-colors"
                    >
                      تابع إلى بيانات الحساب
                    </button>
                  </div>

                  {/* Step 2: Owner & Account */}
                  <div className={step === 2 ? 'space-y-4' : 'hidden'}>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label className="block text-xs sm:text-sm font-bold text-brand-dark mb-1.5">
                          اسم صاحب الحساب <span className="text-brand-primary">*</span>
                        </label>
                        <input
                          type="text"
                          placeholder="الاسم الثلاثي"
                          {...register('name')}
                          className={`w-full min-h-[48px] px-3 rounded-[12px] border bg-brand-bg/55 text-sm text-brand-dark outline-none ${
                            errors.name ? 'border-brand-rose' : 'border-brand-border focus:border-brand-primary-hover'
                          }`}
                        />
                        {errors.name && <p className="text-xs text-brand-rose mt-1 font-bold m-0">{errors.name.message}</p>}
                      </div>

                      <div>
                        <label className="block text-xs sm:text-sm font-bold text-brand-dark mb-1.5">
                          جوال التواصل <span className="text-brand-primary">*</span>
                        </label>
                        <input
                          type="tel"
                          dir="ltr"
                          placeholder="059XXXXXXXX"
                          {...register('phone')}
                          className={`w-full min-h-[48px] px-3 rounded-[12px] border bg-brand-bg/55 text-sm text-brand-dark outline-none font-mono ${
                            errors.phone ? 'border-brand-rose' : 'border-brand-border focus:border-brand-primary-hover'
                          }`}
                        />
                        {errors.phone && <p className="text-xs text-brand-rose mt-1 font-bold m-0">{errors.phone.message}</p>}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs sm:text-sm font-bold text-brand-dark mb-1.5">
                        البريد الإلكتروني <span className="text-brand-primary">*</span>
                      </label>
                      <input
                        type="email"
                        dir="ltr"
                        placeholder="store@example.com"
                        {...register('email')}
                        className={`w-full min-h-[48px] px-3 rounded-[12px] border bg-brand-bg/55 text-sm text-brand-dark outline-none ${
                          errors.email ? 'border-brand-rose' : 'border-brand-border focus:border-brand-primary-hover'
                        }`}
                      />
                      {errors.email && <p className="text-xs text-brand-rose mt-1 font-bold m-0">{errors.email.message}</p>}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label className="block text-xs sm:text-sm font-bold text-brand-dark mb-1.5">
                          كلمة المرور <span className="text-brand-primary">*</span>
                        </label>
                        <div className="relative">
                          <input
                            type={showPassword ? 'text' : 'password'}
                            dir="ltr"
                            placeholder="8 خانات على الأقل"
                            {...register('password')}
                            className={`w-full min-h-[48px] pl-16 pr-3 rounded-[12px] border bg-brand-bg/55 text-sm text-brand-dark outline-none ${
                              errors.password ? 'border-brand-rose' : 'border-brand-border focus:border-brand-primary-hover'
                            }`}
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
                            className="absolute left-2 top-1/2 -translate-y-1/2 min-h-[40px] px-2 text-xs font-bold text-brand-primary-hover hover:underline cursor-pointer bg-transparent border-0"
                            aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                          >
                            {showPassword ? 'إخفاء' : 'إظهار'}
                          </button>
                        </div>
                        <small className="block text-[11px] text-brand-muted mt-1">٨ خانات على الأقل.</small>
                        {errors.password && (
                          <p className="text-xs text-brand-rose mt-1 font-bold m-0">{errors.password.message}</p>
                        )}
                      </div>

                      <div>
                        <label className="block text-xs sm:text-sm font-bold text-brand-dark mb-1.5">
                          تأكيد كلمة المرور <span className="text-brand-primary">*</span>
                        </label>
                        <div className="relative">
                          <input
                            type={showConfirmPassword ? 'text' : 'password'}
                            dir="ltr"
                            placeholder="أعد إدخال كلمة المرور"
                            {...register('confirmPassword')}
                            className={`w-full min-h-[48px] pl-16 pr-3 rounded-[12px] border bg-brand-bg/55 text-sm text-brand-dark outline-none ${
                              errors.confirmPassword ? 'border-brand-rose' : 'border-brand-border focus:border-brand-primary-hover'
                            }`}
                          />
                          <button
                            type="button"
                            onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                            className="absolute left-2 top-1/2 -translate-y-1/2 min-h-[40px] px-2 text-xs font-bold text-brand-primary-hover hover:underline cursor-pointer bg-transparent border-0"
                            aria-label={showConfirmPassword ? 'إخفاء تأكيد كلمة المرور' : 'إظهار تأكيد كلمة المرور'}
                          >
                            {showConfirmPassword ? 'إخفاء' : 'إظهار'}
                          </button>
                        </div>
                        {errors.confirmPassword && (
                          <p className="text-xs text-brand-rose mt-1 font-bold m-0">{errors.confirmPassword.message}</p>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setStep(3)}
                      className="w-full min-h-[48px] rounded-[10px] bg-brand-primary hover:bg-brand-primary-hover text-white text-sm font-bold cursor-pointer border-0 transition-colors"
                    >
                      راجع طلب الانضمام
                    </button>
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="min-h-[44px] bg-transparent border-0 p-0 text-sm font-bold text-brand-primary-hover underline underline-offset-4 cursor-pointer"
                    >
                      الرجوع إلى بيانات المتجر
                    </button>
                  </div>

                  {/* Step 3: Review & Submit */}
                  <div className={step === 3 ? 'space-y-4' : 'hidden'}>
                    {(hasStep1Error || hasStep2Error) && (
                      <div className="p-3.5 rounded-[10px] bg-brand-rose-soft border border-brand-rose-border text-brand-rose text-xs sm:text-sm space-y-2 font-bold">
                        <p className="m-0">توجد بيانات ناقصة أو غير صالحة في الخطوات السابقة، يرجى مراجعتها قبل الإرسال:</p>
                        <div className="flex flex-wrap gap-2">
                          {hasStep1Error && (
                            <button
                              type="button"
                              onClick={() => setStep(1)}
                              className="min-h-[36px] px-3 rounded-[6px] bg-brand-surface border border-brand-rose-border text-brand-rose text-xs font-bold cursor-pointer"
                            >
                              تصحيح بيانات المتجر
                            </button>
                          )}
                          {hasStep2Error && (
                            <button
                              type="button"
                              onClick={() => setStep(2)}
                              className="min-h-[36px] px-3 rounded-[6px] bg-brand-surface border border-brand-rose-border text-brand-rose text-xs font-bold cursor-pointer"
                            >
                              تصحيح بيانات الحساب
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    <section className="pb-3 border-b border-brand-border space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="text-base font-bold text-brand-dark m-0">المتجر ونقطة الاستلام</h2>
                        <button
                          type="button"
                          onClick={() => setStep(1)}
                          className="min-h-[44px] bg-transparent border-0 p-0 text-sm font-bold text-brand-primary-hover underline underline-offset-4 cursor-pointer"
                        >
                          تعديل
                        </button>
                      </div>
                      <dl className="grid grid-cols-[minmax(0,8rem)_minmax(0,1fr)] gap-x-3.5 gap-y-2 text-sm m-0">
                        <dt className="text-brand-muted">اسم المتجر</dt>
                        <dd className="m-0 break-words">{storeNameValue || 'غير مدخل'}</dd>
                        <dt className="text-brand-muted">الفئة</dt>
                        <dd className="m-0 break-words">{categoryLabel}</dd>
                        <dt className="text-brand-muted">عنوان المتجر</dt>
                        <dd className="m-0 break-words">
                          {governorateLabel} · {cityLabel}
                          {storeAddressValue ? ` — ${storeAddressValue}` : ''}
                        </dd>
                        <dt className="text-brand-muted">نقطة الاستلام</dt>
                        <dd className="m-0 font-mono text-xs">
                          {selectedLat && selectedLng
                            ? `${selectedLat.toFixed(4)}, ${selectedLng.toFixed(4)}`
                            : 'غير محددة على الخريطة'}
                        </dd>
                      </dl>
                    </section>

                    <section className="pb-3 border-b border-brand-border space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="text-base font-bold text-brand-dark m-0">صاحب الحساب</h2>
                        <button
                          type="button"
                          onClick={() => setStep(2)}
                          className="min-h-[44px] bg-transparent border-0 p-0 text-sm font-bold text-brand-primary-hover underline underline-offset-4 cursor-pointer"
                        >
                          تعديل
                        </button>
                      </div>
                      <dl className="grid grid-cols-[minmax(0,8rem)_minmax(0,1fr)] gap-x-3.5 gap-y-2 text-sm m-0">
                        <dt className="text-brand-muted">الاسم</dt>
                        <dd className="m-0 break-words">{ownerNameValue || 'غير مدخل'}</dd>
                        <dt className="text-brand-muted">جوال التواصل</dt>
                        <dd className="m-0 font-mono">
                          <bdi dir="ltr">{ownerPhoneValue || 'غير مدخل'}</bdi>
                        </dd>
                        <dt className="text-brand-muted">البريد للدخول</dt>
                        <dd className="m-0 break-words">
                          <bdi dir="ltr">{ownerEmailValue || 'غير مدخل'}</bdi>
                        </dd>
                      </dl>
                    </section>

                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="w-full min-h-[48px] bg-brand-primary hover:bg-brand-primary-hover text-white rounded-[10px] text-sm font-extrabold flex items-center justify-center gap-2 transition-colors cursor-pointer border-0 disabled:opacity-60"
                    >
                      {isSubmitting ? (
                        <span className="flex items-center gap-2">
                          <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                          <span>جاري إرسال طلب الانضمام...</span>
                        </span>
                      ) : (
                        <>
                          <span>تقديم طلب الانضمام لشبكة سَدِيم</span>
                          <span>←</span>
                        </>
                      )}
                    </button>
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

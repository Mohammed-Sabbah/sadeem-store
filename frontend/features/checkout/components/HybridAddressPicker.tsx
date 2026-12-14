'use client';

import React, { useState, useEffect, useRef } from 'react';
import { IconCheck, IconCrosshair } from '@/components/ui/icons';
import {
  getCurrentGpsPosition,
  normalizePhoneDigits,
  type MatchedLocation,
  type Coordinates,
} from '@/shared/lib/geolocation';
import { useRegionCatalog } from '@/features/regions/hooks/useRegionCatalog';

export interface AddressFormData {
  recipientName: string;
  phone: string;
  governorateId: string;
  governorateName: string;
  cityId: string;
  cityName: string;
  detailedAddress: string;
  coordinates?: Coordinates;
  isGpsVerified: boolean;
  tag: string;
}

interface HybridAddressPickerProps {
  initialData?: Partial<AddressFormData>;
  onAddressChange: (data: AddressFormData) => void;
  isSubmitting?: boolean;
}

export function HybridAddressPicker({
  initialData,
  onAddressChange,
  isSubmitting = false,
}: HybridAddressPickerProps) {
  const { regions, isLoading, refetch } = useRegionCatalog();
  const hasRegionCatalog = regions.length > 0;
  const [recipientName, setRecipientName] = useState(initialData?.recipientName || '');
  const [phone, setPhone] = useState(initialData?.phone || '');
  const initialRegion = regions.find((region) =>
    region.id === initialData?.governorateId || region.name === initialData?.governorateName
  ) || regions[0];
  const [governorateId, setGovernorateId] = useState(initialRegion?.id || initialData?.governorateId || '');
  const [cityId, setCityId] = useState(initialData?.cityId || initialRegion?.cities?.[0]?.id || '');
  const [detailedAddress, setDetailedAddress] = useState(initialData?.detailedAddress || '');
  const [tag, setTag] = useState(initialData?.tag || 'المنزل');
  const [coordinates, setCoordinates] = useState<Coordinates | undefined>(initialData?.coordinates);
  const [isGpsVerified, setIsGpsVerified] = useState<boolean>(initialData?.isGpsVerified || false);

  // GPS State
  const [isLocating, setIsLocating] = useState<boolean>(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [matchedInfo, setMatchedInfo] = useState<MatchedLocation | null>(null);

  const onAddressChangeRef = useRef(onAddressChange);
  onAddressChangeRef.current = onAddressChange;

  const currentGov =
    regions.find((region) => region.id === governorateId || region.name === governorateId) ||
    regions[0];
  const currentCity = currentGov?.cities?.find((c) => c.id === cityId) || currentGov?.cities?.[0];

  // Emit initial address state on mount so parent form never sees null
  useEffect(() => {
    if (!currentGov || !currentCity) return;
    onAddressChangeRef.current({
      recipientName,
      phone: normalizePhoneDigits(phone),
      governorateId: currentGov?.id || '',
      governorateName: currentGov.name,
      cityId: currentCity.id,
      cityName: currentCity.name,
      detailedAddress,
      coordinates: coordinates ?? currentCity.center,
      isGpsVerified,
      tag,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep the selects in sync when the region catalog resolves after mount
  useEffect(() => {
    const gov =
      regions.find((region) => region.id === governorateId || region.name === governorateId) ||
      regions[0];
    if (!gov) return;
    if (gov.id !== governorateId) setGovernorateId(gov.id);
    const city = gov.cities?.find((c) => c.id === cityId) || gov.cities?.[0];
    if (city && city.id !== cityId) setCityId(city.id);
  }, [regions, governorateId, cityId]);

  // إشعار الأب بالتغيير
  const notifyChange = (updated: Partial<AddressFormData>) => {
    const finalGovId = updated.governorateId ?? governorateId;
    const finalGov =
      regions.find((region) => region.id === finalGovId || region.name === finalGovId) ||
      regions[0];
    if (!finalGov) return;
    const finalCityId = updated.cityId ?? cityId;
    const finalCity = finalGov.cities?.find((c) => c.id === finalCityId) || finalGov.cities?.[0];
    if (!finalCity) return;
    const nextPhone = updated.phone !== undefined ? updated.phone : phone;

    onAddressChange({
      recipientName: updated.recipientName ?? recipientName,
      phone: normalizePhoneDigits(nextPhone),
      governorateId: finalGovId,
      governorateName: finalGov.name,
      cityId: finalCity.id,
      cityName: finalCity.name,
      detailedAddress: updated.detailedAddress ?? detailedAddress,
      coordinates: updated.coordinates ?? coordinates ?? finalCity.center,
      isGpsVerified: updated.isGpsVerified ?? isGpsVerified,
      tag: updated.tag ?? tag,
    });
  };

  const handleGpsDetect = async () => {
    if (!hasRegionCatalog) {
      setGpsError('تعذر تحميل قائمة المحافظات والمدن. يرجى إعادة المحاولة قبل تحديد الموقع.');
      return;
    }

    setIsLocating(true);
    setGpsError(null);

    try {
      const match = await getCurrentGpsPosition(regions);

      if (!match.governorateId || !match.cityId) {
        throw new Error('تعذر مطابقة موقعك مع المحافظات المتاحة. يرجى الاختيار يدوياً من القوائم.');
      }

      setMatchedInfo(match);
      setGovernorateId(match.governorateId);
      setCityId(match.cityId);
      setCoordinates(match.coordinates);
      setIsGpsVerified(true);

      notifyChange({
        governorateId: match.governorateId,
        cityId: match.cityId,
        coordinates: match.coordinates,
        isGpsVerified: true,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : undefined;
      setGpsError(msg || 'تعذر تحديد الموقع الجغرافي');
      setIsGpsVerified(false);
    } finally {
      setIsLocating(false);
    }
  };

  const clearGps = () => {
    setMatchedInfo(null);
    setIsGpsVerified(false);
    setCoordinates(undefined);
    setGpsError(null);
    notifyChange({ isGpsVerified: false, coordinates: undefined });
  };

  return (
    <div className="flex flex-col gap-4 font-almarai text-right">
      {/* 1. Recipient Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="flex flex-col gap-1">
          <label className="text-xs font-bold text-brand-dark">
            الاسم الكامل للمستلم <span className="text-brand-primary">*</span>
          </label>
          <input
            type="text"
            className="w-full min-h-[44px] px-3 py-2 text-xs sm:text-sm rounded-[var(--radius-field)] border border-[var(--brand-border)] bg-[var(--brand-surface)] text-[var(--brand-dark)] focus:outline-none focus:border-[var(--brand-primary)] transition-colors"
            value={recipientName}
            onChange={(e) => {
              setRecipientName(e.target.value);
              notifyChange({ recipientName: e.target.value });
            }}
            placeholder="الاسم الثلاثي للمستلم"
            required
            disabled={isSubmitting}
          />
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-xs font-bold text-brand-dark">
            رقم جوال للتواصل عند الاستلام <span className="text-brand-primary">*</span>
          </label>
          <input
            type="tel"
            dir="ltr"
            className="w-full min-h-[44px] px-3 py-2 text-xs sm:text-sm rounded-[var(--radius-field)] border border-[var(--brand-border)] bg-[var(--brand-surface)] text-[var(--brand-dark)] focus:outline-none focus:border-[var(--brand-primary)] text-right tabular-nums transition-colors"
            value={phone}
            onChange={(e) => {
              setPhone(e.target.value);
              notifyChange({ phone: e.target.value });
            }}
            placeholder="059xxxxxxx أو 056xxxxxxx"
            required
            disabled={isSubmitting}
          />
        </div>
      </div>

      {/* 2. Hybrid GPS Action Bar */}
      <div className="p-3.5 rounded-xl bg-brand-surface border border-brand-border-subtle flex flex-col gap-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-brand-primary animate-pulse" />
            <span className="text-xs font-extrabold text-brand-dark">
              تحديد العنوان وحساب التوصيل:
            </span>
          </div>

          <button
            type="button"
            onClick={handleGpsDetect}
            disabled={isLocating || isSubmitting || !hasRegionCatalog}
            className="inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[40px] px-3.5 rounded-[var(--radius-btn)] bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-xs font-bold transition-all shadow-[var(--shadow-subtle)] active:scale-95 border-0 cursor-pointer disabled:opacity-60"
          >
            {isLocating ? (
              <>
                <span className="inline-block w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" aria-hidden="true" />
                <span>جاري التقاط الإحداثيات...</span>
              </>
            ) : (
              <>
                <IconCrosshair size={14} />
                <span>تحديد موقعي الحالي (GPS)</span>
              </>
            )}
          </button>
        </div>

        {/* GPS Success Feedback Banner */}
        {isGpsVerified && matchedInfo && (
          <div className="p-2.5 rounded-[var(--radius-sm)] bg-[var(--brand-trust-soft)] border border-[var(--brand-trust-border)] flex items-center justify-between flex-wrap gap-2 text-xs text-[var(--brand-trust)] font-bold">
            <div className="flex items-center gap-1.5 min-w-0">
              <IconCheck size={14} className="shrink-0" />
              <span>
                تم التقاط موقعك بدقة ({matchedInfo.cityName} · دقة الإشارة ~{matchedInfo.accuracyMeters}م)
              </span>
            </div>
            <button
              type="button"
              onClick={clearGps}
              className="text-[11px] text-brand-muted hover:text-brand-dark underline bg-transparent border-0 cursor-pointer p-0"
            >
              تعديل يدوياً
            </button>
          </div>
        )}

        {/* GPS Error Feedback Banner */}
        {gpsError && (
          <div role="alert" className="p-2.5 rounded-[var(--radius-sm)] bg-[var(--brand-rose-soft)] border border-[var(--brand-rose-border)] text-xs font-bold text-[var(--brand-rose)] leading-relaxed">
            {gpsError}
          </div>
        )}

        {/* Dropdowns (Governorate & City) */}
        {hasRegionCatalog ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div className="flex flex-col gap-1">
              <label className="text-[11px] font-bold text-brand-muted">
                المحافظة <span className="text-brand-primary">*</span>
              </label>
              <select
                className="w-full min-h-[44px] px-3 text-xs sm:text-sm rounded-[var(--radius-field)] border border-[var(--brand-border)] bg-[var(--brand-surface)] text-[var(--brand-dark)] focus:outline-none focus:border-[var(--brand-primary)] transition-colors cursor-pointer"
                value={governorateId}
                onChange={(e) => {
                  const newGovId = e.target.value;
                  setGovernorateId(newGovId);
                  const gov = regions.find((region) => region.id === newGovId);
                  const newCity = gov?.cities?.[0];
                  if (!gov || !newCity) return;
                  setCityId(newCity.id);
                  setIsGpsVerified(false);
                  setCoordinates(newCity.center);
                  notifyChange({
                    governorateId: newGovId,
                    cityId: newCity.id,
                    coordinates: newCity.center,
                    isGpsVerified: false,
                  });
                }}
                disabled={isSubmitting}
              >
                {regions.map((gov) => (
                  <option key={gov.id} value={gov.id} className="font-bold">
                    {gov.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-[11px] font-bold text-brand-muted">
                المدينة أو المخيم <span className="text-brand-primary">*</span>
              </label>
              <select
                className="w-full min-h-[44px] px-3 text-xs sm:text-sm rounded-[var(--radius-field)] border border-[var(--brand-border)] bg-[var(--brand-surface)] text-[var(--brand-dark)] focus:outline-none focus:border-[var(--brand-primary)] transition-colors cursor-pointer"
                value={cityId}
                onChange={(e) => {
                  const newCityId = e.target.value;
                  setCityId(newCityId);
                  const cities = currentGov?.cities ?? [];
                  const city = cities.find((c) => c.id === newCityId) || cities[0];
                  if (!city) return;
                  setIsGpsVerified(false);
                  setCoordinates(city.center);
                  notifyChange({
                    cityId: newCityId,
                    coordinates: city.center,
                    isGpsVerified: false,
                  });
                }}
                disabled={isSubmitting}
              >
                {(currentGov?.cities ?? []).map((city) => (
                  <option key={city.id} value={city.id}>
                    {city.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        ) : (
          <div
            role={isLoading ? undefined : 'alert'}
            className="flex flex-col gap-2 p-3 rounded-[var(--radius-sm)] bg-[var(--brand-surface)] border border-[var(--brand-border)] text-xs font-bold text-[var(--brand-muted)] leading-relaxed"
          >
            <span>
              {isLoading
                ? 'جاري تحميل المحافظات والمدن...'
                : 'تعذر تحميل قائمة المحافظات والمدن، لذلك لا يمكن حفظ عنوان جديد حالياً.'}
            </span>
            {!isLoading && (
              <button
                type="button"
                onClick={() => { void refetch(); }}
                disabled={isSubmitting}
                className="self-start inline-flex items-center min-h-[36px] px-3 rounded-[var(--radius-btn)] border border-[var(--brand-border)] bg-[var(--brand-surface)] text-[11px] font-bold text-brand-dark cursor-pointer hover:border-[var(--brand-primary)]/40 transition-colors disabled:opacity-60"
              >
                إعادة المحاولة
              </button>
            )}
          </div>
        )}
      </div>

      {/* 3. Detailed Address Input */}
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between">
          <label className="text-xs font-bold text-brand-dark">
            العنوان بالتفصيل للمندوب <span className="text-brand-primary">*</span>
          </label>
          <span className="text-[10px] text-brand-muted">
            (5 أحرف على الأقل — الشارع، البناية، معلَم بارز)
          </span>
        </div>
        <textarea
          rows={2}
          className="w-full p-3 text-xs sm:text-sm rounded-[var(--radius-field)] border border-[var(--brand-border)] bg-[var(--brand-surface)] text-[var(--brand-dark)] focus:outline-none focus:border-[var(--brand-primary)] transition-colors resize-none leading-relaxed"
          value={detailedAddress}
          onChange={(e) => {
            setDetailedAddress(e.target.value);
            notifyChange({ detailedAddress: e.target.value });
          }}
          placeholder="مثال: دير البلح - شارع السلام، بجوار صيدلية الأمل، عمارة الهدى الطابق الأول"
          required
          minLength={5}
          disabled={isSubmitting}
        />
      </div>

      {/* 4. Tag Selector */}
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-xs font-bold text-brand-muted">حفظ باسم:</span>
        {['المنزل', 'العمل', 'بيت العائلة'].map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => {
              setTag(t);
              notifyChange({ tag: t });
            }}
            className={`min-h-[40px] px-3.5 py-1.5 rounded-[var(--radius-chip)] text-xs font-bold border transition-colors cursor-pointer ${
              tag === t
                ? 'bg-[var(--brand-primary)] text-white border-[var(--brand-primary)]'
                : 'bg-[var(--brand-surface)] text-[var(--brand-muted)] border-[var(--brand-border)] hover:border-[var(--brand-primary)]/40'
            }`}
          >
            {t}
          </button>
        ))}
      </div>
    </div>
  );
}

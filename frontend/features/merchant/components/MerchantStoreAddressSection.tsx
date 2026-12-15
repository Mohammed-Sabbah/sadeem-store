'use client';

import { useMemo, useRef, useState } from 'react';
import { Pencil } from 'lucide-react';
import { Button } from '@/components/ui/button';
import StoreMapPicker from '@/features/store/components/StoreMapPicker';
import { useRegionCatalog } from '@/features/regions/hooks/useRegionCatalog';
import { matchNearestGazaCity } from '@/shared/lib/geolocation';
import type { StoreProfile } from '../types/merchant.types';
import { useUpdateStoreProfileMutation } from '../queries/useMerchantQueries';
import {
  isStoreAddressDirty,
  normalizedStoreAddress,
  storeCityLabel,
  storeRegionLabel,
  suggestedStoreAddress,
  validateAddressAgainstCatalog,
  validateStoreAddress,
} from './merchantStoreDisplay';

const inputClass = 'min-h-[52px] w-full rounded-[8px] border border-brand-border bg-brand-bg px-3 text-[13px] text-brand-dark';
const fieldLabel = 'mb-1.5 block text-xs font-bold text-brand-muted';

export default function MerchantStoreAddressSection({ store, onSaved }: { store: StoreProfile; onSaved: () => void }) {
  const update = useUpdateStoreProfileMutation();
  // Same catalog source as the registration flow (join hook + schema).
  const catalog = useRegionCatalog();
  const current = useMemo(() => normalizedStoreAddress(store.address), [store.address]);

  const [editing, setEditing] = useState(false);
  const [baseline, setBaseline] = useState(current);
  const submitting = useRef(false);
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);
  const [region, setRegion] = useState(current.region);
  const [city, setCity] = useState(current.city);
  const [detailedAddress, setDetailedAddress] = useState(current.detailedAddress);
  const [coordinates, setCoordinates] = useState(current.coordinates);
  const [error, setError] = useState('');

  const regionOptions = catalog.activeRegions.map(item => ({ id: item.id, name: item.name }));
  const catalogCities = catalog.activeRegions.find(item => item.id === region)?.cities || [];
  const cityOptions = catalogCities.map(item => ({ id: item.id, name: item.name }));

  const candidate = {
    region,
    city,
    detailedAddress: detailedAddress.trim(),
    ...(coordinates ? { coordinates } : {}),
    ...(typeof store.address?.isDefault === 'boolean' ? { isDefault: store.address.isDefault } : {}),
  };
  const dirty = isStoreAddressDirty(baseline, candidate);
  const busy = update.isPending;
  const coordinatesChanged = coordinates?.lat !== current.coordinates?.lat || coordinates?.lng !== current.coordinates?.lng;

  function startEdit() {
    setBaseline(current);
    setRegion(current.region);
    setCity(current.city);
    setDetailedAddress(current.detailedAddress);
    setCoordinates(current.coordinates);
    setError('');
    setConfirmingDiscard(false);
    setEditing(true);
  }

  function requestCancel() {
    if (dirty) { setConfirmingDiscard(true); return; }
    setEditing(false);
    setError('');
  }

  function changeRegion(nextRegion: string) {
    setRegion(nextRegion);
    const cities = catalog.activeRegions.find(item => item.id === nextRegion)?.cities || [];
    setCity(cities[0]?.id || '');
    setError('');
  }

  // Only genuine picks trigger this callback in store editing mode.
  function handleLocationSelect(payload: { lat: number; lng: number; suggestedCityId: string; suggestedGovernorateId: string } | null) {
    if (!payload) return;
    setCoordinates({ lat: payload.lat, lng: payload.lng });
    const next = suggestedStoreAddress({ region, city }, payload, catalog.isError || catalog.isLoading ? [] : catalog.activeRegions);
    setRegion(next.region);
    setCity(next.city);
    setError('');
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (submitting.current || !dirty) return;
    if (isStoreAddressDirty(baseline, current)) {
      setError('تغيّر العنوان أثناء التعديل. راجع آخر نسخة قبل الحفظ.');
      return;
    }
    const validationError = validateStoreAddress(candidate) ||
      validateAddressAgainstCatalog(candidate, catalog.isError || catalog.isLoading ? null : catalog.activeRegions);
    if (validationError) { setError(validationError); return; }
    submitting.current = true;
    setError('');
    try {
      await update.mutateAsync({ address: candidate });
      setEditing(false);
      setConfirmingDiscard(false);
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حفظ العنوان');
    } finally {
      submitting.current = false;
    }
  }

  return (
    <section className="rounded-[14px] border border-brand-border bg-brand-surface px-4 py-3.5 sm:px-5 sm:py-4" aria-labelledby="merchant-store-location-heading">
      <header className="mb-2.5 flex items-center justify-between gap-3">
        <h2 id="merchant-store-location-heading" className="m-0 text-sm font-black text-brand-dark sm:text-base">العنوان ونقطة الاستلام</h2>
        {!editing && (
          <Button variant="ghost" size="sm" className="min-h-11 text-brand-primary-hover" onClick={startEdit} aria-label="تعديل عنوان المتجر ونقطة الاستلام">
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> تعديل
          </Button>
        )}
      </header>

      {!editing ? (
        <dl className="m-0 grid grid-cols-2 gap-x-5 gap-y-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.6fr)_minmax(0,1fr)]">
          <div>
            <dt className="text-xs text-brand-muted">المحافظة</dt>
            <dd className="m-0 mt-0.5 break-words text-sm font-bold text-brand-dark">{storeRegionLabel(current.region)}</dd>
          </div>
          <div>
            <dt className="text-xs text-brand-muted">المدينة أو المخيم</dt>
            <dd className="m-0 mt-0.5 break-words text-sm font-bold text-brand-dark">{storeCityLabel(current.city)}</dd>
          </div>
          <div className="col-span-2 lg:col-span-1">
            <dt className="text-xs text-brand-muted">العنوان التفصيلي</dt>
            <dd className="m-0 mt-0.5 break-words text-sm leading-6 text-brand-dark">{current.detailedAddress || '—'}</dd>
          </div>
          <div>
            <dt className="text-xs text-brand-muted">نقطة استلام الطرود</dt>
            <dd className="m-0 mt-0.5 text-sm font-bold text-brand-trust">{current.coordinates ? 'نقطة محفوظة' : 'غير محددة'}</dd>
          </div>
        </dl>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          <div className="rounded-[8px] bg-brand-bg px-3 py-2.5 sm:px-4">
            <h3 className="m-0 text-sm font-bold text-brand-dark">نقطة استلام الطرود</h3>
            <p role="status" className={`m-0 mt-1 text-xs leading-5 ${coordinatesChanged ? 'font-bold text-brand-primary-hover' : 'text-brand-muted'}`}>
              {!coordinates && 'غير محددة بعد على الخريطة — افتح الخريطة وثبّت النقطة.'}
              {coordinates && !coordinatesChanged && 'نقطة محفوظة — افتح الخريطة لتغيّرها.'}
              {coordinates && coordinatesChanged && 'تم تغيير النقطة — ستُحفظ مع العنوان. راجع موقع الدبوس بعد تصحيح المدينة إن لزم.'}
            </p>
            <div className="mt-3">
              <StoreMapPicker
                initialLat={coordinates?.lat ?? current.coordinates?.lat}
                initialLng={coordinates?.lng ?? current.coordinates?.lng}
                allowedHubIds={catalog.activeRegions.map(item => item.id)}
                regions={catalog.regions}
                allowUnmatchedLocation
                onLocationSelect={handleLocationSelect}
              />
            </div>
            <p className="m-0 mt-2 text-xs leading-5 text-brand-muted">استخدم زر التقاط موقعي أو افتح الخريطة وحدد نقطة الاستلام، ثم راجع المحافظة والمدينة يدوياً.</p>
            {coordinates && catalog.regions.some(item => item.cities.length) && (() => {
              const match = matchNearestGazaCity(coordinates.lat, coordinates.lng, catalog.regions);
              return <p role="status" className="m-0 mt-2 text-xs leading-5 text-brand-muted">{match.governorateId && match.governorateId !== region
                ? `أقرب مركز مسجل يقترح ${match.governorateName}؛ راجع المحافظة والمدينة. الاقتراح تقريبي ولا يغيّر نقطة الاستلام.`
                : 'اقتراح الموقع تقريبي حسب أقرب مركز مسجل؛ راجع المحافظة والمدينة مع بقاء نقطة الاستلام.'}</p>;
            })()}
          </div>
          {(catalog.isError || (!catalog.isLoading && catalog.activeRegions.length === 0)) && (
            <div role="alert" className="text-xs leading-5 text-brand-rose">
              تعذر تحميل محافظات ومدن متاحة للتحقق من العنوان.
              <Button type="button" variant="outline" size="sm" className="ms-2 min-h-11" disabled={catalog.isFetching} onClick={() => void catalog.refetch()}>
                {catalog.isFetching ? 'جارٍ التحميل…' : 'إعادة المحاولة'}
              </Button>
            </div>
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className={fieldLabel} htmlFor="merchant-store-region">المحافظة</label>
              <select id="merchant-store-region" className={inputClass} value={region} disabled={busy || catalog.isLoading} autoFocus
                onChange={event => changeRegion(event.target.value)}>
                <option value="">اختر المحافظة</option>
                {region && !regionOptions.some(option => option.id === region) && <option value={region} disabled>{storeRegionLabel(region)} (غير متاحة للتحقق)</option>}
                {regionOptions.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
              </select>
            </div>
            <div>
              <label className={fieldLabel} htmlFor="merchant-store-city">المدينة أو المخيم</label>
              <select id="merchant-store-city" className={inputClass} value={city} disabled={busy || !region}
                onChange={event => { setCity(event.target.value); setError(''); }}>
                <option value="">اختر المدينة</option>
                {city && !cityOptions.some(option => option.id === city) && <option value={city} disabled>{storeCityLabel(city)} (غير متاحة للتحقق)</option>}
                {cityOptions.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className={fieldLabel} htmlFor="merchant-store-address">العنوان التفصيلي</label>
              <input id="merchant-store-address" className={inputClass} value={detailedAddress} maxLength={250} dir="auto"
                placeholder="الشارع وأقرب معلم" disabled={busy}
                onChange={event => { setDetailedAddress(event.target.value); setError(''); }} />
            </div>
          </div>
          {error && <p role="alert" className="m-0 text-xs text-brand-rose">{error}</p>}
          {confirmingDiscard ? (
            <div className="space-y-2 rounded-[10px] border border-brand-rose-border bg-brand-surface p-2.5">
              <p className="m-0 text-xs font-bold leading-5 text-brand-rose">عندك تعديلات ما انحفظت. تجاهلها والرجوع للملخص؟</p>
              <div className="grid grid-cols-2 gap-2">
                <Button type="button" variant="danger" size="sm" className="w-full" disabled={busy}
                  onClick={() => { setConfirmingDiscard(false); setEditing(false); setError(''); }}>تجاهل التغييرات</Button>
                <Button type="button" variant="secondary" size="sm" className="w-full" disabled={busy}
                  onClick={() => setConfirmingDiscard(false)}>متابعة التعديل</Button>
              </div>
            </div>
          ) : (
            <div className="sticky bottom-0 flex flex-wrap items-center justify-end gap-2 border-t border-brand-border bg-brand-surface pt-3 pb-[max(8px,env(safe-area-inset-bottom))] sm:static sm:pb-0">
              <Button type="button" variant="outline" disabled={busy} onClick={requestCancel}>إلغاء</Button>
              <Button type="submit" className="flex-1 sm:flex-none" disabled={busy || !dirty}>{busy ? 'جارٍ الحفظ…' : 'حفظ التغييرات'}</Button>
            </div>
          )}
        </form>
      )}
    </section>
  );
}

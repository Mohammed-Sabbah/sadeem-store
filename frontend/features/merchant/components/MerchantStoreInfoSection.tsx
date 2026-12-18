'use client';

import { useEffect, useRef, useState } from 'react';
import { Pencil } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { StoreProfile } from '../types/merchant.types';
import { merchantService } from '../services/merchant.service';
import { compressImage } from '../utils/imageCompressor';
import { useUpdateStoreProfileMutation } from '../queries/useMerchantQueries';
import {
  STORE_LOGO_ACCEPT,
  STORE_LOGO_MAX_MB,
  isStoreInfoDirty,
  storeInitial,
  validateStoreInfo,
  validateStoreLogoFile,
} from './merchantStoreDisplay';

const inputClass = 'min-h-[52px] w-full rounded-[8px] border border-brand-border bg-brand-bg px-3 text-[13px] text-brand-dark';
const fieldLabel = 'mb-1.5 block text-xs font-bold text-brand-muted';

export function StoreMark({ store, large = false }: { store: StoreProfile; large?: boolean }) {
  const size = large ? 'h-14 w-14 text-xl' : 'h-11 w-11 text-base';
  if (store.logo) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={store.logo} alt="" className={`${size} shrink-0 rounded-[10px] border border-brand-border object-cover`} />
    );
  }
  return (
    <span aria-hidden="true" className={`${size} grid shrink-0 place-items-center rounded-[10px] border border-brand-border bg-brand-primary-soft font-black text-brand-primary-hover`}>
      {storeInitial(store.name || '')}
    </span>
  );
}

export default function MerchantStoreInfoSection({ store, onSaved }: { store: StoreProfile; onSaved: () => void }) {
  const update = useUpdateStoreProfileMutation();
  const [editing, setEditing] = useState(false);
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);
  const [name, setName] = useState(store.name || '');
  const [description, setDescription] = useState(store.description || '');
  const [error, setError] = useState('');
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [uploadedLogo, setUploadedLogo] = useState<string | null>(null);
  const [logoRemoved, setLogoRemoved] = useState(false);
  const [logoError, setLogoError] = useState('');
  const [uploading, setUploading] = useState(false);
  const logoInput = useRef<HTMLInputElement>(null);
  const submitting = useRef(false);
  const [baseline, setBaseline] = useState(store);

  const busy = update.isPending || uploading;
  const logoDirty = Boolean(logoFile) || (logoRemoved && Boolean(baseline.logo));
  const dirty = isStoreInfoDirty(baseline, name, description) || logoDirty;

  useEffect(() => () => {
    if (logoPreview) URL.revokeObjectURL(logoPreview);
  }, [logoPreview]);

  function resetLogoState() {
    setLogoFile(null);
    setLogoPreview(null);
    setUploadedLogo(null);
    setLogoRemoved(false);
    setLogoError('');
    if (logoInput.current) logoInput.current.value = '';
  }

  function startEdit() {
    setBaseline(store);
    setName(store.name || '');
    setDescription(store.description || '');
    setError('');
    setConfirmingDiscard(false);
    resetLogoState();
    setEditing(true);
  }

  function requestCancel() {
    if (dirty) { setConfirmingDiscard(true); return; }
    setEditing(false);
    setError('');
  }

  function discardAndClose() {
    setConfirmingDiscard(false);
    setEditing(false);
    setError('');
    resetLogoState();
  }

  function pickLogo(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const validationError = validateStoreLogoFile(file);
    if (validationError) {
      setLogoError(validationError);
      event.target.value = '';
      return;
    }
    setLogoError('');
    setLogoRemoved(false);
    setUploadedLogo(null);
    setLogoFile(file);
    setLogoPreview(URL.createObjectURL(file));
  }

  function removeLogo() {
    setLogoFile(null);
    setLogoPreview(null);
    setUploadedLogo(null);
    setLogoRemoved(true);
    setLogoError('');
    if (logoInput.current) logoInput.current.value = '';
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (submitting.current || !dirty) return;
    const validationError = validateStoreInfo(name, description);
    if (validationError) { setError(validationError); return; }
    const nameChanged = name.trim() !== baseline.name.trim();
    const descriptionChanged = description.trim() !== (baseline.description || '').trim();
    if ((nameChanged && store.name !== baseline.name) ||
      (descriptionChanged && store.description !== baseline.description) ||
      (logoDirty && store.logo !== baseline.logo)) {
      setError('تغيّرت بيانات المتجر أثناء التعديل. راجع آخر نسخة قبل الحفظ.');
      return;
    }
    submitting.current = true;
    setError('');
    try {
      let logo: string | undefined;
      if (logoFile) {
        if (!uploadedLogo) {
          setUploading(true);
          try {
            const uploaded = await merchantService.uploadStoreLogoOrThrow(await compressImage(logoFile, 'logo'));
            setUploadedLogo(uploaded);
            logo = uploaded;
          } finally {
            setUploading(false);
          }
        } else {
          logo = uploadedLogo;
        }
      } else if (logoRemoved) {
        logo = '';
      }
      await update.mutateAsync({
        ...(nameChanged ? { name: name.trim() } : {}),
        ...(descriptionChanged ? { description: description.trim() } : {}),
        ...(logo !== undefined ? { logo } : {}),
      });
      setEditing(false);
      setConfirmingDiscard(false);
      resetLogoState();
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حفظ بيانات المتجر');
    } finally {
      submitting.current = false;
    }
  }

  const formMark = logoPreview ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={logoPreview} alt="" className="h-14 w-14 shrink-0 rounded-[10px] border border-brand-border object-cover" />
  ) : logoRemoved ? (
    <span aria-hidden="true" className="grid h-14 w-14 shrink-0 place-items-center rounded-[10px] border border-brand-border bg-brand-primary-soft text-xl font-black text-brand-primary-hover">
      {storeInitial(name || store.name || '')}
    </span>
  ) : <StoreMark store={store} large />;

  return (
    <section className="rounded-[14px] border border-brand-border bg-brand-surface px-4 py-3.5 sm:px-5 sm:py-4" aria-labelledby="merchant-store-info-heading">
      <header className="mb-2.5 flex items-center justify-between gap-3">
        <h2 id="merchant-store-info-heading" className="m-0 text-sm font-black text-brand-dark sm:text-base">معلومات المتجر</h2>
        {!editing && (
          <Button variant="ghost" size="sm" className="min-h-11 text-brand-primary-hover" onClick={startEdit} aria-label="تعديل معلومات المتجر">
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> تعديل
          </Button>
        )}
      </header>

      {!editing ? (
        <div className="flex items-start gap-3">
          <StoreMark store={store} large />
          <div className="min-w-0">
            <strong className="block truncate text-[17px] text-brand-dark">{store.name}</strong>
            <p className="m-0 mt-0.5 whitespace-pre-wrap text-sm leading-6 text-brand-muted">{store.description || 'لا يوجد وصف بعد.'}</p>
          </div>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          <div className="border-b border-brand-border pb-3.5">
            <div className="flex flex-wrap items-center gap-3">
              {formMark}
              <div className="min-w-0 flex-1">
                <p className="m-0 text-xs font-bold text-brand-muted">صورة المتجر</p>
                <p className="m-0 mt-0.5 text-[11px] leading-5 text-brand-muted">حتى {STORE_LOGO_MAX_MB} ميغابايت · <bdi>PNG / JPEG / WebP</bdi></p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Button type="button" variant="secondary" size="sm" disabled={busy}
                  aria-describedby={logoError ? 'merchant-store-logo-error' : undefined}
                  onClick={() => logoInput.current?.click()}>
                  {logoFile || store.logo ? 'تغيير الصورة' : 'اختيار صورة'}
                </Button>
                {(logoFile || (!logoRemoved && store.logo)) && (
                  <Button type="button" variant="outline" size="sm" disabled={busy} onClick={removeLogo}>إزالة</Button>
                )}
              </div>
            </div>
            <input ref={logoInput} id="merchant-store-logo" type="file" accept={STORE_LOGO_ACCEPT} className="sr-only"
              disabled={busy} onChange={pickLogo} />
            {logoError && <p id="merchant-store-logo-error" role="alert" className="m-0 mt-1.5 text-xs text-brand-rose">{logoError}</p>}
          </div>
          <div>
            <label className={fieldLabel} htmlFor="merchant-store-name">اسم المتجر</label>
            <input id="merchant-store-name" className={inputClass} value={name} maxLength={150} dir="auto" autoComplete="off" autoFocus
              disabled={busy} onChange={event => { setName(event.target.value); setError(''); }} />
          </div>
          <div>
            <label className={fieldLabel} htmlFor="merchant-store-description">الوصف <span className="font-normal text-brand-muted">(اختياري)</span></label>
            <textarea id="merchant-store-description" className={`${inputClass} py-2`} value={description} rows={2} maxLength={3000} dir="auto"
              disabled={busy} onChange={event => { setDescription(event.target.value); setError(''); }} />
          </div>
          {error && <p role="alert" className="m-0 text-xs text-brand-rose">{error}</p>}
          {confirmingDiscard ? (
            <div className="space-y-2 rounded-[10px] border border-brand-rose-border bg-brand-surface p-2.5">
              <p className="m-0 text-xs font-bold leading-5 text-brand-rose">عندك تعديلات ما انحفظت. تجاهلها والرجوع للملخص؟</p>
              <div className="grid grid-cols-2 gap-2">
                <Button type="button" variant="danger" size="sm" className="w-full" disabled={busy} onClick={discardAndClose}>تجاهل التغييرات</Button>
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

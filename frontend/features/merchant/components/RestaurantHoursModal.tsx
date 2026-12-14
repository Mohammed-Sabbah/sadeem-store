'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { parseTimeToMinutes } from '@/features/store/utils/restaurantHours';
import { useUpdateStoreProfileMutation } from '../queries/useMerchantQueries';
import type { StoreProfile } from '../types/merchant.types';

interface RestaurantHoursModalProps {
  store: StoreProfile;
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (updated: StoreProfile) => void;
}

export default function RestaurantHoursModal({ store, isOpen, onClose, onSuccess }: RestaurantHoursModalProps) {
  const updateMutation = useUpdateStoreProfileMutation();
  const [openingTime, setOpeningTime] = useState(store.openingTime || '09:00');
  const [closingTime, setClosingTime] = useState(store.closingTime || '23:00');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const submitting = useRef(false);
  const id = useId();
  const formId = `${id}-form`;

  useEffect(() => {
    if (!isOpen) return;

    // Keep the containing native merchant menu open when the inner drawer handles Escape.
    const preventOuterDialogCancel = (event: KeyboardEvent) => {
      if (event.key === 'Escape') event.preventDefault();
    };
    window.addEventListener('keydown', preventOuterDialogCancel, true);
    return () => window.removeEventListener('keydown', preventOuterDialogCancel, true);
  }, [isOpen]);

  const requestClose = () => {
    if (!submitting.current) onClose();
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting.current) return;
    setErrorMsg(null);

    const openMins = parseTimeToMinutes(openingTime);
    const closeMins = parseTimeToMinutes(closingTime);
    if (openMins === null || closeMins === null) {
      setErrorMsg('يرجى إدخال وقت الفتح والإغلاق بصيغة HH:mm صحيحة');
      return;
    }
    if (openMins === closeMins) {
      setErrorMsg('وقت الإغلاق يجب أن يختلف عن وقت الفتح');
      return;
    }

    submitting.current = true;
    try {
      const updated = await updateMutation.mutateAsync({
        openingTime: openingTime.trim(),
        closingTime: closingTime.trim(),
      });
      onSuccess?.(updated);
      onClose();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر حفظ ساعات العمل');
    } finally {
      submitting.current = false;
    }
  };

  return (
    <Drawer
      isOpen={isOpen}
      onClose={requestClose}
      title="تعديل ساعات عمل المطعم"
      size="sm"
      containFocus
      dismissOnBackdrop={!updateMutation.isPending}
      showCloseButton={!updateMutation.isPending}
      className="[&_button]:min-h-11 [&_button]:min-w-11"
      footer={
        <div className="flex flex-wrap justify-end gap-2" dir="rtl">
          <Button type="button" variant="secondary" onClick={requestClose} disabled={updateMutation.isPending}>إلغاء</Button>
          <Button type="submit" form={formId} disabled={updateMutation.isPending}>
            {updateMutation.isPending ? 'جارٍ الحفظ...' : 'حفظ الساعات'}
          </Button>
        </div>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-4" dir="rtl">
        <p className="m-0 text-xs leading-relaxed text-brand-muted">
          تُحتسب حالة المطعم (مفتوح / مغلق) تلقائياً حسب توقيت غزة بناءً على هذه الأوقات. يمكن أن يمتد الإغلاق لما بعد منتصف الليل (مثال: من 14:00 إلى 02:00).
        </p>
        <div className="grid grid-cols-2 gap-3">
          <div className="min-w-0">
            <label htmlFor={`${id}-opening`} className="mb-1 block text-xs font-bold text-brand-dark">وقت الفتح</label>
            <input id={`${id}-opening`} type="time" dir="ltr" value={openingTime}
              onChange={(event) => setOpeningTime(event.target.value)} disabled={updateMutation.isPending}
              className="h-11 w-full min-w-0 rounded-btn border border-brand-border bg-brand-surface px-2 text-sm font-bold text-brand-dark focus-visible:outline-2 focus-visible:outline-brand-primary" />
          </div>
          <div className="min-w-0">
            <label htmlFor={`${id}-closing`} className="mb-1 block text-xs font-bold text-brand-dark">وقت الإغلاق</label>
            <input id={`${id}-closing`} type="time" dir="ltr" value={closingTime}
              onChange={(event) => setClosingTime(event.target.value)} disabled={updateMutation.isPending}
              className="h-11 w-full min-w-0 rounded-btn border border-brand-border bg-brand-surface px-2 text-sm font-bold text-brand-dark focus-visible:outline-2 focus-visible:outline-brand-primary" />
          </div>
        </div>
        {errorMsg && <p role="alert" className="m-0 rounded-btn border border-brand-rose-border bg-brand-rose-soft p-3 text-xs font-bold text-brand-rose">{errorMsg}</p>}
      </form>
    </Drawer>
  );
}

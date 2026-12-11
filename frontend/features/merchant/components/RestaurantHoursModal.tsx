'use client';

import React, { useState } from 'react';
import { Clock, X } from 'lucide-react';
import type { StoreProfile } from '../types/merchant.types';
import { useUpdateStoreProfileMutation } from '../queries/useMerchantQueries';
import { parseTimeToMinutes } from '@/features/store/utils/restaurantHours';

interface RestaurantHoursModalProps {
  store: StoreProfile;
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (updated: StoreProfile) => void;
}

export default function RestaurantHoursModal({
  store,
  isOpen,
  onClose,
  onSuccess,
}: RestaurantHoursModalProps) {
  const updateMutation = useUpdateStoreProfileMutation();
  const [openingTime, setOpeningTime] = useState(store.openingTime || '09:00');
  const [closingTime, setClosingTime] = useState(store.closingTime || '23:00');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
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

    try {
      const updated = await updateMutation.mutateAsync({
        openingTime: openingTime.trim(),
        closingTime: closingTime.trim(),
      });
      onSuccess?.(updated);
      onClose();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر حفظ ساعات العمل');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="restaurant-hours-title"
      className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs font-almarai text-right"
    >
      <div className="w-full max-w-md rounded-2xl bg-white border border-brand-border shadow-2xl overflow-hidden">
        <div className="p-4 border-b border-brand-border/60 flex items-center justify-between bg-brand-surface">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </span>
            <h2
              id="restaurant-hours-title"
              className="text-sm font-black text-brand-dark m-0"
            >
              تعديل ساعات عمل المطعم
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="w-8 h-8 rounded-lg bg-white border border-brand-border text-brand-muted hover:text-brand-dark flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <p className="text-xs text-brand-muted m-0 leading-relaxed">
            تُحتسب حالة المطعم (مفتوح / مغلق) تلقائياً حسب توقيت غزة بناءً على هذه الأوقات. يمكن أن يمتد الإغلاق لما بعد منتصف الليل (مثال: من 14:00 إلى 02:00).
          </p>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-brand-dark mb-1">
                وقت الفتح
              </label>
              <input
                type="time"
                dir="ltr"
                value={openingTime}
                onChange={(e) => setOpeningTime(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-brand-border text-sm font-mono font-bold text-brand-dark bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-brand-dark mb-1">
                وقت الإغلاق
              </label>
              <input
                type="time"
                dir="ltr"
                value={closingTime}
                onChange={(e) => setClosingTime(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-brand-border text-sm font-mono font-bold text-brand-dark bg-white"
              />
            </div>
          </div>

          {errorMsg && (
            <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700">
              {errorMsg}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={updateMutation.isPending}
              className="px-4 py-2 rounded-xl border border-brand-border bg-white text-xs font-bold text-brand-muted hover:text-brand-dark cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={updateMutation.isPending}
              className="px-5 py-2 rounded-xl bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              {updateMutation.isPending ? 'جارٍ الحفظ...' : 'حفظ الساعات'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

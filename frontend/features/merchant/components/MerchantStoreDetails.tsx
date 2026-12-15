'use client';

import { useEffect, useRef, useState } from 'react';
import { Clock, Pencil } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/AuthContext';
import { formatWorkingHoursRange } from '@/features/store/utils/restaurantHours';
import { useMerchantProfileQuery } from '../queries/useMerchantQueries';
import MerchantStoreAddressSection from './MerchantStoreAddressSection';
import MerchantStoreInfoSection from './MerchantStoreInfoSection';
import MerchantStoreOwnerSection from './MerchantStoreOwnerSection';
import RestaurantHoursModal from './RestaurantHoursModal';

export default function MerchantStoreDetails() {
  const heading = useRef<HTMLHeadingElement>(null);
  const { user } = useAuth();
  const profile = useMerchantProfileQuery();
  const [savedMessage, setSavedMessage] = useState('');
  const [hoursOpen, setHoursOpen] = useState(false);

  useEffect(() => {
    requestAnimationFrame(() => {
      if (document.activeElement === document.body) heading.current?.focus();
    });
  }, []);

  useEffect(() => {
    if (!savedMessage) return;
    const timer = setTimeout(() => setSavedMessage(''), 4000);
    return () => clearTimeout(timer);
  }, [savedMessage]);

  const store = profile.data;
  const hoursRange = store ? formatWorkingHoursRange(store.openingTime, store.closingTime) : null;

  return (
    <div dir="rtl" className="mx-auto w-full max-w-[57.5rem] space-y-3.5 text-brand-dark">
      <h1 ref={heading} tabIndex={-1} className="outline-none mb-5 text-xl font-bold sm:text-[1.75rem]">بيانات المتجر</h1>

      {profile.isLoading ? (
        <p role="status" className="px-4 py-12 text-center leading-[1.8] text-brand-muted">جارٍ تحميل بيانات المتجر…</p>
      ) : !store ? (
        <div role="alert" className="rounded-[14px] border border-brand-border bg-brand-surface px-4 py-12 text-center leading-[1.8] text-brand-muted">
          <p>تعذر تحميل بيانات المتجر.</p>
          <Button variant="secondary" onClick={() => void profile.refetch()}>إعادة المحاولة</Button>
        </div>
      ) : (
        <>
          {profile.isError && <div role="alert" className="text-sm text-brand-rose">
            تعذر تحديث البيانات. نعرض آخر نسخة متاحة مع الاحتفاظ بتعديلاتك.
            <Button variant="secondary" disabled={profile.isFetching} onClick={() => void profile.refetch()}>إعادة المحاولة</Button>
          </div>}
          {savedMessage && (
            <p role="status" className="m-0 rounded-lg border border-brand-border bg-brand-surface-alt p-3 text-xs">{savedMessage}</p>
          )}
          <MerchantStoreInfoSection store={store} onSaved={() => setSavedMessage('تم حفظ معلومات المتجر.')} />
          <MerchantStoreAddressSection store={store} onSaved={() => setSavedMessage('تم حفظ العنوان ونقطة الاستلام.')} />
          {store.storeType === 'restaurant' && (
            <section className="rounded-[14px] border border-brand-border bg-brand-surface px-4 py-3.5 sm:px-5 sm:py-4" aria-labelledby="merchant-store-hours-heading">
              <header className="mb-2.5 flex items-center justify-between gap-3">
                <h2 id="merchant-store-hours-heading" className="m-0 text-sm font-black text-brand-dark sm:text-base">ساعات العمل</h2>
                <Button variant="ghost" size="sm" className="min-h-11 text-brand-primary-hover" onClick={() => setHoursOpen(true)} aria-label="تعديل ساعات العمل">
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> تعديل
                </Button>
              </header>
              <p className="m-0 flex items-center gap-2 text-sm">
                <Clock className="h-4 w-4 shrink-0 text-brand-muted" aria-hidden="true" />
                <span className="font-bold text-brand-dark">{hoursRange || 'غير محددة'}</span>
              </p>
            </section>
          )}
          <MerchantStoreOwnerSection user={user} />
          {store.storeType === 'restaurant' && hoursOpen && (
            <RestaurantHoursModal
              store={store}
              isOpen
              onClose={() => setHoursOpen(false)}
              onSuccess={() => setSavedMessage('تم حفظ ساعات العمل.')}
            />
          )}
        </>
      )}
    </div>
  );
}

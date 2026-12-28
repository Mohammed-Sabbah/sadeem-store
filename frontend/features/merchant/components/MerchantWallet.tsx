'use client';

import { Suspense, useEffect, useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { useMerchantKeys } from '../queries/useMerchantKeys';
import { useMerchantBalanceQuery } from '../queries/useMerchantQueries';
import MerchantPayoutAccounts from './MerchantPayoutAccountManager';
import MerchantWalletHistory from './MerchantWalletHistory';
import { walletMoney } from './merchantWalletDisplay';

function WalletContent() {
  const params = useSearchParams();
  const raw = params.toString();
  const heading = useRef<HTMLHeadingElement>(null);
  const { owner } = useMerchantKeys();
  const balance = useMerchantBalanceQuery();

  useEffect(() => {
    requestAnimationFrame(() => {
      if (document.activeElement === document.body) heading.current?.focus();
    });
  }, []);

  return <div dir="rtl" className="mx-auto max-w-[1500px] space-y-4 text-brand-dark">
    <h1 ref={heading} tabIndex={-1} className="outline-none mb-5 text-xl font-bold sm:text-[1.75rem]">المحفظة والمستحقات</h1>

    <section className="rounded-[14px] border border-brand-border bg-brand-surface p-5" aria-labelledby="merchant-wallet-balance-heading">
      <h2 id="merchant-wallet-balance-heading" className="sr-only">ملخص رصيد المتجر</h2>
      {balance.isLoading ? <p role="status" className="m-0 py-6 text-center leading-[1.8] text-brand-muted">جارٍ تحميل الرصيد…</p>
        : balance.isError || !balance.data ? <div role="alert" className="py-4 text-center leading-[1.8] text-brand-muted">
          <p className="m-0">تعذر تحميل رصيد المتجر.</p>
          <Button variant="secondary" onClick={() => void balance.refetch()}>إعادة المحاولة</Button>
        </div> : <>
          <dl className="m-0 grid grid-cols-1 gap-4 sm:grid-cols-3" aria-label="ملخص رصيد المتجر">
            <div>
              <dt className="text-xs font-bold text-brand-muted">المتاح للتسوية</dt>
              <dd className="m-0 mt-1 text-3xl font-black tabular-nums text-brand-dark">{walletMoney(balance.data.available)}</dd>
              <dd className="m-0 mt-1 text-xs leading-5 text-brand-muted">صافي أرباح الطلبات المحررة بعد فترة الحماية، جاهز للتنسيق مع الإدارة لاستلامه.</dd>
            </div>
            <div>
              <dt className="text-xs font-bold text-brand-muted">بانتظار التحرير / التوصيل</dt>
              <dd className="m-0 mt-1 text-2xl font-black tabular-nums text-brand-dark">{walletMoney(balance.data.pending)}</dd>
              <dd className="m-0 mt-1 text-xs leading-5 text-brand-muted">مستحقات الطلبات الجارية أو المحجوزة مؤقتاً لفترة حماية الاستبدال والترجيع قبل انتقالها للمتاح.</dd>
            </div>
            <div>
              <dt className="text-xs font-bold text-brand-muted">مديونية التسويات</dt>
              <dd className={`m-0 mt-1 text-2xl font-black tabular-nums ${(balance.data.debt ?? 0) > 0 ? 'text-rose-600' : 'text-brand-dark'}`}>
                {walletMoney(balance.data.debt ?? 0)}
              </dd>
              <dd className="m-0 mt-1 text-xs leading-5 text-brand-muted">
                {(balance.data.debt ?? 0) > 0
                  ? 'فرق رسوم توصيل أو تعويضات معتمدة؛ يُخصم تلقائياً من الأرباح المحررة القادمة.'
                  : 'لا توجد أي مديونية معلّقة على المتجر حالياً.'}
              </dd>
            </div>
          </dl>
          {balance.isFetching && <p role="status" className="m-0 mt-3 text-xs text-brand-muted">جارٍ التحديث…</p>}
        </>}
    </section>

    <MerchantPayoutAccounts key={owner?.storeId ?? 'no-store'} storeId={owner?.storeId ?? null} />
    <MerchantWalletHistory raw={raw} />
  </div>;
}

export default function MerchantWallet() {
  return <Suspense fallback={<div role="status" className="px-4 py-12 text-center leading-[1.8] text-brand-muted">جارٍ تحميل المحفظة…</div>}><WalletContent /></Suspense>;
}

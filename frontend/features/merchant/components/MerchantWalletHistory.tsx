'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { useMerchantStoreTransactionsQuery } from '../queries/useMerchantQueries';
import type { StoreTransaction } from '../types/merchant.types';
import { MerchantTable } from './MerchantListPresentation';
import { orderStatuses } from './merchantOrderDisplay';
import {
  formatWalletAmount,
  parseWalletListParams,
  relatedOrderLabel,
  transactionStatusLabels,
  transactionTypeLabels,
  walletDateTime,
  walletMoney,
  walletTransactionSign,
} from './merchantWalletDisplay';

const state = 'px-4 py-12 text-center leading-[1.8] text-brand-muted';
const cell = 'border-t border-brand-border px-[18px] py-[14px] text-[13px] max-[900px]:block max-[900px]:border-0 max-[900px]:p-0';

const filters = [
  { key: '', label: 'الكل' },
  { key: 'store_earning', label: 'المستحقات' },
  { key: 'store_payout', label: 'التسويات' },
] as const;

export default function MerchantWalletHistory({ raw }: { raw: string }) {
  const router = useRouter();
  const { type, validType, page, apiQuery, normalized } = parseWalletListParams(raw);
  const history = useMerchantStoreTransactionsQuery(apiQuery, validType);
  const [selected, setSelected] = useState<StoreTransaction | null>(null);

  useEffect(() => {
    if (normalized !== raw) router.replace(`/merchant/wallet${normalized ? `?${normalized}` : ''}`, { scroll: false });
  }, [normalized, raw, router]);

  function navigate(values: Record<string, string>, resetPage = false) {
    const next = new URLSearchParams(raw);
    for (const [key, value] of Object.entries(values)) {
      if (value) next.set(key, value); else next.delete(key);
    }
    if (resetPage) next.delete('page');
    router.replace(`/merchant/wallet${next.size ? `?${next}` : ''}`, { scroll: false });
  }

  const data = history.data;
  const selectedDateTime = selected ? walletDateTime(selected.createdAt) : null;

  const detailFooter = selected?.relatedOrder?._id
    ? <div className="space-y-2">
      <Button className="w-full" onClick={() => router.push(`/merchant/orders?orderId=${selected.relatedOrder?._id}`)}>فتح الطلب</Button>
      <Button variant="secondary" className="w-full" onClick={() => setSelected(null)}>إغلاق</Button>
    </div>
    : <Button variant="secondary" className="w-full" onClick={() => setSelected(null)}>رجوع للسجل</Button>;

  return <>
    <section className="rounded-[14px] border border-brand-border bg-brand-surface" aria-labelledby="merchant-wallet-history-title">
      <div className="flex flex-wrap items-center justify-between gap-3 px-3 pt-3 pb-1 max-[700px]:px-[10px]">
        <h2 id="merchant-wallet-history-title" className="m-0 px-2 text-sm font-black text-brand-dark">سجل الحركات</h2>
        <div role="group" aria-label="نوع الحركة"
          className="grid min-w-0 shrink-0 basis-[16rem] auto-cols-[minmax(0,1fr)] grid-flow-col gap-[2px] rounded-xl border border-brand-border bg-brand-bg p-[3px] max-[700px]:basis-full">
          {filters.map(filter => <button key={filter.key || 'all'} type="button" aria-pressed={type === filter.key}
            onClick={() => navigate({ type: filter.key }, true)}
            className="min-h-11 min-w-0 cursor-pointer rounded-[8px] border border-transparent bg-transparent px-2 text-[13px] font-bold whitespace-nowrap text-brand-muted aria-pressed:border-brand-border aria-pressed:bg-brand-surface aria-pressed:text-brand-primary-hover">
            {filter.label}
          </button>)}
        </div>
      </div>

      {!validType ? <div className={state} role="status">
        <p>فلتر نوع الحركة غير صالح.</p>
        <Button variant="secondary" onClick={() => navigate({ type: '' }, true)}>عرض كل الحركات</Button>
      </div>
        : history.isLoading ? <div className={state} role="status">جارٍ تحميل الحركات…</div>
        : history.isError ? <div className={state} role="alert"><p>تعذر تحميل سجل الحركات.</p><Button variant="secondary" onClick={() => void history.refetch()}>إعادة المحاولة</Button></div>
        : !data?.transactions.length ? <div className={state}>
          <p>{type ? 'ما في حركات من هذا النوع.' : 'لا توجد حركات مسجلة حتى الآن.'}</p>
          {type && <Button variant="secondary" onClick={() => navigate({ type: '' }, true)}>عرض كل الحركات</Button>}
        </div> : <MerchantTable columns={['الحركة', 'التاريخ', 'الحالة', 'المبلغ']}>
          {data.transactions.map(transaction => {
            const { date, time } = walletDateTime(transaction.createdAt);
            const sign = walletTransactionSign(transaction.type);
            return <tr key={transaction._id} className="relative hover:bg-brand-primary-soft has-[:focus-visible]:bg-brand-primary-soft max-[900px]:grid max-[900px]:grid-cols-2 max-[900px]:gap-3 max-[900px]:border-t max-[900px]:border-brand-border max-[900px]:p-3">
              <td className={`${cell} font-bold`}>
                <button type="button" onClick={() => setSelected(transaction)}
                  className="inline-flex min-h-11 items-center text-start text-brand-primary after:absolute after:inset-0 after:content-['']">
                  <span>
                    <span className="block">{transactionTypeLabels[transaction.type] || transaction.type}
                      {transaction.relatedOrder && <> · <bdi>{relatedOrderLabel(transaction.relatedOrder)}</bdi></>}
                    </span>
                  </span>
                </button>
              </td>
              <td className={cell}><bdi>{date}</bdi> · <bdi>{time}</bdi></td>
              <td className={cell}>{transactionStatusLabels[transaction.status] || transaction.status}</td>
              <td className={`${cell} font-bold tabular-nums ${sign === '-' ? 'text-brand-rose' : sign === '+' ? 'text-brand-trust' : 'text-brand-dark'}`}>
                <bdi>{formatWalletAmount(transaction)}</bdi>
              </td>
            </tr>;
          })}
        </MerchantTable>}

      {validType && data && <div className="flex flex-wrap items-center justify-between gap-2 border-t border-brand-border p-3 text-sm">
        <Button variant="secondary" disabled={!data.hasPreviousPage} onClick={() => navigate({ page: String(page - 1) })}>السابق</Button>
        <span role="status">{data.total} حركة · صفحة {data.page} من {Math.max(1, data.totalPages)}{history.isFetching && ' · جارٍ التحديث'}</span>
        <Button variant="secondary" disabled={!data.hasNextPage} onClick={() => navigate({ page: String(page + 1) })}>التالي</Button>
      </div>}
    </section>

    {selected && selectedDateTime && <Drawer isOpen onClose={() => setSelected(null)} title="تفاصيل الحركة" size="sm" containFocus
      description={[transactionStatusLabels[selected.status] || selected.status, selectedDateTime.date, selectedDateTime.time].filter(Boolean).join(' · ')}
      className="[&_button]:min-h-11 [&_button]:min-w-11" footer={detailFooter}>
      <p className="m-0 text-lg font-black tabular-nums">
        <bdi className={walletTransactionSign(selected.type) === '-' ? 'text-brand-rose' : walletTransactionSign(selected.type) === '+' ? 'text-brand-trust' : 'text-brand-dark'}>
          {formatWalletAmount(selected)}
        </bdi>
        <span className="ms-2 align-middle text-xs font-bold text-brand-muted">{transactionStatusLabels[selected.status] || selected.status}</span>
      </p>
      <dl className="m-0 mt-4 space-y-1.5 border-t border-brand-border pt-4 text-[13px]">
        <div className="flex gap-2">
          <dt className="w-[7.5rem] shrink-0 text-brand-muted">نوع الحركة</dt>
          <dd className="m-0 min-w-0 break-words font-bold text-brand-dark">{transactionTypeLabels[selected.type] || selected.type}</dd>
        </div>
        <div className="flex gap-2">
          <dt className="w-[7.5rem] shrink-0 text-brand-muted">تاريخ ووقت التسجيل</dt>
          <dd className="m-0 min-w-0 break-words text-brand-dark"><bdi>{selectedDateTime.date}</bdi> · <bdi>{selectedDateTime.time}</bdi></dd>
        </div>
        {selected.relatedOrder && <div className="flex gap-2">
          <dt className="w-[7.5rem] shrink-0 text-brand-muted">الطلب المرتبط</dt>
          <dd className="m-0 min-w-0 break-words font-bold text-brand-dark"><bdi>{relatedOrderLabel(selected.relatedOrder)}</bdi></dd>
        </div>}
        {selected.relatedOrder?.status && <div className="flex gap-2">
          <dt className="w-[7.5rem] shrink-0 text-brand-muted">حالة الطلب</dt>
          <dd className="m-0 min-w-0 break-words text-brand-dark">{orderStatuses[selected.relatedOrder.status as keyof typeof orderStatuses] || selected.relatedOrder.status}</dd>
        </div>}
        {typeof selected.grossEligibleAmount === 'number' && <div className="flex gap-2">
          <dt className="w-[7.5rem] shrink-0 text-brand-muted">المبلغ قبل العمولة</dt>
          <dd className="m-0 min-w-0 tabular-nums text-brand-dark">{walletMoney(selected.grossEligibleAmount)}</dd>
        </div>}
        {typeof selected.commissionAmount === 'number' && <div className="flex gap-2">
          <dt className="w-[7.5rem] shrink-0 text-brand-muted">عمولة المنصة</dt>
          <dd className="m-0 min-w-0 tabular-nums text-brand-dark">{walletMoney(selected.commissionAmount)}</dd>
        </div>}
        {typeof selected.storeNetEarnings === 'number' && <div className="flex gap-2">
          <dt className="w-[7.5rem] shrink-0 text-brand-muted">صافي مستحقاتك</dt>
          <dd className="m-0 min-w-0 font-bold tabular-nums text-brand-dark">{walletMoney(selected.storeNetEarnings)}</dd>
        </div>}
      </dl>
    </Drawer>}
  </>;
}

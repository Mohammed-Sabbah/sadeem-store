'use client';

import { OrderTimingBadge } from '@/features/orders/components/OrderTimingBadge';
import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { useMerchantOrders } from '../queries/useMerchantOrders';
import { MerchantListToolbar, MerchantTable } from './MerchantListPresentation';
import { itemCount, orderDate, orderNumber, orderStatuses } from './merchantOrderDisplay';
import { applyPendingOrderSearch, parseOrderListParams } from './orderListParams';

const state = 'px-4 py-12 text-center leading-[1.8] text-brand-muted';
const cell = 'border-t border-brand-border px-[18px] py-[14px] text-[13px] max-[900px]:block max-[900px]:border-0 max-[900px]:p-0';

export default function MerchantOrderList({ raw, onOpen }: { raw: string; onOpen: () => void }) {
  const router = useRouter();
  const params = new URLSearchParams(raw);
  const { status: rawStatus, validStatus, search, page, apiQuery, normalized } = parseOrderListParams(raw);
  const list = useMerchantOrders(apiQuery, validStatus);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const latestRaw = useRef(raw);
  const lastSearch = useRef(search);
  // A bounded list of URLs issued by this list, so their echoes do not replace
  // newer text in the uncontrolled input.
  const pendingUrls = useRef<string[]>([]);

  useEffect(() => { latestRaw.current = raw; }, [raw]);

  useEffect(() => {
    if (!new URLSearchParams(raw).has('orderId')) requestAnimationFrame(() => {
      if (document.activeElement === document.body) heading.current?.focus();
    });
  }, [raw]);
  useEffect(() => {
    const index = pendingUrls.current.indexOf(raw);
    if (index !== -1) {
      pendingUrls.current.splice(index, 1);
      lastSearch.current = search;
      return;
    }
    if (search === lastSearch.current) return;
    lastSearch.current = search;
    pendingUrls.current = [];
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    if (input.current) input.current.value = search;
  }, [raw, search]);
  useEffect(() => {
    const onPopState = () => {
      const nextRaw = window.location.search.slice(1);
      const nextSearch = parseOrderListParams(nextRaw).search;
      pendingUrls.current = [];
      if (timer.current) { clearTimeout(timer.current); timer.current = null; }
      lastSearch.current = nextSearch;
      latestRaw.current = nextRaw;
      if (input.current) input.current.value = nextSearch;
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  useEffect(() => {
    if (normalized !== raw) router.replace(`/merchant/orders${normalized ? `?${normalized}` : ''}`, { scroll: false });
  }, [normalized, raw, router]);

  function navigate(values: Record<string, string>, resetPage = false, preserveDraft = false) {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
      if (!('search' in values) && input.current) {
        const pending = applyPendingOrderSearch(latestRaw.current, values, input.current.value);
        values = pending.values;
        resetPage ||= pending.resetPage;
        preserveDraft = true;
      }
    }
    if ('search' in values && !preserveDraft && input.current) input.current.value = values.search;
    const next = new URLSearchParams(latestRaw.current);
    for (const [key, value] of Object.entries(values)) {
      if (value) next.set(key, value); else next.delete(key);
    }
    if (resetPage) next.delete('page');
    if ('search' in values && values.search !== parseOrderListParams(latestRaw.current).search) {
      pendingUrls.current = [...pendingUrls.current.slice(-7), next.toString()];
    }
    router.replace(`/merchant/orders${next.size ? `?${next}` : ''}`, { scroll: false });
  }

  return <>
    {params.get('from') === 'home' && <Link href="/merchant" className="mb-3 inline-flex min-h-11 items-center font-bold text-brand-primary">→ الرئيسية</Link>}
    <h1 ref={heading} tabIndex={-1} className="outline-none mb-5 text-xl font-bold sm:text-[1.75rem]">طلبات المتجر</h1>
    {!validStatus ? <section className={`${state} rounded-[14px] border border-brand-border bg-brand-surface`} role="status">
      <p>فلتر الحالة غير صالح.</p>
      <Button variant="secondary" onClick={() => navigate({ status: '' }, true)}>عرض كل الطلبات</Button>
    </section> : <section className="rounded-[14px] border border-brand-border bg-brand-surface" aria-label="قائمة الطلبات">
      <MerchantListToolbar searchLabel="بحث برقم الطلب أو الصنف" searchPlaceholder="ابحث برقم الطلب أو الصنف"
        searchInputRef={input} searchDefaultValue={search} searchMaxLength={100} filterLabel="تصفية الطلبات"
        onSearchChange={value => {
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(() => { timer.current = null; navigate({ search: value.trim().slice(0, 100) }, true, true); }, 350);
        }}
        filters={[
          { key: 'all', label: 'الكل', pressed: !rawStatus, onClick: () => navigate({ status: '' }, true) },
          { key: 'open', label: 'جارية', pressed: rawStatus === 'open', onClick: () => navigate({ status: 'open' }, true) },
          { key: 'delivered', label: 'مكتملة', pressed: rawStatus === 'delivered', onClick: () => navigate({ status: 'delivered' }, true) },
          { key: 'cancelled', label: 'ملغاة', pressed: rawStatus === 'cancelled', onClick: () => navigate({ status: 'cancelled' }, true) },
        ]} />
      {rawStatus && !['open', 'delivered', 'cancelled'].includes(rawStatus) && <div className="flex flex-wrap items-center gap-2 px-3 pb-3 text-sm text-brand-muted">
        <span>الحالة: {orderStatuses[rawStatus as keyof typeof orderStatuses] || rawStatus}</span>
        <Button variant="secondary" onClick={() => navigate({ status: '' }, true)}>مسح الحالة</Button>
      </div>}
      {list.isLoading ? <div className={state} role="status">جارٍ تحميل الطلبات…</div>
        : list.isError ? <div className={state} role="alert"><p>تعذر تحميل الطلبات.</p><Button variant="secondary" onClick={() => void list.refetch()}>إعادة المحاولة</Button></div>
        : !list.data?.orders.length ? <div className={state}>
          <p>لا توجد طلبات مطابقة.</p>
          {(search || rawStatus) && <Button variant="secondary" onClick={() => navigate({ search: '', status: '' }, true)}>مسح البحث والفلاتر</Button>}
        </div> : <MerchantTable columns={['الطلب', 'وقت الإنشاء', 'الحالة', 'الأصناف']}>
          {list.data.orders.map(order => {
            const next = new URLSearchParams(raw);
            next.set('orderId', order._id);
            return <tr key={order._id} className="relative hover:bg-brand-primary-soft has-[:focus-visible]:bg-brand-primary-soft max-[900px]:grid max-[900px]:grid-cols-2 max-[900px]:gap-3 max-[900px]:border-t max-[900px]:border-brand-border max-[900px]:p-3">
              <td className={`${cell} font-bold`}><Link href={`/merchant/orders?${next}`} onClick={event => {
                if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                if (timer.current) { clearTimeout(timer.current); timer.current = null; }
                onOpen();
              }} scroll={false} className="inline-flex min-h-11 items-center text-brand-primary after:absolute after:inset-0 after:content-['']">{orderNumber(order)}</Link></td>
              <td className={cell}>{orderDate(order.createdAt)}<OrderTimingBadge timing={order.orderGroup} /></td>
              <td className={cell}>{orderStatuses[order.status] || order.status}</td>
              <td className={cell}>{itemCount(order.items.length)}</td>
            </tr>;
          })}
        </MerchantTable>}
      {list.data && <div className="flex flex-wrap items-center justify-between gap-2 border-t border-brand-border p-3 text-sm">
        <Button variant="secondary" disabled={!list.data.pagination.hasPreviousPage} onClick={() => navigate({ page: String(page - 1) })}>السابق</Button>
        <span role="status">{list.data.pagination.totalOrders} طلب مطابق · صفحة {list.data.pagination.page} من {Math.max(1, list.data.pagination.totalPages)}{list.isFetching && ' · جارٍ التحديث'}</span>
        <Button variant="secondary" disabled={!list.data.pagination.hasNextPage} onClick={() => navigate({ page: String(page + 1) })}>التالي</Button>
      </div>}
    </section>}
  </>;
}


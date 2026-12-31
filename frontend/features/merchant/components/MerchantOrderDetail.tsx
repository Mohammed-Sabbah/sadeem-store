'use client';

import { CustomerOrderNote } from '@/features/orders/components/CustomerOrderNote';
import { OrderTimingBadge } from '@/features/orders/components/OrderTimingBadge';
import { useEffect, useRef, useState } from 'react';
import { formatOrderVariant } from '@/shared/lib/variantDisplay';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { orderService } from '@/features/orders/services/order.service';
import type { BackendOrderItem } from '@/features/orders/types/order.types';
import { useMerchantOrder, useRefreshMerchantOrders } from '../queries/useMerchantOrders';
import { useMerchantProfileQuery } from '../queries/useMerchantQueries';
import RestaurantOrderActions from './RestaurantOrderActions';
import { reconcileMerchantOrder } from './reconcileMerchantOrder';
import { canApologizeForItem, orderDeliverySection, orderFinancialDisplay, orderMoney, orderNumber, orderSummary } from './merchantOrderDisplay';

const state = 'px-4 py-12 text-center leading-[1.8] text-brand-muted';

export default function MerchantOrderDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const validId = /^[a-f\d]{24}$/i.test(id);
  const detail = useMerchantOrder(id, validId);
  const profile = useMerchantProfileQuery();
  const refresh = useRefreshMerchantOrders();
  const [target, setTarget] = useState<{ orderId: string; item: BackendOrderItem } | null>(null);
  const [busy, setBusy] = useState(false);
  const mutationLock = useRef(false);
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; message: string } | null>(null);
  const mounted = useRef(false);
  const confirmation = useRef<HTMLDivElement>(null);
  const detailBody = useRef<HTMLDivElement>(null);
  const wasConfirming = useRef(false);
  const restoreItem = useRef<string | null>(null);
  const itemButtons = useRef(new Map<string, HTMLButtonElement>());
  useEffect(() => {
    if (target) { wasConfirming.current = true; confirmation.current?.focus(); }
    else if (wasConfirming.current) {
      wasConfirming.current = false;
      const button = restoreItem.current && itemButtons.current.get(restoreItem.current);
      if (button && !button.disabled) button.focus(); else detailBody.current?.focus();
      restoreItem.current = null;
    }
  }, [target]);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  function backFromConfirmation() {
    restoreItem.current = target?.item.variantId || null;
    setTarget(null);
  }

  async function reconcile(result: { success: boolean; message?: string }) {
    // Every outcome can be stale: a conflict or a lost response may follow a commit.
    const outcome = await reconcileMerchantOrder(result, refresh, () => detail.refetch({ cancelRefetch: false }));
    if (!mounted.current) return;
    setNeedsRefresh(outcome.needsRefresh);
    setFeedback(outcome.feedback);
  }

  async function retryRefresh() {
    const fresh = await detail.refetch();
    if (mounted.current && fresh.isSuccess) {
      setNeedsRefresh(false);
      setFeedback(null);
    }
  }

  function startMutation() {
    if (mutationLock.current || needsRefresh || detail.isError || detail.isFetching) return false;
    mutationLock.current = true;
    setBusy(true);
    setFeedback(null);
    return true;
  }

  async function finishRestaurantMutation(result: { success: boolean; message?: string }) {
    try { await reconcile(result); }
    finally {
      mutationLock.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  async function cancelItem() {
    if (!target || !startMutation()) return;
    const { orderId, item } = target;
    try {
      const current = detail.data?.items.find(candidate => candidate.variantId === item.variantId);
      let result: { success: boolean; message?: string };
      try {
        result = detail.data && current && canApologizeForItem(detail.data.status, current.status)
          ? await orderService.cancelOrderItem(orderId, item.variantId)
          : { success: false, message: 'تغيرت حالة الصنف أو الطلب' };
      } catch {
        result = { success: false, message: 'تعذر تأكيد العملية' };
      }
      await reconcile(result);
    } finally {
      mutationLock.current = false;
      if (mounted.current) {
        setBusy(false);
        setTarget(null);
      }
    }
  }

  const order = detail.data;
  const delivery = order ? orderDeliverySection(order) : { recipient: '', detailed: '', area: '' };
  const summary = order ? orderSummary(order) : undefined;
  const financial = order ? orderFinancialDisplay(order) : null;
  return <Drawer isOpen onClose={() => { if (!mutationLock.current) { if (target) backFromConfirmation(); else onClose(); } }}
    title={target ? 'الاعتذار عن توفير الصنف' : order ? `طلب ${orderNumber(order)}` : 'تفاصيل الطلب'}
    description={target ? undefined : summary}
    size={target ? 'sm' : 'md'}
    containFocus dismissOnBackdrop={!busy} showCloseButton={!busy} className="[&_button]:min-h-11 [&_button]:min-w-11"
    footer={target ? <div className="flex gap-2">
      <Button variant="outline" className="flex-1" disabled={busy} onClick={backFromConfirmation}>تراجع</Button>
      <Button variant="danger" className="flex-1" disabled={busy || needsRefresh || detail.isError || detail.isFetching} onClick={() => void cancelItem()}>{busy ? 'جارٍ التنفيذ…' : 'تأكيد الاعتذار'}</Button>
    </div> : <div className="space-y-2">
      {/* Keep actions mounted during background refetches (polling) so their
          loading/confirmation state is not lost; the fetching indicator above
          already signals the refresh. */}
      {order && (profile.data?.storeType === 'restaurant' || order.storeType === 'restaurant') && <RestaurantOrderActions order={order} disabled={busy || needsRefresh || detail.isError || detail.isFetching} onStart={startMutation} onSettled={finishRestaurantMutation} />}
      {needsRefresh && !detail.isError && <Button variant="secondary" disabled={detail.isFetching} onClick={() => void retryRefresh()}>تحديث حالة الطلب</Button>}
      <Button variant="secondary" className="w-full" disabled={busy} onClick={onClose}>إغلاق</Button>
    </div>}>
    {target ? <div ref={confirmation} tabIndex={-1} role="group" aria-label="تأكيد الاعتذار عن الصنف" className="space-y-2 text-sm leading-6 text-brand-muted">
      <p className="m-0">هل تريد الاعتذار عن توفير «{target.item.productTitle}»؟</p><p className="m-0">تُعالج قيمة الصنف وفق إجراءات إلغاء الطلب.</p>
    </div> : !validId ? <div className={state} role="alert">معرّف الطلب غير صالح.</div>
      : detail.isLoading ? <div className={state} role="status">جارٍ تحميل الطلب…</div>
      : detail.isError || !order ? <div className={state} role="alert">
        <p>تعذر تحميل الطلب أو الوصول إليه.</p>
        <Button variant="secondary" disabled={detail.isFetching} onClick={() => void retryRefresh()}>إعادة المحاولة</Button>
      </div> : <div ref={detailBody} tabIndex={-1} className="space-y-4">
        {feedback && <p role={feedback.type === 'error' ? 'alert' : 'status'} className="m-0 rounded-lg border border-brand-border bg-brand-surface-alt p-3 text-xs">{feedback.message}</p>}
        {detail.isFetching && <p role="status" className="m-0 text-xs text-brand-muted">جارٍ التحديث…</p>}
        <OrderTimingBadge timing={order.orderGroup} />
        <CustomerOrderNote note={order.customerNote} />
        <section aria-labelledby="order-items-heading">
          <h2 id="order-items-heading" className="m-0 text-sm font-black text-brand-dark">أصناف الطلب</h2>
          <ul className="m-0 mt-1 list-none divide-y divide-brand-border p-0">
            {order.items.map((item, index) => <li key={item._id || `${item.variantId}-${index}`} className="py-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <strong className={`block break-words text-sm ${item.status === 'inActive' ? 'text-brand-muted line-through' : 'text-brand-dark'}`}>{item.productTitle}</strong>
                  {item.variantDetails && <p className="m-0 mt-0.5 break-words text-xs leading-5 text-brand-muted empty:hidden">{formatOrderVariant(item.variantDetails, order.storeType ?? profile.data?.storeType)}</p>}
                  <p className="m-0 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-brand-muted">
                    <span className="tabular-nums">{item.quantity} × {orderMoney(item.unitPrice)}</span>
                    {item.status === 'inActive' && <span className="font-bold text-brand-rose">تم الاعتذار</span>}
                  </p>
                </div>
                <strong className="shrink-0 text-sm tabular-nums text-brand-dark">{orderMoney(item.subtotal)}</strong>
              </div>
              {canApologizeForItem(order.status, item.status) && <div className="mt-1.5 flex justify-end">
                <Button ref={element => { if (element) itemButtons.current.set(item.variantId, element); else itemButtons.current.delete(item.variantId); }} disabled={detail.isFetching || needsRefresh || busy} variant="danger" size="sm" className="focus-visible:outline-brand-rose!" aria-label={`الاعتذار عن الصنف ${item.productTitle}`} onClick={() => {
                  setFeedback(null); setTarget({ orderId: order._id, item });
                }}>اعتذار عن الصنف</Button>
              </div>}
            </li>)}
          </ul>
          <div className="flex items-center justify-between gap-3 border-t border-brand-border pt-3">
            <span className="text-sm font-black text-brand-dark">مجموع الأصناف قبل العمولة</span>
            <strong className="text-lg tabular-nums text-brand-primary-hover">{orderMoney(order.subtotal)}</strong>
          </div>
        </section>
        <section aria-labelledby="order-financial-heading" className="border-t border-brand-border pt-4">
          <h2 id="order-financial-heading" className="m-0 text-sm font-black">مستحقات المتجر</h2>
          {financial ? <dl className="m-0 mt-2 space-y-1.5 text-sm">
            <div className="flex justify-between gap-3"><dt>نسبة عمولة المنصة</dt><dd className="m-0">{financial.rate}%</dd></div>
            <div className="flex justify-between gap-3"><dt>عمولة المنصة</dt><dd className="m-0">{orderMoney(financial.commission)}</dd></div>
            <div className="flex justify-between gap-3"><dt>صافي مستحقاتك{financial.pending ? ' (معلّق)' : ''}</dt><dd className="m-0">{orderMoney(financial.net)}</dd></div>
          </dl> : <p className="mb-0 text-sm text-brand-muted">البيانات المالية غير متاحة لهذا الطلب.</p>}
        </section>
        <section aria-labelledby="order-delivery-heading" className="border-t border-brand-border pt-4">
          <h2 id="order-delivery-heading" className="m-0 text-sm font-black text-brand-dark">عنوان التسليم</h2>
          <dl className="m-0 mt-2 space-y-1.5 text-[13px]">
            <div className="flex gap-2">
              <dt className="w-[4.25rem] shrink-0 text-brand-muted">المستلم</dt>
              <dd className="m-0 min-w-0 break-words font-bold text-brand-dark">{delivery.recipient}</dd>
            </div>
            <div className="flex gap-2">
              <dt className="w-[4.25rem] shrink-0 text-brand-muted">العنوان</dt>
              <dd className="m-0 min-w-0 break-words leading-6 text-brand-dark">
                {delivery.detailed || '—'}
                {delivery.area && <span className="mt-0.5 block text-xs leading-5 text-brand-muted">{delivery.area}</span>}
              </dd>
            </div>
          </dl>
        </section>
      </div>}
  </Drawer>;
}

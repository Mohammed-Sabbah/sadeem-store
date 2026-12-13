'use client';

import { Suspense, useEffect, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import MerchantOrderDetail from './MerchantOrderDetail';
import MerchantOrderList from './MerchantOrderList';

function OrdersContent() {
  const params = useSearchParams();
  const router = useRouter();
  const openedFromList = useRef(false);
  const raw = params.toString();
  const id = params.get('orderId') || '';
  useEffect(() => { if (!id) openedFromList.current = false; }, [id]);
  const back = new URLSearchParams(raw);
  back.delete('orderId');
  const returnHref = `/merchant/orders${back.size ? `?${back}` : ''}`;
  function close() {
    if (openedFromList.current) {
      openedFromList.current = false;
      router.back();
    } else {
      router.replace(returnHref, { scroll: false });
    }
  }
  return <div dir="rtl" className="mx-auto max-w-[1500px] text-brand-dark">
    <MerchantOrderList raw={raw} onOpen={() => { openedFromList.current = true; }} />
    {id && <MerchantOrderDetail key={id} id={id} onClose={close} />}
  </div>;
}

export default function MerchantOrders() {
  return <Suspense fallback={<div role="status">جارٍ تحميل الطلبات…</div>}><OrdersContent /></Suspense>;
}

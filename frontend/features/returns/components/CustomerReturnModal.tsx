'use client';

import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/components/ui/toast';
import { returnRequestService } from '../services/returnRequest.service';
import type { ReturnReason, ReturnRequestType } from '../types/return.types';
import { RETURN_REASON_LABELS } from '../types/return.types';
import type { BackendOrder } from '@/features/orders/types/order.types';

interface CustomerReturnModalProps {
  subOrders: BackendOrder[];
  onClose: () => void;
}

export function CustomerReturnModal({ subOrders, onClose }: CustomerReturnModalProps) {
  const toast = useToast();
  const queryClient = useQueryClient();

  const eligibleOrders = subOrders.filter(
    (o) =>
      o.status === 'delivered' &&
      o.storeType !== 'restaurant' &&
      o.storeId?.storeType !== 'restaurant'
  );

  const [selectedOrderId, setSelectedOrderId] = useState<string>(eligibleOrders[0]?._id || '');
  const selectedOrder = eligibleOrders.find((o) => o._id === selectedOrderId) || eligibleOrders[0];

  const [type, setType] = useState<ReturnRequestType>('return');
  const [reason, setReason] = useState<ReturnReason>('damaged');
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>(() =>
    selectedOrder?.items
      ?.filter((i) => i.status === 'active' && Boolean(i._id))
      .map((i) => String(i._id)) || []
  );
  const [customerNote, setCustomerNote] = useState('');

  const mutation = useMutation({
    mutationFn: () => {
      if (!selectedOrder) throw new Error('لا يوجد طلب مؤهل');
      const items = selectedOrder.items
        .filter((i) => Boolean(i._id) && selectedItemIds.includes(String(i._id)))
        .map((i) => ({ orderItemId: String(i._id), quantity: i.quantity }));
      return returnRequestService.createReturnRequest({
        orderId: selectedOrder._id,
        type,
        reason,
        customerNote,
        items,
      });
    },
    onSuccess: () => {
      toast.success('تم إرسال طلب الترجيع / الاستبدال بنجاح وستتم مراجعته من الإدارة');
      void queryClient.invalidateQueries({ queryKey: ['my', 'returns'] });
      onClose();
    },
    onError: (err: Error) => toast.error(err.message || 'تعذر إرسال الطلب'),
  });

  if (eligibleOrders.length === 0) {
    return (
      <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl border border-[var(--brand-border)] max-w-md w-full p-6 space-y-4 text-right">
          <h3 className="text-base font-black text-[var(--brand-dark)] m-0">تنبيه بخصوص الترجيع والاستبدال</h3>
          <p className="text-xs text-[var(--brand-muted)] leading-relaxed m-0">
            طلبات المطاعم والأطعمة لا تشمل الترجيع أو الاستبدال أو التعويض بعد التسليم.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="w-full h-10 rounded-xl bg-[var(--brand-primary)] text-white text-xs font-black cursor-pointer"
          >
            إغلاق
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl border border-[var(--brand-border)] max-w-lg w-full p-6 space-y-4 text-right max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-[var(--brand-border)] pb-3">
          <h3 className="text-base font-black text-[var(--brand-dark)] m-0">طلب ترجيع أو استبدال (خلال 24 ساعة)</h3>
          <button type="button" onClick={onClose} className="text-xs font-bold text-[var(--brand-muted)] cursor-pointer">
            إغلاق
          </button>
        </div>

        <div className="bg-sky-50 border border-sky-200 rounded-xl p-3 text-[11px] text-sky-900 leading-relaxed">
          <strong>توضيح مهم:</strong> إذا كان الخطأ من المتجر (تالف/مخالف)، لا تدفع رسوم توصيل ويُخصم أجر السائق (70%) من التاجر. أما إذا كان الطلب برغبة شخصية، فتُخصم رسوم التوصيل من المبلغ المسترد.
        </div>

        {eligibleOrders.length > 1 && (
          <div>
            <label className="block text-xs font-bold mb-1">اختر المتجر</label>
            <select
              value={selectedOrderId}
              onChange={(e) => {
                const nextId = e.target.value;
                setSelectedOrderId(nextId);
                const nextOrder = eligibleOrders.find((o) => o._id === nextId);
                setSelectedItemIds(
                  nextOrder?.items
                    ?.filter((i) => i.status === 'active' && Boolean(i._id))
                    .map((i) => String(i._id)) || []
                );
              }}
              className="w-full h-10 px-3 rounded-xl border border-[var(--brand-border)] text-xs font-bold"
            >
              {eligibleOrders.map((o) => (
                <option key={o._id} value={o._id}>
                  {o.storeId?.name || 'متجر'} ({o.orderNumber || o._id.slice(-6)})
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setType('return')}
            className={`h-10 rounded-xl border text-xs font-black cursor-pointer ${
              type === 'return'
                ? 'bg-[var(--brand-primary)] text-white border-[var(--brand-primary)]'
                : 'bg-white text-[var(--brand-dark)] border-[var(--brand-border)]'
            }`}
          >
            ترجيع واسترداد
          </button>
          <button
            type="button"
            onClick={() => setType('exchange')}
            className={`h-10 rounded-xl border text-xs font-black cursor-pointer ${
              type === 'exchange'
                ? 'bg-[var(--brand-primary)] text-white border-[var(--brand-primary)]'
                : 'bg-white text-[var(--brand-dark)] border-[var(--brand-border)]'
            }`}
          >
            استبدال منتج
          </button>
        </div>

        <div>
          <label className="block text-xs font-bold mb-1">السبب</label>
          <select
            value={reason}
            onChange={(e) => setReason(e.target.value as ReturnReason)}
            className="w-full h-10 px-3 rounded-xl border border-[var(--brand-border)] text-xs font-bold"
          >
            {Object.entries(RETURN_REASON_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </div>

        {selectedOrder && (
          <div className="space-y-1.5">
            <label className="block text-xs font-bold">الأصناف</label>
            {selectedOrder.items
              .filter((i) => i.status === 'active' && Boolean(i._id))
              .map((item) => {
                const itemId = String(item._id);
                const checked = selectedItemIds.includes(itemId);
                return (
                  <label
                    key={itemId}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-[var(--brand-border)] text-xs cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedItemIds((prev) => [...prev, itemId]);
                          } else {
                            setSelectedItemIds((prev) => prev.filter((id) => id !== itemId));
                          }
                        }}
                      />
                      <span>{item.productTitle} × {item.quantity}</span>
                    </span>
                    <strong>{item.subtotal} ₪</strong>
                  </label>
                );
              })}
          </div>
        )}

        <div>
          <label className="block text-xs font-bold mb-1">ملاحظات إضافية</label>
          <textarea
            rows={2}
            value={customerNote}
            onChange={(e) => setCustomerNote(e.target.value)}
            placeholder="اشرح المشكلة أو المقاس المطلوب للاستبدال..."
            className="w-full p-2.5 rounded-xl border border-[var(--brand-border)] text-xs"
          />
        </div>

        <button
          type="button"
          disabled={mutation.isPending || selectedItemIds.length === 0}
          onClick={() => mutation.mutate()}
          className="w-full h-11 rounded-xl bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-xs font-black cursor-pointer disabled:opacity-50"
        >
          {mutation.isPending ? 'جارٍ الإرسال...' : 'إرسال الطلب للإدارة'}
        </button>
      </div>
    </div>
  );
}

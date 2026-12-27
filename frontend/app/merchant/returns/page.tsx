'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/components/ui/toast';
import { returnRequestService } from '@/features/returns/services/returnRequest.service';
import {
  RETURN_REASON_LABELS,
  RETURN_STATUS_LABELS,
  type ReturnRequestRecord,
} from '@/features/returns/types/return.types';

const formatPrice = (val: number) => (Number.isInteger(val) ? `${val} ₪` : `${val.toFixed(2)} ₪`);

export default function MerchantReturnsPage() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [noteById, setNoteById] = useState<Record<string, string>>({});

  const { data, isLoading } = useQuery({
    queryKey: ['merchant', 'returns'],
    queryFn: () => returnRequestService.getStoreReturnRequests({ limit: 50 }),
  });

  const respondMutation = useMutation({
    mutationFn: ({ id, decision, note }: { id: string; decision: 'approved' | 'disputed'; note?: string }) =>
      returnRequestService.respondToReturnRequest(id, { decision, note }),
    onSuccess: () => {
      toast.success('تم إرسال رد المتجر للإدارة');
      void queryClient.invalidateQueries({ queryKey: ['merchant', 'returns'] });
    },
    onError: (err: Error) => toast.error(err.message || 'تعذر إرسال الرد'),
  });

  const inspectMutation = useMutation({
    mutationFn: ({ id, passed, note }: { id: string; passed: boolean; note?: string }) =>
      returnRequestService.confirmInspection(id, { passed, note }),
    onSuccess: () => {
      toast.success('تم تسجيل نتيجة الفحص');
      void queryClient.invalidateQueries({ queryKey: ['merchant', 'returns'] });
    },
    onError: (err: Error) => toast.error(err.message || 'تعذر تسجيل الفحص'),
  });

  const requests: ReturnRequestRecord[] = data?.requests || [];

  return (
    <div className="space-y-5 text-right">
      <div>
        <h1 className="text-xl font-black text-brand-dark m-0">طلبات الاستبدال والترجيع</h1>
        <p className="text-xs text-brand-muted mt-1 m-0">
          تُراجع الطلبات خلال 24 ساعة من التسليم. إذا كان الخطأ من المتجر، يتحمل المتجر أجر السائق فقط (70% من التوصيل) وتتنازل سديم عن نسبتها (30%).
        </p>
      </div>

      {isLoading ? (
        <div className="bg-white border border-brand-border rounded-2xl p-8 text-center text-xs text-brand-muted">
          جارٍ التحميل...
        </div>
      ) : requests.length === 0 ? (
        <div className="bg-white border border-brand-border rounded-2xl p-10 text-center text-sm text-brand-muted">
          لا توجد طلبات استبدال أو ترجيع على متجرك حالياً.
        </div>
      ) : (
        <div className="grid gap-4">
          {requests.map((req) => {
            const statusMeta = RETURN_STATUS_LABELS[req.status];
            const order = typeof req.orderId === 'object' ? req.orderId : null;
            const note = noteById[req._id] || '';

            return (
              <div key={req._id} className="bg-white border border-brand-border rounded-2xl p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-black text-sm text-brand-dark">{req.returnNumber}</span>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-brand-bg border border-brand-border">
                      {req.type === 'exchange' ? 'استبدال' : 'ترجيع'}
                    </span>
                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${statusMeta.tone}`}>
                      {statusMeta.label}
                    </span>
                  </div>
                  <span className="text-xs text-brand-muted">الطلب: <strong>{order?.orderNumber || '—'}</strong></span>
                </div>

                <div className="text-xs text-brand-dark space-y-1">
                  <div><strong>السبب:</strong> {RETURN_REASON_LABELS[req.reason]}</div>
                  {req.customerNote && <div><strong>ملاحظة الزبون:</strong> {req.customerNote}</div>}
                  <div className="flex flex-wrap gap-2 pt-1">
                    {req.items.map((it, i) => (
                      <span key={i} className="px-2.5 py-1 rounded-lg bg-brand-bg text-xs">
                        {it.productTitle} × {it.quantity} ({formatPrice(it.grossAmount)})
                      </span>
                    ))}
                  </div>
                </div>

                {req.status === 'requested' && (
                  <div className="border-t border-brand-border pt-3 space-y-2">
                    <input
                      type="text"
                      value={note}
                      onChange={(e) => setNoteById((p) => ({ ...p, [req._id]: e.target.value }))}
                      placeholder="أضف ملاحظة للإدارة (اختياري)..."
                      className="w-full h-9 px-3 rounded-xl border border-brand-border text-xs"
                    />
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={respondMutation.isPending}
                        onClick={() => respondMutation.mutate({ id: req._id, decision: 'approved', note })}
                        className="h-9 px-4 rounded-xl bg-brand-primary text-white text-xs font-bold cursor-pointer"
                      >
                        موافقة مبدئية
                      </button>
                      <button
                        type="button"
                        disabled={respondMutation.isPending}
                        onClick={() => respondMutation.mutate({ id: req._id, decision: 'disputed', note })}
                        className="h-9 px-4 rounded-xl bg-orange-600 text-white text-xs font-bold cursor-pointer"
                      >
                        اعتراض / تحويل للإدارة
                      </button>
                    </div>
                  </div>
                )}

                {['approved', 'pickup_in_progress'].includes(req.status) && (
                  <div className="border-t border-brand-border pt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={inspectMutation.isPending}
                      onClick={() => inspectMutation.mutate({ id: req._id, passed: true, note })}
                      className="h-9 px-4 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                    >
                      تأكيد استلام القطعة سليمة
                    </button>
                    <button
                      type="button"
                      disabled={inspectMutation.isPending}
                      onClick={() => inspectMutation.mutate({ id: req._id, passed: false, note })}
                      className="h-9 px-4 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer"
                    >
                      إبلاغ الإدارة بتلف القطعة المرتجعة
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

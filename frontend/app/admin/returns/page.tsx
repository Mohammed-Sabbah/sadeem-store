'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/components/ui/toast';
import { BrandLoader } from '@/components/ui/BrandLoader';
import { returnRequestService } from '@/features/returns/services/returnRequest.service';
import {
  RETURN_REASON_LABELS,
  RETURN_STATUS_LABELS,
  type ReturnFaultParty,
  type ReturnRequestRecord,
} from '@/features/returns/types/return.types';

const formatPrice = (val: number) => (Number.isInteger(val) ? `${val} ₪` : `${val.toFixed(2)} ₪`);

export default function AdminReturnsPage() {
  const queryClient = useQueryClient();
  const toast = useToast();

  const [statusFilter, setStatusFilter] = useState<string>('');
  const [typeFilter, setTypeFilter] = useState<string>('');
  const [selected, setSelected] = useState<ReturnRequestRecord | null>(null);

  const [faultParty, setFaultParty] = useState<ReturnFaultParty>('merchant');
  const [deliveryFee, setDeliveryFee] = useState<string>('15');
  const [refundTarget, setRefundTarget] = useState<'storeCredit' | 'withdrawable'>('storeCredit');
  const [adminNote, setAdminNote] = useState<string>('');

  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'returns', statusFilter, typeFilter],
    queryFn: () =>
      returnRequestService.getAdminReturnRequests({
        status: statusFilter || undefined,
        type: typeFilter || undefined,
        limit: 50,
      }),
  });

  const openReviewModal = (req: ReturnRequestRecord) => {
    setSelected(req);
    setFaultParty(req.adminDecision?.faultParty || 'merchant');
    setDeliveryFee(String(req.financialBreakdown?.baseDeliveryFee ?? 15));
    setRefundTarget(req.financialBreakdown?.refundTarget || 'storeCredit');
    setAdminNote(req.adminDecision?.note || '');
  };

  const reviewMutation = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'approve' | 'reject' }) =>
      returnRequestService.reviewReturnRequest(id, {
        action,
        faultParty,
        baseDeliveryFee: Number(deliveryFee) || 0,
        refundTarget,
        note: adminNote,
      }),
    onSuccess: (updated) => {
      toast.success(updated.status === 'rejected' ? 'تم رفض الطلب' : 'تم اعتماد الطلب وتحديد التسوية المالية');
      setSelected(updated);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'returns'] });
    },
    onError: (err: Error) => toast.error(err.message || 'تعذر تحديث الطلب'),
  });

  const completeMutation = useMutation({
    mutationFn: (id: string) => returnRequestService.completeReturnRequest(id),
    onSuccess: (completed) => {
      toast.success('تم تنفيذ التسوية المالية وإغلاق الطلب بنجاح');
      setSelected(completed);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'returns'] });
    },
    onError: (err: Error) => toast.error(err.message || 'تعذر إغلاق الطلب مالياً'),
  });

  if (isLoading) {
    return <BrandLoader label="جارٍ تحميل طلبات الاستبدال والترجيع..." />;
  }

  const requests = data?.requests || [];

  // Live preview of the financial rule for the selected request
  const feeNum = Math.max(0, Number(deliveryFee) || 0);
  const driverShare = Number((feeNum * 0.7).toFixed(2));
  const platformShare = faultParty === 'merchant' ? 0 : Number((feeNum - driverShare).toFixed(2));
  const customerFeeDeduction = faultParty === 'merchant' ? 0 : feeNum;
  const merchantFeeDeduction = faultParty === 'merchant' ? driverShare : 0;

  return (
    <div className="space-y-6 text-right">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-black text-brand-dark m-0">إدارة الاستبدال والترجيع</h1>
          <p className="text-xs text-brand-muted mt-1 m-0">
            مراجعة طلبات الـ 24 ساعة، تحديد الطرف المسؤول، واعتماد التسويات المالية (خصم 70% أجر السائق فقط على التاجر عند خطئه).
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="h-10 px-3 rounded-xl border border-brand-border bg-white text-xs font-bold text-brand-dark"
          >
            <option value="">كل الأنواع</option>
            <option value="return">ترجيع</option>
            <option value="exchange">استبدال</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-10 px-3 rounded-xl border border-brand-border bg-white text-xs font-bold text-brand-dark"
          >
            <option value="">كل الحالات</option>
            <option value="requested">بانتظار المراجعة</option>
            <option value="merchant_approved">موافقة مبدئية من التاجر</option>
            <option value="merchant_disputed">اعتراض من التاجر</option>
            <option value="approved">معتمد من الإدارة</option>
            <option value="inspected">تم الفحص</option>
            <option value="completed">مكتمل</option>
            <option value="rejected">مرفوض</option>
          </select>
        </div>
      </div>

      {requests.length === 0 ? (
        <div className="bg-white border border-brand-border rounded-2xl p-10 text-center text-sm text-brand-muted">
          لا توجد طلبات استبدال أو ترجيع مطابقة للفلتر الحالي.
        </div>
      ) : (
        <div className="grid gap-3">
          {requests.map((req) => {
            const statusMeta = RETURN_STATUS_LABELS[req.status];
            const customer = typeof req.userId === 'object' ? req.userId : null;
            const store = typeof req.storeId === 'object' ? req.storeId : null;
            const order = typeof req.orderId === 'object' ? req.orderId : null;

            return (
              <div
                key={req._id}
                className="bg-white border border-brand-border rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 shadow-2xs"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-black text-sm text-brand-dark">{req.returnNumber}</span>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-brand-bg text-brand-dark border border-brand-border">
                      {req.type === 'exchange' ? 'استبدال' : 'ترجيع'}
                    </span>
                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${statusMeta.tone}`}>
                      {statusMeta.label}
                    </span>
                    {req.adminDecision?.faultParty && (
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
                        {req.adminDecision.faultParty === 'merchant' ? 'خطأ التاجر (خصم 70% سائق)' : 'قرار الزبون'}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-brand-muted flex flex-wrap gap-x-4 gap-y-1">
                    <span>الطلب: <strong>{order?.orderNumber || '—'}</strong></span>
                    <span>المتجر: <strong>{store?.name || '—'}</strong></span>
                    <span>الزبون: <strong>{customer?.name || '—'}</strong> ({customer?.phoneNumber || '—'})</span>
                    <span>السبب: <strong>{RETURN_REASON_LABELS[req.reason]}</strong></span>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="text-left">
                    <div className="text-xs text-brand-muted">صافي الأصناف</div>
                    <div className="text-sm font-black text-brand-dark">
                      {formatPrice(req.financialBreakdown?.netPaidItemsAmount || 0)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => openReviewModal(req)}
                    className="h-9 px-4 rounded-xl bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-black cursor-pointer transition-colors"
                  >
                    إدارة الطلب
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {selected && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-brand-border max-w-2xl w-full p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-brand-border pb-3">
              <div>
                <h2 className="text-base font-black text-brand-dark m-0">
                  إدارة الطلب {selected.returnNumber}
                </h2>
                <p className="text-xs text-brand-muted m-0 mt-0.5">
                  {selected.type === 'exchange' ? 'طلب استبدال' : 'طلب ترجيع'} · {RETURN_REASON_LABELS[selected.reason]}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="h-8 px-3 rounded-lg border border-brand-border text-xs font-bold cursor-pointer"
              >
                إغلاق
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <div className="font-bold text-brand-dark">الأصناف المطلوب إرجاعها:</div>
              {selected.items.map((it, idx) => (
                <div key={idx} className="flex justify-between bg-brand-bg p-2.5 rounded-xl">
                  <span>{it.productTitle} {it.variantDetails ? `(${it.variantDetails})` : ''} × {it.quantity}</span>
                  <strong>{formatPrice(it.netPaidAmount)}</strong>
                </div>
              ))}
              {selected.customerNote && (
                <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-3 text-brand-dark">
                  <strong>ملاحظة الزبون:</strong> {selected.customerNote}
                </div>
              )}
              {selected.merchantResponse?.status !== 'pending' && (
                <div className="bg-sky-50 border border-sky-200 rounded-xl p-3 text-brand-dark">
                  <strong>رد التاجر ({selected.merchantResponse.status === 'approved' ? 'موافق' : 'معترض'}):</strong>{' '}
                  {selected.merchantResponse.note || 'بدون ملاحظات'}
                </div>
              )}
              {selected.images?.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {selected.images.map((img, i) => (
                    <a key={i} href={img.url} target="_blank" rel="noreferrer" className="block w-16 h-16 rounded-lg overflow-hidden border border-brand-border">
                      <img src={img.url} alt="صورة إثبات" className="w-full h-full object-cover" />
                    </a>
                  ))}
                </div>
              )}
            </div>

            {['requested', 'merchant_approved', 'merchant_disputed'].includes(selected.status) && (
              <div className="space-y-4 border-t border-brand-border pt-4">
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-brand-dark mb-1">الطرف المسؤول</label>
                    <select
                      value={faultParty}
                      onChange={(e) => setFaultParty(e.target.value as ReturnFaultParty)}
                      className="w-full h-10 px-3 rounded-xl border border-brand-border text-xs font-bold"
                    >
                      <option value="merchant">خطأ التاجر (التاجر يدفع 70% أجر السائق فقط)</option>
                      <option value="customer">قرار الزبون (الزبون يدفع 100% التوصيل)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-brand-dark mb-1">رسوم التوصيل (شيكل)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.5"
                      value={deliveryFee}
                      onChange={(e) => setDeliveryFee(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-brand-border text-xs font-bold"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-brand-dark mb-1">جهة الاسترداد للزبون</label>
                  <select
                    value={refundTarget}
                    onChange={(e) => setRefundTarget(e.target.value as 'storeCredit' | 'withdrawable')}
                    className="w-full h-10 px-3 rounded-xl border border-brand-border text-xs font-bold"
                  >
                    <option value="storeCredit">رصيد شراء بالمحفظة (Store Credit)</option>
                    <option value="withdrawable">رصيد قابل للسحب (Withdrawable)</option>
                  </select>
                </div>

                <div className="bg-brand-bg rounded-xl p-3 text-xs space-y-1">
                  <div className="font-black text-brand-dark">معاينة التوزيع المالي للتوصيل:</div>
                  <div>أجر السائق (70%): <strong>{formatPrice(driverShare)}</strong></div>
                  <div>نسبة سديم (30%): <strong>{formatPrice(platformShare)}</strong> {faultParty === 'merchant' && '(مُعفاة لأن الخطأ على التاجر)'}</div>
                  <div>خصم التوصيل على الزبون: <strong>{formatPrice(customerFeeDeduction)}</strong></div>
                  <div>خصم التوصيل على التاجر: <strong>{formatPrice(merchantFeeDeduction)}</strong></div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-brand-dark mb-1">ملاحظة الإدارة</label>
                  <textarea
                    rows={2}
                    value={adminNote}
                    onChange={(e) => setAdminNote(e.target.value)}
                    placeholder="اكتب سبب القبول أو الرفض..."
                    className="w-full p-2.5 rounded-xl border border-brand-border text-xs"
                  />
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={reviewMutation.isPending}
                    onClick={() => reviewMutation.mutate({ id: selected._id, action: 'approve' })}
                    className="h-10 px-5 rounded-xl bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-black cursor-pointer"
                  >
                    اعتماد الطلب
                  </button>
                  <button
                    type="button"
                    disabled={reviewMutation.isPending}
                    onClick={() => reviewMutation.mutate({ id: selected._id, action: 'reject' })}
                    className="h-10 px-5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black cursor-pointer"
                  >
                    رفض الطلب
                  </button>
                </div>
              </div>
            )}

            {['approved', 'pickup_in_progress', 'inspected'].includes(selected.status) && (
              <div className="border-t border-brand-border pt-4 space-y-3">
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-xs space-y-1">
                  <div className="font-black text-emerald-900">التسوية المالية الجاهزة للتنفيذ:</div>
                  <div>المبلغ المسترد لمحفظة الزبون: <strong>{formatPrice(selected.financialBreakdown.customerRefundAmount)}</strong></div>
                  <div>الخصم على التاجر (أرباح + توصيل): <strong>{formatPrice(selected.financialBreakdown.storeNetDeduction)}</strong></div>
                </div>
                <button
                  type="button"
                  disabled={completeMutation.isPending}
                  onClick={() => completeMutation.mutate(selected._id)}
                  className="w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black cursor-pointer"
                >
                  تنفيذ التسوية المالية وإغلاق الطلب نهائياً
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

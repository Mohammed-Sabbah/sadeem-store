'use client';

import React, { useEffect, useRef, useState } from 'react';
import { generateIdempotencyKey } from '@/shared/lib/coreApi';
import { useQuery } from '@tanstack/react-query';
import { getStorePayoutAccounts } from '@/shared/lib/storePayoutAccounts';
import { providerById, maskedAccountNumber } from '@/features/merchant/components/merchantPayoutAccounts';
import Link from 'next/link';
import type { AdminStoreItem } from '../types/admin.types';
import {
  useAdminStoreBalanceQuery,
  useAdminStorePayoutMutation,
} from '../queries/useAdminQueries';

function StoreDestinations({ storeId }: { storeId: string }) {
  const [visible, setVisible] = useState(false);
  const query = useQuery({
    queryKey: ['admin', 'stores', storeId, 'payout-accounts'],
    queryFn: () => getStorePayoutAccounts(storeId, true),
    enabled: visible,
    gcTime: 0,
    retry: false,
  });
  return <div className="text-xs">
    <button type="button" className="min-h-11 underline" aria-expanded={visible}
      onClick={() => setVisible(!visible)}>{visible ? 'إخفاء' : 'عرض'} حسابات استلام التاجر</button>
    {visible && (query.isFetching ? <p role="status">جارٍ التحميل…</p>
      : query.isError ? <button type="button" onClick={() => void query.refetch()}>تعذر التحميل، أعد المحاولة</button>
      : query.data?.accounts.length ? <ul>{query.data.accounts.map(account =>
        <li className="break-words py-1" key={account.transferProvider + account.accountNumber}>
          {providerById(account.transferProvider)?.name} · {account.accountName}
          <details><summary className="cursor-pointer">إظهار الرقم <bdi>{maskedAccountNumber(account.accountNumber)}</bdi></summary>
            <bdi dir="ltr">{account.accountNumber}</bdi></details>
        </li>)}</ul> : <p>لم يضف التاجر حساب استلام.</p>)}
  </div>;
}

interface AdminStoreDetailsModalProps {
  store: AdminStoreItem | null;
  isOpen: boolean;
  onClose: () => void;
  onApprove?: (storeId: string) => void;
  onReject?: (storeId: string) => void;
  isBusy?: boolean;
}

export const AdminStoreDetailsModal: React.FC<AdminStoreDetailsModalProps> = ({
  store,
  isOpen,
  onClose,
  onApprove,
  onReject,
  isBusy = false,
}) => {
  const [confirmAction, setConfirmAction] = useState<'reject' | null>(null);
  const [payoutAmount, setPayoutAmount] = useState('');

  const { data: balance = { pending: 0, available: 0 }, isLoading: isLoadingBalance } =
    useAdminStoreBalanceQuery(isOpen && store ? store._id : null);
  const payoutMutation = useAdminStorePayoutMutation();
  const payoutIdempRef = useRef<{ signature: string; key: string } | null>(null);

  const handleClose = () => {
    setConfirmAction(null);
    setPayoutAmount('');
    onClose();
  };

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setConfirmAction(null);
        setPayoutAmount('');
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !store) return null;

  const isPending = store.approveStatus === 'pending';
  const isApproved = store.approveStatus === 'approved';
  const isActive = store.status === 'active';
  const numericPayout = Number(payoutAmount);
  const hasDebt = (balance.debt ?? 0) > 0;
  const canPay =
    isApproved &&
    !hasDebt &&
    !payoutMutation.isPending &&
    Number.isFinite(numericPayout) &&
    numericPayout > 0 &&
    numericPayout <= balance.available;

  const handlePayoutSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canPay) return;
    const roundedAmount = Number(numericPayout.toFixed(2));
    const signature = `${store._id}:${roundedAmount}`;
    if (payoutIdempRef.current?.signature !== signature) {
      payoutIdempRef.current = { signature, key: generateIdempotencyKey() };
    }
    payoutMutation.mutate(
      { storeId: store._id, amount: roundedAmount, idempotencyKey: payoutIdempRef.current.key },
      {
        onSuccess: (res) => {
          if (res.success) {
            payoutIdempRef.current = null;
            setPayoutAmount('');
          }
        },
      }
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs select-none font-almarai"
      onClick={handleClose}
    >
      <div
        className="bg-brand-card rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-5 sm:p-6 space-y-5 shadow-2xl border border-brand-border text-right relative"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-brand-border/60 pb-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-13 h-13 rounded-2xl bg-brand-surface border border-brand-border overflow-hidden flex items-center justify-center font-black text-base text-brand-dark shrink-0">
              {store.logo ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img src={store.logo} alt={store.name} className="w-full h-full object-cover" />
              ) : (
                store.name.charAt(0)
              )}
            </div>
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base font-black text-brand-dark truncate m-0">
                  {store.name}
                </h3>
                {store.storeType === 'restaurant' && (
                  <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                    مطعم
                  </span>
                )}
              </div>
              {store.storeType === 'restaurant' && store.openingTime && store.closingTime && (
                <p className="text-[11px] font-bold text-brand-muted m-0">
                  ساعات العمل: <span className="font-mono" dir="ltr">{store.openingTime} - {store.closingTime}</span>
                </p>
              )}
              <div>
                {isPending ? (
                  <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-brand-primary-soft text-brand-primary border border-brand-primary-border">
                    طلب انضمام معلق
                  </span>
                ) : isActive ? (
                  <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-brand-trust-soft text-brand-trust border border-brand-trust/30">
                    متجر نشط
                  </span>
                ) : (
                  <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                    متجر متوقف مؤقتاً
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="إغلاق النافذة"
            className="w-8 h-8 rounded-xl border border-brand-border bg-brand-surface text-brand-muted hover:text-brand-dark flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            ✕
          </button>
        </div>

        {/* Store Details Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="bg-brand-surface/70 rounded-xl p-3 border border-brand-border/60 space-y-1.5">
            <span className="text-[11px] font-bold text-brand-muted block">صاحب المتجر</span>
            <span className="font-black text-sm text-brand-dark block">{store.ownerId?.name || 'غير محدد'}</span>

            {store.ownerId?.phoneNumber ? (
              <a
                href={`tel:${store.ownerId.phoneNumber}`}
                className="text-sm sm:text-base font-extrabold font-mono tracking-wide text-brand-primary hover:underline inline-block no-underline"
                dir="ltr"
              >
                {store.ownerId.phoneNumber}
              </a>
            ) : (
              <span className="text-sm font-bold text-brand-muted block" dir="ltr">
                بدون هاتف
              </span>
            )}
          </div>

          <div className="bg-brand-surface/70 rounded-xl p-3 border border-brand-border/60 space-y-1">
            <span className="text-[11px] font-bold text-brand-muted block">العنوان والتسجيل</span>
            <span className="font-black text-brand-trust block">{store.address?.city || 'غير محددة'}</span>
            <span className="text-[11px] text-brand-muted block">
              {store.address?.detailedAddress || 'العنوان التفصيلي غير مدخل'}
            </span>
            <span className="text-[11px] text-brand-muted block">
              التسجيل: {store.createdAt ? new Date(store.createdAt).toLocaleDateString('ar-EG') : 'غير محدد'}
            </span>
          </div>
        </div>

        {/* Live Store Balance & Payout Form (Approved Stores) */}
        {isApproved && (
          <div className="rounded-xl border border-brand-border bg-brand-surface/50 p-3.5 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-black text-brand-dark">مستحقات المتجر المالية</span>
              {isLoadingBalance && <span className="text-[11px] text-brand-muted">جارٍ التحديث...</span>}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
              <div className="rounded-lg bg-white border border-brand-border p-2.5">
                <span className="text-[11px] text-brand-muted block">جاهز للصرف</span>
                <strong className="text-base font-black text-brand-trust tabular-nums">
                  {balance.available.toFixed(2)} ₪
                </strong>
              </div>
              <div className="rounded-lg bg-white border border-brand-border p-2.5">
                <span className="text-[11px] text-brand-muted block">معلق / قيد الحماية</span>
                <strong className="text-base font-black text-brand-dark tabular-nums">
                  {balance.pending.toFixed(2)} ₪
                </strong>
              </div>
              <div className="rounded-lg bg-white border border-brand-border p-2.5">
                <span className="text-[11px] text-brand-muted block">مديونية متجر</span>
                <strong className={`text-base font-black tabular-nums ${(balance.debt ?? 0) > 0 ? 'text-rose-600' : 'text-brand-dark'}`}>
                  {(balance.debt ?? 0).toFixed(2)} ₪
                </strong>
              </div>
            </div>

            <StoreDestinations key={store._id} storeId={store._id} />
            {hasDebt && (
              <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-[11px] font-bold text-rose-700">
                الصرف موقوف: توجد مديونية متجر ({(balance.debt ?? 0).toFixed(2)} ₪) يجب تسويتها أولاً.
              </div>
            )}
            {balance.available > 0 && !hasDebt && (
              <form onSubmit={handlePayoutSubmit} className="flex items-center gap-2 pt-1">
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  max={balance.available}
                  value={payoutAmount}
                  onChange={(e) => setPayoutAmount(e.target.value)}
                  placeholder={`المبلغ (الحد ${balance.available.toFixed(2)} ₪)`}
                  className="flex-1 h-9 px-3 rounded-lg border border-brand-border bg-white text-xs font-bold text-brand-dark focus:outline-none focus:border-brand-primary"
                />
                <button
                  type="button"
                  onClick={() => setPayoutAmount(String(balance.available))}
                  className="h-9 px-2.5 rounded-lg border border-brand-border bg-white text-[11px] font-bold text-brand-primary hover:bg-brand-primary-soft cursor-pointer"
                >
                  الكل
                </button>
                <button
                  type="submit"
                  disabled={!canPay}
                  className="h-9 px-3.5 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-bold disabled:opacity-50 cursor-pointer transition-colors"
                >
                  {payoutMutation.isPending ? 'جارٍ الصرف...' : 'صرف دفعة'}
                </button>
              </form>
            )}
          </div>
        )}

        {/* Description if any */}
        {store.description && (
          <div className="space-y-1">
            <span className="text-[11px] font-bold text-brand-muted block">نبذة عن المتجر:</span>
            <p className="text-xs text-brand-dark bg-brand-surface/40 p-3 rounded-xl border border-brand-border/60 leading-relaxed m-0">
              {store.description}
            </p>
          </div>
        )}

        {/* Direct Link to Store Products */}
        <Link
          href={`/admin/products?storeId=${store._id}`}
          onClick={handleClose}
          className="flex items-center justify-center gap-2 w-full h-9 rounded-xl border border-brand-border bg-brand-surface hover:bg-brand-card text-xs font-bold text-brand-dark transition-all no-underline"
        >
          <span>عرض منتجات هذا المتجر</span>
          <span className="text-brand-muted text-[10px]">↗</span>
        </Link>

        {/* Actions Footer with Inline Confirmation */}
        <div className="pt-2 border-t border-brand-border/60">
          {confirmAction ? (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 space-y-2.5 text-xs">
              <p className="font-bold text-amber-900 m-0">
                تأكيد رفض طلب انضمام «{store.name}»؟
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => {
                    if (confirmAction === 'reject') onReject?.(store._id);
                    setConfirmAction(null);
                    handleClose();
                  }}
                  className="flex-1 h-8 rounded-lg bg-brand-dark text-white text-xs font-bold cursor-pointer"
                >
                  نعم، تأكيد
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmAction(null)}
                  className="px-3.5 h-8 rounded-lg bg-white border border-brand-border text-xs font-bold text-brand-dark cursor-pointer"
                >
                  تراجع
                </button>
              </div>
            </div>
          ) : isPending ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmAction('reject')}
                disabled={isBusy}
                className="flex-1 h-9 rounded-xl border border-brand-border text-xs font-bold text-brand-muted hover:text-red-600 hover:bg-red-50 transition-all cursor-pointer disabled:opacity-50"
              >
                رفض الطلب
              </button>
              <button
                type="button"
                onClick={() => {
                  onApprove?.(store._id);
                  handleClose();
                }}
                disabled={isBusy}
                className="flex-1 h-9 rounded-xl bg-brand-trust text-white text-xs font-black hover:bg-brand-trust/90 transition-all cursor-pointer disabled:opacity-50"
              >
                اعتماد وتفعيل المتجر
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};

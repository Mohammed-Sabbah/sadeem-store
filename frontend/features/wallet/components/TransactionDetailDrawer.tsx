'use client';

import React, { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Drawer } from '@/components/ui/drawer';
import { IconCheck, IconCopy, IconX, IconZoomIn } from '@/components/ui/icons';
import type { WalletTransactionItem } from '../types/wallet.types';
import { ReceiptPreviewModal } from './ReceiptPreviewModal';

interface TransactionDetailDrawerProps {
  transaction: WalletTransactionItem | null;
  onClose: () => void;
  onCancelTransaction: (id: string) => void;
  isCancelling?: boolean;
}

function TransactionDetailContent({
  transaction,
  onClose,
  onCancelTransaction,
  isCancelling = false,
}: {
  transaction: WalletTransactionItem;
  onClose: () => void;
  onCancelTransaction: (id: string) => void;
  isCancelling: boolean;
}) {
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const [receiptModalOpen, setReceiptModalOpen] = useState(false);
  const [copiedKey, setCopiedKey] = useState<'id' | 'ref' | null>(null);

  const isDeposit = transaction.type === 'deposit';
  const isWithdrawal = transaction.type === 'withdrawal';
  const isRefund = transaction.type === 'refund';
  const isPending = transaction.status === 'pending';
  const isRejected = transaction.status === 'rejected';
  const isApproved = transaction.status === 'approved' || transaction.status === 'completed';
  const isRefunded = transaction.status === 'refunded' || transaction.status === 'partially_refund';
  const isCancelled = transaction.status === 'cancelled';

  const handleConfirmCancel = () => {
    onCancelTransaction(transaction._id);
    setConfirmCancelOpen(false);
  };

  const handleCopy = async (text: string, target: 'id' | 'ref') => {
    try {
      if (navigator?.clipboard) {
        await navigator.clipboard.writeText(text);
        setCopiedKey(target);
        setTimeout(() => setCopiedKey(null), 1800);
      }
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  return (
    <>
      <Drawer
        isOpen
        onClose={onClose}
        size="md"
        description="تفاصيل العملية المالية"
        title={isDeposit ? 'طلب شحن محفظة (إيداع)' : isWithdrawal ? 'طلب سحب نقدي' : isRefund ? 'استرداد رصيد للمحفظة' : 'حركة مالية'}
        bodyClassName="space-y-4 select-text"
        footer={
          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[44px] rounded-[var(--radius-btn)] border border-[var(--brand-border)] bg-[var(--brand-surface)] text-[var(--brand-dark)] text-xs sm:text-sm font-bold hover:bg-[var(--brand-surface-alt)] active:scale-[0.98] transition-all cursor-pointer"
          >
            إغلاق
          </button>
        }
      >
        {/* Amount & Status Card */}
        <div className="bg-[var(--brand-bg)] rounded-[var(--radius-lg)] border border-[var(--brand-border)] p-4 text-center space-y-2.5">
          <span className="text-xs text-[var(--brand-muted)] block font-medium">
            المبلغ المحدد في العملية
          </span>
          <div className="text-2xl sm:text-3xl font-black text-[var(--brand-dark)] tracking-tight tabular-nums">
            <bdi>{transaction.amount}</bdi>{' '}
            <span className="text-base font-bold text-[var(--brand-primary)]">₪</span>
          </div>

          {transaction.requestedAmount && transaction.requestedAmount !== transaction.amount && (
            <div className="text-[11px] font-bold text-[var(--brand-warning)] bg-[var(--brand-warning-soft)] border border-[var(--brand-warning-border)] py-1.5 px-3 rounded-[var(--radius-sm)] inline-block text-right">
              تم تصحيح واعتماد المبلغ من قِبل إدارة سَدِيم (المبلغ المدخل عند الطلب: {transaction.requestedAmount} ₪)
            </div>
          )}

          {/* Unified Status Badge */}
          <div className="pt-0.5 flex justify-center">
            {isPending && (
              <Badge variant="warning" size="md">
                <span className="w-2 h-2 rounded-full bg-[var(--brand-warning)] animate-pulse" aria-hidden="true" />
                قيد مراجعة وتدقيق الإدارة
              </Badge>
            )}
            {isApproved && (
              <Badge variant="trust" size="md">
                <span className="w-2 h-2 rounded-full bg-[var(--brand-trust)]" aria-hidden="true" />
                معتمدة ومكتملة بنجاح
              </Badge>
            )}
            {isRejected && (
              <Badge variant="discount" size="md">
                <span className="w-2 h-2 rounded-full bg-[var(--brand-rose)]" aria-hidden="true" />
                تم رفض الطلب
              </Badge>
            )}
            {isRefunded && (
              <Badge variant="trust" size="md">
                <span className="w-2 h-2 rounded-full bg-[var(--brand-trust)]" aria-hidden="true" />
                {transaction.status === 'partially_refund' ? 'استرداد جزئي' : 'مستردة بالكامل'}
              </Badge>
            )}
            {isCancelled && (
              <Badge variant="neutral" size="md">
                ملغاة ذاتياً
              </Badge>
            )}
          </div>
        </div>

        {/* Rejection Reason Alert */}
        {isRejected && (
          <div
            role="alert"
            className="bg-[var(--brand-rose-soft)] border border-[var(--brand-rose-border)] rounded-[var(--radius-md)] p-3.5 space-y-1"
          >
            <span className="text-xs font-black text-[var(--brand-rose)] block">
              سبب رفض المعاملة من قِبل المدقق المالي:
            </span>
            <p className="text-xs text-[var(--brand-dark)] leading-relaxed m-0 font-medium">
              {transaction.rejectReason || 'لم يتم إرفاق تفاصيل إضافية للرفض. يرجى التواصل مع الدعم الفني للمزيد.'}
            </p>
          </div>
        )}

        {/* Payout Reference if Approved Withdrawal */}
        {isWithdrawal && transaction.referenceId && (
          <div className="bg-[var(--brand-trust-soft)] border border-[var(--brand-trust-border)] rounded-[var(--radius-md)] p-3 flex items-center justify-between gap-2 text-xs flex-wrap">
            <span className="text-[var(--brand-trust)] font-bold">رقم الحوالة المرجعي:</span>
            <div className="flex items-center gap-2">
              <bdi dir="ltr" className="tabular-nums font-black text-[var(--brand-dark)]">
                {transaction.referenceId}
              </bdi>
              <button
                type="button"
                onClick={() => handleCopy(transaction.referenceId!, 'ref')}
                aria-label="نسخ رقم الحوالة المرجعي"
                className="min-w-[36px] min-h-[36px] px-2 rounded-[var(--radius-chip)] border border-[var(--brand-trust-border)] bg-[var(--brand-surface)] text-[var(--brand-trust)] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                {copiedKey === 'ref' ? <IconCheck size={12} /> : <IconCopy size={12} />}
                <span>{copiedKey === 'ref' ? 'تم النسخ' : 'نسخ'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Key-Value Details List */}
        <div className="bg-[var(--brand-surface)] rounded-[var(--radius-md)] border border-[var(--brand-border)] divide-y divide-[var(--brand-border-subtle)] text-xs">
          {transaction.referenceId && (
            <div className="p-3 flex items-center justify-between gap-2">
              <span className="text-[var(--brand-muted)]">
                {isDeposit ? 'وسيلة / قناة التحويل' : 'رقم الحوالة المرجعي'}
              </span>
              <span className="font-bold text-[var(--brand-dark)] px-2.5 py-1 rounded-[var(--radius-chip)] bg-[var(--brand-bg)] border border-[var(--brand-border)] shadow-[var(--shadow-subtle)] text-xs tabular-nums">
                {transaction.referenceId}
              </span>
            </div>
          )}

          <div className="p-3 flex items-center justify-between gap-2">
            <span className="text-[var(--brand-muted)] shrink-0">رقم العملية الداخلي</span>
            <div className="flex items-center gap-1.5 min-w-0">
              <bdi
                dir="ltr"
                className="tabular-nums text-[var(--brand-dark)] font-bold select-all text-[11px] truncate"
              >
                {transaction._id}
              </bdi>
              <button
                type="button"
                onClick={() => handleCopy(transaction._id, 'id')}
                aria-label="نسخ رقم العملية"
                className="min-w-[34px] min-h-[34px] rounded-[var(--radius-chip)] border border-[var(--brand-border)] bg-[var(--brand-bg)] text-[var(--brand-muted)] hover:text-[var(--brand-dark)] inline-flex items-center justify-center shrink-0 cursor-pointer"
              >
                {copiedKey === 'id' ? (
                  <IconCheck size={13} className="text-[var(--brand-trust)]" />
                ) : (
                  <IconCopy size={13} />
                )}
              </button>
            </div>
          </div>

          <div className="p-3 flex items-center justify-between gap-2">
            <span className="text-[var(--brand-muted)]">تاريخ الإنشاء</span>
            <span className="text-[var(--brand-dark)] font-bold tabular-nums">
              {new Date(transaction.createdAt).toLocaleString('ar-EG', {
                dateStyle: 'medium',
                timeStyle: 'short',
              })}
            </span>
          </div>

          {transaction.reviewedAt && (
            <div className="p-3 flex items-center justify-between gap-2">
              <span className="text-[var(--brand-muted)]">تاريخ التدقيق</span>
              <span className="text-[var(--brand-dark)] font-bold tabular-nums">
                {new Date(transaction.reviewedAt).toLocaleString('ar-EG', {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}
              </span>
            </div>
          )}

          {/* Withdrawal Bank/Wallet details if present */}
          {isWithdrawal && transaction.payoutDetails && (
            <>
              <div className="p-3 flex items-center justify-between gap-2">
                <span className="text-[var(--brand-muted)]">الجهة المستفيدة</span>
                <strong className="text-[var(--brand-dark)] font-bold">
                  {transaction.payoutDetails.transferProvider}
                </strong>
              </div>
              <div className="p-3 flex items-center justify-between gap-2">
                <span className="text-[var(--brand-muted)]">رقم الحساب / الهاتف</span>
                <bdi dir="ltr" className="tabular-nums font-bold text-[var(--brand-dark)]">
                  {transaction.payoutDetails.accountNumber}
                </bdi>
              </div>
              <div className="p-3 flex items-center justify-between gap-2">
                <span className="text-[var(--brand-muted)]">اسم صاحب الحساب</span>
                <span className="text-[var(--brand-dark)] font-bold">
                  {transaction.payoutDetails.accountName}
                </span>
              </div>
            </>
          )}
        </div>

        {/* Proof Receipt Thumbnail if Deposit */}
        {isDeposit && transaction.proofImage && (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-black text-[var(--brand-dark)]">
                إشعار التحويل المرفوع
              </span>
              <button
                type="button"
                onClick={() => setReceiptModalOpen(true)}
                className="min-h-[40px] sm:min-h-[34px] px-2.5 rounded-[var(--radius-chip)] text-xs font-bold text-[var(--brand-primary)] hover:bg-[var(--brand-primary-soft)] inline-flex items-center gap-1.5 cursor-pointer transition-colors bg-transparent border-0"
              >
                <span>تكبير الإيصال</span>
                <IconZoomIn size={14} />
              </button>
            </div>

            <button
              type="button"
              onClick={() => setReceiptModalOpen(true)}
              aria-label="عرض إشعار التحويل المالي بحجم أكبر"
              className="w-full rounded-[var(--radius-md)] border border-[var(--brand-border)] bg-[var(--brand-bg)] p-2 cursor-pointer hover:border-[var(--brand-primary)] transition-colors flex items-center justify-center max-h-48 overflow-hidden group shadow-[var(--shadow-subtle)]"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={transaction.proofImage}
                alt="إشعار التحويل المالي"
                className="max-h-44 object-contain rounded-[var(--radius-sm)] group-hover:scale-102 transition-transform duration-200"
                loading="lazy"
              />
            </button>
          </div>
        )}

        {/* Self Cancel Confirmation / Trigger for Pending */}
        {isPending && (
          <div className="pt-1">
            {!confirmCancelOpen ? (
              <button
                type="button"
                onClick={() => setConfirmCancelOpen(true)}
                disabled={isCancelling}
                className="w-full min-h-[44px] rounded-[var(--radius-btn)] border border-[var(--brand-rose-border)] bg-[var(--brand-surface)] text-[var(--brand-rose)] hover:bg-[var(--brand-rose-soft)] text-xs font-black transition-all cursor-pointer active:scale-[0.98] flex items-center justify-center gap-1.5 shadow-[var(--shadow-subtle)]"
              >
                <IconX size={16} />
                <span>إلغاء هذا الطلب واسترجاع المعاملة</span>
              </button>
            ) : (
              <div className="bg-[var(--brand-rose-soft)] rounded-[var(--radius-md)] border border-[var(--brand-rose-border)] p-4 space-y-3">
                <div className="space-y-1">
                  <strong className="text-xs font-black text-[var(--brand-rose)] block">
                    تأكيد إلغاء المعاملة المالية؟
                  </strong>
                  <p className="text-[11px] text-[var(--brand-dark)] leading-relaxed m-0">
                    {isWithdrawal
                      ? 'سيتم إلغاء طلب السحب فوراً وإرجاع المبلغ المحجوز إلى رصيدك القابل للسحب دون أي خصومات.'
                      : 'سيتم إلغاء طلب الشحن وحذفه من قائمة مراجعة الإدارة.'}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleConfirmCancel}
                    disabled={isCancelling}
                    className="flex-1 min-h-[44px] rounded-[var(--radius-btn)] bg-[var(--brand-rose)] hover:brightness-95 text-white text-xs font-black transition-all cursor-pointer active:scale-95 shadow-[var(--shadow-subtle)] disabled:opacity-50 border-0"
                  >
                    {isCancelling ? 'جاري الإلغاء...' : 'نعم، قم بالإلغاء الآن'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmCancelOpen(false)}
                    disabled={isCancelling}
                    className="px-4 min-h-[44px] rounded-[var(--radius-btn)] border border-[var(--brand-border)] bg-[var(--brand-surface)] text-[var(--brand-dark)] text-xs font-bold hover:bg-[var(--brand-surface-alt)] transition-all cursor-pointer active:scale-95"
                  >
                    تراجع
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </Drawer>

      {/* Lightbox Receipt Zoom Modal */}
      {receiptModalOpen && transaction.proofImage && (
        <ReceiptPreviewModal
          isOpen={receiptModalOpen}
          onClose={() => setReceiptModalOpen(false)}
          imageUrl={transaction.proofImage}
          title={`إشعار التحويل - العملية #${transaction._id.substring(0, 8)}`}
        />
      )}
    </>
  );
}

export const TransactionDetailDrawer: React.FC<TransactionDetailDrawerProps> = ({
  transaction,
  onClose,
  onCancelTransaction,
  isCancelling = false,
}) => {
  if (!transaction) return null;

  return (
    <TransactionDetailContent
      key={transaction._id}
      transaction={transaction}
      onClose={onClose}
      onCancelTransaction={onCancelTransaction}
      isCancelling={isCancelling}
    />
  );
};

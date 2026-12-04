'use client';

import React, { useState, useEffect, useRef, useMemo, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import {
  useUserWalletQuery,
  useUserTransactionsQuery,
  useUserWalletOperations,
} from '@/features/wallet/hooks/useUserWallet';
import type { WalletTransactionItem } from '@/features/wallet/types/wallet.types';
import { PaymentRailId, PAYMENT_RAILS } from '@/features/wallet/constants/paymentRails';
import { PaymentRailSelector } from '@/features/wallet/components/PaymentRailSelector';
import { DepositAccountCard } from '@/features/wallet/components/DepositAccountCard';
import {
  WithdrawalChannelFields,
  WithdrawalFormFields,
} from '@/features/wallet/components/WithdrawalChannelFields';
import {
  compressReceiptImage,
  CompressionResult,
} from '@/features/wallet/utils/imageCompression';
import { ReceiptPreviewModal } from '@/features/wallet/components/ReceiptPreviewModal';
import { TransactionDetailDrawer } from '@/features/wallet/components/TransactionDetailDrawer';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  IconArrowDown,
  IconArrowUp,
  IconCheck,
  IconChevronLeft,
  IconClock,
  IconPlus,
  IconReceipt,
  IconShoppingBag,
  IconUser,
  IconWallet,
  IconZoomIn,
} from '@/components/ui/icons';
import { SITE_BRAND } from '@/config/siteConfig';

const QUICK_AMOUNTS = [30, 50, 100, 200];

interface TransactionPeriodGroup {
  label: string;
  items: WalletTransactionItem[];
}

function getPeriodLabel(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return 'سجل سابق';

  const now = new Date();
  const todayKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const yesterdayKey = `${yesterday.getFullYear()}-${yesterday.getMonth()}-${yesterday.getDate()}`;
  const dateKey = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;

  if (dateKey === todayKey) return 'اليوم';
  if (dateKey === yesterdayKey) return 'أمس';

  return date.toLocaleDateString('ar-EG', {
    month: 'long',
    year: 'numeric',
  });
}

function groupTransactionsByPeriod(list: WalletTransactionItem[]): TransactionPeriodGroup[] {
  const map = new Map<string, WalletTransactionItem[]>();

  for (const tx of list) {
    const label = getPeriodLabel(tx.createdAt);
    const existing = map.get(label);
    if (existing) {
      existing.push(tx);
    } else {
      map.set(label, [tx]);
    }
  }

  return Array.from(map.entries()).map(([label, items]) => ({ label, items }));
}

function WalletContent() {
  const searchParams = useSearchParams();
  const initialAction = searchParams.get('action');

  const { user, isAuthenticated, isLoading: isLoadingAuth, updateUser } = useAuth();

  const { data: txRes, isLoading: isLoadingTx } = useUserTransactionsQuery({ limit: 60 });
  const transactions = useMemo(() => txRes?.data || [], [txRes?.data]);
  const pendingTransactions = useMemo(
    () => transactions.filter((t) => t.status === 'pending'),
    [transactions]
  );
  const hasPending = pendingTransactions.length > 0;

  const { data: wallet, isLoading: isLoadingWallet } = useUserWalletQuery({
    enabled: Boolean(isAuthenticated),
    refetchInterval: hasPending ? 3000 : false,
  });

  const {
    submitDeposit,
    isSubmittingDeposit,
    submitWithdrawal,
    isSubmittingWithdrawal,
    cancelTransaction,
    isCancelling,
  } = useUserWalletOperations();

  // Sync fresh wallet balance to AuthContext
  useEffect(() => {
    if (wallet?.balance !== undefined && user && user.walletBalance !== wallet.balance) {
      updateUser({ walletBalance: wallet.balance });
    }
  }, [wallet, user, updateUser]);

  const [activeForm, setActiveForm] = useState<'none' | 'deposit' | 'withdraw'>(
    initialAction === 'deposit' || initialAction === 'withdraw' ? initialAction : 'none'
  );

  const [txFilter, setTxFilter] = useState<'all' | 'pending' | 'deposit' | 'withdrawal'>('all');
  const [isLedgerExpanded, setIsLedgerExpanded] = useState(false);

  // Deposit states
  const [depositRail, setDepositRail] = useState<PaymentRailId>('JAWWAL_PAY');
  const [depositAmount, setDepositAmount] = useState('50');
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [compressionResult, setCompressionResult] = useState<CompressionResult | null>(null);
  const [isCompressing, setIsCompressing] = useState(false);
  const [compressionError, setCompressionError] = useState<string | null>(null);
  const [receiptPreviewOpen, setReceiptPreviewOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Withdraw states
  const [withdrawRail, setWithdrawRail] = useState<PaymentRailId>('JAWWAL_PAY');
  const [withdrawAmount, setWithdrawAmount] = useState('50');
  const [withdrawFields, setWithdrawFields] = useState<WithdrawalFormFields>({
    accountNumber: user?.phone || '',
    accountName: user?.name || '',
    bankBranch: '',
    notes: '',
  });

  // Drawer state
  const [inspectedTransaction, setInspectedTransaction] = useState<WalletTransactionItem | null>(
    null
  );

  const withdrawableBalance = wallet?.withdrawableBalance ?? (user?.walletBalance || 0);
  const storeCreditBalance = wallet?.storeCreditBalance ?? 0;
  const totalBalance = wallet?.balance ?? withdrawableBalance + storeCreditBalance;

  const filteredTransactions = useMemo(() => {
    return transactions.filter((tx) => {
      if (txFilter === 'all') return true;
      return txFilter === 'pending' ? tx.status === 'pending' : tx.type === txFilter;
    });
  }, [transactions, txFilter]);

  const displayedTransactions = isLedgerExpanded
    ? filteredTransactions
    : filteredTransactions.slice(0, 7);

  const groupedTransactions = useMemo(
    () => groupTransactionsByPeriod(displayedTransactions),
    [displayedTransactions]
  );

  const depositsCount = transactions.filter((t) => t.type === 'deposit').length;
  const withdrawalsCount = transactions.filter((t) => t.type === 'withdrawal').length;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setCompressionError(null);
    setIsCompressing(true);

    try {
      const result = await compressReceiptImage(file, { maxDimension: 1600, quality: 0.82 });
      setProofFile(result.file);
      setCompressionResult(result);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'تعذر معالجة الصورة المحددة';
      setCompressionError(message);
      setProofFile(null);
      setCompressionResult(null);
    } finally {
      setIsCompressing(false);
    }
  };

  const handleDepositSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(depositAmount);
    if (Number.isNaN(amt) || amt <= 0 || !proofFile) return;

    const railConfig = PAYMENT_RAILS[depositRail];
    submitDeposit(
      {
        amount: amt,
        proofImage: proofFile,
        referenceId: railConfig.name,
      },
      {
        onSuccess: () => {
          setActiveForm('none');
          setProofFile(null);
          setCompressionResult(null);
          setDepositAmount('50');
        },
      }
    );
  };

  const handleWithdrawSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(withdrawAmount);
    if (Number.isNaN(amt) || amt <= 0 || amt > withdrawableBalance) return;
    if (!withdrawFields.accountNumber.trim() || !withdrawFields.accountName.trim()) return;

    const transferProvider =
      withdrawRail === 'JAWWAL_PAY'
        ? 'jawwalpay'
        : withdrawRail === 'PAL_PAY'
        ? 'palpay'
        : 'palestine';

    submitWithdrawal(
      {
        amount: amt,
        payoutDetails: {
          transferProvider,
          accountNumber: withdrawFields.accountNumber.trim(),
          accountName: withdrawFields.accountName.trim(),
        },
      },
      {
        onSuccess: () => {
          setActiveForm('none');
          setWithdrawAmount('50');
          setWithdrawFields({
            accountNumber: user?.phone || '',
            accountName: user?.name || '',
            bankBranch: '',
            notes: '',
          });
        },
      }
    );
  };

  const supportWhatsappUrl = `https://wa.me/${SITE_BRAND.supportWhatsappNumber}?text=${encodeURIComponent(
    `مرحباً ${SITE_BRAND.name}، لدي استفسار حول رصيد المحفظة`
  )}`;

  if (isLoadingAuth) {
    return (
      <div className="min-h-[75vh] bg-[var(--brand-surface-alt)] py-8 px-4">
        <div className="max-w-[var(--container-max)] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 animate-pulse">
          <div className="lg:col-span-5 h-64 rounded-2xl bg-white border border-[var(--brand-border)]" />
          <div className="lg:col-span-7 h-80 rounded-2xl bg-white border border-[var(--brand-border)]" />
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-[70vh] bg-[var(--brand-surface-alt)] px-4 py-16">
        <main className="max-w-md mx-auto p-8 rounded-2xl bg-white border border-[var(--brand-border)] shadow-[var(--shadow-subtle)] text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] flex items-center justify-center mx-auto">
            <IconUser size={26} aria-hidden="true" />
          </div>
          <h1 className="font-alexandria text-xl font-bold text-[var(--brand-dark)] m-0">
            محفظة {SITE_BRAND.name}
          </h1>
          <p className="text-[13px] text-[var(--brand-muted)] m-0 leading-relaxed">
            سجّل دخولك لإدارة رصيدك المالي، شحن المحفظة، ومتابعة سجل المعاملات.
          </p>
          <Link
            href="/auth/login?redirect=/account/wallet"
            className="inline-flex items-center justify-center gap-1.5 w-full min-h-[44px] rounded-[var(--radius-btn)] bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-sm font-bold transition-colors no-underline"
          >
            <span>تسجيل الدخول</span>
            <IconChevronLeft size={15} aria-hidden="true" />
          </Link>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-[80vh] bg-[var(--brand-surface-alt)] text-[var(--brand-dark)]">
      <main className="w-full max-w-[var(--container-max)] mx-auto px-3.5 min-[801px]:px-6 py-5 sm:py-8 pb-24 text-right space-y-6">
        {/* Clean Header Bar */}
        <header className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--brand-border)]">
          <div className="space-y-0.5">
            <div className="flex items-center gap-1.5 text-xs text-[var(--brand-muted)]">
              <Link
                href="/account"
                className="hover:text-[var(--brand-primary-hover)] no-underline text-[var(--brand-muted)] font-bold"
              >
                حسابي
              </Link>
              <span>/</span>
              <span className="text-[var(--brand-dark)] font-bold">المحفظة</span>
            </div>
            <h1 className="font-alexandria text-xl sm:text-2xl font-bold text-[var(--brand-dark)] tracking-tight m-0">
              محفظة {SITE_BRAND.name}
            </h1>
          </div>

          <Link
            href="/account"
            className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 rounded-[var(--radius-btn)] bg-white border border-[var(--brand-border)] hover:border-[var(--brand-primary)] text-[13px] font-bold text-[var(--brand-dark)] hover:text-[var(--brand-primary-hover)] transition-colors no-underline"
          >
            <IconChevronLeft size={14} className="rotate-180" aria-hidden="true" />
            <span>العودة لحسابي</span>
          </Link>
        </header>

        {/* Clean 2-Card Fintech Layout (5:7) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* START COLUMN (5 cols): Single Calm Wallet Balance Card */}
          <aside className="lg:col-span-5 space-y-3 lg:sticky lg:top-24">
            <section className="rounded-2xl bg-gradient-to-br from-white via-[#FCF9FF] to-[#EFE8FE] border border-[#DDD1FA] shadow-[var(--shadow-subtle)] p-6 space-y-6">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-xs font-extrabold text-[var(--brand-primary-hover)]">
                  <span className="w-8 h-8 rounded-xl bg-white border border-[#E2D6FC] flex items-center justify-center">
                    <IconWallet size={16} aria-hidden="true" />
                  </span>
                  <span>الرصيد المتاح</span>
                </span>

                {hasPending && (
                  <Badge variant="warning" size="sm">
                    <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse" />
                    <span>{pendingTransactions.length} قيد المراجعة</span>
                  </Badge>
                )}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-baseline gap-2">
                  <strong className="font-alexandria text-4xl sm:text-[46px] font-black tracking-tight tabular-nums text-[var(--brand-dark)] leading-none">
                    {isLoadingWallet ? '...' : totalBalance.toFixed(2)}
                  </strong>
                  <span className="text-lg font-extrabold text-[var(--brand-primary-hover)]">₪</span>
                </div>

                <p className="text-xs text-[var(--brand-muted)] m-0 tabular-nums">
                  قابل للسحب النقدي: <strong className="text-[var(--brand-dark)]">{withdrawableBalance.toFixed(2)} ₪</strong>
                  {storeCreditBalance > 0 && (
                    <>
                      {' · '}رصيد متاجر:{' '}
                      <strong className="text-[var(--brand-primary-hover)]">
                        {storeCreditBalance.toFixed(2)} ₪
                      </strong>
                    </>
                  )}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-[#E6DDFB]">
                <Button size="md" onClick={() => setActiveForm('deposit')} className="w-full">
                  <IconPlus size={15} aria-hidden="true" />
                  <span>شحن الرصيد</span>
                </Button>

                <Button
                  variant="secondary"
                  size="md"
                  onClick={() => setActiveForm('withdraw')}
                  className="w-full bg-white"
                >
                  <IconArrowUp size={15} aria-hidden="true" />
                  <span>سحب نقدي</span>
                </Button>
              </div>
            </section>

            {/* Quiet Help Link */}
            <div className="px-2 flex items-center justify-between text-xs text-[var(--brand-muted)]">
              <span>تواجه مشكلة في التحويل أو السحب؟</span>
              <a
                href={supportWhatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-bold text-[var(--brand-trust-deep)] hover:underline no-underline"
              >
                دعم واتساب ←
              </a>
            </div>
          </aside>

          {/* END COLUMN (7 cols): Pending Callout + Calm Chronological Ledger */}
          <div className="lg:col-span-7 space-y-4">
            {hasPending && (
              <div className="rounded-2xl p-4 bg-[#FFFBEB] border border-[#FDE68A] flex items-center justify-between flex-wrap gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-white border border-[#FCD34D] text-[#B45309] flex items-center justify-center shrink-0">
                    <IconClock size={17} aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-[13px] font-bold text-[#78350F]">
                      طلب {pendingTransactions[0].type === 'deposit' ? 'شحن' : 'سحب'} بقيمة{' '}
                      <strong className="tabular-nums">{pendingTransactions[0].amount} ₪</strong> قيد المراجعة
                    </div>
                  </div>
                </div>

                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setInspectedTransaction(pendingTransactions[0])}
                >
                  التفاصيل
                </Button>
              </div>
            )}

            <section className="rounded-2xl bg-white border border-[var(--brand-border)] shadow-[var(--shadow-subtle)] overflow-hidden">
              <div className="px-5 py-4 border-b border-[var(--brand-border)] flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-alexandria text-base font-bold text-[var(--brand-dark)] m-0">
                  سجل المعاملات
                </h2>

                <div className="flex items-center gap-1.5 flex-wrap">
                  {(
                    [
                      { id: 'all', label: `الكل (${transactions.length})` },
                      {
                        id: 'pending',
                        label: `معلقة${pendingTransactions.length > 0 ? ` (${pendingTransactions.length})` : ''}`,
                      },
                      { id: 'deposit', label: `إيداع (${depositsCount})` },
                      { id: 'withdrawal', label: `سحب (${withdrawalsCount})` },
                    ] as const
                  ).map((tab) => {
                    const active = txFilter === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setTxFilter(tab.id)}
                        className={`min-h-[32px] px-3 rounded-full text-xs font-bold transition-colors cursor-pointer border ${
                          active
                            ? 'bg-[var(--brand-dark)] text-white border-[var(--brand-dark)]'
                            : 'bg-[var(--brand-surface-alt)] text-[var(--brand-muted)] border-[var(--brand-border)] hover:text-[var(--brand-dark)]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {isLoadingTx ? (
                <div className="p-5 space-y-3 animate-pulse">
                  {[1, 2, 3, 4].map((i) => (
                    <div key={i} className="h-14 rounded-xl bg-[var(--brand-surface-alt)]" />
                  ))}
                </div>
              ) : groupedTransactions.length === 0 ? (
                <div className="py-12 px-5 text-center space-y-2.5">
                  <span className="w-12 h-12 rounded-2xl bg-[var(--brand-surface-alt)] border border-[var(--brand-border)] text-[var(--brand-muted)] inline-flex items-center justify-center">
                    <IconReceipt size={22} aria-hidden="true" />
                  </span>
                  <p className="text-sm font-bold text-[var(--brand-dark)] m-0">
                    {txFilter === 'pending'
                      ? 'لا توجد طلبات معلقة حالياً'
                      : txFilter === 'deposit'
                      ? 'لا توجد عمليات إيداع مسجلة'
                      : txFilter === 'withdrawal'
                      ? 'لا توجد عمليات سحب مسجلة'
                      : 'لا توجد حركات مالية مسجلة بعد'}
                  </p>
                </div>
              ) : (
                <div>
                  {groupedTransactions.map((group) => (
                    <div key={group.label}>
                      <div className="px-5 py-2 bg-[var(--brand-surface-alt)] border-y border-[var(--brand-border)] first:border-t-0 text-[11px] font-extrabold text-[var(--brand-muted)]">
                        {group.label}
                      </div>

                      <div className="divide-y divide-[var(--brand-border)]">
                        {group.items.map((tx) => {
                          const isDeposit = tx.type === 'deposit';
                          const isWithdrawal = tx.type === 'withdrawal';
                          const isPurchase = tx.type === 'purchase';
                          const isApproved = tx.status === 'approved';
                          const isPending = tx.status === 'pending';
                          const isRejected = tx.status === 'rejected';

                          const timeStr = new Date(tx.createdAt).toLocaleTimeString('ar-EG', {
                            hour: '2-digit',
                            minute: '2-digit',
                          });

                          return (
                            <button
                              key={tx._id}
                              type="button"
                              onClick={() => setInspectedTransaction(tx)}
                              className="w-full px-5 py-3.5 bg-transparent hover:bg-[var(--brand-surface-alt)]/70 border-0 flex items-center justify-between gap-3 text-start cursor-pointer transition-colors"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <span
                                  className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 border ${
                                    isDeposit
                                      ? 'bg-[var(--brand-trust-soft)] text-[var(--brand-trust)] border-[var(--brand-trust-border)]'
                                      : isWithdrawal
                                      ? 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]'
                                      : 'bg-[var(--brand-surface-alt)] text-[var(--brand-muted)] border-[var(--brand-border)]'
                                  }`}
                                >
                                  {isDeposit ? (
                                    <IconArrowDown size={16} aria-hidden="true" />
                                  ) : isWithdrawal ? (
                                    <IconArrowUp size={16} aria-hidden="true" />
                                  ) : (
                                    <IconShoppingBag size={16} aria-hidden="true" />
                                  )}
                                </span>

                                <div className="min-w-0">
                                  <strong className="text-[13px] font-bold text-[var(--brand-dark)] block truncate">
                                    {isDeposit
                                      ? 'شحن محفظة'
                                      : isWithdrawal
                                      ? 'سحب نقدي'
                                      : isPurchase
                                      ? 'شراء من المتجر'
                                      : tx.type}
                                  </strong>

                                  <div className="flex items-center gap-1.5 text-[11px] text-[var(--brand-muted)] mt-0.5">
                                    <span>{timeStr}</span>
                                    <span>·</span>
                                    <span
                                      className={`font-bold ${
                                        isApproved
                                          ? 'text-[var(--brand-trust-deep)]'
                                          : isPending
                                          ? 'text-[#B45309]'
                                          : isRejected
                                          ? 'text-[var(--brand-rose)]'
                                          : 'text-[var(--brand-muted)]'
                                      }`}
                                    >
                                      {isApproved
                                        ? 'معتمدة'
                                        : isPending
                                        ? 'قيد المراجعة'
                                        : isRejected
                                        ? 'مرفوضة'
                                        : tx.status}
                                    </span>
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                <strong
                                  className={`text-sm font-extrabold tabular-nums ${
                                    isDeposit
                                      ? 'text-[var(--brand-trust)]'
                                      : 'text-[var(--brand-dark)]'
                                  }`}
                                >
                                  {isDeposit ? `+${tx.amount.toFixed(2)}` : `-${tx.amount.toFixed(2)}`} ₪
                                </strong>
                                <IconChevronLeft size={14} className="text-[var(--brand-muted)]" aria-hidden="true" />
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}

                  {filteredTransactions.length > 7 && (
                    <div className="p-3 border-t border-[var(--brand-border)] text-center">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setIsLedgerExpanded((v) => !v)}
                      >
                        {isLedgerExpanded
                          ? 'عرض أحدث 7 حركات فقط'
                          : `عرض السجل الكامل (${filteredTransactions.length})`}
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>
        </div>
      </main>

      {/* DEPOSIT BOTTOM SHEET */}
      <BottomSheet
        isOpen={activeForm === 'deposit'}
        onClose={() => setActiveForm('none')}
        title="شحن المحفظة"
        size="md"
        footer={
          <Button
            type="submit"
            form="deposit-form"
            size="lg"
            isLoading={isSubmittingDeposit}
            disabled={isSubmittingDeposit || isCompressing || !proofFile}
            className="w-full"
          >
            إرسال طلب الشحن
          </Button>
        }
      >
        <div className="space-y-4">
          <PaymentRailSelector
            selectedRail={depositRail}
            onSelect={setDepositRail}
            label="وسيلة التحويل:"
          />

          <DepositAccountCard railId={depositRail} />

          <form id="deposit-form" onSubmit={handleDepositSubmit} className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label htmlFor="deposit-amt" className="text-xs font-bold text-[var(--brand-dark)]">
                  المبلغ المحوّل (₪) <span className="text-[var(--brand-rose)]">*</span>
                </label>
                <span className="text-[11px] text-[var(--brand-muted)]">
                  نفس القيمة الظاهرة بالإشعار
                </span>
              </div>

              <div className="grid grid-cols-4 gap-2">
                {QUICK_AMOUNTS.map((amt) => {
                  const isSelected = depositAmount === String(amt);
                  return (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setDepositAmount(String(amt))}
                      className={`h-9 rounded-[var(--radius-btn)] text-xs font-bold transition-colors cursor-pointer ${
                        isSelected
                          ? 'border-2 border-[var(--brand-primary)] bg-[var(--brand-primary-soft)] text-[var(--brand-primary-hover)]'
                          : 'border border-[var(--brand-border)] bg-white text-[var(--brand-dark)] hover:border-[var(--brand-primary)]/50'
                      }`}
                    >
                      {amt} ₪
                    </button>
                  );
                })}
              </div>

              <div className="relative">
                <input
                  id="deposit-amt"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="5"
                  value={depositAmount}
                  onChange={(e) => setDepositAmount(e.target.value)}
                  placeholder="أدخل المبلغ..."
                  required
                  className="w-full h-11 pr-3.5 pl-12 text-base font-extrabold tabular-nums rounded-[var(--radius-btn)] border border-[var(--brand-border)] bg-[var(--brand-surface-alt)] text-[var(--brand-dark)] focus:bg-white focus:border-[var(--brand-primary)] focus:outline-none"
                />
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-[var(--brand-muted)] pointer-events-none">
                  ₪
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[var(--brand-dark)]">
                  صورة إشعار التحويل <span className="text-[var(--brand-rose)]">*</span>
                </span>
                <span className="text-[11px] text-[var(--brand-muted)]">PNG أو JPG</span>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />

              {isCompressing ? (
                <div className="border border-dashed border-[var(--brand-border)] rounded-xl p-5 text-center bg-[var(--brand-surface-alt)]">
                  <span className="text-xs font-bold text-[var(--brand-muted)]">
                    جارٍ تجهيز صورة الإشعار...
                  </span>
                </div>
              ) : compressionResult ? (
                <div className="border border-[var(--brand-border)] rounded-xl p-3 bg-[var(--brand-surface-alt)] flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => setReceiptPreviewOpen(true)}
                      aria-label="معاينة الإشعار"
                      className="relative w-13 h-13 rounded-lg border border-[var(--brand-border)] overflow-hidden bg-white shrink-0 cursor-pointer p-0 group"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={compressionResult.previewUrl}
                        alt="صورة الإشعار"
                        className="w-full h-full object-cover"
                      />
                    </button>
                    <div className="min-w-0">
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-[var(--brand-dark)]">
                        <IconCheck size={14} className="text-[var(--brand-trust)]" aria-hidden="true" />
                        <span>تم إرفاق الإشعار</span>
                      </span>
                      <span className="text-[11px] text-[var(--brand-muted)] block">
                        انقر للمعاينة قبل الإرسال
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setReceiptPreviewOpen(true)}
                    >
                      <IconZoomIn size={14} aria-hidden="true" />
                      <span>معاينة</span>
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      تغيير
                    </Button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full border-2 border-dashed border-[var(--brand-border)] hover:border-[var(--brand-primary)] rounded-xl p-5 text-center bg-[var(--brand-surface-alt)] hover:bg-white transition-colors cursor-pointer"
                >
                  <span className="text-xs font-bold text-[var(--brand-dark)] block">
                    اضغط لإرفاق لقطة شاشة أو صورة الإيصال
                  </span>
                  <span className="text-[11px] text-[var(--brand-muted)] block mt-0.5">
                    يجب أن يظهر المبلغ والمرجع بوضوح
                  </span>
                </button>
              )}

              {compressionError && (
                <p className="text-xs text-[var(--brand-rose)] font-bold m-0">{compressionError}</p>
              )}
            </div>
          </form>
        </div>
      </BottomSheet>

      {/* WITHDRAW BOTTOM SHEET */}
      <BottomSheet
        isOpen={activeForm === 'withdraw'}
        onClose={() => setActiveForm('none')}
        title="سحب نقدي من المحفظة"
        size="md"
        footer={
          <Button
            type="submit"
            form="withdraw-form"
            size="lg"
            isLoading={isSubmittingWithdrawal}
            disabled={
              isSubmittingWithdrawal ||
              parseFloat(withdrawAmount) <= 0 ||
              parseFloat(withdrawAmount) > withdrawableBalance ||
              !withdrawFields.accountNumber.trim()
            }
            className="w-full"
          >
            تأكيد طلب السحب
          </Button>
        }
      >
        <div className="space-y-4">
          <PaymentRailSelector
            selectedRail={withdrawRail}
            onSelect={setWithdrawRail}
            label="وسيلة الاستلام:"
          />

          <form id="withdraw-form" onSubmit={handleWithdrawSubmit} className="space-y-4">
            <div className="bg-[var(--brand-surface-alt)] rounded-xl border border-[var(--brand-border)] p-3.5">
              <WithdrawalChannelFields
                railId={withdrawRail}
                fields={withdrawFields}
                onChange={(up) => setWithdrawFields((prev) => ({ ...prev, ...up }))}
                disabled={isSubmittingWithdrawal}
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <label htmlFor="withdraw-amt" className="text-xs font-bold text-[var(--brand-dark)]">
                  المبلغ المراد سحبه (₪) <span className="text-[var(--brand-rose)]">*</span>
                </label>
                <div className="flex items-center gap-1.5 text-[11px]">
                  <span className="text-[var(--brand-muted)]">المتاح للسحب:</span>
                  <strong className="text-[var(--brand-trust)] tabular-nums">
                    {withdrawableBalance.toFixed(2)} ₪
                  </strong>
                  {withdrawableBalance > 0 && (
                    <button
                      type="button"
                      onClick={() => setWithdrawAmount(String(withdrawableBalance))}
                      className="text-[11px] font-bold text-[var(--brand-primary)] hover:underline bg-transparent border-0 p-0 cursor-pointer"
                    >
                      (سحب الكل)
                    </button>
                  )}
                </div>
              </div>

              <div className="relative">
                <input
                  id="withdraw-amt"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="10"
                  max={withdrawableBalance}
                  value={withdrawAmount}
                  onChange={(e) => setWithdrawAmount(e.target.value)}
                  placeholder="0.00"
                  required
                  className="w-full h-11 pr-3.5 pl-12 text-base font-extrabold tabular-nums rounded-[var(--radius-btn)] border border-[var(--brand-border)] bg-[var(--brand-surface-alt)] text-[var(--brand-dark)] focus:bg-white focus:border-[var(--brand-primary)] focus:outline-none"
                />
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-[var(--brand-muted)] pointer-events-none">
                  ₪
                </span>
              </div>

              {parseFloat(withdrawAmount) > withdrawableBalance && (
                <p className="text-xs text-[var(--brand-rose)] font-bold m-0">
                  المبلغ المطلوب يتجاوز الرصيد القابل للسحب حالياً.
                </p>
              )}
            </div>
          </form>
        </div>
      </BottomSheet>

      {/* Lightbox Receipt Preview Modal */}
      {receiptPreviewOpen && compressionResult && (
        <ReceiptPreviewModal
          isOpen={receiptPreviewOpen}
          onClose={() => setReceiptPreviewOpen(false)}
          imageUrl={compressionResult.previewUrl}
          originalSize={compressionResult.originalSizeBytes}
          compressedSize={compressionResult.compressedSizeBytes}
          savedPercentage={compressionResult.savedPercentage}
          title="معاينة إيصال التحويل قبل الإرسال"
        />
      )}

      {/* Transaction Details Drawer */}
      {inspectedTransaction && (
        <TransactionDetailDrawer
          transaction={inspectedTransaction}
          onClose={() => setInspectedTransaction(null)}
          onCancelTransaction={(id) => {
            cancelTransaction(id, {
              onSuccess: () => setInspectedTransaction(null),
            });
          }}
          isCancelling={isCancelling}
        />
      )}
    </div>
  );
}

export default function CustomerWalletPage() {
  return (
    <Suspense
      fallback={
        <div className="text-center py-16 text-xs text-[var(--brand-muted)]">
          جارٍ تحميل المحفظة...
        </div>
      }
    >
      <WalletContent />
    </Suspense>
  );
}

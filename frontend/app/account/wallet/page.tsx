'use client';

import React, { useState, useEffect, useRef, useMemo, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import {
  useUserWalletQuery,
  useUserTransactionsQuery,
  useUserWalletOperations,
  usePublicPaymentAccountsQuery,
} from '@/features/wallet/hooks/useUserWallet';
import type {
  PublicPaymentAccount,
  WalletTransactionItem,
  WalletTransactionStatus,
  WalletTransactionType,
} from '@/features/wallet/types/wallet.types';
import { PaymentRailId, mapRailToTransferProvider } from '@/features/wallet/constants/paymentRails';
import { generateIdempotencyKey } from '@/shared/lib/coreApi';
import {
  DepositAccountSelector,
  PaymentRailSelector,
} from '@/features/wallet/components/PaymentRailSelector';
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
import { Breadcrumbs } from '@/components/ui/Breadcrumbs';
import { BrandLoader } from '@/components/ui/BrandLoader';
import { Button } from '@/components/ui/button';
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

const TX_TYPE_LABELS: Record<WalletTransactionType, string> = {
  deposit: 'شحن المحفظة',
  withdrawal: 'سحب نقدي',
  purchase: 'شراء من المتجر',
  refund: 'استرداد للمحفظة',
  driver_earning: 'أرباح توصيل',
  driver_payout: 'صرف مستحقات المندوب',
  store_order_amount: 'قيمة طلب للمتجر',
  store_earning: 'أرباح متجر',
  platform_commission: 'عمولة المنصة',
  platform_commission_refund: 'استرداد عمولة المنصة',
  store_earning_refund: 'عكس أرباح متجر',
  store_order_refund: 'استرداد طلب متجر',
  store_payout: 'صرف مستحقات المتجر',
};

const TX_STATUS_LABELS: Record<WalletTransactionStatus, string> = {
  pending: 'قيد المراجعة',
  approved: 'مكتملة',
  completed: 'مكتملة',
  rejected: 'مرفوضة',
  cancelled: 'ملغاة',
  refunded: 'مستردة',
  partially_refund: 'استرداد جزئي',
};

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

  const { data: txRes, isLoading: isLoadingTx } = useUserTransactionsQuery({
    limit: 60,
    enabled: Boolean(isAuthenticated),
  });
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
    if (!wallet || !user) return;
    const spendable =
      Number(wallet.withdrawableBalance || 0) + Number(wallet.storeCreditBalance || 0) ||
      Number(wallet.balance || 0);
    if (user.walletBalance !== spendable) {
      updateUser({ walletBalance: spendable });
    }
  }, [wallet, user, updateUser]);

  const [activeForm, setActiveForm] = useState<'none' | 'deposit' | 'withdraw'>(
    initialAction === 'deposit' || initialAction === 'withdraw' ? initialAction : 'none'
  );

  const [txFilter, setTxFilter] = useState<'all' | 'pending' | 'deposit' | 'withdrawal'>('all');
  const [isLedgerExpanded, setIsLedgerExpanded] = useState(false);

  // Deposit state (100% live payment accounts from DB)
  const {
    data: publicPaymentAccounts = [],
    isLoading: isLoadingPaymentAccounts,
    isError: isPaymentAccountsError,
    refetch: refetchPaymentAccounts,
  } = usePublicPaymentAccountsQuery();
  const [selectedDepositAccountId, setSelectedDepositAccountId] = useState<string | null>(null);
  const selectedDepositAccount: PublicPaymentAccount | null = useMemo(() => {
    if (publicPaymentAccounts.length === 0) return null;
    return (
      publicPaymentAccounts.find((acc) => acc._id === selectedDepositAccountId) ||
      publicPaymentAccounts[0]
    );
  }, [publicPaymentAccounts, selectedDepositAccountId]);

  const [depositAmount, setDepositAmount] = useState('50');
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [compressionResult, setCompressionResult] = useState<CompressionResult | null>(null);
  const [isCompressing, setIsCompressing] = useState(false);
  const [compressionError, setCompressionError] = useState<string | null>(null);
  const [receiptPreviewOpen, setReceiptPreviewOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Withdraw state
  const [withdrawRail, setWithdrawRail] = useState<PaymentRailId>('JAWWAL_PAY');
  const [withdrawAmount, setWithdrawAmount] = useState('50');
  const [withdrawFieldsDraft, setWithdrawFieldsDraft] = useState<Partial<WithdrawalFormFields>>({});

  const resolvedWithdrawFields: WithdrawalFormFields = {
    accountNumber: withdrawFieldsDraft.accountNumber ?? user?.phone ?? '',
    accountName: withdrawFieldsDraft.accountName ?? user?.name ?? '',
    bankBranch: withdrawFieldsDraft.bankBranch ?? '',
    notes: withdrawFieldsDraft.notes ?? '',
  };

  const depositIdempRef = useRef<{ signature: string; key: string } | null>(null);
  const withdrawIdempRef = useRef<{ signature: string; key: string } | null>(null);
  const cancelIdempRef = useRef<{ id: string; key: string } | null>(null);

  // Detail drawer state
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
    if (Number.isNaN(amt) || amt <= 0 || !proofFile || !selectedDepositAccount) return;

    const transferProvider = selectedDepositAccount.provider;
    const signature = `${selectedDepositAccount._id}:${amt}:${proofFile.name}:${proofFile.size}:${proofFile.lastModified}`;
    if (depositIdempRef.current?.signature !== signature) {
      depositIdempRef.current = { signature, key: generateIdempotencyKey() };
    }

    submitDeposit(
      {
        amount: amt,
        transferProvider,
        proofImage: proofFile,
        referenceId: selectedDepositAccount.name,
        idempotencyKey: depositIdempRef.current.key,
      },
      {
        onSuccess: (res) => {
          if (!res.success) return;
          depositIdempRef.current = null;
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
    const accountNumber = resolvedWithdrawFields.accountNumber.trim();
    const accountName = resolvedWithdrawFields.accountName.trim();
    if (!accountNumber || !accountName) return;

    const transferProvider = mapRailToTransferProvider(withdrawRail);
    const signature = `${withdrawRail}:${amt}:${accountNumber}:${accountName}`;
    if (withdrawIdempRef.current?.signature !== signature) {
      withdrawIdempRef.current = { signature, key: generateIdempotencyKey() };
    }

    submitWithdrawal(
      {
        amount: amt,
        payoutDetails: {
          transferProvider,
          accountNumber,
          accountName,
        },
        idempotencyKey: withdrawIdempRef.current.key,
      },
      {
        onSuccess: (res) => {
          if (!res.success) return;
          withdrawIdempRef.current = null;
          setActiveForm('none');
          setWithdrawAmount('50');
          setWithdrawFieldsDraft({});
        },
      }
    );
  };

  const supportWhatsappUrl = `https://wa.me/${SITE_BRAND.supportWhatsappNumber}?text=${encodeURIComponent(
    `مرحباً ${SITE_BRAND.name}، لدي استفسار حول رصيد المحفظة`
  )}`;

  if (isLoadingAuth) {
    return (
      <div className="min-h-[75vh] bg-[var(--brand-bg)] py-8 px-4">
        <div className="max-w-[var(--container-max)] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 animate-pulse">
          <div className="lg:col-span-4 h-60 rounded-2xl bg-white border border-[var(--brand-border)]" />
          <div className="lg:col-span-8 h-80 rounded-2xl bg-white border border-[var(--brand-border)]" />
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-[75vh] bg-[var(--brand-bg)] px-3.5 min-[801px]:px-6 py-8">
        <div className="max-w-[var(--container-max)] mx-auto">
          <Breadcrumbs
            items={[
              { label: 'الرئيسية', href: '/' },
              { label: 'حسابي', href: '/account' },
              { label: 'المحفظة' },
            ]}
            className="mb-6"
          />
          <main className="max-w-md mx-auto p-8 rounded-2xl bg-white border border-[var(--brand-border)] shadow-[var(--shadow-subtle)] text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] flex items-center justify-center mx-auto">
              <IconUser size={22} aria-hidden="true" />
            </div>
            <h1 className="font-alexandria text-xl font-bold text-[var(--brand-dark)] m-0">
              محفظة {SITE_BRAND.name}
            </h1>
            <p className="text-[13px] text-[var(--brand-muted)] m-0 leading-relaxed">
              سجّل دخولك لمتابعة الرصيد المالي، شحن المحفظة، وإدارة طلبات السحب.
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
      </div>
    );
  }

  return (
    <div className="min-h-[80vh] bg-[var(--brand-bg)] text-[var(--brand-dark)]">
      <main className="w-full max-w-[var(--container-max)] mx-auto px-3.5 min-[801px]:px-6 py-5 sm:py-8 pb-24 text-right space-y-6">
        <Breadcrumbs
          items={[
            { label: 'الرئيسية', href: '/' },
            { label: 'حسابي', href: '/account' },
            { label: 'المحفظة' },
          ]}
        />

        {/* Quiet Editorial Header */}
        <header>
          <h1 className="font-alexandria text-xl sm:text-2xl font-bold text-[var(--brand-dark)] tracking-tight m-0">
            المحفظة
          </h1>
          <p className="text-xs sm:text-[13px] text-[var(--brand-muted)] mt-0.5 m-0">
            الرصيد المتاح وسجل الحركات المالية
          </p>
        </header>

        {/* Clean Senior Fintech Layout (4:8) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* START COLUMN (4 cols): Sadeem Cosmic Nebula Balance Surface */}
          <aside className="lg:col-span-4 space-y-3 lg:sticky lg:top-24">
            <section className="relative rounded-[22px] [background:var(--sd-brand-gradient)] text-white border border-white/15 shadow-[0_18px_38px_-14px_rgba(13,18,48,0.42)] overflow-hidden">
              <div aria-hidden="true" className="h-[3px] w-full [background:var(--sd-wave-gradient)]" />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-12 -start-10 w-40 h-40 rounded-full bg-[#6E52F0]/35 blur-2xl"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-14 -end-10 w-44 h-44 rounded-full bg-[#1AB09D]/25 blur-2xl"
              />

              <div className="relative p-5 sm:p-6 space-y-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-xs font-bold text-[#DCE3FA]">
                    <IconWallet size={15} className="text-[#FFCF5C]" aria-hidden="true" />
                    <span>الرصيد الإجمالي</span>
                  </span>

                  {hasPending && (
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#0D1230] bg-[#FFCF5C] border border-[#FFE08C] px-2.5 py-0.5 rounded-full">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#0D1230] animate-pulse" />
                      <span>{pendingTransactions.length} قيد المراجعة</span>
                    </span>
                  )}
                </div>

                <div className="flex items-baseline gap-1.5">
                  <strong className="font-alexandria text-4xl font-black tracking-tight tabular-nums text-white leading-none">
                    {isLoadingWallet ? '—' : totalBalance.toFixed(2)}
                  </strong>
                  <span className="text-base font-extrabold text-[#FFCF5C]">₪</span>
                </div>

                {/* Clean hairline breakdown with clear explanations */}
                <dl className="grid grid-cols-2 gap-4 py-3.5 border-y border-white/15 m-0">
                  <div>
                    <dt className="text-[11px] font-bold text-[#DCE3FA]">قابل للسحب</dt>
                    <dd className="m-0 mt-0.5 text-base font-black text-white tabular-nums">
                      {withdrawableBalance.toFixed(2)} ₪
                    </dd>
                    <span className="block text-[10px] text-[#B8C2E6] mt-0.5">
                      متاح للشراء أو السحب النقدي
                    </span>
                  </div>
                  <div>
                    <dt className="text-[11px] font-bold text-[#DCE3FA]">رصيد متاجر</dt>
                    <dd className="m-0 mt-0.5 text-base font-black text-[#7BF0DF] tabular-nums">
                      {storeCreditBalance.toFixed(2)} ₪
                    </dd>
                    <span className="block text-[10px] text-[#B8C2E6] mt-0.5">
                      يُخصم أولاً عند الشراء فقط
                    </span>
                  </div>
                </dl>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setActiveForm('deposit')}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[44px] w-full px-4 rounded-full bg-[#1AB09D] hover:bg-[#159988] text-white text-sm font-extrabold border-0 shadow-[0_8px_20px_rgba(26,176,157,0.35)] transition-all active:scale-[0.98] cursor-pointer"
                  >
                    <IconPlus size={15} aria-hidden="true" />
                    <span>شحن المحفظة</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveForm('withdraw')}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[44px] w-full px-4 rounded-full bg-white/14 hover:bg-white/22 text-white text-sm font-bold border border-white/25 backdrop-blur-md transition-all active:scale-[0.98] cursor-pointer"
                  >
                    <IconArrowUp size={15} aria-hidden="true" />
                    <span>سحب نقدي</span>
                  </button>
                </div>
              </div>
            </section>

            {/* Single quiet support link */}
            <div className="px-1 flex items-center justify-between text-xs text-[var(--brand-muted)]">
              <span>هل تحتاج مساعدة في الرصيد؟</span>
              <a
                href={supportWhatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-bold text-[var(--brand-primary-hover)] hover:underline no-underline"
              >
                دعم واتساب ←
              </a>
            </div>
          </aside>

          {/* END COLUMN (8 cols): Clean Ledger Surface */}
          <div className="lg:col-span-8">
            <section className="rounded-2xl bg-white border border-[var(--brand-border)] shadow-[var(--shadow-subtle)] overflow-hidden">
              {/* Integrated understated pending row if exists */}
              {hasPending && (
                <div className="px-5 py-3 bg-[#FFFBEB]/80 border-b border-[#FDE68A] flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#78350F]">
                    <IconClock size={14} className="text-[#D97706] shrink-0" aria-hidden="true" />
                    <span>
                      طلب {pendingTransactions[0].type === 'deposit' ? 'شحن' : 'سحب'} بقيمة{' '}
                      <strong className="tabular-nums">{pendingTransactions[0].amount.toFixed(2)} ₪</strong>{' '}
                      قيد المراجعة
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setInspectedTransaction(pendingTransactions[0])}
                    className="text-xs font-bold text-[#92400E] hover:underline bg-transparent border-0 p-0 cursor-pointer"
                  >
                    عرض التفاصيل ←
                  </button>
                </div>
              )}

              {/* Toolbar: Title + Minimal Segmented Filter Control */}
              <div className="px-5 py-4 border-b border-[var(--brand-border)] flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-alexandria text-[15px] font-bold text-[var(--brand-dark)] m-0">
                  سجل الحركات
                </h2>

                <div
                  role="tablist"
                  aria-label="تصفية سجل الحركات"
                  className="inline-flex items-center p-1 rounded-xl bg-[var(--brand-bg)] border border-[var(--brand-border)] gap-0.5 flex-wrap"
                >
                  {(
                    [
                      { id: 'all', label: 'الكل' },
                      {
                        id: 'pending',
                        label: pendingTransactions.length > 0 ? `معلقة (${pendingTransactions.length})` : 'معلقة',
                      },
                      { id: 'deposit', label: 'إيداع' },
                      { id: 'withdrawal', label: 'سحب' },
                    ] as const
                  ).map((tab) => {
                    const active = txFilter === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setTxFilter(tab.id)}
                        className={`min-h-[30px] px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer border-0 ${
                          active
                            ? 'bg-white text-[var(--brand-dark)] shadow-[var(--shadow-subtle)]'
                            : 'bg-transparent text-[var(--brand-muted)] hover:text-[var(--brand-dark)]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Ledger Content */}
              {isLoadingTx ? (
                <div className="p-5 space-y-3 animate-pulse">
                  {[1, 2, 3, 4].map((i) => (
                    <div key={i} className="h-14 rounded-xl bg-[var(--brand-bg)]" />
                  ))}
                </div>
              ) : groupedTransactions.length === 0 ? (
                <div className="py-14 px-5 text-center space-y-2.5">
                  <span className="w-11 h-11 rounded-2xl bg-[var(--brand-bg)] border border-[var(--brand-border)] text-[var(--brand-muted)] inline-flex items-center justify-center">
                    <IconReceipt size={20} aria-hidden="true" />
                  </span>
                  <p className="text-sm font-bold text-[var(--brand-dark)] m-0">
                    {txFilter === 'pending'
                      ? 'لا توجد طلبات معلقة حالياً'
                      : txFilter === 'deposit'
                      ? 'لا توجد عمليات شحن مسجلة'
                      : txFilter === 'withdrawal'
                      ? 'لا توجد عمليات سحب مسجلة'
                      : 'لا توجد حركات مالية بعد'}
                  </p>
                  <p className="text-xs text-[var(--brand-muted)] m-0">
                    ستظهر هنا كافة عمليات الشحن والسحب والمشتريات فور تسجيلها.
                  </p>
                </div>
              ) : (
                <div>
                  {groupedTransactions.map((group) => (
                    <div key={group.label}>
                      <div className="px-5 py-2 bg-[var(--brand-bg)]/70 border-y border-[var(--brand-border)] first:border-t-0 text-[11px] font-bold text-[var(--brand-muted)]">
                        {group.label}
                      </div>

                      <div className="divide-y divide-[var(--brand-border)]">
                        {group.items.map((tx) => {
                          const isDeposit = tx.type === 'deposit';
                          const isWithdrawal = tx.type === 'withdrawal';
                          const isCredit = isDeposit || tx.type === 'refund' || tx.type === 'driver_earning';
                          const isApproved = tx.status === 'approved' || tx.status === 'completed' || tx.status === 'refunded';
                          const isPending = tx.status === 'pending';
                          const isRejected = tx.status === 'rejected';

                          const timeStr = new Date(tx.createdAt).toLocaleTimeString('ar-EG', {
                            hour: '2-digit',
                            minute: '2-digit',
                          });

                          const titleLabel = TX_TYPE_LABELS[tx.type] || tx.type;
                          const statusLabel = TX_STATUS_LABELS[tx.status] || tx.status;

                          return (
                            <button
                              key={tx._id}
                              type="button"
                              onClick={() => setInspectedTransaction(tx)}
                              className="w-full px-5 py-3.5 bg-transparent hover:bg-[var(--brand-bg)]/60 border-0 flex items-center justify-between gap-4 text-start cursor-pointer transition-colors"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <span
                                  className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 border ${
                                    isDeposit
                                      ? 'bg-[var(--brand-trust-soft)] text-[var(--brand-trust)] border-[var(--brand-trust-border)]'
                                      : isWithdrawal
                                      ? 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]'
                                      : 'bg-[var(--brand-bg)] text-[var(--brand-muted)] border-[var(--brand-border)]'
                                  }`}
                                >
                                  {isDeposit ? (
                                    <IconArrowDown size={15} aria-hidden="true" />
                                  ) : isWithdrawal ? (
                                    <IconArrowUp size={15} aria-hidden="true" />
                                  ) : (
                                    <IconShoppingBag size={15} aria-hidden="true" />
                                  )}
                                </span>

                                <div className="min-w-0">
                                  <strong className="text-[13px] font-bold text-[var(--brand-dark)] block truncate">
                                    {titleLabel}
                                  </strong>

                                  <div className="flex items-center gap-1.5 text-[11px] text-[var(--brand-muted)] mt-0.5">
                                    <span className="tabular-nums">{timeStr}</span>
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
                                      {statusLabel}
                                    </span>
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                <strong
                                  className={`text-sm font-extrabold tabular-nums ${
                                    isCredit
                                      ? 'text-[var(--brand-trust-deep)]'
                                      : 'text-[var(--brand-dark)]'
                                  }`}
                                  dir="ltr"
                                >
                                  {isCredit ? `+${tx.amount.toFixed(2)}` : `-${tx.amount.toFixed(2)}`} ₪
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
            disabled={isSubmittingDeposit || isCompressing || !proofFile || !selectedDepositAccount}
            className="w-full rounded-full"
          >
            إرسال طلب الشحن
          </Button>
        }
      >
        <div className="space-y-4">
          <DepositAccountSelector
            accounts={publicPaymentAccounts}
            selectedAccountId={selectedDepositAccount?._id ?? null}
            onSelect={(acc) => setSelectedDepositAccountId(acc._id)}
            isLoading={isLoadingPaymentAccounts}
            isError={isPaymentAccountsError}
            onRetry={() => void refetchPaymentAccounts()}
            label="حسابات التحويل المفعّلة:"
          />

          <DepositAccountCard
            account={selectedDepositAccount}
            isLoading={isLoadingPaymentAccounts}
          />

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
                  className="w-full h-11 pr-3.5 pl-12 text-base font-extrabold tabular-nums rounded-[var(--radius-btn)] border border-[var(--brand-border)] bg-[var(--brand-bg)] text-[var(--brand-dark)] focus:bg-white focus:border-[var(--brand-primary)] focus:outline-none"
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
                <div className="border border-dashed border-[var(--brand-border)] rounded-xl p-5 text-center bg-[var(--brand-bg)]">
                  <span className="text-xs font-bold text-[var(--brand-muted)]">
                    جارٍ تجهيز صورة الإشعار...
                  </span>
                </div>
              ) : compressionResult ? (
                <div className="border border-[var(--brand-border)] rounded-xl p-3 bg-[var(--brand-bg)] flex items-center justify-between gap-3">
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
                  className="w-full border-2 border-dashed border-[var(--brand-border)] hover:border-[var(--brand-primary)] rounded-xl p-5 text-center bg-[var(--brand-bg)] hover:bg-white transition-colors cursor-pointer"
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
              !resolvedWithdrawFields.accountNumber.trim() ||
              !resolvedWithdrawFields.accountName.trim()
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
            <div className="bg-[var(--brand-bg)] rounded-xl border border-[var(--brand-border)] p-3.5">
              <WithdrawalChannelFields
                railId={withdrawRail}
                fields={resolvedWithdrawFields}
                onChange={(up) => setWithdrawFieldsDraft((prev) => ({ ...prev, ...up }))}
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
                  className="w-full h-11 pr-3.5 pl-12 text-base font-extrabold tabular-nums rounded-[var(--radius-btn)] border border-[var(--brand-border)] bg-[var(--brand-bg)] text-[var(--brand-dark)] focus:bg-white focus:border-[var(--brand-primary)] focus:outline-none"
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
            if (cancelIdempRef.current?.id !== id) {
              cancelIdempRef.current = { id, key: generateIdempotencyKey() };
            }
            cancelTransaction(
              { transactionId: id, idempotencyKey: cancelIdempRef.current.key },
              {
                onSuccess: (res) => {
                  if (!res.success) return;
                  cancelIdempRef.current = null;
                  setInspectedTransaction(null);
                },
              }
            );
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
      fallback={<BrandLoader label="جارٍ تحميل المحفظة..." />}
    >
      <WalletContent />
    </Suspense>
  );
}

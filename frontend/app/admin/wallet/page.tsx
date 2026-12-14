'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  useAdminWalletTransactionsQuery,
  useAdminWalletPendingCountQuery,
  useAdminWalletMutations,
} from '@/features/admin/queries/useAdminQueries';
import { AdminWalletMasterDetail } from '@/features/admin/components/AdminWalletMasterDetail';
import { AdminWalletLedgerTable } from '@/features/admin/components/AdminWalletLedgerTable';

export default function AdminWalletPage() {
  const [viewMode, setViewMode] = useState<'pending' | 'ledger'>('pending');

  const { data: pendingStats, isLoading: isLoadingPending, refetch: refetchPending } =
    useAdminWalletPendingCountQuery({
      refetchInterval: viewMode === 'pending' ? 3000 : false,
    });

  const { data: allTransactionsRes, isLoading: isLoadingAll, refetch: refetchAll } =
    useAdminWalletTransactionsQuery({
      limit: 100,
      enabled: viewMode === 'ledger',
      refetchInterval: viewMode === 'ledger' ? 5000 : false,
    });

  const {
    approveDeposit,
    isApprovingDeposit,
    rejectDeposit,
    isRejectingDeposit,
    approveWithdrawal,
    isApprovingWithdrawal,
    rejectWithdrawal,
    isRejectingWithdrawal,
  } = useAdminWalletMutations();

  const isBusy =
    isApprovingDeposit ||
    isRejectingDeposit ||
    isApprovingWithdrawal ||
    isRejectingWithdrawal;

  const pendingItems = pendingStats?.pendingItems || [];
  const allTransactions = allTransactionsRes?.data || [];
  const pendingDepositsSum = pendingItems
    .filter((t) => t.type === 'deposit')
    .reduce((s, t) => s + (Number(t.amount) || Number(t.requestedAmount) || 0), 0);
  const pendingWithdrawalsSum = pendingItems
    .filter((t) => t.type === 'withdrawal')
    .reduce((s, t) => s + (Number(t.amount) || Number(t.requestedAmount) || 0), 0);

  const handleRefresh = () => {
    refetchPending();
    if (viewMode === 'ledger') {
      refetchAll();
    }
  };

  return (
    <div className="space-y-6 font-almarai text-right">
      {/* 1. Header Mission & Executive KPIs */}
      <div className="bg-brand-card rounded-[14px] border border-brand-border p-5 sm:p-6 shadow-2xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-brand-primary" />
              <h2 className="text-lg sm:text-xl font-black text-brand-dark tracking-tight m-0">
                المحفظة والتدقيق المالي
              </h2>
            </div>
            <p className="text-xs text-brand-muted max-w-xl leading-relaxed m-0">
              حوكمة العمليات المالية وتدقيق إيصالات الشحن البنكي وجوال باي واعتماد الأرصدة والسحوبات للزبائن والتجار.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <Link
              href="/admin/payment-accounts"
              className="h-9 px-3.5 rounded-[8px] border border-brand-primary/30 bg-brand-primary-soft text-brand-primary hover:bg-brand-primary hover:text-white text-xs font-black transition-all inline-flex items-center no-underline"
            >
              إدارة حسابات الدفع ←
            </Link>

            <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[8px] bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-bold">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>تحديث حي</span>
            </span>

            <button
              type="button"
              onClick={handleRefresh}
              disabled={isBusy}
              className="h-9 px-3.5 rounded-[8px] border border-brand-border bg-brand-surface text-brand-dark hover:bg-brand-card text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer active:scale-95 shadow-2xs"
              title="تحديث فوري للبيانات"
            >
              <svg className="w-3.5 h-3.5 text-brand-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
              <span>تحديث</span>
            </button>
          </div>
        </div>

        {/* Executive KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-xl border border-brand-border bg-brand-surface/60 p-3.5 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold text-brand-muted block">طلبات شحن معلقة</span>
              <strong className="text-lg font-black text-brand-trust tabular-nums">
                {pendingDepositsSum.toFixed(2)} ₪
              </strong>
            </div>
            <span className="text-xs font-black px-2.5 py-1 rounded-lg bg-brand-card border border-brand-border text-brand-dark">
              {pendingStats?.pendingDepositsCount || 0} طلب
            </span>
          </div>

          <div className="rounded-xl border border-brand-border bg-brand-surface/60 p-3.5 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold text-brand-muted block">طلبات سحب معلقة</span>
              <strong className="text-lg font-black text-amber-700 tabular-nums">
                {pendingWithdrawalsSum.toFixed(2)} ₪
              </strong>
            </div>
            <span className="text-xs font-black px-2.5 py-1 rounded-lg bg-brand-card border border-brand-border text-brand-dark">
              {pendingStats?.pendingWithdrawalsCount || 0} طلب
            </span>
          </div>

          <div className="rounded-xl border border-brand-border bg-brand-surface/60 p-3.5 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold text-brand-muted block">إجمالي المبالغ قيد المراجعة</span>
              <strong className="text-lg font-black text-brand-dark tabular-nums">
                {(pendingStats?.totalPendingAmount || 0).toFixed(2)} ₪
              </strong>
            </div>
            <span className="text-xs font-black px-2.5 py-1 rounded-lg bg-brand-card border border-brand-border text-brand-dark">
              {pendingStats?.totalPendingCount || 0} إجمالي
            </span>
          </div>
        </div>

        {/* View Tabs */}
        <div className="flex items-center gap-2 pt-2 border-t border-brand-border/60">
          <button
            type="button"
            onClick={() => setViewMode('pending')}
            className={`px-4 py-2 rounded-[8px] text-xs font-black transition-all cursor-pointer flex items-center gap-2 active:scale-95 ${
              viewMode === 'pending'
                ? 'bg-brand-dark text-white shadow-2xs'
                : 'bg-brand-surface text-brand-muted hover:text-brand-dark'
            }`}
          >
            <span>طلبات بانتظار التدقيق</span>
            {(pendingStats?.totalPendingCount || 0) > 0 ? (
              <span className="px-1.5 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-black leading-none animate-pulse">
                {pendingStats?.totalPendingCount}
              </span>
            ) : (
              <span className="px-1.5 py-0.5 rounded-full bg-stone-200 text-stone-700 text-[10px] font-black leading-none">
                0
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setViewMode('ledger')}
            className={`px-4 py-2 rounded-[8px] text-xs font-black transition-all cursor-pointer flex items-center gap-2 active:scale-95 ${
              viewMode === 'ledger'
                ? 'bg-brand-dark text-white shadow-2xs'
                : 'bg-brand-surface text-brand-muted hover:text-brand-dark'
            }`}
          >
            <span>سجل المعاملات العام</span>
          </button>
        </div>
      </div>

      {/* 2. Main Content Workspace */}
      {viewMode === 'pending' ? (
        isLoadingPending ? (
          <div className="py-24 text-center space-y-3">
            <div className="w-8 h-8 border-2 border-brand-primary border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-xs font-bold text-brand-muted">جارٍ فحص وتحديث طلبات المحفظة المعلقة...</p>
          </div>
        ) : (
          <AdminWalletMasterDetail
            pendingTransactions={pendingItems}
            onApproveDeposit={(id, amount) => approveDeposit({ transactionId: id, amount })}
            onRejectDeposit={(id, reason) => rejectDeposit({ transactionId: id, rejectReason: reason })}
            onApproveWithdrawal={(id, ref, amount) =>
              approveWithdrawal({ transactionId: id, payoutReference: ref, amount })
            }
            onRejectWithdrawal={(id, reason) => rejectWithdrawal({ transactionId: id, rejectReason: reason })}
            isBusy={isBusy}
          />
        )
      ) : (
        <AdminWalletLedgerTable
          transactions={allTransactions}
          isLoading={isLoadingAll}
        />
      )}
    </div>
  );
}

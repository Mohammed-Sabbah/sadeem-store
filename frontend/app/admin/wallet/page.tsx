'use client';

import React, { useState } from 'react';
import {
  useAdminOverviewQuery,
  useAdminWalletMutations,
  useAdminWalletPendingCountQuery,
  useAdminWalletTransactionsQuery,
} from '@/features/admin/queries/useAdminQueries';
import { AdminWalletMasterDetail } from '@/features/admin/components/AdminWalletMasterDetail';
import { AdminWalletLedgerTable } from '@/features/admin/components/AdminWalletLedgerTable';
import {
  Wallet,
  ArrowDownLeft,
  ArrowUpRight,
  Clock,
  RefreshCw,
  CheckSquare,
  ListOrdered,
  TrendingUp,
  Truck,
  Store,
  Bike,
  RotateCcw,
  Percent,
} from 'lucide-react';

const LEDGER_LIMIT = 25;

export default function AdminWalletPage() {
  const [viewMode, setViewMode] = useState<'pending' | 'ledger'>('pending');
  const [ledgerPage, setLedgerPage] = useState(1);
  const [ledgerStatus, setLedgerStatus] = useState('all');
  const [ledgerType, setLedgerType] = useState('all');
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [ledgerFrom, setLedgerFrom] = useState('');
  const [ledgerTo, setLedgerTo] = useState('');

  const { metrics: overviewMetrics } = useAdminOverviewQuery();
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

  // Fetch pending summary and counts (Auto-refreshes every 3s when in pending view)
  const {
    data: pendingStats,
    isLoading: isLoadingPending,
    isError: isPendingError,
    error: pendingError,
    refetch: refetchPending,
  } = useAdminWalletPendingCountQuery({
    refetchInterval: viewMode === 'pending' ? 3000 : false,
  });

  // Fetch paginated & filtered transactions + ledger summary from backend
  const {
    data: allTransactionsRes,
    isLoading: isLoadingAll,
    isFetching: isFetchingAll,
    isError: isLedgerError,
    error: ledgerError,
    refetch: refetchAll,
  } = useAdminWalletTransactionsQuery({
    status: ledgerStatus !== 'all' ? ledgerStatus : undefined,
    type: ledgerType !== 'all' ? ledgerType : undefined,
    search: ledgerSearch.trim() || undefined,
    createdFrom: ledgerFrom || undefined,
    createdTo: ledgerTo || undefined,
    offset: (ledgerPage - 1) * LEDGER_LIMIT,
    limit: LEDGER_LIMIT,
    enabled: viewMode === 'ledger',
    refetchInterval: viewMode === 'ledger' ? 5000 : false,
  });

  const handleRefresh = () => {
    if (viewMode === 'pending') {
      refetchPending();
    } else {
      refetchAll();
    }
  };

  const handleClearFilters = () => {
    setLedgerStatus('all');
    setLedgerType('all');
    setLedgerSearch('');
    setLedgerFrom('');
    setLedgerTo('');
    setLedgerPage(1);
  };

  const pendingItems = pendingStats?.pendingItems || [];
  const pendingDepositsSum = pendingStats?.pendingDepositsAmount ?? pendingItems
    .filter((t) => t.type === 'deposit')
    .reduce((acc, t) => acc + t.amount, 0);
  const pendingWithdrawalsSum = pendingStats?.pendingWithdrawalsAmount ?? pendingItems
    .filter((t) => t.type === 'withdrawal')
    .reduce((acc, t) => acc + t.amount, 0);
  const totalPendingCount =
    pendingStats?.totalPendingCount ??
    (pendingStats?.pendingDepositsCount || 0) + (pendingStats?.pendingWithdrawalsCount || 0);
  const allTransactions = allTransactionsRes?.data || [];
  const totalLedgerCount = allTransactionsRes?.total || 0;
  const totalLedgerPages = allTransactionsRes?.totalPages || 1;
  const summary = allTransactionsRes?.summary;

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-slate-900 flex items-center gap-2.5">
            <Wallet className="w-7 h-7 text-brand-ocean" />
            <span>المالية والمحفظة</span>
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            التدقيق المالي لطلبات الشحن والسحب، ومتابعة سجل الحركات والعمولات والتحويلات المعتمدة
          </p>
        </div>

        <button
          type="button"
          onClick={handleRefresh}
          className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-sm rounded-xl transition-colors shadow-sm self-start sm:self-auto"
        >
          <RefreshCw
            className={`w-4 h-4 ${isLoadingPending || isLoadingAll || isFetchingAll ? 'animate-spin text-brand-ocean' : ''}`}
          />
          <span>تحديث البيانات</span>
        </button>
      </div>

      {/* Top Financial KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Pending Deposits Sum */}
        <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-sm flex items-start justify-between">
          <div>
            <p className="text-xs font-bold text-slate-500 mb-1">إيداعات بانتظار المراجعة</p>
            <h3 className="text-2xl font-black text-brand-trust font-mono">
              {pendingDepositsSum.toFixed(2)} ₪
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              {pendingStats?.pendingDepositsCount || 0} طلبات شحن معلقة
            </p>
          </div>
          <div className="p-2.5 rounded-xl bg-brand-trust/10 text-brand-trust">
            <ArrowDownLeft className="w-5 h-5" />
          </div>
        </div>

        {/* Pending Withdrawals Sum */}
        <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-sm flex items-start justify-between">
          <div>
            <p className="text-xs font-bold text-slate-500 mb-1">سحوبات بانتظار التحويل</p>
            <h3 className="text-2xl font-black text-amber-600 font-mono">
              {pendingWithdrawalsSum.toFixed(2)} ₪
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              {pendingStats?.pendingWithdrawalsCount || 0} طلبات سحب معلقة
            </p>
          </div>
          <div className="p-2.5 rounded-xl bg-amber-500/10 text-amber-600">
            <ArrowUpRight className="w-5 h-5" />
          </div>
        </div>

        {/* Total Pending Amount */}
        <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-sm flex items-start justify-between">
          <div>
            <p className="text-xs font-bold text-slate-500 mb-1">إجمالي المبالغ المعلقة</p>
            <h3 className="text-2xl font-black text-slate-900 font-mono">
              {pendingStats?.totalPendingAmount?.toFixed(2) || '0.00'} ₪
            </h3>
            <p className="text-xs text-slate-400 mt-1">قيمة جميع الطلبات غير المدققة</p>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-100 text-slate-600">
            <Clock className="w-5 h-5" />
          </div>
        </div>

        {/* Total Wallets Balance */}
        <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-sm flex items-start justify-between">
          <div>
            <p className="text-xs font-bold text-slate-500 mb-1">إجمالي أرصدة المحافظ</p>
            <h3 className="text-2xl font-black text-brand-ocean font-mono">
              {overviewMetrics.totalUserWalletBalance.toFixed(2)} ₪
            </h3>
            <p className="text-xs text-slate-400 mt-1">الرصيد المتاح لدى المستخدمين</p>
          </div>
          <div className="p-2.5 rounded-xl bg-brand-ocean/10 text-brand-ocean">
            <Wallet className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Mode Switcher Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setViewMode('pending')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-sm transition-all ${
              viewMode === 'pending'
                ? 'bg-slate-900 text-white shadow-sm'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            <CheckSquare className="w-4 h-4" />
            <span>طلبات بانتظار التدقيق</span>
            {totalPendingCount > 0 && (
              <span
                className={`px-2 py-0.5 rounded-full text-xs font-bold font-mono ${
                  viewMode === 'pending' ? 'bg-brand-solar text-slate-900' : 'bg-brand-danger text-white'
                }`}
              >
                {totalPendingCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setViewMode('ledger')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-sm transition-all ${
              viewMode === 'ledger'
                ? 'bg-slate-900 text-white shadow-sm'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            <ListOrdered className="w-4 h-4" />
            <span>سجل المعاملات العام</span>
          </button>
        </div>

        {viewMode === 'ledger' && (ledgerFrom || ledgerTo) && (
          <p className="text-xs font-bold text-brand-ocean bg-brand-ocean/10 px-3 py-1.5 rounded-lg">
            ملخص التدفقات أدناه يعكس الفترة المحددة ({ledgerFrom || '...'} ← {ledgerTo || '...'})
          </p>
        )}
      </div>

      {/* Ledger Financial Breakdown Strip (from Backend Summary) */}
      {viewMode === 'ledger' && summary && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
          <div className="bg-white rounded-xl p-3.5 border border-emerald-200/80 shadow-sm">
            <div className="flex items-center justify-between text-emerald-700 mb-1">
              <span className="text-[11px] font-bold">إيداعات معتمدة</span>
              <ArrowDownLeft className="w-3.5 h-3.5" />
            </div>
            <p className="text-base font-black font-mono text-slate-900">
              {summary.approvedDeposits.toFixed(2)} ₪
            </p>
          </div>

          <div className="bg-white rounded-xl p-3.5 border border-amber-200/80 shadow-sm">
            <div className="flex items-center justify-between text-amber-700 mb-1">
              <span className="text-[11px] font-bold">سحوبات معتمدة</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </div>
            <p className="text-base font-black font-mono text-slate-900">
              {summary.approvedWithdrawals.toFixed(2)} ₪
            </p>
          </div>

          <div className="bg-white rounded-xl p-3.5 border border-indigo-200/80 shadow-sm">
            <div className="flex items-center justify-between text-indigo-700 mb-1">
              <span className="text-[11px] font-bold">عمولة الطلبات</span>
              <TrendingUp className="w-3.5 h-3.5" />
            </div>
            <p className="text-base font-black font-mono text-slate-900">
              {summary.completedOrderCommissions.toFixed(2)} ₪
            </p>
          </div>

          <div className="bg-white rounded-xl p-3.5 border border-violet-200/80 shadow-sm">
            <div className="flex items-center justify-between text-violet-700 mb-1">
              <span className="text-[11px] font-bold">عمولة التوصيل 30%</span>
              <Truck className="w-3.5 h-3.5" />
            </div>
            <p className="text-base font-black font-mono text-slate-900">
              {summary.approvedDeliveryCommissions.toFixed(2)} ₪
            </p>
          </div>

          <div className="bg-white rounded-xl p-3.5 border border-rose-200/80 shadow-sm">
            <div className="flex items-center justify-between text-rose-700 mb-1">
              <span className="text-[11px] font-bold">عمولة جوال باي 1%</span>
              <Percent className="w-3.5 h-3.5" />
            </div>
            <p className="text-base font-black font-mono text-slate-900">
              {summary.approvedJawwalCommissions.toFixed(2)} ₪
            </p>
          </div>

          <div className="bg-white rounded-xl p-3.5 border border-orange-200/80 shadow-sm">
            <div className="flex items-center justify-between text-orange-700 mb-1">
              <span className="text-[11px] font-bold">تحويلات المتاجر</span>
              <Store className="w-3.5 h-3.5" />
            </div>
            <p className="text-base font-black font-mono text-slate-900">
              {summary.approvedStorePayouts.toFixed(2)} ₪
            </p>
          </div>

          <div className="bg-white rounded-xl p-3.5 border border-orange-200/80 shadow-sm">
            <div className="flex items-center justify-between text-orange-700 mb-1">
              <span className="text-[11px] font-bold">تحويلات السائقين</span>
              <Bike className="w-3.5 h-3.5" />
            </div>
            <p className="text-base font-black font-mono text-slate-900">
              {summary.approvedDriverPayouts.toFixed(2)} ₪
            </p>
          </div>

          <div className="bg-white rounded-xl p-3.5 border border-sky-200/80 shadow-sm">
            <div className="flex items-center justify-between text-sky-700 mb-1">
              <span className="text-[11px] font-bold">استردادات العملاء</span>
              <RotateCcw className="w-3.5 h-3.5" />
            </div>
            <p className="text-base font-black font-mono text-slate-900">
              {summary.approvedRefunds.toFixed(2)} ₪
            </p>
          </div>
        </div>
      )}

      {/* Main Content View */}
      {viewMode === 'pending' ? (
        isPendingError ? (
          <div className="bg-red-50 border border-red-200 rounded-2xl p-6 text-center space-y-3">
            <p className="text-sm font-bold text-red-700">
              {pendingError instanceof Error ? pendingError.message : 'تعذر تحميل طلبات الشحن والسحب المعلقة'}
            </p>
            <button
              type="button"
              onClick={() => void refetchPending()}
              className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-700 transition-colors"
            >
              إعادة المحاولة
            </button>
          </div>
        ) : (
        <AdminWalletMasterDetail
          pendingTransactions={pendingItems}
          onApproveDeposit={(transactionId, amount) => approveDeposit({ transactionId, amount })}
          onRejectDeposit={(transactionId, rejectReason) => rejectDeposit({ transactionId, rejectReason })}
          onApproveWithdrawal={(transactionId, payoutReference, amount) =>
            approveWithdrawal({ transactionId, payoutReference, amount })
          }
          onRejectWithdrawal={(transactionId, rejectReason) =>
            rejectWithdrawal({ transactionId, rejectReason })
          }
          isBusy={
            isApprovingDeposit ||
            isRejectingDeposit ||
            isApprovingWithdrawal ||
            isRejectingWithdrawal
          }
        />
        )
      ) : (
        isLedgerError ? (
          <div className="bg-red-50 border border-red-200 rounded-2xl p-6 text-center space-y-3">
            <p className="text-sm font-bold text-red-700">
              {ledgerError instanceof Error ? ledgerError.message : 'تعذر تحميل سجل المعاملات'}
            </p>
            <button
              type="button"
              onClick={() => void refetchAll()}
              className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-700 transition-colors"
            >
              إعادة المحاولة
            </button>
          </div>
        ) : (
        <AdminWalletLedgerTable
          transactions={allTransactions}
          total={totalLedgerCount}
          page={allTransactionsRes?.page || ledgerPage}
          totalPages={totalLedgerPages}
          isLoading={isLoadingAll}
          isFetching={isFetchingAll}
          statusFilter={ledgerStatus}
          onStatusChange={(next) => {
            setLedgerStatus(next);
            setLedgerPage(1);
          }}
          typeFilter={ledgerType}
          onTypeChange={(next) => {
            setLedgerType(next);
            setLedgerPage(1);
          }}
          searchQuery={ledgerSearch}
          onSearchChange={(next) => {
            setLedgerSearch(next);
            setLedgerPage(1);
          }}
          createdFrom={ledgerFrom}
          onCreatedFromChange={(next) => {
            setLedgerFrom(next);
            setLedgerPage(1);
          }}
          createdTo={ledgerTo}
          onCreatedToChange={(next) => {
            setLedgerTo(next);
            setLedgerPage(1);
          }}
          onPageChange={setLedgerPage}
          onClearFilters={handleClearFilters}
        />
        )
      )}
    </div>
  );
}

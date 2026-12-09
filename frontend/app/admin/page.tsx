'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Clock, RefreshCw, Wallet } from 'lucide-react';
import {
  useAdminOverviewQuery,
  useAdminStoreMutations,
} from '@/features/admin/queries/useAdminQueries';
import { AdminPulseMetrics } from '@/features/admin/components/AdminPulseMetrics';
import { AdminRecentApplications } from '@/features/admin/components/AdminRecentApplications';
import {
  buildLast7DaysSeries,
  StatusBreakdownBar,
  WeeklyActivityChart,
} from '@/components/ui/DashboardCharts';

export default function AdminPage() {
  const {
    metrics,
    pendingStoresList,
    ordersList,
    pendingDispatchOrders,
    pendingWalletItems,
    isLoading,
    refetch,
  } = useAdminOverviewQuery();
  const { approveStore, rejectStore, isApproving, isRejecting } = useAdminStoreMutations();

  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastRefreshed, setLastRefreshed] = useState<string>('الآن');

  const weeklySeries = useMemo(() => buildLast7DaysSeries(ordersList), [ordersList]);

  const orderStatusSegments = useMemo(
    () => [
      { label: 'بانتظار التجميع', count: metrics.pendingOrders, color: '#D97706' },
      { label: 'قيد التوصيل', count: metrics.inTransitOrders, color: '#03749E' },
      { label: 'مكتملة', count: metrics.deliveredOrders, color: '#107A50' },
      { label: 'ملغاة', count: metrics.cancelledOrders, color: '#CBD5E1' },
    ],
    [metrics]
  );

  const citySegments = useMemo(() => {
    const palette = ['#03749E', '#107A50', '#3B82F6', '#D97706', '#94A3B8'];
    return (metrics.storesByCity || []).map((c, idx) => ({
      label: c.city,
      count: c.count,
      color: palette[idx % palette.length],
    }));
  }, [metrics.storesByCity]);

  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    await refetch();
    const now = new Date();
    setLastRefreshed(now.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }));
    setTimeout(() => setIsRefreshing(false), 400);
  };

  return (
    <div className="space-y-6 sm:space-y-7 font-almarai text-right pb-6">
      {/* 1. Calm Borderless Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pt-1">
        <div className="space-y-1">
          <h1 className="text-xl sm:text-2xl font-extrabold text-brand-dark tracking-tight m-0">
            نظرة عامة على المنصة
          </h1>
          <p className="text-xs sm:text-sm text-brand-muted m-0">
            ملخص المبيعات والطلبات والحسابات الجارية في سَدِيم.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            href="/admin/orders"
            className="h-9 px-3.5 rounded-xl bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-bold inline-flex items-center no-underline transition-colors shadow-2xs"
          >
            إدارة الطلبات
            {metrics.pendingOrders > 0 && (
              <span className="mr-1.5 px-1.5 py-0.5 rounded-md bg-white/20 text-[10px] tabular-nums">
                {metrics.pendingOrders}
              </span>
            )}
          </Link>
          <Link
            href="/admin/wallet"
            className="h-9 px-3.5 rounded-xl border border-brand-border/80 bg-white hover:bg-brand-bg text-brand-dark text-xs font-bold inline-flex items-center no-underline transition-colors"
          >
            المحفظة ({metrics.pendingWalletRequestsCount})
          </Link>
          <button
            type="button"
            onClick={() => void handleManualRefresh()}
            disabled={isRefreshing || isLoading}
            className="h-9 px-3.5 rounded-xl border border-brand-border/80 bg-white text-brand-muted hover:text-brand-dark hover:bg-brand-bg text-xs font-medium transition-colors disabled:opacity-50 cursor-pointer inline-flex items-center gap-1.5"
            title={`آخر تحديث: ${lastRefreshed}`}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>{isRefreshing ? 'تحديث...' : 'تحديث'}</span>
          </button>
        </div>
      </div>

      {/* 2. 4 Airy KPI Cards */}
      <AdminPulseMetrics metrics={metrics} isLoading={isLoading} />

      {/* 3. Balanced Analytics Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7">
          <WeeklyActivityChart
            title="حركة المبيعات والطلبات"
            subtitle="تحليل آخر 7 أيام من الطلبات المسجلة"
            data={weeklySeries}
            metric="revenue"
          />
        </div>

        <div className="lg:col-span-5">
          <StatusBreakdownBar
            title="توزيع حالات الطلبات"
            subtitle="نسبة الإنجاز الحالية في المنصة"
            segments={orderStatusSegments}
            totalLabel="طلب"
          />
        </div>
      </div>

      {/* 4. Actionable Dashboard Queues */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Pending Orders Awaiting Courier Dispatch */}
        <section className="lg:col-span-6 rounded-2xl bg-brand-card border border-brand-border/75 shadow-[0_1px_3px_rgba(23,23,42,0.03)] overflow-hidden">
          <div className="px-5 sm:px-6 py-4 border-b border-brand-border/60 flex items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
                <Clock className="w-4 h-4" strokeWidth={2} />
              </div>
              <div>
                <h3 className="text-[15px] font-bold text-brand-dark m-0">
                  طلبات بانتظار التجميع
                </h3>
                <p className="text-xs text-brand-muted m-0 mt-0.5">
                  تحتاج لتكليف مندوب توصيل
                </p>
              </div>
            </div>
            <Link
              href="/admin/orders"
              className="text-xs font-bold text-brand-primary hover:underline no-underline shrink-0"
            >
              عرض الكل &larr;
            </Link>
          </div>

          {pendingDispatchOrders.length === 0 ? (
            <div className="py-12 px-5 text-center text-xs font-medium text-brand-muted">
              لا توجد طلبات بانتظار التجميع حالياً.
            </div>
          ) : (
            <ul className="m-0 p-0 list-none divide-y divide-brand-border/50">
              {pendingDispatchOrders.slice(0, 5).map((ord) => (
                <li
                  key={ord._id}
                  className="px-5 sm:px-6 py-3.5 flex items-center justify-between gap-3 text-xs hover:bg-brand-bg/50 transition-colors"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-brand-dark" dir="ltr">
                        #{ord._id.slice(-6).toUpperCase()}
                      </span>
                      <span className="font-bold text-brand-dark truncate">
                        {ord.storeId?.name || 'متجر'}
                      </span>
                    </div>
                    <span className="text-[11px] text-brand-muted block truncate">
                      {ord.userId?.name || 'عميل'} ·{' '}
                      {new Date(ord.createdAt).toLocaleDateString('ar-EG')}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-extrabold text-brand-dark tabular-nums">
                      {ord.subtotal} ₪
                    </span>
                    <Link
                      href="/admin/orders"
                      className="px-3 py-1.5 rounded-lg bg-brand-primary-soft text-brand-primary text-[11px] font-bold no-underline hover:bg-brand-primary hover:text-white transition-colors"
                    >
                      تكليف
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Pending Wallet Deposits / Withdrawals */}
        <section className="lg:col-span-6 rounded-2xl bg-brand-card border border-brand-border/75 shadow-[0_1px_3px_rgba(23,23,42,0.03)] overflow-hidden">
          <div className="px-5 sm:px-6 py-4 border-b border-brand-border/60 flex items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-brand-primary-soft text-brand-primary flex items-center justify-center shrink-0">
                <Wallet className="w-4 h-4" strokeWidth={2} />
              </div>
              <div>
                <h3 className="text-[15px] font-bold text-brand-dark m-0">
                  طلبات المحفظة المعلقة
                </h3>
                <p className="text-xs text-brand-muted m-0 mt-0.5">
                  شحن رصيد وسحوبات بانتظار التدقيق
                </p>
              </div>
            </div>
            <Link
              href="/admin/wallet"
              className="text-xs font-bold text-brand-primary hover:underline no-underline shrink-0"
            >
              فتح المحفظة &larr;
            </Link>
          </div>

          {pendingWalletItems.length === 0 ? (
            <div className="py-12 px-5 text-center text-xs font-medium text-brand-muted">
              جميع طلبات الشحن والسحب مدققة حالياً.
            </div>
          ) : (
            <ul className="m-0 p-0 list-none divide-y divide-brand-border/50">
              {pendingWalletItems.slice(0, 5).map((tx) => (
                <li
                  key={tx._id}
                  className="px-5 sm:px-6 py-3.5 flex items-center justify-between gap-3 text-xs hover:bg-brand-bg/50 transition-colors"
                >
                  <div className="min-w-0 space-y-0.5">
                    <span className="font-bold text-brand-dark block truncate">
                      {tx.type === 'deposit' ? 'شحن رصيد' : 'طلب سحب'} ·{' '}
                      {tx.userId?.name || 'مستخدم'}
                    </span>
                    <span className="text-[11px] text-brand-muted block">
                      {new Date(tx.createdAt).toLocaleString('ar-EG', {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-extrabold text-brand-dark tabular-nums">
                      {tx.amount} ₪
                    </span>
                    <Link
                      href="/admin/wallet"
                      className="px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200/80 text-amber-800 text-[11px] font-bold no-underline hover:bg-amber-100 transition-colors"
                    >
                      تدقيق
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* 5. Stores by City + Pending Applications */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className={pendingStoresList.length > 0 ? 'lg:col-span-5' : 'lg:col-span-12'}>
          <StatusBreakdownBar
            title="توزيع المتاجر حسب المنطقة"
            subtitle="المتاجر المسجلة في المحافظة الوسطى"
            segments={citySegments}
            totalLabel="متجر"
          />
        </div>

        {pendingStoresList.length > 0 && (
          <div className="lg:col-span-7">
            <AdminRecentApplications
              pendingStores={pendingStoresList}
              onApprove={approveStore}
              onReject={rejectStore}
              isApproving={isApproving}
              isRejecting={isRejecting}
            />
          </div>
        )}
      </div>
    </div>
  );
}

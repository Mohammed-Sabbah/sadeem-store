'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { RefreshCw } from 'lucide-react';
import {
  useAdminOverviewQuery,
  useAdminStoreMutations,
} from '@/features/admin/queries/useAdminQueries';
import { AdminAttentionStrip } from '@/features/admin/components/AdminAttentionStrip';
import { AdminPlatformProfitSection } from '@/features/admin/components/AdminPlatformProfitSection';
import { AdminPulseMetrics } from '@/features/admin/components/AdminPulseMetrics';
import { AdminRecentApplications } from '@/features/admin/components/AdminRecentApplications';
import {
  AdminDispatchQueueCard,
  AdminFinancialCatalogCard,
  AdminRecentAuditCard,
  AdminWalletQueueCard,
} from '@/features/admin/components/AdminOverviewQueues';
import {
  StatusBreakdownBar,
  WeeklyActivityChart,
} from '@/components/ui/DashboardCharts';

export default function AdminPage() {
  const {
    generatedAt,
    metrics,
    weeklySeries,
    pendingStoresList,
    pendingDispatchOrders,
    failedDeliveryTasks,
    pendingAssignTasks,
    pendingWalletItems,
    recentAuditLogs,
    isLoading,
    isFetching,
    refetch,
  } = useAdminOverviewQuery();
  const { approveStore, rejectStore, isApproving, isRejecting } = useAdminStoreMutations();

  const [isRefreshing, setIsRefreshing] = useState(false);

  const lastUpdatedLabel = useMemo(() => {
    if (!generatedAt) return 'الآن';
    const dt = new Date(generatedAt);
    if (Number.isNaN(dt.getTime())) return 'الآن';
    return dt.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
  }, [generatedAt]);

  const orderStatusSegments = useMemo(() => {
    const b = metrics.orderStatusBreakdown;
    return [
      { label: 'بانتظار المتجر / التجهيز', count: (b?.pending || 0) + (b?.preparing || 0), color: '#F59E0B' },
      { label: 'جاهز للشحن', count: b?.ready || 0, color: '#FB923C' },
      {
        label: 'قيد التجميع والتوصيل',
        count: (b?.collecting || 0) + (b?.collected || 0) + (b?.in_delivery || 0),
        color: '#03749E',
      },
      { label: 'مكتملة (مسلّمة)', count: b?.delivered || 0, color: '#107A50' },
      { label: 'ملغاة', count: b?.cancelled || 0, color: '#CBD5E1' },
    ];
  }, [metrics.orderStatusBreakdown]);

  const regionSegments = useMemo(() => {
    const palette = ['#03749E', '#107A50', '#3B82F6', '#D97706', '#6366F1', '#94A3B8'];
    const byName = new Map<string, number>();
    for (const r of metrics.storesByRegion || []) {
      const label = r.region || 'غير محدد';
      byName.set(label, (byName.get(label) || 0) + r.count);
    }
    return Array.from(byName.entries()).map(([label, count], idx) => ({
      label,
      count,
      color: palette[idx % palette.length],
    }));
  }, [metrics.storesByRegion]);

  const dispatchActionCount =
    (metrics.failedDeliveries || 0) +
    (metrics.readyForDispatchCount || 0) +
    (metrics.pendingAssignDeliveries || 0);

  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    await refetch();
    setTimeout(() => setIsRefreshing(false), 350);
  };

  return (
    <div className="space-y-5 sm:space-y-6 font-almarai text-right pb-8">
      {/* 1. Header & Quick Operational Shortcuts */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pt-1">
        <div className="space-y-1">
          <h1 className="text-xl sm:text-2xl font-extrabold text-brand-dark tracking-tight m-0">
            نظرة عامة على المنصة
          </h1>
          <p className="text-xs sm:text-sm text-brand-muted m-0">
            متابعة المبيعات والعمليات اللوجستية والمالية في سَدِيم · آخر تحديث: {lastUpdatedLabel}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            href="/admin/delivery"
            className="h-9 px-3.5 rounded-xl bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-bold inline-flex items-center no-underline transition-colors shadow-2xs"
          >
            لوحة التوصيل
            {dispatchActionCount > 0 && (
              <span className="mr-1.5 px-1.5 py-0.5 rounded-md bg-white/20 text-[10px] tabular-nums">
                {dispatchActionCount}
              </span>
            )}
          </Link>
          <Link
            href="/admin/orders"
            className="h-9 px-3.5 rounded-xl border border-brand-border/80 bg-white hover:bg-brand-bg text-brand-dark text-xs font-bold inline-flex items-center no-underline transition-colors"
          >
            الطلبات ({metrics.totalOrders})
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
            disabled={isRefreshing || isLoading || isFetching}
            className="h-9 px-3.5 rounded-xl border border-brand-border/80 bg-white text-brand-muted hover:text-brand-dark hover:bg-brand-bg text-xs font-medium transition-colors disabled:opacity-50 cursor-pointer inline-flex items-center gap-1.5"
            title={`آخر تحديث: ${lastUpdatedLabel}`}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing || isFetching ? 'animate-spin' : ''}`} />
            <span>{isRefreshing || isFetching ? 'تحديث...' : 'تحديث'}</span>
          </button>
        </div>
      </div>

      {/* 2. Immediate Attention Strip */}
      <AdminAttentionStrip metrics={metrics} isLoading={isLoading} />

      {/* 3. 4 Primary KPI Cards */}
      <AdminPulseMetrics metrics={metrics} isLoading={isLoading} />

      {/* 3b. Net Platform Profit & Payment Method Comparison */}
      <AdminPlatformProfitSection metrics={metrics} isLoading={isLoading} />

      {/* 4. Analytics Row: True 7-Day Trend + Complete Order Pipeline */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7">
          <WeeklyActivityChart
            title="حركة المبيعات والطلبات"
            subtitle="جميع الطلبات المسجلة خلال آخر 7 أيام (بتوقيت فلسطين)"
            data={weeklySeries}
            metric="revenue"
          />
        </div>

        <div className="lg:col-span-5">
          <StatusBreakdownBar
            title="توزيع مسار الطلبات"
            subtitle="كافة حالات الطلبات المسجلة على المنصة"
            segments={orderStatusSegments}
            totalLabel="طلب"
          />
        </div>
      </div>

      {/* 5. Actionable Queues: Delivery Dispatch & Wallet Verification */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-6">
          <AdminDispatchQueueCard
            metrics={metrics}
            failedTasks={failedDeliveryTasks}
            pendingAssignTasks={pendingAssignTasks}
            readyOrders={pendingDispatchOrders}
          />
        </div>

        <div className="lg:col-span-6">
          <AdminWalletQueueCard
            metrics={metrics}
            pendingWalletItems={pendingWalletItems}
          />
        </div>
      </div>

      {/* 6. Pending Store Applications (when present) */}
      {pendingStoresList.length > 0 && (
        <AdminRecentApplications
          pendingStores={pendingStoresList}
          onApprove={approveStore}
          onReject={rejectStore}
          isApproving={isApproving}
          isRejecting={isRejecting}
        />
      )}

      {/* 7. Financial & Catalog Summary + Regional Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7">
          <AdminFinancialCatalogCard metrics={metrics} />
        </div>

        <div className="lg:col-span-5">
          <StatusBreakdownBar
            title="توزيع المتاجر حسب المنطقة"
            subtitle={`${metrics.activeStores} متجر نشط من أصل ${metrics.totalStores} متجر مسجل`}
            segments={regionSegments}
            totalLabel="متجر"
          />
        </div>
      </div>

      {/* 8. Recent Admin Activity */}
      <AdminRecentAuditCard logs={recentAuditLogs} />
    </div>
  );
}

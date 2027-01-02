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

type FocusView = 'all' | 'operations' | 'finance' | 'catalog';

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
    isError,
    error,
    refetch,
  } = useAdminOverviewQuery();
  const { approveStore, rejectStore, isApproving, isRejecting } = useAdminStoreMutations();

  const [isRefreshing, setIsRefreshing] = useState(false);
  const [focusView, setFocusView] = useState<FocusView>('all');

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
    <div className="space-y-6 sm:space-y-7 font-almarai text-right pb-10">
      {/* 1. Command Header */}
      <div className="bg-white rounded-2xl border border-brand-border/80 p-5 sm:p-6 shadow-[0_1px_3px_rgba(23,23,42,0.03)] space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-extrabold text-brand-dark tracking-tight m-0">
                لوحة القيادة العامة
              </h1>
              <span className="px-2.5 py-0.5 rounded-full bg-brand-bg border border-brand-border/70 text-[11px] font-bold text-brand-muted tabular-nums">
                تحديث {lastUpdatedLabel} · توقيت فلسطين
              </span>
            </div>
            <p className="text-xs sm:text-sm text-brand-muted m-0">
              فصل واضح بين مبيعات المنتجات، صافي ربح المنصة المحقق، مستحقات الشركاء، وطوابير التشغيل الفورية.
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
              className="h-9 px-3.5 rounded-xl border border-brand-border/80 bg-white text-brand-muted hover:text-brand-dark hover:bg-brand-bg text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer inline-flex items-center gap-1.5"
              title={`آخر تحديث: ${lastUpdatedLabel}`}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing || isFetching ? 'animate-spin' : ''}`} />
              <span>{isRefreshing || isFetching ? 'تحديث...' : 'تحديث'}</span>
            </button>
          </div>
        </div>

        {/* Focus Switcher */}
        <div className="pt-3 border-t border-brand-border/50 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex flex-wrap items-center gap-1 bg-brand-bg p-1 rounded-xl border border-brand-border/70">
            {(
              [
                { id: 'all', label: 'العرض الشامل' },
                { id: 'finance', label: 'المالية والأرباح' },
                { id: 'operations', label: 'العمليات والتوصيل' },
                { id: 'catalog', label: 'الكتالوج والمناطق' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFocusView(tab.id)}
                className={`h-8 px-3.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  focusView === tab.id
                    ? 'bg-brand-dark text-white shadow-2xs'
                    : 'text-brand-muted hover:text-brand-dark'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <span className="text-[11px] text-brand-muted">
            جميع القيم بالشيكل (₪) · الربح المحقق يشمل الطلبات المسلّمة فقط
          </span>
        </div>
      </div>

      {isError && (
        <div className="rounded-2xl bg-rose-50 border border-rose-200 px-5 py-4 flex flex-wrap items-center justify-between gap-3 text-xs">
          <span className="font-bold text-rose-700">
            {error instanceof Error ? error.message : 'تعذر تحميل ملخص لوحة القيادة من الخادم'}
          </span>
          <button
            type="button"
            onClick={() => void refetch()}
            className="h-8 px-3.5 rounded-lg bg-rose-600 text-white font-bold cursor-pointer"
          >
            إعادة المحاولة
          </button>
        </div>
      )}

      {/* 2. Immediate Attention Strip */}
      <AdminAttentionStrip metrics={metrics} isLoading={isLoading} />

      {/* 3. Primary KPI Strip (Always visible for instant pulse) */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="text-xs font-extrabold text-brand-muted tracking-wide m-0">
            1. النبض التنفيذي الفوري
          </h2>
          <span className="text-[11px] text-brand-muted">
            مبيعات المنتجات ≠ صافي ربح المنصة ≠ أرصدة المتاجر
          </span>
        </div>
        <AdminPulseMetrics metrics={metrics} isLoading={isLoading} />
      </section>

      {/* 4. Detailed Financial Statement & Payment Channels */}
      {(focusView === 'all' || focusView === 'finance') && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between px-0.5">
            <h2 className="text-xs font-extrabold text-brand-muted tracking-wide m-0">
              2. الكشف المالي وقنوات الدفع
            </h2>
            <span className="text-[11px] text-brand-muted">
              حسابات المنصة، المتاجر، المناديب، ومحافظ الزبائن كلٌ في خانه مستقلة
            </span>
          </div>
          <AdminPlatformProfitSection metrics={metrics} isLoading={isLoading} />
        </section>
      )}

      {/* 5. 7-Day Activity & Order Pipeline Charts */}
      {(focusView === 'all' || focusView === 'finance' || focusView === 'operations') && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between px-0.5">
            <h2 className="text-xs font-extrabold text-brand-muted tracking-wide m-0">
              3. الأداء الأسبوعي ومسار الطلبات
            </h2>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <div className="lg:col-span-7">
              <WeeklyActivityChart
                title="حركة المبيعات والطلبات (آخر 7 أيام)"
                subtitle="قيمة المنتجات للطلبات غير الملغاة بتوقيت فلسطين"
                data={weeklySeries}
                metric="revenue"
              />
            </div>

            <div className="lg:col-span-5">
              <StatusBreakdownBar
                title="توزيع مسار الطلبات"
                subtitle={`${metrics.totalOrders} طلب مسجل عبر جميع المراحل`}
                segments={orderStatusSegments}
                totalLabel="طلب"
              />
            </div>
          </div>
        </section>
      )}

      {/* 6. Live Operational Workbenches: Dispatch & Wallet Queues */}
      {(focusView === 'all' || focusView === 'operations') && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between px-0.5">
            <h2 className="text-xs font-extrabold text-brand-muted tracking-wide m-0">
              4. طوابير العمل الفورية
            </h2>
          </div>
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
        </section>
      )}

      {/* 7. Pending Store Applications (when present) */}
      {(focusView === 'all' || focusView === 'operations' || focusView === 'catalog') &&
        pendingStoresList.length > 0 && (
          <AdminRecentApplications
            pendingStores={pendingStoresList}
            onApprove={approveStore}
            onReject={rejectStore}
            isApproving={isApproving}
            isRejecting={isRejecting}
          />
        )}

      {/* 8. Catalog, Community, Regional Store Map & Recent Audit */}
      {(focusView === 'all' || focusView === 'catalog') && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between px-0.5">
            <h2 className="text-xs font-extrabold text-brand-muted tracking-wide m-0">
              5. الكتالوج والتوزيع الجغرافي وسجل الرقابة
            </h2>
          </div>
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
        </section>
      )}

      {(focusView === 'all' || focusView === 'operations') && (
        <AdminRecentAuditCard logs={recentAuditLogs} />
      )}
    </div>
  );
}

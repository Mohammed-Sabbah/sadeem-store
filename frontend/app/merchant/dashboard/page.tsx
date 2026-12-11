'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Clock } from 'lucide-react';
import {
  useMerchantBalanceQuery,
  useMerchantProfileQuery,
} from '@/features/merchant/queries/useMerchantQueries';
import { useMerchantProductOperations } from '@/features/merchant/hooks/useMerchantProductOperations';
import { useMerchantContext } from '@/features/merchant/context/MerchantContext';
import { orderService } from '@/features/orders/services/order.service';
import MerchantDashboardHeader from '@/features/merchant/components/MerchantDashboardHeader';
import MerchantMetricsBar from '@/features/merchant/components/MerchantMetricsBar';
import MerchantProductList, { type FilterTab } from '@/features/merchant/components/MerchantProductList';
import { BrandLoader } from '@/components/ui/BrandLoader';
import {
  buildLast7DaysSeries,
  StatusBreakdownBar,
  WeeklyActivityChart,
} from '@/components/ui/DashboardCharts';

export default function MerchantDashboardPage() {
  const router = useRouter();
  const [activeFilterTab, setActiveFilterTab] = useState<FilterTab>('all');

  const { data: store, isLoading: isLoadingStore } = useMerchantProfileQuery();
  const { data: balance = { available: 0, pending: 0 } } = useMerchantBalanceQuery();
  const { handleToggleStoreStatus } = useMerchantContext();

  const { data: ordersRes } = useQuery({
    queryKey: ['merchant', 'dashboard-orders'],
    queryFn: () => orderService.getStoreOrders({ limit: 100 }),
    staleTime: 30_000,
  });

  const {
    products,
    metrics,
    isLoading: isLoadingProducts,
    handleToggleActive,
    handleDeleteProduct,
    handleQuickStockUpdate,
  } = useMerchantProductOperations();

  const storeOrders = useMemo(() => ordersRes?.data?.orders || [], [ordersRes]);

  const orderAnalytics = useMemo(() => {
    const activeOrders = storeOrders.filter(
      (o) => !['delivered', 'cancelled'].includes(o.status)
    );
    const pendingCount = storeOrders.filter((o) =>
      ['pending', 'preparing', 'ready'].includes(o.status)
    ).length;
    const inDeliveryCount = storeOrders.filter((o) =>
      ['collecting', 'collected', 'in_delivery'].includes(o.status)
    ).length;
    const deliveredCount = storeOrders.filter((o) => o.status === 'delivered').length;
    const cancelledCount = storeOrders.filter((o) => o.status === 'cancelled').length;
    const totalRevenue = storeOrders
      .filter((o) => o.status !== 'cancelled')
      .reduce((sum, o) => sum + Number(o.subtotal || 0), 0);

    return {
      activeOrders,
      activeOrdersCount: activeOrders.length,
      pendingCount,
      inDeliveryCount,
      deliveredCount,
      cancelledCount,
      totalRevenue,
    };
  }, [storeOrders]);

  const weeklySeries = useMemo(() => buildLast7DaysSeries(storeOrders), [storeOrders]);

  const statusSegments = useMemo(
    () => [
      { label: 'قيد التجهيز', count: orderAnalytics.pendingCount, color: '#D97706' },
      { label: 'جاري التوصيل', count: orderAnalytics.inDeliveryCount, color: '#03749E' },
      { label: 'مكتملة', count: orderAnalytics.deliveredCount, color: '#107A50' },
      { label: 'ملغاة', count: orderAnalytics.cancelledCount, color: '#CBD5E1' },
    ],
    [orderAnalytics]
  );

  const isLoading = isLoadingStore || isLoadingProducts;

  useEffect(() => {
    if (!isLoading && store && store.approveStatus !== 'approved') {
      router.replace('/merchant/pending-approval');
    }
  }, [store, isLoading, router]);

  if (isLoading && !store) {
    return <BrandLoader label="جارٍ تحميل لوحة التاجر..." />;
  }

  if (store && store.approveStatus !== 'approved') {
    return <BrandLoader label="جارٍ التوجيه لمتابعة طلب الاعتماد..." />;
  }

  if (!store) {
    return (
      <div className="max-w-md mx-auto py-16 text-center font-almarai">
        <h2 className="text-lg font-extrabold text-brand-dark mb-2">لم يتم العثور على متجر مسجل</h2>
        <p className="text-xs text-brand-muted mb-6 leading-relaxed">
          سجّل متجرك في المحافظة الوسطى للانضمام إلى منصة سَدِيم.
        </p>
        <button
          type="button"
          onClick={() => router.push('/merchant/join')}
          className="inline-flex px-5 py-2.5 rounded-xl bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-bold transition-colors shadow-2xs cursor-pointer"
        >
          طلب انضمام متجر جديد
        </button>
      </div>
    );
  }

  return (
    <div className="w-full space-y-6 sm:space-y-7 font-almarai pb-6">
      {/* 1. Calm Borderless Store Greeting & Quick Controls */}
      <MerchantDashboardHeader
        store={store}
        onOpenAddModal={() => router.push('/merchant/products/new')}
        onToggleStoreStatus={() => void handleToggleStoreStatus()}
      />

      {/* 2. 4 Airy Business KPIs */}
      <MerchantMetricsBar
        metrics={metrics}
        activeOrdersCount={orderAnalytics.activeOrdersCount}
        deliveredOrdersCount={orderAnalytics.deliveredCount}
        totalRevenue={orderAnalytics.totalRevenue}
        availableBalance={balance.available}
        pendingBalance={balance.pending}
        onFilterLowStock={() => {
          setActiveFilterTab('out_of_stock');
          document.getElementById('merchant-catalog')?.scrollIntoView({ behavior: 'smooth' });
        }}
      />

      {/* 3. Balanced Sales & Order Analytics Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7">
          <WeeklyActivityChart
            title="مبيعات وطلبات المتجر"
            subtitle="تحليل آخر 7 أيام من طلبيات متجرك"
            data={weeklySeries}
            metric="revenue"
          />
        </div>

        <div className="lg:col-span-5">
          <StatusBreakdownBar
            title="توزيع حالات الطلبيات"
            subtitle="نظرة شاملة على سير الطلبات"
            segments={statusSegments}
            totalLabel="طلب"
          />
        </div>
      </div>

      {/* 4. Active Orders Quick Strip */}
      {orderAnalytics.activeOrders.length > 0 && (
        <section className="rounded-2xl bg-brand-card border border-brand-border/75 shadow-[0_1px_3px_rgba(23,23,42,0.03)] overflow-hidden">
          <div className="px-5 sm:px-6 py-4 border-b border-brand-border/60 flex items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
                <Clock className="w-4 h-4" strokeWidth={2} />
              </div>
              <div>
                <h2 className="text-[15px] font-bold text-brand-dark m-0">
                  طلبيات جارية تحتاج متابعة ({orderAnalytics.activeOrders.length})
                </h2>
                <p className="text-xs text-brand-muted m-0 mt-0.5">
                  أحدث الطلبات النشطة في متجرك
                </p>
              </div>
            </div>
            <Link
              href="/merchant/orders"
              className="text-xs font-bold text-brand-primary hover:underline no-underline shrink-0"
            >
              إدارة الطلبيات &larr;
            </Link>
          </div>
          <div className="divide-y divide-brand-border/50">
            {orderAnalytics.activeOrders.slice(0, 4).map((ord) => (
              <div
                key={ord._id}
                className="px-5 sm:px-6 py-3.5 flex items-center justify-between gap-3 text-xs hover:bg-brand-bg/50 transition-colors"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-brand-dark" dir="ltr">
                      #{ord._id.slice(-6).toUpperCase()}
                    </span>
                    <span className="font-bold text-brand-dark truncate">
                      {ord.userId?.name || 'عميل'}
                    </span>
                  </div>
                  <span className="text-[11px] text-brand-muted block truncate">
                    {ord.items.filter((i) => i.status === 'active').length} أصناف ·{' '}
                    {new Date(ord.createdAt).toLocaleDateString('ar-EG')}
                  </span>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-sm font-extrabold text-brand-dark tabular-nums">
                    {ord.subtotal.toLocaleString('en-US')} ₪
                  </span>
                  <Link
                    href="/merchant/orders"
                    className="px-3 py-1.5 rounded-lg bg-brand-primary-soft text-brand-primary text-[11px] font-bold no-underline hover:bg-brand-primary hover:text-white transition-colors"
                  >
                    متابعة
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 5. Store Catalog & Quick Stock Control */}
      <div id="merchant-catalog" className="scroll-mt-6">
        <MerchantProductList
          products={products}
          onToggleActive={handleToggleActive}
          onDeleteProduct={handleDeleteProduct}
          onQuickStockChange={handleQuickStockUpdate}
          onOpenAddModal={() => router.push('/merchant/products/new')}
          activeFilterTab={activeFilterTab}
          onTabChange={setActiveFilterTab}
        />
      </div>
    </div>
  );
}

'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowUpLeft, ShoppingBag, Store, Truck, Wallet } from 'lucide-react';
import type { AdminOverviewMetrics } from '../types/admin.types';

interface AdminPulseMetricsProps {
  metrics: AdminOverviewMetrics;
  isLoading?: boolean;
}

function formatMoney(val: number): string {
  return Number(val || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });
}

export const AdminPulseMetrics: React.FC<AdminPulseMetricsProps> = ({
  metrics,
  isLoading = false,
}) => {
  if (isLoading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 sm:gap-5">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="h-40 rounded-2xl bg-brand-card border border-brand-border/75 p-5 flex flex-col justify-between animate-pulse"
          >
            <div className="flex items-center justify-between">
              <div className="w-24 h-3.5 rounded bg-brand-bg" />
              <div className="w-9 h-9 rounded-xl bg-brand-bg" />
            </div>
            <div className="w-28 h-8 rounded bg-brand-bg" />
            <div className="w-36 h-3 rounded bg-brand-bg" />
          </div>
        ))}
      </div>
    );
  }

  const dispatchTotalWaiting =
    (metrics.readyForDispatchCount || 0) + (metrics.pendingAssignDeliveries || 0);

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 sm:gap-5 font-almarai select-none text-right">
      {/* 1. Sales, Orders & Platform Commission */}
      <Link
        href="/admin/orders"
        className="bg-brand-card rounded-2xl border border-brand-border/75 p-5 flex flex-col justify-between gap-3.5 shadow-[0_1px_3px_rgba(23,23,42,0.03)] hover:shadow-[0_8px_24px_rgba(23,23,42,0.06)] hover:-translate-y-0.5 transition-all no-underline group"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-brand-muted">المبيعات والعمولة</span>
          <div className="w-9 h-9 rounded-xl bg-brand-primary-soft text-brand-primary flex items-center justify-center shrink-0">
            <ShoppingBag className="w-4 h-4" strokeWidth={2} />
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-baseline gap-1.5">
            <span className="text-[26px] font-extrabold text-brand-dark tabular-nums tracking-tight leading-none">
              {formatMoney(metrics.totalSalesRevenue)}
            </span>
            <span className="text-xs font-medium text-brand-muted">₪</span>
            <span className="text-[11px] font-bold text-brand-subtle mr-auto tabular-nums">
              {metrics.totalOrders} طلب
            </span>
          </div>
          <div className="text-[11px] text-brand-muted tabular-nums flex items-center gap-1.5 flex-wrap">
            <span className="font-bold text-brand-primary">
              اليوم: {metrics.todayOrdersCount} طلب ({formatMoney(metrics.todaySalesRevenue)} ₪)
            </span>
          </div>
        </div>

        <div className="pt-3 border-t border-brand-border/50 flex items-center justify-between text-[11px] gap-2">
          <span className="font-medium text-brand-trust tabular-nums truncate">
            صافي ربح المنصة: {formatMoney(metrics.netPlatformProfit)} ₪
          </span>
          <ArrowUpLeft className="w-3.5 h-3.5 text-brand-subtle group-hover:text-brand-primary transition-colors shrink-0" />
        </div>
      </Link>

      {/* 2. Wallet Queue & Balances */}
      <Link
        href="/admin/wallet"
        className="bg-brand-card rounded-2xl border border-brand-border/75 p-5 flex flex-col justify-between gap-3.5 shadow-[0_1px_3px_rgba(23,23,42,0.03)] hover:shadow-[0_8px_24px_rgba(23,23,42,0.06)] hover:-translate-y-0.5 transition-all no-underline group"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-brand-muted">المحفظة والتدقيق المالي</span>
          <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
            <Wallet className="w-4 h-4" strokeWidth={2} />
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-baseline gap-1.5">
            <span className="text-[26px] font-extrabold text-brand-dark tabular-nums tracking-tight leading-none">
              {formatMoney(metrics.pendingWalletAmount)}
            </span>
            <span className="text-xs font-medium text-brand-muted">₪ معلق</span>
            <span className="text-[11px] font-bold text-amber-700 mr-auto tabular-nums">
              {metrics.pendingWalletRequestsCount} طلب
            </span>
          </div>
          <div className="text-[11px] text-brand-muted tabular-nums">
            إيداع: {metrics.pendingDepositsCount} ({formatMoney(metrics.pendingDepositsAmount)} ₪) · سحب:{' '}
            {metrics.pendingWithdrawalsCount} ({formatMoney(metrics.pendingWithdrawalsAmount)} ₪)
          </div>
        </div>

        <div className="pt-3 border-t border-brand-border/50 flex items-center justify-between text-[11px] gap-2">
          <span className="font-medium text-brand-muted tabular-nums truncate">
            أرصدة محافظ المستخدمين: {formatMoney(metrics.totalUserWalletBalance)} ₪
          </span>
          <ArrowUpLeft className="w-3.5 h-3.5 text-brand-subtle group-hover:text-brand-primary transition-colors shrink-0" />
        </div>
      </Link>

      {/* 3. Stores & Payables */}
      <Link
        href="/admin/stores"
        className="bg-brand-card rounded-2xl border border-brand-border/75 p-5 flex flex-col justify-between gap-3.5 shadow-[0_1px_3px_rgba(23,23,42,0.03)] hover:shadow-[0_8px_24px_rgba(23,23,42,0.06)] hover:-translate-y-0.5 transition-all no-underline group"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-brand-muted">المتاجر والمستحقات</span>
          <div className="w-9 h-9 rounded-xl bg-brand-trust-soft text-brand-trust flex items-center justify-center shrink-0">
            <Store className="w-4 h-4" strokeWidth={2} />
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-baseline gap-1.5">
            <span className="text-[26px] font-extrabold text-brand-dark tabular-nums tracking-tight leading-none">
              {formatMoney(metrics.totalPayableBalance)}
            </span>
            <span className="text-xs font-medium text-brand-muted">₪ جاهز للصرف</span>
          </div>
          <div className="text-[11px] text-brand-muted tabular-nums">
            قيد التحصيل: {formatMoney(metrics.totalPendingStoreBalance)} ₪ · للمناديب:{' '}
            {formatMoney(metrics.totalDriverPayableBalance)} ₪
          </div>
        </div>

        <div className="pt-3 border-t border-brand-border/50 flex items-center justify-between text-[11px] gap-2">
          {metrics.pendingStores > 0 ? (
            <span className="font-bold text-brand-primary truncate">
              {metrics.pendingStores} طلب انضمام جديد · {metrics.activeStores} متجر نشط
            </span>
          ) : (
            <span className="font-medium text-brand-muted tabular-nums truncate">
              {metrics.activeStores} متجر نشط من أصل {metrics.totalStores}
              {metrics.inactiveStores > 0 ? ` · ${metrics.inactiveStores} متوقف` : ''}
            </span>
          )}
          <ArrowUpLeft className="w-3.5 h-3.5 text-brand-subtle group-hover:text-brand-primary transition-colors shrink-0" />
        </div>
      </Link>

      {/* 4. Delivery Fleet, Dispatch & Catalog */}
      <Link
        href="/admin/delivery"
        className="bg-brand-card rounded-2xl border border-brand-border/75 p-5 flex flex-col justify-between gap-3.5 shadow-[0_1px_3px_rgba(23,23,42,0.03)] hover:shadow-[0_8px_24px_rgba(23,23,42,0.06)] hover:-translate-y-0.5 transition-all no-underline group"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-brand-muted">التوصيل والأسطول</span>
          <div className="w-9 h-9 rounded-xl bg-brand-bg border border-brand-border/70 text-brand-dark flex items-center justify-center shrink-0">
            <Truck className="w-4 h-4 text-brand-muted" strokeWidth={2} />
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-baseline gap-1.5">
            <span className="text-[26px] font-extrabold text-brand-dark tabular-nums tracking-tight leading-none">
              {metrics.activeDrivers}
            </span>
            <span className="text-xs font-medium text-brand-muted">
              / {metrics.totalDrivers} مندوب نشط
            </span>
            {metrics.failedDeliveries > 0 && (
              <span className="text-[11px] font-bold text-rose-600 mr-auto tabular-nums">
                {metrics.failedDeliveries} متعثرة
              </span>
            )}
          </div>
          <div className="text-[11px] text-brand-muted tabular-nums">
            {metrics.inProgressDeliveries} جارية · {dispatchTotalWaiting} بانتظار التكليف ·{' '}
            {metrics.completedDeliveriesToday} منجزة اليوم
          </div>
        </div>

        <div className="pt-3 border-t border-brand-border/50 flex items-center justify-between text-[11px] gap-2">
          <span className="font-medium text-brand-muted tabular-nums truncate">
            {metrics.totalCustomers} زبون · {metrics.totalProducts} منتج (
            {metrics.outOfStockProducts} نافد)
          </span>
          <ArrowUpLeft className="w-3.5 h-3.5 text-brand-subtle group-hover:text-brand-primary transition-colors shrink-0" />
        </div>
      </Link>
    </div>
  );
};

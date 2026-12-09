'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowUpLeft, ShoppingBag, Store, Truck, Wallet } from 'lucide-react';
import type { AdminOverviewMetrics } from '../types/admin.types';

interface AdminPulseMetricsProps {
  metrics: AdminOverviewMetrics;
  isLoading?: boolean;
}

export const AdminPulseMetrics: React.FC<AdminPulseMetricsProps> = ({
  metrics,
  isLoading = false,
}) => {
  if (isLoading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="h-36 rounded-2xl bg-brand-card border border-brand-border/75 p-5 sm:p-6 flex flex-col justify-between animate-pulse"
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

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5 font-almarai select-none text-right">
      {/* 1. Orders & Revenue KPI */}
      <Link
        href="/admin/orders"
        className="bg-brand-card rounded-2xl border border-brand-border/75 p-5 sm:p-6 flex flex-col justify-between gap-4 shadow-[0_1px_3px_rgba(23,23,42,0.03)] hover:shadow-[0_8px_24px_rgba(23,23,42,0.06)] hover:-translate-y-0.5 transition-all no-underline group"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-brand-muted">الطلبات والمبيعات</span>
          <div className="w-9 h-9 rounded-xl bg-brand-primary-soft text-brand-primary flex items-center justify-center shrink-0">
            <ShoppingBag className="w-4 h-4" strokeWidth={2} />
          </div>
        </div>

        <div className="flex items-baseline gap-1.5">
          <span className="text-[26px] sm:text-[28px] font-extrabold text-brand-dark tabular-nums tracking-tight leading-none">
            {metrics.totalSalesRevenue.toLocaleString('en-US')}
          </span>
          <span className="text-xs font-medium text-brand-muted">₪</span>
          <span className="text-[11px] font-medium text-brand-subtle mr-auto tabular-nums">
            {metrics.totalOrders} طلب
          </span>
        </div>

        <div className="pt-3 border-t border-brand-border/50 flex items-center justify-between text-[11px]">
          {metrics.pendingOrders > 0 ? (
            <span className="font-bold text-amber-700">
              {metrics.pendingOrders} طلب بانتظار التجميع
            </span>
          ) : (
            <span className="font-medium text-brand-trust">
              {metrics.deliveredOrders} مكتمل · {metrics.inTransitOrders} جاري
            </span>
          )}
          <ArrowUpLeft className="w-3.5 h-3.5 text-brand-subtle group-hover:text-brand-primary transition-colors" />
        </div>
      </Link>

      {/* 2. Wallet & Transactions KPI */}
      <Link
        href="/admin/wallet"
        className="bg-brand-card rounded-2xl border border-brand-border/75 p-5 sm:p-6 flex flex-col justify-between gap-4 shadow-[0_1px_3px_rgba(23,23,42,0.03)] hover:shadow-[0_8px_24px_rgba(23,23,42,0.06)] hover:-translate-y-0.5 transition-all no-underline group"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-brand-muted">المحفظة والتحويلات</span>
          <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
            <Wallet className="w-4 h-4" strokeWidth={2} />
          </div>
        </div>

        <div className="flex items-baseline gap-1.5">
          <span className="text-[26px] sm:text-[28px] font-extrabold text-brand-dark tabular-nums tracking-tight leading-none">
            {metrics.pendingWalletAmount.toLocaleString('en-US')}
          </span>
          <span className="text-xs font-medium text-brand-muted">₪ معلق</span>
        </div>

        <div className="pt-3 border-t border-brand-border/50 flex items-center justify-between text-[11px]">
          <span
            className={`font-bold ${
              metrics.pendingWalletRequestsCount > 0 ? 'text-amber-700' : 'text-brand-trust'
            }`}
          >
            {metrics.pendingWalletRequestsCount > 0
              ? `${metrics.pendingWalletRequestsCount} طلب بحاجة لتدقيق`
              : 'جميع التحويلات مدققة'}
          </span>
          <ArrowUpLeft className="w-3.5 h-3.5 text-brand-subtle group-hover:text-brand-primary transition-colors" />
        </div>
      </Link>

      {/* 3. Stores & Store Payables KPI */}
      <Link
        href="/admin/stores"
        className="bg-brand-card rounded-2xl border border-brand-border/75 p-5 sm:p-6 flex flex-col justify-between gap-4 shadow-[0_1px_3px_rgba(23,23,42,0.03)] hover:shadow-[0_8px_24px_rgba(23,23,42,0.06)] hover:-translate-y-0.5 transition-all no-underline group"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-brand-muted">المتاجر والمستحقات</span>
          <div className="w-9 h-9 rounded-xl bg-brand-trust-soft text-brand-trust flex items-center justify-center shrink-0">
            <Store className="w-4 h-4" strokeWidth={2} />
          </div>
        </div>

        <div className="flex items-baseline gap-1.5">
          <span className="text-[26px] sm:text-[28px] font-extrabold text-brand-dark tabular-nums tracking-tight leading-none">
            {metrics.totalPayableBalance.toLocaleString('en-US')}
          </span>
          <span className="text-xs font-medium text-brand-muted">₪ جاهز للصرف</span>
        </div>

        <div className="pt-3 border-t border-brand-border/50 flex items-center justify-between text-[11px]">
          {metrics.pendingStores > 0 ? (
            <span className="font-bold text-brand-primary">
              {metrics.pendingStores} طلب انضمام جديد
            </span>
          ) : (
            <span className="font-medium text-brand-muted tabular-nums">
              {metrics.activeStores} متجر نشط · {metrics.totalPendingStoreBalance.toLocaleString('en-US')} ₪ قيد التحصيل
            </span>
          )}
          <ArrowUpLeft className="w-3.5 h-3.5 text-brand-subtle group-hover:text-brand-primary transition-colors" />
        </div>
      </Link>

      {/* 4. Catalog, Drivers & Customers KPI */}
      <Link
        href="/admin/couriers"
        className="bg-brand-card rounded-2xl border border-brand-border/75 p-5 sm:p-6 flex flex-col justify-between gap-4 shadow-[0_1px_3px_rgba(23,23,42,0.03)] hover:shadow-[0_8px_24px_rgba(23,23,42,0.06)] hover:-translate-y-0.5 transition-all no-underline group"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-brand-muted">المنتجات والمناديب</span>
          <div className="w-9 h-9 rounded-xl bg-brand-bg border border-brand-border/70 text-brand-dark flex items-center justify-center shrink-0">
            <Truck className="w-4 h-4 text-brand-muted" strokeWidth={2} />
          </div>
        </div>

        <div className="flex items-baseline gap-1.5">
          <span className="text-[26px] sm:text-[28px] font-extrabold text-brand-dark tabular-nums tracking-tight leading-none">
            {metrics.activeDrivers}
          </span>
          <span className="text-xs font-medium text-brand-muted">مندوب نشط</span>
          <span className="text-[11px] font-medium text-brand-subtle mr-auto tabular-nums">
            {metrics.totalCustomers} زبون
          </span>
        </div>

        <div className="pt-3 border-t border-brand-border/50 flex items-center justify-between text-[11px]">
          <span className="font-medium text-brand-muted">
            {metrics.totalProducts} منتج ·{' '}
            {metrics.outOfStockProducts > 0
              ? `${metrics.outOfStockProducts} نافد`
              : `${metrics.activeCategories} تصنيف`}
          </span>
          <ArrowUpLeft className="w-3.5 h-3.5 text-brand-subtle group-hover:text-brand-primary transition-colors" />
        </div>
      </Link>
    </div>
  );
};

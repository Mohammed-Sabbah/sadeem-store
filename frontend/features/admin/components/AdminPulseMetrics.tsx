'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowUpLeft, ShoppingBag, Store, TrendingUp, Wallet } from 'lucide-react';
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
      <div className="bg-white rounded-2xl border border-brand-border/80 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-brand-border/60 overflow-hidden">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-44 p-5 sm:p-6 flex flex-col justify-between animate-pulse">
            <div className="flex items-center justify-between">
              <div className="w-28 h-3.5 rounded bg-brand-bg" />
              <div className="w-5 h-5 rounded bg-brand-bg" />
            </div>
            <div className="w-32 h-8 rounded bg-brand-bg" />
            <div className="w-full h-3 rounded bg-brand-bg" />
          </div>
        ))}
      </div>
    );
  }

  const activeOrdersCount = (metrics.pendingOrders || 0) + (metrics.inTransitOrders || 0);

  return (
    <div className="bg-white rounded-2xl border border-brand-border/80 shadow-[0_1px_3px_rgba(23,23,42,0.03)] grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-brand-border/60 font-almarai select-none text-right overflow-hidden">
      {/* 1. Product Sales & Orders */}
      <Link
        href="/admin/orders"
        className="p-5 sm:p-6 flex flex-col justify-between gap-4 hover:bg-brand-bg/45 transition-colors no-underline group"
      >
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-brand-dark">مبيعات المنتجات</span>
            <ShoppingBag className="w-4 h-4 text-brand-primary shrink-0" strokeWidth={2} />
          </div>
          <p className="text-[11px] text-brand-muted m-0">
            قيمة الطلبات غير الملغاة (دون التوصيل)
          </p>
        </div>

        <div className="space-y-2">
          <div className="flex items-baseline gap-1.5">
            <span className="text-[28px] font-extrabold text-brand-dark tabular-nums tracking-tight leading-none">
              {formatMoney(metrics.totalSalesRevenue)}
            </span>
            <span className="text-xs font-semibold text-brand-muted">₪</span>
            <span className="text-[11px] font-bold text-brand-subtle mr-auto tabular-nums">
              {metrics.totalOrders} طلب
            </span>
          </div>
          <div className="space-y-1 text-[11px] text-brand-muted tabular-nums">
            <div className="flex items-center justify-between">
              <span>مسلّمة ({metrics.deliveredOrders})</span>
              <strong className="text-brand-trust font-bold">{formatMoney(metrics.deliveredSalesRevenue)} ₪</strong>
            </div>
            <div className="flex items-center justify-between">
              <span>قيد التنفيذ ({activeOrdersCount})</span>
              <strong className="text-brand-dark font-bold">{formatMoney(metrics.activeSalesRevenue)} ₪</strong>
            </div>
          </div>
        </div>

        <div className="pt-3 border-t border-brand-border/45 flex items-center justify-between text-[11px] gap-2">
          <span className="font-bold text-brand-primary tabular-nums truncate">
            اليوم: {metrics.todayOrdersCount} طلب ({formatMoney(metrics.todaySalesRevenue)} ₪) · {metrics.todayDeliveredOrdersCount} مسلّم
          </span>
          <ArrowUpLeft className="w-3.5 h-3.5 text-brand-subtle group-hover:text-brand-primary transition-colors shrink-0" />
        </div>
      </Link>

      {/* 2. Realized Net Platform Profit */}
      <Link
        href="/admin/orders"
        className="p-5 sm:p-6 flex flex-col justify-between gap-4 hover:bg-brand-bg/45 transition-colors no-underline group"
      >
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-brand-dark">صافي ربح المنصة</span>
            <TrendingUp className="w-4 h-4 text-brand-trust shrink-0" strokeWidth={2} />
          </div>
          <p className="text-[11px] text-brand-muted m-0">
            الربح المحقق فعلياً من الطلبات المسلّمة
          </p>
        </div>

        <div className="space-y-2">
          <div className="flex items-baseline gap-1.5">
            <span className="text-[28px] font-extrabold text-brand-trust tabular-nums tracking-tight leading-none">
              {formatMoney(metrics.netPlatformProfit)}
            </span>
            <span className="text-xs font-semibold text-brand-trust/80">₪</span>
            <span className="text-[11px] font-bold text-brand-subtle mr-auto tabular-nums">
              {metrics.deliveredOrders} مسلّم
            </span>
          </div>
          <div className="space-y-1 text-[11px] text-brand-muted tabular-nums">
            <div className="flex items-center justify-between">
              <span>عمولة الطلبات المحققة</span>
              <strong className="text-brand-dark font-bold">{formatMoney(metrics.realizedPlatformCommission)} ₪</strong>
            </div>
            <div className="flex items-center justify-between">
              <span>حصة التوصيل (30%)</span>
              <strong className="text-brand-primary font-bold">{formatMoney(metrics.deliveredDeliveryCommission)} ₪</strong>
            </div>
          </div>
        </div>

        <div className="pt-3 border-t border-brand-border/45 flex items-center justify-between text-[11px] gap-2">
          <span className="font-medium text-brand-muted tabular-nums truncate">
            عمولة طلبات جارية (غير محققة): <strong className="text-brand-dark">{formatMoney(metrics.pendingPlatformCommission)} ₪</strong>
          </span>
          <ArrowUpLeft className="w-3.5 h-3.5 text-brand-subtle group-hover:text-brand-primary transition-colors shrink-0" />
        </div>
      </Link>

      {/* 3. Stores & Driver Payables */}
      <Link
        href="/admin/stores"
        className="p-5 sm:p-6 flex flex-col justify-between gap-4 hover:bg-brand-bg/45 transition-colors no-underline group"
      >
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-brand-dark">مستحقات الشركاء الآن</span>
            <Store className="w-4 h-4 text-brand-trust shrink-0" strokeWidth={2} />
          </div>
          <p className="text-[11px] text-brand-muted m-0">
            الأرصدة المتاحة حالياً للصرف للتجار
          </p>
        </div>

        <div className="space-y-2">
          <div className="flex items-baseline gap-1.5">
            <span className="text-[28px] font-extrabold text-brand-dark tabular-nums tracking-tight leading-none">
              {formatMoney(metrics.totalPayableBalance)}
            </span>
            <span className="text-xs font-semibold text-brand-muted">₪ للمتاجر</span>
          </div>
          <div className="space-y-1 text-[11px] text-brand-muted tabular-nums">
            <div className="flex items-center justify-between">
              <span>معلّق قيد التحرير (متاجر)</span>
              <strong className="text-brand-dark font-bold">{formatMoney(metrics.totalPendingStoreBalance)} ₪</strong>
            </div>
            <div className="flex items-center justify-between">
              <span>مستحق للمناديب (متاح)</span>
              <strong className="text-brand-primary font-bold">{formatMoney(metrics.totalDriverPayableBalance)} ₪</strong>
            </div>
          </div>
        </div>

        <div className="pt-3 border-t border-brand-border/45 flex items-center justify-between text-[11px] gap-2">
          {metrics.pendingStores > 0 ? (
            <span className="font-bold text-brand-primary truncate">
              {metrics.pendingStores} طلب انضمام جديد · {metrics.activeStores}/{metrics.totalStores} متجر نشط
            </span>
          ) : (
            <span className="font-medium text-brand-muted tabular-nums truncate">
              {metrics.activeStores} متجر نشط من {metrics.totalStores}
              {metrics.inactiveStores > 0 ? ` · ${metrics.inactiveStores} متوقف` : ''}
            </span>
          )}
          <ArrowUpLeft className="w-3.5 h-3.5 text-brand-subtle group-hover:text-brand-primary transition-colors shrink-0" />
        </div>
      </Link>

      {/* 4. Wallet Verification Queue */}
      <Link
        href="/admin/wallet"
        className="p-5 sm:p-6 flex flex-col justify-between gap-4 hover:bg-brand-bg/45 transition-colors no-underline group"
      >
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-brand-dark">طلبات المحفظة المعلقة</span>
            <Wallet className="w-4 h-4 text-amber-600 shrink-0" strokeWidth={2} />
          </div>
          <p className="text-[11px] text-brand-muted m-0">
            حوالات شحن وسحب بانتظار المراجعة
          </p>
        </div>

        <div className="space-y-2">
          <div className="flex items-baseline gap-1.5">
            <span className="text-[28px] font-extrabold text-brand-dark tabular-nums tracking-tight leading-none">
              {formatMoney(metrics.pendingWalletAmount)}
            </span>
            <span className="text-xs font-semibold text-brand-muted">₪</span>
            <span className="text-[11px] font-bold text-amber-700 mr-auto tabular-nums">
              {metrics.pendingWalletRequestsCount} طلب
            </span>
          </div>
          <div className="space-y-1 text-[11px] text-brand-muted tabular-nums">
            <div className="flex items-center justify-between">
              <span>إيداع ({metrics.pendingDepositsCount})</span>
              <strong className="text-brand-trust font-bold">{formatMoney(metrics.pendingDepositsAmount)} ₪</strong>
            </div>
            <div className="flex items-center justify-between">
              <span>سحب ({metrics.pendingWithdrawalsCount})</span>
              <strong className="text-amber-700 font-bold">{formatMoney(metrics.pendingWithdrawalsAmount)} ₪</strong>
            </div>
          </div>
        </div>

        <div className="pt-3 border-t border-brand-border/45 flex items-center justify-between text-[11px] gap-2">
          <span className="font-medium text-brand-muted tabular-nums truncate">
            أرصدة محافظ الزبائن: <strong className="text-brand-dark">{formatMoney(metrics.totalUserWalletBalance)} ₪</strong>
          </span>
          <ArrowUpLeft className="w-3.5 h-3.5 text-brand-subtle group-hover:text-brand-primary transition-colors shrink-0" />
        </div>
      </Link>
    </div>
  );
};

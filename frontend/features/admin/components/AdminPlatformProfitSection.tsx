'use client';

import React from 'react';
import Link from 'next/link';
import { Banknote, CreditCard, Store, TrendingUp, Truck, Wallet } from 'lucide-react';
import type { AdminOverviewMetrics } from '../types/admin.types';

interface AdminPlatformProfitSectionProps {
  metrics: AdminOverviewMetrics;
  isLoading?: boolean;
}

function formatMoney(val: number): string {
  return Number(val || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });
}

export const AdminPlatformProfitSection: React.FC<AdminPlatformProfitSectionProps> = ({
  metrics,
  isLoading = false,
}) => {
  if (isLoading) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 h-64 rounded-2xl bg-brand-card border border-brand-border/75 animate-pulse" />
        <div className="lg:col-span-5 h-64 rounded-2xl bg-brand-card border border-brand-border/75 animate-pulse" />
      </div>
    );
  }

  const wallet = metrics.paymentComparison?.wallet || {
    ordersCount: 0,
    deliveredCount: 0,
    totalAmount: 0,
    deliveredAmount: 0,
  };
  const jawwal = metrics.paymentComparison?.jawwalpay || {
    ordersCount: 0,
    deliveredCount: 0,
    totalAmount: 0,
    deliveredAmount: 0,
    totalCommission: 0,
    deliveredCommission: 0,
  };
  const totalMethodOrders = wallet.ordersCount + jawwal.ordersCount;
  const walletPct =
    totalMethodOrders > 0 ? Math.round((wallet.ordersCount / totalMethodOrders) * 100) : 0;
  const jawwalPct = totalMethodOrders > 0 ? 100 - walletPct : 0;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch font-almarai text-right">
      {/* 1. Net Platform Profit for Successful Orders + Driver & Store Breakdowns */}
      <section className="lg:col-span-7 rounded-2xl bg-brand-card border border-brand-border/75 p-5 sm:p-6 shadow-[0_1px_3px_rgba(23,23,42,0.03)] flex flex-col justify-between gap-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-brand-trust-soft text-brand-trust flex items-center justify-center shrink-0">
              <TrendingUp className="w-5 h-5" strokeWidth={2} />
            </div>
            <div>
              <h3 className="text-[15px] font-extrabold text-brand-dark m-0">
                صافي أرباح المنصة (للطلبات الناجحة فقط)
              </h3>
              <p className="text-xs text-brand-muted m-0 mt-0.5">
                عمولة الطلبات المسلّمة + 30% من رسوم التوصيل &minus; عمولة جوال باي &minus; تكلفة الحملات
              </p>
            </div>
          </div>

          <div className="text-left">
            <div className="text-2xl sm:text-[28px] font-extrabold text-brand-trust tabular-nums leading-none">
              {formatMoney(metrics.netPlatformProfit)} <span className="text-sm font-bold">₪</span>
            </div>
            <span className="text-[11px] text-brand-muted">
              من {metrics.deliveredOrders} طلب مسلّم
            </span>
          </div>
        </div>

        {/* Formula 3-tile breakdown */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="rounded-xl bg-brand-bg/75 border border-brand-border/60 p-3.5 space-y-1">
            <span className="text-[11px] font-bold text-brand-muted block">
              + عمولة الطلبات الناجحة
            </span>
            <strong className="text-base font-extrabold text-brand-dark tabular-nums block">
              {formatMoney(metrics.deliveredOrderCommission)} ₪
            </strong>
            <span className="text-[10px] text-brand-muted">نسبة المنصة من كل أوردر</span>
          </div>

          <div className="rounded-xl bg-brand-bg/75 border border-brand-border/60 p-3.5 space-y-1">
            <span className="text-[11px] font-bold text-brand-muted block">
              + عمولة التوصيل (30%)
            </span>
            <strong className="text-base font-extrabold text-brand-primary tabular-nums block">
              {formatMoney(metrics.deliveredDeliveryCommission)} ₪
            </strong>
            <span className="text-[10px] text-brand-muted">من رسوم التوصيل الناجحة</span>
          </div>

          <div className="rounded-xl bg-rose-50/60 border border-rose-200/70 p-3.5 space-y-1">
            <span className="text-[11px] font-bold text-rose-700 block">
              &minus; عمولة جوال باي
            </span>
            <strong className="text-base font-extrabold text-rose-700 tabular-nums block">
              {formatMoney(metrics.deliveredJawwalPayCommission)} ₪
            </strong>
            <span className="text-[10px] text-rose-700/80">1 ₪ لكل 100 ₪ (الناجحة)</span>
          </div>
        </div>

        <div className="flex flex-wrap gap-3 rounded-xl bg-brand-bg p-3 text-xs font-bold">
          <span>خصومات الأكواد {formatMoney(metrics.couponDiscounts ?? 0)} ₪</span>
          <span>صافي المكافآت {formatMoney((metrics.influencerRewards ?? 0) - (metrics.reversedRewards ?? 0))} ₪</span>
          <strong>تكلفة الحملات {formatMoney(metrics.campaignCost ?? 0)} ₪</strong>
        </div>
        {/* Distributed Links to Driver & Store Totals */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-brand-border/60 text-xs">
          <Link
            href="/admin/couriers"
            className="rounded-xl bg-brand-bg/60 hover:bg-brand-primary-soft/50 border border-brand-border/70 p-3 flex items-center justify-between gap-2 no-underline transition-colors"
          >
            <div className="space-y-0.5 min-w-0">
              <span className="text-[11px] font-bold text-brand-muted flex items-center gap-1.5">
                <Truck className="w-3.5 h-3.5 text-brand-primary" />
                مجموع أرباح السائقين
              </span>
              <div className="font-extrabold text-brand-dark tabular-nums">
                {formatMoney(metrics.totalDriverEarnings)} ₪
              </div>
              <span className="text-[10px] text-brand-muted block tabular-nums">
                مصروف: {formatMoney(metrics.totalDriverPayouts)} ₪ · متبقي:{' '}
                {formatMoney(metrics.totalDriverPayableBalance)} ₪
              </span>
            </div>
            <span className="text-[11px] font-bold text-brand-primary shrink-0">التفاصيل &larr;</span>
          </Link>

          <Link
            href="/admin/stores"
            className="rounded-xl bg-brand-bg/60 hover:bg-brand-trust-soft/50 border border-brand-border/70 p-3 flex items-center justify-between gap-2 no-underline transition-colors"
          >
            <div className="space-y-0.5 min-w-0">
              <span className="text-[11px] font-bold text-brand-muted flex items-center gap-1.5">
                <Store className="w-3.5 h-3.5 text-brand-trust" />
                مجموع مستحقات المتاجر
              </span>
              <div className="font-extrabold text-brand-dark tabular-nums">
                {formatMoney(metrics.totalDeliveredStoreNetEarnings)} ₪
              </div>
              <span className="text-[10px] text-brand-muted block tabular-nums">
                جاهز: {formatMoney(metrics.totalPayableBalance)} ₪ · مصروف:{' '}
                {formatMoney(metrics.totalStorePayouts)} ₪
              </span>
            </div>
            <span className="text-[11px] font-bold text-brand-trust shrink-0">التفاصيل &larr;</span>
          </Link>
        </div>
      </section>

      {/* 2. Wallet vs Jawwal Pay Comparison */}
      <section className="lg:col-span-5 rounded-2xl bg-brand-card border border-brand-border/75 p-5 sm:p-6 shadow-[0_1px_3px_rgba(23,23,42,0.03)] flex flex-col justify-between gap-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-brand-primary-soft text-brand-primary flex items-center justify-center shrink-0">
              <CreditCard className="w-5 h-5" strokeWidth={2} />
            </div>
            <div>
              <h3 className="text-[15px] font-extrabold text-brand-dark m-0">
                مقارنة الدفع: المحفظة مقابل جوال باي
              </h3>
              <p className="text-xs text-brand-muted m-0 mt-0.5">
                إجمالي الطلبات غير الملغاة وعمولات الدفع الإلكتروني
              </p>
            </div>
          </div>
          <Link
            href="/admin/orders"
            className="text-xs font-bold text-brand-primary hover:underline no-underline shrink-0"
          >
            الطلبات &larr;
          </Link>
        </div>

        {/* Ratio Track */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-bold tabular-nums">
            <span className="text-brand-primary">محفظة سَدِيم ({walletPct}%)</span>
            <span className="text-amber-700">جوال باي ({jawwalPct}%)</span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-brand-bg overflow-hidden flex">
            <div
              className="h-full bg-brand-primary transition-all duration-500"
              style={{ width: `${walletPct}%` }}
            />
            <div
              className="h-full bg-amber-500 transition-all duration-500"
              style={{ width: `${jawwalPct}%` }}
            />
          </div>
        </div>

        {/* Comparison Cards */}
        <div className="space-y-3 text-xs">
          <div className="rounded-xl bg-brand-bg/70 border border-brand-border/60 p-3.5 flex items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="font-extrabold text-brand-dark flex items-center gap-1.5">
                <Wallet className="w-3.5 h-3.5 text-brand-primary" />
                الدفع بالمحفظة
              </div>
              <div className="text-[11px] text-brand-muted tabular-nums">
                {wallet.ordersCount} مجموعة طلب ({wallet.deliveredCount} ناجحة)
              </div>
            </div>
            <div className="text-left tabular-nums">
              <div className="text-sm font-extrabold text-brand-dark">
                {formatMoney(wallet.totalAmount)} ₪
              </div>
              <div className="text-[10px] text-brand-trust font-bold">
                ناجحة: {formatMoney(wallet.deliveredAmount)} ₪
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-amber-50/50 border border-amber-200/80 p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="font-extrabold text-brand-dark flex items-center gap-1.5">
                  <Banknote className="w-3.5 h-3.5 text-amber-700" />
                  الدفع بجوال باي
                </div>
                <div className="text-[11px] text-brand-muted tabular-nums">
                  {jawwal.ordersCount} مجموعة طلب ({jawwal.deliveredCount} ناجحة)
                </div>
              </div>
              <div className="text-left tabular-nums">
                <div className="text-sm font-extrabold text-brand-dark">
                  {formatMoney(jawwal.totalAmount)} ₪
                </div>
                <div className="text-[10px] text-brand-trust font-bold">
                  ناجحة: {formatMoney(jawwal.deliveredAmount)} ₪
                </div>
              </div>
            </div>
            <div className="pt-2 border-t border-amber-200/70 flex items-center justify-between text-[11px] tabular-nums">
              <span className="font-bold text-amber-900">إجمالي عمولات جوال باي:</span>
              <span className="font-extrabold text-rose-700">
                {formatMoney(jawwal.totalCommission)} ₪ (الناجحة:{' '}
                {formatMoney(jawwal.deliveredCommission)} ₪)
              </span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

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
        <div className="lg:col-span-7 h-72 rounded-2xl bg-white border border-brand-border/75 animate-pulse" />
        <div className="lg:col-span-5 h-72 rounded-2xl bg-white border border-brand-border/75 animate-pulse" />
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
  const netInfluencerRewards = (metrics.influencerRewards ?? 0) - (metrics.reversedRewards ?? 0);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch font-almarai text-right">
      {/* 1. Executive Financial Statement + Partner & Wallet Settlement Summary */}
      <section className="lg:col-span-7 rounded-2xl bg-white border border-brand-border/80 p-5 sm:p-6 shadow-[0_1px_3px_rgba(23,23,42,0.03)] flex flex-col justify-between gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-brand-border/60">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-brand-trust-soft text-brand-trust flex items-center justify-center shrink-0">
              <TrendingUp className="w-5 h-5" strokeWidth={2} />
            </div>
            <div>
              <h3 className="text-[15px] font-extrabold text-brand-dark m-0">
                الكشف المالي المحقق للمنصة
              </h3>
              <p className="text-xs text-brand-muted m-0 mt-0.5">
                صافي الدخل الفعلي للطلبات المسلّمة ({metrics.deliveredOrders} طلب)
              </p>
            </div>
          </div>

          <div className="text-left">
            <div className="text-2xl sm:text-[28px] font-extrabold text-brand-trust tabular-nums leading-none">
              {formatMoney(metrics.netPlatformProfit)} <span className="text-sm font-bold">₪</span>
            </div>
            <span className="text-[11px] text-brand-muted block mt-1">
              الرصيد الصافي بعد العمولات والحملات
            </span>
          </div>
        </div>

        {/* Itemized Ledger Statement */}
        <div className="divide-y divide-brand-border/45 text-xs">
          <div className="py-2.5 flex items-center justify-between gap-3">
            <div>
              <span className="font-bold text-brand-dark">+ عمولة المنصة من المبيعات</span>
              <span className="text-[11px] text-brand-muted mr-2">نسبة المنصة من الطلبات المسلّمة</span>
            </div>
            <strong className="text-sm font-extrabold text-brand-dark tabular-nums">
              {formatMoney(metrics.deliveredOrderCommission)} ₪
            </strong>
          </div>

          <div className="py-2.5 flex items-center justify-between gap-3">
            <div>
              <span className="font-bold text-brand-dark">+ حصة المنصة من التوصيل (30%)</span>
              <span className="text-[11px] text-brand-muted mr-2">من رسوم توصيل المجموعات المسلّمة</span>
            </div>
            <strong className="text-sm font-extrabold text-brand-primary tabular-nums">
              {formatMoney(metrics.deliveredDeliveryCommission)} ₪
            </strong>
          </div>

          <div className="py-2.5 flex items-center justify-between gap-3">
            <div>
              <span className="font-bold text-rose-700">&minus; عمولة بوابة جوال باي</span>
              <span className="text-[11px] text-brand-muted mr-2">1 ₪ لكل 100 ₪ على المسلّمة فقط</span>
            </div>
            <strong className="text-sm font-extrabold text-rose-700 tabular-nums">
              &minus;{formatMoney(metrics.deliveredJawwalPayCommission)} ₪
            </strong>
          </div>

          <div className="py-2.5 flex items-center justify-between gap-3 flex-wrap">
            <div className="space-y-0.5">
              <span className="font-bold text-rose-700 block">&minus; تكلفة الأكواد والحملات الترويجية</span>
              <span className="text-[11px] text-brand-muted block tabular-nums">
                خصومات الأكواد: {formatMoney(metrics.couponDiscounts ?? 0)} ₪ · صافي مكافآت المؤثرين:{' '}
                {formatMoney(netInfluencerRewards)} ₪
              </span>
            </div>
            <strong className="text-sm font-extrabold text-rose-700 tabular-nums">
              &minus;{formatMoney(metrics.campaignCost ?? 0)} ₪
            </strong>
          </div>
        </div>

        {/* Clean 3-Column Partner & Wallet Breakdown */}
        <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-brand-border/60 pt-4 border-t border-brand-border/60 text-xs">
          <Link href="/admin/stores" className="py-2 sm:py-0 sm:pl-4 space-y-1 no-underline group block">
            <div className="flex items-center justify-between text-[11px] font-bold text-brand-muted">
              <span className="inline-flex items-center gap-1">
                <Store className="w-3.5 h-3.5 text-brand-trust" />
                حسابات المتاجر
              </span>
              <span className="text-brand-trust group-hover:underline">التفاصيل &larr;</span>
            </div>
            <div className="text-sm font-extrabold text-brand-dark tabular-nums">
              {formatMoney(metrics.totalDeliveredStoreNetEarnings)} ₪
            </div>
            <div className="text-[11px] text-brand-muted tabular-nums leading-relaxed">
              صُرف: {formatMoney(metrics.totalStorePayouts)} ₪ · متاح: {formatMoney(metrics.totalPayableBalance)} ₪ · معلّق:{' '}
              {formatMoney(metrics.totalPendingStoreBalance)} ₪
            </div>
          </Link>

          <Link href="/admin/couriers" className="py-2 sm:py-0 sm:px-4 space-y-1 no-underline group block">
            <div className="flex items-center justify-between text-[11px] font-bold text-brand-muted">
              <span className="inline-flex items-center gap-1">
                <Truck className="w-3.5 h-3.5 text-brand-primary" />
                حسابات المناديب (70%)
              </span>
              <span className="text-brand-primary group-hover:underline">التفاصيل &larr;</span>
            </div>
            <div className="text-sm font-extrabold text-brand-dark tabular-nums">
              {formatMoney(metrics.totalDriverEarnings)} ₪
            </div>
            <div className="text-[11px] text-brand-muted tabular-nums leading-relaxed">
              صُرف: {formatMoney(metrics.totalDriverPayouts)} ₪ · متبقي للصرف: {formatMoney(metrics.totalDriverPayableBalance)} ₪
            </div>
          </Link>

          <Link href="/admin/customers" className="py-2 sm:py-0 sm:pr-4 space-y-1 no-underline group block">
            <div className="flex items-center justify-between text-[11px] font-bold text-brand-muted">
              <span className="inline-flex items-center gap-1">
                <Wallet className="w-3.5 h-3.5 text-amber-600" />
                محافظ المستخدمين
              </span>
              <span className="text-brand-dark group-hover:underline">الزبائن &larr;</span>
            </div>
            <div className="text-sm font-extrabold text-brand-dark tabular-nums">
              {formatMoney(metrics.totalUserWalletBalance)} ₪
            </div>
            <div className="text-[11px] text-brand-muted tabular-nums leading-relaxed">
              قابل للسحب: {formatMoney(metrics.totalWithdrawableBalance)} ₪ · رصيد متاجر:{' '}
              {formatMoney(metrics.totalStoreCreditBalance)} ₪
            </div>
          </Link>
        </div>
      </section>

      {/* 2. Payment Channels Table & Delivery Fees */}
      <section className="lg:col-span-5 rounded-2xl bg-white border border-brand-border/80 p-5 sm:p-6 shadow-[0_1px_3px_rgba(23,23,42,0.03)] flex flex-col justify-between gap-4">
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-brand-border/60">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-brand-primary-soft text-brand-primary flex items-center justify-center shrink-0">
              <CreditCard className="w-5 h-5" strokeWidth={2} />
            </div>
            <div>
              <h3 className="text-[15px] font-extrabold text-brand-dark m-0">
                قنوات الدفع والتحصيل
              </h3>
              <p className="text-xs text-brand-muted m-0 mt-0.5">
                إجمالي مجموعات الطلبات غير الملغاة (شاملة التوصيل)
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

        {/* Share Ratio Bar */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-bold tabular-nums">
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

        {/* Clean Comparison Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs border-collapse">
            <thead className="border-b border-brand-border/70 text-[11px] font-bold text-brand-muted">
              <tr>
                <th className="py-2 pl-2">الوسيلة</th>
                <th className="py-2 px-2">المجموعات</th>
                <th className="py-2 px-2">المبلغ الإجمالي</th>
                <th className="py-2 pr-2 text-left">العمولة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-brand-border/45 tabular-nums">
              <tr>
                <td className="py-3 pl-2 font-extrabold text-brand-dark">
                  <span className="inline-flex items-center gap-1.5">
                    <Wallet className="w-3.5 h-3.5 text-brand-primary" />
                    المحفظة
                  </span>
                </td>
                <td className="py-3 px-2">
                  <div className="font-bold text-brand-dark">{wallet.ordersCount}</div>
                  <div className="text-[10px] text-brand-trust">{wallet.deliveredCount} مسلّمة</div>
                </td>
                <td className="py-3 px-2">
                  <div className="font-extrabold text-brand-dark">{formatMoney(wallet.totalAmount)} ₪</div>
                  <div className="text-[10px] text-brand-trust">مسلّمة: {formatMoney(wallet.deliveredAmount)} ₪</div>
                </td>
                <td className="py-3 pr-2 text-left text-brand-muted font-bold">0 ₪</td>
              </tr>

              <tr>
                <td className="py-3 pl-2 font-extrabold text-brand-dark">
                  <span className="inline-flex items-center gap-1.5">
                    <Banknote className="w-3.5 h-3.5 text-amber-600" />
                    جوال باي
                  </span>
                </td>
                <td className="py-3 px-2">
                  <div className="font-bold text-brand-dark">{jawwal.ordersCount}</div>
                  <div className="text-[10px] text-brand-trust">{jawwal.deliveredCount} مسلّمة</div>
                </td>
                <td className="py-3 px-2">
                  <div className="font-extrabold text-brand-dark">{formatMoney(jawwal.totalAmount)} ₪</div>
                  <div className="text-[10px] text-brand-trust">مسلّمة: {formatMoney(jawwal.deliveredAmount)} ₪</div>
                </td>
                <td className="py-3 pr-2 text-left">
                  <div className="font-extrabold text-rose-700">{formatMoney(jawwal.totalCommission)} ₪</div>
                  <div className="text-[10px] text-brand-muted">مسلّمة: {formatMoney(jawwal.deliveredCommission)} ₪</div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Recorded Delivery Fees Footer */}
        <div className="pt-3 border-t border-brand-border/60 flex items-center justify-between text-xs tabular-nums">
          <span className="font-bold text-brand-muted">إجمالي رسوم التوصيل المسجلة</span>
          <strong className="text-sm font-extrabold text-brand-dark">
            {formatMoney(metrics.totalDeliveryFees)} ₪
          </strong>
        </div>
      </section>
    </div>
  );
};

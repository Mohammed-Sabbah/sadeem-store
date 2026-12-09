'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowUpLeft, Package, ShoppingBag, TrendingUp, Wallet } from 'lucide-react';
import type { MerchantMetrics } from '../types/merchant.types';

interface MerchantMetricsBarProps {
  metrics: MerchantMetrics;
  activeOrdersCount?: number;
  deliveredOrdersCount?: number;
  totalRevenue?: number;
  availableBalance?: number;
  pendingBalance?: number;
  onFilterLowStock?: () => void;
}

export default function MerchantMetricsBar({
  metrics,
  activeOrdersCount = 0,
  deliveredOrdersCount = 0,
  totalRevenue = 0,
  availableBalance = 0,
  pendingBalance = 0,
  onFilterLowStock,
}: MerchantMetricsBarProps) {
  const hasOutOfStock = metrics.outOfStockProducts > 0;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5 font-almarai text-right select-none">
      {/* 1. Active Orders */}
      <Link
        href="/merchant/orders"
        className="bg-brand-card rounded-2xl border border-brand-border/75 p-5 sm:p-6 shadow-[0_1px_3px_rgba(23,23,42,0.03)] hover:shadow-[0_8px_24px_rgba(23,23,42,0.06)] hover:-translate-y-0.5 transition-all flex flex-col justify-between gap-4 no-underline group"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-brand-muted">طلبيات المتجر</span>
          <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
            <ShoppingBag className="w-4 h-4" strokeWidth={2} />
          </div>
        </div>

        <div className="flex items-baseline gap-1.5">
          <span className="text-[26px] sm:text-[28px] font-extrabold text-brand-dark tabular-nums leading-none">
            {activeOrdersCount}
          </span>
          <span className="text-xs font-medium text-brand-muted">طلب نشط</span>
        </div>

        <div className="pt-3 border-t border-brand-border/50 flex items-center justify-between text-[11px]">
          <span className="font-medium text-brand-muted">
            تم تسليم {deliveredOrdersCount} طلب حتى الآن
          </span>
          <ArrowUpLeft className="w-3.5 h-3.5 text-brand-subtle group-hover:text-brand-primary transition-colors" />
        </div>
      </Link>

      {/* 2. Total Store Sales */}
      <Link
        href="/merchant/orders"
        className="bg-brand-card rounded-2xl border border-brand-border/75 p-5 sm:p-6 shadow-[0_1px_3px_rgba(23,23,42,0.03)] hover:shadow-[0_8px_24px_rgba(23,23,42,0.06)] hover:-translate-y-0.5 transition-all flex flex-col justify-between gap-4 no-underline group"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-brand-muted">إجمالي المبيعات</span>
          <div className="w-9 h-9 rounded-xl bg-brand-primary-soft text-brand-primary flex items-center justify-center shrink-0">
            <TrendingUp className="w-4 h-4" strokeWidth={2} />
          </div>
        </div>

        <div className="flex items-baseline gap-1.5">
          <span className="text-[26px] sm:text-[28px] font-extrabold text-brand-dark tabular-nums leading-none">
            {totalRevenue.toLocaleString('en-US')}
          </span>
          <span className="text-xs font-medium text-brand-muted">₪</span>
        </div>

        <div className="pt-3 border-t border-brand-border/50 flex items-center justify-between text-[11px]">
          <span className="font-medium text-brand-muted">قيمة الطلبات غير الملغاة</span>
          <ArrowUpLeft className="w-3.5 h-3.5 text-brand-subtle group-hover:text-brand-primary transition-colors" />
        </div>
      </Link>

      {/* 3. Available Earnings */}
      <Link
        href="/merchant/wallet"
        className="bg-brand-card rounded-2xl border border-brand-border/75 p-5 sm:p-6 shadow-[0_1px_3px_rgba(23,23,42,0.03)] hover:shadow-[0_8px_24px_rgba(23,23,42,0.06)] hover:-translate-y-0.5 transition-all flex flex-col justify-between gap-4 no-underline group"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-brand-muted">مستحقات متاحة</span>
          <div className="w-9 h-9 rounded-xl bg-brand-trust-soft text-brand-trust flex items-center justify-center shrink-0">
            <Wallet className="w-4 h-4" strokeWidth={2} />
          </div>
        </div>

        <div className="flex items-baseline gap-1.5">
          <span className="text-[26px] sm:text-[28px] font-extrabold text-brand-trust tabular-nums leading-none">
            {availableBalance.toLocaleString('en-US')}
          </span>
          <span className="text-xs font-medium text-brand-muted">₪</span>
        </div>

        <div className="pt-3 border-t border-brand-border/50 flex items-center justify-between text-[11px] tabular-nums">
          <span className="font-medium text-brand-muted">
            {pendingBalance > 0
              ? `+ ${pendingBalance.toLocaleString('en-US')} ₪ قيد التوصيل`
              : 'محدثة مع الطلبات المسلمة'}
          </span>
          <ArrowUpLeft className="w-3.5 h-3.5 text-brand-subtle group-hover:text-brand-trust transition-colors" />
        </div>
      </Link>

      {/* 4. Products & Stock Alert */}
      <div className="bg-brand-card rounded-2xl border border-brand-border/75 p-5 sm:p-6 shadow-[0_1px_3px_rgba(23,23,42,0.03)] flex flex-col justify-between gap-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-brand-muted">المنتجات والمخزون</span>
          <div className="w-9 h-9 rounded-xl bg-brand-bg border border-brand-border/70 text-brand-muted flex items-center justify-center shrink-0">
            <Package className="w-4 h-4" strokeWidth={2} />
          </div>
        </div>

        <div className="flex items-baseline gap-1.5">
          <span className="text-[26px] sm:text-[28px] font-extrabold text-brand-dark tabular-nums leading-none">
            {metrics.totalProducts}
          </span>
          <span className="text-xs font-medium text-brand-muted">
            منتج ({metrics.inStockProducts} متوفر)
          </span>
        </div>

        <div className="pt-3 border-t border-brand-border/50 flex items-center justify-between text-[11px]">
          {hasOutOfStock ? (
            <button
              type="button"
              onClick={onFilterLowStock}
              className="text-brand-primary hover:underline font-bold bg-transparent border-0 p-0 cursor-pointer"
            >
              {metrics.outOfStockProducts} نافد — عرض النواقص
            </button>
          ) : (
            <span className="font-medium text-brand-trust">جميع المنتجات متوفرة</span>
          )}
          <span className="text-brand-muted tabular-nums">{metrics.totalInventoryUnits} قطعة</span>
        </div>
      </div>
    </div>
  );
}

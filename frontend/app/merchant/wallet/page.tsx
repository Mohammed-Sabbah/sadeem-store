'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  useMerchantBalanceQuery,
  useMerchantProfileQuery,
} from '@/features/merchant/queries/useMerchantQueries';
import { orderService } from '@/features/orders/services/order.service';
import { useMerchantKeys } from '@/features/merchant/queries/useMerchantKeys';
import { BrandLoader } from '@/components/ui/BrandLoader';
import { SITE_BRAND } from '@/config/siteConfig';
import {
  IconCheck,
  IconChevronLeft,
  IconClock,
  IconPhone,
  IconWallet,
} from '@/components/ui/icons';

function formatIls(amount: number) {
  return Number.isInteger(amount) ? `${amount} ₪` : `${amount.toFixed(2)} ₪`;
}

export default function MerchantWalletPage() {
  const { keys, owner } = useMerchantKeys();
  const { data: store, isLoading: isLoadingStore } = useMerchantProfileQuery();
  const {
    data: balance = { available: 0, pending: 0 },
    isLoading: isLoadingBalance,
    refetch,
  } = useMerchantBalanceQuery();

  const { data: ordersRes, isLoading: isLoadingOrders } = useQuery({
    queryKey: keys.walletOrdersSummary(),
    enabled: Boolean(owner?.storeId),
    queryFn: () => orderService.getStoreOrders({ limit: 50 }),
    staleTime: 60_000,
  });

  const deliveredOrders = useMemo(() => {
    const list = ordersRes?.data?.orders || [];
    return list.filter((o) => o.status === 'delivered').slice(0, 10);
  }, [ordersRes]);

  const supportWhatsappUrl = `https://wa.me/${SITE_BRAND.supportWhatsappNumber}?text=${encodeURIComponent(
    `مرحباً إدارة ${SITE_BRAND.name}، أود التنسيق بخصوص صرف مستحقات متجر "${store?.name || ''}" (الرصيد الجاهز: ${balance.available} ₪)`
  )}`;

  if (isLoadingStore || isLoadingBalance) {
    return <BrandLoader label="جارٍ تحميل رصيد ومستحقات المتجر..." />;
  }

  return (
    <div className="w-full space-y-6 font-almarai text-right">
      {/* Simple Page Header */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-brand-border/60">
        <div>
          <h1 className="text-lg sm:text-xl font-black text-brand-dark m-0">
            المحفظة والمستحقات
          </h1>
          <p className="text-xs text-brand-muted mt-1 m-0">
            متابعة الأرباح الجاهزة للاستلام ومبالغ الطلبات الجارية لمتجر {store?.name || SITE_BRAND.name}.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void refetch()}
            className="min-h-[40px] px-4 rounded-xl border border-brand-border bg-white hover:border-brand-primary text-xs font-bold text-brand-dark cursor-pointer transition-colors"
          >
            تحديث الرصيد
          </button>
          <a
            href={supportWhatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-xl bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-bold no-underline transition-colors"
          >
            <IconPhone size={14} aria-hidden="true" />
            <span>طلب صرف عبر واتساب</span>
          </a>
        </div>
      </header>

      {/* Two Clean Balance Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <section className="rounded-2xl bg-white border border-brand-border p-5 sm:p-6 shadow-2xs space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-brand-muted">
              مستحقات جاهزة للاستلام
            </span>
            <span className="w-9 h-9 rounded-xl bg-brand-trust-soft text-brand-trust border border-brand-trust-border flex items-center justify-center">
              <IconWallet size={17} aria-hidden="true" />
            </span>
          </div>
          <div className="text-3xl sm:text-4xl font-black text-brand-dark tabular-nums">
            {formatIls(balance.available)}
          </div>
          <p className="text-xs text-brand-muted m-0 leading-relaxed">
            أرباح الطلبات التي تم تسليمها للزبائن بنجاح ويمكن التنسيق مع الإدارة لاستلامها.
          </p>
        </section>

        <section className="rounded-2xl bg-white border border-brand-border p-5 sm:p-6 shadow-2xs space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-brand-muted">
              مبالغ قيد التوصيل
            </span>
            <span className="w-9 h-9 rounded-xl bg-amber-50 text-amber-700 border border-amber-200 flex items-center justify-center">
              <IconClock size={17} aria-hidden="true" />
            </span>
          </div>
          <div className="text-3xl sm:text-4xl font-black text-brand-dark tabular-nums">
            {formatIls(balance.pending)}
          </div>
          <p className="text-xs text-brand-muted m-0 leading-relaxed">
            مبالغ الطلبات النشطة وتنتقل تلقائياً إلى الرصيد الجاهز فور إتمام التسليم.
          </p>
        </section>
      </div>

      {/* Recent Delivered Orders Contributing to Store Earnings */}
      <section className="rounded-2xl bg-white border border-brand-border shadow-2xs overflow-hidden">
        <div className="px-5 py-4 border-b border-brand-border flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-black text-brand-dark m-0">
              أحدث الطلبات المكتملة
            </h2>
            <p className="text-[11px] text-brand-muted m-0 mt-0.5">
              سجل الطلبات التي سُلّمت وأُضيفت مبالغها إلى مستحقات متجرك
            </p>
          </div>
          <Link
            href="/merchant/orders"
            className="inline-flex items-center gap-1 text-xs font-bold text-brand-primary hover:underline no-underline"
          >
            <span>كل الطلبيات</span>
            <IconChevronLeft size={14} aria-hidden="true" />
          </Link>
        </div>

        {isLoadingOrders ? (
          <div className="p-5 space-y-2.5 animate-pulse">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-12 rounded-xl bg-brand-surface" />
            ))}
          </div>
        ) : deliveredOrders.length === 0 ? (
          <div className="py-12 px-5 text-center text-xs text-brand-muted">
            لا توجد طلبات مكتملة مسجلة حتى الآن.
          </div>
        ) : (
          <ul className="m-0 p-0 list-none divide-y divide-brand-border">
            {deliveredOrders.map((ord) => (
              <li
                key={ord._id}
                className="px-5 py-3.5 flex items-center justify-between gap-3 text-xs"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-8 h-8 rounded-full bg-brand-trust-soft text-brand-trust flex items-center justify-center shrink-0">
                    <IconCheck size={14} aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <strong className="font-mono font-bold text-brand-dark block" dir="ltr">
                      #{ord._id.slice(-6).toUpperCase()}
                    </strong>
                    <span className="text-[11px] text-brand-muted block truncate">
                      {ord.items.filter((i) => i.status === 'active').length} أصناف ·{' '}
                      {new Date(ord.createdAt).toLocaleDateString('ar-EG')}
                    </span>
                  </div>
                </div>
                <strong className="text-sm font-black text-brand-trust tabular-nums shrink-0">
                  +{formatIls(ord.subtotal)}
                </strong>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

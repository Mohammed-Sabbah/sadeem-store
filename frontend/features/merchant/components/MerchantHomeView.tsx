'use client';

import React from 'react';
import Link from 'next/link';
import {
  ChevronLeft,
  ClipboardCheck,
  PackageX,
  Layers,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import type {
  MerchantDashboardOverview,
  CollectingQueueOrder,
} from '../schemas/merchant.schemas';

interface MerchantHomeViewProps {
  overview: MerchantDashboardOverview;
  queue: CollectingQueueOrder[];
  isQueueLoading: boolean;
  isQueueError: boolean;
  onRetryQueue: () => void;
}

function formatCurrency(amount: number): string {
  return `${Number(amount || 0).toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })} ₪`;
}

function formatOrderTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const diffMins = Math.max(0, Math.floor((Date.now() - date.getTime()) / 60000));
  if (diffMins < 60) return `منذ ${diffMins || 1} د`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `منذ ${diffHours} س`;
  return date.toLocaleDateString('ar-EG', { day: 'numeric', month: 'numeric' });
}

export default function MerchantHomeView({
  overview,
  queue,
  isQueueLoading,
  isQueueError,
  onRetryQueue,
}: MerchantHomeViewProps) {
  const { orders, products, financial } = overview;
  const inventory = products.inventory;

  const pendingOrdersCount = orders.newOrders;
  const fullyOutOfStockCount = Math.max(0, inventory.activeProducts - inventory.inStockProducts);
  const outOfStockVariantsCount = inventory.outOfStockVariants;
  const openOrdersCount =
    orders.newOrders + orders.processingOrders + orders.inDeliveryOrders;
  const totalOrders = Math.max(0, orders.totalOrders);

  const hasAnyAttention =
    pendingOrdersCount > 0 || fullyOutOfStockCount > 0 || outOfStockVariantsCount > 0;

  const oldestOrder = queue[0];

  const statusRows = [
    {
      label: 'جارية',
      href: '/merchant/orders?status=open',
      count: openOrdersCount,
      barColor: 'bg-[var(--primary)]',
    },
    {
      label: 'مكتملة',
      href: '/merchant/orders?status=delivered',
      count: orders.completedOrders,
      barColor: 'bg-[var(--success)]',
    },
    {
      label: 'ملغاة',
      href: '/merchant/orders?status=cancelled',
      count: orders.cancelledOrders,
      barColor: 'bg-[var(--muted)]',
    },
  ];

  return (
    <div className="space-y-4 sm:space-y-5 font-almarai text-right">
      <header className="mb-1">
        <h1 tabIndex={-1} className="text-xl sm:text-2xl font-extrabold text-[var(--ink)] m-0">
          الرئيسية
        </h1>
      </header>

      {/* 1. بحاجة لمتابعة */}
      <section
        className="rounded-[14px] bg-[var(--surface)] border border-[var(--border)] overflow-hidden"
        aria-labelledby="merchant-home-attention-title"
      >
        <header className="px-4 py-3 flex items-center justify-between gap-3">
          <h2 id="merchant-home-attention-title" className="text-base font-extrabold text-[var(--ink)] m-0">
            بحاجة لمتابعة
          </h2>
        </header>

        {hasAnyAttention ? (
          <ul className="divide-y divide-[var(--border)] border-t border-[var(--border)] m-0 p-0 list-none">
            {pendingOrdersCount > 0 && (
              <li>
                <Link
                  href="/merchant/orders?status=pending"
                  className="grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-3 px-4 py-3 min-h-[66px] text-[var(--ink)] hover:bg-[var(--soft)] focus-visible:bg-[var(--soft)] transition-colors no-underline"
                >
                  <span className="w-[34px] h-[34px] rounded-[8px] border border-[var(--palette-border)] bg-[var(--soft)] text-[var(--hover)] grid place-items-center">
                    <ClipboardCheck className="w-[18px] h-[18px]" strokeWidth={1.7} aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <strong className="block text-[14px] font-bold truncate">طلبات بانتظار التجميع</strong>
                    <small className="block text-[13px] text-[var(--muted)] truncate">
                      {oldestOrder
                        ? `أقدم طلب ${oldestOrder.orderNumber || oldestOrder._id.slice(-6)} · ${formatOrderTime(oldestOrder.createdAt)}`
                        : 'جاهزة للتجهيز والتسليم للكابتن'}
                    </small>
                  </span>
                  <bdi className="text-sm font-extrabold tabular-nums text-[var(--ink)]">
                    {pendingOrdersCount}
                  </bdi>
                  <ChevronLeft className="w-4 h-4 text-[var(--muted)]" aria-hidden="true" />
                </Link>
              </li>
            )}

            {fullyOutOfStockCount > 0 && (
              <li>
                <Link
                  href="/merchant/products?stock=alert-out"
                  className="grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-3 px-4 py-3 min-h-[66px] text-[var(--ink)] hover:bg-[var(--soft)] focus-visible:bg-[var(--soft)] transition-colors no-underline"
                >
                  <span className="w-[34px] h-[34px] rounded-[8px] border border-[var(--palette-border)] bg-[var(--soft)] text-[var(--hover)] grid place-items-center">
                    <PackageX className="w-[18px] h-[18px]" strokeWidth={1.7} aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <strong className="block text-[14px] font-bold truncate">منتجات نافدة بالكامل</strong>
                    <small className="block text-[13px] text-[var(--muted)] truncate">
                      منتجات نشطة رصيدها المتاح صفر
                    </small>
                  </span>
                  <bdi className="text-sm font-extrabold tabular-nums text-[var(--rose)]">
                    {fullyOutOfStockCount}
                  </bdi>
                  <ChevronLeft className="w-4 h-4 text-[var(--muted)]" aria-hidden="true" />
                </Link>
              </li>
            )}

            {outOfStockVariantsCount > 0 && (
              <li>
                <Link
                  href="/merchant/products?stock=alert-variants"
                  className="grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-3 px-4 py-3 min-h-[66px] text-[var(--ink)] hover:bg-[var(--soft)] focus-visible:bg-[var(--soft)] transition-colors no-underline"
                >
                  <span className="w-[34px] h-[34px] rounded-[8px] border border-[var(--palette-border)] bg-[var(--soft)] text-[var(--hover)] grid place-items-center">
                    <Layers className="w-[18px] h-[18px]" strokeWidth={1.7} aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <strong className="block text-[14px] font-bold truncate">توليفات نافدة</strong>
                    <small className="block text-[13px] text-[var(--muted)] truncate">
                      في {inventory.productsWithOutOfStockVariants} منتج نشط
                    </small>
                  </span>
                  <bdi className="text-sm font-extrabold tabular-nums text-[var(--ink)]">
                    {outOfStockVariantsCount}
                  </bdi>
                  <ChevronLeft className="w-4 h-4 text-[var(--muted)]" aria-hidden="true" />
                </Link>
              </li>
            )}
          </ul>
        ) : (
          <p className="px-4 py-4 m-0 border-t border-[var(--border)] text-[13px] text-[var(--muted)]">
            ما في طلبات بانتظار التجميع أو نواقص بالمخزون المعروض.
          </p>
        )}
      </section>

      {/* 2. طابور التجميع + حالة الطلبات والمحفظة */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <section
          className="lg:col-span-7 rounded-[14px] bg-[var(--surface)] border border-[var(--border)] overflow-hidden"
          aria-labelledby="merchant-home-orders-title"
        >
          <header className="px-4 py-3 flex items-center justify-between gap-3 border-b border-[var(--border)]">
            <h2 id="merchant-home-orders-title" className="text-base font-extrabold text-[var(--ink)] m-0">
              طابور التجميع
            </h2>
            <span className="text-[13px] text-[var(--muted)]">الأقدم أولًا</span>
          </header>

          {isQueueLoading ? (
            <div className="divide-y divide-[var(--border)] animate-pulse">
              {[0, 1, 2].map((i) => (
                <div key={i} className="px-4 py-3.5 flex items-center justify-between gap-3">
                  <div className="h-4 w-28 rounded bg-[var(--border)]" />
                  <div className="h-4 w-20 rounded bg-[var(--border)]" />
                </div>
              ))}
            </div>
          ) : isQueueError ? (
            <div className="px-4 py-6 text-center space-y-3">
              <div className="inline-flex items-center gap-2 text-xs font-bold text-[var(--rose)]">
                <AlertCircle className="w-4 h-4" aria-hidden="true" />
                <span>تعذر تحميل طابور التجميع</span>
              </div>
              <div>
                <button
                  type="button"
                  onClick={onRetryQueue}
                  className="inline-flex items-center gap-1.5 px-3.5 min-h-[44px] rounded-[8px] border border-[var(--border)] bg-[var(--canvas)] hover:bg-[var(--soft)] text-xs font-bold text-[var(--ink)] cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>إعادة المحاولة</span>
                </button>
              </div>
            </div>
          ) : queue.length === 0 ? (
            <div className="px-4 py-6 text-center space-y-3">
              <p className="text-[13px] text-[var(--muted)] m-0">
                لا توجد طلبات بانتظار التجميع حاليًا.
              </p>
              <Link
                href="/merchant/orders"
                className="inline-flex items-center px-3.5 min-h-[44px] rounded-[8px] border border-[var(--border)] bg-[var(--canvas)] hover:bg-[var(--soft)] text-xs font-bold text-[var(--ink)] no-underline"
              >
                عرض جميع طلبات المتجر
              </Link>
            </div>
          ) : (
            <ul className="divide-y divide-[var(--border)] m-0 p-0 list-none">
              {queue.map((ord) => {
                const activeItemsCount = ord.items.filter((it) => it.status !== 'inActive').length;
                return (
                  <li key={ord._id}>
                    <Link
                      href={`/merchant/orders?orderId=${encodeURIComponent(ord._id)}&from=home`}
                      className="grid grid-cols-[minmax(0,1fr)_auto_auto_auto] items-center gap-3 px-4 py-3 min-h-[48px] text-[var(--ink)] hover:bg-[var(--soft)] focus-visible:bg-[var(--soft)] transition-colors no-underline"
                    >
                      <strong className="text-sm font-bold truncate">
                        طلب <bdi>{ord.orderNumber || ord._id.slice(-6)}</bdi>
                      </strong>
                      <time dateTime={ord.createdAt} className="text-[13px] text-[var(--muted)] whitespace-nowrap">
                        {formatOrderTime(ord.createdAt)}
                      </time>
                      <span className="text-[13px] text-[var(--muted)] whitespace-nowrap">
                        {activeItemsCount} {activeItemsCount === 1 ? 'صنف' : 'أصناف'}
                      </span>
                      <ChevronLeft className="w-4 h-4 text-[var(--muted)]" aria-hidden="true" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <div className="lg:col-span-5 space-y-4">
          {/* حالة الطلبات */}
          <section
            className="rounded-[14px] bg-[var(--surface)] border border-[var(--border)] overflow-hidden"
            aria-labelledby="merchant-home-status-title"
          >
            <header className="px-4 py-3 flex items-center justify-between gap-3 border-b border-[var(--border)]">
              <h2 id="merchant-home-status-title" className="text-base font-extrabold text-[var(--ink)] m-0">
                حالة الطلبات
              </h2>
              <span className="text-[13px] text-[var(--muted)]">
                الإجمالي <bdi className="font-bold text-[var(--ink)]">{totalOrders}</bdi>
              </span>
            </header>

            <ul className="divide-y divide-[var(--border)] m-0 p-0 list-none">
              {statusRows.map((row) => {
                const pct = totalOrders > 0 ? Math.round((row.count / totalOrders) * 100) : 0;
                return (
                  <li key={row.label}>
                    <Link
                      href={row.href}
                      className="grid grid-cols-[72px_minmax(0,1fr)_auto_auto] items-center gap-3 px-4 py-3 min-h-[48px] text-[var(--ink)] hover:bg-[var(--soft)] focus-visible:bg-[var(--soft)] transition-colors no-underline"
                    >
                      <span className="text-[13px] font-bold">{row.label}</span>
                      <span className="h-2 rounded-full bg-[var(--canvas)] border border-[var(--border)] overflow-hidden" aria-hidden="true">
                        <span
                          className={`block h-full rounded-full ${row.barColor}`}
                          style={{ width: `${pct}%` }}
                        />
                      </span>
                      <bdi className="text-sm font-extrabold tabular-nums">{row.count}</bdi>
                      <ChevronLeft className="w-4 h-4 text-[var(--muted)]" aria-hidden="true" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>

          {/* المحفظة والمستحقات */}
          <section
            className="rounded-[14px] bg-[var(--surface)] border border-[var(--border)] overflow-hidden"
            aria-labelledby="merchant-home-wallet-title"
          >
            <Link
              href="/merchant/wallet"
              className="block text-[var(--ink)] hover:bg-[var(--soft)] focus-visible:bg-[var(--soft)] transition-colors no-underline"
            >
              <header className="px-4 py-3 flex items-center justify-between gap-3 border-b border-[var(--border)]">
                <h2 id="merchant-home-wallet-title" className="text-base font-extrabold text-[var(--ink)] m-0">
                  المحفظة والمستحقات
                </h2>
                <ChevronLeft className="w-4 h-4 text-[var(--muted)]" aria-hidden="true" />
              </header>
              <dl className="grid grid-cols-2 divide-x divide-x-reverse divide-[var(--border)] m-0">
                <div className="px-4 py-3.5 space-y-1">
                  <dt className="text-[13px] text-[var(--muted)]">المتاح للتسوية</dt>
                  <dd className="m-0 text-lg font-extrabold tabular-nums text-[var(--ink)]">
                    <bdi>{formatCurrency(financial.availableBalance)}</bdi>
                  </dd>
                </div>
                <div className="px-4 py-3.5 space-y-1">
                  <dt className="text-[13px] text-[var(--muted)]">المستحقات المعلّقة</dt>
                  <dd className="m-0 text-lg font-extrabold tabular-nums text-[var(--ink)]">
                    <bdi>{formatCurrency(financial.pendingBalance)}</bdi>
                  </dd>
                </div>
              </dl>
            </Link>
          </section>
        </div>
      </div>
    </div>
  );
}

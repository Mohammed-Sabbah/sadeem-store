'use client';

import { OrderTimingBadge } from '@/features/orders/components/OrderTimingBadge';
import { productImageUrl } from '@/shared/lib/productImages';
import React from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  BarChart3,
  Check,
  ChevronLeft,
  RefreshCw,
  Star,
  Tag,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import type {
  MerchantDashboardOverview,
  MerchantDashboardPeriod,
  CollectingQueueOrder,
} from '../schemas/merchant.schemas';
import MerchantSalesChart from './MerchantSalesChart';
import {
  MERCHANT_DASHBOARD_PERIODS,
  formatSalesGrowth,
} from './merchantDashboardDisplay';

interface MerchantHomePeriodProps {
  period: MerchantDashboardPeriod;
  onPeriodChange: (period: MerchantDashboardPeriod) => void;
}

interface MerchantHomeViewProps {
  overview: MerchantDashboardOverview;
  isRestaurantStore: boolean;
  queue: CollectingQueueOrder[];
  isQueueLoading: boolean;
  isQueueError: boolean;
  onRetryQueue: () => void;
  period: MerchantDashboardPeriod;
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

const panelClass = 'rounded-[16px] border border-[var(--border)] bg-[var(--surface)]';
const sectionTitleClass = 'text-[15px] font-extrabold text-[var(--ink)] m-0';

export function MerchantHomePeriodHeader({ period, onPeriodChange }: MerchantHomePeriodProps) {
  const periodLabel = MERCHANT_DASHBOARD_PERIODS.find((item) => item.value === period)?.label ?? period;

  return (
    <header className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
      <div>
        <h1 tabIndex={-1} className="text-[24px] leading-8 font-extrabold text-[var(--ink)] m-0">
          الرئيسية
        </h1>
        <p className="mt-1 mb-0 text-[13px] text-[var(--muted)]">
          مبيعات {periodLabel} من الطلبات المسلّمة
        </p>
      </div>
      <div
        className="grid w-full grid-cols-4 items-center gap-1 rounded-full bg-[var(--brand-surface-alt)] p-1 sm:flex sm:w-auto"
        role="group"
        aria-label="فترة إحصائيات المبيعات"
      >
        {MERCHANT_DASHBOARD_PERIODS.map((item) => {
          const active = item.value === period;
          return (
            <button
              key={item.value}
              type="button"
              aria-pressed={active}
              onClick={() => onPeriodChange(item.value)}
              className={`flex min-h-[44px] cursor-pointer items-center justify-center rounded-full border-0 px-2 text-[11px] leading-tight font-bold transition-all duration-200 ease-out active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-[var(--primary)] sm:min-h-[36px] sm:px-3.5 sm:text-xs ${
                active
                  ? 'bg-[var(--primary)] text-[var(--palette-on-primary)] shadow-[var(--shadow-subtle)]'
                  : 'bg-transparent text-[var(--muted)] hover:text-[var(--ink)]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>
    </header>
  );
}

export default function MerchantHomeView({
  overview,
  isRestaurantStore,
  queue,
  isQueueLoading,
  isQueueError,
  onRetryQueue,
  period,
}: MerchantHomeViewProps) {
  const { orders, products, financial, sales } = overview;
  const inventory = products.inventory;
  const topProducts = products.topSellingProducts.slice(0, 3);
  const periodLabel = MERCHANT_DASHBOARD_PERIODS.find((item) => item.value === period)?.label ?? period;
  const growth = sales?.growthPercentage ?? null;

  const pendingOrdersCount = orders.newOrders;
  const fullyOutOfStockCount = Math.max(0, inventory.activeProducts - inventory.inStockProducts);
  const outOfStockVariantsCount = inventory.outOfStockVariants;
  const hasStockAlert = !isRestaurantStore && (fullyOutOfStockCount > 0 || outOfStockVariantsCount > 0);

  return (
    <section aria-label="ملخص المتجر">
      {/* أعمدة مستقلة على الكمبيوتر حتى لا يبقى فراغ أسفل اللوحات القصيرة.
          على الجوال تترتب العناصر بترتيب DOM عبر order: طابور، مبيعات، تنبيه، الأكثر مبيعًا، محفظة. */}
      <div className="flex flex-col gap-5 lg:grid lg:grid-cols-2 lg:items-start">
        <div className="contents lg:flex lg:flex-col lg:gap-5">
          <section className={`order-1 lg:order-none ${panelClass} overflow-hidden`} aria-labelledby="merchant-home-orders-title">
            <header className="px-4 pt-4 pb-3 sm:px-5">
              <h2 id="merchant-home-orders-title" className={sectionTitleClass}>طابور التجميع</h2>
              <p className="mt-1 mb-0 text-[12px] font-bold text-[var(--primary)]">
                {pendingOrdersCount} بانتظار التجميع · الأقدم أولًا
              </p>
            </header>

            {isQueueLoading ? (
              <div className="divide-y divide-[var(--border)] animate-pulse border-t border-[var(--border)]">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="px-5 py-4 flex items-center justify-between gap-3">
                    <div className="h-4 w-32 rounded bg-[var(--border)]" />
                    <div className="h-4 w-20 rounded bg-[var(--border)]" />
                  </div>
                ))}
              </div>
            ) : isQueueError ? (
              <div className="px-5 py-8 text-center space-y-3 border-t border-[var(--border)]">
                <div className="inline-flex items-center gap-2 text-xs font-bold text-[var(--rose)]">
                  <AlertCircle className="w-4 h-4" aria-hidden="true" />
                  <span>تعذر تحميل طابور التجميع</span>
                </div>
                <div>
                  <button
                    type="button"
                    onClick={onRetryQueue}
                    className="inline-flex items-center gap-1.5 px-3.5 min-h-[44px] rounded-full border border-[var(--border)] bg-[var(--canvas)] text-xs font-bold text-[var(--ink)] cursor-pointer transition-opacity hover:opacity-80 active:opacity-70 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-[var(--primary)]"
                  >
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>إعادة المحاولة</span>
                  </button>
                </div>
              </div>
            ) : queue.length === 0 ? (
              <div className="px-5 py-8 text-center space-y-3 border-t border-[var(--border)]">
                <p className="text-[13px] font-bold text-[var(--ink)] m-0">لا توجد طلبات بانتظار التجميع حاليًا</p>
                <Link
                  href="/merchant/orders"
                  className="inline-flex items-center px-3.5 min-h-[44px] rounded-full border border-[var(--border)] bg-[var(--canvas)] text-xs font-bold text-[var(--ink)] no-underline transition-opacity hover:opacity-80 active:opacity-70 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-[var(--primary)]"
                >
                  عرض جميع طلبات المتجر
                </Link>
              </div>
            ) : (
              <ul className="divide-y divide-[var(--border)] border-t border-[var(--border)] m-0 p-0 list-none">
                {queue.map((ord) => {
                  const activeItemsCount = ord.items.filter((it) => it.status !== 'inActive').length;
                  return (
                    <li key={ord._id}>
                      <Link
                        href={`/merchant/orders?orderId=${encodeURIComponent(ord._id)}&from=home`}
                        className="flex min-h-[52px] flex-wrap items-center gap-3 px-4 py-3.5 text-[var(--ink)] no-underline transition-colors hover:bg-[var(--canvas)] active:bg-[var(--soft)] motion-reduce:transition-none focus-visible:bg-[var(--canvas)] focus-visible:outline-2 focus-visible:outline-[var(--primary)] sm:px-5"
                      >
                        <strong className="text-[13px] font-extrabold whitespace-nowrap">
                          طلب <bdi>{ord.orderNumber || ord._id.slice(-6)}</bdi>
                        </strong>
                        <OrderTimingBadge timing={ord.orderGroup} />
                        <span className="text-[12px] text-[var(--muted)] whitespace-nowrap">
                          {activeItemsCount} {activeItemsCount === 1 ? 'صنف' : 'أصناف'}
                        </span>
                        <time dateTime={ord.createdAt} className="ms-auto text-[12px] font-bold text-[var(--muted)] whitespace-nowrap">
                          {formatOrderTime(ord.createdAt)}
                        </time>
                        <ChevronLeft className="w-4 h-4 flex-none text-[var(--muted)]" aria-hidden="true" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className={`order-4 lg:order-none ${panelClass} p-4 sm:p-5`} aria-labelledby="merchant-home-top-products-title">
            <header className="flex items-center justify-between gap-3 pb-3">
              <h2 id="merchant-home-top-products-title" className="flex items-center gap-2 text-[15px] font-extrabold text-[var(--ink)] m-0">
                <Star className="w-5 h-5 text-[var(--brand-warning)]" fill="currentColor" aria-hidden="true" />
                الأكثر مبيعًا في الفترة
              </h2>
              <Link href="/merchant/products" className="inline-flex min-h-[36px] items-center rounded px-2 -mx-2 text-[12px] font-bold text-[var(--muted)] no-underline transition-opacity hover:opacity-70 active:opacity-60 motion-reduce:transition-none hover:text-[var(--hover)] focus-visible:outline-2 focus-visible:outline-[var(--primary)]">
                كل المنتجات
              </Link>
            </header>
            {topProducts.length === 0 ? (
              <p className="m-0 text-[13px] text-[var(--muted)]">لا مبيعات بعد في هذه الفترة</p>
            ) : (
              <ol className="m-0 p-0 list-none divide-y divide-[var(--border)]">
                {topProducts.map((product) => (
                  <li key={product.productId} className="flex items-center gap-3 py-3">
                    {product.image ? (
                      // Backend product images are hosted remotely; next/image has no remote pattern configured.
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={productImageUrl(product.image, 'thumbnail')} alt="" className="h-10 w-10 flex-none rounded-[8px] border border-[var(--border)] object-cover" loading="lazy" />
                    ) : (
                      <span className="grid h-10 w-10 flex-none place-items-center rounded-[8px] border border-[var(--palette-border)] bg-[var(--soft)] text-sm font-extrabold text-[var(--hover)]" aria-hidden="true">
                        {product.title.trim().slice(0, 1) || '؟'}
                      </span>
                    )}
                    <span className="min-w-0 flex-1">
                      <strong className="block truncate text-[13px] font-extrabold text-[var(--ink)]">{product.title}</strong>
                      <small className="block text-[11px] text-[var(--muted)]">
                        بيع <bdi className="tabular-nums font-bold">{product.quantitySold}</bdi>
                      </small>
                    </span>
                    <bdi className="whitespace-nowrap text-[13px] font-extrabold tabular-nums text-[var(--ink)]">
                      {formatCurrency(product.sales)}
                    </bdi>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>

        <div className="contents lg:flex lg:flex-col lg:gap-5">
          <section className={`order-2 lg:order-none ${panelClass} p-4 sm:p-5`} aria-labelledby="merchant-home-sales-title">
            <header className="flex items-center justify-between gap-3">
              <h2 id="merchant-home-sales-title" className="flex items-center gap-2 text-[15px] font-extrabold text-[var(--ink)] m-0">
                <BarChart3 className="w-5 h-5 text-[var(--primary)]" aria-hidden="true" />
                المبيعات
              </h2>
              <span className="text-[12px] font-bold text-[var(--muted)]">{periodLabel}</span>
            </header>

            <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <bdi className="text-[28px] leading-8 font-extrabold tabular-nums text-[var(--ink)] sm:text-[32px] sm:leading-9">
                {formatCurrency(sales?.totalSales ?? 0)}
              </bdi>
              <span className={`inline-flex items-center gap-1 text-[13px] font-extrabold tabular-nums ${
                growth === null ? 'text-[var(--muted)]' : growth < 0 ? 'text-[var(--rose)]' : 'text-[var(--success)]'
              }`}>
                {growth !== null && (growth < 0
                  ? <TrendingDown className="w-4 h-4" aria-hidden="true" />
                  : <TrendingUp className="w-4 h-4" aria-hidden="true" />)}
                {growth === null ? 'لا مقارنة سابقة' : formatSalesGrowth(growth)}
              </span>
            </div>

            <MerchantSalesChart sales={sales} />

            <dl className="mt-2 grid grid-cols-2 divide-x divide-x-reverse border-t border-[var(--border)] m-0">
              <div className="pt-4 pe-3 sm:pe-4">
                <dt className="flex items-center gap-1.5 text-[11px] font-bold text-[var(--muted)] sm:text-[12px]">
                  <span className="grid h-5 w-5 place-items-center rounded-full bg-[var(--palette-success-soft)] text-[var(--success)]" aria-hidden="true">
                    <Check className="w-3.5 h-3.5" strokeWidth={2.5} />
                  </span>
                  طلبات مكتملة
                </dt>
                <dd className="mt-1.5 mb-0 text-[20px] leading-6 font-extrabold tabular-nums text-[var(--ink)]">
                  <bdi>{sales?.completedOrders ?? 0}</bdi>
                </dd>
              </div>
              <div className="pt-4 ps-3 sm:ps-4">
                <dt className="flex items-center gap-1.5 text-[11px] font-bold text-[var(--muted)] sm:text-[12px]">
                  <span className="grid h-5 w-5 place-items-center rounded-full bg-[var(--brand-surface-alt)] text-[var(--primary)]" aria-hidden="true">
                    <Tag className="w-3 h-3" strokeWidth={2.5} />
                  </span>
                  متوسط الطلب
                </dt>
                <dd className="mt-1.5 mb-0 text-[20px] leading-6 font-extrabold tabular-nums text-[var(--ink)]">
                  <bdi>{formatCurrency(sales?.averageOrderValue ?? 0)}</bdi>
                </dd>
              </div>
            </dl>
          </section>

          {hasStockAlert && (
            <section
              aria-label="تنبيه مخزون"
              className="order-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-2 rounded-[12px] border border-[var(--brand-warning-border)] bg-[var(--brand-warning-soft)] px-4 py-3 text-center text-[13px] font-bold text-[var(--ink)] lg:order-none"
            >
              <AlertCircle className="w-4 h-4 flex-none text-[var(--brand-warning)]" aria-hidden="true" />
              <span className="font-extrabold">تنبيه مخزون:</span>
              {fullyOutOfStockCount > 0 && (
                <Link href="/merchant/products?stock=alert-out" className="inline-flex min-h-[36px] items-center gap-1.5 rounded no-underline text-[var(--ink)] transition-opacity hover:opacity-70 active:opacity-60 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-[var(--primary)]">
                  منتجات نافدة
                  <bdi className="tabular-nums font-extrabold text-[var(--rose)]">{fullyOutOfStockCount}</bdi>
                </Link>
              )}
              {outOfStockVariantsCount > 0 && (
                <Link href="/merchant/products?stock=alert-variants" className="inline-flex min-h-[36px] items-center gap-1.5 rounded no-underline text-[var(--ink)] transition-opacity hover:opacity-70 active:opacity-60 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-[var(--primary)]">
                  توليفات نافدة
                  <bdi className="tabular-nums font-extrabold text-[var(--rose)]">{outOfStockVariantsCount}</bdi>
                </Link>
              )}
            </section>
          )}

          <section className="order-5 overflow-hidden rounded-[16px] border border-[var(--palette-border)] bg-[var(--soft)] lg:order-none" aria-labelledby="merchant-home-wallet-title">
            <Link
              href="/merchant/wallet"
              className="block px-4 py-4 text-[var(--ink)] no-underline transition-colors hover:bg-[var(--palette-hover-soft)] active:bg-[var(--palette-hover-soft)] motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-[var(--primary)] sm:px-5 sm:py-5"
            >
              <div className="flex items-center justify-between gap-3">
                <h2 id="merchant-home-wallet-title" className="flex items-center gap-2 text-[15px] font-extrabold text-[var(--ink)] m-0">
                  <span className="grid h-8 w-8 place-items-center rounded-full bg-[var(--surface)] text-[var(--primary)]" aria-hidden="true">
                    <Wallet className="h-[18px] w-[18px]" strokeWidth={2} />
                  </span>
                  المحفظة
                </h2>
                <ChevronLeft className="w-5 h-5 flex-none text-[var(--muted)]" aria-hidden="true" />
              </div>
              <p className="mt-3 mb-0 text-[15px] leading-6 text-[var(--ink)]">
                متاح{' '}
                <bdi className="whitespace-nowrap font-extrabold tabular-nums">
                  {formatCurrency(financial.availableBalance)}
                </bdi>
                <span className="text-[var(--muted)]"> · معلّق </span>
                <bdi className="whitespace-nowrap font-extrabold tabular-nums">
                  {formatCurrency(financial.pendingBalance)}
                </bdi>
              </p>
            </Link>
          </section>
        </div>
      </div>
    </section>
  );
}

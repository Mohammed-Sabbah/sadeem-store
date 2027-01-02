'use client';

import { OrderTimingBadge } from '@/features/orders/components/OrderTimingBadge';
import React from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Banknote,
  ClipboardList,
  Clock,
  Layers,
  Truck,
  Wallet,
} from 'lucide-react';
import type {
  AdminDeliveryTask,
  AdminOverviewAuditLog,
  AdminOverviewFailedTask,
  AdminOverviewMetrics,
  AdminOverviewPendingOrder,
  AdminOverviewPendingTask,
  AdminWalletTransactionItem,
} from '../types/admin.types';

const LEG_TYPE_LABELS: Record<AdminDeliveryTask['type'], { label: string; cls: string }> = {
  LOCAL_DELIVERY: {
    label: 'توصيل محلي',
    cls: 'bg-brand-primary-soft text-brand-primary',
  },
  COLLECTING: {
    label: 'تجميع للمركز',
    cls: 'bg-amber-50 text-amber-800',
  },
  HUB_TRANSFER: {
    label: 'نقل بين المراكز',
    cls: 'bg-sky-50 text-sky-800',
  },
  FINAL_DELIVERY: {
    label: 'توصيل نهائي',
    cls: 'bg-brand-trust-soft text-brand-trust',
  },
  RESTAURANT_DIRECT: {
    label: 'توصيل مطعم',
    cls: 'bg-orange-50 text-orange-800',
  },
};

const PROVIDER_LABELS: Record<string, string> = {
  palestine: 'بنك فلسطين',
  jawwalpay: 'جوال باي',
  palpay: 'بال باي',
};

const FAILURE_REASON_LABELS: Record<string, string> = {
  customer_no_answer: 'الزبون لا يرد',
  wrong_address: 'عنوان غير دقيق',
  customer_refused: 'الزبون رفض الاستلام',
  other: 'سبب آخر',
};

function formatMoney(val: number): string {
  return Number(val || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });
}

function formatWaitingDuration(minutes?: number): string {
  if (!minutes || minutes < 1) return 'الآن';
  if (minutes < 60) return `منذ ${minutes} د`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `منذ ${hours} س`;
  const days = Math.floor(hours / 24);
  return `منذ ${days} ي`;
}

function formatRelativeTime(isoDate: string): string {
  const ts = new Date(isoDate).getTime();
  if (Number.isNaN(ts)) return '';
  const diffMin = Math.max(0, Math.floor((Date.now() - ts) / 60_000));
  if (diffMin < 1) return 'الآن';
  if (diffMin < 60) return `منذ ${diffMin} د`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `منذ ${diffHr} س`;
  return new Date(isoDate).toLocaleDateString('ar-EG', { month: 'short', day: 'numeric' });
}

interface AdminDispatchQueueCardProps {
  metrics: AdminOverviewMetrics;
  failedTasks: AdminOverviewFailedTask[];
  pendingAssignTasks: AdminOverviewPendingTask[];
  readyOrders: AdminOverviewPendingOrder[];
}

export const AdminDispatchQueueCard: React.FC<AdminDispatchQueueCardProps> = ({
  metrics,
  failedTasks,
  pendingAssignTasks,
  readyOrders,
}) => {
  const totalAttention =
    failedTasks.length + pendingAssignTasks.length + readyOrders.length;

  return (
    <section className="rounded-2xl bg-brand-card border border-brand-border/75 shadow-[0_1px_3px_rgba(23,23,42,0.03)] overflow-hidden flex flex-col h-full font-almarai text-right">
      <div className="px-5 sm:px-6 py-4 border-b border-brand-border/60 flex items-center justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-brand-primary-soft text-brand-primary flex items-center justify-center shrink-0">
            <Truck className="w-4 h-4" strokeWidth={2} />
          </div>
          <div className="min-w-0">
            <h3 className="text-[15px] font-bold text-brand-dark m-0 truncate">
              طابور التوصيل والتكليف
            </h3>
            <p className="text-xs text-brand-muted m-0 mt-0.5 truncate tabular-nums">
              {metrics.readyForDispatchCount} طلب جاهز · {metrics.pendingAssignDeliveries} بانتظار السائق · {metrics.inProgressDeliveries} جارية · {metrics.completedDeliveriesToday} منجزة اليوم
            </p>
          </div>
        </div>
        <Link
          href="/admin/delivery"
          className="text-xs font-bold text-brand-primary hover:underline no-underline shrink-0"
        >
          لوحة التوصيل &larr;
        </Link>
      </div>

      {/* Live Fleet & SLA Telemetry Bar */}
      <div className="px-5 sm:px-6 py-2.5 bg-brand-bg/55 border-b border-brand-border/50 flex flex-wrap items-center justify-between gap-2 text-[11px] tabular-nums">
        <span className="text-brand-muted">
          الأسطول: <strong className="text-brand-dark">{metrics.activeDrivers}/{metrics.totalDrivers} مندوب نشط</strong> · مُسندة: <strong className="text-brand-dark">{metrics.assignedDeliveries}</strong>
        </span>
        {(metrics.failedDeliveries > 0 || metrics.delayedDeliveries > 0 || metrics.unstartedDeliveries > 0) ? (
          <span className="font-bold text-rose-700">
            تنبيهات: {metrics.failedDeliveries} متعثرة · {metrics.delayedDeliveries} متأخرة · {metrics.unstartedDeliveries} لم تبدأ
          </span>
        ) : (
          <span className="font-bold text-brand-trust">مسار التوصيل مستقر بدون تأخير</span>
        )}
      </div>

      {totalAttention === 0 ? (
        <div className="py-12 px-5 text-center text-xs font-medium text-brand-muted flex-1 flex items-center justify-center">
          لا توجد مهام متعثرة أو طلبات جاهزة بانتظار التكليف حالياً.
        </div>
      ) : (
        <ul className="m-0 p-0 list-none divide-y divide-brand-border/50 flex-1">
          {/* 1. Failed delivery tasks needing retry */}
          {failedTasks.slice(0, 2).map((task) => {
            const typeMeta = LEG_TYPE_LABELS[task.type] || {
              label: task.type,
              cls: 'bg-brand-bg text-brand-dark',
            };
            const reasonText =
              (task.failureReason && FAILURE_REASON_LABELS[task.failureReason]) ||
              task.failureReason ||
              'تعذر التسليم';

            return (
              <li
                key={`failed-${task._id}`}
                className="px-5 sm:px-6 py-3.5 flex items-center justify-between gap-3 text-xs bg-rose-50/40 hover:bg-rose-50/70 transition-colors"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-100 text-rose-700 text-[10px] font-extrabold">
                      <AlertTriangle className="w-3 h-3" />
                      مهمة متعثرة
                    </span>
                    <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${typeMeta.cls}`}>
                      {typeMeta.label}
                    </span>
                    <span className="font-bold text-brand-dark">
                      {task.itemsCount} طلب
                    </span>
                  </div>
                  <span className="text-[11px] text-rose-700/90 block truncate">
                    المندوب: {task.driver?.name || 'غير محدد'} · {reasonText} ·{' '}
                    {formatRelativeTime(task.failedAt)}
                  </span>
                </div>

                <Link
                  href="/admin/delivery"
                  className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-[11px] font-bold no-underline hover:bg-rose-700 transition-colors shrink-0"
                >
                  معالجة
                </Link>
              </li>
            );
          })}

          {/* 2. Pending unassigned tasks (e.g. ready restaurant orders) */}
          {pendingAssignTasks.slice(0, 2).map((task) => {
            const typeMeta = LEG_TYPE_LABELS[task.type] || {
              label: task.type,
              cls: 'bg-brand-bg text-brand-dark',
            };
            return (
              <li
                key={`pending-task-${task._id}`}
                className="px-5 sm:px-6 py-3.5 flex items-center justify-between gap-3 text-xs hover:bg-brand-bg/50 transition-colors"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200/70 text-[10px] font-extrabold">
                      بانتظار سائق
                    </span>
                    <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${typeMeta.cls}`}>
                      {typeMeta.label}
                    </span>
                    <span className="font-bold text-brand-dark">
                      {task.itemsCount} طلب
                    </span>
                  </div>
                  <span className="text-[11px] text-brand-muted block truncate">
                    {task.originRegion} &larr; {task.destinationRegion} ·{' '}
                    {formatRelativeTime(task.createdAt)}
                  </span>
                </div>

                <Link
                  href="/admin/delivery"
                  className="px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold no-underline hover:bg-amber-100 transition-colors shrink-0"
                >
                  تعيين سائق
                </Link>
              </li>
            );
          })}

          {/* 3. Ready orders awaiting task creation */}
          {readyOrders.slice(0, 4).map((ord) => {
            const typeMeta = ord.legType ? LEG_TYPE_LABELS[ord.legType] : null;
            return (
              <li
                key={ord._id}
                className="px-5 sm:px-6 py-3.5 flex items-center justify-between gap-3 text-xs hover:bg-brand-bg/50 transition-colors"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono font-bold text-brand-dark" dir="ltr">
                      {ord.orderNumber || `#${ord._id.slice(-5).toUpperCase()}`}
                    </span>
                    <span className="font-bold text-brand-dark truncate">
                      {ord.storeId?.name || 'متجر'}
                    </span>
                    <OrderTimingBadge timing={ord} />
                    {typeMeta && (
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${typeMeta.cls}`}>
                        {typeMeta.label}
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-brand-muted block truncate">
                    {ord.userId?.name || 'عميل'}
                    {ord.destinationCityName ? ` · ${ord.destinationCityName}` : ''} ·{' '}
                    <span className="inline-flex items-center gap-0.5">
                      <Clock className="w-3 h-3 inline" /> {formatWaitingDuration(ord.waitingMinutes)}
                    </span>
                  </span>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-extrabold text-brand-dark tabular-nums">
                    {formatMoney(ord.subtotal)} ₪
                  </span>
                  <Link
                    href="/admin/delivery"
                    className="px-3 py-1.5 rounded-lg bg-brand-primary-soft text-brand-primary text-[11px] font-bold no-underline hover:bg-brand-primary hover:text-white transition-colors"
                  >
                    تكليف
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};

interface AdminWalletQueueCardProps {
  metrics: AdminOverviewMetrics;
  pendingWalletItems: AdminWalletTransactionItem[];
}

export const AdminWalletQueueCard: React.FC<AdminWalletQueueCardProps> = ({
  metrics,
  pendingWalletItems,
}) => {
  return (
    <section className="rounded-2xl bg-brand-card border border-brand-border/75 shadow-[0_1px_3px_rgba(23,23,42,0.03)] overflow-hidden flex flex-col h-full font-almarai text-right">
      <div className="px-5 sm:px-6 py-4 border-b border-brand-border/60 flex items-center justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
            <Wallet className="w-4 h-4" strokeWidth={2} />
          </div>
          <div className="min-w-0">
            <h3 className="text-[15px] font-bold text-brand-dark m-0 truncate">
              طلبات المحفظة المعلقة
            </h3>
            <p className="text-xs text-brand-muted m-0 mt-0.5 truncate tabular-nums">
              {metrics.pendingDepositsCount} إيداع ({formatMoney(metrics.pendingDepositsAmount)} ₪) ·{' '}
              {metrics.pendingWithdrawalsCount} سحب ({formatMoney(metrics.pendingWithdrawalsAmount)} ₪)
            </p>
          </div>
        </div>
        <Link
          href="/admin/wallet"
          className="text-xs font-bold text-brand-primary hover:underline no-underline shrink-0"
        >
          فتح المحفظة &larr;
        </Link>
      </div>

      {pendingWalletItems.length === 0 ? (
        <div className="py-12 px-5 text-center text-xs font-medium text-brand-muted flex-1 flex items-center justify-center">
          جميع طلبات الشحن والسحب مدققة حالياً.
        </div>
      ) : (
        <ul className="m-0 p-0 list-none divide-y divide-brand-border/50 flex-1">
          {pendingWalletItems.slice(0, 6).map((tx) => {
            const isDeposit = tx.type === 'deposit';
            const providerKey = isDeposit
              ? (tx as AdminWalletTransactionItem & { transferProvider?: string }).transferProvider
              : tx.payoutDetails?.transferProvider;
            const providerLabel = providerKey ? PROVIDER_LABELS[providerKey] || providerKey : null;

            return (
              <li
                key={tx._id}
                className="px-5 sm:px-6 py-3.5 flex items-center justify-between gap-3 text-xs hover:bg-brand-bg/50 transition-colors"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                        isDeposit
                          ? 'bg-brand-trust-soft text-brand-trust'
                          : 'bg-amber-50 text-amber-800 border border-amber-200/70'
                      }`}
                    >
                      {isDeposit ? 'شحن رصيد' : 'طلب سحب'}
                    </span>
                    <span className="font-bold text-brand-dark truncate">
                      {tx.userId?.name || 'مستخدم'}
                    </span>
                    {providerLabel && (
                      <span className="text-[10px] font-medium text-brand-muted bg-brand-bg px-1.5 py-0.5 rounded">
                        {providerLabel}
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-brand-muted block truncate">
                    {tx.userId?.phoneNumber ? (
                      <span dir="ltr" className="font-mono ml-1.5">
                        {tx.userId.phoneNumber}
                      </span>
                    ) : null}
                    · {formatRelativeTime(tx.createdAt)}
                  </span>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-extrabold text-brand-dark tabular-nums">
                    {formatMoney(tx.amount)} ₪
                  </span>
                  <Link
                    href="/admin/wallet"
                    className="px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200/80 text-amber-800 text-[11px] font-bold no-underline hover:bg-amber-100 transition-colors"
                  >
                    تدقيق
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};

interface AdminFinancialCatalogCardProps {
  metrics: AdminOverviewMetrics;
}

export const AdminFinancialCatalogCard: React.FC<AdminFinancialCatalogCardProps> = ({
  metrics,
}) => {
  const rows = [
    {
      label: 'المنتجات والمخزون',
      value: `${metrics.totalProducts} منتج`,
      sub: `${metrics.pendingProducts} بانتظار المراجعة · ${metrics.outOfStockProducts} نافد · ${metrics.rejectedProducts} مرفوض`,
      tone: 'text-brand-dark',
      href: '/admin/products',
    },
    {
      label: 'التصنيفات المعتمدة',
      value: `${metrics.activeCategories} / ${metrics.totalCategories}`,
      sub: 'تصنيف نشط في المتجر العام',
      tone: 'text-brand-primary',
      href: '/admin/categories',
    },
    {
      label: 'حالة المتاجر المسجلة',
      value: `${metrics.activeStores} / ${metrics.totalStores}`,
      sub: `${metrics.pendingStores} طلب جديد · ${metrics.inactiveStores} متوقف · ${metrics.rejectedStores} مرفوض`,
      tone: 'text-brand-trust',
      href: '/admin/stores',
    },
    {
      label: 'حسابات الزبائن',
      value: `${metrics.activeCustomers} / ${metrics.totalCustomers}`,
      sub: 'زبون نشط على المنصة',
      tone: 'text-brand-dark',
      href: '/admin/customers',
    },
    {
      label: 'عمولة الطلبات الجارية (لم تُحسم بعد)',
      value: `${formatMoney(metrics.pendingPlatformCommission)} ₪`,
      sub: `من طلبات قيد التنفيذ بقيمة ${formatMoney(metrics.activeSalesRevenue)} ₪`,
      tone: 'text-amber-700',
      href: '/admin/orders',
    },
  ];

  return (
    <section className="rounded-2xl bg-white border border-brand-border/80 p-5 sm:p-6 shadow-[0_1px_3px_rgba(23,23,42,0.03)] space-y-4 font-almarai text-right h-full flex flex-col justify-between">
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-brand-border/60">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-brand-primary-soft text-brand-primary flex items-center justify-center shrink-0">
            <Banknote className="w-4 h-4" strokeWidth={2} />
          </div>
          <div>
            <h3 className="text-[15px] font-extrabold text-brand-dark m-0">
              الكتالوج والمجتمع والعمولات المعلقة
            </h3>
            <p className="text-xs text-brand-muted m-0 mt-0.5">
              ملخص حالة المنتجات والمتاجر والزبائن والعمولات قيد التحصيل
            </p>
          </div>
        </div>
        <Link
          href="/admin/settings"
          className="text-xs font-bold text-brand-primary hover:underline no-underline shrink-0 inline-flex items-center gap-1"
        >
          <Layers className="w-3.5 h-3.5" />
          الإعدادات
        </Link>
      </div>

      <div className="divide-y divide-brand-border/45">
        {rows.map((row) => (
          <Link
            key={row.label}
            href={row.href}
            className="py-3 flex flex-wrap items-center justify-between gap-2 no-underline hover:bg-brand-bg/40 -mx-2 px-2 rounded-lg transition-colors"
          >
            <div className="space-y-0.5 min-w-0">
              <span className="text-xs font-bold text-brand-dark block">{row.label}</span>
              <span className="text-[11px] text-brand-muted block tabular-nums">{row.sub}</span>
            </div>
            <span className={`text-sm font-extrabold tabular-nums shrink-0 ${row.tone}`}>
              {row.value}
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
};

interface AdminRecentAuditCardProps {
  logs: AdminOverviewAuditLog[];
}

export const AdminRecentAuditCard: React.FC<AdminRecentAuditCardProps> = ({ logs }) => {
  return (
    <section className="rounded-2xl bg-brand-card border border-brand-border/75 shadow-[0_1px_3px_rgba(23,23,42,0.03)] overflow-hidden flex flex-col h-full font-almarai text-right">
      <div className="px-5 sm:px-6 py-4 border-b border-brand-border/60 flex items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-brand-bg border border-brand-border/70 text-brand-dark flex items-center justify-center shrink-0">
            <ClipboardList className="w-4 h-4 text-brand-muted" strokeWidth={2} />
          </div>
          <div>
            <h3 className="text-[15px] font-bold text-brand-dark m-0">
              آخر إجراءات الإدارة
            </h3>
            <p className="text-xs text-brand-muted m-0 mt-0.5">
              سجل الرقابة المباشر لأحدث العمليات الإدارية
            </p>
          </div>
        </div>
        <Link
          href="/admin/audit-logs"
          className="text-xs font-bold text-brand-primary hover:underline no-underline shrink-0"
        >
          سجل الرقابة &larr;
        </Link>
      </div>

      {logs.length === 0 ? (
        <div className="py-10 px-5 text-center text-xs font-medium text-brand-muted flex-1 flex items-center justify-center">
          لا توجد عمليات إدارية مسجلة حتى الآن.
        </div>
      ) : (
        <ul className="m-0 p-0 list-none grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:gap-px bg-brand-border/50 flex-1">
          {logs.slice(0, 6).map((log) => (
            <li
              key={log._id}
              className="px-5 sm:px-6 py-3.5 bg-brand-card flex items-center justify-between gap-3 text-xs hover:bg-brand-bg/50 transition-colors"
            >
              <div className="min-w-0 space-y-0.5">
                <span className="font-bold text-brand-dark block truncate">{log.summary}</span>
                <span className="text-[11px] text-brand-muted block truncate">
                  بواسطة: {log.actorId?.name || 'مسؤول'} · {log.targetModel}
                </span>
              </div>
              <span className="text-[11px] text-brand-muted shrink-0 tabular-nums">
                {formatRelativeTime(log.createdAt)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

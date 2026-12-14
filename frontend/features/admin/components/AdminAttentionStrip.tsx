'use client';

import React from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Package,
  Store,
  Truck,
  Wallet,
} from 'lucide-react';
import type { AdminOverviewMetrics } from '../types/admin.types';

interface AdminAttentionStripProps {
  metrics: AdminOverviewMetrics;
  isLoading?: boolean;
}

export const AdminAttentionStrip: React.FC<AdminAttentionStripProps> = ({
  metrics,
  isLoading = false,
}) => {
  if (isLoading) {
    return (
      <div className="h-12 rounded-2xl bg-brand-card border border-brand-border/75 animate-pulse" />
    );
  }

  const dispatchCount =
    (metrics.readyForDispatchCount || 0) + (metrics.pendingAssignDeliveries || 0);
  const slaAlertCount = (metrics.delayedDeliveries || 0) + (metrics.unstartedDeliveries || 0);

  const alerts: Array<{
    id: string;
    label: string;
    count: number;
    href: string;
    tone: 'danger' | 'warning' | 'primary';
    icon: React.ReactNode;
  }> = [];

  if (metrics.failedDeliveries > 0) {
    alerts.push({
      id: 'failed-tasks',
      label: 'مهام توصيل متعثرة',
      count: metrics.failedDeliveries,
      href: '/admin/delivery',
      tone: 'danger',
      icon: <AlertTriangle className="w-3.5 h-3.5" />,
    });
  }

  if (slaAlertCount > 0) {
    alerts.push({
      id: 'sla-tasks',
      label: 'مهام متأخرة أو لم تبدأ',
      count: slaAlertCount,
      href: '/admin/delivery',
      tone: 'warning',
      icon: <Clock className="w-3.5 h-3.5" />,
    });
  }

  if (dispatchCount > 0) {
    alerts.push({
      id: 'ready-dispatch',
      label: 'بانتظار التكليف بالتوصيل',
      count: dispatchCount,
      href: '/admin/delivery',
      tone: 'primary',
      icon: <Truck className="w-3.5 h-3.5" />,
    });
  }

  if (metrics.pendingWalletRequestsCount > 0) {
    alerts.push({
      id: 'pending-wallet',
      label: 'طلبات محفظة معلقة',
      count: metrics.pendingWalletRequestsCount,
      href: '/admin/wallet',
      tone: 'warning',
      icon: <Wallet className="w-3.5 h-3.5" />,
    });
  }

  if (metrics.pendingStores > 0) {
    alerts.push({
      id: 'pending-stores',
      label: 'طلبات انضمام متاجر',
      count: metrics.pendingStores,
      href: '#pending-stores',
      tone: 'primary',
      icon: <Store className="w-3.5 h-3.5" />,
    });
  }

  if (metrics.pendingProducts > 0) {
    alerts.push({
      id: 'pending-products',
      label: 'منتجات بانتظار المراجعة',
      count: metrics.pendingProducts,
      href: '/admin/products',
      tone: 'warning',
      icon: <Package className="w-3.5 h-3.5" />,
    });
  }

  if (alerts.length === 0) {
    return (
      <div className="rounded-2xl bg-brand-trust-soft/60 border border-brand-trust-border/80 px-4 py-3 flex items-center gap-2.5 text-xs font-bold text-brand-trust font-almarai">
        <CheckCircle2 className="w-4 h-4 shrink-0" />
        <span>جميع الطوابير التشغيلية محدثة — لا توجد مهام متعثرة أو طلبات معلقة تتطلب تدخلاً فورياً.</span>
      </div>
    );
  }

  const toneClasses = {
    danger: 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100/80',
    warning: 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100/80',
    primary: 'bg-brand-primary-soft text-brand-primary border-brand-primary-border hover:bg-brand-primary hover:text-white',
  };

  return (
    <div className="rounded-2xl bg-brand-card border border-brand-border/75 px-4 py-3 shadow-[0_1px_3px_rgba(23,23,42,0.03)] flex flex-wrap items-center gap-2.5 font-almarai">
      <span className="text-xs font-extrabold text-brand-dark ml-1">
        يحتاج متابعة الآن:
      </span>
      {alerts.map((alert) => (
        <Link
          key={alert.id}
          href={alert.href}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold no-underline transition-colors ${toneClasses[alert.tone]}`}
        >
          {alert.icon}
          <span>{alert.label}</span>
          <span className="px-1.5 py-0.5 rounded-md bg-white/80 text-[11px] font-extrabold tabular-nums text-brand-dark">
            {alert.count}
          </span>
        </Link>
      ))}
    </div>
  );
};

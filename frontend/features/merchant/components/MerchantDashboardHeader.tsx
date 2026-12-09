'use client';

import React from 'react';
import Link from 'next/link';
import { Package, Plus, Power } from 'lucide-react';
import type { StoreProfile } from '../types/merchant.types';

interface MerchantDashboardHeaderProps {
  store: StoreProfile;
  onOpenAddModal: () => void;
  onToggleStoreStatus?: () => void;
}

export default function MerchantDashboardHeader({
  store,
  onOpenAddModal,
  onToggleStoreStatus,
}: MerchantDashboardHeaderProps) {
  const isOpen = store.status === 'active';

  return (
    <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 pt-1 font-almarai text-right select-none">
      <div className="space-y-1">
        <div className="flex items-center flex-wrap gap-2.5">
          <h1 className="text-xl sm:text-2xl font-extrabold text-brand-dark tracking-tight m-0">
            متجر {store.name}
          </h1>
          <span
            className={`inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
              isOpen
                ? 'bg-brand-trust-soft text-brand-trust border-brand-trust/20'
                : 'bg-amber-50 text-amber-800 border-amber-200/80'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                isOpen ? 'bg-brand-trust' : 'bg-amber-500'
              }`}
            />
            <span>{isOpen ? 'يستقبل الطلبات' : 'مغلق مؤقتاً'}</span>
          </span>
        </div>
        <p className="text-xs sm:text-sm text-brand-muted m-0">
          متابعة المبيعات والطلبيات الجديدة والمستحقات المالية وإدارة المنتجات.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
        {onToggleStoreStatus && (
          <button
            type="button"
            onClick={onToggleStoreStatus}
            className="h-9.5 px-3.5 rounded-xl border border-brand-border/80 bg-white hover:bg-brand-bg text-xs font-bold text-brand-dark transition-colors cursor-pointer inline-flex items-center gap-1.5"
          >
            <Power className="w-3.5 h-3.5 text-brand-muted" />
            <span>{isOpen ? 'إغلاق مؤقت' : 'فتح المتجر'}</span>
          </button>
        )}

        <Link
          href="/merchant/orders"
          className="inline-flex items-center justify-center gap-1.5 h-9.5 px-3.5 rounded-xl border border-brand-border/80 bg-white hover:bg-brand-bg text-xs font-bold text-brand-dark transition-colors no-underline"
        >
          <Package className="w-3.5 h-3.5 text-brand-muted" />
          <span>الطلبيات</span>
        </Link>

        <button
          type="button"
          onClick={onOpenAddModal}
          className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 h-9.5 px-4 rounded-xl bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-bold transition-colors shadow-2xs cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>إضافة منتج</span>
        </button>
      </div>
    </div>
  );
}

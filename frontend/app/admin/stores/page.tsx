'use client';

import React, { useState, useMemo } from 'react';
import {
  useAdminOverviewQuery,
  useAdminStoresPageQuery,
  useAdminStoreMutations,
} from '@/features/admin/queries/useAdminQueries';
import { AdminPaginationBar } from '@/features/admin/components/AdminPaginationBar';
import {
  type AdminStoreTab,
  type AdminStoreTypeFilter,
  computeAdminStoreMetrics,
} from '@/features/admin/utils/storeFilters';
import { AdminStoreFilterBar } from '@/features/admin/components/AdminStoreFilterBar';
import { AdminStoreTable } from '@/features/admin/components/AdminStoreTable';
import { AdminStoreDetailsModal } from '@/features/admin/components/AdminStoreDetailsModal';
import type { AdminStoreItem } from '@/features/admin/types/admin.types';
import { BrandLoader } from '@/components/ui/BrandLoader';

export default function AdminStoresPage() {
  const [page, setPage] = useState(1);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<AdminStoreTab>('approved');
  const [selectedCity, setSelectedCity] = useState('all');
  const [selectedStoreType, setSelectedStoreType] = useState<AdminStoreTypeFilter>('all');
  const [selectedStore, setSelectedStore] = useState<AdminStoreItem | null>(null);

  const { metrics: overviewMetrics } = useAdminOverviewQuery();
  const { data: storesPage, isLoading, isError, error, refetch } = useAdminStoresPageQuery({
    page,
    limit: 50,
    search: searchQuery.trim() || undefined,
    approveStatus: activeTab !== 'all' ? activeTab : undefined,
    city: selectedCity !== 'all' ? selectedCity : undefined,
    storeType: selectedStoreType !== 'all' ? selectedStoreType : undefined,
  });
  const stores = useMemo(() => storesPage?.data || [], [storesPage?.data]);
  const liveSelectedStore = useMemo(
    () => (selectedStore ? stores.find((s) => s._id === selectedStore._id) || selectedStore : null),
    [stores, selectedStore]
  );
  const counts = storesPage?.counts;
  const pagination = storesPage?.pagination || { page: 1, limit: 50, total: stores.length, totalPages: 1 };
  const {
    approveStore,
    rejectStore,
    toggleStoreStatus,
    isApproving,
    isRejecting,
    isToggling,
  } = useAdminStoreMutations();

  const metrics = useMemo(() => {
    const pageMetrics = computeAdminStoreMetrics(stores);
    return counts ? { ...pageMetrics, ...counts } : pageMetrics;
  }, [stores, counts]);

  const isBusy = isApproving || isRejecting || isToggling;

  return (
    <div className="space-y-6 font-almarai text-right">
      {/* 1. Header Mission & Context */}
      <div className="bg-brand-card rounded-2xl border border-brand-border p-6 sm:p-7 shadow-2xs space-y-2">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-lg sm:text-xl font-black text-brand-dark tracking-tight">
              إدارة المتاجر
            </h2>
            <p className="text-xs text-brand-muted max-w-xl leading-relaxed">
              مراجعة طلبات المتاجر الجديدة، اعتمادها، متابعة أرباحها، أو إيقافها مؤقتاً.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-brand-muted">
              إجمالي المتاجر المسجلة: <strong className="text-brand-dark">{metrics.total}</strong>
            </span>
          </div>
        </div>
      </div>

      {/* 1b. Store Payables & Earnings Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-brand-card rounded-2xl border border-brand-border p-4 space-y-1 shadow-2xs">
          <span className="text-xs font-bold text-brand-muted block">مجموع مستحقات المتاجر (المسلّمة)</span>
          <strong className="text-xl font-black text-brand-dark tabular-nums block">
            {overviewMetrics.totalDeliveredStoreNetEarnings.toLocaleString('en-US', {
              maximumFractionDigits: 2,
            })}{' '}
            ₪
          </strong>
          <span className="text-[11px] text-brand-muted">صافي أرباح المتاجر بعد العمولة</span>
        </div>

        <div className="bg-brand-card rounded-2xl border border-brand-border p-4 space-y-1 shadow-2xs">
          <span className="text-xs font-bold text-brand-muted block">جاهز للصرف الآن</span>
          <strong className="text-xl font-black text-brand-trust tabular-nums block">
            {overviewMetrics.totalPayableBalance.toLocaleString('en-US', {
              maximumFractionDigits: 2,
            })}{' '}
            ₪
          </strong>
          <span className="text-[11px] text-brand-muted">الأرصدة المتاحة بالمتاجر</span>
        </div>

        <div className="bg-brand-card rounded-2xl border border-brand-border p-4 space-y-1 shadow-2xs">
          <span className="text-xs font-bold text-brand-muted block">قيد التحصيل (معلق)</span>
          <strong className="text-xl font-black text-amber-700 tabular-nums block">
            {overviewMetrics.totalPendingStoreBalance.toLocaleString('en-US', {
              maximumFractionDigits: 2,
            })}{' '}
            ₪
          </strong>
          <span className="text-[11px] text-brand-muted">طلبات لم يُستكمل تسليمها بعد</span>
        </div>

        <div className="bg-brand-card rounded-2xl border border-brand-border p-4 space-y-1 shadow-2xs">
          <span className="text-xs font-bold text-brand-muted block">إجمالي المصروف للمتاجر</span>
          <strong className="text-xl font-black text-brand-primary tabular-nums block">
            {overviewMetrics.totalStorePayouts.toLocaleString('en-US', {
              maximumFractionDigits: 2,
            })}{' '}
            ₪
          </strong>
          <span className="text-[11px] text-brand-muted">دفعات الصرف المعتمدة</span>
        </div>
      </div>

      {/* 2. Stores Table Card */}
      <div className="bg-brand-card rounded-2xl border border-brand-border shadow-2xs overflow-hidden">
        <AdminStoreFilterBar
          searchQuery={searchQuery}
          onSearchChange={(q) => {
            setSearchQuery(q);
            setPage(1);
          }}
          activeTab={activeTab}
          onTabChange={(tab) => {
            setActiveTab(tab);
            setPage(1);
          }}
          selectedCity={selectedCity}
          onCityChange={(city) => {
            setSelectedCity(city);
            setPage(1);
          }}
          selectedStoreType={selectedStoreType}
          onStoreTypeChange={(type) => {
            setSelectedStoreType(type);
            setPage(1);
          }}
          metrics={metrics}
          filteredCount={pagination.total}
        />

        {isError ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-xs font-bold text-rose-700 m-0">
              {error instanceof Error ? error.message : 'تعذر تحميل المتاجر'}
            </p>
            <button
              type="button"
              onClick={() => void refetch()}
              className="h-9 px-4 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer"
            >
              إعادة المحاولة
            </button>
          </div>
        ) : isLoading && !storesPage ? (
          <BrandLoader label="جارٍ تحميل المتاجر..." />
        ) : (
          <AdminStoreTable
            stores={stores}
            onApprove={approveStore}
            onReject={rejectStore}
            onToggleStatus={(id, reason) => toggleStoreStatus({ storeId: id, reason })}
            onViewDetails={(store) => setSelectedStore(store)}
            isBusy={isBusy}
          />
        )}
        <AdminPaginationBar
          page={pagination.page}
          totalPages={pagination.totalPages}
          total={pagination.total}
          onPageChange={setPage}
          isLoading={isLoading}
        />
      </div>

      {/* 3. Detailed Store Modal */}
      <AdminStoreDetailsModal
        store={liveSelectedStore}
        isOpen={Boolean(liveSelectedStore)}
        onClose={() => setSelectedStore(null)}
        onApprove={approveStore}
        onReject={rejectStore}
        isBusy={isBusy}
      />
    </div>
  );
}

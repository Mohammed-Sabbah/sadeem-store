'use client';

import React, { useState, useMemo } from 'react';
import { useAdminStoresPageQuery, useAdminStoreMutations } from '@/features/admin/queries/useAdminQueries';
import { AdminPaginationBar } from '@/features/admin/components/AdminPaginationBar';
import {
  type AdminStoreTab,
  type AdminStoreTypeFilter,
  computeAdminStoreMetrics,
  filterAdminStores,
} from '@/features/admin/utils/storeFilters';
import { AdminStoreFilterBar } from '@/features/admin/components/AdminStoreFilterBar';
import { AdminStoreTable } from '@/features/admin/components/AdminStoreTable';
import { AdminStoreDetailsModal } from '@/features/admin/components/AdminStoreDetailsModal';
import type { AdminStoreItem } from '@/features/admin/types/admin.types';
import { BrandLoader } from '@/components/ui/BrandLoader';

export default function AdminStoresPage() {
  const [page, setPage] = useState(1);
  const { data: storesPage, isLoading } = useAdminStoresPageQuery({ page, limit: 50 });
  const stores = storesPage?.data || [];
  const pagination = storesPage?.pagination || { page: 1, limit: 50, total: stores.length, totalPages: 1 };
  const {
    approveStore,
    rejectStore,
    toggleStoreStatus,
    isApproving,
    isRejecting,
    isToggling,
  } = useAdminStoreMutations();

  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<AdminStoreTab>('approved');
  const [selectedCity, setSelectedCity] = useState('all');
  const [selectedStoreType, setSelectedStoreType] = useState<AdminStoreTypeFilter>('all');
  const [selectedStore, setSelectedStore] = useState<AdminStoreItem | null>(null);

  const metrics = useMemo(() => computeAdminStoreMetrics(stores), [stores]);

  const filteredStores = useMemo(() => {
    return filterAdminStores(stores, {
      query: searchQuery,
      tab: activeTab,
      city: selectedCity,
      storeType: selectedStoreType,
    });
  }, [stores, searchQuery, activeTab, selectedCity, selectedStoreType]);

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

      {/* 2. Stores Table Card */}
      <div className="bg-brand-card rounded-2xl border border-brand-border shadow-2xs overflow-hidden">
        <AdminStoreFilterBar
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          activeTab={activeTab}
          onTabChange={setActiveTab}
          selectedCity={selectedCity}
          onCityChange={setSelectedCity}
          selectedStoreType={selectedStoreType}
          onStoreTypeChange={setSelectedStoreType}
          metrics={metrics}
          filteredCount={filteredStores.length}
        />

        {isLoading ? (
          <BrandLoader label="جارٍ تحميل المتاجر..." />
        ) : (
          <AdminStoreTable
            stores={filteredStores}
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
        store={selectedStore}
        isOpen={Boolean(selectedStore)}
        onClose={() => setSelectedStore(null)}
        onApprove={approveStore}
        onReject={rejectStore}
        onToggleStatus={toggleStoreStatus}
        isBusy={isBusy}
      />
    </div>
  );
}

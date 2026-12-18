'use client';

import React, { useState, useMemo, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  useAdminOverviewQuery,
  useAdminProductsPageQuery,
  useAdminStoresQuery,
  useAdminCategoriesQuery,
  useAdminProductMutations,
} from '@/features/admin/queries/useAdminQueries';
import type { AdminProductItem } from '@/features/admin/types/admin.types';
import { AdminPaginationBar } from '@/features/admin/components/AdminPaginationBar';
import {
  type AdminProductTab,
  computeAdminProductMetrics,
  filterAdminProducts,
} from '@/features/admin/utils/productAdminFilters';
import { AdminProductFilterBar } from '@/features/admin/components/AdminProductFilterBar';
import { AdminProductTable } from '@/features/admin/components/AdminProductTable';
import { AdminProductRejectModal } from '@/features/admin/components/AdminProductRejectModal';

function AdminProductsContent() {
  const searchParams = useSearchParams();
  const initialStoreId = searchParams.get('storeId') || 'all';
  const initialCategoryId = searchParams.get('categoryId') || 'all';

  const [page, setPage] = useState(1);
  const { metrics: overviewMetrics } = useAdminOverviewQuery();
  const { data: productsPage, isLoading: isLoadingProducts } = useAdminProductsPageQuery({ page, limit: 50 });
  const products = productsPage?.data || [];
  const pagination = productsPage?.pagination || { page: 1, limit: 50, total: products.length, totalPages: 1 };
  const { data: stores = [] } = useAdminStoresQuery();
  const { data: categories = [] } = useAdminCategoriesQuery();
  const {
    updateApproval,
    isUpdating,
    deactivateRestaurantProduct,
    isDeactivating,
  } = useAdminProductMutations();

  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<AdminProductTab>('all');
  const [storeOverride, setStoreOverride] = useState<string | null>(null);
  const [categoryOverride, setCategoryOverride] = useState<string | null>(null);
  const [productToReject, setProductToReject] = useState<AdminProductItem | null>(null);

  const selectedStoreId = storeOverride ?? initialStoreId;
  const selectedCategoryId = categoryOverride ?? initialCategoryId;
  const setSelectedStoreId = (value: string) => setStoreOverride(value);
  const setSelectedCategoryId = (value: string) => setCategoryOverride(value);

  const metrics = useMemo(() => computeAdminProductMetrics(products), [products]);

  const filteredProducts = useMemo(() => {
    return filterAdminProducts(products, {
      query: searchQuery,
      tab: activeTab,
      storeId: selectedStoreId,
      categoryId: selectedCategoryId,
    });
  }, [products, searchQuery, activeTab, selectedStoreId, selectedCategoryId]);

  const handleConfirmReject = (reason: string) => {
    if (productToReject) {
      updateApproval(
        {
          productId: productToReject._id,
          approveStatus: 'rejected',
          rejectReason: reason,
        },
        {
          onSettled: () => setProductToReject(null),
        }
      );
    }
  };

  const handleActivateProduct = (productId: string) => {
    updateApproval({
      productId,
      approveStatus: 'approved',
    });
  };

  const handleDeactivateRestaurantProduct = (product: AdminProductItem) => {
    if (!window.confirm(`هل تريد جعل «${product.title || product.name || 'صنف المطعم'}» غير متاح في القائمة؟`)) {
      return;
    }
    deactivateRestaurantProduct(product._id);
  };

  return (
    <div className="space-y-6 font-almarai text-right">
      {/* 1. Header Mission & Status */}
      <div className="bg-brand-card rounded-2xl border border-brand-border p-6 sm:p-7 shadow-2xs space-y-2">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-lg sm:text-xl font-black text-brand-dark tracking-tight">
              إدارة المنتجات
            </h2>
            <p className="text-xs text-brand-muted max-w-xl leading-relaxed">
              مراجعة واعتماد المنتجات المعروضة في المتاجر وإيقاف أي صنف مخالف عند الحاجة.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-brand-muted">
              إجمالي الأصناف: <strong className="text-brand-dark">{metrics.total}</strong>
            </span>
          </div>
        </div>
      </div>

      {/* 1b. Backend Catalog KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-brand-card rounded-2xl border border-brand-border p-4 space-y-1 shadow-2xs">
          <span className="text-xs font-bold text-brand-muted block">إجمالي المنتجات</span>
          <strong className="text-2xl font-black text-brand-dark tabular-nums block">
            {overviewMetrics.totalProducts}
          </strong>
          <span className="text-[11px] text-brand-muted">
            {overviewMetrics.activeCategories} تصنيف نشط
          </span>
        </div>

        <div className="bg-brand-card rounded-2xl border border-brand-border p-4 space-y-1 shadow-2xs">
          <span className="text-xs font-bold text-brand-muted block">بانتظار المراجعة</span>
          <strong className="text-2xl font-black text-amber-700 tabular-nums block">
            {overviewMetrics.pendingProducts}
          </strong>
          <span className="text-[11px] text-brand-muted">أصناف جديدة</span>
        </div>

        <div className="bg-brand-card rounded-2xl border border-brand-border p-4 space-y-1 shadow-2xs">
          <span className="text-xs font-bold text-brand-muted block">موقوفة / مرفوضة</span>
          <strong className="text-2xl font-black text-rose-700 tabular-nums block">
            {overviewMetrics.rejectedProducts}
          </strong>
          <span className="text-[11px] text-brand-muted">أصناف موقوفة</span>
        </div>

        <div className="bg-brand-card rounded-2xl border border-brand-border p-4 space-y-1 shadow-2xs">
          <span className="text-xs font-bold text-brand-muted block">نافدة المخزون</span>
          <strong className="text-2xl font-black text-brand-primary tabular-nums block">
            {overviewMetrics.outOfStockProducts}
          </strong>
          <span className="text-[11px] text-brand-muted">بحاجة لإعادة تعبئة</span>
        </div>
      </div>

      {/* 2. Products Table Card */}
      <div className="bg-brand-card rounded-2xl border border-brand-border shadow-2xs overflow-hidden">
        <AdminProductFilterBar
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          activeTab={activeTab}
          onTabChange={setActiveTab}
          selectedStoreId={selectedStoreId}
          onStoreChange={setSelectedStoreId}
          selectedCategoryId={selectedCategoryId}
          onCategoryChange={setSelectedCategoryId}
          stores={stores}
          categories={categories}
          metrics={metrics}
          filteredCount={filteredProducts.length}
        />

        {isLoadingProducts ? (
          <div className="py-20 flex flex-col items-center justify-center space-y-3">
            <div className="w-8 h-8 border-2 border-brand-primary border-t-transparent rounded-full animate-spin" />
            <p className="text-xs font-bold text-brand-muted">جارٍ فحص كتالوج المنتجات...</p>
          </div>
        ) : (
          <AdminProductTable
            products={filteredProducts}
            onOpenRejectModal={(product) => setProductToReject(product)}
            onActivateProduct={handleActivateProduct}
            onDeactivateRestaurantProduct={handleDeactivateRestaurantProduct}
            isBusy={isUpdating || isDeactivating}
          />
        )}
        <AdminPaginationBar
          page={pagination.page}
          totalPages={pagination.totalPages}
          total={pagination.total}
          onPageChange={setPage}
          isLoading={isLoadingProducts}
        />
      </div>

      {/* 3. Rejection / Freeze Reason Modal */}
      <AdminProductRejectModal
        isOpen={Boolean(productToReject)}
        onClose={() => setProductToReject(null)}
        onConfirm={handleConfirmReject}
        productTitle={productToReject?.title || productToReject?.name || ''}
        isSubmitting={isUpdating}
      />
    </div>
  );
}

export default function AdminProductsPage() {
  return (
    <Suspense
      fallback={
        <div className="py-20 flex flex-col items-center justify-center space-y-3 font-almarai">
          <div className="w-8 h-8 border-2 border-brand-primary border-t-transparent rounded-full animate-spin" />
          <p className="text-xs font-bold text-brand-muted">جارٍ تحميل كتالوج الإدارة...</p>
        </div>
      }
    >
      <AdminProductsContent />
    </Suspense>
  );
}

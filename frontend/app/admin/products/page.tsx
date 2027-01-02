'use client';

import React, { useState, useMemo, Suspense } from 'react';
import Link from 'next/link';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { patchOrThrow } from '@/shared/lib/coreApi';
import { useToast } from '@/components/ui/toast';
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
} from '@/features/admin/utils/productAdminFilters';
import { AdminProductFilterBar } from '@/features/admin/components/AdminProductFilterBar';
import { AdminProductTable } from '@/features/admin/components/AdminProductTable';
import { AdminProductRejectModal } from '@/features/admin/components/AdminProductRejectModal';
import { AdminHeroSliderManager } from '@/features/admin/components/AdminHeroSliderManager';

const selectors = [
  ['storeType', 'نوع المتجر', [['restaurant', 'مطعم'], ['general', 'متجر عام']]],
  ['availability', 'الإتاحة', [['active', 'متاح'], ['inActive', 'غير متاح']]],
  ['archived', 'غير مؤرشف', [['true', 'المؤرشفة']]],
  ['discounted', 'الخصومات', [['true', 'مخفّض'], ['false', 'دون خصم']]],
  ['sortOrder', 'الأحدث أولاً', [['asc', 'الأقدم أولاً']]],
] as const;

function AdminProductsContent() {
  const searchParams = useSearchParams();
  const initialStoreId = searchParams.get('storeId') || 'all';
  const initialCategoryId = searchParams.get('categoryId') || 'all';
  const initialSection = searchParams.get('section') === 'slider' ? 'slider' : 'catalog';

  const [section, setSection] = useState<'catalog' | 'slider'>(initialSection);
  const [page, setPage] = useState(Number(searchParams.get('page')) || 1);
  const [filters, setFilters] = useState<Record<string, string>>(() =>
    Object.fromEntries(selectors.map(([key]) => [key, searchParams.get(key) || ''])));
  const [searchQuery, setSearchQuery] = useState(searchParams.get('search') || '');
  const [activeTab, setActiveTab] = useState<AdminProductTab>((searchParams.get('tab') || 'all') as AdminProductTab);
  const [storeOverride, setStoreOverride] = useState<string | null>(null);
  const [categoryOverride, setCategoryOverride] = useState<string | null>(null);
  const [productToReject, setProductToReject] = useState<AdminProductItem | null>(null);

  const selectedStoreId = storeOverride ?? initialStoreId;
  const selectedCategoryId = categoryOverride ?? initialCategoryId;

  const { metrics: overviewMetrics } = useAdminOverviewQuery();
  const {
    data: productsPage,
    isLoading: isLoadingProducts,
    isError,
    error,
    refetch,
  } = useAdminProductsPageQuery({
    page,
    limit: 50,
    filters: { ...filters, compact: 'true' },
    search: searchQuery.trim() || undefined,
    approveStatus:
      activeTab === 'pending' || activeTab === 'approved' || activeTab === 'rejected'
        ? activeTab
        : undefined,
    stockStatus: activeTab === 'out_of_stock' ? 'out_of_stock' : undefined,
    isFeatured: activeTab === 'featured' ? 'true' : undefined,
    storeId: selectedStoreId !== 'all' ? selectedStoreId : undefined,
    categoryId: selectedCategoryId !== 'all' ? selectedCategoryId : undefined,
  });

  const products = useMemo(() => productsPage?.data || [], [productsPage?.data]);
  const pagination = productsPage?.pagination || {
    page: 1,
    limit: 50,
    total: products.length,
    totalPages: 1,
  };
  const { data: stores = [] } = useAdminStoresQuery();
  const { data: categories = [] } = useAdminCategoriesQuery();
  const {
    updateApproval,
    isUpdating,
    toggleFeatured,
    isTogglingFeatured,

  } = useAdminProductMutations();

  const metrics = useMemo(() => {
    if (productsPage?.counts) {
      return productsPage.counts;
    }
    return computeAdminProductMetrics(products);
  }, [productsPage?.counts, products]);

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

  const handleToggleFeatured = (productId: string, isFeatured: boolean) => {
    toggleFeatured({ productId, isFeatured });
  };

  const toast = useToast();
  const client = useQueryClient();
  const change = useMutation({
    retry: false,
    mutationFn: ({ product, archive }: { product: AdminProductItem; archive: boolean }) =>
      patchOrThrow(`/api/products/admin/${product._id}${archive ? '/archive' : ''}?version=${encodeURIComponent(product.updatedAt || 'legacy')}`,
        archive ? { archived: !product.archivedAt } : { status: product.status === 'active' ? 'inActive' : 'active' }),
    onSuccess: () => toast.success('تم تحديث المنتج'),
    onError: err => toast.error(err.message),
    onSettled: async (_, __, { product }) => {
      await Promise.all([['admin', 'products'], ['admin', 'product', product._id], ['admin', 'hero-slider']]
        .map(queryKey => client.invalidateQueries({ queryKey })));
    },
  });
  const back = new URLSearchParams({ ...filters, page: String(page), search: searchQuery, tab: activeTab,
    storeId: selectedStoreId, categoryId: selectedCategoryId });
  const editorHref = '/admin/products/editor?returnQuery=' + encodeURIComponent(back.toString());
  const counts = productsPage?.counts;

  return (
    <div className="space-y-6 font-almarai text-right">
      {/* 1. Header Mission & Section Switcher */}
      <div className="bg-brand-card rounded-2xl border border-brand-border p-6 sm:p-7 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-lg sm:text-xl font-black text-brand-dark tracking-tight">
              إدارة المنتجات والسلايدر
            </h2>
            <p className="text-xs text-brand-muted max-w-xl leading-relaxed">
              مراجعة واعتماد المنتجات، تمييز الأصناف المفضلة، وتحديد المنتجات الظاهرة في السلايدر الرئيسي.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSection('catalog')}
              className={`h-9 px-4 rounded-xl text-xs font-black transition-colors cursor-pointer ${
                section === 'catalog'
                  ? 'bg-brand-primary text-white'
                  : 'bg-brand-surface border border-brand-border text-brand-dark hover:bg-brand-card'
              }`}
            >
              كتالوج المنتجات ({metrics.total})
            </button>
            <button
              type="button"
              onClick={() => setSection('slider')}
              className={`h-9 px-4 rounded-xl text-xs font-black transition-colors cursor-pointer ${
                section === 'slider'
                  ? 'bg-brand-primary text-white'
                  : 'bg-brand-surface border border-brand-border text-brand-dark hover:bg-brand-card'
              }`}
            >
              سلايدر الرئيسية (5)
            </button>
          </div>
        </div>
      </div>

      {section === 'slider' ? (
        <AdminHeroSliderManager />
      ) : (
        <>
          {/* 1b. Backend Catalog KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-brand-card rounded-2xl border border-brand-border p-4 space-y-1 shadow-2xs">
              <span className="text-xs font-bold text-brand-muted block">إجمالي المنتجات</span>
              <strong className="text-2xl font-black text-brand-dark tabular-nums block">
                {metrics.total || overviewMetrics.totalProducts}
              </strong>
              <span className="text-[11px] text-brand-muted">
                {overviewMetrics.activeCategories} تصنيف نشط · {metrics.featured} مميز
              </span>
            </div>

            <div className="bg-brand-card rounded-2xl border border-brand-border p-4 space-y-1 shadow-2xs">
              <span className="text-xs font-bold text-brand-muted block">بانتظار المراجعة</span>
              <strong className="text-2xl font-black text-amber-700 tabular-nums block">
                {metrics.pending}
              </strong>
              <span className="text-[11px] text-brand-muted">أصناف بانتظار القرار</span>
            </div>

            <div className="bg-brand-card rounded-2xl border border-brand-border p-4 space-y-1 shadow-2xs">
              <span className="text-xs font-bold text-brand-muted block">موقوفة / مرفوضة</span>
              <strong className="text-2xl font-black text-rose-700 tabular-nums block">
                {metrics.rejected}
              </strong>
              <span className="text-[11px] text-brand-muted">أصناف موقوفة</span>
            </div>

            <div className="bg-brand-card rounded-2xl border border-brand-border p-4 space-y-1 shadow-2xs">
              <span className="text-xs font-bold text-brand-muted block">نافدة المخزون</span>
              <strong className="text-2xl font-black text-brand-primary tabular-nums block">
                {metrics.outOfStock}
              </strong>
              <span className="text-[11px] text-brand-muted">بحاجة لإعادة تعبئة</span>
            </div>
          </div>

          {/* 2. Products Table Card */}
          <div className="bg-brand-card rounded-2xl border border-brand-border shadow-2xs overflow-hidden">
            <div className="flex flex-wrap items-center gap-3 border-b border-brand-border p-4 text-sm font-bold">
              <Link className="rounded-xl bg-brand-primary px-4 py-3 text-white"
                href={editorHref + (selectedStoreId === 'all' ? '' : '&storeId=' + selectedStoreId)}>إضافة منتج</Link>
              <strong>{selectedStoreId === 'all' ? 'كل المتاجر' : stores.find(s => s._id === selectedStoreId)?.name || 'المتجر المحدد'}</strong>
              {counts && <span className="text-xs">المتاحة {counts.available} · غير المتاحة {counts.total - (counts.available ?? 0)} · المؤرشفة {counts.archived}</span>}
              {selectors.map(([key, label, choices]) => <select key={key} aria-label={label}
                className="rounded-xl border border-brand-border p-2 text-xs" value={filters[key] || ''}
                onChange={e => { setFilters({ ...filters, [key]: e.target.value }); setPage(1); }}>
                <option value="">{label}</option>
                {choices.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
              </select>)}
              <button className="text-brand-primary" onClick={() => {
                setStoreOverride('all'); setCategoryOverride('all'); setActiveTab('all');
                setFilters({}); setSearchQuery(''); setPage(1);
              }}>مسح الفلاتر وعرض الكل</button>
            </div>
            <AdminProductFilterBar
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
              selectedStoreId={selectedStoreId}
              onStoreChange={(val) => {
                setStoreOverride(val);
                setPage(1);
              }}
              selectedCategoryId={selectedCategoryId}
              onCategoryChange={(val) => {
                setCategoryOverride(val);
                setPage(1);
              }}
              stores={stores}
              categories={categories}
              metrics={metrics}
              filteredCount={pagination.total}
            />

            {isError ? (
              <div className="p-8 text-center space-y-3">
                <p className="text-xs font-bold text-rose-700 m-0">
                  {error instanceof Error ? error.message : 'تعذر تحميل المنتجات'}
                </p>
                <button
                  type="button"
                  onClick={() => void refetch()}
                  className="h-9 px-4 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer"
                >
                  إعادة المحاولة
                </button>
              </div>
            ) : isLoadingProducts && !productsPage ? (
              <div className="py-20 flex flex-col items-center justify-center space-y-3">
                <div className="w-8 h-8 border-2 border-brand-primary border-t-transparent rounded-full animate-spin" />
                <p className="text-xs font-bold text-brand-muted">جارٍ فحص كتالوج المنتجات...</p>
              </div>
            ) : (
              <AdminProductTable
                products={products}
                onOpenRejectModal={(product) => setProductToReject(product)}
                onActivateProduct={handleActivateProduct}
                onToggleFeatured={handleToggleFeatured}
                editorHref={editorHref}
                onChangeProduct={(product, archive) => {
                  const action = archive ? product.archivedAt ? 'استعادة' : 'أرشفة' : product.status === 'active' ? 'إيقاف' : 'إتاحة';
                  if (!change.isPending && window.confirm(`تأكيد ${action} «${product.title}»؟`)) change.mutate({ product, archive });
                }}
                isBusy={isUpdating || change.isPending || isTogglingFeatured}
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
        </>
      )}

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
          <p className="text-xs font-bold text-brand-muted">جارٍ تحميل إدارة المنتجات...</p>
        </div>
      }
    >
      <AdminProductsContent />
    </Suspense>
  );
}

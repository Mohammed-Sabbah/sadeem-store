'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  useAdminProductQuery,
  useAdminProductMutations,
  useAdminVariantApprovalMutation,
} from '@/features/admin/queries/useAdminQueries';
import { BrandLoader } from '@/components/ui/BrandLoader';
import type {
  AdminCategoryAttribute,
  AdminProductItem,
  AdminProductVariant,
} from '@/features/admin/types/admin.types';
import { getProductTotalStock } from '@/features/admin/utils/productAdminFilters';
import { AdminProductRejectModal } from '@/features/admin/components/AdminProductRejectModal';

function getProductPrice(p: AdminProductItem): string {
  const variants = p.variants || [];
  if (variants.length > 0) {
    const prices = variants
      .map((v: AdminProductVariant) => Number(v.price) || 0)
      .filter((pr: number) => pr > 0);
    if (prices.length > 0) {
      const min = Math.min(...prices);
      const max = Math.max(...prices);
      return min === max ? `${min} ₪` : `${min} – ${max} ₪`;
    }
  }
  const minPrice = Number(p.minPrice ?? p.price ?? 0);
  const maxPrice = Number(p.maxPrice ?? p.price ?? 0);
  return minPrice === maxPrice ? `${minPrice} ₪` : `${minPrice} – ${maxPrice} ₪`;
}

export default function AdminProductDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const productId = String(params?.id || '');

  const { data: product, isLoading, isError, error } = useAdminProductQuery(productId);
  const {
    updateApproval,
    isUpdating,
    toggleFeatured,
    isTogglingFeatured,
    deactivateRestaurantProduct,
    isDeactivating,
  } = useAdminProductMutations();
  const variantApprovalMutation = useAdminVariantApprovalMutation(productId);

  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [isRejectModalOpen, setIsRejectModalOpen] = useState(false);
  const [variantRejectId, setVariantRejectId] = useState<string | null>(null);

  if (isLoading) {
    return <BrandLoader label="جارٍ تحميل تفاصيل الصنف..." />;
  }

  if (isError || !product) {
    return (
      <div className="py-20 text-center max-w-md mx-auto space-y-4 font-almarai">
        <div className="w-14 h-14 rounded-2xl bg-red-50 text-red-600 border border-red-200 flex items-center justify-center text-xl mx-auto shadow-2xs">
          ⚠️
        </div>
        <h3 className="text-base font-black text-brand-dark">تعذر العثور على الصنف المطلوب</h3>
        <p className="text-xs text-brand-muted leading-relaxed">
          {error instanceof Error && error.message
            ? error.message
            : 'قد يكون الصنف تم حذفه نهائياً أو أن المعرف غير صالح.'}
        </p>
        <button
          type="button"
          onClick={() => router.push('/admin/products')}
          className="px-4 py-2 rounded-xl bg-brand-dark text-white text-xs font-bold hover:bg-black transition-colors cursor-pointer"
        >
          العودة لجدول الكتالوج
        </button>
      </div>
    );
  }

  const isRejected = product.approveStatus === 'rejected';
  const isPendingApproval = product.approveStatus === 'pending';
  const isFeatured = Boolean(product.isFeatured);
  const variants = product.variants || [];
  const totalStock = getProductTotalStock(product);
  const priceDisplay = getProductPrice(product);
  const store = product.storeId && typeof product.storeId === 'object' ? product.storeId : null;
  const isRestaurantProduct = store?.storeType === 'restaurant';
  const isMenuAvailable = product.status === 'active';
  const category = product.categoryId && typeof product.categoryId === 'object' ? product.categoryId : null;

  const images = (product.images && product.images.length > 0)
    ? product.images
    : ['/placeholder.png'];
  const activeImage = selectedImage || images[0];

  const handleActivate = () => {
    if (confirm('هل أنت متأكد من إعادة تنشيط وفك تجميد هذا الصنف وعرضه في المتجر العام؟')) {
      updateApproval({
        productId: product._id,
        approveStatus: 'approved',
      });
    }
  };

  const handleDeactivateRestaurantProduct = () => {
    if (!window.confirm(`هل تريد جعل «${product.title || product.name || 'صنف المطعم'}» غير متاح في القائمة؟`)) {
      return;
    }
    deactivateRestaurantProduct(product._id);
  };

  const handleConfirmReject = (reason: string) => {
    if (variantRejectId) {
      variantApprovalMutation.mutate(
        [{ variantId: variantRejectId, approveStatus: 'rejected', reason }],
        { onSettled: () => setVariantRejectId(null) }
      );
      return;
    }
    updateApproval(
      {
        productId: product._id,
        approveStatus: 'rejected',
        rejectReason: reason,
      },
      {
        onSettled: () => setIsRejectModalOpen(false),
      }
    );
  };

  return (
    <div className="space-y-6 font-almarai text-right select-none pb-16">
      {/* 1. Header Navigation & Breadcrumb */}
      <div className="bg-brand-card p-5 sm:p-6 rounded-2xl border border-brand-border shadow-2xs">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs font-bold text-brand-muted">
            <Link href="/admin" className="hover:text-brand-dark transition-colors">
              لوحة الإدارة
            </Link>
            <span>/</span>
            <Link href="/admin/products" className="hover:text-brand-dark transition-colors">
              رقابة الكتالوج
            </Link>
            <span>/</span>
            <span className="text-brand-dark font-black truncate max-w-[200px] sm:max-w-xs">
              {product.title}
            </span>
          </div>

          <Link
            href="/admin/products"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-brand-border bg-brand-surface text-xs font-bold text-brand-dark hover:bg-brand-card transition-colors shrink-0 shadow-2xs"
          >
            <span>العودة للكتالوج</span>
            <span className="text-xs">&rarr;</span>
          </Link>
        </div>
      </div>

      {/* 2. Main 12-Column Grid (Canvas & Inspector per ADR 0009) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Right Area: Product Canvas (8 Cols) */}
        <div className="lg:col-span-8 space-y-6">
          {/* Gallery Card */}
          <div className="bg-brand-card rounded-2xl border border-brand-border p-5 sm:p-6 space-y-4 shadow-2xs">
            <h3 className="text-sm font-black text-brand-dark border-b border-brand-border/60 pb-3">
              معرض صور الصنف
            </h3>

            <div className="space-y-3">
              <div className="aspect-square sm:aspect-[16/10] max-h-[360px] rounded-2xl bg-brand-surface border border-brand-border overflow-hidden flex items-center justify-center shadow-2xs">
                <img
                  src={activeImage}
                  alt={product.title}
                  className="w-full h-full object-contain transition-opacity duration-200"
                />
              </div>

              {/* Thumbnails Strip */}
              {images.length > 1 && (
                <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
                  {images.map((img: string, idx: number) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSelectedImage(img)}
                      className={`w-16 h-16 rounded-xl border overflow-hidden shrink-0 transition-all cursor-pointer ${
                        activeImage === img
                          ? 'border-brand-primary ring-2 ring-brand-primary/20 scale-95 shadow-xs'
                          : 'border-brand-border hover:border-brand-dark/40 opacity-70 hover:opacity-100'
                      }`}
                    >
                      <img src={img} alt="" className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Description & Overview Card */}
          <div className="bg-brand-card rounded-2xl border border-brand-border p-5 sm:p-6 space-y-4 shadow-2xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-brand-border/60 pb-3">
              <div className="space-y-1">
                <span className="text-[10px] font-bold text-brand-muted block">عنوان المنتج</span>
                <h1 className="text-lg sm:text-xl font-black text-brand-dark tracking-tight leading-snug">
                  {product.title}
                </h1>
                {isRestaurantProduct && (
                  <span className={`inline-flex rounded-full border px-2.5 py-1 text-[11px] font-bold ${
                    isMenuAvailable
                      ? 'border-brand-trust-border bg-brand-trust-soft text-brand-trust'
                      : 'border-stone-200 bg-stone-100 text-stone-600'
                  }`}>
                    {isMenuAvailable ? 'متاح بالقائمة' : 'غير متاح بالقائمة'}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <div className="text-left sm:text-right">
                  <span className="text-[10px] font-bold text-brand-muted block">السعر للزبائن</span>
                  <span className="text-lg font-black text-brand-dark bg-brand-surface px-3 py-1 rounded-xl border border-brand-border inline-block">
                    {priceDisplay}
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-bold text-brand-muted block">الوصف المعتمد بالمتجر</span>
              <p className="text-xs sm:text-sm text-brand-dark leading-relaxed font-medium bg-brand-surface/40 p-4 rounded-xl border border-brand-border/60 whitespace-pre-line m-0">
                {product.description || 'لا يوجد وصف مدخل لهذا الصنف.'}
              </p>
            </div>

            <div className={`grid ${isRestaurantProduct ? 'grid-cols-1' : 'grid-cols-2'} gap-3 pt-2`}>
              {!isRestaurantProduct && (
                <div className="p-3 rounded-xl bg-brand-surface border border-brand-border">
                  <span className="text-[10px] font-bold text-brand-muted block">إجمالي المخزون المتاح</span>
                  <span className="text-base font-black text-brand-dark block mt-0.5">
                    {totalStock} قطعة
                  </span>
                </div>
              )}
              <div className="p-3 rounded-xl bg-brand-surface border border-brand-border">
                <span className="text-[10px] font-bold text-brand-muted block">عدد الخيارات والبدائل</span>
                <span className="text-base font-black text-brand-dark block mt-0.5">
                  {variants.length} خيارات
                </span>
              </div>
            </div>
          </div>

          {/* Variants Matrix Table Card */}
          <div className="bg-brand-card rounded-2xl border border-brand-border p-5 sm:p-6 space-y-4 shadow-2xs">
            <div className="flex items-center justify-between border-b border-brand-border/60 pb-3">
              <div>
                <h3 className="text-sm font-black text-brand-dark">
                  {isRestaurantProduct ? 'جدول الخيارات والأسعار' : 'جدول المتغيرات والأسعار والمخزون'}
                </h3>
                <p className="text-[11px] text-brand-muted m-0 mt-0.5">
                  {isRestaurantProduct
                    ? 'تفصيل الخيارات وأسعارها وحالتها في قائمة المطعم'
                    : 'تفصيل كل مقاس ولون وسعره وكميته المسجلة لدى التاجر'}
                </p>
              </div>

              <span className="text-xs font-black text-brand-primary bg-brand-primary-soft px-2.5 py-1 rounded-lg">
                {variants.length} خيار مسجل
              </span>
            </div>

            {variants.length === 0 ? (
              <div className="py-8 text-center text-xs text-brand-muted bg-brand-surface/40 rounded-xl border border-brand-border/60">
                صنف بسيط بدون خيارات فرعية.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="bg-brand-surface border-b border-brand-border text-brand-muted font-bold">
                    <tr>
                      <th className="py-2.5 px-3 w-14">الصورة</th>
                      <th className="py-2.5 px-3">المواصفات والسمات</th>
                      <th className="py-2.5 px-3 w-32 font-mono">رمز SKU</th>
                      <th className="py-2.5 px-3 w-28">السعر</th>
                      {!isRestaurantProduct && <th className="py-2.5 px-3 w-28">المخزون</th>}
                      <th className="py-2.5 px-3 w-24">الحالة</th>
                      <th className="py-2.5 px-3 w-28">الاعتماد</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brand-border/40 font-medium">
                    {variants.map((v: AdminProductVariant) => {
                      const vStock = Number(v.stock || 0);
                      const hasStock = vStock > 0;
                      const attrEntries = Object.entries(v.attributes || {});

                      return (
                        <tr key={v._id} className="hover:bg-brand-surface/40 transition-colors">
                          <td className="py-3 px-3">
                            <div className="w-10 h-10 rounded-lg bg-brand-surface border border-brand-border overflow-hidden shrink-0 flex items-center justify-center text-[9px] text-brand-muted">
                              {v.image ? (
                                <img src={v.image} alt="" className="w-full h-full object-cover" />
                              ) : (
                                'صنف'
                              )}
                            </div>
                          </td>

                          <td className="py-3 px-3">
                            {attrEntries.length > 0 ? (
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {attrEntries.map(([k, val], aIdx: number) => (
                                  <span
                                    key={aIdx}
                                    className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-brand-surface border border-brand-border text-brand-dark"
                                  >
                                    <span className="text-brand-muted">{k}:</span> {String(val)}
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <span className="text-[11px] text-brand-muted font-bold">الخيار الأساسي الافتراضي</span>
                            )}
                          </td>

                          <td className="py-3 px-3 font-mono text-[11px] text-brand-dark">
                            {v.sku || 'بدون SKU'}
                          </td>

                          <td className="py-3 px-3 font-bold text-brand-dark">
                            <span>{v.price ?? 0} ₪</span>
                            {v.compareAtPrice !== undefined && v.price !== undefined && v.compareAtPrice > v.price && (
                              <span className="text-[10px] text-brand-muted line-through block font-normal">
                                {v.compareAtPrice} ₪
                              </span>
                            )}
                          </td>

                          {!isRestaurantProduct && <td className="py-3 px-3">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[10px] font-bold ${
                                hasStock
                                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                  : 'bg-red-50 text-red-700 border border-red-200'
                              }`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${hasStock ? 'bg-brand-trust' : 'bg-red-500'}`} />
                              <span>{hasStock ? `${vStock} قطعة` : 'نافد'}</span>
                            </span>
                          </td>}

                          <td className="py-3 px-3">
                            {v.status === 'inActive' || v.isDeleted ? (
                              <span className="text-[10px] font-bold text-brand-muted bg-brand-surface px-2 py-0.5 rounded">
                                معطل
                              </span>
                            ) : (
                              <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
                                نشط
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3">
                            {v.approveStatus === 'rejected' ? (
                              <button
                                type="button"
                                disabled={variantApprovalMutation.isPending}
                                onClick={() =>
                                  variantApprovalMutation.mutate([
                                    { variantId: v._id, approveStatus: 'approved' },
                                  ])
                                }
                                className="px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 text-[10px] font-bold cursor-pointer"
                              >
                                اعتماد الخيار
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={variantApprovalMutation.isPending}
                                onClick={() => setVariantRejectId(v._id)}
                                className="px-2.5 py-1 rounded-md bg-red-50 text-red-700 border border-red-200 hover:bg-red-100 text-[10px] font-bold cursor-pointer"
                              >
                                إيقاف
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Left Area: The Governance Inspector (4 Cols) */}
        <div className="lg:col-span-4 space-y-6">
          {/* Governance Action Card */}
          <div className="bg-brand-card rounded-2xl border border-brand-border p-5 space-y-4 shadow-2xs">
            <h3 className="text-xs font-black text-brand-dark border-b border-brand-border/60 pb-2.5">
              لوحة الرقابة الإدارية
            </h3>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-brand-muted">حالة الصنف:</span>
                {isRejected ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-black bg-red-50 text-red-700 border border-red-200 shadow-2xs">
                    <span className="w-2 h-2 rounded-full bg-red-600 animate-pulse" />
                    <span>موقوف إدارياً</span>
                  </span>
                ) : isPendingApproval ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-black bg-amber-50 text-amber-800 border border-amber-200 shadow-2xs">
                    <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                    <span>بانتظار المراجعة</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-black bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-2xs">
                    <span className="w-2 h-2 rounded-full bg-brand-trust" />
                    <span>معتمد بالمتجر</span>
                  </span>
                )}
              </div>

              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-brand-muted">التمييز بالواجهة:</span>
                <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-black border ${
                  isFeatured
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-brand-surface text-brand-muted border-brand-border'
                }`}>
                  {isFeatured ? '★ منتج مميز' : 'غير مميز'}
                </span>
              </div>

              {isRestaurantProduct && (
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-brand-muted">حالة القائمة:</span>
                  <span className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-black ${
                    isMenuAvailable
                      ? 'border-brand-trust-border bg-brand-trust-soft text-brand-trust'
                      : 'border-stone-200 bg-stone-100 text-stone-600'
                  }`}>
                    {isMenuAvailable ? 'متاح' : 'غير متاح'}
                  </span>
                </div>
              )}

              {isRejected && product.rejectReason && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs space-y-1">
                  <span className="font-black text-red-800 block text-[11px]">سبب الإيقاف الميداني:</span>
                  <p className="text-red-700 font-medium leading-relaxed m-0 text-xs">
                    {product.rejectReason}
                  </p>
                </div>
              )}

              {/* Action Buttons */}
              <div className="space-y-2 pt-2 border-t border-brand-border/60">
                <button
                  type="button"
                  onClick={() => toggleFeatured({ productId: product._id, isFeatured: !isFeatured })}
                  disabled={isTogglingFeatured}
                  className={`w-full h-10 rounded-xl border text-xs font-black transition-all cursor-pointer disabled:opacity-50 ${
                    isFeatured
                      ? 'bg-amber-500 text-white border-amber-500 hover:bg-amber-600'
                      : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                  }`}
                >
                  {isFeatured ? '★ إزالة التمييز عن الصنف' : '☆ تمييز الصنف (isFeatured)'}
                </button>
                {isRestaurantProduct && isMenuAvailable && (
                  <button
                    type="button"
                    onClick={handleDeactivateRestaurantProduct}
                    disabled={isDeactivating}
                    className="w-full h-10 rounded-xl border border-orange-200 bg-orange-50 text-orange-800 hover:bg-orange-100 text-xs font-black transition-all cursor-pointer disabled:opacity-50"
                  >
                    {isDeactivating ? 'جارٍ جعل الصنف غير متاح...' : 'جعل الصنف غير متاح'}
                  </button>
                )}
                {(isRejected || isPendingApproval) && (
                  <button
                    type="button"
                    onClick={handleActivate}
                    disabled={isUpdating}
                    className="w-full h-10 rounded-xl bg-brand-trust text-white text-xs font-black hover:bg-emerald-700 transition-all cursor-pointer shadow-xs active:scale-95 disabled:opacity-50"
                  >
                    {isPendingApproval ? 'اعتماد الصنف للعرض العام' : 'تنشيط وفك التجميد عن الصنف'}
                  </button>
                )}
                {!isRejected && (
                  <button
                    type="button"
                    onClick={() => setIsRejectModalOpen(true)}
                    disabled={isUpdating}
                    className="w-full h-10 rounded-xl bg-red-600 text-white hover:bg-red-700 text-xs font-black transition-all cursor-pointer shadow-xs active:scale-95 disabled:opacity-50"
                  >
                    إيقاف وتجميد الصنف إدارياً
                  </button>
                )}

                <Link
                  href={`/product/${product._id}`}
                  target="_blank"
                  className="w-full h-10 rounded-xl border border-brand-border bg-brand-surface hover:bg-brand-card text-xs font-bold text-brand-dark transition-all cursor-pointer shadow-2xs flex items-center justify-center gap-1.5 active:scale-95"
                >
                  <span>معاينة كزبون في المتجر العام</span>
                  <span className="text-xs">↗</span>
                </Link>
              </div>
            </div>
          </div>

          {/* Partner Store Card */}
          <div className="bg-brand-card rounded-2xl border border-brand-border p-5 space-y-3.5 shadow-2xs">
            <h3 className="text-xs font-black text-brand-dark border-b border-brand-border/60 pb-2.5">
              بيانات المتجر الشريك
            </h3>

            {store ? (
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl bg-brand-surface border border-brand-border overflow-hidden flex items-center justify-center font-bold text-xs text-brand-muted shrink-0">
                    {store.logo ? (
                      <img src={store.logo} alt="" className="w-full h-full object-cover" />
                    ) : (
                      'متجر'
                    )}
                  </div>

                  <div className="min-w-0 space-y-0.5">
                    <h4 className="text-sm font-black text-brand-dark truncate m-0">
                      {store.name}
                    </h4>
                    <span className="text-[11px] font-bold text-brand-trust block">
                      {store.address?.city || 'غير محددة'}
                    </span>
                  </div>
                </div>

                <div className="pt-2 border-t border-brand-border/40 flex items-center justify-between text-xs">
                  <span className="text-brand-muted font-bold">حالة نشاط المتجر:</span>
                  <span className="font-bold text-brand-dark">
                    {store.status === 'active' ? 'نشط ومعتمد' : 'مجمد'}
                  </span>
                </div>

                <Link
                  href={`/admin/stores?search=${encodeURIComponent(store.name || '')}`}
                  className="w-full py-2.5 rounded-xl border border-brand-border bg-brand-surface hover:bg-brand-card text-center text-xs font-bold text-brand-dark transition-colors block shadow-2xs"
                >
                  عرض ملف المتجر في شبكة المتاجر &larr;
                </Link>
              </div>
            ) : (
              <p className="text-xs text-brand-muted m-0">لا تتوفر بيانات المتجر المالك.</p>
            )}
          </div>

          {/* Category Architecture Card */}
          <div className="bg-brand-card rounded-2xl border border-brand-border p-5 space-y-3 shadow-2xs">
            <h3 className="text-xs font-black text-brand-dark border-b border-brand-border/60 pb-2.5">
              التصنيف المعتمد
            </h3>

            {category ? (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-black text-brand-dark">{category.title}</span>
                  <span className="text-xs font-mono text-brand-muted dir-ltr">/{category.slug}</span>
                </div>

                {category.variantAttributes && category.variantAttributes.length > 0 && (
                  <div className="pt-2 border-t border-brand-border/40 space-y-1.5">
                    <span className="text-[10px] font-bold text-brand-muted block">
                      السمات والقيم المصرحة للفئة:
                    </span>
                    <div className="space-y-1.5">
                      {category.variantAttributes.map((attr: AdminCategoryAttribute, idx: number) => (
                        <div
                          key={idx}
                          className="p-2 rounded-lg bg-brand-surface border border-brand-border text-xs flex items-center justify-between gap-2"
                        >
                          <span className="font-bold text-brand-dark">{attr.name}</span>
                          {attr.values && attr.values.length > 0 ? (
                            <span className="text-[10px] font-medium text-brand-muted truncate max-w-[140px]" title={attr.values.join('، ')}>
                              {attr.values.join('، ')}
                            </span>
                          ) : (
                            <span className="text-[10px] text-brand-muted">قيم حرة</span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-brand-muted m-0">صنف عام بدون فئة مرتبطة.</p>
            )}
          </div>
        </div>
      </div>

      {/* Reject Modal */}
      <AdminProductRejectModal
        isOpen={isRejectModalOpen || Boolean(variantRejectId)}
        onClose={() => {
          setIsRejectModalOpen(false);
          setVariantRejectId(null);
        }}
        onConfirm={handleConfirmReject}
        productTitle={variantRejectId ? `خيار من ${product.title || product.name || ''}` : product.title || product.name || ''}
        isSubmitting={isUpdating || variantApprovalMutation.isPending}
      />
    </div>
  );
}

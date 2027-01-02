'use client';

import React from 'react';
import Link from 'next/link';
import type { AdminProductItem, AdminProductVariant } from '../types/admin.types';
import { getProductTotalStock } from '../utils/productAdminFilters';

interface AdminProductTableProps {
  products: AdminProductItem[];
  onOpenRejectModal: (product: AdminProductItem) => void;
  onActivateProduct: (productId: string) => void;
  onToggleFeatured: (productId: string, isFeatured: boolean) => void;
  editorHref: string;
  onChangeProduct: (product: AdminProductItem, archive: boolean) => void;
  isBusy?: boolean;
}

function getProductPrice(product: AdminProductItem): string {
  const variants = product.variants || [];
  const prices = variants
    .map((variant: AdminProductVariant) => Number(variant.price) || 0)
    .filter((price: number) => price > 0);
  if (prices.length) {
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    const sale = variants.find((variant) =>
      Number(variant.compareAtPrice) > Number(variant.price));
    const range = min === max ? `${min} ₪` : `${min} – ${max} ₪`;
    return sale
      ? `${range} · خصم إلى ${sale.price} ₪`
      : range;
  }
  const minPrice = Number(product.minPrice ?? product.price ?? 0);
  const maxPrice = Number(product.maxPrice ?? product.price ?? 0);
  return minPrice === maxPrice
    ? `${minPrice} ₪`
    : `${minPrice} – ${maxPrice} ₪`;
}

function ApprovalBadge({ product }: { product: AdminProductItem }) {
  if (product.approveStatus === 'rejected') {
    return <span className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-2.5 py-1 text-[10px] font-black text-red-700">
      <span className="h-1.5 w-1.5 rounded-full bg-red-600" />موقوف إدارياً
    </span>;
  }
  if (product.approveStatus === 'pending') {
    return <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[10px] font-black text-amber-800">
      <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />بانتظار المراجعة
    </span>;
  }
  return <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-trust/30 bg-brand-trust-soft px-2.5 py-1 text-[10px] font-black text-brand-trust">
    <span className="h-1.5 w-1.5 rounded-full bg-brand-trust" />معتمد ومقبول
  </span>;
}

function AvailabilityBadge({ product }: { product: AdminProductItem }) {
  if (product.archivedAt) {
    return <span className="rounded-full border border-stone-300 bg-stone-100 px-2.5 py-1 text-[10px] font-black text-stone-700">مؤرشف</span>;
  }
  if (product.status === 'active') {
    return <span className="rounded-full border border-brand-trust/30 bg-brand-trust-soft px-2.5 py-1 text-[10px] font-black text-brand-trust">متاح</span>;
  }
  return <span className="rounded-full border border-stone-300 bg-stone-100 px-2.5 py-1 text-[10px] font-black text-stone-600">غير متاح</span>;
}

function ProductActions({
  product,
  editorHref,
  onChangeProduct,
  isBusy,
}: {
  product: AdminProductItem;
  editorHref: string;
  onChangeProduct: (product: AdminProductItem, archive: boolean) => void;
  isBusy: boolean;
}) {
  const archived = Boolean(product.archivedAt);
  return (
    <div className="grid grid-cols-2 gap-1.5">
      {archived
        ? <button type="button" disabled className="action-button action-neutral">تعديل</button>
        : <Link href={`${editorHref}&edit=${product._id}`} className="action-button action-primary">
          تعديل
        </Link>}
      <button type="button" disabled={isBusy || archived} onClick={() => onChangeProduct(product, false)}
        className="action-button action-neutral">
        {product.status === 'active' ? 'إيقاف' : 'إتاحة'}
      </button>
    </div>
  );
}

function GovernanceActions({
  product,
  onOpenRejectModal,
  onActivateProduct,
  onToggleFeatured,
  isBusy,
}: {
  product: AdminProductItem;
  onOpenRejectModal: (product: AdminProductItem) => void;
  onActivateProduct: (productId: string) => void;
  onToggleFeatured: (productId: string, isFeatured: boolean) => void;
  isBusy: boolean;
}) {
  const featured = Boolean(product.isFeatured);
  const rejected = product.approveStatus === 'rejected';
  const pending = product.approveStatus === 'pending';
  if (product.archivedAt) {
    return <span className="block text-center text-[10px] font-bold text-brand-muted">الإجراءات الإدارية متوقفّة للمنتج المؤرشف</span>;
  }
  return (
    <div className="grid grid-cols-2 gap-1.5">
      <button type="button" disabled={isBusy} onClick={() => onToggleFeatured(product._id, !featured)}
        className={`action-button ${featured ? 'action-featured' : 'action-featured-muted'}`}>
        {featured ? '★ مميز' : '☆ تمييز'}
      </button>
      {(rejected || pending) && <button type="button" disabled={isBusy} onClick={() => onActivateProduct(product._id)}
        className="action-button action-success">
        {pending ? 'اعتماد الصنف' : 'فك التجميد'}
      </button>}
      {!rejected && <button type="button" disabled={isBusy} onClick={() => onOpenRejectModal(product)}
        className="action-button action-danger">
        رفض الصنف
      </button>}
    </div>
  );
}

export const AdminProductTable: React.FC<AdminProductTableProps> = ({
  products,
  onOpenRejectModal,
  onActivateProduct,
  onToggleFeatured,
  editorHref,
  onChangeProduct,
  isBusy = false,
}) => {
  if (products.length === 0) {
    return (
      <div className="bg-brand-surface/30 px-4 py-20 text-center">
        <div className="mx-auto mb-3.5 flex h-14 w-14 items-center justify-center rounded-2xl border border-brand-border bg-brand-card text-brand-muted">
          <svg className="h-6 w-6 stroke-[1.75]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
          </svg>
        </div>
        <h3 className="mb-1 text-sm font-black text-brand-dark">لا توجد أصناف مطابقة</h3>
        <p className="mx-auto max-w-sm text-xs leading-relaxed text-brand-muted">لم يتم العثور على أي منتج يتطابق مع معايير البحث والتصفية المحددة.</p>
      </div>
    );
  }

  return (
    <div>
      <style jsx global>{`
        .action-button {
          display: inline-flex;
          min-height: 34px;
          align-items: center;
          justify-content: center;
          border-radius: 0.65rem;
          padding: 0.45rem 0.6rem;
          font-size: 0.69rem;
          font-weight: 800;
          line-height: 1.1;
          white-space: nowrap;
          transition: background-color .15s ease, border-color .15s ease, color .15s ease, transform .15s ease;
        }
        .action-button:active:not(:disabled) { transform: scale(.97); }
        .action-button:disabled { cursor: not-allowed; opacity: .45; }
        .action-primary { background: #2455d6; color: white; }
        .action-primary:hover { background: #1943ad; }
        .action-neutral { border: 1px solid #d9dde5; background: white; color: #384152; }
        .action-neutral:hover { background: #f5f7fa; }
        .action-warning { border: 1px solid #fed7aa; background: #fff7ed; color: #c2410c; }
        .action-warning:hover { background: #ffedd5; }
        .action-success { border: 1px solid #bbf7d0; background: #f0fdf4; color: #15803d; }
        .action-success:hover { background: #dcfce7; }
        .action-danger { border: 1px solid #fecaca; background: #fff; color: #b91c1c; }
        .action-danger:hover { background: #fef2f2; }
        .action-featured { border: 1px solid #f59e0b; background: #f59e0b; color: white; }
        .action-featured:hover { background: #d97706; }
        .action-featured-muted { border: 1px solid #fde68a; background: #fffbeb; color: #92400e; }
        .action-featured-muted:hover { background: #fef3c7; }
      `}</style>

      <div className="hidden overflow-x-auto lg:block">
        <table className="w-full min-w-[1180px] table-fixed text-right text-xs">
          <thead className="border-b border-brand-border bg-brand-surface/80 text-[11px] font-black text-brand-muted">
            <tr>
              <th className="w-[72px] px-3 py-3 text-center">الصورة</th>
              <th className="w-[245px] px-3 py-3">المنتج والمتجر</th>
              <th className="w-[140px] px-3 py-3">التصنيف والسعر</th>
              <th className="w-[118px] px-3 py-3">المخزون والإتاحة</th>
              <th className="w-[145px] px-3 py-3">حالة الرقابة</th>
              <th className="w-[184px] px-3 py-3 text-center">إجراءات المنتج</th>
              <th className="w-[184px] px-3 py-3 text-center">إجراءات الرقابة</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-brand-border/50">
            {products.map((product) => {
              const storeName = typeof product.storeId === 'object'
                ? product.storeId?.name || 'متجر غير معروف'
                : 'متجر سَدِيم';
              const categoryTitle = typeof product.categoryId === 'object'
                ? product.categoryId?.title || 'صنف عام'
                : 'صنف عام';
              const isRestaurant = typeof product.storeId === 'object'
                && product.storeId?.storeType === 'restaurant';
              const totalStock = getProductTotalStock(product);
              const hasStock = product.inStock !== false && totalStock > 0;
              const archived = Boolean(product.archivedAt);

              return (
                <tr key={product._id} className={`group transition-colors hover:bg-brand-surface/60 ${archived ? 'bg-stone-50/60' : ''}`}>
                  <td className="px-3 py-4 text-center">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center overflow-hidden rounded-xl border border-brand-border bg-brand-surface text-[10px] font-black text-brand-muted">
                      {product.images?.[0]
                        ? <img src={product.images[0]} alt={product.title || product.name} loading="lazy" className="h-full w-full object-cover" />
                        : 'سَدِيم'}
                    </div>
                  </td>
                  <td className="px-3 py-4">
                    <div className="mb-1 flex flex-wrap items-center gap-1.5 text-[10px] font-bold text-brand-muted">
                      <span className="text-brand-primary">{storeName}</span>
                      {isRestaurant && <span className="rounded-full bg-orange-50 px-2 py-0.5 text-orange-800">مطعم</span>}
                    </div>
                    <Link href={archived ? '#' : `/admin/products/${product._id}`}
                      className={`block truncate text-sm font-black transition-colors ${archived ? 'cursor-default text-brand-muted' : 'text-brand-dark hover:text-brand-primary'}`}>
                      {product.title || product.name}
                    </Link>
                    <span className="mt-1 block text-[10px] font-bold text-brand-muted">
                      {archived ? 'مؤرشف · متوقف عن البيع' : product.status === 'active' ? 'نشط في الكتالوج' : 'موقف في الكتالوج'}
                    </span>
                  </td>
                  <td className="px-3 py-4">
                    <span className="block truncate text-xs font-bold text-brand-dark">{categoryTitle}</span>
                    <span className="mt-1 block whitespace-nowrap text-xs font-black tabular-nums text-brand-dark">{getProductPrice(product)}</span>
                  </td>
                  <td className="px-3 py-4">
                    <AvailabilityBadge product={product} />
                    <div className="mt-2 text-[10px] font-bold text-brand-muted">
                      {isRestaurant ? 'المخزون غير مطبق' : hasStock ? `${totalStock} قطعة متاحة` : `${totalStock} قطعة · نافد`}
                    </div>
                  </td>
                  <td className="px-3 py-4">
                    <ApprovalBadge product={product} />
                    {product.isFeatured && <span className="mt-2 block text-[10px] font-black text-amber-800">★ منتج مميز</span>}
                    {product.approveStatus === 'rejected' && product.rejectReason &&
                      <span className="mt-2 block max-w-[135px] truncate text-[10px] font-bold text-red-600" title={product.rejectReason}>السبب: {product.rejectReason}</span>}
                  </td>
                  <td className="px-3 py-4">
                    <ProductActions product={product} editorHref={editorHref} onChangeProduct={onChangeProduct} isBusy={isBusy} />
                  </td>
                  <td className="px-3 py-4">
                    <GovernanceActions product={product} onOpenRejectModal={onOpenRejectModal}
                      onActivateProduct={onActivateProduct} onToggleFeatured={onToggleFeatured} isBusy={isBusy} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="block divide-y divide-brand-border/50 lg:hidden">
        {products.map((product) => {
          const storeName = typeof product.storeId === 'object'
            ? product.storeId?.name || 'متجر غير معروف'
            : 'متجر سَدِيم';
          const categoryTitle = typeof product.categoryId === 'object'
            ? product.categoryId?.title || 'صنف عام'
            : 'صنف عام';
          const isRestaurant = typeof product.storeId === 'object'
            && product.storeId?.storeType === 'restaurant';
          const totalStock = getProductTotalStock(product);
          const hasStock = product.inStock !== false && totalStock > 0;
          return (
            <article key={product._id} className="space-y-3 p-4">
              <div className="flex items-start gap-3">
                <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-brand-border bg-brand-surface text-xs font-black text-brand-muted">
                  {product.images?.[0]
                    ? <img src={product.images[0]} alt={product.title || product.name} loading="lazy" className="h-full w-full object-cover" />
                    : 'سَدِيم'}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex flex-wrap items-center gap-1.5 text-[10px] font-bold text-brand-muted">
                    <span className="text-brand-primary">{storeName}</span>
                    <span>·</span>
                    <span>{categoryTitle}</span>
                    {isRestaurant && <span className="rounded-full bg-orange-50 px-2 py-0.5 text-orange-800">مطعم</span>}
                  </div>
                  <Link href={product.archivedAt ? '#' : `/admin/products/${product._id}`}
                    className="block truncate text-sm font-black text-brand-dark">
                    {product.title || product.name}
                  </Link>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <AvailabilityBadge product={product} />
                    <ApprovalBadge product={product} />
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-3 text-[10px] font-bold text-brand-muted">
                    <span className="text-xs font-black text-brand-dark">{getProductPrice(product)}</span>
                    {!isRestaurant && <span>{hasStock ? `${totalStock} قطعة متاحة` : `${totalStock} قطعة · نافد`}</span>}
                  </div>
                </div>
              </div>

              {product.approveStatus === 'rejected' && product.rejectReason &&
                <p className="rounded-lg bg-red-50 px-3 py-2 text-[10px] font-bold text-red-700">السبب: {product.rejectReason}</p>}

              <div className="grid grid-cols-1 gap-3 border-t border-brand-border/50 pt-3 sm:grid-cols-2">
                <section className="rounded-xl border border-brand-border bg-brand-surface/40 p-3">
                  <h4 className="mb-2 text-[10px] font-black text-brand-muted">إجراءات المنتج</h4>
                  <ProductActions product={product} editorHref={editorHref} onChangeProduct={onChangeProduct} isBusy={isBusy} />
                </section>
                <section className="rounded-xl border border-brand-border bg-brand-surface/40 p-3">
                  <h4 className="mb-2 text-[10px] font-black text-brand-muted">إجراءات الرقابة</h4>
                  <GovernanceActions product={product} onOpenRejectModal={onOpenRejectModal}
                    onActivateProduct={onActivateProduct} onToggleFeatured={onToggleFeatured} isBusy={isBusy} />
                </section>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};

'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  useAdminHeroSliderMutation,
  useAdminHeroSliderQuery,
  useAdminProductsPageQuery,
} from '@/features/admin/queries/useAdminQueries';
import type { AdminProductItem } from '@/features/admin/types/admin.types';
import { getProductTotalStock } from '@/features/admin/utils/productAdminFilters';

interface DraftSliderItem {
  productId: string;
  badge: string;
  product: AdminProductItem | null;
  isEligible: boolean;
  ineligibleReason?: string | null;
}

function getPriceText(product: AdminProductItem | null): string {
  if (!product) return '—';
  const variants = (product.variants || []).filter((v) => !v.isDeleted);
  const prices = variants.map((v) => Number(v.price) || 0).filter((p) => p > 0);
  if (prices.length > 0) {
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    return min === max ? `${min} ₪` : `${min} – ${max} ₪`;
  }
  const p = Number(product.minPrice ?? product.price ?? 0);
  return p > 0 ? `${p} ₪` : '—';
}

function isProductSelectableForSlider(p: AdminProductItem): { ok: boolean; reason?: string } {
  if (p.approveStatus !== 'approved') return { ok: false, reason: 'غير معتمد' };
  if (p.status !== 'active') return { ok: false, reason: 'متوقف' };
  const isRestaurant = typeof p.storeId === 'object' && p.storeId?.storeType === 'restaurant';
  if (!isRestaurant && getProductTotalStock(p) <= 0) {
    return { ok: false, reason: 'نافد المخزون' };
  }
  return { ok: true };
}

export const AdminHeroSliderManager: React.FC = () => {
  const { data: sliderRes, isLoading, isError, error, refetch } = useAdminHeroSliderQuery();
  const saveMutation = useAdminHeroSliderMutation();

  const [draftOverride, setDraftOverride] = useState<DraftSliderItem[] | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  const { data: searchRes, isFetching: isSearching } = useAdminProductsPageQuery({
    page: 1,
    limit: 20,
    search: searchTerm.trim() || undefined,
    approveStatus: 'approved',
  });

  const maxItems = sliderRes?.maxItems ?? 5;
  const serverItems: DraftSliderItem[] = useMemo(
    () =>
      (sliderRes?.items || []).map((item) => ({
        productId: item.productId,
        badge: item.badge || '',
        product: item.product,
        isEligible: item.isEligible,
        ineligibleReason: item.ineligibleReason,
      })),
    [sliderRes?.items]
  );

  const items = draftOverride ?? serverItems;
  const hasUnsavedChanges = draftOverride !== null;
  const selectedIds = useMemo(() => new Set(items.map((i) => i.productId)), [items]);

  const candidateProducts = useMemo(
    () => (searchRes?.data || []).filter((p) => !selectedIds.has(p._id)),
    [searchRes?.data, selectedIds]
  );

  const handleAddProduct = (product: AdminProductItem) => {
    if (items.length >= maxItems || selectedIds.has(product._id)) return;
    setDraftOverride([
      ...items,
      {
        productId: product._id,
        badge: '',
        product,
        isEligible: true,
        ineligibleReason: null,
      },
    ]);
  };

  const handleRemove = (productId: string) => {
    setDraftOverride(items.filter((item) => item.productId !== productId));
  };

  const handleMove = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= items.length) return;
    const copy = [...items];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    setDraftOverride(copy);
  };

  const handleBadgeChange = (productId: string, badge: string) => {
    setDraftOverride(
      items.map((item) =>
        item.productId === productId ? { ...item, badge: badge.slice(0, 60) } : item
      )
    );
  };

  const handleSave = () => {
    saveMutation.mutate(
      items.map((item) => ({
        productId: item.productId,
        badge: item.badge.trim(),
      })),
      {
        onSuccess: (res) => {
          if (res.success) {
            setDraftOverride(null);
          }
        },
      }
    );
  };

  const hasIneligible = items.some((i) => !i.isEligible);

  return (
    <div className="space-y-5 font-almarai text-right">
      <div className="bg-brand-card rounded-2xl border border-brand-border p-5 sm:p-6 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-brand-border/60 pb-4">
          <div className="space-y-1">
            <h3 className="text-base font-black text-brand-dark flex items-center gap-2 m-0">
              <Sparkles className="w-4 h-4 text-brand-primary" />
              <span>منتجات السلايدر الرئيسي ({items.length} / {maxItems})</span>
            </h3>
            <p className="text-xs text-brand-muted m-0 leading-relaxed">
              اختر حتى {maxItems} منتجات للعرض في السلايدر أعلى الصفحة الرئيسية مع ترتيبها وكتابة شارة ترويجية اختيارية لكل شريحة. عند ترك القائمة فارغة يعود السلايدر للاختيار التلقائي.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {hasUnsavedChanges && (
              <button
                type="button"
                disabled={saveMutation.isPending}
                onClick={() => setDraftOverride(null)}
                className="h-9 px-3.5 rounded-xl border border-brand-border bg-white text-xs font-bold text-brand-muted hover:text-brand-dark cursor-pointer"
              >
                تراجع
              </button>
            )}
            <button
              type="button"
              disabled={saveMutation.isPending || isLoading || hasIneligible || !hasUnsavedChanges}
              onClick={handleSave}
              className="h-9 px-4 rounded-xl bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-black transition-colors disabled:opacity-50 cursor-pointer"
            >
              {saveMutation.isPending ? 'جارٍ الحفظ...' : 'حفظ السلايدر'}
            </button>
          </div>
        </div>

        {isError ? (
          <div className="rounded-xl bg-rose-50 border border-rose-200 p-4 flex items-center justify-between gap-3 text-xs">
            <span className="font-bold text-rose-700">
              {error instanceof Error ? error.message : 'تعذر تحميل إعدادات السلايدر'}
            </span>
            <button
              type="button"
              onClick={() => void refetch()}
              className="h-8 px-3 rounded-lg bg-rose-600 text-white font-bold cursor-pointer"
            >
              إعادة المحاولة
            </button>
          </div>
        ) : isLoading ? (
          <div className="py-10 text-center text-xs text-brand-muted">جارٍ تحميل شرائح السلايدر...</div>
        ) : items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-brand-border bg-brand-surface/50 p-6 text-center space-y-1">
            <p className="text-xs font-bold text-brand-dark m-0">
              لا توجد منتجات محددة حالياً في السلايدر
            </p>
            <p className="text-[11px] text-brand-muted m-0">
              يعرض الموقع حالياً الشرائح التلقائية. أضف حتى {maxItems} منتجات من القائمة أدناه لتخصيص السلايدر.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {hasIneligible && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs font-bold text-amber-800 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>أحد المنتجات المحددة لم يعد مؤهلاً للعرض العام (موقوف أو نافد). أزله أو استبدله قبل الحفظ.</span>
              </div>
            )}

            {items.map((item, idx) => {
              const storeName =
                item.product && typeof item.product.storeId === 'object'
                  ? item.product.storeId?.name || 'متجر'
                  : 'متجر';
              const thumb = item.product?.images?.[0] || '';
              return (
                <div
                  key={item.productId}
                  className={`rounded-xl border p-3.5 flex flex-col lg:flex-row lg:items-center gap-3 ${
                    item.isEligible
                      ? 'border-brand-border bg-brand-surface/40'
                      : 'border-rose-200 bg-rose-50/40'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <span className="w-7 h-7 rounded-lg bg-brand-dark text-white text-xs font-black flex items-center justify-center shrink-0 tabular-nums">
                      {idx + 1}
                    </span>

                    <div className="w-12 h-12 rounded-xl border border-brand-border bg-white overflow-hidden shrink-0 flex items-center justify-center text-[10px] text-brand-muted">
                      {thumb ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={thumb}
                          alt={item.product?.title || ''}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        'سَدِيم'
                      )}
                    </div>

                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Link
                          href={`/admin/products/${item.productId}`}
                          className="text-xs font-black text-brand-dark hover:text-brand-primary truncate"
                        >
                          {item.product?.title || item.product?.name || `منتج #${item.productId.slice(-6)}`}
                        </Link>
                        {!item.isEligible && (
                          <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 border border-rose-200">
                            {item.ineligibleReason || 'غير متاح'}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-brand-muted m-0">
                        {storeName} · {getPriceText(item.product)}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center gap-2 lg:w-[46%]">
                    <input
                      type="text"
                      maxLength={60}
                      value={item.badge}
                      onChange={(e) => handleBadgeChange(item.productId, e.target.value)}
                      placeholder="شارة ترويجية اختيارية (مثال: عرض اليوم)"
                      aria-label={`شارة ترويجية للشريحة ${idx + 1}`}
                      className="flex-1 h-9 px-3 rounded-lg border border-brand-border bg-white text-xs text-brand-dark focus:outline-none focus:border-brand-primary"
                    />

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMove(idx, -1)}
                        aria-label="تحريك للأعلى"
                        className="w-8 h-8 rounded-lg border border-brand-border bg-white text-brand-dark hover:bg-brand-surface disabled:opacity-40 flex items-center justify-center cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === items.length - 1}
                        onClick={() => handleMove(idx, 1)}
                        aria-label="تحريك للأسفل"
                        className="w-8 h-8 rounded-lg border border-brand-border bg-white text-brand-dark hover:bg-brand-surface disabled:opacity-40 flex items-center justify-center cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemove(item.productId)}
                        aria-label="إزالة من السلايدر"
                        className="w-8 h-8 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Product Picker */}
      <div className="bg-brand-card rounded-2xl border border-brand-border p-5 sm:p-6 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h4 className="text-sm font-black text-brand-dark m-0">إضافة منتجات إلى السلايدر</h4>
            <p className="text-[11px] text-brand-muted m-0 mt-0.5">
              ابحث في المنتجات المعتمدة واختر ما تريد إضافته (بحد أقصى {maxItems} منتجات).
            </p>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-3.5 h-3.5 text-brand-muted absolute right-3 top-3 pointer-events-none" />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="بحث بالاسم أو المتجر..."
              className="w-full h-9 pr-8 pl-3 rounded-xl border border-brand-border bg-brand-surface text-xs text-brand-dark focus:bg-white focus:border-brand-primary focus:outline-none"
            />
          </div>
        </div>

        {isSearching && candidateProducts.length === 0 ? (
          <div className="py-8 text-center text-xs text-brand-muted">جارٍ البحث عن المنتجات...</div>
        ) : candidateProducts.length === 0 ? (
          <div className="py-8 text-center text-xs text-brand-muted">لا توجد منتجات إضافية مطابقة للبحث.</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {candidateProducts.map((p) => {
              const eligibility = isProductSelectableForSlider(p);
              const storeName = typeof p.storeId === 'object' ? p.storeId?.name || 'متجر' : 'متجر';
              const thumb = p.images?.[0] || '';
              const disabled = !eligibility.ok || items.length >= maxItems;

              return (
                <div
                  key={p._id}
                  className="rounded-xl border border-brand-border bg-brand-surface/30 p-3 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-10 h-10 rounded-lg border border-brand-border bg-white overflow-hidden shrink-0 flex items-center justify-center text-[10px] text-brand-muted">
                      {thumb ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img src={thumb} alt={p.title || ''} className="w-full h-full object-cover" />
                      ) : (
                        'سَدِيم'
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-black text-brand-dark truncate">
                        {p.title || p.name}
                      </div>
                      <div className="text-[11px] text-brand-muted truncate">
                        {storeName} · {getPriceText(p)}
                        {!eligibility.ok && ` · ${eligibility.reason}`}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => handleAddProduct(p)}
                    className="h-8 px-3 rounded-lg bg-brand-primary-soft text-brand-primary-hover hover:bg-brand-primary hover:text-white text-xs font-bold inline-flex items-center gap-1 disabled:opacity-40 transition-colors cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>إضافة</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

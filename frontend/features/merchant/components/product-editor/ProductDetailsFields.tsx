'use client';

import type { CategoryItem } from '@/features/store/services/taxonomy.service';
import type { ProductEditorMode } from '../../types/product-studio.types';

interface Props {
  mode: ProductEditorMode;
  isRestaurantStore?: boolean;
  title: string;
  setTitle: (value: string) => void;
  categoryId: string;
  onCategoryChange: (value: string) => void;
  categories: CategoryItem[];
  isLoadingCategories: boolean;
  isCategoriesError: boolean;
  onRetryCategories: () => void;
  description: string;
  setDescription: (value: string) => void;
}

export function ProductDetailsFields({
  mode, isRestaurantStore = false, title, setTitle, categoryId, onCategoryChange, categories,
  isLoadingCategories, isCategoriesError, onRetryCategories, description, setDescription,
}: Props) {
  return (
    <>
      {/* Desktop 2-Column Inline Row: Title & Category Dropdown */}
      <div className={isRestaurantStore ? 'grid grid-cols-1 gap-4' : 'grid grid-cols-1 md:grid-cols-2 gap-4'}>
        {/* Product Title */}
        <div>
          <label htmlFor="product-title" className="text-xs font-bold text-brand-dark block mb-1.5">
            {mode === 'create' ? 'اسم المنتج' : 'اسم الصنف'} <span className="text-red-500">*</span>
          </label>
          <input
            id="product-title"
            type="text"
            required
            maxLength={160}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={
              mode === 'edit'
                ? 'مثال: فستان سهرة حرير كحلي'
                : undefined
            }
            className="w-full h-11 px-3.5 text-xs font-bold rounded-xl border border-brand-border bg-brand-surface-alt text-brand-dark placeholder:text-brand-subtle focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary transition-all"
          />
        </div>

        {/* Unified Category Selection Dropdown (Hidden for restaurant stores) */}
        {!isRestaurantStore && (
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="product-category" className="text-xs font-bold text-brand-dark">
              {mode === 'create' ? 'القسم' : 'قسم الصنف'} <span className="text-red-500">*</span>
            </label>
          </div>
          {isLoadingCategories ? (
            <p role="status" className="min-h-11 flex items-center text-xs text-brand-muted">جارٍ تحميل الأقسام...</p>
          ) : isCategoriesError ? (
            <div role="alert" className="text-xs text-red-700">
              <p>تعذر تحميل الأقسام. بقيت بيانات المنتج كما هي.</p>
              <button type="button" onClick={onRetryCategories} className="min-h-11 px-3 font-bold underline focus-visible:outline-2 focus-visible:outline-brand-primary">إعادة المحاولة</button>
            </div>
          ) : categories.length === 0 ? (
            <div role="status" className="text-xs text-brand-muted">
              <p>لا توجد أقسام متاحة حالياً.</p>
              <button type="button" onClick={onRetryCategories} className="min-h-11 px-3 font-bold underline focus-visible:outline-2 focus-visible:outline-brand-primary">إعادة المحاولة</button>
            </div>
          ) : (
            <div className="relative">
              <select
                id="product-category"
                value={categoryId}
                onChange={(e) => onCategoryChange(e.target.value)}
                className="w-full h-11 px-3.5 text-xs font-bold rounded-xl border border-brand-border bg-brand-surface-alt text-brand-dark focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary transition-all appearance-none cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {!categories.some((c) => c._id === categoryId) && (
                  <option value={categoryId}>{categoryId ? 'القسم المحدد غير متاح، اختر قسماً آخر' : 'اختر القسم'}</option>
                )}
                {categories.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.title}
                  </option>
                ))}
              </select>
              <div className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none text-brand-muted text-xs">
                ▼
              </div>
            </div>
          )}
        </div>
        )}
      </div>

      {/* Description */}
      <div>
        <label htmlFor="product-description" className="text-xs font-bold text-brand-dark block mb-1.5">
          {mode === 'create' ? 'الوصف' : 'وصف الصنف والمواصفات'} <span className="text-brand-muted text-[10px]">(اختياري)</span>
        </label>
        <textarea
          id="product-description"
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder={mode === 'edit' ? 'اكتب تفاصيل القماش، الحجم، المنشأ، أو طريقة الاستخدام لمساعدة الزبون على اتخاذ القرار...' : undefined}
          className="w-full p-3.5 text-xs font-medium rounded-xl border border-brand-border bg-brand-surface-alt text-brand-dark placeholder:text-brand-subtle focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary transition-all resize-none"
        />
      </div>

    </>
  );
}

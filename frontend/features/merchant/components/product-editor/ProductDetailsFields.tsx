'use client';

import type { CategoryItem } from '@/features/store/services/taxonomy.service';
import type { ProductEditorMode } from '../../types/product-studio.types';

interface Props {
  mode: ProductEditorMode;
  title: string;
  setTitle: (value: string) => void;
  categoryId: string;
  onCategoryChange: (value: string) => void;
  categories: CategoryItem[];
  isLoadingCategories: boolean;
  isCategoriesError: boolean;
  onRetryCategories: () => void;
  hasOptions: boolean;
  description: string;
  setDescription: (value: string) => void;
}

export function ProductDetailsFields({
  mode, title, setTitle, categoryId, onCategoryChange, categories,
  isLoadingCategories, isCategoriesError, onRetryCategories, hasOptions, description, setDescription,
}: Props) {
  return (
    <>
      {/* Desktop 2-Column Inline Row: Title & Category Dropdown */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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

        {/* Unified Category Selection Dropdown */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="product-category" className="text-xs font-bold text-brand-dark">
              {mode === 'create' ? 'القسم' : 'قسم الصنف'} <span className="text-red-500">*</span>
            </label>
            {mode === 'edit' && hasOptions && (
              <span className="text-[10px] text-amber-700 font-bold bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200/60">
                لتغيير القسم، يرجى حذف الخيارات أدناه أولاً
              </span>
            )}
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
                disabled={hasOptions}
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
          {hasOptions ? (
            <p className="text-[10px] text-amber-700 font-bold mt-1">
              لتغيير القسم، يرجى حذف الخيارات والتوليفات أولاً.
            </p>
          ) : mode === 'edit' ? (
            <p className="text-[10px] text-brand-muted mt-1">
              يحدد القسم تلقائياً الخيارات والصفات المتاحة لهذا الصنف وفق قاعدة بيانات سَدِيم.
            </p>
          ) : null}
        </div>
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

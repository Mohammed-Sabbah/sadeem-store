'use client';

import { ProductSelect } from './ProductSelect';
import type { CategoryItem } from '@/features/store/services/taxonomy.service';

interface Props {
  isRestaurantStore?: boolean;
  title: string;
  setTitle: (value: string) => void;
  categoryId: string;
  onCategoryChange: (value: string) => void;
  categories: CategoryItem[];
  isLoadingCategories: boolean;
  isCategoriesError: boolean;
  onRetryCategories: () => void;
  sectionField: React.ReactNode;
  description: string;
  setDescription: (value: string) => void;
}

export function ProductDetailsFields({
  isRestaurantStore = false, title, setTitle, categoryId, onCategoryChange, categories,
  isLoadingCategories, isCategoriesError, onRetryCategories, sectionField, description, setDescription,
}: Props) {
  return (
    <>
      {/* Desktop 2-Column Inline Row: Title & Category Dropdown */}
      <div className={isRestaurantStore ? 'grid grid-cols-1 gap-4' : 'grid grid-cols-1 md:grid-cols-2 gap-4'}>
        {/* Product Title */}
        <div>
          <label htmlFor="product-title" className="text-xs font-bold text-brand-dark block mb-1.5">
            اسم المنتج <span className="text-red-500">*</span>
          </label>
          <input
            id="product-title"
            type="text"
            required
            maxLength={160}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full h-11 px-3.5 text-xs font-bold rounded-xl border border-brand-border bg-brand-surface-alt text-brand-dark placeholder:text-brand-subtle focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary transition-all"
          />
        </div>

        {/* Unified Category Selection Dropdown (Hidden for restaurant stores) */}
        {!isRestaurantStore && (
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="product-category" className="text-xs font-bold text-brand-dark">
              التصنيف في سديم <span className="text-red-500">*</span>
            </label>
          </div>
          {isLoadingCategories ? (
            <p role="status" className="min-h-11 flex items-center text-xs text-brand-muted">جارٍ تحميل التصنيفات...</p>
          ) : isCategoriesError ? (
            <div role="alert" className="text-xs text-red-700">
              <p>تعذر تحميل التصنيفات. بقيت بيانات المنتج كما هي.</p>
              <button type="button" onClick={onRetryCategories} className="min-h-11 px-3 font-bold underline focus-visible:outline-2 focus-visible:outline-brand-primary">إعادة المحاولة</button>
            </div>
          ) : categories.length === 0 ? (
            <div role="status" className="text-xs text-brand-muted">
              <p>لا توجد تصنيفات متاحة حالياً.</p>
              <button type="button" onClick={onRetryCategories} className="min-h-11 px-3 font-bold underline focus-visible:outline-2 focus-visible:outline-brand-primary">إعادة المحاولة</button>
            </div>
          ) : (
            <ProductSelect id="product-category" hint="يساعد الزبائن في العثور على المنتج في سديم."
              value={categoryId} onChange={e => onCategoryChange(e.target.value)}>
                {!categories.some((c) => c._id === categoryId) && (
                  <option value={categoryId}>{categoryId ? 'التصنيف المحدد غير متاح، اختر تصنيفًا آخر' : 'اختر التصنيف'}</option>
                )}
                {categories.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.title}
                  </option>
                ))}
            </ProductSelect>
          )}
        </div>
        )}
      </div>

      {sectionField}

      {/* Description */}
      <div>
        <label htmlFor="product-description" className="text-xs font-bold text-brand-dark block mb-1.5">
          وصف المنتج <span className="text-brand-muted text-[10px]">(اختياري)</span>
        </label>
        <textarea
          id="product-description"
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="اكتب وصفًا مختصرًا للمنتج"
          className="w-full p-3.5 text-xs font-medium rounded-xl border border-brand-border bg-brand-surface-alt text-brand-dark placeholder:text-brand-subtle focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary transition-all resize-none"
        />
      </div>

    </>
  );
}

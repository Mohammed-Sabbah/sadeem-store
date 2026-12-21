'use client';

import React from 'react';
import { RESTAURANT_FOOD_SLUG } from '@/shared/lib/restaurantCategory';
import Link from 'next/link';
import { CategoryImage } from '@/components/ui/CategoryImage';
import type { AdminCategoryAttribute, AdminCategoryItem } from '../types/admin.types';

interface AdminCategoryGridProps {
  categories: AdminCategoryItem[];
  onEdit: (category: AdminCategoryItem) => void;
  onDelete: (categoryId: string, title: string) => void;
  onToggleActive: (category: AdminCategoryItem) => void;
  isBusy?: boolean;
}

function getArabicType(type?: string): string {
  switch (type) {
    case 'Number':
      return 'رقم';
    case 'Boolean':
      return 'منطقي (نعم / لا)';
    default:
      return 'نص';
  }
}

export const AdminCategoryGrid: React.FC<AdminCategoryGridProps> = ({
  categories,
  onEdit,
  onDelete,
  onToggleActive,
  isBusy = false,
}) => {
  if (categories.length === 0) {
    return (
      <div className="text-center py-20 px-4 bg-brand-surface/30 rounded-2xl border border-brand-border">
        <div className="w-14 h-14 rounded-2xl bg-brand-card border border-brand-border text-brand-muted flex items-center justify-center mx-auto mb-3.5 shadow-2xs text-xl">
          📂
        </div>
        <h3 className="text-sm font-black text-brand-dark mb-1">لا توجد فئات مسجلة</h3>
        <p className="text-xs text-brand-muted max-w-sm mx-auto leading-relaxed">
          لم يتم العثور على أي تصنيفات في كتالوج سَدِيم. يمكنك البدء بإضافة الفئة الأولى الآن.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 font-almarai text-right">
      {categories.map((cat) => {
        const isRestaurantFood = cat.slug === RESTAURANT_FOOD_SLUG;
        const isActive = cat.isActive !== false;
        const attributes = cat.variantAttributes || [];

        return (
          <div
            key={cat._id}
            className="bg-brand-card rounded-2xl border border-brand-border p-5 space-y-4 shadow-2xs hover:border-brand-primary/40 transition-all flex flex-col justify-between"
          >
            {/* Top Info */}
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-xl border border-brand-border bg-brand-surface overflow-hidden shrink-0">
                    <CategoryImage src={cat.image} />
                  </div>
                  <div className="space-y-0.5 min-w-0">
                    <h3 className="text-base font-black text-brand-dark truncate m-0">
                      {cat.title}
                      {isRestaurantFood && <span className="ms-2 text-xs font-bold text-brand-primary">خاصة بالمطاعم</span>}
                    </h3>
                    <span className="text-[11px] font-mono font-medium text-brand-muted/80 block dir-ltr text-right truncate">
                      /{cat.slug}
                    </span>
                  </div>
                </div>

                {/* Status Toggle Switch */}
                <div className="flex items-center gap-2 shrink-0">
                  <span className={`text-[10px] font-bold ${isActive ? 'text-brand-trust' : 'text-brand-muted'}`}>
                    {isActive ? 'نشط' : 'معطل'}
                  </span>
                  <button
                    type="button"
                    onClick={() => onToggleActive(cat)}
                    disabled={isBusy || isRestaurantFood}
                    className={`w-10 h-5.5 inline-flex items-center rounded-full p-0.5 transition-colors cursor-pointer active:scale-95 disabled:opacity-40 ${
                      isActive ? 'bg-brand-trust justify-start' : 'bg-brand-border justify-end'
                    }`}
                    title={isRestaurantFood ? 'فئة محمية للمطاعم' : isActive ? 'تعطيل الفئة' : 'تفعيل الفئة'}
                  >
                    <span className="w-4.5 h-4.5 rounded-full bg-brand-card shadow-2xs" />
                  </button>
                </div>
              </div>

              {/* Variant Attributes & Values */}
              <div className="pt-3 border-t border-brand-border/40 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-brand-dark">
                    خصائص المتغيرات ({attributes.length})
                  </span>
                </div>

                {attributes.length === 0 ? (
                  <span className="text-[11px] text-brand-muted block py-1">
                    صنف قياسي موحد بدون خصائص متغيرات
                  </span>
                ) : (
                  <div className="space-y-2">
                    {attributes.map((attr: AdminCategoryAttribute, idx: number) => {
                      const typeArabic = getArabicType(attr.type);
                      const values = Array.isArray(attr.values) ? attr.values : [];

                      return (
                        <div
                          key={idx}
                          className="p-2.5 rounded-xl bg-brand-surface/70 border border-brand-border/60 space-y-1.5"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-black text-brand-dark">
                              {attr.name}
                            </span>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-brand-card text-brand-muted border border-brand-border">
                              {typeArabic}
                            </span>
                          </div>

                          {values.length > 0 ? (
                            <div className="flex items-center gap-1 flex-wrap pt-0.5">
                              {values.slice(0, 5).map((v: string, vIdx: number) => (
                                <span
                                  key={vIdx}
                                  className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-brand-card text-brand-dark border border-brand-border/80"
                                >
                                  {v}
                                </span>
                              ))}
                              {values.length > 5 && (
                                <span className="text-[10px] font-bold text-brand-primary px-1">
                                  +{values.length - 5} خيارات
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-[10px] text-brand-muted block">
                              خيارات حرة للتاجر عند الإضافة
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Bottom Actions */}
            <div className="pt-3 border-t border-brand-border/60 flex items-center justify-between gap-2">
              <Link
                href={`/admin/products?categoryId=${cat._id}`}
                className="text-[11px] font-bold text-brand-muted hover:text-brand-primary transition-colors inline-flex items-center gap-1"
                title="استعراض الأصناف المرتبطة بهذه الفئة"
              >
                <span>أصناف الفئة</span>
                <span className="text-[10px]">↗</span>
              </Link>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onEdit(cat)}
                  disabled={isBusy}
                  className="px-3 py-1.5 rounded-xl border border-brand-border text-xs font-bold text-brand-dark hover:bg-brand-surface active:scale-95 transition-all cursor-pointer disabled:opacity-40"
                >
                  تعديل
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(cat._id, cat.title)}
                  disabled={isBusy || isRestaurantFood}
                  className="px-3 py-1.5 rounded-xl border border-brand-border text-xs font-bold text-brand-muted hover:text-red-600 hover:bg-red-50 hover:border-red-200 active:scale-95 transition-all cursor-pointer disabled:opacity-40"
                >
                  حذف
                </button>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};

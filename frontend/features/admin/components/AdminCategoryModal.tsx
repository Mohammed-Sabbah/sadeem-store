'use client';

import React, { useState, useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/components/ui/toast';
import { adminService } from '../services/admin.service';
import { ADMIN_QUERY_KEYS } from '../queries/useAdminQueries';
import {
  type CategoryAttributeDraft,
  cleanAttributeKey,
  validateCategoryDraft,
} from '../utils/categoryAdminUtils';
import { normalizeAttributeType } from '@/shared/lib/attributeUtils';
import type { AdminCategoryAttribute, AdminCategoryItem } from '../types/admin.types';

interface AdminCategoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: {
    title: string;
    image?: string;
    variantAttributes: Array<{ name: string; key: string; type: string; values: string[] }>;
  }) => void;
  initialCategory?: AdminCategoryItem | null;
  isSubmitting?: boolean;
}

export const AdminCategoryModal: React.FC<AdminCategoryModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  initialCategory,
  isSubmitting = false,
}) => {
  if (!isOpen) return null;

  return (
    <AdminCategoryModalContent
      key={initialCategory?._id || 'new'}
      onClose={onClose}
      onSubmit={onSubmit}
      initialCategory={initialCategory}
      isSubmitting={isSubmitting}
    />
  );
};

const AdminCategoryModalContent: React.FC<Omit<AdminCategoryModalProps, 'isOpen'>> = ({
  onClose,
  onSubmit,
  initialCategory,
  isSubmitting = false,
}) => {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [title, setTitle] = useState(() => initialCategory?.title || '');
  const [image, setImage] = useState(() => initialCategory?.image || '');
  const [attributes, setAttributes] = useState<CategoryAttributeDraft[]>(() =>
    (initialCategory?.variantAttributes || []).map((a: AdminCategoryAttribute) => ({
      name: a.name || '',
      key: a.key || '',
      type: normalizeAttributeType(a.type),
      values: Array.isArray(a.values) ? a.values : [],
    }))
  );
  const [valueInputs, setValueInputs] = useState<Record<number, string>>({});
  const [error, setError] = useState('');

  const isEdit = Boolean(initialCategory);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSubmitting, onClose]);

  const handleAddAttribute = () => {
    setAttributes((prev) => [
      ...prev,
      { name: '', key: '', type: 'string', values: [] },
    ]);
  };

  const handleRemoveAttribute = async (index: number) => {
    const targetAttr = attributes[index];
    const isPersistedAttr =
      Boolean(initialCategory?._id) &&
      Boolean(targetAttr?.key) &&
      Array.isArray(initialCategory?.variantAttributes) &&
      initialCategory.variantAttributes.some((a: AdminCategoryAttribute) => a.key === targetAttr.key);

    if (isPersistedAttr && initialCategory?._id) {
      const res = await adminService.deleteCategoryVariantAttribute(initialCategory._id, targetAttr.key);
      if (!res.success) {
        toast.error(res.message || 'تعذر حذف الخاصية');
        return;
      }
      toast.success('تم حذف الخاصية من التصنيف');
      void queryClient.invalidateQueries({ queryKey: ADMIN_QUERY_KEYS.categories });
    }

    setAttributes((prev) => prev.filter((_, i) => i !== index));
    setValueInputs((prev) => {
      const next = { ...prev };
      delete next[index];
      return next;
    });
  };

  const handleAttributeChange = (
    index: number,
    field: keyof CategoryAttributeDraft,
    val: string
  ) => {
    setAttributes((prev) => {
      const next = [...prev];
      const target = { ...next[index], [field]: val };
      if (field === 'name' && !target.key) {
        target.key = cleanAttributeKey(val);
      }
      next[index] = target as CategoryAttributeDraft;
      return next;
    });
  };

  const handleAddValue = (attrIndex: number) => {
    const raw = (valueInputs[attrIndex] || '').trim();
    if (!raw) return;

    const parts = raw
      .split(/[,،]+/)
      .map((p) => p.trim())
      .filter((p) => p.length > 0);

    setAttributes((prev) => {
      const next = [...prev];
      const current = next[attrIndex].values || [];
      const set = new Set(current);
      for (const p of parts) {
        set.add(p);
      }
      next[attrIndex] = { ...next[attrIndex], values: Array.from(set) };
      return next;
    });

    setValueInputs((prev) => ({ ...prev, [attrIndex]: '' }));
  };

  const handleRemoveValue = (attrIndex: number, valIndex: number) => {
    setAttributes((prev) => {
      const next = [...prev];
      next[attrIndex] = {
        ...next[attrIndex],
        values: (next[attrIndex].values || []).filter((_, i) => i !== valIndex),
      };
      return next;
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateCategoryDraft(title, attributes);
    if (!validation.isValid) {
      setError(validation.error || 'يرجى مراجعة بيانات الفئة');
      return;
    }

    const cleanedAttributes = attributes.map((a) => ({
      name: a.name.trim(),
      key: cleanAttributeKey(a.key || a.name),
      // Never write legacy capitalized types back to the API
      type: normalizeAttributeType(a.type),
      values: Array.isArray(a.values) ? a.values : [],
    }));

    onSubmit({
      title: title.trim(),
      image: image.trim(),
      variantAttributes: cleanedAttributes,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in select-none font-almarai"
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
    >
      <div
        className="bg-brand-card rounded-2xl max-w-xl w-full p-6 space-y-5 shadow-2xl border border-brand-border text-right relative max-h-[90vh] overflow-y-auto scrollbar-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-brand-border/60 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-brand-primary-soft text-brand-primary flex items-center justify-center font-bold text-xs">
              📂
            </div>
            <h3 className="text-base font-black text-brand-dark">
              {isEdit ? 'تعديل بيانات الفئة' : 'إضافة فئة جديدة للكتالوج'}
            </h3>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-lg text-brand-muted hover:text-brand-dark hover:bg-brand-surface flex items-center justify-center transition-colors cursor-pointer"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Category Title */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-brand-dark block">
              اسم الفئة بالعربية <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (error) setError('');
              }}
              placeholder="مثال: ملابس وأزياء، تمور ومؤونة..."
              className="w-full h-10 px-3 text-xs font-medium rounded-xl border border-brand-border bg-brand-surface text-brand-dark placeholder:text-brand-muted/60 focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary transition-all"
            />
          </div>

          {/* Category Image URL & Preset Picker */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-brand-dark block">
              صورة التصنيف (اختياري — رابط أو اختيار سريع)
            </label>
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl border border-brand-border bg-brand-surface overflow-hidden shrink-0 flex items-center justify-center text-[11px] text-brand-muted">
                {image.trim() ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={image.trim()} alt="" className="w-full h-full object-cover" />
                ) : (
                  'تلقائي'
                )}
              </div>
              <input
                type="text"
                dir="ltr"
                value={image}
                onChange={(e) => setImage(e.target.value)}
                placeholder="/images/seed/olive-oil.png أو https://..."
                className="flex-1 h-10 px-3 text-xs font-medium rounded-xl border border-brand-border bg-brand-surface text-brand-dark placeholder:text-brand-muted/60 focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary transition-all text-left"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              {[
                { label: 'طاقة', src: '/images/seed/power-station.png' },
                { label: 'مؤونة', src: '/images/seed/olive-oil.png' },
                { label: 'أزياء', src: '/images/seed/hoodie-olive.png' },
                { label: 'منزل', src: '/images/seed/lantern.webp' },
                { label: 'خزف', src: '/images/seed/platter.webp' },
                { label: 'شبكات', src: '/canaan_router_4g_1788788459540.jpg' },
              ].map((preset) => (
                <button
                  key={preset.src}
                  type="button"
                  onClick={() => setImage(preset.src)}
                  className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                    image === preset.src
                      ? 'bg-brand-primary-soft border-brand-primary text-brand-primary'
                      : 'bg-brand-surface border-brand-border text-brand-muted hover:text-brand-dark'
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={preset.src} alt="" className="w-4 h-4 rounded object-cover" />
                  <span>{preset.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Variant Attributes Builder */}
          <div className="space-y-2 pt-2 border-t border-brand-border/60">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-brand-dark block">
                  خصائص المتغيرات (Variant Attributes)
                </span>
                <span className="text-[10px] text-brand-muted block">
                  خصائص الفئة وقيم مقترحة للتاجر، مع إمكانية إدخال قيم أخرى عند إضافة المنتجات
                </span>
              </div>

              <button
                type="button"
                onClick={handleAddAttribute}
                className="px-2.5 py-1 rounded-lg border border-brand-border bg-brand-surface hover:bg-brand-card text-[11px] font-bold text-brand-dark transition-colors cursor-pointer active:scale-95"
              >
                + إضافة خاصية
              </button>
            </div>

            {attributes.length === 0 ? (
              <div className="p-4 rounded-xl bg-brand-surface/40 border border-brand-border/60 text-center text-[11px] text-brand-muted">
                لا توجد خصائص محددة بعد. يمكنك إضافة أبعاد كـ «اللون» أو «المقاس» لتنظيم خيارات التجار.
              </div>
            ) : (
              <div className="space-y-3">
                {attributes.map((attr, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 rounded-xl bg-brand-surface/60 border border-brand-border space-y-2.5"
                  >
                    {/* Top Definition Row */}
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <input
                        type="text"
                        value={attr.name}
                        onChange={(e) => handleAttributeChange(idx, 'name', e.target.value)}
                        placeholder="اسم الخاصية (مثال: اللون، المقاس)"
                        className="flex-1 h-9 px-2.5 text-xs font-medium rounded-lg border border-brand-border bg-brand-card text-brand-dark focus:outline-none focus:ring-1 focus:ring-brand-primary"
                      />

                      <input
                        type="text"
                        value={attr.key}
                        onChange={(e) => handleAttributeChange(idx, 'key', e.target.value)}
                        placeholder="المفتاح (color)"
                        className="w-full sm:w-28 h-9 px-2.5 text-xs font-mono font-medium rounded-lg border border-brand-border bg-brand-card text-brand-dark focus:outline-none focus:ring-1 focus:ring-brand-primary"
                      />

                      <select
                        value={attr.type}
                        onChange={(e) => handleAttributeChange(idx, 'type', e.target.value)}
                        className="w-full sm:w-36 h-9 px-2 text-xs font-bold rounded-lg border border-brand-border bg-brand-card text-brand-dark cursor-pointer focus:outline-none focus:ring-1 focus:ring-brand-primary"
                      >
                        <option value="string">نص (خيارات أو كتابة)</option>
                        <option value="number">رقم (أبعاد وأوزان)</option>
                        <option value="boolean">منطقي (نعم / لا)</option>
                      </select>

                      <button
                        type="button"
                        onClick={() => handleRemoveAttribute(idx)}
                        className="w-9 h-9 rounded-lg border border-brand-border text-brand-muted hover:text-red-600 hover:bg-red-50 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                        title="حذف الخاصية"
                      >
                        ✕
                      </button>
                    </div>

                    {/* Predefined Values Manager */}
                    <div className="pt-2 border-t border-brand-border/40 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-brand-dark">
                          القيم المقترحة للتاجر ({attr.values?.length || 0}):
                        </span>
                        <span className="text-[10px] text-brand-muted">
                          اضغط Enter أو زر الإضافة
                        </span>
                      </div>

                      {/* Values Pills & Input */}
                      <div className="p-2 rounded-lg bg-brand-card border border-brand-border flex flex-wrap items-center gap-1.5 min-h-[38px]">
                        {(attr.values || []).map((val, vIdx) => (
                          <span
                            key={vIdx}
                            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-brand-surface text-brand-dark border border-brand-border text-xs font-bold"
                          >
                            <span>{val}</span>
                            <button
                              type="button"
                              onClick={() => handleRemoveValue(idx, vIdx)}
                              className="text-brand-muted hover:text-red-600 transition-colors cursor-pointer text-[10px]"
                              title="حذف القيمة"
                            >
                              ✕
                            </button>
                          </span>
                        ))}

                        <div className="flex items-center gap-1 flex-1 min-w-[150px]">
                          <input
                            type="text"
                            placeholder="أضف قيمة (مثال: أحمر، أسود، XL)..."
                            value={valueInputs[idx] || ''}
                            onChange={(e) =>
                              setValueInputs((prev) => ({ ...prev, [idx]: e.target.value }))
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleAddValue(idx);
                              }
                            }}
                            className="flex-1 text-xs px-2 py-1 bg-transparent text-brand-dark placeholder:text-brand-muted/50 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => handleAddValue(idx)}
                            className="px-2.5 py-1 text-[11px] font-bold rounded-md bg-brand-surface border border-brand-border text-brand-primary hover:bg-brand-primary hover:text-white transition-colors cursor-pointer shrink-0"
                          >
                            + إضافة
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {error && <p className="text-xs font-bold text-red-600 pt-1">{error}</p>}

          {/* Footer Actions */}
          <div className="flex items-center gap-2 pt-3 border-t border-brand-border/60">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="flex-1 h-10 rounded-xl border border-brand-border text-xs font-bold text-brand-dark hover:bg-brand-surface active:scale-95 transition-all cursor-pointer disabled:opacity-50"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 h-10 rounded-xl bg-brand-primary text-white text-xs font-black hover:bg-brand-primary-hover active:scale-95 transition-all cursor-pointer shadow-xs disabled:opacity-50"
            >
              {isSubmitting ? 'جارٍ الحفظ...' : isEdit ? 'تحديث الفئة' : 'إضافة الفئة'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

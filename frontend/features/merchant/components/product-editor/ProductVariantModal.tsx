'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Drawer } from '@/components/ui/drawer';
import { Button } from '@/components/ui/button';
import type { CategoryVariantAttribute } from '@/features/store/services/taxonomy.service';
import type { VariantRowState } from '../../types/product-studio.types';
import { getAttributeKey, getAttributeDisplayName, normalizeAttributeType } from '@/shared/lib/attributeUtils';

interface ProductVariantModalProps {
  isOpen: boolean;
  onClose: () => void;
  requiredKeys: string[];
  categoryAttributes: CategoryVariantAttribute[];
  selectedAttributeValues: Record<string, string[]>;
  existingRows: VariantRowState[];
  images: string[];
  defaultPrice: number | '';
  defaultCompareAtPrice?: number | '';
  defaultStock: number | '';
  onAddVariant: (
    attributes: Record<string, string>,
    price: number | '',
    stock: number | '',
    image?: string,
    compareAtPrice?: number | ''
  ) => boolean;
}

export function ProductVariantModal({
  isOpen,
  onClose,
  requiredKeys,
  categoryAttributes,
  selectedAttributeValues,
  existingRows,
  images,
  defaultPrice,
  defaultCompareAtPrice = '',
  defaultStock,
  onAddVariant,
}: ProductVariantModalProps) {
  const formId = useId();
  const contentRef = useRef<HTMLDivElement>(null);
  const [attributes, setAttributes] = useState<Record<string, string>>({});
  const [price, setPrice] = useState<number | ''>(defaultPrice);
  const [compareAtPrice, setCompareAtPrice] = useState<number | ''>(defaultCompareAtPrice);
  const [stock, setStock] = useState<number | ''>(defaultStock);
  const [image, setImage] = useState<string | undefined>(undefined);
  const [customInputMode, setCustomInputMode] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!isOpen) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dialog = contentRef.current?.closest<HTMLElement>('[role=dialog]');
    const focusable = () => Array.from(dialog?.querySelectorAll<HTMLElement>(
      'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'
    ) ?? []).filter((element) => element.getClientRects().length > 0);
    focusable()[0]?.focus();
    const trapFocus = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;
      const elements = focusable();
      if (!elements.length) return;
      const first = elements[0];
      const last = elements[elements.length - 1];
      if (event.shiftKey && (document.activeElement === first || !dialog?.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !dialog?.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', trapFocus);
    return () => {
      document.removeEventListener('keydown', trapFocus);
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  // Check if current combination is a duplicate
  const isDuplicate =
    requiredKeys.length > 0 &&
    requiredKeys.every((k) => attributes[k] && attributes[k].trim()) &&
    existingRows.some((row) =>
      requiredKeys.every(
        (k) =>
          String(row.attributes[k] || '').trim().toLowerCase() ===
          String(attributes[k] || '').trim().toLowerCase()
      )
    );

  const hasInvalidCompareAt =
    compareAtPrice !== '' &&
    price !== '' &&
    Number(compareAtPrice) <= Number(price);

  // Custom values follow the category attribute type (same rules as the option picker):
  // string 1..80 trimmed, finite number, or boolean (true/false/نعم/لا).
  const getAttributeValueError = (attrKey: string, rawValue: string): string | null => {
    const value = rawValue.trim();
    if (!value) return 'أدخل قيمة.';
    const definition = categoryAttributes.find((a) => getAttributeKey(a) === attrKey);
    const type = normalizeAttributeType(definition?.type);
    if (type === 'number') {
      return Number.isFinite(Number(value)) ? null : 'هذا الخيار يقبل أرقاماً فقط (مثال: 42 أو 10.5).';
    }
    if (type === 'boolean') {
      const lowered = value.toLowerCase();
      return lowered === 'true' || lowered === 'false' || value === 'نعم' || value === 'لا'
        ? null
        : 'هذا الخيار يقبل نعم أو لا فقط.';
    }
    return value.length <= 80 ? null : 'الحد الأقصى ٨٠ حرفاً للقيمة الواحدة.';
  };

  const canSubmit =
    requiredKeys.length > 0 &&
    requiredKeys.every((k) => attributes[k] && attributes[k].trim() && !getAttributeValueError(k, attributes[k])) &&
    price !== '' &&
    Number(price) > 0 &&
    !hasInvalidCompareAt &&
    stock !== '' &&
    Number(stock) >= 0 &&
    !isDuplicate;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    const success = onAddVariant(attributes, price, stock, image, compareAtPrice);
    if (success) {
      onClose();
    }
  };

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title="إضافة توليفة واحدة"
      size="md"
      footer={
        <div className="grid grid-cols-2 gap-2">
          <Button type="submit" form={formId} size="sm" disabled={!canSubmit} className="min-h-11 whitespace-normal">إضافة الصنف للجدول</Button>
          <Button type="button" variant="secondary" size="sm" onClick={onClose} className="min-h-11">إلغاء</Button>
        </div>
      }
    >
      <div ref={contentRef}>
        <form id={formId} onSubmit={handleSubmit} className="space-y-4">
          {/* Attributes Selectors */}
          <div className="space-y-3">
            {requiredKeys.map((key, keyIndex) => {
              const catDef = categoryAttributes.find((a) => getAttributeKey(a) === key);
              const allKnownValues = Array.from(
                new Set([
                  ...(catDef?.values || []),
                  ...(selectedAttributeValues[key] || []),
                  ...existingRows.map((r) => r.attributes[key]).filter(Boolean),
                ].map((v) => v.trim()))
              ).filter(Boolean);

              const currentVal = attributes[key] || '';
              const isCustom = customInputMode[key] || false;
              const isNumberType = normalizeAttributeType(catDef?.type) === 'number';

              return (
                <div key={key} className="space-y-1.5">
                  <label htmlFor={`${formId}-${key}`} className="text-xs font-bold text-brand-dark flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <span className="w-4 h-4 rounded-full bg-brand-primary/10 text-brand-primary text-[10px] font-black flex items-center justify-center">
                        {keyIndex + 1}
                      </span>
                      <span>{getAttributeDisplayName(key)}</span>
                    </span>
                  </label>

                  {/* Dropdown */}
                  <div className="relative">
                    <select
                      id={`${formId}-${key}`}
                      value={isCustom ? '__CUSTOM__' : currentVal}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === '__CUSTOM__') {
                          setCustomInputMode((prev) => ({ ...prev, [key]: true }));
                          setAttributes((prev) => ({ ...prev, [key]: '' }));
                        } else {
                          setCustomInputMode((prev) => ({ ...prev, [key]: false }));
                          setAttributes((prev) => ({ ...prev, [key]: val }));
                        }
                      }}
                      className="w-full min-h-11 px-3 text-xs font-bold rounded-xl border border-brand-border/80 bg-white text-brand-dark focus:outline-none focus:ring-1 focus:ring-brand-primary cursor-pointer appearance-none"
                    >
                      <option value="">-- اختر {getAttributeDisplayName(key)} --</option>
                      {allKnownValues.map((val) => (
                        <option key={val} value={val}>
                          {val}
                        </option>
                      ))}
                      <option value="__CUSTOM__">كتابة قيمة مخصصة أخرى...</option>
                    </select>
                    <div className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none text-brand-muted text-xs">
                      <ChevronDown aria-hidden="true" size={16} />
                    </div>
                  </div>

                  {/* Custom Input */}
                  {isCustom && (
                    <div className="pt-1 animate-in fade-in">
                      <input
                        type={isNumberType ? 'number' : 'text'}
                        maxLength={isNumberType ? undefined : 80}
                        aria-label={`قيمة مخصصة لـ ${getAttributeDisplayName(key)}`}
                        placeholder={
                          isNumberType
                            ? `أدخل رقماً لـ ${getAttributeDisplayName(key)}...`
                            : `اكتب قيمة جديدة لـ ${getAttributeDisplayName(key)}...`
                        }
                        value={currentVal}
                        onChange={(e) =>
                          setAttributes((prev) => ({ ...prev, [key]: e.target.value }))
                        }
                        className="w-full min-h-11 px-3 text-xs font-medium rounded-xl border border-brand-border/80 bg-brand-canvas/40 text-brand-dark focus:bg-white focus:outline-none focus:ring-1 focus:ring-brand-primary"
                      />
                      {currentVal.trim() && getAttributeValueError(key, currentVal) && (
                        <p className="pt-1 text-xs text-red-600">{getAttributeValueError(key, currentVal)}</p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Price, CompareAtPrice & Stock */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
            <div className="space-y-1.5">
              <label htmlFor={`${formId}-price`} className="text-xs font-bold text-brand-dark">السعر (₪) *</label>
              <div className="relative">
                <input id={`${formId}-price`}
                  type="number"
                  min="0.01"
                  step="0.01"
                  placeholder="0.00"
                  value={price}
                  onChange={(e) => setPrice(e.target.value === '' ? '' : parseFloat(e.target.value))}
                  className="w-full min-h-11 px-3 pl-7 text-xs font-bold rounded-xl border border-brand-border/80 bg-white text-brand-dark focus:outline-none focus:ring-1 focus:ring-brand-primary"
                  required
                />
                <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-brand-muted">
                  ₪
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor={`${formId}-compare`} className="text-xs font-bold text-brand-dark">قبل الخصم (₪)</label>
              <div className="relative">
                <input id={`${formId}-compare`}
                  type="number"
                  min="0.01"
                  step="0.01"
                  placeholder="اختياري"
                  value={compareAtPrice}
                  onChange={(e) => setCompareAtPrice(e.target.value === '' ? '' : parseFloat(e.target.value))}
                  className="w-full min-h-11 px-3 pl-7 text-xs font-bold rounded-xl border border-brand-border/80 bg-white text-brand-dark focus:outline-none focus:ring-1 focus:ring-brand-primary tabular-nums"
                />
                <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-brand-muted">
                  ₪
                </span>
              </div>
              {hasInvalidCompareAt && (
                <p className="text-[10px] font-bold text-red-600">
                  يجب أن يكون أكبر من السعر
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor={`${formId}-stock`} className="text-xs font-bold text-brand-dark">المخزون *</label>
              <input id={`${formId}-stock`}
                type="number"
                min="0"
                step="1"
                placeholder="0"
                value={stock}
                onChange={(e) => setStock(e.target.value === '' ? '' : parseInt(e.target.value, 10))}
                className="w-full min-h-11 px-3 text-xs font-bold rounded-xl border border-brand-border/80 bg-white text-brand-dark focus:outline-none focus:ring-1 focus:ring-brand-primary"
                required
              />
            </div>
          </div>

          {/* Optional Image Picker */}
          {images.length > 0 && (
            <div className="space-y-1.5 pt-1">
              <label className="text-xs font-bold text-brand-dark">صورة الصنف (اختياري)</label>
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                <button
                  type="button"
                  aria-pressed={!image}
                  onClick={() => setImage(undefined)}
                  className={`w-11 h-11 rounded-lg border text-[10px] font-bold shrink-0 flex items-center justify-center cursor-pointer ${
                    !image
                      ? 'border-brand-primary bg-brand-primary/10 text-brand-primary'
                      : 'border-brand-border bg-brand-canvas text-brand-muted'
                  }`}
                >
                  تلقائي
                </button>
                {images.map((imgUrl, i) => (
                  <button
                    key={i}
                    type="button"
                    aria-label={`اختيار الصورة ${i + 1}`}
                    aria-pressed={image === imgUrl}
                    onClick={() => setImage(imgUrl)}
                    className={`relative w-11 h-11 rounded-lg overflow-hidden border-2 shrink-0 cursor-pointer ${
                      image === imgUrl
                        ? 'border-brand-primary ring-2 ring-brand-primary/20'
                        : 'border-brand-border hover:border-brand-primary/50'
                    }`}
                  >
                    <img src={imgUrl} alt="" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Duplicate warning */}
          {isDuplicate && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold flex items-center gap-2">
              <span>⚠️</span>
              <span>هذه التوليفة موجودة بالفعل في جدول الأصناف!</span>
            </div>
          )}

        </form>
      </div>
    </Drawer>
  );
}

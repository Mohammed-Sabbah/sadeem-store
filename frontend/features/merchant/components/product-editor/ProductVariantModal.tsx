'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Autocomplete, Button as AriaButton, Input, Label, ListBox, ListBoxItem, Popover, SearchField, Select, SelectValue, useFilter } from 'react-aria-components';
import { Drawer } from '@/components/ui/drawer';
import { Button } from '@/components/ui/button';
import type { CategoryVariantAttribute } from '@/features/store/services/taxonomy.service';
import type { VariantRowState } from '../../types/product-studio.types';
import { ColorSwatch } from '@/components/ui/ColorSwatch';
import { getAttributeKey, getAttributeDisplayName, isColorAttribute, normalizeAttributeType } from '@/shared/lib/attributeUtils';

interface ProductVariantModalProps {
  isOpen: boolean;
  onClose: () => void;
  requiredKeys: string[];
  chooseMealKeys?: boolean;
  categoryAttributes: CategoryVariantAttribute[];
  selectedAttributeValues: Record<string, string[]>;
  existingRows: VariantRowState[];
  images: string[];
  defaultPrice: number | '';
  defaultCompareAtPrice?: number | '';
  defaultStock: number | '';
  isRestaurantStore: boolean;
  onAddVariant: (
    attributes: Record<string, string>,
    price: number | '',
    stock: number | '',
    image?: string,
    compareAtPrice?: number | ''
  ) => boolean;
}

/**
 * Single-value attribute picker using the same React Aria pattern as the main
 * option picker: searchable popover and a custom-value field
 * inside the popover (no separate custom-input mode step).
 */
function AttributeSingleSelect({ id, name, index, values, value, isColor, isNumberType, onChange, validateValue }: {
  id: string;
  name: string;
  index: number;
  values: string[];
  value: string;
  isColor: boolean;
  isNumberType: boolean;
  onChange: (value: string) => void;
  validateValue: (raw: string) => string | null;
}) {
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState('');
  const { contains } = useFilter({ sensitivity: 'base' });
  const customError = custom.trim() ? validateValue(custom) : null;
  const duplicate = values.find((item) => item.trim().toLowerCase() === custom.trim().toLowerCase());
  const canAdd = custom.trim().length > 0 && !customError;

  const addCustom = () => {
    if (customError) return;
    if (duplicate) {
      onChange(duplicate);
      setCustom('');
      setOpen(false);
      return;
    }
    if (!canAdd) return;
    const trimmed = custom.trim();
    onChange(isNumberType ? String(Number(trimmed)) : trimmed);
    setCustom('');
    setOpen(false);
  };

  return (
    <Select
      id={id}
      selectedKey={value || null}
      onSelectionChange={(key) => {
        if (key == null) return;
        onChange(String(key));
        setOpen(false);
      }}
      isOpen={open}
      onOpenChange={(next) => { setOpen(next); if (!next) setCustom(''); }}
      allowsEmptyCollection
      placeholder={`اختر ${name}`}
      className="min-w-0 space-y-1.5"
    >
      <Label className="flex items-center gap-1.5 text-xs font-bold text-brand-dark">
        <span aria-hidden="true" className="flex h-4 w-4 items-center justify-center rounded-full bg-brand-primary/10 text-[10px] font-black text-brand-primary">{index + 1}</span>
        {name}
      </Label>
      <AriaButton type="button" className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl border border-brand-border/80 bg-white px-3 text-right text-xs font-bold text-brand-dark hover:bg-brand-surface focus-visible:outline-2 focus-visible:outline-brand-primary">
        <SelectValue>
          {({ isPlaceholder }) => (isPlaceholder || !value ? (
            <span className="text-brand-muted">اختر {name}</span>
          ) : (
            <span className="flex min-w-0 items-center gap-2">
              {isColor && <ColorSwatch value={value} />}
              <span className="min-w-0 break-words">{value}</span>
            </span>
          ))}
        </SelectValue>
        <ChevronDown aria-hidden="true" size={16} className={`shrink-0 text-brand-muted ${open ? 'rotate-180' : ''}`} />
      </AriaButton>
      <Popover placement="bottom start" className="z-50 max-h-[min(32rem,var(--available-height))] w-[var(--trigger-width)] max-w-[calc(100vw-2rem)] overflow-y-auto rounded-xl border border-brand-border bg-white p-3 shadow-lg" dir="rtl">
        <Autocomplete filter={contains}>
          <SearchField aria-label={`بحث في ${name}`} className="block" onKeyDown={(event) => { if (event.key === 'Enter') event.preventDefault(); }}>
            <Input autoFocus placeholder={`بحث في ${name}`} className="h-11 w-full rounded-lg border border-brand-border bg-white px-3 text-sm text-brand-dark focus-visible:outline-2 focus-visible:outline-brand-primary" />
          </SearchField>
          <ListBox aria-label={`قيم ${name}`} items={values.map((item) => ({ id: item, name: item }))} renderEmptyState={() => <span className="block px-2 py-3 text-xs text-brand-muted">لا توجد قيم مطابقة.</span>} className="my-2 max-h-44 overflow-y-auto outline-none">
            {(item) => <ListBoxItem id={item.id} textValue={item.name} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 text-sm text-brand-dark outline-none data-[focused]:bg-brand-surface data-[selected]:font-bold">
              {({ isSelected }) => (
                <>
                  <span aria-hidden="true" className={`flex size-5 shrink-0 items-center justify-center rounded-full border ${isSelected ? 'border-brand-primary bg-brand-primary' : 'border-brand-border bg-white'}`}>{isSelected && <span className="size-2 rounded-full bg-white" />}</span>
                  {isColor && <ColorSwatch value={item.name} />}
                  <span className="min-w-0 break-words">{item.name}</span>
                </>
              )}
            </ListBoxItem>}
          </ListBox>
        </Autocomplete>

        <div className="mt-1 space-y-1.5 border-t border-brand-border/60 pt-3">
          <div className="flex items-center gap-2">
            {isColor && custom.trim() && <ColorSwatch value={custom} />}
            <input
              type="text"
              inputMode={isNumberType ? 'decimal' : 'text'}
              maxLength={isNumberType ? undefined : 80}
              value={custom}
              aria-label={`قيمة ${name} مخصصة`}
              placeholder={`قيمة ${name} مخصصة`}
              onChange={(event) => setCustom(event.target.value)}
              onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); addCustom(); } }}
              className="h-11 min-w-0 flex-1 rounded-lg border border-brand-border bg-white px-3 text-sm text-brand-dark focus-visible:outline-2 focus-visible:outline-brand-primary"
            />
            <Button type="button" size="sm" variant="outline" className="min-h-11" disabled={!canAdd} onClick={addCustom}>إضافة</Button>
          </div>
          {customError
            ? <p className="text-xs text-red-600">{customError}</p>
            : duplicate && custom.trim().length > 0
              ? <p className="text-xs text-brand-muted">«{custom.trim()}» موجودة في القائمة أعلاه وستُختار.</p>
              : <p className="text-xs text-brand-muted">القيم المقترحة من التصنيف، ويمكنك كتابة قيمة أخرى.</p>}
        </div>
      </Popover>
    </Select>
  );
}

export function ProductVariantModal({
  isOpen,
  onClose,
  requiredKeys,
  chooseMealKeys = false,
  categoryAttributes,
  selectedAttributeValues,
  existingRows,
  images,
  defaultPrice,
  defaultCompareAtPrice = '',
  defaultStock,
  isRestaurantStore,
  onAddVariant,
}: ProductVariantModalProps) {
  const formId = useId();
  const contentRef = useRef<HTMLDivElement>(null);
  const [attributes, setAttributes] = useState<Record<string, string>>({});
  const [price, setPrice] = useState<number | ''>(defaultPrice);
  const [compareAtPrice, setCompareAtPrice] = useState<number | ''>(defaultCompareAtPrice);
  const [stock, setStock] = useState<number | ''>(defaultStock);
  const [image, setImage] = useState<string | undefined>(undefined);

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
      // React Aria popovers render in a portal outside the dialog element;
      // while focus is inside one, let the overlay handle Tab instead of hijacking it.
      const active = document.activeElement;
      if (active instanceof Element && (active.closest('[data-overlay-container]') || active.closest('[data-rac]') || active.closest('[role="listbox"]'))) return;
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

  const selectedKeys = chooseMealKeys ? requiredKeys.filter(key => attributes[key]?.trim()) : requiredKeys;
  // Check if current combination is a duplicate
  const isDuplicate =
    selectedKeys.length > 0 &&
    selectedKeys.every((k) => attributes[k] && attributes[k].trim()) &&
    existingRows.some((row) =>
      selectedKeys.every(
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
    selectedKeys.length > 0 &&
    selectedKeys.every((k) => attributes[k] && attributes[k].trim() && !getAttributeValueError(k, attributes[k])) &&
    price !== '' &&
    Number(price) > 0 &&
    !hasInvalidCompareAt &&
    (isRestaurantStore || (stock !== '' && Number(stock) >= 0)) &&
    !isDuplicate;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    const selected = Object.fromEntries(selectedKeys.map(key => [key, attributes[key]]));
    const success = onAddVariant(selected, price, isRestaurantStore ? '' : stock, image, compareAtPrice);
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
            {chooseMealKeys && <p className="text-xs text-brand-muted">اختر خاصية واحدة على الأقل واترك الخصائص غير المطلوبة فارغة.</p>}
            {requiredKeys.map((key, keyIndex) => {
              const catDef = categoryAttributes.find((a) => getAttributeKey(a) === key);
              const currentVal = attributes[key] || '';
              const allKnownValues = Array.from(
                new Set([
                  ...(catDef?.values || []),
                  ...(selectedAttributeValues[key] || []),
                  ...existingRows.map((r) => r.attributes[key]).filter(Boolean),
                  currentVal,
                ].map((v) => String(v).trim()))
              ).filter(Boolean);

              const isNumberType = normalizeAttributeType(catDef?.type) === 'number';

              return (
                <div key={key} className="space-y-1.5">
                  <AttributeSingleSelect
                    id={`${formId}-${key}`}
                    name={getAttributeDisplayName(catDef ?? key)}
                    index={keyIndex}
                    values={allKnownValues}
                    value={currentVal}
                    isColor={isColorAttribute(key) || isColorAttribute(catDef?.name || '')}
                    isNumberType={isNumberType}
                    onChange={(val) => setAttributes((prev) => ({ ...prev, [key]: val }))}
                    validateValue={(raw) => getAttributeValueError(key, raw)}
                  />
                </div>
              );
            })}
          </div>

          {/* Price, CompareAtPrice & Stock */}
          <div className={`grid grid-cols-1 ${isRestaurantStore ? 'sm:grid-cols-2' : 'sm:grid-cols-3'} gap-3 pt-1`}>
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

            {!isRestaurantStore && <div className="space-y-1.5">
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
            </div>}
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

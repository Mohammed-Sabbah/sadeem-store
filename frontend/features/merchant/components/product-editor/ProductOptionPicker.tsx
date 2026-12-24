'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, X } from 'lucide-react';
import { Autocomplete, Button as AriaButton, Input, Label, ListBox, ListBoxItem, Popover, SearchField, Select, SelectValue, useFilter } from 'react-aria-components';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { ColorSwatch } from '@/components/ui/ColorSwatch';
import { getAttributeDisplayName, getAttributeKey, isColorAttribute, normalizeAttributeType } from '@/shared/lib/attributeUtils';
import type { CategoryVariantAttribute } from '@/features/store/services/taxonomy.service';
import type { ProductEditorMode } from '../../types/product-studio.types';
import type { useVariantMatrix } from '../../hooks/useVariantMatrix';

interface Props {
  mode: ProductEditorMode;
  attributes: CategoryVariantAttribute[];
  matrix: ReturnType<typeof useVariantMatrix>;
  basePrice: number | '';
  baseCompareAtPrice: number | '';
  baseStock: number | '';
  onAdd: () => void;
  onApplyEditOptions: () => void;
}

/**
 * Custom values follow the backend rules (backend/utils/variant.js normalizeAttributes):
 * attribute key must exist in the category, string values are trimmed to 1..80 chars,
 * number values must be finite, boolean values accept true/false or نعم/لا and are
 * canonicalized to 'true'/'false' (the backend stores them as real booleans).
 * The category `values` list is only a suggestion.
 */
function validateCustomValue(raw: string, type?: string) {
  const trimmed = raw.trim();
  const attributeType = normalizeAttributeType(type);
  if (!trimmed) return { value: '', error: null as string | null };
  if (attributeType === 'number') {
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) return { value: trimmed, error: 'هذا الخيار يقبل أرقاماً فقط (مثال: 42 أو 10.5).' };
    return { value: String(parsed), error: null };
  }
  if (attributeType === 'boolean') {
    const lowered = trimmed.toLowerCase();
    if (lowered === 'true' || trimmed === 'نعم') return { value: 'true', error: null };
    if (lowered === 'false' || trimmed === 'لا') return { value: 'false', error: null };
    return { value: trimmed, error: 'هذا الخيار يقبل نعم أو لا فقط.' };
  }
  if (trimmed.length > 80) return { value: trimmed, error: 'الحد الأقصى ٨٠ حرفاً للقيمة الواحدة.' };
  return { value: trimmed, error: null };
}

function AttributePicker({ attribute, selected, onChange }: {
  attribute: CategoryVariantAttribute;
  selected: string[];
  onChange: (values: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState('');
  const { contains } = useFilter({ sensitivity: 'base' });
  const name = getAttributeDisplayName(attribute);
  const isColor = isColorAttribute(getAttributeKey(attribute)) || isColorAttribute(name);
  const values = Array.from(new Set([...(attribute.values || []), ...selected]));
  const attributeType = normalizeAttributeType(attribute.type);
  const draft = validateCustomValue(custom, attributeType);
  const isDuplicate = values.some((value) => value.trim().toLowerCase() === draft.value.toLowerCase());
  const canAdd = draft.value.length > 0 && !draft.error && !isDuplicate;
  const summary = selected.length === 0
    ? 'اختر القيم'
    : selected.length <= 3
      ? selected.join('، ')
      : `${new Intl.NumberFormat('ar').format(selected.length)} قيم مختارة`;

  const addCustom = () => {
    if (draft.error) return;
    // Case-insensitive duplicate: select the existing value instead of adding a near-duplicate
    const duplicate = values.find((value) => value.trim().toLowerCase() === draft.value.toLowerCase());
    if (duplicate) {
      if (!selected.includes(duplicate)) onChange([...selected, duplicate]);
      setCustom('');
      return;
    }
    if (!canAdd) return;
    onChange([...selected, draft.value]);
    setCustom('');
  };

  return (
    <div className="min-w-0 space-y-2">
      <Select selectionMode="multiple" value={selected} onChange={(keys) => onChange(keys.map(String))} isOpen={open} onOpenChange={(next) => { setOpen(next); if (!next) setCustom(''); }} allowsEmptyCollection className="min-w-0">
        <Label className="mb-1 block text-xs font-bold text-brand-dark">{name}</Label>
        <AriaButton type="button" className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg border border-brand-border bg-white px-3 text-right text-sm text-brand-dark hover:bg-brand-surface focus-visible:outline-2 focus-visible:outline-brand-primary">
          <SelectValue><span className="min-w-0 break-words">{summary}</span></SelectValue>
          <ChevronDown aria-hidden="true" size={18} className={`shrink-0 text-brand-muted ${open ? 'rotate-180' : ''}`} />
        </AriaButton>
        <Popover placement="bottom start" className="z-50 max-h-[min(32rem,var(--available-height))] w-[var(--trigger-width)] max-w-[calc(100vw-2rem)] overflow-y-auto rounded-xl border border-brand-border bg-white p-3 shadow-lg" dir="rtl">
          <Autocomplete filter={contains}>
            <SearchField aria-label={`بحث في ${name}`} className="block" onKeyDown={(event) => { if (event.key === 'Enter') event.preventDefault(); }}>
              <Input autoFocus placeholder={`بحث في ${name}`} className="h-11 w-full rounded-lg border border-brand-border bg-white px-3 text-sm text-brand-dark focus-visible:outline-2 focus-visible:outline-brand-primary" />
            </SearchField>
            <ListBox aria-label={`قيم ${name}`} items={values.map((value) => ({ id: value, name: value }))} renderEmptyState={() => <span className="block px-2 py-3 text-xs text-brand-muted">لا توجد قيم مطابقة.</span>} className="my-2 max-h-44 overflow-y-auto outline-none">
              {(item) => <ListBoxItem id={item.id} textValue={item.name} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 text-sm text-brand-dark outline-none data-[focused]:bg-brand-surface data-[selected]:font-bold">
                {({ isSelected }) => (
                  <>
                    <span aria-hidden="true" className={`flex size-5 shrink-0 items-center justify-center rounded border ${isSelected ? 'border-brand-primary bg-brand-primary text-white' : 'border-brand-border bg-white'}`}>{isSelected && <Check size={14} />}</span>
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
                inputMode={attributeType === 'number' ? 'decimal' : 'text'}
                maxLength={attributeType === 'number' ? undefined : 80}
                value={custom}
                aria-label={`قيمة ${name} مخصصة`}
                placeholder={`قيمة ${name} مخصصة`}
                onChange={(event) => setCustom(event.target.value)}
                onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); addCustom(); } }}
                className="h-10 min-w-0 flex-1 rounded-lg border border-brand-border bg-white px-3 text-sm text-brand-dark focus-visible:outline-2 focus-visible:outline-brand-primary"
              />
              <Button type="button" size="sm" variant="outline" disabled={!canAdd} onClick={addCustom}>إضافة</Button>
            </div>
            {draft.error
              ? <p className="text-xs text-red-600">{draft.error}</p>
              : isDuplicate && draft.value.length > 0
                ? <p className="text-xs text-brand-muted">«{draft.value}» موجودة في القائمة أعلاه.</p>
                : <p className="text-xs text-brand-muted">القيم المقترحة من التصنيف، ويمكنك كتابة قيمة أخرى.</p>}
          </div>

          <div className="mt-3 flex justify-end border-t border-brand-border/60 pt-2">
            <Button type="button" size="sm" onClick={() => setOpen(false)}>تم</Button>
          </div>
        </Popover>
      </Select>

      {selected.length > 0 && (
        <ul className="flex flex-wrap items-center gap-1.5" aria-label={`القيم المختارة لـ ${name}`}>
          {selected.map((value) => (
            <li key={value} className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-brand-primary/30 bg-brand-primary-soft px-2 py-1 text-xs font-bold text-brand-dark">
              {isColor && <ColorSwatch value={value} />}
              <span className="min-w-0 break-words">{value}</span>
              <button
                type="button"
                aria-label={`إزالة ${value}`}
                onClick={() => onChange(selected.filter((item) => item !== value))}
                className="flex size-6 shrink-0 items-center justify-center rounded-md text-brand-muted hover:bg-white hover:text-red-600 focus-visible:outline-2 focus-visible:outline-brand-primary"
              >
                <X aria-hidden="true" size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const sameCombination = (attributes: Record<string, string>, combo: Record<string, string>) => {
  const keys = Object.keys(combo);
  return Object.keys(attributes).length === keys.length
    && keys.every((key) => String(attributes[key] ?? '').trim().toLowerCase() === combo[key].trim().toLowerCase());
};

export function ProductOptionPicker({ mode, attributes, matrix, basePrice, baseCompareAtPrice, baseStock, onAdd, onApplyEditOptions }: Props) {
  const [confirmRemoval, setConfirmRemoval] = useState(false);
  const updateButton = useRef<HTMLButtonElement>(null);
  const pickerContainer = useRef<HTMLDivElement>(null);
  const confirmBody = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!confirmRemoval) return;
    const trigger = updateButton.current;
    const container = pickerContainer.current;
    const dialog = confirmBody.current?.closest<HTMLElement>('[role="dialog"]');
    const buttons = () => Array.from(dialog?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? []);
    buttons()[0]?.focus();
    const trap = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;
      const items = buttons();
      if (!items.length) return;
      const current = items.indexOf(document.activeElement as HTMLButtonElement);
      if (event.shiftKey && current <= 0) { event.preventDefault(); items[items.length - 1].focus(); }
      else if (!event.shiftKey && (current === items.length - 1 || current < 0)) { event.preventDefault(); items[0].focus(); }
    };
    document.addEventListener('keydown', trap);
    return () => { document.removeEventListener('keydown', trap); requestAnimationFrame(() => (trigger && !trigger.disabled ? trigger : container)?.focus()); };
  }, [confirmRemoval]);
  const { activeOptionKeys, selectedAttributeValues, variantsRows, setActiveOptionKeys, setSelectedAttributeValues } = matrix;
  const hasRows = variantsRows.length > 0;

  const renderedAttributes = useMemo(() => {
    const known = new Set(attributes.map((attribute) => getAttributeKey(attribute)));
    const legacy = activeOptionKeys
      .filter((key) => !known.has(key))
      .map((key) => ({ key, name: getAttributeDisplayName(key), type: 'string', values: [] as string[] }));
    return [...attributes, ...legacy];
  }, [activeOptionKeys, attributes]);

  const setValues = (key: string, values: string[]) => {
    setActiveOptionKeys((current) => values.length ? current.includes(key) ? current : [...current, key] : current.filter((item) => item !== key));
    setSelectedAttributeValues((current) => {
      const next = { ...current };
      if (values.length) next[key] = values;
      else delete next[key];
      return next;
    });
  };

  const complete = activeOptionKeys.length > 0 && activeOptionKeys.every((key) => (selectedAttributeValues[key]?.length ?? 0) > 0);

  const plan = useMemo(() => {
    if (!complete) return null;
    const combos = activeOptionKeys.reduce<Record<string, string>[]>((acc, key) => {
      const values = selectedAttributeValues[key] ?? [];
      if (acc.length === 0) return values.map((value) => ({ [key]: value }));
      return acc.flatMap((base) => values.map((value) => ({ ...base, [key]: value })));
    }, []);
    const kept = combos.filter((combo) => variantsRows.some((row) => sameCombination(row.attributes, combo))).length;
    const removed = variantsRows.filter((row) => row.source !== 'manual' && !combos.some((combo) => sameCombination(row.attributes, combo))).length;
    return { total: combos.length, kept, missing: combos.length - kept, removed };
  }, [activeOptionKeys, complete, selectedAttributeValues, variantsRows]);

  const status = !plan
    ? activeOptionKeys.length
      ? 'اختر قيمة واحدة على الأقل لكل خيار قبل المتابعة.'
      : 'اختر قيمة واحدة على الأقل لخيار واحد على الأقل.'
    : mode === 'edit'
      ? !hasRows
        ? `${plan.total} توليفة جاهزة للتوليد.`
        : plan.missing > 0
          ? `${plan.missing} توليفة جديدة جاهزة للإضافة. حذف التوليفات يتم من الجدول.`
          : 'كل التوليفات المختارة موجودة في الجدول بالفعل.'
      : !hasRows
        ? `${plan.total} توليفة جاهزة للتوليد.`
        : `تحديث التوليفات: يبقى ${plan.kept} كما هو، يُضاف ${plan.missing}، يُحذف ${plan.removed} من التوليفات المولدة. تبقى التوليفات المضافة يدوياً.`;

  const editPlan = matrix.editPlan;
  const label = (values: Record<string, string>) => Object.entries(values).map(([key, value]) => `${getAttributeDisplayName(attributes.find((attribute) => getAttributeKey(attribute) === key) || key)}: ${value}`).join('، ');
  const preview = (title: string, items: Record<string, string>[]) => items.length <= 3
    ? <p>{title}: {items.map(label).join(' ؛ ')}</p>
    : <details><summary className="min-h-11 cursor-pointer py-2">{title}: {items.slice(0, 3).map(label).join(' ؛ ')}، و{items.length - 3} أخرى</summary><ul className="list-inside list-disc">{items.map((item, index) => <li key={index}>{label(item)}</li>)}</ul></details>;
  const savedRemovals = editPlan?.removals.filter((row) => row.dbId) ?? [];

  return (
    <div ref={pickerContainer} tabIndex={-1} className="space-y-4">
      <div className="space-y-4">
        {renderedAttributes.map((attribute) => {
          const key = getAttributeKey(attribute);
          return <AttributePicker key={key} attribute={attribute} selected={selectedAttributeValues[key] || []} onChange={(values) => setValues(key, values)} />;
        })}
      </div>

      <p className="text-xs leading-relaxed text-brand-muted" role="status">
        {mode === 'edit' && matrix.hasPendingOptions
          ? editPlan?.incompatible ? 'اختر القيم الخاصة بالتوليفات الحالية أو تراجع عن التغييرات.' : editPlan?.valid ? `التغييرات المعلقة: إضافة ${editPlan.additions.length}، استعادة ${editPlan.restored.length}، إزالة ${editPlan.removals.length}.` : 'اختر قيمة لخيار واحد على الأقل لتحديث التوليفات، أو تراجع عن التغييرات.'
          : <>{mode === 'create' && matrix.hasPendingOptions ? 'تغيّرت الخيارات. حدّث التوليفات أو تراجع عن تغييرات الخيارات قبل إضافة المنتج. ' : ''}{status}</>}
      </p>
      {mode === 'edit' && matrix.hasPendingOptions && editPlan?.valid && <div className="space-y-1 text-xs leading-6 text-brand-dark">
        {editPlan.converted.length > 0 && preview('ستتحول التوليفات الحالية إلى', editPlan.converted.map(row => row.attributes))}
        {editPlan.additions.length > 0 && preview('ستُضاف', editPlan.additions)}
        {editPlan.restored.length > 0 && preview('ستُستعاد', editPlan.restored.map((row) => row.attributes))}
        {editPlan.removals.length > 0 && preview('ستُزال', editPlan.removals.map((row) => row.attributes))}
      </div>}

      <div className="flex flex-wrap gap-2">
        {
          <Button
            ref={updateButton}
            type="button"
            size="sm"
            className="min-h-11"
            disabled={mode === 'edit' ? !matrix.hasPendingOptions || !editPlan?.valid : !complete && !(matrix.hasPendingOptions && activeOptionKeys.length === 0)}
            onClick={() => mode === 'edit' ? savedRemovals.length ? setConfirmRemoval(true) : onApplyEditOptions() : matrix.handleGenerateCartesian(basePrice, baseCompareAtPrice, baseStock)}
          >
            {mode === 'edit'
              ? 'تحديث التوليفات'
              : hasRows || matrix.hasPendingOptions ? 'تحديث التوليفات' : 'توليد التوليفات'}
          </Button>
        }
        {matrix.hasPendingOptions && <Button type="button" size="sm" className="min-h-11" variant="outline" onClick={matrix.revertOptions}>التراجع عن تغييرات الخيارات</Button>}
        {!hasRows && <Button type="button" size="sm" className="min-h-11" variant="outline" onClick={onAdd}>إضافة توليفة يدوياً</Button>}
      </div>
      <Drawer isOpen={confirmRemoval} onClose={() => setConfirmRemoval(false)} title="تأكيد إزالة التوليفات" size="sm"
        footer={<div className="flex gap-2"><Button type="button" variant="outline" className="flex-1" onClick={() => setConfirmRemoval(false)}>إلغاء</Button><Button type="button" variant="danger" className="flex-1" onClick={() => { onApplyEditOptions(); setConfirmRemoval(false); }}>تأكيد التحديث</Button></div>}>
        <div ref={confirmBody}><p className="text-sm leading-6 text-brand-muted">ستُزال التوليفات المحفوظة التالية عند حفظ المنتج:</p>
        <ul className="mt-2 list-inside list-disc text-sm leading-6">{savedRemovals.map((row) => <li key={row.id}>{label(row.attributes)}</li>)}</ul>
        </div>
      </Drawer>
    </div>
  );
}

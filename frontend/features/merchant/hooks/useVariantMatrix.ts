'use client';

import { useState, useCallback } from 'react';
import type { VariantRowState } from '../types/product-studio.types';
import { getAttributeDisplayName } from '@/shared/lib/attributeUtils';
import { useToast } from '@/components/ui/toast';
import { planEditOptions, sameCombination, snapshotOptions, type OptionSnapshot } from './editOptionPlan';

interface UseVariantMatrixOptions {
  initialOptionKeys?: string[];
  initialSelectedValues?: Record<string, string[]>;
  initialRows?: VariantRowState[];
}

function sameOptions(a: OptionSnapshot, b: OptionSnapshot) {
  const keys = [...a.keys].sort();
  const otherKeys = [...b.keys].sort();
  return keys.length === otherKeys.length && keys.every((key, index) => {
    if (key !== otherKeys[index]) return false;
    const values = [...(a.values[key] || [])].sort();
    const other = [...(b.values[key] || [])].sort();
    return values.length === other.length && values.every((value, i) => value === other[i]);
  });
}

export function useVariantMatrix(options: UseVariantMatrixOptions = {}) {
  const toast = useToast();

  const [activeOptionKeys, setActiveOptionKeys] = useState<string[]>(options.initialOptionKeys || []);
  const [selectedAttributeValues, setSelectedAttributeValues] = useState<Record<string, string[]>>(
    options.initialSelectedValues || {}
  );
  const [variantsRows, setVariantsRows] = useState<VariantRowState[]>(options.initialRows || []);
  const [appliedOptions, setAppliedOptions] = useState<OptionSnapshot | null>(null);
  const [optionRemovedRows, setOptionRemovedRows] = useState<VariantRowState[]>([]);
  const hasPendingOptions = appliedOptions !== null && !sameOptions(appliedOptions, snapshotOptions(activeOptionKeys, selectedAttributeValues));

  const seedAppliedOptions = useCallback((keys: string[], values: Record<string, string[]>) => {
    setAppliedOptions(snapshotOptions(keys, values));
  }, []);
  const editPlan = appliedOptions ? planEditOptions(appliedOptions, snapshotOptions(activeOptionKeys, selectedAttributeValues), variantsRows, optionRemovedRows) : null;
  const applyEditOptions = useCallback((price: number | '', compareAtPrice: number | '', stock: number | '') => {
    if (!appliedOptions) return { removed: [], restored: [] };
    const plan = planEditOptions(appliedOptions, snapshotOptions(activeOptionKeys, selectedAttributeValues), variantsRows, optionRemovedRows);
    if (!plan.valid) return { removed: [], restored: [] };
    const additions: VariantRowState[] = plan.additions.map((attributes) => ({
      id: `var_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`, source: 'generated', attributes,
      price, compareAtPrice, stock, sku: '', status: 'active', isEnabled: true,
    }));
    setVariantsRows([...variantsRows.filter((row) => !plan.removals.includes(row)), ...plan.restored, ...additions]);
    setOptionRemovedRows([...optionRemovedRows.filter((row) => !plan.restored.includes(row)), ...plan.removals]);
    setAppliedOptions(snapshotOptions(activeOptionKeys, selectedAttributeValues));
    return { removed: plan.removals.flatMap((row) => row.dbId ? [row.dbId] : []), restored: plan.restored.flatMap((row) => row.dbId ? [row.dbId] : []) };
  }, [activeOptionKeys, appliedOptions, selectedAttributeValues, variantsRows, optionRemovedRows]);

  const revertOptions = useCallback(() => {
    if (!appliedOptions) return;
    const snapshot = snapshotOptions(appliedOptions.keys, appliedOptions.values);
    setActiveOptionKeys(snapshot.keys);
    setSelectedAttributeValues(snapshot.values);
  }, [appliedOptions]);

  // Bulk Apply Tools
  const [bulkPrice, setBulkPrice] = useState('');
  const [bulkStock, setBulkStock] = useState('');

  const handleGenerateCartesian = useCallback(
    (
      defaultPrice: number | '' = '',
      defaultCompareAtPrice: number | '' = '',
      defaultStock: number | '' = 10,
      options: { keepRemoved?: boolean } = {}
    ) => {
      const activeKeysWithValues = activeOptionKeys.filter(
        (k) => selectedAttributeValues[k] && selectedAttributeValues[k].length > 0
      );

      if (activeKeysWithValues.length === 0) {
        if (options.keepRemoved !== true && appliedOptions && activeOptionKeys.length === 0) {
          setVariantsRows((rows) => rows.filter((row) => row.source === 'manual'));
          setAppliedOptions(snapshotOptions(activeOptionKeys, selectedAttributeValues));
          toast.trust('تم التحديث', 'حُذفت التوليفات المولدة وبقيت التوليفات المضافة يدوياً.');
          return;
        }
        toast.error('تنبيه', 'يرجى تحديد خيار واحد على الأقل مع قيمه لتوليد التوليفات');
        return;
      }

      const missingKeys = activeOptionKeys.filter(
        (k) => !selectedAttributeValues[k] || selectedAttributeValues[k].length === 0
      );
      if (missingKeys.length > 0) {
        const missingNames = missingKeys.map((k) => getAttributeDisplayName(k)).join('، ');
        toast.error('خيارات غير مكتملة', `يرجى اختيار قيم لـ (${missingNames}) قبل التوليد.`);
        return;
      }

      const cartesian = (keys: string[]): Record<string, string>[] => {
        if (keys.length === 0) return [{}];
        const [firstKey, ...restKeys] = keys;
        const restCombos = cartesian(restKeys);
        const values = selectedAttributeValues[firstKey] || [];
        const results: Record<string, string>[] = [];

        for (const val of values) {
          for (const rest of restCombos) {
            results.push({ [firstKey]: val, ...rest });
          }
        }
        return results;
      };

      const newCombinations = cartesian(activeOptionKeys);

      const resolvedPrice =
        defaultPrice !== ''
          ? defaultPrice
          : (variantsRows.find((r) => Number(r.price) > 0)?.price ?? '');

      const resolvedStock =
        defaultStock !== ''
          ? defaultStock
          : (variantsRows.find((r) => r.stock !== undefined)?.stock ?? 10);

      // Smart Reconciliation:
      // 1. Keep rows whose combination is in newCombinations (preserving price, stock, image, status, dbId)
      // 2. Add combinations that are not yet in the table
      // 3. Remove rows whose combination is no longer in newCombinations
      //    (skipped with keepRemoved: edit mode never deletes saved variants implicitly)
      const matchesCombination = (row: VariantRowState, combo: Record<string, string>) =>
        Object.keys(row.attributes).length === Object.keys(combo).length &&
        Object.entries(combo).every(
          ([ak, av]) => String(row.attributes[ak] || '').trim().toLowerCase() === av.trim().toLowerCase()
        );

      const keepRemoved = options.keepRemoved === true;
      const nextRows: VariantRowState[] = keepRemoved ? [...variantsRows] : variantsRows.filter((row) => row.source === 'manual');
      const sourceRows = keepRemoved ? nextRows : variantsRows;
      let addedCount = 0;

      newCombinations.forEach((combo) => {
        const existing = sourceRows.find((row) => matchesCombination(row, combo));

        if (existing) {
          if (!keepRemoved && existing.source !== 'manual') nextRows.push(existing);
        } else {
          addedCount += 1;
          nextRows.push({
            id: `var_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
            source: 'generated',
            attributes: combo,
            price: resolvedPrice,
            compareAtPrice: defaultCompareAtPrice !== '' ? Number(defaultCompareAtPrice) : '',
            stock: resolvedStock,
            sku: '',
            status: 'active',
            isEnabled: true,
          });
        }
      });

      if (keepRemoved && addedCount === 0) {
        toast.trust('لا جديد', 'كل التوليفات المحددة موجودة في الجدول بالفعل.');
        return;
      }

      setVariantsRows(nextRows);
      if (!keepRemoved) setAppliedOptions(snapshotOptions(activeOptionKeys, selectedAttributeValues));
      toast.trust(
        'تم التحديث',
        keepRemoved
          ? `تمت إضافة ${addedCount} توليفة جديدة إلى الجدول.`
          : `تم تحديث جدول الأصناف (${nextRows.length} توليفة)`
      );
    },
    [activeOptionKeys, selectedAttributeValues, variantsRows, toast, appliedOptions]
  );

  const handleApplyBulkPrice = useCallback(() => {
    const p = parseFloat(bulkPrice);
    if (isNaN(p) || p <= 0) return;
    setVariantsRows((prev) =>
      prev.map((r) => (r.status !== 'inActive' && r.isEnabled !== false ? { ...r, price: p } : r))
    );
    setBulkPrice('');
  }, [bulkPrice]);

  const handleApplyBulkStock = useCallback(() => {
    const s = parseInt(bulkStock, 10);
    if (isNaN(s) || s < 0) return;
    setVariantsRows((prev) =>
      prev.map((r) => (r.status !== 'inActive' && r.isEnabled !== false ? { ...r, stock: s } : r))
    );
    setBulkStock('');
  }, [bulkStock]);

  const handleToggleVariantStatus = useCallback((idx: number) => {
    setVariantsRows((prev) =>
      prev.map((r, i) => {
        if (i !== idx) return r;
        const currentActive = r.status ? r.status === 'active' : r.isEnabled !== false;
        const nextActive = !currentActive;
        return {
          ...r,
          status: nextActive ? 'active' : 'inActive',
          isEnabled: nextActive,
        };
      })
    );
  }, []);

  const handleEnableAllVariants = useCallback(() => {
    setVariantsRows((prev) =>
      prev.map((r) => ({
        ...r,
        status: 'active',
        isEnabled: true,
      }))
    );
  }, []);

  const handleRemoveVariantRow = useCallback((idx: number) => {
    setVariantsRows((prev) => prev.filter((_, i) => i !== idx));
  }, []);

  const handleUpdateVariantRow = useCallback((idx: number, patch: Partial<VariantRowState>) => {
    setVariantsRows((prev) =>
      prev.map((r, i) => (i === idx ? { ...r, ...patch } : r))
    );
  }, []);

  const handleUpdateRowField = useCallback(<K extends keyof VariantRowState>(idx: number, field: K, val: VariantRowState[K]) => {
    setVariantsRows((prev) =>
      prev.map((r, i) => (i === idx ? { ...r, [field]: val } : r))
    );
  }, []);

  const handleAssignImageToRow = useCallback((idx: number, imgUrl: string) => {
    setVariantsRows((prev) =>
      prev.map((r, i) => (i === idx ? { ...r, image: imgUrl } : r))
    );
  }, []);

  const handleAddSingleCustomVariant = useCallback(
    (
      attributes: Record<string, string>,
      price: number | '',
      stock: number | '',
      image?: string,
      compareAtPrice: number | '' = ''
    ) => {
      if (variantsRows.some((row) => sameCombination(row.attributes, attributes))) {
        toast.error('توليفة مكررة', 'هذه التوليفة موجودة بالفعل في الجدول.');
        return false;
      }
      if (optionRemovedRows.some((row) => row.dbId && sameCombination(row.attributes, attributes))) {
        toast.error('توليفة بانتظار الإزالة', 'أعد اختيار قيمها ثم حدّث التوليفات لاستعادة الصف المحفوظ.');
        return false;
      }

      setVariantsRows((prev) => [
        ...prev,
        {
          id: `var_single_${Date.now()}`,
          source: 'manual',
          attributes,
          price: price !== '' ? Number(price) : '',
          compareAtPrice: compareAtPrice !== '' ? Number(compareAtPrice) : '',
          stock: stock !== '' ? Number(stock) : 10,
          sku: '',
          status: 'active',
          isEnabled: true,
          image,
        },
      ]);
      setAppliedOptions((current) => current ?? snapshotOptions(activeOptionKeys, selectedAttributeValues));
      toast.trust('تمت الإضافة', 'تمت إضافة التوليفة بنجاح إلى الجدول');
      return true;
    },
    [variantsRows, optionRemovedRows, toast, activeOptionKeys, selectedAttributeValues]
  );

  const resetMatrix = useCallback(() => {
    setActiveOptionKeys([]);
    setSelectedAttributeValues({});
    setVariantsRows([]);
    setAppliedOptions(null);
  }, []);

  return {
    activeOptionKeys,
    setActiveOptionKeys,
    selectedAttributeValues,
    hasPendingOptions,
    seedAppliedOptions,
    editPlan,
    applyEditOptions,
    revertOptions,
    setSelectedAttributeValues,
    variantsRows,
    setVariantsRows,
    bulkPrice,
    setBulkPrice,
    bulkStock,
    setBulkStock,
    handleGenerateCartesian,
    handleApplyBulkPrice,
    handleApplyBulkStock,
    handleToggleVariantStatus,
    handleEnableAllVariants,
    handleRemoveVariantRow,
    handleUpdateVariantRow,
    handleUpdateRowField,
    handleAssignImageToRow,
    handleAddSingleCustomVariant,
    resetMatrix,
  };
}

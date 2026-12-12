'use client';

import React from 'react';
import { ProductPriceAndStockFields } from './ProductPriceAndStockFields';
import { ProductCreateVariants } from './ProductCreateVariants';
import { ProductOptionPicker } from './ProductOptionPicker';
import type { CategoryVariantAttribute } from '@/features/store/services/taxonomy.service';
import type { ProductEditorMode } from '../../types/product-studio.types';
import type { useVariantMatrix } from '../../hooks/useVariantMatrix';

interface ProductPricingAndOptionsCardProps {
  mode: ProductEditorMode;
  createVariantMode: boolean;
  onCreateVariantModeChange: (value: boolean) => void;
  hasVariantsUnderTheHood: boolean;
  basePrice: number | '';
  setBasePrice: (val: number | '') => void;
  baseCompareAtPrice: number | '';
  setBaseCompareAtPrice: (val: number | '') => void;
  baseStock: number | '';
  setBaseStock: (val: number | '') => void;
  categorySupportsVariants: boolean;
  categoryAttributes: CategoryVariantAttribute[];
  matrix: ReturnType<typeof useVariantMatrix>;
  onRemoveVariantRow: (index: number) => void;
  onClearAllRows?: () => void;
  onOpenGalleryPicker: (rowIndex: number) => void;
  onOpenAddSingleModal: () => void;
  coverImage?: string;
}

export function ProductPricingAndOptionsCard({
  mode,
  createVariantMode,
  onCreateVariantModeChange,
  hasVariantsUnderTheHood,
  basePrice,
  setBasePrice,
  baseCompareAtPrice,
  setBaseCompareAtPrice,
  baseStock,
  setBaseStock,
  categorySupportsVariants,
  categoryAttributes,
  matrix,
  onRemoveVariantRow,
  onOpenGalleryPicker,
  onOpenAddSingleModal,
  coverImage,
}: ProductPricingAndOptionsCardProps) {
  const { activeOptionKeys, variantsRows, handleUpdateVariantRow } = matrix;
  const simpleRow = mode === 'edit' && variantsRows.length === 1 && Object.keys(variantsRows[0].attributes).length === 0 ? variantsRows[0] : undefined;
  const showSimple = mode === 'create' ? !hasVariantsUnderTheHood && (!createVariantMode || !categorySupportsVariants) : Boolean(simpleRow) || !hasVariantsUnderTheHood;

  return (
    <section className="space-y-5 rounded-2xl border border-brand-border/70 bg-white p-5 shadow-xs sm:p-7">
      <div className="border-b border-brand-border/40 pb-3">
        <h2 className="text-sm font-black text-brand-dark">السعر والمخزون</h2>
      </div>
      {mode === 'edit' && <p className="text-xs leading-6 text-brand-muted">تستخدم التوليفات الجديدة صورة غلاف المنتج.</p>}
      {mode === 'create' && categorySupportsVariants && (
        <label className="flex items-start gap-3 rounded-xl border border-brand-border/70 p-4 text-xs font-bold text-brand-dark">
          <input type="checkbox" className="mt-0.5 size-5 accent-brand-primary" checked={createVariantMode}
            disabled={createVariantMode && (activeOptionKeys.length > 0 || variantsRows.length > 0)}
            onChange={(event) => onCreateVariantModeChange(event.target.checked)} />
          <span>المنتج متوفر بألوان أو مقاسات مختلفة
            {createVariantMode && (activeOptionKeys.length > 0 || variantsRows.length > 0) && <span className="mt-1 block font-normal text-brand-muted">لحفظه كمنتج موحد، احذف الأصناف والخيارات أولاً.</span>}
          </span>
        </label>
      )}
      {showSimple && <ProductPriceAndStockFields mode={mode}
        basePrice={simpleRow?.price ?? basePrice} setBasePrice={simpleRow ? (value) => { setBasePrice(value); handleUpdateVariantRow(0, { price: value }); } : setBasePrice}
        baseStock={simpleRow?.stock ?? baseStock} setBaseStock={simpleRow ? (value) => handleUpdateVariantRow(0, { stock: value }) : setBaseStock}
        baseCompareAtPrice={simpleRow?.compareAtPrice ?? baseCompareAtPrice} setBaseCompareAtPrice={simpleRow ? (value) => handleUpdateVariantRow(0, { compareAtPrice: value }) : setBaseCompareAtPrice}
        persisted={Boolean(simpleRow?.dbId)} />}
      {simpleRow?.dbId && <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-brand-muted">{simpleRow.status === 'inActive' || simpleRow.isEnabled === false ? 'الصنف معطّل' : 'الصنف مفعّل'}</span>
        <button type="button" className="min-h-11 rounded-lg border border-brand-border px-4 text-xs font-bold text-brand-dark focus-visible:outline-2 focus-visible:outline-brand-primary" onClick={() => matrix.handleToggleVariantStatus(0)}>
          {simpleRow.status === 'inActive' || simpleRow.isEnabled === false ? 'تفعيل الصنف' : 'إيقاف الصنف'}
        </button>
        {categorySupportsVariants && <button type="button" className="min-h-11 rounded-lg border border-brand-border px-4 text-xs font-bold text-brand-dark focus-visible:outline-2 focus-visible:outline-brand-primary" onClick={onOpenAddSingleModal}>إضافة توليفة يدوياً</button>}
      </div>}
      {(mode === 'edit' || (createVariantMode && categorySupportsVariants)) && <>
        {categorySupportsVariants && <div className="border-t border-brand-border/60 pt-5">
          <ProductOptionPicker mode={mode} attributes={categoryAttributes} matrix={matrix} basePrice={basePrice}
            baseCompareAtPrice={baseCompareAtPrice} baseStock={baseStock} onAdd={onOpenAddSingleModal} />
        </div>}
        {variantsRows.length > 0 && !simpleRow && <ProductCreateVariants rows={variantsRows} onUpdate={handleUpdateVariantRow}
          onRemove={onRemoveVariantRow} onPickImage={onOpenGalleryPicker} onAdd={onOpenAddSingleModal}
          attributes={categoryAttributes} setRows={matrix.setVariantsRows} coverImage={coverImage} mode={mode}
          onToggleStatus={matrix.handleToggleVariantStatus} />}
      </>}
    </section>
  );
}

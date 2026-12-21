'use client';

import React from 'react';
import Image from 'next/image';
import { ProductPriceAndStockFields } from './ProductPriceAndStockFields';
import { ProductCreateVariants } from './ProductCreateVariants';
import { ProductOptionPicker } from './ProductOptionPicker';
import { ProductStatusSwitch } from './ProductStatusSwitch';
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
  onApplyEditOptions: () => void;
  onClearAllRows?: () => void;
  onOpenGalleryPicker: (rowIndex: number) => void;
  onOpenAddSingleModal: () => void;
  coverImage?: string;
  isRestaurantStore?: boolean;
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
  onApplyEditOptions,
  onOpenGalleryPicker,
  onOpenAddSingleModal,
  coverImage,
  isRestaurantStore = false,
}: ProductPricingAndOptionsCardProps) {
  const { activeOptionKeys, variantsRows, handleUpdateVariantRow } = matrix;
  const simpleRow = mode === 'edit' && variantsRows.length === 1 && Object.keys(variantsRows[0].attributes).length === 0 ? variantsRows[0] : undefined;
  const simpleImage = simpleRow?.image || coverImage;
  const showSimple = mode === 'create' ? !hasVariantsUnderTheHood && (!createVariantMode || !categorySupportsVariants) : Boolean(simpleRow) || !hasVariantsUnderTheHood;

  return (
    <section className="space-y-5 rounded-2xl border border-brand-border/70 bg-white p-5 shadow-xs sm:p-7">
      <div className="border-b border-brand-border/40 pb-3">
        <h2 className="text-sm font-black text-brand-dark">{isRestaurantStore ? 'السعر' : 'السعر والمخزون'}</h2>
      </div>
      {mode === 'create' && categorySupportsVariants && (
        <label className="flex items-start gap-3 rounded-xl border border-brand-border/70 p-4 text-xs font-bold text-brand-dark">
          <input type="checkbox" className="mt-0.5 size-5 accent-brand-primary" checked={createVariantMode}
            disabled={createVariantMode && (activeOptionKeys.length > 0 || variantsRows.length > 0)}
            onChange={(event) => onCreateVariantModeChange(event.target.checked)} />
          <span>{isRestaurantStore ? 'الوجبة متوفرة بخيارات مختلفة' : 'المنتج متوفر بألوان أو مقاسات مختلفة'}
            {createVariantMode && (activeOptionKeys.length > 0 || variantsRows.length > 0) && <span className="mt-1 block font-normal text-brand-muted">لحفظه كمنتج موحد، احذف الأصناف والخيارات أولاً.</span>}
          </span>
        </label>
      )}
      {showSimple && <ProductPriceAndStockFields mode={mode}
        basePrice={simpleRow?.price ?? basePrice} setBasePrice={simpleRow ? (value) => { setBasePrice(value); handleUpdateVariantRow(0, { price: value }); } : setBasePrice}
        baseStock={simpleRow?.stock ?? baseStock} setBaseStock={simpleRow ? (value) => handleUpdateVariantRow(0, { stock: value }) : setBaseStock}
        baseCompareAtPrice={simpleRow?.compareAtPrice ?? baseCompareAtPrice} setBaseCompareAtPrice={simpleRow ? (value) => handleUpdateVariantRow(0, { compareAtPrice: value }) : setBaseCompareAtPrice}
        isRestaurantStore={isRestaurantStore}
        />}
      {simpleRow?.dbId && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-border/70 bg-brand-bg/60 px-3.5 py-2.5">
          <button type="button" className="inline-flex min-h-11 items-center gap-2 rounded-btn border border-brand-border px-3 text-xs font-bold" onClick={() => onOpenGalleryPicker(0)}>
            {simpleImage && <Image src={simpleImage} alt="" width={28} height={28} unoptimized className="size-7 rounded object-cover" />}
            تغيير صورة الصنف
          </button>
          <ProductStatusSwitch
            checked={simpleRow.status !== 'inActive' && simpleRow.isEnabled !== false}
            label="حالة الصنف"
            activeText="الصنف مفعّل"
            inactiveText="الصنف معطّل"
            onToggle={() => matrix.handleToggleVariantStatus(0)}
          />
          {categorySupportsVariants && (
            <button
              type="button"
              className="min-h-11 cursor-pointer rounded-btn border border-brand-border bg-brand-surface px-4 text-xs font-bold text-brand-dark transition-colors hover:bg-brand-primary-soft focus-visible:outline-2 focus-visible:outline-brand-primary"
              onClick={onOpenAddSingleModal}
            >
              إضافة توليفة يدوياً
            </button>
          )}
        </div>
      )}
      {(mode === 'edit' || createVariantMode || hasVariantsUnderTheHood) && <>
        {categorySupportsVariants && <div className="border-t border-brand-border/60 pt-5">
          {isRestaurantStore && simpleRow && <p className="mb-3 text-xs text-brand-muted">عند إضافة الخيارات سيتحوّل الصنف الحالي إلى أول توليفة. راجع سعرها وصورتها قبل الحفظ.</p>}
          <ProductOptionPicker mode={mode} attributes={categoryAttributes} matrix={matrix} basePrice={basePrice}
            baseCompareAtPrice={baseCompareAtPrice} baseStock={baseStock} onAdd={onOpenAddSingleModal} onApplyEditOptions={onApplyEditOptions} />
        </div>}
        {!categorySupportsVariants && matrix.hasPendingOptions && (
          <button type="button" className="min-h-11 rounded-btn border border-brand-border px-4 text-xs font-bold" onClick={matrix.revertOptions}>
            التراجع عن تغييرات الخيارات
          </button>
        )}
        {variantsRows.length > 0 && !simpleRow && <ProductCreateVariants rows={variantsRows} onUpdate={handleUpdateVariantRow}
          onRemove={onRemoveVariantRow} onPickImage={onOpenGalleryPicker} onAdd={categorySupportsVariants ? onOpenAddSingleModal : undefined}
          attributes={categoryAttributes} setRows={matrix.setVariantsRows} coverImage={coverImage} mode={mode}
          onToggleStatus={matrix.handleToggleVariantStatus} isRestaurantStore={isRestaurantStore} />}
      </>}
    </section>
  );
}

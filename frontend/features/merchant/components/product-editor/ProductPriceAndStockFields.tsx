'use client';

import { useState } from 'react';
import type { ProductEditorMode } from '../../types/product-studio.types';

interface Props {
  mode: ProductEditorMode;
  basePrice: number | '';
  setBasePrice: (value: number | '') => void;
  baseStock: number | '';
  setBaseStock: (value: number | '') => void;
  baseCompareAtPrice: number | '';
  setBaseCompareAtPrice: (value: number | '') => void;
  isRestaurantStore?: boolean;
}

export function ProductPriceAndStockFields({
  mode, basePrice, setBasePrice, baseStock, setBaseStock,
  baseCompareAtPrice, setBaseCompareAtPrice, isRestaurantStore = false,
}: Props) {
  const [showComparePrice, setShowComparePrice] = useState(false);
  const compareInvalid = baseCompareAtPrice !== '' && basePrice !== '' && Number(baseCompareAtPrice) <= Number(basePrice);
  return (
        <div className={`grid ${isRestaurantStore ? 'grid-cols-1 sm:grid-cols-2' : mode === 'create' ? 'grid-cols-2' : 'grid-cols-1 sm:grid-cols-3'} gap-4 animate-in fade-in`}>
          <div className="min-w-0">
            <label htmlFor="product-price" className="text-xs font-bold text-brand-dark block mb-1.5">
              {mode === 'create' ? 'السعر بالشيكل' : 'سعر البيع (₪)'} <span className="text-red-500">*</span>
            </label>
            <input
              id="product-price"
              type="number"
              min="0.01"
              step="0.01"
              required
              value={basePrice}
              aria-invalid={compareInvalid || undefined}
              aria-describedby={compareInvalid ? 'product-compare-error' : undefined}
              onChange={(e) => setBasePrice(e.target.value === '' ? '' : parseFloat(e.target.value))}
              placeholder={mode === 'edit' ? 'مثال: 45' : undefined}
              className="w-full h-11 px-3.5 text-xs font-black rounded-xl border border-brand-border bg-brand-surface-alt text-brand-dark focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary transition-all tabular-nums"
            />
          </div>

          {!isRestaurantStore && <div className="min-w-0">
            <label htmlFor="product-stock" className="text-xs font-bold text-brand-dark block mb-1.5">
              {mode === 'create' ? 'الكمية المتوفرة' : 'الكمية المتوفرة في المخزن'} <span className="text-red-500">*</span>
            </label>
            <input
              id="product-stock"
              type="number"
              min="0"
              step="1"
              required
              value={baseStock}
              onChange={(e) => setBaseStock(e.target.value === '' ? '' : parseInt(e.target.value, 10))}
              placeholder={mode === 'edit' ? 'مثال: 10' : undefined}
              className="w-full h-11 px-3.5 text-xs font-black rounded-xl border border-brand-border bg-brand-surface-alt text-brand-dark focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary transition-all"
            />
          </div>}

          {mode === 'create' && !showComparePrice && baseCompareAtPrice === '' ? (
            <button type="button" onClick={() => setShowComparePrice(true)} className={mode === 'create' ? 'col-span-2 text-start text-xs font-bold text-brand-primary min-h-11' : 'text-start text-xs font-bold text-brand-primary min-h-11'}>+ إضافة سعر قبل الخصم</button>
          ) : <div className={mode === 'create' && !isRestaurantStore ? 'col-span-2' : undefined}>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label htmlFor="product-compare-price" className="text-xs font-bold text-brand-dark">
                السعر قبل الخصم (₪) <span className="text-brand-muted font-normal">(اختياري)</span>
              </label>
              {baseCompareAtPrice !== '' &&
                basePrice !== '' &&
                Number(baseCompareAtPrice) > Number(basePrice) && (
                  <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 tabular-nums">
                    خصم {Math.round(((Number(baseCompareAtPrice) - Number(basePrice)) / Number(baseCompareAtPrice)) * 100)}%
                  </span>
                )}
            </div>
            <input
              id="product-compare-price"
              type="number"
              min="0.01"
              step="0.01"
              value={baseCompareAtPrice}
              aria-invalid={compareInvalid || undefined}
              aria-describedby={compareInvalid ? 'product-compare-error' : undefined}
              onChange={(e) => setBaseCompareAtPrice(e.target.value === '' ? '' : parseFloat(e.target.value))}
              placeholder={mode === 'edit' ? 'مثال: 60' : undefined}
              className="w-full h-11 px-3.5 text-xs font-bold rounded-xl border border-brand-border bg-brand-surface-alt text-brand-dark focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary transition-all tabular-nums"
            />
            {compareInvalid && (
                <p id="product-compare-error" role="alert" className="text-[11px] font-bold text-red-600 mt-1">
                  يجب أن يكون أكبر من سعر البيع
                </p>
              )}
          </div>}
        </div>
  );
}

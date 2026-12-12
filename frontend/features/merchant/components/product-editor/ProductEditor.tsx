'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import type { ProductEditorMode } from '../../types/product-studio.types';
import { useProductEditor } from '../../hooks/useProductEditor';
import { ProductEditorialHeader } from './ProductEditorialHeader';
import { ProductInfoAndMediaCard } from './ProductInfoAndMediaCard';
import { ProductPricingAndOptionsCard } from './ProductPricingAndOptionsCard';
import { ProductStickyBottomBar } from './ProductStickyBottomBar';
import { ProductDeleteModal } from './ProductDeleteModal';
import { ProductGalleryPickerModal } from './ProductGalleryPickerModal';
import { ProductVariantModal } from './ProductVariantModal';

interface ProductEditorProps {
  mode: ProductEditorMode;
  productId?: string;
}

export function ProductEditor({ mode, productId }: ProductEditorProps) {
  const editor = useProductEditor({ mode, productId });
  const [createVariantMode, setCreateVariantMode] = useState(false);
  const save = (event?: React.FormEvent) => {
    if ((mode === 'edit' || createVariantMode) && editor.matrix.hasPendingOptions) {
      event?.preventDefault();
      editor.setErrorMessage('حدّث التوليفات أو تراجع عن تغييرات الخيارات قبل حفظ المنتج.');
      return;
    }
    if (mode === 'create' && createVariantMode && editor.categorySupportsVariants && editor.matrix.variantsRows.length === 0) {
      event?.preventDefault();
      editor.setErrorMessage('أضف صنفاً واحداً على الأقل، أو أوقف خيارات المنتج قبل الحفظ.');
      return;
    }
    void editor.handleSave(event);
  };

  if (editor.isLoadingProduct) {
    return (
      <div className="max-w-4xl mx-auto py-24 text-center font-almarai space-y-3">
        <div className="w-8 h-8 border-2 border-brand-primary border-t-transparent rounded-full animate-spin mx-auto" />
        <p className="text-xs font-bold text-brand-muted">جارٍ تحميل بيانات الصنف والأصناف التابعة...</p>
      </div>
    );
  }

  if (mode === 'edit' && editor.productLoadError) {
    return <div role="alert" className="max-w-md mx-auto py-16 text-center space-y-4">
      <h1>تعذر تحميل المنتج</h1>
      <p>{editor.productLoadError instanceof Error ? editor.productLoadError.message : 'حاول مرة أخرى.'}</p>
      <button type="button" className="min-h-11 px-4 border rounded-lg" onClick={() => void editor.retryProduct()}>إعادة المحاولة</button>
    </div>;
  }

  if (editor.recovery) {
    return <div role="alert" className="mx-auto max-w-xl space-y-4 rounded-xl border border-brand-border bg-white p-5 text-right font-almarai">
      <h1 className="text-lg font-bold">{editor.recovery.productId ? 'حُفظ المنتج جزئياً' : 'تعذر تأكيد الحفظ'}</h1>
      <p>{editor.recovery.message}</p>
      <p>{editor.recovery.productId ? 'المنتج موجود بالفعل. يمكنك إكمال الحفظ دون إنشاء نسخة أخرى.' : 'راجع قائمة المنتجات قبل إنشاء نسخة جديدة.'}</p>
      <div className="flex flex-wrap gap-2">
        {editor.recovery.canRetry && <button type="button" disabled={editor.isSubmitting} onClick={() => void editor.retryCreate()} className="min-h-11 rounded-lg bg-brand-primary px-4 font-bold text-white disabled:opacity-50">{editor.isSubmitting ? 'جارٍ الإكمال...' : 'إعادة محاولة إكمال الحفظ'}</button>}
        <Link href={editor.listHref} className="inline-flex min-h-11 items-center rounded-lg border border-brand-border px-4 font-bold">العودة إلى المنتجات</Link>
        {!editor.recovery.canRetry && <button type="button" onClick={editor.clearRecovery} className="min-h-11 rounded-lg border border-brand-border px-4">تحققت من القائمة وأريد البدء من جديد</button>}
      </div>
    </div>;
  }

  const enabledVariantsCount = editor.matrix.variantsRows.filter(
    (r) => (r.status ? r.status === 'active' : r.isEnabled !== false)
  ).length;

  return (
    <div className="mx-auto w-full max-w-[1500px] space-y-6 pb-28 font-almarai text-right">
      {/* Top Editorial Header */}
      <ProductEditorialHeader
        mode={mode}
        product={editor.product}
        isProductActive={editor.isProductActive}
        onToggleActive={() => editor.setIsProductActive(!editor.isProductActive)}
        onDelete={mode === 'edit' ? () => editor.setShowDeleteModal(true) : undefined}
        errorMessage={editor.errorMessage}
        onClearError={() => editor.setErrorMessage(null)}
        successMessage={editor.successMessage}
        onClearSuccess={() => editor.setSuccessMessage(null)}
      />

      <form onSubmit={save} className="space-y-6">
        {/* Card 1: Information & Gallery */}
        <ProductInfoAndMediaCard
          mode={mode}
          product={editor.product}
          title={editor.title}
          setTitle={editor.setTitle}
          categoryId={editor.categoryId}
          onCategoryChange={editor.handleCategoryChange}
          categories={editor.categories}
          isLoadingCategories={editor.isLoadingCategories}
          isCategoriesError={editor.isCategoriesError}
          onRetryCategories={editor.retryCategories}
          hasOptions={editor.hasOptions || (mode === 'create' && editor.matrix.variantsRows.length > 0)}
          description={editor.description}
          setDescription={editor.setDescription}
          images={editor.images}
          isUploadingImages={editor.isUploadingImages}
          mediaMessage={editor.mediaMessage}
          fileInputRef={editor.fileInputRef}
          onFilesSelected={editor.handleFilesSelected}
          onRemoveImage={editor.handleRemoveImage}
          onMoveImage={editor.handleMoveImage}
          onSetCoverImage={editor.handleSetCoverImage}
          protectedImages={mode === 'edit' ? (editor.product?.variants || []).flatMap((variant) => [...(variant.images || []), ...(variant.image ? [variant.image] : [])]) : []}
        />

        {/* Card 2: Pricing, Stock & Progressive Options */}
        <ProductPricingAndOptionsCard
          mode={mode}
          createVariantMode={createVariantMode}
          onCreateVariantModeChange={setCreateVariantMode}
          hasVariantsUnderTheHood={editor.hasVariantsUnderTheHood}
          basePrice={editor.basePrice}
          setBasePrice={editor.setBasePrice}
          baseCompareAtPrice={editor.baseCompareAtPrice}
          setBaseCompareAtPrice={editor.setBaseCompareAtPrice}
          baseStock={editor.baseStock}
          setBaseStock={editor.setBaseStock}
          categorySupportsVariants={editor.categorySupportsVariants}
          categoryAttributes={editor.categoryAttributes}
          matrix={editor.matrix}
          onApplyEditOptions={editor.applyEditOptions}
          onRemoveVariantRow={editor.handleRemoveVariantRow}
          onClearAllRows={editor.handleClearAllVariantRows}
          onOpenGalleryPicker={(idx) => editor.setGalleryPickerRowIdx(idx)}
          onOpenAddSingleModal={() => editor.setShowAddSingleModal(true)}
          coverImage={editor.images[0]}
        />

        {/* Sticky Bottom Actions Bar */}
        <ProductStickyBottomBar
          mode={mode}
          hasVariantsUnderTheHood={editor.hasVariantsUnderTheHood}
          enabledVariantsCount={enabledVariantsCount}
          isDirty={editor.isDirty}
          isSubmitting={editor.isSubmitting}
          hasPendingOptions={(mode === 'edit' || createVariantMode) && editor.matrix.hasPendingOptions}
        />
      </form>

      {/* Delete Confirmation Modal (Edit Mode) */}
      {mode === 'edit' && (
        <ProductDeleteModal
          isOpen={editor.showDeleteModal}
          onClose={() => editor.setShowDeleteModal(false)}
          onConfirm={editor.handleDeleteProduct}
          isDeleting={editor.isDeleting}
          productTitle={editor.title}
        />
      )}

      {/* Gallery Picker Modal */}
      <ProductGalleryPickerModal
        isOpen={editor.galleryPickerRowIdx !== null}
        onClose={() => editor.setGalleryPickerRowIdx(null)}
        images={editor.images}
        currentImage={
          editor.galleryPickerRowIdx !== null
            ? editor.matrix.variantsRows[editor.galleryPickerRowIdx]?.image
            : undefined
        }
        onSelectImage={(imgUrl) => {
          if (editor.galleryPickerRowIdx !== null) {
            editor.matrix.handleAssignImageToRow(editor.galleryPickerRowIdx, imgUrl);
          }
        }}
        onClearImage={() => {
          if (editor.galleryPickerRowIdx !== null) {
            editor.matrix.handleUpdateRowField(editor.galleryPickerRowIdx, 'image', undefined);
          }
        }}
      />

      {/* Add Single Variant Modal */}
      {editor.showAddSingleModal && <ProductVariantModal
        isOpen
        onClose={() => editor.setShowAddSingleModal(false)}
        requiredKeys={editor.singleVariantRequiredKeys}
        categoryAttributes={editor.categoryAttributes}
        selectedAttributeValues={editor.matrix.selectedAttributeValues}
        existingRows={editor.matrix.variantsRows}
        images={mode === 'edit' ? [] : editor.images}
        defaultPrice={editor.basePrice}
        defaultCompareAtPrice={editor.baseCompareAtPrice}
        defaultStock={editor.baseStock}
        onAddVariant={editor.matrix.handleAddSingleCustomVariant}
      />}
    </div>
  );
}

'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { SectionPicker } from '../SectionPicker';
import { useStoreSections } from '../../queries/useStoreSections';
import type { ProductEditorMode } from '../../types/product-studio.types';
import { useProductEditor, type AdminEditor } from '../../hooks/useProductEditor';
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
  admin?: AdminEditor;
}

export function ProductEditor({ mode, productId, admin }: ProductEditorProps) {
  const editor = useProductEditor({ mode, productId, admin });
  const [creatingSection, setCreatingSection] = useState(false);
  const storeSections = useStoreSections();
  const [createVariantMode, setCreateVariantMode] = useState(() => Boolean(admin?.initial?.variants?.some(v => Object.keys(v.attributes || {}).length)));
  const variantPreviews = useRef<string[]>([]);
  useEffect(() => () => {
    for (const url of variantPreviews.current) URL.revokeObjectURL(url);
  }, []);
  const pickerIndex = editor.galleryPickerRowIdx;
  const pickerRow = pickerIndex === null ? undefined : editor.matrix.variantsRows[pickerIndex];
  const originalVariant = editor.product?.variants?.find((variant) => String(variant._id) === pickerRow?.dbId);
  const originalImage = originalVariant?.images?.[0] || originalVariant?.image;
  const independentFiles = new Map<string, File>();
  for (const row of editor.matrix.variantsRows) {
    if (row.image && row.imageFile) independentFiles.set(row.image, row.imageFile);
  }
  const galleryChoices = [...new Set([
    ...editor.images,
    ...(editor.product?.variants || []).flatMap((variant) => variant.images?.[0] || variant.image || []),
    ...independentFiles.keys(),
  ])];
  const formLocked = editor.isSubmitting || Boolean(editor.editRecovery);
  const save = (event?: React.FormEvent) => {
    if (creatingSection) { event?.preventDefault(); return; }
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
        <p className="text-xs font-bold text-brand-muted">جارٍ تحميل بيانات المنتج…</p>
      </div>
    );
  }

  if (editor.storeUnavailable || (mode === 'create' && editor.isRestaurantStore && !editor.activeCategory)) {
    if (!editor.storeUnavailable && editor.isLoadingCategories) {
      return <p role="status" className="py-16 text-center">جارٍ تحميل خيارات الوجبات…</p>;
    }
    return <div role="alert" className="mx-auto max-w-md space-y-4 py-16 text-center">
      <p>{editor.storeUnavailable ? 'تعذر تحميل بيانات المتجر' : 'تعذر تحميل خيارات الوجبات'}</p>
      <button type="button" className="min-h-11 rounded-lg border px-4" onClick={() => void (editor.storeUnavailable ? editor.retryStore() : editor.retryCategories())}>إعادة المحاولة</button>
    </div>;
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
      <p>{editor.recovery.canRetry ? 'يمكنك إكمال حفظ المنتج الحالي.' : 'راجع المنتج في القائمة قبل محاولة الإنشاء مجدداً.'}</p>
      <div className="flex flex-wrap gap-2">
        {editor.recovery.canRetry && <button type="button" disabled={editor.isSubmitting} onClick={() => void editor.retrySave()} className="min-h-11 rounded-lg bg-brand-primary px-4 font-bold text-white disabled:opacity-50">{editor.isSubmitting ? 'جارٍ الإكمال...' : 'إعادة محاولة إكمال الحفظ'}</button>}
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
      {admin && <div className="sticky top-0 z-20 rounded-xl bg-brand-primary-soft p-4 font-bold">
        {mode === 'create' && productId ? 'إنشاء نسخة جديدة · ' : ''}المتجر · {admin.store.name}
        {mode === 'create' && <label className="ms-4 inline-flex gap-2"><input type="checkbox" disabled={formLocked}
          checked={editor.isProductActive} onChange={e => editor.setIsProductActive(e.target.checked)} />متاح</label>}
      </div>}
      <ProductEditorialHeader
        mode={mode}
        product={editor.product}
        isProductActive={editor.isProductActive}
        onToggleActive={() => { if (!formLocked) editor.setIsProductActive(!editor.isProductActive); }}
        onDelete={!admin && mode === 'edit' && !formLocked ? () => editor.setShowDeleteModal(true) : undefined}
        errorMessage={editor.errorMessage}
        onClearError={() => editor.setErrorMessage(null)}
        successMessage={editor.successMessage}
        onClearSuccess={() => editor.setSuccessMessage(null)}
      />

      {editor.editRecovery && <div role="alert" className="space-y-3 rounded-xl border border-brand-border bg-white p-4">
        <p className="font-bold">{editor.editRecovery.canRetry ? 'حُفظت بعض التغييرات وتعذر إكمال الباقي' : 'راجع حالة المنتج قبل متابعة الحفظ'}</p>
        <p>{editor.editRecovery.message}</p>
        <div className="flex flex-wrap gap-2">
          {editor.editRecovery.canRetry && <button type="button" disabled={editor.isSubmitting} className="min-h-11 rounded-lg bg-brand-primary px-4 font-bold text-white disabled:opacity-50" onClick={() => void editor.retrySave()}>إكمال حفظ التغييرات</button>}
          <Link href={editor.listHref} className="inline-flex min-h-11 items-center rounded-lg border border-brand-border px-4 font-bold">العودة إلى المنتجات</Link>
        </div>
      </div>}
      <form onSubmit={save}>
        <fieldset disabled={formLocked} className="min-w-0 space-y-6">
        {/* Card 1: Information & Gallery */}
        <ProductInfoAndMediaCard
          sectionField={admin ? <label className="block text-sm font-bold">قسم المتجر
            <select className="mt-2 w-full rounded-xl border border-brand-border p-3" value={editor.sectionId ?? ''}
              onChange={e => editor.setSectionDraft(e.target.value || null)}>
              <option value="">بدون قسم</option>
              {admin.store.sections?.map(section => <option key={section._id} value={section._id}>{section.name}</option>)}
            </select>
          </label> : storeSections.data ? <SectionPicker list={storeSections.data} value={editor.sectionId}
            onChange={editor.setSectionDraft} onEditing={setCreatingSection}
            label={editor.isRestaurantStore ? 'قسم القائمة' : 'القسم داخل متجرك'}
            hint={editor.isRestaurantStore ? 'مثل «الوجبات» أو «المشروبات».' : 'لتنظيم منتجاتك، مثل «العروض» أو «وصل حديثًا».'} />
            : storeSections.isError ? <p role="alert" className="text-sm">تعذّر تحميل أقسام المتجر. <button type="button" onClick={() => void storeSections.refetch()}>إعادة المحاولة</button></p>
            : <p role="status" className="text-xs">جارٍ تحميل أقسام المتجر…</p>}
          isRestaurantStore={editor.isRestaurantStore}
          title={editor.title}
          setTitle={editor.setTitle}
          categoryId={editor.categoryId}
          onCategoryChange={editor.handleCategoryChange}
          categories={editor.categories}
          isLoadingCategories={editor.isLoadingCategories}
          isCategoriesError={editor.isCategoriesError}
          onRetryCategories={editor.retryCategories}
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
          protectedImages={[
            ...(editor.product?.variants || []).flatMap((variant) => [...(variant.images || []), ...(variant.image ? [variant.image] : [])]),
            ...[...editor.matrix.variantsRows, ...editor.matrix.optionRemovedRows].flatMap((row) => row.image ? [row.image] : []),
          ]}
        />

        {/* Card 2: Pricing, Stock & Progressive Options */}
        {mode === 'edit' && editor.isRestaurantStore && !editor.activeCategory && (
          <div role="status" className="rounded-xl border border-brand-border p-3 text-sm">
            {editor.isLoadingCategories ? 'جارٍ تحميل خيارات الوجبات…' : editor.isCategoriesError ? (
              <>تعذر تحميل خيارات الوجبات. <button type="button" className="underline" onClick={() => void editor.retryCategories()}>إعادة المحاولة</button></>
            ) : 'يمكن تعديل الوجبة الحالية. لإضافة خيارات جديدة يلزم ربطها بفئة وجبات المطاعم من الإدارة.'}
          </div>
        )}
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
          isRestaurantStore={editor.isRestaurantStore}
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
        <ProductStickyBottomBar adminHref={admin?.listHref}
          mode={mode}
          hasVariantsUnderTheHood={editor.hasVariantsUnderTheHood}
          enabledVariantsCount={enabledVariantsCount}
          isDirty={editor.isDirty}
          isSubmitting={editor.isSubmitting}
          hasPendingOptions={creatingSection || (mode === 'edit' || createVariantMode) && editor.matrix.hasPendingOptions}
        />
        </fieldset>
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
        key={pickerRow?.id ?? 'closed'}
        isOpen={Boolean(pickerRow) && !formLocked}
        onClose={() => editor.setGalleryPickerRowIdx(null)}
        images={galleryChoices}
        currentImage={pickerRow?.image}
        canClear={Boolean(pickerRow?.imageFile || pickerRow?.image !== originalImage)}
        clearLabel={pickerRow?.dbId ? 'استعادة الصورة المحفوظة' : 'استخدام الغلاف'}
        onSelectImage={(imgUrl) => {
          if (pickerIndex !== null) editor.matrix.handleUpdateVariantRow(pickerIndex, { image: imgUrl, imageFile: independentFiles.get(imgUrl) });
        }}
        onClearImage={() => {
          if (pickerIndex !== null) editor.matrix.handleUpdateVariantRow(pickerIndex, { image: originalImage, imageFile: undefined });
        }}
        onUploadFile={(file) => {
          if (pickerIndex === null) return false;
          const image = URL.createObjectURL(file);
          variantPreviews.current.push(image);
          editor.matrix.handleUpdateVariantRow(pickerIndex, { image, imageFile: file });
          return true;
        }}
      />

      {/* Add Single Variant Modal */}
      {editor.showAddSingleModal && <ProductVariantModal
        isOpen
        isRestaurantStore={editor.isRestaurantStore}
        onClose={() => editor.setShowAddSingleModal(false)}
        requiredKeys={editor.singleVariantRequiredKeys}
        chooseMealKeys={editor.isRestaurantStore && !editor.hasOptions && !Object.keys(editor.matrix.variantsRows[0]?.attributes ?? {}).length}
        categoryAttributes={editor.categoryAttributes}
        selectedAttributeValues={editor.matrix.selectedAttributeValues}
        existingRows={editor.matrix.variantsRows}
        images={galleryChoices}
        defaultPrice={editor.basePrice}
        defaultCompareAtPrice={editor.isRestaurantStore ? editor.matrix.variantsRows[0]?.compareAtPrice ?? editor.baseCompareAtPrice : editor.baseCompareAtPrice}
        defaultStock={editor.baseStock}
        onAddVariant={(attributes, price, stock, image, compareAtPrice) =>
          editor.matrix.handleAddSingleCustomVariant(attributes, price, stock, image, compareAtPrice, image ? independentFiles.get(image) : undefined)
        }
      />}
    </div>
  );
}

import { coerceAttributesForSave } from '@/shared/lib/attributeUtils';
import { merchantService } from '../services/merchant.service';
import type { SaveProductStudioPayload } from './useMerchantQueries';

export class EditSaveUncertainError extends Error {
  constructor(message: string, public readonly outcome: 'partial' | 'unknown') {
    super(message);
  }
}

export async function saveEditedProduct(payload: SaveProductStudioPayload) {
  const { productId, product, variantsRows, attributeTypes, rawDbVariants = [], deletedDbIds = [], images, imageFiles } = payload;
  if (!productId || !product) throw new Error('تعذر التحقق من المنتج. أعد تحميل الصفحة.');
  const ids = new Set(rawDbVariants.map((v) => String(v._id)));
  const deleted = [...new Set(deletedDbIds)];
  if (deleted.some((id) => !ids.has(id)) || variantsRows.some((r) => r.dbId && !ids.has(String(r.dbId)))) {
    throw new Error('تغيرت بيانات التوليفات. أعد تحميل الصفحة قبل الحفظ.');
  }
  const updates: Parameters<typeof merchantService.batchUpdateVariants>[1] = [];
  const creates: Parameters<typeof merchantService.batchCreateVariants>[1] = [];
  for (const row of variantsRows) {
    if (!row.dbId) {
      if (row.status === 'inActive' || row.isEnabled === false) throw new Error('يجب أن تكون التوليفة الجديدة نشطة عند إضافتها. يمكنك تغيير حالتها بعد حفظها.');
      creates.push({ attributes: coerceAttributesForSave(row.attributes, attributeTypes), price: Number(row.price), stock: Number(row.stock), ...(row.compareAtPrice !== '' && row.compareAtPrice != null ? { compareAtPrice: Number(row.compareAtPrice) } : {}) });
      continue;
    }
    const original = rawDbVariants.find((v) => String(v._id) === String(row.dbId))!;
    const originalImage = original.images?.[0] || original.image;
    if ((row.image || undefined) !== (originalImage || undefined)) {
      throw new Error('لا يمكن تعديل صورة التوليفة المحفوظة من هذه الصفحة.');
    }
    const update: (typeof updates)[number] = { variantId: String(row.dbId) };
    if (Number(row.price) !== Number(original.price)) update.price = Number(row.price);
    if (Number(row.stock) !== Number(original.stock)) update.stock = Number(row.stock);
    const compareAtPrice = row.compareAtPrice === '' || row.compareAtPrice == null ? null : Number(row.compareAtPrice);
    if (compareAtPrice !== (original.compareAtPrice ?? null)) update.compareAtPrice = compareAtPrice;
    const oldStatus = original.status || (original.isActive === false ? 'inActive' : 'active');
    const status = row.status === 'inActive' ? 'inActive' : 'active';
    if (status !== oldStatus) update.status = status;
    const attributes = coerceAttributesForSave(row.attributes, attributeTypes);
    const oldAttributes = coerceAttributesForSave(original.attributes || {}, attributeTypes);
    if (Object.keys(attributes).length !== Object.keys(oldAttributes).length || Object.entries(attributes).some(([key, value]) => oldAttributes[key] !== value)) update.attributes = attributes;
    if (Object.keys(update).length > 1) updates.push(update);
  }
  if (!variantsRows.length && rawDbVariants.length && !deleted.includes(String(rawDbVariants[0]._id))) {
    const original = rawDbVariants[0];
    const update: (typeof updates)[number] = { variantId: String(original._id) };
    if (Number(payload.basePrice) !== Number(original.price)) update.price = Number(payload.basePrice);
    if (Number(payload.baseStock) !== Number(original.stock)) update.stock = Number(payload.baseStock);
    const compareAtPrice = payload.baseCompareAtPrice === '' || payload.baseCompareAtPrice == null ? null : Number(payload.baseCompareAtPrice);
    if (compareAtPrice !== (original.compareAtPrice ?? null)) update.compareAtPrice = compareAtPrice;
    if (Object.keys(update).length > 1) updates.push(update);
  }
  const initialCategory = typeof product.categoryId === 'object' && product.categoryId ? product.categoryId._id : product.categoryId;
  const initialImages = product.images || [];
  const referencedImages = rawDbVariants.map((variant) => variant.images?.[0] || variant.image).filter(Boolean);
  if (initialImages.some((url) => referencedImages.includes(url) && !images.includes(url))) {
    throw new Error('لا يمكن حذف صورة مرتبطة بتوليفة محفوظة؛ أضف صوراً أو غيّر ترتيبها فقط.');
  }
  const imagesChanged = imageFiles.length > 0 || images.length !== initialImages.length || images.some((url, index) => url !== initialImages[index]);
  const kept = images.filter((url) => !url.startsWith('blob:') && !url.startsWith('data:'));
  const base: Parameters<typeof merchantService.updateProductBase>[1] = {};
  if (payload.cleanTitle !== (product.title || product.name || '').trim()) base.title = payload.cleanTitle;
  if (payload.description.trim() !== (product.description || '').trim()) base.description = payload.description.trim();
  if (payload.categoryId && payload.categoryId !== initialCategory) base.categoryId = payload.categoryId;
  if (payload.isProductActive !== (product.isActive !== false)) base.status = payload.isProductActive ? 'active' : 'inActive';
  if (imagesChanged) { base.existingImages = kept; base.imageFiles = imageFiles; }
  let completed = 0;
  const run = async (operation: () => Promise<{ success: boolean; data?: unknown; message?: string; statusCode?: number }>) => {
    let result;
    try {
      result = await operation();
    } catch (error) {
      throw new EditSaveUncertainError(error instanceof Error ? error.message : 'تعذر إكمال الحفظ', 'unknown');
    }
    if (!result.success) {
      const message = result.message || 'تعذر إكمال الحفظ';
      const rejected = result.statusCode !== undefined && result.statusCode >= 400 && result.statusCode < 500 && result.statusCode !== 408;
      if (!rejected) throw new EditSaveUncertainError(message, 'unknown');
      if (completed) throw new EditSaveUncertainError(message, 'partial');
      throw new Error(message);
    }
    completed++;
    return result;
  };
  try {
    if (Object.keys(base).length) {
      const result = await run(() => merchantService.updateProductBase(productId, base));
      if (imagesChanged && imageFiles.length) {
        const returned = (result.data as { product?: { images?: string[] } } | undefined)?.product?.images;
        if (!returned || returned.length !== images.length) throw new EditSaveUncertainError('تعذر تأكيد ترتيب الصور المحفوظة', 'partial');
        let uploadIndex = kept.length;
        const ordered = images.map((image) => kept.includes(image) ? image : returned[uploadIndex++]);
        if (ordered.some((image, index) => image !== returned[index])) await run(() => merchantService.updateProductBase(productId, { existingImages: ordered }));
      }
    }
    if (updates.length) await run(() => merchantService.batchUpdateVariants(productId, updates));
    if (creates.length) await run(() => merchantService.batchCreateVariants(productId, creates));
    if (deleted.length) await run(() => merchantService.batchDeleteVariants(productId, deleted));
  } catch (error) {
    if (!(error instanceof EditSaveUncertainError) && completed) throw new EditSaveUncertainError(error instanceof Error ? error.message : 'تعذر إكمال الحفظ', 'partial');
    throw error;
  }
  return { productId, title: payload.cleanTitle };
}

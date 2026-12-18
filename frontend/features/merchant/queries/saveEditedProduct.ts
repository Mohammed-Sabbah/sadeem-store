import { coerceAttributesForSave } from '@/shared/lib/attributeUtils';
import { isDefiniteProductRejection, MAX_VARIANT_IMAGE_FILES, merchantService } from '../services/merchant.service';
import type { SaveProductStudioPayload } from './useMerchantQueries';

export class EditSaveUncertainError extends Error {
  constructor(message: string, public readonly outcome: 'partial' | 'unknown' | 'conflict') {
    super(message);
  }
}

type SaveStep = () => Promise<{ success: boolean; message?: string; statusCode?: number }>;

export interface EditProductSession {
  steps?: SaveStep[];
  completed: number;
  blocked?: EditSaveUncertainError;
}

function planEditSave(payload: SaveProductStudioPayload, productId: string, product: NonNullable<SaveProductStudioPayload['product']>) {
  const { variantsRows, attributeTypes, rawDbVariants = [], deletedDbIds = [], images, imageFiles } = payload;
  const ids = new Set(rawDbVariants.map((v) => String(v._id)));
  const deleted = [...new Set(deletedDbIds)];
  if (deleted.some((id) => !ids.has(id)) || variantsRows.some((r) => r.dbId && !ids.has(String(r.dbId)))) {
    throw new Error('تغيرت بيانات التوليفات. أعد تحميل الصفحة قبل الحفظ.');
  }
  const updates: Parameters<typeof merchantService.batchUpdateVariants>[1] = [];
  const creates: Parameters<typeof merchantService.batchCreateVariants>[1] = [];
  const imageUpdates: Array<{ variantId: string; file: File }> = [];
  const imageCreates: Array<{ variant: (typeof creates)[number]; file: File }> = [];
  const kept = images.filter((url) => !url.startsWith('blob:') && !url.startsWith('data:'));
  const localImages = images.filter((url) => !kept.includes(url));
  if (localImages.length !== imageFiles.length) throw new Error('تعذر مطابقة صور المنتج مع ملفاتها.');
  const galleryFiles = new Map(localImages.map((url, index) => [url, imageFiles[index]]));
  for (const row of variantsRows) {
    const original = row.dbId ? rawDbVariants.find((v) => String(v._id) === String(row.dbId)) : undefined;
    const originalImage = original?.images?.[0] || original?.image;
    const nextImage = row.image || undefined;
    const imageChanged = nextImage !== (originalImage || undefined);
    const file = row.imageFile ?? (nextImage ? galleryFiles.get(nextImage) : undefined);
    const usesCover = !original && nextImage === images[0] && !row.imageFile;
    if (imageChanged && !file && (original || (nextImage && !usesCover))) {
      throw new Error('اختر ملف صورة للتوليفة أو أعد تعيين صورتها السابقة.');
    }
    if (!row.dbId) {
      if (row.status === 'inActive' || row.isEnabled === false) throw new Error('يجب أن تكون التوليفة الجديدة نشطة عند إضافتها. يمكنك تغيير حالتها بعد حفظها.');
      const variant = {
        attributes: coerceAttributesForSave(row.attributes, attributeTypes),
        price: Number(row.price),
        ...(!payload.isRestaurantStore ? { stock: Number(row.stock) } : {}),
        ...(row.compareAtPrice !== '' && row.compareAtPrice != null ? { compareAtPrice: Number(row.compareAtPrice) } : {}),
      };
      if (file && !usesCover) imageCreates.push({ variant, file });
      else creates.push(variant);
      continue;
    }
    if (!original) continue;
    if (file && (imageChanged || row.imageFile)) imageUpdates.push({ variantId: String(row.dbId), file });
    const update: (typeof updates)[number] = { variantId: String(row.dbId) };
    if (Number(row.price) !== Number(original.price)) update.price = Number(row.price);
    if (!payload.isRestaurantStore && Number(row.stock) !== Number(original.stock)) {
      update.stock = Number(row.stock);
      update.expectedStock = Number(original.stock);
    }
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
    if (!payload.isRestaurantStore && Number(payload.baseStock) !== Number(original.stock)) {
      update.stock = Number(payload.baseStock);
      update.expectedStock = Number(original.stock);
    }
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
  const base: Parameters<typeof merchantService.updateProductBase>[1] = {};
  if (payload.cleanTitle !== (product.title || product.name || '').trim()) base.title = payload.cleanTitle;
  if (payload.description.trim() !== (product.description || '').trim()) base.description = payload.description.trim();
  if (payload.categoryId && payload.categoryId !== initialCategory) base.categoryId = payload.categoryId;
  if (payload.isProductActive !== (product.isActive !== false)) base.status = payload.isProductActive ? 'active' : 'inActive';
  if (imagesChanged) { base.existingImages = kept; base.imageFiles = imageFiles; }
  const steps: SaveStep[] = [];
  if (Object.keys(base).length) {
    let returnedImages: string[] | undefined;
    steps.push(async () => {
      const result = await merchantService.updateProductBase(productId, base);
      returnedImages = (result.data as { product?: { images?: string[] } } | undefined)?.product?.images;
      return result;
    });
    if (imageFiles.length) steps.push(async () => {
      if (!Array.isArray(returnedImages) || returnedImages.length !== images.length ||
          returnedImages.some((url, index) => typeof url !== 'string' || !url || (index < kept.length && url !== kept[index]))) {
        throw new EditSaveUncertainError('تعذر تأكيد ترتيب الصور المحفوظة', 'unknown');
      }
      let uploadIndex = kept.length;
      const ordered = images.map((image) => kept.includes(image) ? image : returnedImages![uploadIndex++]);
      if (ordered.every((image, index) => image === returnedImages![index])) return { success: true };
      return merchantService.updateProductBase(productId, { existingImages: ordered });
    });
  }
  if (updates.length) steps.push(() => merchantService.batchUpdateVariants(productId, updates));
  for (let index = 0; index < imageUpdates.length; index += MAX_VARIANT_IMAGE_FILES) {
    const batch = imageUpdates.slice(index, index + MAX_VARIANT_IMAGE_FILES);
    steps.push(() => merchantService.batchUpdateVariants(productId, batch.map(({ variantId }) => ({ variantId })), batch.map(({ file }) => file)));
  }
  if (creates.length) steps.push(() => merchantService.batchCreateVariants(productId, creates));
  for (let index = 0; index < imageCreates.length; index += MAX_VARIANT_IMAGE_FILES) {
    const batch = imageCreates.slice(index, index + MAX_VARIANT_IMAGE_FILES);
    steps.push(() => merchantService.batchCreateVariants(productId, batch.map(({ variant }) => variant), batch.map(({ file }) => file)));
  }
  if (deleted.length) steps.push(() => merchantService.batchDeleteVariants(productId, deleted));
  return steps;
}

export async function saveEditedProduct(payload: SaveProductStudioPayload) {
  const { productId, product, editSession: session = { completed: 0 } } = payload;
  if (!productId || !product) throw new Error('تعذر التحقق من المنتج. أعد تحميل الصفحة.');
  if (session.blocked) throw session.blocked;
  session.steps ??= planEditSave(payload, productId, product);
  while (session.completed < session.steps.length) {
    let result;
    try {
      result = await session.steps[session.completed]();
    } catch (error) {
      session.blocked = error instanceof EditSaveUncertainError ? error
        : new EditSaveUncertainError(error instanceof Error ? error.message : 'تعذر إكمال الحفظ', 'unknown');
      throw session.blocked;
    }
    if (!result.success) {
      const message = result.message || 'تعذر إكمال الحفظ';
      if (!isDefiniteProductRejection(result.statusCode)) {
        session.blocked = new EditSaveUncertainError(message, 'unknown');
        throw session.blocked;
      }
      if (result.statusCode === 409 && message === 'Stock changed concurrently. Refresh and try again.') {
        session.blocked = new EditSaveUncertainError('تغير المخزون منذ فتح المنتج. أعد فتحه لتحميل الكمية الحالية.', 'conflict');
        throw session.blocked;
      }
      if (session.completed) throw new EditSaveUncertainError(message, 'partial');
      throw new Error(message);
    }
    session.completed++;
  }
  return { productId, title: payload.cleanTitle };
}

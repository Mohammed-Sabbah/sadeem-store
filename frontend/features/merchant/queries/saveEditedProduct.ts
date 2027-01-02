import { coerceAttributesForSave } from '@/shared/lib/attributeUtils';
import type { ServiceResult } from '@/shared/types/api.types';
import { isDefiniteProductRejection, variantImageBatches, variantStockConflict, merchantService } from '../services/merchant.service';
import type { SaveProductStudioPayload } from './useMerchantQueries';

export class EditSaveUncertainError extends Error {
  constructor(message: string, public readonly outcome: 'partial' | 'unknown' | 'conflict') {
    super(message);
  }
}

type SaveStep = () => Promise<ServiceResult<unknown>>;

export interface EditProductSession {
  steps?: SaveStep[];
  completed: number;
  blocked?: EditSaveUncertainError;
}

function planEditSave(payload: SaveProductStudioPayload, productId: string, product: NonNullable<SaveProductStudioPayload['product']>) {
  const { variantsRows, attributeTypes, rawDbVariants = [], deletedDbIds = [], images, imageFiles } = payload;
  const write = { admin: Boolean(payload.admin), version: product.updatedAt || 'legacy' };
  const ids = new Set(rawDbVariants.map((v) => String(v._id)));
  const deleted = [...new Set(deletedDbIds)];
  if (deleted.some((id) => !ids.has(id)) || variantsRows.some((r) => r.dbId && !ids.has(String(r.dbId)))) {
    throw new Error('تغيرت بيانات التوليفات. أعد تحميل الصفحة قبل الحفظ.');
  }
  const updates: Parameters<typeof merchantService.batchUpdateVariants>[1] = [];
  const creates: Parameters<typeof merchantService.batchCreateVariants>[1] = [];
  const imageUpdates: Array<{ row: { variantId: string }; file: File }> = [];
  const imageCreates: Array<{ row: (typeof creates)[number]; file: File }> = [];
  const kept = images.filter((url) => !url.startsWith('blob:') && !url.startsWith('data:'));
  const localImages = images.filter((url) => !kept.includes(url));
  if (localImages.length !== imageFiles.length) throw new Error('تعذر مطابقة صور المنتج مع ملفاتها.');
  const savedImages = new Set(rawDbVariants.map((variant) => variant.images?.[0] || variant.image).filter(Boolean));
  const galleryUrls = new Map<string, string>();
  const resolveImage = <T extends { imageRef?: string }>(row: T) =>
    row.imageRef ? { ...row, imageRef: galleryUrls.get(row.imageRef) ?? row.imageRef } : row;
  for (const row of variantsRows) {
    const original = row.dbId ? rawDbVariants.find((v) => String(v._id) === String(row.dbId)) : undefined;
    const originalImage = original?.images?.[0] || original?.image;
    const nextImage = row.image || undefined;
    const imageChanged = nextImage !== (originalImage || undefined);
    const file = row.imageFile;
    const imageRef = imageChanged && !file && (original || nextImage !== images[0]) ? nextImage : undefined;
    if (imageChanged && !file && (!nextImage || (!images.includes(nextImage) && !savedImages.has(nextImage)))) {
      throw new Error('اختر ملف صورة للتوليفة أو أعد تعيين صورتها السابقة.');
    }
    if (!row.dbId) {
      if (row.status === 'inActive' || row.isEnabled === false) throw new Error('يجب أن تكون التوليفة الجديدة نشطة عند إضافتها. يمكنك تغيير حالتها بعد حفظها.');
      const variant = {
        attributes: coerceAttributesForSave(row.attributes, attributeTypes),
        price: Number(row.price),
        ...(!payload.isRestaurantStore && { stock: Number(row.stock) }),
        ...(row.compareAtPrice !== '' && row.compareAtPrice != null ? { compareAtPrice: Number(row.compareAtPrice) } : {}),
      };
      if (file) imageCreates.push({ row: variant, file });
      else creates.push(imageRef ? { ...variant, imageRef } : variant);
      continue;
    }
    if (!original) continue;
    if (file) imageUpdates.push({ row: { variantId: String(row.dbId) }, file });
    const update: (typeof updates)[number] = { variantId: String(row.dbId) };
    if (imageRef) update.imageRef = imageRef;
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
  if (initialImages.some((url) => savedImages.has(url) && !images.includes(url))) {
    throw new Error('لا يمكن حذف صورة مرتبطة بتوليفة محفوظة؛ أضف صوراً أو غيّر ترتيبها فقط.');
  }
  const imagesChanged = imageFiles.length > 0 || images.length !== initialImages.length || images.some((url, index) => url !== initialImages[index]);
  const base: Parameters<typeof merchantService.updateProductBase>[1] = {};
  if (payload.cleanTitle !== (product.title || product.name || '').trim()) base.title = payload.cleanTitle;
  if (payload.description.trim() !== (product.description || '').trim()) base.description = payload.description.trim();
  if (!payload.isRestaurantStore && payload.categoryId && payload.categoryId !== initialCategory) base.categoryId = payload.categoryId;
  if (payload.sectionId !== undefined && payload.sectionId !== (product.sectionId ?? null)) base.sectionId = payload.sectionId;
  if (payload.isProductActive !== (product.isActive !== false)) base.status = payload.isProductActive ? 'active' : 'inActive';
  if (imagesChanged) { base.existingImages = kept; base.imageFiles = imageFiles; }
  const steps: SaveStep[] = [];
  if (Object.keys(base).length) {
    let returnedImages: string[] | undefined;
    steps.push(async () => {
      const result = await merchantService.updateProductBase(productId, base, write);
      returnedImages = (result.data as { product?: { images?: string[] } } | undefined)?.product?.images;
      return result;
    });
    if (imageFiles.length) steps.push(async () => {
      if (!Array.isArray(returnedImages) || returnedImages.length !== images.length ||
          returnedImages.some((url, index) => typeof url !== 'string' || !url || (index < kept.length && url !== kept[index]))) {
        throw new EditSaveUncertainError('تعذر تأكيد ترتيب الصور المحفوظة', 'unknown');
      }
      localImages.forEach((image, index) => galleryUrls.set(image, returnedImages![kept.length + index]));
      const ordered = images.map((image) => galleryUrls.get(image) ?? image);
      if (ordered.every((image, index) => image === returnedImages![index])) return { success: true };
      return merchantService.updateProductBase(productId, { existingImages: ordered }, write);
    });
  }
  // Link existing variant-only images before replacing their last reference.
  const sharedCreates = creates.filter((row) => row.imageRef && !images.includes(row.imageRef) && savedImages.has(row.imageRef));
  const otherCreates = creates.filter((row) => !sharedCreates.includes(row));
  if (sharedCreates.length) steps.push(() => merchantService.batchCreateVariants(productId, sharedCreates, undefined, write));
  if (updates.length) steps.push(() => merchantService.batchUpdateVariants(productId, updates.map(resolveImage), undefined, write));

  const uploaded = new Map<File, string>();
  const updatedFiles = new Set(imageUpdates.map(({ file }) => file));
  const sharedUploads = imageCreates.filter(({ file }) => updatedFiles.has(file));
  for (const { files, rows } of variantImageBatches(imageUpdates)) {
    steps.push(async () => {
      const result = await merchantService.batchUpdateVariants(productId, rows, files, write);
      if (result.success) {
        const urls = (result.data as { uploadedImages?: string[] } | undefined)?.uploadedImages;
        files.forEach((file, index) => {
          if (urls?.[index]) uploaded.set(file, urls[index]);
        });
      }
      return result;
    });
  }
  if (otherCreates.length || sharedUploads.length) steps.push(() => {
    const rows = otherCreates.map(resolveImage);
    for (const { row, file } of sharedUploads) {
      const imageRef = uploaded.get(file);
      if (!imageRef) throw new EditSaveUncertainError('تعذر تأكيد رابط صورة التوليفة المحفوظة.', 'unknown');
      rows.push({ ...row, imageRef });
    }
    return merchantService.batchCreateVariants(productId, rows, undefined, write);
  });
  for (const { files, rows } of variantImageBatches(imageCreates.filter(({ file }) => !updatedFiles.has(file)))) {
    steps.push(() => merchantService.batchCreateVariants(productId, rows, files, write));
  }
  if (deleted.length) steps.push(() => merchantService.batchDeleteVariants(productId, deleted, write));
  return steps.map(step => async () => {
    const result = await step();
    const updatedAt = (result.data as { product?: { updatedAt?: string } } | undefined)?.product?.updatedAt;
    if (result.success && updatedAt) write.version = updatedAt;
    return result;
  });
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
      if (variantStockConflict(result.statusCode, result.details?.code, message) === 'changed') {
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

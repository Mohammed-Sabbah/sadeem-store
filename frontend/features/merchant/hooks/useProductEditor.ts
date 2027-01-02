'use client';

import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useContext } from 'react';
import { MerchantContext } from '../context/MerchantContext';
import type { ProductItem, ProductVariant } from '../types/merchant.types';
import type { ProductEditorMode, VariantRowState } from '../types/product-studio.types';
import { useProductCategories } from './useProductCategories';
import { useProductMedia } from './useProductMedia';
import { MAX_PRODUCT_IMAGES } from '../utils/productMedia';
import { productListHref } from '../utils/productReturn';
import { useVariantMatrix } from './useVariantMatrix';
import {
  useMerchantProductDetailQuery,
  useSaveProductStudioMutation,
  useDeleteProductMutation,
} from '../queries/useMerchantQueries';
import { useToast } from '@/components/ui/toast';
import { getAttributeKey, getAttributeDisplayName, normalizeAttributeType } from '@/shared/lib/attributeUtils';
import type { CreateProductSession } from '../services/merchant.service';
import type { SaveProductStudioPayload } from '../queries/useMerchantQueries';
import { EditSaveUncertainError, type EditProductSession } from '../queries/saveEditedProduct';
import { useMerchantKeys } from '../queries/useMerchantKeys';

const CREATE_RECOVERY_KEY = 'merchant-product-create-recovery';
function readRecoveryMarker(key: string): string | null {
  try { return sessionStorage.getItem(key); } catch { return null; }
}
function writeRecoveryMarker(key: string | null, value?: string) {
  if (!key) return;
  try {
    if (value) sessionStorage.setItem(key, value);
    else sessionStorage.removeItem(key);
  } catch { /* Recovery remains available while this page stays open. */ }
}

function createRecoveryFromMarker(id: string) {
  return {
    productId: id === 'unknown' ? undefined : id,
    canRetry: false,
    message: id === 'unknown'
      ? 'تعذر تأكيد نتيجة محاولة سابقة. تحقق من القائمة قبل إنشاء المنتج مجدداً.'
      : 'حُفظ المنتج، لكن تعذر استكمال العملية بعد إعادة تحميل الصفحة. راجع المنتج في القائمة.',
  };
}

export interface AdminEditor {
  store: { _id: string; name: string; storeType: 'general' | 'restaurant'; sections?: { _id: string; name: string }[] };
  initial?: ProductItem;
  category?: string;
  another: (category: string) => void;
  listHref: string;
}

interface UseProductEditorOptions {
  admin?: AdminEditor;
  mode: ProductEditorMode;
  productId?: string;
}

export function useProductEditor({ mode, productId, admin }: UseProductEditorOptions) {
  const merchant = useContext(MerchantContext);
  const { isCurrent: merchantCurrent } = useMerchantKeys();
  const isCurrent = admin ? () => true : merchantCurrent;
  const another = useRef(false);
  const pageActive = useRef(true);
  useEffect(() => {
    pageActive.current = true;
    return () => { pageActive.current = false; };
  }, []);
  const router = useRouter();
  const returnQuery = useSearchParams().get('returnQuery');
  const listHref = admin?.listHref ?? productListHref(returnQuery);
  const store = admin?.store ?? merchant?.store;
  const storeError = merchant?.isError;
  const refreshData = async () => { await merchant?.refreshData(); };
  const isRestaurantStore = store?.storeType === 'restaurant';
  const recoveryKey = store?._id ? `${CREATE_RECOVERY_KEY}:${admin ? 'admin:' : ''}${store._id}` : null;
  const toast = useToast();

  // Basic Info State
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [sectionDraft, setSectionDraft] = useState<string | null | undefined>(() => {
    const id = new URLSearchParams(returnQuery || '').get('sectionId');
    return mode === 'create' && id && /^[a-f\d]{24}$/i.test(id) ? id : undefined;
  });
  const [basePrice, setBasePrice] = useState<number | ''>('');
  const [baseCompareAtPrice, setBaseCompareAtPrice] = useState<number | ''>('');
  const [baseStock, setBaseStock] = useState<number | ''>(10);
  const [isProductActive, setIsProductActive] = useState(true);

  // Edit Mode Specific State
  const [product, setProduct] = useState<ProductItem | null>(null);
  const [rawDbVariants, setRawDbVariants] = useState<ProductVariant[]>([]);
  const [deletedDbIds, setDeletedDbIds] = useState<string[]>([]);
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  // Status & UI Modals
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [galleryPickerRowIdx, setGalleryPickerRowIdx] = useState<number | null>(null);
  const [showAddSingleModal, setShowAddSingleModal] = useState(false);
  const createSession = useRef<CreateProductSession>({ completed: 0 });
  const pendingPayload = useRef<SaveProductStudioPayload | null>(null);
  const savingRef = useRef(false);
  const hydratedProductId = useRef<string | undefined>(undefined);
  const [recovery, setRecovery] = useState<{ productId?: string; message: string; canRetry: boolean } | null>(null);
  const [editRecovery, setEditRecovery] = useState<{ message: string; canRetry: boolean } | null>(null);

  useEffect(() => {
    if (mode !== 'create' || !recoveryKey) return;
    const id = readRecoveryMarker(recoveryKey);
    if (id) setRecovery(createRecoveryFromMarker(id));
  }, [mode, recoveryKey]);

  // Sub-hooks
  const categoriesHook = useProductCategories(store?.storeType, mode === 'create');
  const mediaHook = useProductMedia();
  const matrixHook = useVariantMatrix({ isRestaurantStore });
  const { setCategoryId } = categoriesHook;
  const { setImages } = mediaHook;
  const { setActiveOptionKeys, setSelectedAttributeValues, setVariantsRows, seedAppliedOptions } = matrixHook;

  // TanStack Query Hooks (Server State & Mutations)
  const productDetailQuery = useMerchantProductDetailQuery(!admin && mode === 'edit' ? productId : undefined, store?._id, returnQuery || undefined);
  const saveMutation = useSaveProductStudioMutation();
  const deleteMutation = useDeleteProductMutation();

  const isLoadingProduct = !store ? !storeError : mode === 'edit' && !product && !productDetailQuery.isError;
  const isSubmitting = saveMutation.isPending;
  const isDeleting = deleteMutation.isPending;

  // Gatekeeper: Redirect unapproved stores
  useEffect(() => {
    if (!admin && merchant?.store && !merchant.isLoading && merchant.store.approveStatus !== 'approved') {
      router.replace('/merchant/pending-approval');
    }
  }, [admin, merchant, router]);

  // Hydrate local form state when product data is fetched via TanStack Query
  useEffect(() => {
    const prod = admin?.initial ?? (productDetailQuery.isFetchedAfterMount && productDetailQuery.isSuccess ? productDetailQuery.data : null);
    if (!prod || !productId || hydratedProductId.current === productId) return;
    hydratedProductId.current = productId;

    const duplicate = mode === 'create';
    if (!duplicate) setProduct(prod);
    setSectionDraft(duplicate ? prod.sectionId : undefined);
    setTitle(prod.title || prod.name || '');
    setDescription(prod.description || '');

    const catId =
      typeof prod.categoryId === 'object' && prod.categoryId !== null
        ? prod.categoryId._id
        : prod.categoryId;
    if (catId) {
      setCategoryId(catId);
    }

    setIsProductActive(prod.isActive !== false);

    const loadedImages = Array.isArray(prod.images) ? prod.images : [];
    setImages(loadedImages);

    const loadedVariants: ProductVariant[] = prod.variants || [];
    setRawDbVariants(loadedVariants);

    // Derive active options and rows
    const collectedOptionKeys = new Set<string>();
    const collectedValues: Record<string, Set<string>> = {};

    const initialRows: VariantRowState[] = loadedVariants.map((v: ProductVariant) => {
      const vAttrs = v.attributes || {};
      Object.entries(vAttrs).forEach(([k, val]) => {
        collectedOptionKeys.add(k);
        if (!collectedValues[k]) collectedValues[k] = new Set();
        if (val != null && String(val).trim()) collectedValues[k].add(String(val).trim());
      });

      const vStatus =
        (v.status as 'active' | 'inActive') ||
        (v.isActive !== false ? 'active' : 'inActive');

      return {
        id: String(v._id),
        dbId: duplicate ? undefined : String(v._id),
        attributes: vAttrs,
        price: v.price !== undefined ? v.price : '',
        compareAtPrice: v.compareAtPrice == null ? '' : Number(v.compareAtPrice),
        stock: duplicate ? 0 : v.stock !== undefined ? v.stock : 10,
        sku: v.sku || '',
        status: vStatus,
        isEnabled: vStatus === 'active',
        image: v.images && v.images.length > 0 ? v.images[0] : v.image,
      };
    });

    const parsedValues: Record<string, string[]> = {};
    Object.entries(collectedValues).forEach(([k, set]) => {
      parsedValues[k] = Array.from(set);
    });

    const keys = Array.from(collectedOptionKeys);
    setActiveOptionKeys(keys);
    setSelectedAttributeValues(parsedValues);
    setVariantsRows(duplicate && !keys.length && initialRows.length === 1 ? [] : initialRows);
    seedAppliedOptions(keys, parsedValues);

    if (loadedVariants.length > 0) {
      setBasePrice(loadedVariants[0].price !== undefined ? loadedVariants[0].price : '');
      setBaseCompareAtPrice(loadedVariants[0].compareAtPrice ? Number(loadedVariants[0].compareAtPrice) : '');
      setBaseStock(duplicate ? 0 : loadedVariants[0].stock !== undefined ? loadedVariants[0].stock : 10);
    } else {
      const fallbackPrice = prod.price !== undefined ? prod.price : prod.minPrice;
      setBasePrice(fallbackPrice !== undefined ? fallbackPrice : '');
      setBaseCompareAtPrice(prod.compareAtPrice ? Number(prod.compareAtPrice) : '');
      setBaseStock(duplicate ? 0 : prod.totalStock !== undefined ? prod.totalStock : 10);
    }
  }, [
    admin?.initial, mode, productId, productDetailQuery.data, productDetailQuery.isFetchedAfterMount, productDetailQuery.isSuccess,
    setCategoryId, setImages, setActiveOptionKeys, setSelectedAttributeValues, setVariantsRows, seedAppliedOptions,
  ]);

  const retainedCategory = useRef(admin?.category);
  useEffect(() => {
    if (retainedCategory.current && categoriesHook.categories.some(c => c._id === retainedCategory.current)) {
      setCategoryId(retainedCategory.current);
      retainedCategory.current = undefined;
    }
  }, [categoriesHook.categories, setCategoryId]);

  const handleCategoryChange = (newCatId: string) => {
    const nextCategory = categoriesHook.categories.find((category) => category._id === newCatId);
    if (!nextCategory || newCatId === categoriesHook.categoryId) return;
    const nextTypes = new Map((nextCategory.variantAttributes || []).map((attribute) => [getAttributeKey(attribute), normalizeAttributeType(attribute.type)]));
    const draftTypes = new Map(categoriesHook.categoryAttributes.map((attribute) => [getAttributeKey(attribute), normalizeAttributeType(attribute.type)]));
    const draftKeys = new Set([...matrixHook.activeOptionKeys,
      ...matrixHook.appliedOptionKeys,
      ...matrixHook.variantsRows.flatMap((row) => Object.keys(row.attributes))]);
    const incompatibleKey = (key: string) => !nextTypes.has(key) || (draftTypes.has(key) && draftTypes.get(key) !== nextTypes.get(key));
    const incompatible =
      [...draftKeys].some(incompatibleKey) ||
      rawDbVariants.some((row) => Object.entries(row.attributes || {}).some(([key, value]) => nextTypes.get(key) !== typeof value));
    if (incompatible) {
      setErrorMessage('التصنيف المختار لا يدعم جميع الخيارات الحالية. راجع خيارات المنتج والتوليفات قبل تغيير التصنيف.');
      return;
    }
    const compatibleRemovedRows = matrixHook.optionRemovedRows.filter((row) => !Object.keys(row.attributes).some(incompatibleKey));
    if (compatibleRemovedRows.length !== matrixHook.optionRemovedRows.length) {
      if (!window.confirm('تغيير التصنيف سيفقد مسودات التوليفات التي أزلتها من الخيارات ولا يدعمها التصنيف الجديد. هل تريد المتابعة؟')) return;
      matrixHook.setOptionRemovedRows(compatibleRemovedRows);
    }
    setErrorMessage(null);
    categoriesHook.setCategoryId(newCatId);
  };

  const hasOptions = matrixHook.activeOptionKeys.length > 0;
  const hasVariantsUnderTheHood = matrixHook.variantsRows.length > 0;

  const applyEditOptions = () => {
    const { removed, restored } = matrixHook.applyEditOptions(basePrice, baseCompareAtPrice, baseStock);
    setDeletedDbIds((previous) => Array.from(new Set([...previous.filter((id) => !restored.includes(id)), ...removed])));
  };

  // Remove a variant row (track DB id for deletion in edit mode)
  const handleRemoveVariantRow = useCallback(
    (index: number) => {
      const row = matrixHook.variantsRows[index];
      if (row && row.dbId) {
        setDeletedDbIds((prev) => [...prev, row.dbId!]);
      }
      matrixHook.handleRemoveVariantRow(index);
    },
    [matrixHook]
  );

  const handleClearAllVariantRows = useCallback(() => {
    const existingDbIds = matrixHook.variantsRows
      .map((r) => r.dbId)
      .filter((id): id is string => Boolean(id));
    if (existingDbIds.length > 0) {
      setDeletedDbIds((prev) => [...prev, ...existingDbIds]);
    }
    matrixHook.setVariantsRows([]);
  }, [matrixHook]);

  // Deterministic Dirty State Calculation
  const isDirty = useMemo(() => {
    if (mode === 'create') {
      return (
        title.trim() !== '' ||
        description.trim() !== '' ||
        mediaHook.images.length > 0 ||
        matrixHook.activeOptionKeys.length > 0 ||
        matrixHook.variantsRows.length > 0 ||
        basePrice !== '' ||
        baseCompareAtPrice !== '' ||
        (!isRestaurantStore && baseStock !== 10)
      );
    }

    if (!product) return false;
    if (matrixHook.hasPendingOptions) return true;

    // Check basic info
    const initialTitle = product.title || product.name || '';
    if (title.trim() !== initialTitle.trim()) return true;

    const initialDesc = product.description || '';
    if (description.trim() !== initialDesc.trim()) return true;

    const initialCatId =
      typeof product.categoryId === 'object' && product.categoryId !== null
        ? product.categoryId._id
        : product.categoryId;
    if (!isRestaurantStore && categoriesHook.categoryId !== initialCatId) return true;
    if (sectionDraft !== undefined && sectionDraft !== (product.sectionId ?? null)) return true;

    if (isProductActive !== (product.isActive !== false)) return true;

    // Check images
    const initialImages = Array.isArray(product.images) ? product.images : [];
    if (mediaHook.images.length !== initialImages.length) return true;
    for (let i = 0; i < mediaHook.images.length; i++) {
      if (mediaHook.images[i] !== initialImages[i]) return true;
    }
    if (mediaHook.imageFiles.length > 0) return true;

    // Check variants count
    if (deletedDbIds.length > 0) return true;
    if (matrixHook.variantsRows.length !== rawDbVariants.length) return true;

    // Check simple product price & stock
    if (matrixHook.variantsRows.length === 0) {
      if (rawDbVariants.length > 0) {
        const v = rawDbVariants[0];
        if (Number(basePrice) !== Number(v.price)) return true;
        if (Number(baseCompareAtPrice || 0) !== Number(v.compareAtPrice || 0)) return true;
        if (!isRestaurantStore && Number(baseStock) !== Number(v.stock)) return true;
      } else {
        const fallbackPrice = product.price ?? product.minPrice ?? 0;
        if (Number(basePrice) !== Number(fallbackPrice)) return true;
        if (!isRestaurantStore && Number(baseStock) !== Number(product.totalStock || 0)) return true;
      }
      return false;
    }

    // Check rows diff against DB variants
    for (const row of matrixHook.variantsRows) {
      if (!row.dbId) return true; // newly added row

      const originalVar = rawDbVariants.find((v) => String(v._id) === String(row.dbId));
      if (!originalVar) return true;
      if (isRestaurantStore && Object.keys(row.attributes).length !== Object.keys(originalVar.attributes ?? {}).length) return true;

      if (Number(row.price) !== Number(originalVar.price)) return true;
      if (Number(row.compareAtPrice || 0) !== Number(originalVar.compareAtPrice || 0)) return true;
      if (!isRestaurantStore && Number(row.stock) !== Number(originalVar.stock)) return true;

      const rowStatus = row.status === 'inActive' ? 'inActive' : 'active';
      const origStatus =
        (originalVar.status as 'active' | 'inActive') ||
        (originalVar.isActive !== false ? 'active' : 'inActive');
      if (rowStatus !== origStatus) return true;

      const origImg =
        originalVar.images && originalVar.images.length > 0
          ? originalVar.images[0]
          : originalVar.image;
      if (row.imageFile || (row.image || undefined) !== (origImg || undefined)) return true;
    }

    return false;
  }, [
    mode,
    title,
    description,
    categoriesHook.categoryId,
    sectionDraft,
    isProductActive,
    mediaHook.images,
    mediaHook.imageFiles,
    basePrice,
    baseCompareAtPrice,
    baseStock,
    isRestaurantStore,
    deletedDbIds,
    matrixHook.activeOptionKeys,
    matrixHook.hasPendingOptions,
    matrixHook.variantsRows,
    product,
    rawDbVariants,
  ]);

  // Keys required when adding a single variant manually
  const singleVariantRequiredKeys = useMemo(() => {
    if (matrixHook.manualKeys.length) return matrixHook.manualKeys;
    return categoriesHook.categoryAttributes.map((a) => getAttributeKey(a));
  }, [matrixHook.manualKeys, categoriesHook.categoryAttributes]);

  // Master Save Handler using TanStack Query useSaveProductStudioMutation
  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (savingRef.current || recovery || editRecovery) return;
    if (mode === 'create' && !recoveryKey) {
      setErrorMessage('انتظر تحميل بيانات المتجر قبل حفظ المنتج.');
      return;
    }
    const marker = mode === 'create' && recoveryKey && readRecoveryMarker(recoveryKey);
    if (marker) {
      setRecovery(createRecoveryFromMarker(marker));
      return;
    }
    setErrorMessage(null);

    if (mediaHook.isUploadingImages || mediaHook.images.length > MAX_PRODUCT_IMAGES) {
      setErrorMessage(mediaHook.isUploadingImages ? 'انتظر حتى ينتهي تجهيز الصور.' : 'يرجى تقليل الصور إلى ٥ قبل الحفظ.');
      return;
    }

    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setErrorMessage('يرجى إدخال اسم الصنف أولاً.');
      toast.error('اسم الصنف مطلوب', 'يرجى إدخال اسم واضح للصنف قبل المتابعة.');
      return;
    }

    if (!isRestaurantStore) {
      if ((mode === 'create' || (product && categoriesHook.categoryId !== (typeof product.categoryId === 'object' && product.categoryId ? product.categoryId._id : product.categoryId))) && (categoriesHook.isLoadingCategories || categoriesHook.isCategoriesError || !categoriesHook.activeCategory)) {
        setErrorMessage('تعذر التحقق من التصنيف. حمّل التصنيفات واختر تصنيفًا متاحاً قبل الحفظ.');
        return;
      }

      if (!categoriesHook.categoryId) {
        setErrorMessage('يرجى اختيار تصنيف المنتج.');
        toast.error('التصنيف مطلوب', 'اختر تصنيفًا من القائمة يطابق نوع الصنف.');
        return;
      }
    }

    if (matrixHook.variantsRows.some((row) => !row.dbId && Object.keys(row.attributes).some((key) =>
      !categoriesHook.categoryAttributes.some((attribute) => getAttributeKey(attribute) === key)))) {
      setErrorMessage('بعض الخيارات غير متاحة في التصنيف المحدد. راجع خيارات التوليفات الجديدة قبل الحفظ.');
      return;
    }

    if (mediaHook.images.length === 0) {
      setErrorMessage('يرجى إضافة صورة واحدة على الأقل للصنف (الغلاف).');
      toast.error('الصورة مطلوبة', 'أضف صورة واحدة على الأقل كغلاف للصنف.');
      return;
    }

    // Validation for simple product
    if (matrixHook.variantsRows.length === 0) {
      if (basePrice === '' || Number(basePrice) <= 0) {
        setErrorMessage('يرجى إدخال سعر بيع صحيح أكبر من 0.');
        toast.error('السعر غير صالح', 'يجب أن يكون سعر البيع أكبر من صفر شيكل.');
        return;
      }
      if (!isRestaurantStore && (baseStock === '' || Number(baseStock) < 0)) {
        setErrorMessage('يرجى إدخال كمية مخزون صحيحة (0 أو أكثر).');
        toast.error('المخزون غير صالح', 'حدد كمية المخزون المتوفرة.');
        return;
      }
      if (baseCompareAtPrice !== '' && Number(baseCompareAtPrice) <= Number(basePrice)) {
        const msg = 'السعر قبل الخصم يجب أن يكون أكبر من سعر البيع الحالي.';
        setErrorMessage(msg);
        toast.error('خطأ في السعر قبل الخصم', msg);
        return;
      }
    } else {
      // Validation for variants table
      for (const row of matrixHook.variantsRows) {
        if (row.price === '' || Number(row.price) <= 0) {
          const label = Object.entries(row.attributes)
            .map(([k, v]) => `${getAttributeDisplayName(k)}: ${v}`)
            .join(' / ');
          const msg = `يرجى تحديد سعر بيع صحيح للصنف (${label}).`;
          setErrorMessage(msg);
          toast.error('خطأ في السعر', msg);
          return;
        }
        if (row.compareAtPrice !== '' && row.compareAtPrice !== undefined && Number(row.compareAtPrice) <= Number(row.price)) {
          const label = Object.entries(row.attributes)
            .map(([k, v]) => `${getAttributeDisplayName(k)}: ${v}`)
            .join(' / ');
          const msg = `السعر قبل الخصم يجب أن يكون أكبر من سعر البيع للصنف (${label}).`;
          setErrorMessage(msg);
          toast.error('خطأ في السعر قبل الخصم', msg);
          return;
        }
        if (!isRestaurantStore && (row.stock === '' || Number(row.stock) < 0)) {
          const label = Object.entries(row.attributes)
            .map(([k, v]) => `${getAttributeDisplayName(k)}: ${v}`)
            .join(' / ');
          const msg = `يرجى تحديد كمية مخزون صحيحة للصنف (${label}).`;
          setErrorMessage(msg);
          toast.error('خطأ في المخزون', msg);
          return;
        }
        // Attribute values must match their category type before sending
        // (number attributes are sent as JSON numbers, boolean as booleans).
        for (const [attrKey, attrValue] of Object.entries(row.attributes)) {
          const definition = categoriesHook.categoryAttributes.find((a) => getAttributeKey(a) === attrKey);
          const attrType = normalizeAttributeType(definition?.type);
          const value = String(attrValue).trim();
          const lowered = value.toLowerCase();
          const isInvalid =
            value === '' ||
            (attrType === 'number' && !Number.isFinite(Number(value))) ||
            (attrType === 'boolean' && lowered !== 'true' && lowered !== 'false' && value !== 'نعم' && value !== 'لا') ||
            (attrType === 'string' && value.length > 80);
          if (isInvalid) {
            const msg = `قيمة «${getAttributeDisplayName(attrKey)}» غير صالحة لنوع هذا الخيار.`;
            setErrorMessage(msg);
            toast.error('قيمة خيار غير صالحة', msg);
            return;
          }
        }
      }
    }

    try {
      another.current = (e?.nativeEvent as SubmitEvent | undefined)?.submitter?.getAttribute('value') === 'another';
      const payload: SaveProductStudioPayload = {
        admin: admin && { storeId: admin.store._id, sourceId: mode === 'create' ? productId : undefined },
        mode,
        productId,
        cleanTitle,
        description: description.trim(),
        categoryId: isRestaurantStore ? '' : categoriesHook.categoryId,
        sectionId: sectionDraft,
        attributeTypes: Object.fromEntries(
          categoriesHook.categoryAttributes.map((a) => [getAttributeKey(a), normalizeAttributeType(a.type)])
        ),
        hasOptions,
        basePrice,
        baseCompareAtPrice,
        baseStock,
        isRestaurantStore,
        isProductActive,
        images: mediaHook.images,
        imageFiles: mediaHook.imageFiles,
        variantsRows: matrixHook.variantsRows,
        rawDbVariants,
        deletedDbIds,
        product,
        ...(mode === 'create' ? { createSession: createSession.current, onCreated: (id: string) => writeRecoveryMarker(recoveryKey, id) }
          : { editSession: { completed: 0 } satisfies EditProductSession }),
      };
      pendingPayload.current = payload;
      savingRef.current = true;
      if (mode === 'create') writeRecoveryMarker(recoveryKey, 'unknown');
      await saveMutation.mutateAsync(payload);
      if (mode === 'create') writeRecoveryMarker(recoveryKey);
      if (!isCurrent() || !pageActive.current) return;

      toast.trust(
        mode === 'create' ? 'تم بنجاح' : 'تم الحفظ',
        mode === 'create'
          ? `تم حفظ الصنف «${cleanTitle}» بنجاح.`
          : 'تم حفظ وتحديث الصنف وكافة توليفاته بنجاح.'
      );
      if (admin && another.current && mode === 'create') admin.another(categoriesHook.categoryId);
      else router.push(listHref);
    } catch (err: unknown) {
      const session = createSession.current;
      if (mode === 'create' && !session.productId && !session.uncertain) writeRecoveryMarker(recoveryKey);
      if (!isCurrent() || !pageActive.current) return;
      console.error('Error saving product via mutation:', err);
      const msg = err instanceof Error ? err.message : 'حدث خطأ أثناء حفظ الصنف، يرجى المحاولة لاحقاً';
      if (err instanceof EditSaveUncertainError) {
        setEditRecovery({ message: msg, canRetry: err.outcome === 'partial' });
      }
      if (mode === 'create' && (session.productId || session.uncertain)) {
        setRecovery({ productId: session.productId, message: msg, canRetry: Boolean(session.productId && !session.planError) });
      }
      setErrorMessage(msg);
      toast.error('فشل الحفظ', msg);
    } finally {
      savingRef.current = false;
    }
  };

  const retrySave = async () => {
    if (savingRef.current || !pendingPayload.current || !(recovery?.canRetry || editRecovery?.canRetry)) return;
    savingRef.current = true;
    try {
      await saveMutation.mutateAsync(pendingPayload.current);
      if (mode === 'create') writeRecoveryMarker(recoveryKey);
      if (!isCurrent() || !pageActive.current) return;
      toast.trust('تم الحفظ', 'اكتمل حفظ المنتج وتوليفاته.');
      if (admin && another.current && mode === 'create') admin.another(categoriesHook.categoryId);
      else router.push(listHref);
    } catch (err: unknown) {
      if (!isCurrent() || !pageActive.current) return;
      const message = err instanceof Error ? err.message : 'تعذر إكمال الحفظ، حاول مجدداً.';
      if (mode === 'create') setRecovery({ productId: createSession.current.productId, canRetry: !createSession.current.planError, message });
      else setEditRecovery({ message, canRetry: err instanceof EditSaveUncertainError && err.outcome === 'partial' });
    } finally {
      savingRef.current = false;
    }
  };

  // Delete Product Handler using TanStack Query useDeleteProductMutation
  const handleDeleteProduct = async () => {
    if (!productId || savingRef.current || editRecovery) return;
    setErrorMessage(null);
    try {
      await deleteMutation.mutateAsync(productId);
      if (!isCurrent() || !pageActive.current) return;
      toast.trust('تم الحذف', 'تم حذف الصنف من الكتالوج بنجاح.');
      router.push(listHref);
    } catch (err: unknown) {
      if (!isCurrent() || !pageActive.current) return;
      setErrorMessage((err instanceof Error ? err.message : '') || 'حدث خطأ أثناء محاولة حذف الصنف');
    } finally {
      if (isCurrent() && pageActive.current) setShowDeleteModal(false);
    }
  };

  const clearRecovery = () => {
    if (savingRef.current) return;
    if (recovery?.productId) {
      setTitle('');
      setDescription('');
      setSectionDraft(undefined);
      setBasePrice('');
      setBaseCompareAtPrice('');
      setBaseStock(10);
      setIsProductActive(true);
      mediaHook.setImages([]);
      matrixHook.resetMatrix();
    }
    pendingPayload.current = null;
    writeRecoveryMarker(recoveryKey);
    createSession.current = { completed: 0 };
    setRecovery(null);
    setErrorMessage(null);
  };

  return {
    mode,
    productId,
    isLoadingProduct,
    storeUnavailable: !store?.storeType,
    retryStore: refreshData,
    productLoadError: product ? null : productDetailQuery.error,
    retryProduct: productDetailQuery.refetch,
    product,
    title,
    setTitle,
    description,
    setDescription,
    basePrice,
    baseCompareAtPrice,
    setBasePrice,
    setBaseCompareAtPrice,
    baseStock,
    setBaseStock,
    isProductActive,
    setIsProductActive,
    isRestaurantStore,
    categories: categoriesHook.categories,
    isLoadingCategories: categoriesHook.isLoadingCategories,
    isCategoriesError: categoriesHook.isCategoriesError,
    retryCategories: categoriesHook.retryCategories,
    categoryId: categoriesHook.categoryId,
    sectionId: sectionDraft === undefined ? product?.sectionId : sectionDraft,
    setSectionDraft,
    handleCategoryChange,
    activeCategory: categoriesHook.activeCategory,
    categoryAttributes: categoriesHook.categoryAttributes,
    categorySupportsVariants: categoriesHook.categorySupportsVariants,
    hasOptions,
    hasVariantsUnderTheHood,
    images: mediaHook.images,
    isUploadingImages: mediaHook.isUploadingImages,
    mediaMessage: mediaHook.mediaMessage,
    fileInputRef: mediaHook.fileInputRef,
    handleFilesSelected: mediaHook.handleFilesSelected,
    handleRemoveImage: mediaHook.handleRemoveImage,
    handleMoveImage: mediaHook.handleMoveImage,
    handleSetCoverImage: mediaHook.handleSetCoverImage,
    matrix: matrixHook,
    handleRemoveVariantRow,
    applyEditOptions,
    handleClearAllVariantRows,
    singleVariantRequiredKeys,
    galleryPickerRowIdx,
    setGalleryPickerRowIdx,
    showAddSingleModal,
    setShowAddSingleModal,
    isDirty,
    isSubmitting,
    recovery,
    editRecovery,
    retrySave,
    listHref,
    clearRecovery,
    errorMessage,
    setErrorMessage,
    successMessage,
    setSuccessMessage,
    handleSave,
    handleDeleteProduct,
    isDeleting,
    showDeleteModal,
    setShowDeleteModal,
  };
}

'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '@/shared/lib/coreApi';
import { coerceAttributesForSave } from '@/shared/lib/attributeUtils';
import { useMerchantKeys } from './useMerchantKeys';
import { merchantService } from '../services/merchant.service';
import { saveEditedProduct } from './saveEditedProduct';
import { merchantDashboardRefetchInterval, merchantOrderListRefetchInterval } from './merchantOrderPolling';
import type {
  MerchantDashboardOverview,
  MerchantDashboardPeriod,
  CollectingQueueOrder,
} from '../schemas/merchant.schemas';
import type { VariantRowState } from '../types/product-studio.types';
import type {
  ProductItem,
  StoreProfile,
  ProductFormData,
  ProductVariant,
  StoreAddressUpdate,
} from '../types/merchant.types';

export function shouldRetryMerchantQuery(failureCount: number, error: unknown): boolean {
  if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
    return false;
  }
  return failureCount < 2;
}

/**
 * 1. Store Profile Query
 */
export function useMerchantProfileQuery() {
  const { keys: merchantKeys, owner } = useMerchantKeys();
  return useQuery<StoreProfile>({
    queryKey: merchantKeys.profile(),
    enabled: Boolean(owner?.accountId),
    queryFn: () => merchantService.getStoreProfileOrThrow(),
    staleTime: 1000 * 60 * 5,
    retry: shouldRetryMerchantQuery,
  });
}

/**
 * 1b. Store Dashboard Overview Query
 */
export function useMerchantDashboardQuery(period: MerchantDashboardPeriod = 'last7Days', enabled = true) {
  const { keys: merchantKeys, owner } = useMerchantKeys();
  return useQuery<MerchantDashboardOverview>({
    queryKey: merchantKeys.dashboard(period),
    queryFn: () => merchantService.getDashboardOverview(period),
    enabled: enabled && Boolean(owner?.storeId),
    staleTime: 0,
    refetchInterval: () => merchantDashboardRefetchInterval(
      typeof document === 'undefined' ? undefined : document.visibilityState,
    ),
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    retry: shouldRetryMerchantQuery,
  });
}

/**
 * 1c. Collecting Queue Query (oldest pending orders first)
 */
export function useMerchantCollectingQueueQuery(limit = 5, enabled = true) {
  const { keys: merchantKeys, owner } = useMerchantKeys();
  return useQuery<CollectingQueueOrder[]>({
    queryKey: merchantKeys.collectingQueue(limit),
    queryFn: () => merchantService.getCollectingQueue(limit),
    enabled: enabled && Boolean(owner?.storeId),
    staleTime: 0,
    refetchInterval: () => merchantOrderListRefetchInterval(
      typeof document === 'undefined' ? undefined : document.visibilityState,
    ),
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    retry: shouldRetryMerchantQuery,
  });
}

/**
 * 2. Merchant Products Query
 */
export function useMerchantProductsQuery() {
  const { keys: merchantKeys, owner } = useMerchantKeys();
  return useQuery<ProductItem[]>({
    enabled: Boolean(owner?.storeId),
    queryKey: merchantKeys.products(),
    queryFn: async () => {
      const res = await merchantService.getMyProducts();
      return res.data || [];
    },
    staleTime: 1000 * 60 * 3, // 3 minutes
  });
}

/**
 * 3. Single Product Detail Query
 */
export function useMerchantProductDetailQuery(productId: string | undefined, storeId: string | undefined, listQuery?: string) {
  const { keys: merchantKeys, owner } = useMerchantKeys();
  return useQuery<ProductItem | null>({
    queryKey: merchantKeys.productEditor(productId || '', storeId || ''),
    queryFn: async () => {
      if (!productId) return null;
      const res = await merchantService.getEditorProductById(productId, listQuery);
      if (!res.success) throw new Error(res.message || 'تعذر جلب المنتج');
      return res.data || null;
    },
    enabled: Boolean(owner?.storeId && productId && storeId && owner.storeId === storeId),
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}

/**
 * 4. Toggle Product Active Mutation (Optimistic Update)
 */
export function useToggleProductActiveMutation() {
  const { keys: merchantKeys, isCurrent } = useMerchantKeys();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ productId, currentActive }: { productId: string; currentActive: boolean }) => {
      return merchantService.toggleProduct(productId, currentActive);
    },
    onMutate: async ({ productId, currentActive }) => {
      // Cancel outgoing queries to avoid overwriting our optimistic update
      await queryClient.cancelQueries({ queryKey: merchantKeys.products() });
      if (!isCurrent()) return;

      // Snapshot previous value
      const previousProducts = queryClient.getQueryData<ProductItem[]>(merchantKeys.products());

      // Optimistically update products list
      if (previousProducts) {
        queryClient.setQueryData<ProductItem[]>(
          merchantKeys.products(),
          previousProducts.map((p) =>
            p._id === productId ? { ...p, isActive: !currentActive } : p
          )
        );
      }

      // Also optimistically update single product detail cache if exists
      const previousDetail = queryClient.getQueryData<ProductItem>(merchantKeys.productDetail(productId));
      if (previousDetail) {
        queryClient.setQueryData<ProductItem>(merchantKeys.productDetail(productId), {
          ...previousDetail,
          isActive: !currentActive,
        });
      }

      return { previousProducts, previousDetail, productId };
    },
    onError: (_err, _vars, context) => {
      if (!isCurrent()) return;
      // Rollback on error
      if (context?.previousProducts) {
        queryClient.setQueryData(merchantKeys.products(), context.previousProducts);
      }
      if (context?.productId && context?.previousDetail) {
        queryClient.setQueryData(merchantKeys.productDetail(context.productId), context.previousDetail);
      }
    },
    onSettled: () => {
      if (!isCurrent()) return;
      void queryClient.invalidateQueries({ queryKey: merchantKeys.products() });
    },
  });
}

/**
 * 5. Delete Product Mutation
 */
export function useDeleteProductMutation() {
  const { keys: merchantKeys, isCurrent } = useMerchantKeys();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (productId: string) => {
      const result = await merchantService.deleteProduct(productId);
      if (!result.success) {
        if (!result.statusCode || result.statusCode === 408 || result.statusCode >= 500) {
          throw new DeleteOutcomeUnknownError();
        }
        throw new Error(result.message || 'تعذر حذف المنتج');
      }
      return result;
    },
    onError: (error) => {
      if (!isCurrent() || !(error instanceof DeleteOutcomeUnknownError)) return;
      void queryClient.invalidateQueries({ queryKey: merchantKeys.products() });
      void queryClient.invalidateQueries({ queryKey: merchantKeys.dashboardRoot() });
    },
    onSuccess: (_data, productId) => {
      if (!isCurrent()) return;
      void queryClient.invalidateQueries({ queryKey: merchantKeys.dashboardRoot() });
      void queryClient.invalidateQueries({ queryKey: merchantKeys.products() });
      queryClient.removeQueries({ queryKey: merchantKeys.productDetail(productId) });
    },
  });
}

class DeleteOutcomeUnknownError extends Error {
  constructor() {
    super('تعذر التأكد من نتيجة الحذف. راجع قائمة المنتجات قبل إعادة المحاولة.');
  }
}

/**
 * 6. Quick Stock Update Mutation (Optimistic Update)
 */
export function useQuickStockMutation() {
  const { keys: merchantKeys, isCurrent } = useMerchantKeys();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      productId,
      newStock,
      variantId,
    }: {
      productId: string;
      newStock: number;
      variantId?: string;
    }) => {
      return merchantService.quickUpdateStock(productId, newStock, variantId);
    },
    onMutate: async ({ productId, newStock, variantId }) => {
      await queryClient.cancelQueries({ queryKey: merchantKeys.products() });
      if (!isCurrent()) return;
      const previousProducts = queryClient.getQueryData<ProductItem[]>(merchantKeys.products());
      const clampedStock = Math.max(0, newStock);

      if (previousProducts) {
        queryClient.setQueryData<ProductItem[]>(
          merchantKeys.products(),
          previousProducts.map((p) => {
            if (p._id !== productId) return p;

            if (variantId && p.variants && p.variants.length > 0) {
              const updatedVariants = p.variants.map((v) =>
                v._id === variantId ? { ...v, stock: clampedStock } : v
              );
              const newTotalStock = updatedVariants.reduce((sum, v) => sum + (v.stock ?? 0), 0);
              return {
                ...p,
                variants: updatedVariants,
                totalStock: newTotalStock,
                inStock: newTotalStock > 0,
              };
            }

            return {
              ...p,
              totalStock: clampedStock,
              inStock: clampedStock > 0,
            };
          })
        );
      }

      return { previousProducts };
    },
    onError: (_err, _vars, context) => {
      if (!isCurrent()) return;
      if (context?.previousProducts) {
        queryClient.setQueryData(merchantKeys.products(), context.previousProducts);
      }
    },
    onSettled: () => {
      if (!isCurrent()) return;
      void queryClient.invalidateQueries({ queryKey: merchantKeys.products() });
    },
  });
}

/**
 * 7. Create Product Mutation
 */
export function useCreateProductMutation() {
  const { keys: merchantKeys, isCurrent } = useMerchantKeys();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (formData: ProductFormData) => {
      return merchantService.createProduct(formData);
    },
    onSuccess: () => {
      if (!isCurrent()) return;
      void queryClient.invalidateQueries({ queryKey: merchantKeys.products() });
    },
  });
}

/**
 * 8. Update Product Mutation
 */
export function useUpdateProductMutation() {
  const { keys: merchantKeys, isCurrent } = useMerchantKeys();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ productId, data }: { productId: string; data: Partial<ProductFormData> }) => {
      return merchantService.updateProduct(productId, data);
    },
    onSuccess: (res, { productId }) => {
      if (!isCurrent()) return;
      if (res.data) {
        queryClient.setQueryData(merchantKeys.productDetail(productId), res.data);
      }
      void queryClient.invalidateQueries({ queryKey: merchantKeys.products() });
      void queryClient.invalidateQueries({ queryKey: merchantKeys.productDetail(productId) });
    },
  });
}


/**
 * 9. Save Product Studio Mutation (Orchestrated Multi-Step Pipeline)
 */
export interface SaveProductStudioPayload {
  admin?: { storeId: string; sourceId?: string };
  mode: 'create' | 'edit';
  productId?: string;
  cleanTitle: string;
  description: string;
  categoryId?: string;
  sectionId?: string | null;
  /** Category attribute key -> canonical type ('string'|'number'|'boolean'), used to send typed values. */
  attributeTypes?: Record<string, string>;
  hasOptions: boolean;
  basePrice: number | '';
  baseCompareAtPrice: number | '';
  baseStock: number | '';
  isRestaurantStore: boolean;
  isProductActive: boolean;
  images: string[];
  imageFiles: File[];
  variantsRows: VariantRowState[];
  rawDbVariants?: ProductVariant[];
  deletedDbIds?: string[];
  product?: ProductItem | null;
  createSession?: import('../services/merchant.service').CreateProductSession;
  editSession?: import('./saveEditedProduct').EditProductSession;
  onCreated?: (id: string) => void;
}

export function useSaveProductStudioMutation() {
  const { keys: merchantKeys, isCurrent } = useMerchantKeys();
  const queryClient = useQueryClient();

  return useMutation({
    retry: false,
    mutationFn: async (payload: SaveProductStudioPayload) => {
      let {
        mode,
        cleanTitle,
        description,
        categoryId,
        attributeTypes,
        basePrice,
        baseCompareAtPrice,
        baseStock,
        isProductActive,
        images,
        imageFiles,
        variantsRows,
      } = payload;

      const existingKeptUrls = images.filter(
        (u) =>
          typeof u === 'string' &&
          (u.startsWith('http://') || u.startsWith('https://') || u.startsWith('/'))
      );

      if (mode === 'create') {
        // Re-upload copies through the normal image pipeline. Never share deletable Cloudinary assets.
        if (payload.admin?.sourceId) {
          const copies = new Map<string, Promise<File>>();
          const copy = (url: string) => {
            if (!copies.has(url)) copies.set(url, (async () => {
              const res = await fetch(url, { credentials: 'omit' });
              if (!res.ok) throw new Error('تعذر نسخ الصورة. استبدلها بملف جديد.');
              const blob = await res.blob();
              return new File([blob], 'copy.' + blob.type.split('/')[1], { type: blob.type });
            })());
            return copies.get(url)!;
          };
          let local = 0;
          const files = await Promise.all(images.map(url => url.startsWith('blob:') || url.startsWith('data:')
            ? imageFiles[local++] : copy(url)));
          const rows = await Promise.all(variantsRows.map(async row =>
            row.image && !row.imageFile && !images.includes(row.image)
              ? { ...row, imageFile: await copy(row.image) } : row));
          imageFiles = files;
          variantsRows = rows;
        }
        const isSimple = variantsRows.length === 0;
        const createVariants = variantsRows.map((r) => {
          const rowActive = r.status ? r.status === 'active' : r.isEnabled !== false;
          return {
            attributes: coerceAttributesForSave(r.attributes, attributeTypes),
            price: Number(r.price),
            compareAtPrice:
              r.compareAtPrice !== '' && r.compareAtPrice !== undefined
                ? Number(r.compareAtPrice)
                : undefined,
            sku: r.sku || undefined,
            status: rowActive ? ('active' as const) : ('inActive' as const),
            image: r.image || undefined,
            imageFile: r.imageFile,
          };
        });

        const hasActiveVariant = variantsRows.some(
          (r) => (r.status ? r.status === 'active' : r.isEnabled !== false)
        );
        const targetProductActive =
          variantsRows.length > 0 ? hasActiveVariant && isProductActive : isProductActive;

        const createPayloadBase = {
          name: cleanTitle,
          title: cleanTitle,
          description: description.trim(),
          categoryId: categoryId!,
          sectionId: payload.sectionId,
          isSimple,
          simplePrice: isSimple ? (Number(basePrice) || 0) : undefined,
          simpleCompareAtPrice:
            isSimple && baseCompareAtPrice !== '' ? Number(baseCompareAtPrice) : null,
          price: isSimple
            ? (Number(basePrice) || 0)
            : (variantsRows[0]?.price !== '' ? Number(variantsRows[0].price) : 0),
          totalStock: payload.isRestaurantStore ? undefined : isSimple
            ? (Number(baseStock) || 0)
            : variantsRows.reduce((sum, r) => sum + (Number(r.stock) || 0), 0),
          images,
          existingImages: existingKeptUrls,
          imageFiles: imageFiles.length > 0 ? imageFiles : undefined,
          status: targetProductActive ? 'active' : 'inActive',
        };
        const createPayload = payload.isRestaurantStore
          ? {
              ...createPayloadBase,
              isRestaurantStore: true as const,
              variants: isSimple ? undefined : createVariants,
            }
          : {
              ...createPayloadBase,
              isRestaurantStore: false as const,
              simpleStock: isSimple ? Number(baseStock) || 0 : undefined,
              variants: isSimple
                ? undefined
                : createVariants.map((variant, index) => ({
                    ...variant,
                    stock: Number(variantsRows[index].stock) || 0,
                  })),
            };
        const createRes = await merchantService.createProduct(createPayload, payload.createSession, payload.onCreated, payload.admin);
        if (!createRes.success || !createRes.data) {
          throw new Error(createRes.message || 'فشل إنشاء الصنف');
        }

        return { productId: createRes.data._id, title: cleanTitle };
      } else {
        return saveEditedProduct(payload);
      }
    },
    onSettled: (_result, _error, payload) => {
      if (payload.admin) {
        void queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });
        return;
      }
      if (!isCurrent()) return;
      // Earlier editor steps may persist even when a later step fails.
      void queryClient.invalidateQueries({ queryKey: merchantKeys.dashboardRoot() });
      void queryClient.invalidateQueries({ queryKey: merchantKeys.products() });
      const detailId = payload.productId || payload.createSession?.productId;
      if (detailId) void queryClient.invalidateQueries({ queryKey: merchantKeys.productDetail(detailId), refetchType: 'none' });
    },
    onSuccess: (result) => {
      if (!isCurrent()) return;
      void queryClient.invalidateQueries({ queryKey: merchantKeys.profile() });
      if (result.productId) {
        void queryClient.invalidateQueries({ queryKey: merchantKeys.productDetail(result.productId) });
      }
    },
  });
}


const walletVisibilityState = () => (typeof document === 'undefined' ? undefined : document.visibilityState);

export function useMerchantBalanceQuery() {
  const { keys: merchantKeys, owner } = useMerchantKeys();
  return useQuery<{ pending: number; available: number; debt: number }>({
    queryKey: merchantKeys.balance(),
    enabled: Boolean(owner?.storeId),
    queryFn: () => merchantService.getStoreBalanceOrThrow(),
    staleTime: 0,
    retry: shouldRetryMerchantQuery,
    refetchInterval: () => merchantOrderListRefetchInterval(walletVisibilityState()),
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });
}

export function useMerchantStoreTransactionsQuery(query: string, enabled: boolean) {
  const { keys: merchantKeys, owner } = useMerchantKeys();
  return useQuery({
    queryKey: merchantKeys.transactionList(query),
    queryFn: () => merchantService.getStoreTransactionsOrThrow(query),
    enabled: enabled && Boolean(owner?.storeId),
    staleTime: 0,
    retry: shouldRetryMerchantQuery,
    refetchInterval: () => merchantOrderListRefetchInterval(walletVisibilityState()),
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });
}

export function useUpdateStoreProfileMutation() {
  const { keys: merchantKeys, isCurrent } = useMerchantKeys();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: {
      name?: string;
      logo?: string;
      description?: string;
      address?: StoreAddressUpdate;
      openingTime?: string;
      closingTime?: string;
      isTemporarilyPaused?: boolean;
    }) => {
      const res = await merchantService.updateStoreProfile(payload);
      if (!res.success || !res.data) {
        throw new Error(res.message || 'تعذر تحديث بيانات المطعم');
      }
      return res.data;
    },
    onSuccess: (updatedStore) => {
      if (!isCurrent()) return;
      queryClient.setQueryData(merchantKeys.profile(), updatedStore);
      void queryClient.invalidateQueries({ queryKey: merchantKeys.profile() });
    },
  });
}

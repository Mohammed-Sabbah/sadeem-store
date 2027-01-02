import { getRequest, postRequest, patchRequest, deleteRequest, getOrThrow, postOrThrow, ApiError } from '@/shared/lib/coreApi';
import { taxonomyService } from '@/features/store/services/taxonomy.service';
import { getAttributeKey } from '@/shared/lib/attributeUtils';
import { MERCHANT_INVENTORY_PAGE_SIZE } from './inventory.constants';
import type { ServiceResult } from '@/shared/types/api.types';
import {
  StoreProfileResponseSchema,
  MerchantDashboardResponseSchema,
  CollectingQueueResponseSchema,
  type MerchantDashboardOverview,
  type MerchantDashboardPeriod,
  type CollectingQueueOrder,
} from '../schemas/merchant.schemas';
import type {
  StoreProfile,
  ProductItem,
  ProductVariant,
  ProductFormData,
  MerchantMetrics,
  StoreTransactionsPage,
  StoreAddressUpdate,
} from '../types/merchant.types';

export interface CreateProductSession {
  productId?: string;
  product?: ProductItem;
  uncertain?: boolean;
  planError?: string;
  batches?: Array<{ updates: Array<{ variantId: string; uploadIndex?: number; status?: 'inActive' }>; files?: File[] }>;
  completed: number;
}

export const MAX_VARIANT_IMAGE_FILES = 8;

// Limit the number of files, not the number of variants sharing each one.
export function variantImageBatches<T>(entries: Array<{ row: T; file: File }>) {
  const groups = new Map<File, T[]>();
  for (const { row, file } of entries) {
    if (!groups.has(file)) groups.set(file, []);
    groups.get(file)!.push(row);
  }
  const unique = [...groups.keys()];
  const batches = [];
  for (let i = 0; i < unique.length; i += MAX_VARIANT_IMAGE_FILES) {
    const files = unique.slice(i, i + MAX_VARIANT_IMAGE_FILES);
    const rows = files.flatMap((file, uploadIndex) =>
      groups.get(file)!.map((row) => ({ ...row, uploadIndex }))
    );
    batches.push({ rows, files });
  }
  return batches;
}

export function isDefiniteProductRejection(statusCode?: number): boolean {
  return statusCode !== undefined && statusCode >= 400 && statusCode < 500 && statusCode !== 408;
}

export function variantStockConflict(status: number | undefined, code: unknown, message: string) {
  if (status !== 409) return;
  if (code === 'VARIANT_STOCK_CHANGED') return 'changed';
  if (code === 'VARIANT_STOCK_RESERVED') return 'reserved';

  // Older servers omit the code, so ApiError supplies HTTP_409.
  if (code && code !== 'HTTP_409') return;
  if (message === 'تغير المخزون أثناء التعديل. حدّث الصفحة وحاول مجدداً.' ||
      message === 'Stock changed concurrently. Refresh and try again.') return 'changed';
  if (message === 'لا يمكن أن تكون الكمية أقل من الكمية المحجوزة للطلبات.' ||
      message === 'Variant stock cannot be lower than reserved stock') return 'reserved';
}

function variantMutationBody(variants: unknown[], files: File[]) {
  if (!files.length) return variants;
  const form = new FormData();
  form.append('variants', JSON.stringify(variants));
  for (const file of files) form.append('image', file);
  return form;
}

type RawVariant = Partial<ProductVariant> & { attributes?: Record<string, string> | Map<string, string> };
type RawProduct = Partial<Omit<ProductItem, 'variants' | 'storeId' | 'categoryId'>> & {
  _id: string;
  storeId: string | { _id: string };
  categoryId: ProductItem['categoryId'];
  variants?: RawVariant[];
  status?: 'active' | 'inActive';
  image?: string;
  rejectionReason?: string;
};
type CreateProductVariantInput = {
  attributes: Record<string, string | number | boolean>;
  price: number;
  compareAtPrice?: number | null;
  status?: 'active' | 'inActive';
  isActive?: boolean;
  image?: string;
  imageFile?: File;
};
export type ProductWrite = { admin?: boolean; version?: string };
function writePath(id: string, variants: boolean, write?: ProductWrite) {
  const path = variants ? `/api/products/${id}/variants${write?.admin ? '/admin' : ''}`
    : `/api/products/${write?.admin ? 'admin/' : ''}${id}`;
  return write?.version ? path + '?version=' + encodeURIComponent(write.version) : path;
}

type CreateProductInput = { status?: string } & Pick<ProductFormData, 'name' | 'title' | 'description' | 'categoryId' | 'sectionId' | 'images' | 'imageFiles' | 'isSimple' | 'simpleCompareAtPrice'> & (
  | {
      isRestaurantStore: true;
      simplePrice?: number;
      simpleStock?: number;
      variants?: Array<CreateProductVariantInput & { stock?: number }>;
    }
  | {
      isRestaurantStore?: false;
      simplePrice?: number;
      simpleStock?: number;
      variants?: Array<CreateProductVariantInput & { stock: number }>;
    }
);
interface CreatedProductResponse {
  _id: string;
  variants?: Array<{ _id: string; attributes: Record<string, string | number | boolean> }>;
  [key: string]: unknown;
}

function canonicalVariantKey(attributes: Record<string, unknown>): string {
  return Object.entries(attributes || {})
    .map(([key, value]) => [key.trim().toLowerCase(), typeof value === 'string' ? value.trim() : value] as const)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => JSON.stringify([key, value])).join('|');
}

/**
 * خدمة التاجر المركزية - سَدِيم (Sadeem Merchant Service)
 * متصلة حصراً ومباشرة بقاعدة البيانات عبر Backend REST APIs
 * دون أي بيانات وهمية (Mock Data) أو تخزين مؤقت محلي (localStorage)
 */
export const merchantService = {
  /**
   * جلب بيانات المتجر وحالة القبول / الاعتماد للتاجر المسجل حالياً
   */
  async getStoreBalance(): Promise<{ success: boolean; data: { pending: number; available: number; debt: number }; message?: string }> {
    try {
      const res = await getRequest<{ balance: { pending: number; available: number; debt?: number } }>('/api/stores/me/balance');
      if (res.success && res.data?.balance) {
        return {
          success: true,
          data: {
            pending: res.data.balance.pending ?? 0,
            available: res.data.balance.available ?? 0,
            debt: res.data.balance.debt ?? 0,
          },
        };
      }
      return { success: false, data: { pending: 0, available: 0, debt: 0 }, message: res.message };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'تعذر جلب رصيد المتجر';
      return { success: false, data: { pending: 0, available: 0, debt: 0 }, message };
    }
  },

  /** Strict balance read: failures must surface instead of looking like a zero balance. */
  async getStoreBalanceOrThrow(): Promise<{ pending: number; available: number; debt: number }> {
    const raw = await getOrThrow<{ balance?: { pending?: unknown; available?: unknown; debt?: unknown } }>('/api/stores/me/balance');
    const pending = raw?.balance?.pending;
    const available = raw?.balance?.available;
    const rawDebt = raw?.balance?.debt;
    if (typeof pending !== 'number' || !Number.isFinite(pending) || typeof available !== 'number' || !Number.isFinite(available)) {
      throw new ApiError({ message: 'استجابة رصيد المتجر غير مكتملة', status: 500, code: 'INVALID_STORE_BALANCE_RESPONSE' });
    }
    const debt = typeof rawDebt === 'number' && Number.isFinite(rawDebt) ? rawDebt : 0;
    return { pending, available, debt };
  },

  /** Uploads a store logo file; returns the hosted URL (persistence stays with PATCH /me). */
  async uploadStoreLogoOrThrow(file: File): Promise<string> {
    const fd = new FormData();
    fd.append('logo', file);
    const raw = await postOrThrow<{ logo?: unknown }>('/api/stores/me/logo', fd, { timeoutMs: 60000 });
    if (typeof raw?.logo !== 'string' || !raw.logo) {
      throw new ApiError({ message: 'تعذر رفع صورة المتجر', status: 500, code: 'INVALID_STORE_LOGO_RESPONSE' });
    }
    return raw.logo;
  },

  /** Seller transaction ledger page (GET /api/stores/me/transactions); rejects malformed pages. */
  async getStoreTransactionsOrThrow(query: string): Promise<StoreTransactionsPage> {
    const raw = await getOrThrow<Partial<StoreTransactionsPage>>(`/api/stores/me/transactions?${query}`);
    const paginationOk = Number.isInteger(raw?.total) && Number.isInteger(raw?.page) &&
      Number.isInteger(raw?.limit) && Number.isInteger(raw?.totalPages) &&
      typeof raw?.hasNextPage === 'boolean' && typeof raw?.hasPreviousPage === 'boolean';
    if (!Array.isArray(raw?.transactions) || !paginationOk) {
      throw new ApiError({ message: 'استجابة سجل الحركات غير مكتملة', status: 500, code: 'INVALID_STORE_TRANSACTIONS_RESPONSE' });
    }
    return raw as StoreTransactionsPage;
  },

  async getStoreProfile(): Promise<{ success: boolean; data: StoreProfile | null; message?: string }> {
    try {
      const res = await getRequest<{ store: StoreProfile }>('/api/stores/me');
      if (res.success && res.data?.store) {
        return { success: true, data: res.data.store };
      }
      return { success: false, data: null, message: res.message || 'لم يتم العثور على متجر مسجل' };
    } catch (err: unknown) {
      return { success: false, data: null, message: (err instanceof Error ? err.message : '') || 'تعذر الاتصال ببيانات المتجر' };
    }
  },

  async getStoreProfileOrThrow(): Promise<StoreProfile> {
    const raw = await getOrThrow<unknown>('/api/stores/me');
    const parsed = StoreProfileResponseSchema.safeParse(raw);
    if (!parsed.success) {
      throw new ApiError({
        message: 'تنسيق بيانات المتجر غير صالح',
        status: 500,
        code: 'INVALID_STORE_RESPONSE',
      });
    }
    return parsed.data.store as StoreProfile;
  },

  /**
   * تبديل جاهزية المتجر (مفتوح يستقبل الطلبيات / متوقف مؤقتاً) عبر PATCH /api/stores/me
   */
  async toggleStoreStatus(isTemporarilyPaused: boolean): Promise<{ success: boolean; data?: StoreProfile; message?: string }> {
    try {
      const res = await patchRequest<{ store: StoreProfile }>('/api/stores/me', { isTemporarilyPaused });
      if (res.success && res.data?.store) {
        return { success: true, data: res.data.store };
      }
      return { success: false, message: res.message || 'تعذر تغيير حالة المتجر' };
    } catch (err: unknown) {
      return {
        success: false,
        message: err instanceof Error ? err.message : 'خطأ أثناء الاتصال بالخادم',
      };
    }
  },

  async getDashboardOverview(period: MerchantDashboardPeriod = 'last7Days'): Promise<MerchantDashboardOverview> {
    const params = new URLSearchParams({ period, groupBy: 'day' });
    const raw = await getOrThrow<unknown>(`/api/stores/me/dashboard?${params.toString()}`);
    const parsed = MerchantDashboardResponseSchema.safeParse(raw);
    if (!parsed.success) {
      throw new ApiError({
        message: 'تنسيق بيانات لوحة التاجر غير صالح',
        status: 500,
        code: 'INVALID_DASHBOARD_RESPONSE',
      });
    }
    return parsed.data.dashboard;
  },

  async getCollectingQueue(limit = 5): Promise<CollectingQueueOrder[]> {
    const raw = await getOrThrow<unknown>(
      `/api/orders/store?status=pending&sortBy=createdAt&sortOrder=asc&limit=${limit}`
    );
    const parsed = CollectingQueueResponseSchema.safeParse(raw);
    if (!parsed.success) {
      throw new ApiError({
        message: 'تنسيق بيانات طابور التجميع غير صالح',
        status: 500,
        code: 'INVALID_ORDERS_RESPONSE',
      });
    }
    return Array.isArray(parsed.data.orders)
      ? parsed.data.orders
      : parsed.data.orders.orders;
  },

  /**
   * تحديث بيانات المتجر وساعات عمل المطعم (PATCH /api/stores/me)
   */
  async updateStoreProfile(payload: {
    name?: string;
    logo?: string;
    description?: string;
    address?: StoreAddressUpdate;
    openingTime?: string;
    closingTime?: string;
    isTemporarilyPaused?: boolean;
  }): Promise<{ success: boolean; data?: StoreProfile; message?: string }> {
    try {
      const res = await patchRequest<{ store: StoreProfile }>('/api/stores/me', payload);
      if (res.success && res.data?.store) {
        return { success: true, data: res.data.store };
      }
      return { success: false, message: res.message || 'تعذر تحديث بيانات المتجر' };
    } catch (err: unknown) {
      return {
        success: false,
        message: err instanceof Error ? err.message : 'خطأ أثناء الاتصال بالخادم',
      };
    }
  },

  /**
   * دالة مساعدة لتوحيد نمذجة المنتج للأصناف ومؤشرات الحالة
   */
  mapProductItem(raw: unknown): ProductItem {
    const p = raw as RawProduct;
    const rawVariants = Array.isArray(p.variants) ? p.variants : [];
    const variants: ProductVariant[] = rawVariants.map((v: RawVariant) => {
      const attrs = v.attributes instanceof Map ? Object.fromEntries(v.attributes) : (v.attributes || {});
      const sortedEntries = Object.entries(attrs).sort(([a], [b]) => a.localeCompare(b));
      const computedAttrKey = sortedEntries.length > 0
        ? sortedEntries.map(([k, val]) => `${k}:${val}`).join('|')
        : 'default';

      const cmpPrice = v.compareAtPrice ? Number(v.compareAtPrice) : (v.originalPrice ? Number(v.originalPrice) : null);

      return {
        _id: v._id,
        productId: v.productId,
        storeId: v.storeId,
        sku: v.sku || '',
        attributes: attrs,
        attrKey: computedAttrKey,
        price: Number(v.price) || 0,
        compareAtPrice: cmpPrice,
        originalPrice: cmpPrice,
        stock: Number(v.stock) || 0,
        isActive: v.status !== undefined ? v.status === 'active' : (v.isActive !== undefined ? v.isActive : true),
        status: v.status || 'active',
        images: v.images || (v.image ? [v.image] : []),
      };
    });

    const activeV = variants.filter((v) => v.isActive !== false);
    const pool = activeV.length > 0 ? activeV : variants;
    const prices = pool.map((v) => v.price).filter((pr) => pr > 0);

    const isAct = p.status !== undefined ? p.status === 'active' : (p.isActive !== undefined ? p.isActive : true);

    return {
      _id: p._id,
      storeId: p.storeId && typeof p.storeId === 'object' ? p.storeId._id : p.storeId,
      sectionId: p.sectionId,
      categoryId: p.categoryId && typeof p.categoryId === 'object' ? p.categoryId._id : p.categoryId,
      categoryTitle: p.categoryId && typeof p.categoryId === 'object' ? p.categoryId.title : undefined,
      name: p.title || p.name || 'بدون عنوان',
      title: p.title || p.name || 'بدون عنوان',
      slug: p.slug,
      description: p.description || '',
      images: Array.isArray(p.images) && p.images.length > 0 ? p.images : (p.image ? [p.image] : []),
      options: (p.options || []).map((o) => ({
        key: o.key || o.name?.toLowerCase().trim() || 'opt',
        source: o.source,
        label: o.label || o.name,
        name: (o.name || o.label || o.key) as string,
        type: o.type,
        unit: o.unit,
        values: o.values || [],
      })),
      minPrice: prices.length > 0 ? Math.min(...prices) : (p.minPrice || 0),
      maxPrice: prices.length > 0 ? Math.max(...prices) : (p.maxPrice || 0),
      inStock: (p.totalStock ?? variants.reduce((sum, v) => sum + (v.stock || 0), 0)) > 0,
      isFeatured: p.isFeatured || false,
      isActive: isAct,
      approveStatus: p.approveStatus || 'approved',
      rejectReason: p.rejectReason || p.rejectionReason || '',
      isAnonymousVendor: p.isAnonymousVendor || false,
      variants,
      variantsCount: variants.length,
      totalStock: p.totalStock ?? variants.reduce((sum, v) => sum + (v.stock || 0), 0),
      createdAt: p.createdAt || new Date().toISOString(),
      updatedAt: p.updatedAt,
    };
  },

  /**
   * جلب كافة منتجات متجر التاجر المسجل من قاعدة البيانات
   */
  async getMyProducts(): Promise<{ success: boolean; data: ProductItem[]; message?: string }> {
    try {
      const res = await getRequest<{ products: unknown[] }>('/api/products/seller');
      if (res.success && Array.isArray(res.data?.products)) {
        const prods: ProductItem[] = res.data.products.map((p) => this.mapProductItem(p));
        return { success: true, data: prods };
      }
      return { success: false, data: [], message: res.message || 'تعذر جلب المنتجات' };
    } catch (err: unknown) {
      return { success: false, data: [], message: (err instanceof Error ? err.message : '') || 'خطأ في جلب منتجات المتجر' };
    }
  },

  /**
   * إنشاء منتج جديد مع متغيراته وحفظه مباشرة في قاعدة البيانات
   */
  async createProduct(formData: CreateProductInput, session: CreateProductSession = { completed: 0 }, onCreated?: (id: string) => void, admin?: { storeId: string; sourceId?: string }): Promise<{ success: boolean; data?: ProductItem; message?: string }> {
    let awaitingCreate = false;
    let awaitingBatch = false;
    try {
      const managesStock = !formData.isRestaurantStore;
      const initialPrice = formData.isSimple ? (Number(formData.simplePrice) || 0) : (Number(formData.variants?.[0]?.price) || 0);
      const initialStock = !managesStock
        ? undefined
        : formData.isSimple
        ? Math.max(0, Math.floor(Number(formData.simpleStock) || 0))
        : Math.max(0, Math.floor(Number(formData.variants?.[0]?.stock) || 0));

      const hasFiles = Array.isArray(formData.imageFiles) && formData.imageFiles.length > 0;
      if (!hasFiles) {
        return { success: false, message: 'يرجى رفع صورة واحدة على الأقل للمنتج' };
      }

      const title = (formData.name || formData.title || '').trim();
      const description = formData.description?.trim() || '';

      const cleanVariants = !formData.isSimple && Array.isArray(formData.variants)
        ? formData.variants.map((v) => {
            const item: Record<string, unknown> = {
              attributes: v.attributes || {},
              ...(v.image && !v.imageFile ? { imageIndex: formData.images.indexOf(v.image) } : {}),
              price: Number(v.price) || 0,
            };
            if (managesStock) item.stock = Math.max(0, Math.floor(Number(v.stock) || 0));
            if (
              v.compareAtPrice !== null &&
              v.compareAtPrice !== undefined &&
              Number(v.compareAtPrice) > 0
            ) {
              item.compareAtPrice = Number(v.compareAtPrice);
            }
            return item;
          })
        : [];

      const fd = new FormData();
      fd.append('title', title);
      if (admin && formData.status) fd.append('status', formData.status);
      if (formData.sectionId) fd.append('sectionId', formData.sectionId);
      if (description) fd.append('description', description);
      if (!formData.isRestaurantStore && formData.categoryId) fd.append('categoryId', formData.categoryId);

      if (formData.isSimple) {
        fd.append('price', String(initialPrice));
        if (initialStock !== undefined) fd.append('stock', String(initialStock));
        if (formData.simpleCompareAtPrice && Number(formData.simpleCompareAtPrice) > 0) {
          fd.append('compareAtPrice', String(Number(formData.simpleCompareAtPrice)));
        }
      } else {
        fd.append('variants', JSON.stringify(cleanVariants));
      }

      formData.imageFiles!.forEach((file) => fd.append('images', file));
      const body = fd;

      if (session.uncertain) {
        return { success: false, message: 'تعذر تأكيد إنشاء المنتج. تحقق من قائمة المنتجات قبل أي محاولة جديدة.' };
      }
      if (!session.productId) {
        if (formData.images.length !== formData.imageFiles?.length) {
          return { success: false, message: 'تعذر مطابقة صور المنتج مع ملفاتها. أعد اختيار الصور ثم حاول مجدداً.' };
        }
        for (const variant of formData.variants || []) {
          if (variant.image && !variant.imageFile && !formData.images.includes(variant.image)) {
            return { success: false, message: 'صورة إحدى التوليفات لم تعد في معرض المنتج. اختر صورة أخرى.' };
          }
        }
        awaitingCreate = true;
        const res = await postRequest<{ product: CreatedProductResponse; message?: string }>(admin
          ? `/api/products/admin/stores/${admin.storeId}${admin.sourceId ? '?sourceId=' + encodeURIComponent(admin.sourceId) : ''}`
          : '/api/products', body, { timeoutMs: 60000 });
        awaitingCreate = false;
        if (!res.success || !res.data?.product?._id) {
          if (res.success || !isDefiniteProductRejection(res.statusCode)) {
            session.uncertain = true;
            return { success: false, message: 'تعذر تأكيد إنشاء المنتج. تحقق من قائمة المنتجات قبل أي محاولة جديدة لتجنب التكرار.' };
          }
          return { success: false, message: res.message || 'فشلت عملية إنشاء المنتج' };
        }
        const p = res.data.product;
        session.productId = String(p._id);
        onCreated?.(session.productId);
        session.product = this.mapProductItem(p);
        const imageUpdates: Array<{ row: { variantId: string; status?: 'inActive' }; file: File }> = [];
        const statusUpdates: Array<{ variantId: string; status: 'inActive' }> = [];
        const dbVariants = Array.isArray(p.variants) ? p.variants : [];
        const byKey = new Map<string, NonNullable<CreatedProductResponse['variants']>[number]>();
        for (const dbVariant of dbVariants) {
          const key = canonicalVariantKey(dbVariant.attributes || {});
          if (byKey.has(key)) session.planError = 'تعذرت مطابقة التوليفات المحفوظة؛ راجع المنتج من القائمة.';
          byKey.set(key, dbVariant);
        }
        for (const variant of formData.variants || []) {
          const dbVariant = byKey.get(canonicalVariantKey(variant.attributes));
          if (!dbVariant?._id) {
            session.planError = 'تعذرت مطابقة التوليفات المحفوظة؛ راجع المنتج من القائمة.';
            continue;
          }
          const inactive = variant.status === 'inActive' || variant.isActive === false;
          if (variant.imageFile) {
            imageUpdates.push({
              row: { variantId: String(dbVariant._id), ...(inactive ? { status: 'inActive' as const } : {}) },
              file: variant.imageFile,
            });
          } else if (inactive) {
            statusUpdates.push({ variantId: String(dbVariant._id), status: 'inActive' });
          }
        }
        session.batches = variantImageBatches(imageUpdates).map(({ rows, files }) => ({ updates: rows, files }));
        if (statusUpdates.length) session.batches.push({ updates: statusUpdates });
      }
      if (session.planError) return { success: false, message: session.planError };
      while (session.completed < (session.batches?.length || 0)) {
        const batch = session.batches![session.completed];
        awaitingBatch = true;
        const result = await this.batchUpdateVariants(session.productId!, batch.updates, batch.files, {
          admin: Boolean(admin), version: session.product?.updatedAt || 'legacy',
        });
        const alreadyApplied = !batch.files && result.statusCode === 400 && result.message === 'No variant fields changed';
        if (!result.success && !alreadyApplied) {
          const message = result.message || 'تعذر إكمال حفظ التوليفات.';
          if (!isDefiniteProductRejection(result.statusCode)) {
            session.planError = 'تعذر تأكيد نتيجة تحديث التوليفات. افتح المنتج المحفوظ لمراجعة التغييرات.';
            return { success: false, message: session.planError };
          }
          return { success: false, message };
        }
        session.completed += 1;
        awaitingBatch = false;
        const saved = result.data as { product?: CreatedProductResponse } | undefined;
        if (saved?.product) session.product = this.mapProductItem(saved.product);
      }
      return { success: true, data: session.product, message: 'تم حفظ المنتج بنجاح' };
    } catch (err: unknown) {
      if (awaitingCreate) session.uncertain = true;
      if (awaitingBatch) session.planError = 'تعذر تأكيد نتيجة تحديث التوليفات. افتح المنتج المحفوظ لمراجعة التغييرات.';
      if (session.productId && !session.batches) session.planError = 'تعذر تجهيز مزامنة التوليفات؛ راجع المنتج المحفوظ من القائمة.';
      return { success: false, message: err instanceof Error ? err.message : 'خطأ أثناء الاتصال بالخادم لإنشاء المنتج' };
    }
  },

  async toggleProduct(productId: string, currentActive: boolean): Promise<{ success: boolean; message?: string }> {
    const nextState = !currentActive;
    try {
      const res = await patchRequest(`/api/products/${productId}`, {
        status: nextState ? 'active' : 'inActive',
      });
      return { success: res.success, message: res.message };
    } catch (err: unknown) {
      return { success: false, message: (err instanceof Error ? err.message : '') || 'تعذر تغيير حالة المنتج' };
    }
  },

  /**
   * تحديث سريع للمخزون (Micro-stepper) مباشرة من بطاقة المنتج دون فتح نماذج
   */
  async quickUpdateStock(
    productId: string,
    newStock: number,
    variantId?: string
  ): Promise<{ success: boolean; data?: unknown; message?: string }> {
    const cleanStock = Math.max(0, Math.floor(Number(newStock) || 0));
    try {
      let resolvedVariantId = variantId;
      if (!resolvedVariantId || !/^[0-9a-fA-F]{24}$/.test(resolvedVariantId)) {
        const prodRes = await this.getProductById(productId);
        if (prodRes.success && prodRes.data?.variants?.[0]?._id) {
          resolvedVariantId = prodRes.data.variants[0]._id;
        }
      }

      if (resolvedVariantId && /^[0-9a-fA-F]{24}$/.test(resolvedVariantId)) {
        const res = await this.batchUpdateVariants(productId, [
          { variantId: resolvedVariantId, stock: cleanStock },
        ]);
        return { success: res.success, data: res.data, message: res.message };
      }
      return { success: false, message: 'تعذر تحديد الصنف لتحديث المخزون' };
    } catch (err: unknown) {
      return { success: false, message: (err instanceof Error ? err.message : '') || 'تعذر تحديث المخزون' };
    }
  },

  /**
   * حذف منتج من قاعدة البيانات (Soft Delete)
   */
  async deleteProduct(productId: string): Promise<{ success: boolean; message?: string; statusCode?: number }> {
    try {
      const res = await deleteRequest<{ success?: boolean; message?: string; msg?: string }>(`/api/products/${productId}`);
      const rejected = res.data?.success === false;
      return { success: res.success && !rejected, message: rejected ? res.data?.message || res.data?.msg || res.message : res.message, statusCode: res.statusCode };
    } catch (err: unknown) {
      return { success: false, message: (err instanceof Error ? err.message : '') || 'تعذر حذف المنتج' };
    }
  },

  /**
   * جلب تفاصيل منتج محدد مع أصنافه ومتغيراته
   */
  async getProductById(productId: string, listQuery?: string): Promise<{ success: boolean; data?: ProductItem; message?: string }> {
    try {
      // When opened from the list, reload the same validated server page.
      const source = new URLSearchParams(listQuery || '');
      const page = Number(source.get('page'));
      const params = new URLSearchParams({ page: String(Number.isInteger(page) && page > 0 && page <= 1000000 ? page : 1), limit: String(MERCHANT_INVENTORY_PAGE_SIZE) });
      const values: Record<string, string[]> = {
        status: ['active', 'inActive'], approveStatus: ['pending', 'approved', 'rejected'],
        stockStatus: ['in_stock', 'low_stock', 'out_of_stock'], sortBy: ['createdAt', 'title', 'price', 'stock'], sortOrder: ['asc', 'desc'],
      };
      for (const [key, options] of Object.entries(values)) {
        const value = source.get(key);
        if (value && options.includes(value)) params.set(key, value);
      }
      if (source.get('stock') === 'alert-out') params.set('stockStatus', 'out_of_stock');
      const search = source.get('search')?.trim().slice(0, 100);
      if (search) params.set('search', search);
      const sellerPage = await getRequest<{ products: unknown[] }>(`/api/products/seller?${params}`);
      if (!sellerPage.success || !sellerPage.data) return { success: false, message: sellerPage.message || 'تعذر جلب المنتج' };
      const found = sellerPage.data.products.map((item) => this.mapProductItem(item))
        .find((item) => String(item._id) === String(productId));
      if (found) return { success: true, data: found };

      // 2. المحاولة البديلة عبر المسار العام
      const res = await getRequest<{ product: unknown }>(`/api/products/${productId}`);
      if (res.success && res.data?.product) {
        return { success: true, data: this.mapProductItem(res.data.product) };
      }
      return { success: false, message: res.message || 'المنتج غير موجود' };
    } catch (err: unknown) {
      return { success: false, message: (err instanceof Error ? err.message : '') || 'خطأ في جلب بيانات المنتج' };
    }
  },

  /**
   * تحديث تفاصيل منتج وأصنافه في قاعدة البيانات
   * يراعي عقد الباك إند: PATCH /api/products/:id يقبل فقط [title, description, categoryId, images]
   * والأصناف يتم تحديثها/إنشاؤها/حذفها عبر مسارات /api/products/:id/variants
   */
  /**
   * تحديث الحقول الأساسية للمنتج فقط (PATCH /api/products/:id)
   */
  async getEditorProductById(productId: string, listQuery?: string): Promise<{ success: boolean; data?: ProductItem; message?: string }> {
    const requested = Number(new URLSearchParams(listQuery || '').get('page'));
    const first = Number.isInteger(requested) && requested > 0 && requested <= 1000000 ? requested : 1;
    const fetchPage = (page: number) => getRequest<{ products: unknown[]; pagination: { totalPages: number } }>(`/api/products/seller?page=${page}&limit=${MERCHANT_INVENTORY_PAGE_SIZE}`);
    const initial = await fetchPage(first);
    if (!initial.success || !initial.data) return { success: false, message: initial.message || 'تعذر جلب المنتج' };
    const find = (items: unknown[]) => items.map((item) => this.mapProductItem(item)).find((item) => String(item._id) === String(productId));
    const found = find(initial.data.products);
    if (found) return { success: true, data: found };
    for (let page = 1; page <= initial.data.pagination.totalPages; page++) {
      if (page === first) continue;
      const result = await fetchPage(page);
      if (!result.success || !result.data) return { success: false, message: result.message || 'تعذر جلب المنتج' };
      const item = find(result.data.products);
      if (item) return { success: true, data: item };
    }
    return { success: false, message: 'المنتج غير موجود في متجرك' };
  },

  async updateProductBase(
    productId: string,
    data: {
      name?: string;
      title?: string;
      description?: string;
      categoryId?: string;
      sectionId?: string | null;
      images?: string[];
      existingImages?: string[];
      imageFiles?: File[];
      status?: 'active' | 'inActive';
    },
    write?: ProductWrite
  ): Promise<{ success: boolean; data?: unknown; message?: string; statusCode?: number }> {
    try {
      const hasFiles = Array.isArray(data.imageFiles) && data.imageFiles.length > 0;
      const keptUrls = (data.existingImages || data.images || []).filter(
        (url) => typeof url === 'string' && !url.startsWith('blob:') && !url.startsWith('data:') && url.trim().length > 0
      );
      let patchBody: FormData | Record<string, unknown>;

      if (hasFiles) {
        const fd = new FormData();
        const nextTitle = (data.name || data.title || '').trim();
        if (nextTitle) fd.append('title', nextTitle);
        if (data.description !== undefined) fd.append('description', data.description.trim());
        if (data.categoryId) fd.append('categoryId', data.categoryId);
        if (data.sectionId !== undefined) fd.append('sectionId', data.sectionId ?? '');
        if (data.existingImages !== undefined || data.images !== undefined) {
          fd.append('existingImages', JSON.stringify(keptUrls));
        }
        if (data.status !== undefined) fd.append('status', data.status);
        data.imageFiles!.forEach((file) => fd.append('images', file));
        patchBody = fd;
      } else {
        const basePayload: Record<string, unknown> = {};
        const nextTitle = (data.name || data.title || '').trim();
        if (nextTitle) basePayload.title = nextTitle;
        if (data.description !== undefined) basePayload.description = data.description.trim();
        if (data.categoryId) basePayload.categoryId = data.categoryId;
        if (data.sectionId !== undefined) basePayload.sectionId = data.sectionId;
        if (data.existingImages !== undefined || data.images !== undefined) {
          basePayload.existingImages = keptUrls;
        }
        if (data.status !== undefined) basePayload.status = data.status;
        patchBody = basePayload;
      }

      if (hasFiles || Object.keys(patchBody).length > 0) {
        const baseRes = await patchRequest(writePath(productId, false, write), patchBody, hasFiles ? { timeoutMs: 60000 } : undefined);
        if (!baseRes.success) {
          return { success: false, statusCode: baseRes.statusCode, message: baseRes.message || 'فشل تحديث بيانات المنتج الأساسية' };
        }
        return { success: true, data: baseRes.data };
      }
      return { success: true };
    } catch (err: unknown) {
      return { success: false, message: (err instanceof Error ? err.message : '') || 'خطأ أثناء تحديث بيانات المنتج الأساسية' };
    }
  },

  /**
   * مزامنة وتحديث الأصناف والمتغيرات عبر مسارات /api/products/:id/variants
   */
  /**
   * 1. إضافة أصناف جديدة دفعة واحدة (Batch Create)
   */
  async batchCreateVariants(
    productId: string,
    variants: Array<{
      attributes: Record<string, string | number | boolean>;
      price: number;
      compareAtPrice?: number | null;
      stock?: number;
      image?: string;
      uploadIndex?: number;
      imageRef?: string;
    }>,
    files: File[] = [],
    write?: ProductWrite
  ): Promise<{ success: boolean; data?: unknown; message?: string; statusCode?: number }> {
    return postRequest(writePath(productId, true, write), variantMutationBody(variants, files), files.length ? { timeoutMs: 60000 } : undefined);
  },

  /**
   * 2. تعديل أصناف قائمة دفعة واحدة (Batch Update)
   */
  async batchUpdateVariants(
    productId: string,
    updates: Array<{
      variantId: string;
      price?: number;
      compareAtPrice?: number | null;
      stock?: number;
      expectedStock?: number;
      status?: 'active' | 'inActive';
      attributes?: Record<string, string | number | boolean>;
      image?: string;
      uploadIndex?: number;
      imageRef?: string;
    }>,
    files: File[] = [],
    write?: ProductWrite
  ): Promise<ServiceResult<unknown>> {
    return patchRequest(writePath(productId, true, write), variantMutationBody(updates, files), files.length ? { timeoutMs: 60000 } : undefined);
  },

  /**
   * 3. حذف أصناف دفعة واحدة (Batch Delete)
   */
  async batchDeleteVariants(
    productId: string,
    variantIds: string[],
    write?: ProductWrite
  ): Promise<{ success: boolean; message?: string; statusCode?: number }> {
    if (!variantIds.length) return { success: true };
    return deleteRequest(writePath(productId, true, write), variantIds);
  },

  /**
   * مزامنة وتحديث الأصناف والمتغيرات بنظام الدُفعات (Batch Sync)
   */
  async syncProductVariants(
    productId: string,
    variants: Array<ProductFormData['variants'][number] & { id?: string; dbId?: string }>
  ): Promise<{ success: boolean; message?: string }> {
    try {
      const currentProdRes = await this.getProductById(productId);
      const existingVariants = currentProdRes.data?.variants || [];
      const existingIdSet = new Set(existingVariants.map((ev) => String(ev._id)));

      const toCreate: Array<{ attributes: Record<string, string | number | boolean>; price: number; compareAtPrice?: number | null; stock: number; image?: string }> = [];
      const toUpdate: Array<{ variantId: string; price?: number; compareAtPrice?: number | null; stock?: number; status?: 'active' | 'inActive'; attributes?: Record<string, string | number | boolean>; image?: string }> = [];

      for (const v of variants) {
        const rawId = v._id || v.id || v.dbId;
        const isExisting = rawId && existingIdSet.has(String(rawId));

        const fallbackImg = typeof v.image === 'string' && (v.image.startsWith('http://') || v.image.startsWith('https://'))
          ? v.image
          : currentProdRes.data?.images?.[0];

        if (isExisting) {
          toUpdate.push({
            variantId: String(rawId),
            price: Number(v.price) || 0,
            compareAtPrice: v.compareAtPrice && Number(v.compareAtPrice) > 0 ? Number(v.compareAtPrice) : null,
            stock: Math.max(0, Math.floor(Number(v.stock) || 0)),
            ...(v.attributes ? { attributes: v.attributes } : {}),
            ...(fallbackImg ? { image: fallbackImg } : {}),
            ...(v.status ? { status: v.status } : {}),
          });
        } else {
          toCreate.push({
            price: Number(v.price) || 0,
            ...(v.compareAtPrice && Number(v.compareAtPrice) > 0 ? { compareAtPrice: Number(v.compareAtPrice) } : {}),
            stock: Math.max(0, Math.floor(Number(v.stock) || 0)),
            attributes: v.attributes || {},
            ...(fallbackImg ? { image: fallbackImg } : {}),
          });
        }
      }

      // 1. تنفيذ التعديل
      if (toUpdate.length > 0) {
        const updateRes = await this.batchUpdateVariants(productId, toUpdate);
        if (!updateRes.success) {
          return { success: false, message: updateRes.message || 'فشل تحديث الأصناف الحالية' };
        }
      }

      // 2. تنفيذ الإضافة
      if (toCreate.length > 0) {
        const createRes = await this.batchCreateVariants(productId, toCreate);
        if (!createRes.success) {
          return { success: false, message: createRes.message || 'فشل إضافة الأصناف الجديدة' };
        }
      }

      // 3. حذف الأصناف القديمة التي أزالها التاجر من الواجهة
      if (variants.length > 0) {
        const activeIds = new Set(variants.map((v) => String(v._id || v.id || v.dbId)).filter(Boolean));
        const toDeleteIds = existingVariants
          .map((ev) => String(ev._id))
          .filter((id) => !activeIds.has(id));

        if (toDeleteIds.length > 0) {
          await this.batchDeleteVariants(productId, toDeleteIds);
        }
      }

      return { success: true };
    } catch (err: unknown) {
      return { success: false, message: (err instanceof Error ? err.message : '') || 'خطأ أثناء مزامنة أصناف المنتج' };
    }
  },

  /**
   * التحديث المنسق والشامل للمنتج
   */
  async updateProduct(
    productId: string,
    formData: Partial<ProductFormData>
  ): Promise<{ success: boolean; data?: ProductItem; message?: string }> {
    try {
      // 0. إذا تغير القسم، نحذف الأصناف القديمة أولاً لكي يسمح الباك إند بتحديث categoryId دون 409 Conflict
      if (formData.categoryId) {
        const currentProdRes = await this.getProductById(productId);
        const currentCatId = typeof currentProdRes.data?.categoryId === 'object'
          ? currentProdRes.data?.categoryId?._id
          : currentProdRes.data?.categoryId;

        if (currentCatId && String(currentCatId) !== String(formData.categoryId)) {
          const oldVariants = currentProdRes.data?.variants || [];
          const oldVariantIds = oldVariants
            .map((oldVar) => String(oldVar._id))
            .filter(Boolean);
          if (oldVariantIds.length > 0) {
            const delRes = await this.batchDeleteVariants(productId, oldVariantIds);
            if (!delRes.success) {
              console.warn('Could not delete old variants before category change:', delRes.message);
            }
          }
        }
      }

      // 1. تحديث الحقول الأساسية إذا تم تمريرها
      const hasBaseFields =
        formData.name !== undefined ||
        formData.title !== undefined ||
        formData.description !== undefined ||
        formData.categoryId !== undefined ||
        formData.images !== undefined ||
        formData.existingImages !== undefined ||
        formData.isActive !== undefined ||
        (Array.isArray(formData.imageFiles) && formData.imageFiles.length > 0);

      if (hasBaseFields) {
        const baseRes = await this.updateProductBase(productId, {
          name: formData.name,
          title: formData.title,
          description: formData.description,
          categoryId: formData.categoryId,
          images: formData.images,
          existingImages: formData.existingImages,
          imageFiles: formData.imageFiles,
          status: formData.isActive === undefined
            ? undefined
            : formData.isActive ? 'active' : 'inActive',
        });
        if (!baseRes.success) {
          return { success: false, message: baseRes.message || 'فشل تحديث بيانات المنتج الأساسية' };
        }
      }

      // 2. تحديث ومزامنة الأصناف إذا تم تمريرها
      if (!formData.isSimple && Array.isArray(formData.variants) && formData.variants.length > 0) {
        const varRes = await this.syncProductVariants(productId, formData.variants);
        if (!varRes.success) {
          return { success: false, message: varRes.message };
        }
      } else if (formData.isSimple && (formData.simplePrice !== undefined || formData.simpleStock !== undefined)) {
        const prod = await this.getProductById(productId);
        const defVarId = prod.data?.variants?.[0]?._id;
        if (defVarId) {
          await this.batchUpdateVariants(productId, [
            { variantId: defVarId, price: Number(formData.simplePrice) || 0, stock: Math.max(0, Math.floor(Number(formData.simpleStock) || 0)) },
          ]);
        }
      }

      // 3. جلب النسخة المحدثة النهائية
      const refreshed = await this.getProductById(productId);
      if (refreshed.success && refreshed.data) {
        return { success: true, data: refreshed.data, message: 'تم تحديث المنتج وحفظ التغييرات بنجاح' };
      }

      return { success: true, message: 'تم تحديث المنتج بنجاح' };
    } catch (err: unknown) {
      return { success: false, message: (err instanceof Error ? err.message : '') || 'خطأ أثناء الاتصال بالخادم لتحديث المنتج' };
    }
  },

  async updateProductVariant(
    productId: string,
    variantId: string,
    data: {
      price?: number;
      stock?: number;
      attributes?: Record<string, string | number | boolean>;
      status?: 'active' | 'inActive';
      image?: string;
    }
  ): Promise<{ success: boolean; message?: string }> {
    return this.batchUpdateVariants(productId, [{ variantId, ...data }]);
  },

  async addCustomVariant(
    productId: string,
    data: { attributes: Record<string, string | number | boolean>; price: number; stock: number; image?: string }
  ): Promise<{ success: boolean; data?: unknown; message?: string }> {
    return this.batchCreateVariants(productId, [data]);
  },

  async updateVariantStatus(
    productId: string,
    variantId: string,
    status: 'active' | 'inActive'
  ): Promise<{ success: boolean; message?: string }> {
    return this.batchUpdateVariants(productId, [{ variantId, status }]);
  },

  async deleteProductVariant(
    productId: string,
    variantId: string
  ): Promise<{ success: boolean; message?: string }> {
    return this.batchDeleteVariants(productId, [variantId]);
  },

  async fetchOptionDefinitions(): Promise<{
    success: boolean;
    data?: { definitions: Array<{ key: string; name: string; label: string; type: string; values: Array<{ key: string; label: string; isActive: boolean }>; isActive: boolean }>; availableUnits: unknown[] };
    message?: string;
  }> {
    return {
      success: true,
      data: { definitions: [], availableUnits: [] },
    };
  },

  /**
   * جلب الخيارات المصرحة لتصنيف محدد مستخرجة مباشرة من variantAttributes في الفئة
   */
  async fetchOptionsByCategory(categoryId: string): Promise<{
    success: boolean;
    data?: { allowedKeys?: string[]; definitions: Array<{ key: string; name: string; label: string; type: string; values: Array<{ key: string; label: string; isActive: boolean }>; isActive: boolean }>; availableUnits: unknown[] };
    message?: string;
  }> {
    try {
      const cats = await taxonomyService.fetchCategories();
      const activeCat = cats.find((c) => String(c._id) === String(categoryId));
      if (!activeCat || !activeCat.variantAttributes || activeCat.variantAttributes.length === 0) {
        return {
          success: true,
          data: { definitions: [], availableUnits: [] },
        };
      }
      const definitions = activeCat.variantAttributes.map((attr) => ({
        key: getAttributeKey(attr),
        name: attr.name,
        label: attr.name,
        type: 'TEXT',
        values: (attr.values || []).map((v) => ({ key: v, label: v, isActive: true })),
        isActive: true,
      }));
      return {
        success: true,
        data: { definitions, availableUnits: [] },
      };
    } catch {
      return {
        success: true,
        data: { definitions: [], availableUnits: [] },
      };
    }
  },

  /**
   * حساب ملخص الإحصائيات الحية لمتجر التاجر
   */
  calculateMetrics(products: ProductItem[]): MerchantMetrics {
    const total = products.length;
    const inStock = products.filter((p) => p.inStock && (p.totalStock ?? 0) > 0).length;
    const outOfStock = products.filter((p) => !p.inStock || (p.totalStock ?? 0) === 0).length;
    const active = products.filter((p) => p.isActive).length;
    const totalUnits = products.reduce((acc, p) => acc + (p.totalStock || 0), 0);

    return {
      totalProducts: total,
      inStockProducts: inStock,
      outOfStockProducts: outOfStock,
      totalInventoryUnits: totalUnits,
      activeProducts: active,
    };
  },
};

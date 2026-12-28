export type StoreApproveStatus = 'pending' | 'approved' | 'rejected';
export type StoreStatus = 'active' | 'inActive';

export interface StoreAddress {
  /** Backend field name; `governorate` is the legacy alias still seen in some payloads. */
  region?: string;
  governorate?: string;
  city: string;
  detailedAddress: string;
  isDefault?: boolean;
  coordinates?: {
    lat?: number;
    lng?: number;
  };
}

/** Payload shape accepted by PATCH /api/stores/me for the address subdocument. */
export interface StoreAddressUpdate {
  region: string;
  city: string;
  detailedAddress: string;
  isDefault?: boolean;
  coordinates?: { lat: number; lng: number };
}

export interface StoreProfile {
  _id: string;
  name: string;
  description?: string;
  logo?: string;
  storeType?: 'general' | 'restaurant';
  openingTime?: string | null;
  closingTime?: string | null;
  isOpen?: boolean;
  isTemporarilyPaused?: boolean;
  categoryId: string | { _id: string; title: string; slug: string; allowedOptions?: string[] };
  categoryName?: string;
  address: StoreAddress;
  phoneNumber?: string;
  approveStatus: StoreApproveStatus;
  status: StoreStatus;
  balance?: number;
  ownerId?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface OptionDefinitionValue {
  key: string;
  label: string;
  hex?: string | null;
  sortOrder?: number;
  isActive?: boolean;
}

export interface OptionDefinition {
  _id?: string;
  key: string;
  label: string;
  type: 'COLOR' | 'SIZE' | 'TEXT' | 'NUMERIC';
  unit?: string | null;
  values: OptionDefinitionValue[];
  isActive: boolean;
    status?: 'active' | 'inActive';
}

export interface ProductOption {
  key?: string;
  source?: 'DEFINED' | 'CUSTOM';
  label?: string;
  name: string; // e.g. "اللون", "المقاس"
  type?: 'COLOR' | 'SIZE' | 'TEXT' | 'NUMERIC';
  unit?: string | null;
  values: string[]; // e.g. ["أسود", "بيج"], ["S", "M", "L"]
}

export interface ProductVariant {
  _id?: string;
  productId?: string;
  storeId?: string;
  sku?: string;
  attributes: Record<string, string>; // e.g. { "color": "black", "size": "L" }
  attrKey: string; // e.g. "color:black|size:L" or "default"
  price: number;
  compareAtPrice?: number | null;
  originalPrice?: number | null;
  stock: number;
  isActive: boolean;
  status?: 'active' | 'inActive';
  image?: string;
  images?: string[];
}

export interface ProductItem {
  sectionId?: string | null;
  _id: string;
  storeId: string;
  categoryId: string | { _id: string; title: string; slug?: string; allowedOptions?: string[] };
  categoryTitle?: string;
  name: string;
  title?: string;
  slug?: string;
  description?: string;
  images: string[];
  existingImages?: string[];
  imageOrder?: string[];
  options: ProductOption[];
  price?: number;
  compareAtPrice?: number | null;
  minPrice: number;
  maxPrice: number;
  inStock: boolean;
  isFeatured: boolean;
  isActive: boolean;
  approveStatus?: 'pending' | 'approved' | 'rejected';
  isAnonymousVendor?: boolean;
  isDeleted?: boolean;
  rejectReason?: string;
  variants?: ProductVariant[];
  variantsCount?: number;
  totalStock?: number;
  createdAt: string;
  updatedAt?: string;
}

export interface ProductFormData {
  sectionId?: string | null;
  name: string;
  title?: string;
  description: string;
  categoryId: string;
  images: string[];
  existingImages?: string[];
  imageOrder?: string[];
  imageFiles?: File[];
  isSimple: boolean;
  simplePrice: number;
  simpleCompareAtPrice?: number | null;
  simpleStock: number;
  options: ProductOption[];
  variants: Array<{
    _id?: string;
    attributes: Record<string, string>;
    attrKey: string;
    sku?: string;
    price: number;
    compareAtPrice?: number | null;
    originalPrice?: number | null;
    stock: number;
    isActive: boolean;
    status?: 'active' | 'inActive';
    image?: string;
    imageFile?: File;
    images?: string[];
  }>;
  isFeatured: boolean;
  isActive: boolean;
  isAnonymousVendor?: boolean;
}

export interface MerchantMetrics {
  totalProducts: number;
  inStockProducts: number;
  outOfStockProducts: number;
  totalInventoryUnits: number;
  activeProducts: number;
}

/** Seller-scoped contract of GET /api/stores/me/transactions. */
export type StoreTransactionType =
  | 'store_earning'
  | 'store_payout'
  | 'store_earning_refund'
  | 'return_delivery_charge'
  | 'store_compensation_charge'
  | 'store_debt_settlement'
  | 'platform_commission'
  | 'platform_commission_refund'
  | 'store_order_amount'
  | 'store_order_refund';

export type StoreTransactionStatus =
  | 'pending'
  | 'approved'
  | 'cancelled'
  | 'refunded'
  | 'partially_refund'
  | 'rejected';

export interface StoreRelatedOrder {
  _id: string;
  orderGroupId?: string;
  /** Present only if the backend select includes it; UI falls back to a short id label. */
  orderNumber?: string | null;
  status?: string;
  subtotal?: number;
  deliveredAt?: string | null;
  createdAt?: string;
}

export interface StoreTransaction {
  _id: string;
  type: StoreTransactionType | string;
  status: StoreTransactionStatus | string;
  amount: number;
  referenceId?: string;
  relatedOrder?: StoreRelatedOrder | null;
  grossEligibleAmount?: number | null;
  commissionAmount?: number | null;
  storeNetEarnings?: number | null;
  commissionPercentage?: number | null;
  createdAt: string;
  updatedAt?: string;
}

export interface StoreTransactionsPage {
  transactions: StoreTransaction[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

/**
 * Payout destination kept in the browser only (no backend endpoint yet);
 * shaped to mirror the customer wallet transfer providers.
 */
export interface PayoutAccount {
  transferProvider: 'jawwalpay' | 'palpay' | 'palestine';
  accountName: string;
  accountNumber: string;
}

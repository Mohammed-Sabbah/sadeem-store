export interface BackendOrderItem {
  _id?: string;
  productId: string;
  variantId: string;
  productTitle: string;
  variantDetails?: string;
  image?: string | null;
  unitPrice: number;
  quantity: number;
  subtotal: number;
  status: 'active' | 'inActive';
  cancellationReason?: string | null;
  cancelledAt?: string | null;
  cancelledBy?: string | null;
}

export interface BackendStoreRef {
  _id: string;
  name: string;
  logo?: string | null;
  storeType?: 'general' | 'restaurant';
}

export interface BackendUserRef {
  _id: string;
  name: string;
  phoneNumber?: string;
}

export interface DeliveryAddressObject {
  region?: string;
  city?: string;
  detailedAddress?: string;
  coordinates?: { lat?: number; lng?: number };
  isDefault?: boolean;
}

export type BackendPaymentStatus =
  | 'pending'
  | 'paid'
  | 'failed'
  | 'cancelled'
  | 'unknown'
  | 'refunded';

export type JawwalPaymentStatus =
  | 'pending'
  | 'otp_sent'
  | 'otp_rejected'
  | 'unknown'
  | 'paid_pending_order'
  | 'paid'
  | 'failed'
  | 'cancelled';

export interface BackendJawwalPayment {
  _id: string;
  userId: string;
  orderGroupId: string | null;
  paymentReference?: string | null;
  amount: number;
  currency: string;
  mobile: string;
  status: JawwalPaymentStatus;
  providerStatus?: string | null;
  providerMessage?: string | null;
  remainingOtpAttempts?: number | null;
  settledAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface BackendOrderGroupSummary {
  _id: string;
  subtotal: number;
  deliveryFee: number;
  totalAmount: number;
  paymentMethod?: 'wallet' | 'jawwalpay';
  paymentStatus?: BackendPaymentStatus;
  status?: BackendOrderGroup['status'];
}

export interface BackendOrder {
  _id: string;
  orderNumber?: string | null;
  orderGroupId: string;
  orderGroup?: BackendOrderGroupSummary | null;
  storeId: BackendStoreRef;
  userId: BackendUserRef;
  items: BackendOrderItem[];
  deliveryAddress: string;
  deliveryAddressDetails?: DeliveryAddressObject | null;
  // Omitted from seller (merchant) responses; present for customer/admin/courier.
  deliveryPhone?: string;
  subtotal: number;
  financialSnapshot?: {
    commissionPercentage?: number | null;
    commissionAmount?: number | null;
    storeNetEarnings?: number | null;
    financiallyProcessedAt?: string | null;
  } | null;
  paymentStatus: BackendPaymentStatus;
  status:
    | 'pending'
    | 'preparing'
    | 'ready'
    | 'collecting'
    | 'collected'
    | 'in_delivery'
    | 'delivered'
    | 'cancelled';
  storeType?: 'general' | 'restaurant';
  regionId?: string;
  cancelledBy?: string | null;
  cancellationReason?: string | null;
  cancelledAt?: string | null;
  deliveredAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BackendOrderGroup {
  _id: string;
  userId: string;
  orders: string[] | BackendOrder[];
  deliveryAddress: string;
  // Omitted from seller (merchant) cancel responses; see BackendOrder.
  deliveryPhone?: string;
  subtotal: number;
  deliveryFee: number;
  totalAmount: number;
  paymentMethod: 'wallet' | 'jawwalpay';
  paymentStatus: BackendPaymentStatus;
  status:
    | 'pending'
    | 'preparing'
    | 'ready'
    | 'collecting'
    | 'collected'
    | 'in_delivery'
    | 'delivered'
    | 'partially_cancelled'
    | 'cancelled';
  storeType?: 'general' | 'restaurant';
  cancelledAt?: string | null;
  cancellationReason?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface OrderPagination {
  page: number;
  limit: number;
  totalOrders: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface OrderItem {
  id: string;
  productId?: string;
  storeId?: string;
  storeType?: 'general' | 'restaurant';
  title: string;
  storeName: string;
  storeCity?: string;
  price: number;
  quantity: number;
  image: string;
  variant?: string;
  variantId?: string;
  status?: 'active' | 'inActive';
  cancellationReason?: string | null;
}

export interface OrderDestination {
  town: string;
  area: string;
  detailedAddress: string;
  landmark?: string;
  recipientName: string;
  phone: string;
}


export interface OrderTimelineStep {
  status: 'placed' | 'assembled' | 'out_for_delivery' | 'delivered';
  title: string;
  description: string;
  time?: string;
  isCompleted: boolean;
  isCurrent: boolean;
}

export interface OrderDetail {
  id: string;
  orderGroupId?: string;
  date: string;
  status:
    | 'pending'
    | 'preparing'
    | 'ready'
    | 'collecting'
    | 'collected'
    | 'in_delivery'
    | 'delivered'
    | 'cancelled';
  storeType?: 'general' | 'restaurant';
  statusText: string;
  itemsCount: number;
  vendorNames: string[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  paymentMethod: string;
  destination: OrderDestination;
  items: OrderItem[];
  timeline: OrderTimelineStep[];
  subOrders?: BackendOrder[];
}

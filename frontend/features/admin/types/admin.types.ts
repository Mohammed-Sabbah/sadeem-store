export type AdminNavSectionId =
  | 'overview'
  | 'stores'
  | 'products'
  | 'categories'
  | 'wallet'
  | 'orders'
  | 'couriers'
  | 'customers'
  | 'finances';

export interface AdminNavItem {
  id: AdminNavSectionId;
  label: string;
  href: string;
  status: 'active' | 'deferred';
  badge?: string;
  description?: string;
}

export interface AdminStoreOwner {
  _id: string;
  name: string;

  phoneNumber?: string;
}

export interface AdminStoreBalance {
  pending?: number;
  available?: number;
}

export interface AdminStoreItem {
  _id: string;
  name: string;
  logo?: string;

  description?: string;
  address?: {
    governorate?: string;
    city?: string;
    detailedAddress?: string;
    coordinates?: {
      lat: number;
      lng: number;
    };
  };
  balance?: number | AdminStoreBalance;
  status: 'active' | 'inActive';
  approveStatus: 'pending' | 'approved' | 'rejected';
  storeType?: 'general' | 'restaurant';
  openingTime?: string | null;
  closingTime?: string | null;
  isOpen?: boolean;
  ownerId?: AdminStoreOwner;
  createdAt?: string;
  updatedAt?: string;
}

export interface AdminCityDistribution {
  city: string;
  count: number;
}

export interface AdminOverviewMetrics {
  totalStores: number;
  pendingStores: number;
  activeStores: number;
  totalProducts: number;
  rejectedProducts: number;
  outOfStockProducts: number;
  totalCategories: number;
  activeCategories: number;
  totalPayableBalance: number;
  totalPendingStoreBalance: number;
  storesByCity: AdminCityDistribution[];
  pendingWalletRequestsCount: number;
  pendingWalletAmount: number;
  totalOrders: number;
  pendingOrders: number;
  inTransitOrders: number;
  deliveredOrders: number;
  cancelledOrders: number;
  totalSalesRevenue: number;
  totalCustomers: number;
  activeDrivers: number;
  totalDrivers: number;
  inProgressDeliveries: number;
}

export interface AdminWalletTransactionItem {
  _id: string;
  walletId: string;
  userId?: {
    _id: string;
    name: string;
    phoneNumber?: string;

  };
  type: 'deposit' | 'withdrawal' | 'purchase' | 'refund' | 'driver_earning' | 'driver_payout';
  status: 'pending' | 'approved' | 'rejected' | 'cancelled' | 'refunded' | 'partially_refund';
  amount: number;
  requestedAmount?: number;
  balanceType: 'withdrawable' | 'storeCredit';
  proofImage?: string;
  proofReviewed?: boolean;
  rejectReason?: string;
  referenceId?: string;
  payoutDetails?: {
    transferProvider?: 'palestine' | 'jawwalpay' | 'palpay';
    accountNumber?: string;
    accountName?: string;
    notes?: string;
  };
  createdAt: string;
  updatedAt: string;
}

export interface AdminBalanceSummary {
  pending: number;
  available: number;
}

export interface AdminUserItem {
  _id: string;
  name: string;

  phoneNumber?: string;
  role: 'admin' | 'user' | 'seller' | 'driver';
  status: 'active' | 'inActive' | 'pendingApproval';
  createdAt: string;
  updatedAt?: string;
}

export interface AdminDeliveryTask {
  _id: string;
  type: 'LOCAL_DELIVERY' | 'COLLECTING' | 'HUB_TRANSFER' | 'FINAL_DELIVERY' | 'RESTAURANT_DIRECT';
  status: 'pending' | 'assigned' | 'inprogress' | 'completed' | 'failed' | 'cancelled';
  verificationCode?: string;
  verificationCodes?: Array<{
    orderGroupId: string;
    code: string;
  }>;
  orderGroupId?: string | { _id: string; deliveryAddress?: string; totalAmount?: number };
  orderIds?: Array<
    string | { _id: string; storeId?: { _id?: string; name?: string } | string; subtotal?: number; status?: string }
  >;
  items?: Array<{
    orderId?: string | { _id: string };
    legId?: string;
    outcome?: string;
    driverEarning?: number;
    origin?: { kind?: string; regionId?: string };
    destination?: { kind?: string; regionId?: string };
  }>;
  driverId?: { _id: string; name: string; phoneNumber?: string } | string | null;
  driverEarning?: number;
  driverPayment?: number;
  pickupLocations?: string[];
  deliveryLocation?: string;
  createdAt: string;
  completedAt?: string | null;
  cancelledAt?: string | null;
}

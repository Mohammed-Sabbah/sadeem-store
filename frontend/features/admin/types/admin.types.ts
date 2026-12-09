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
  email: string;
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
  storeType?: 'retail' | 'restaurant';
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
    email?: string;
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
  email: string;
  phoneNumber?: string;
  role: 'admin' | 'user' | 'seller' | 'driver';
  status: 'active' | 'inActive' | 'pendingApproval';
  createdAt: string;
  updatedAt?: string;
}

export interface AdminDeliveryTask {
  _id: string;
  type: 'collection' | 'final';
  status: 'inprogress' | 'completed' | 'cancelled';
  orderGroupId?: string | { _id: string; deliveryAddress?: string; totalAmount?: number };
  orderIds?: Array<
    string | { _id: string; storeId?: { _id?: string; name?: string } | string; subtotal?: number; status?: string }
  >;
  driverId?: { _id: string; name: string; phoneNumber?: string } | string;
  driverPayment: number;
  pickupLocations?: string[];
  deliveryLocation?: string;
  createdAt: string;
  completedAt?: string;
  cancelledAt?: string;
}

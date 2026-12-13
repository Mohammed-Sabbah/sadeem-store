export type AdminNavSectionId =
  | 'overview'
  | 'delivery'
  | 'deliveryArchive'
  | 'stores'
  | 'products'
  | 'categories'
  | 'wallet'
  | 'paymentAccounts'
  | 'orders'
  | 'couriers'
  | 'customers'
  | 'logistics'
  | 'settings'
  | 'auditLogs'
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
  codeUnavailable?: boolean;
  orderGroupId?: string | { _id: string; deliveryAddress?: string; totalAmount?: number };
  orderIds?: Array<
    string | { _id: string; storeId?: { _id?: string; name?: string } | string; subtotal?: number; status?: string }
  >;
  items?: Array<{
    orderId?: string | { _id: string };
    orderNumber?: string;
    storeName?: string;
    customerName?: string;
    address?: string;
    legId?: string;
    outcome?: string;
    pickedUpAt?: string | null;
    failureReason?: 'customer_no_answer' | 'wrong_address' | 'customer_refused' | 'other' | null;
    failureNote?: string | null;
    driverEarning?: number;
    origin?: { kind?: string; regionId?: string };
    destination?: { kind?: string; regionId?: string };
  }>;
  driverId?: { _id: string; name: string; phoneNumber?: string } | string | null;
  driver?: { _id: string; name: string; phoneNumber?: string } | null;
  driverEarning?: number;
  driverPayment?: number;
  pickupLocations?: string[];
  deliveryLocation?: string;
  origins?: Array<{ kind?: string; regionId?: string }>;
  destinations?: Array<{ kind?: string; regionId?: string }>;
  assignedAt?: string | null;
  startedAt?: string | null;
  failedAt?: string | null;
  failureReason?: string | null;
  createdAt: string;
  completedAt?: string | null;
  cancelledAt?: string | null;
  completedItemsCount?: number;
  totalItemsCount?: number;
  canAssign?: boolean;
  canCancel?: boolean;
}

export interface BoardReadyOrder {
  orderId: string;
  orderNumber: string;
  orderGroupId: string;
  legType: AdminDeliveryTask['type'];
  storeName: string;
  customerName: string;
  destinationRegionId: string;
  destinationCity: string;
  waitingSince: string;
  groupProgress: {
    readyCount: number;
    totalCount: number;
    missingStores: string[];
    hasCancelledOrder: boolean;
  };
  incomingTransfer: {
    fromRegionId: string | null;
    toRegionId: string | null;
    driverName: string;
  } | null;
  canSelect: boolean;
  blockedReason: string | null;
  isCompatible: boolean;
  incompatibleReason: string | null;
}

export interface BoardDriver {
  _id: string;
  name: string;
  phoneNumber?: string;
  activeTasksCount: number;
  isAvailable: boolean;
}

export interface DeliveryBoardResponse {
  generatedAt: string;
  timezone: string;
  hubs: Array<{ _id: string; name: string; regionId: string }>;
  attentionCounts: {
    failed: number;
    delayed: number;
    unstarted: number;
    incompleteGroup: number;
  };
  wayToHub: {
    inTransit: Array<{
      taskId: string;
      fromRegionId: string;
      toRegionId: string;
      driverName: string;
      ordersCount: number;
      startedAt: string | null;
    }>;
    arrivedCount: number;
    readyCount: number;
  };
  readyOrders: BoardReadyOrder[];
  pendingTasks: AdminDeliveryTask[];
  inProgressTasks: AdminDeliveryTask[];
  failedTasks: AdminDeliveryTask[];
  completedTodayTasks: AdminDeliveryTask[];
  drivers: BoardDriver[];
}

export interface PaymentAccountItem {
  _id: string;
  provider: 'palestine' | 'jawwalpay' | 'palpay';
  code: string;
  name: string;
  shortName: string;
  type: 'wallet' | 'bank';
  badge: string;
  accountNumber: string;
  iban?: string;
  accountHolder: string;
  instruction?: string;
  processingTime?: string;
  accountLabel?: string;
  accountPlaceholder?: string;
  isActive: boolean;
  sortOrder: number;
}

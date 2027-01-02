import type { OrderTiming } from '@/features/orders/types/order.types';
import type { BackendAddress } from '@/features/auth/services/auth.service';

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
  | 'returns'
  | 'coupons'
  | 'influencers'
  | 'couriers'
  | 'customers'
  | 'logistics'
  | 'settings'
  | 'auditLogs'
  | 'notifications'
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
  debt?: number;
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
  regionName?: string;
  cityName?: string;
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

export interface AdminProductCounts {
  archived?: number;
  available?: number;
  total: number;
  pending: number;
  approved: number;
  rejected: number;
  outOfStock: number;
  featured: number;
}

export interface AdminHeroSliderItem {
  productId: string;
  badge: string;
  isEligible: boolean;
  ineligibleReason?: string | null;
  product: AdminProductItem | null;
}

export interface AdminWalletPendingSummary {
  totalPendingCount: number;
  pendingDepositsCount: number;
  pendingDepositsAmount: number;
  pendingWithdrawalsCount: number;
  pendingWithdrawalsAmount: number;
  totalPendingAmount: number;
}

export interface AdminCityDistribution {
  city: string;
  count: number;
}

export interface AdminRegionDistribution {
  regionId: string;
  region: string;
  count: number;
}

export interface AdminOrderStatusBreakdown {
  pending: number;
  preparing: number;
  ready: number;
  collecting: number;
  collected: number;
  in_delivery: number;
  delivered: number;
  cancelled: number;
}

export interface AdminWeeklySeriesPoint {
  dateKey: string;
  dayLabel: string;
  ordersCount: number;
  revenue: number;
}

export interface AdminOverviewPendingOrder extends OrderTiming {
  _id: string;
  orderNumber?: string;
  orderGroupId?: string;
  storeId?: { _id?: string; name?: string } | null;
  storeType?: 'general' | 'restaurant';
  userId?: { _id?: string; name?: string; phoneNumber?: string } | null;
  status: string;
  subtotal: number;
  legType?: AdminDeliveryTask['type'] | null;
  destinationCityName?: string;
  destinationRegionName?: string;
  waitingMinutes?: number;
  createdAt: string;
}

export interface AdminOverviewFailedTask {
  _id: string;
  type: AdminDeliveryTask['type'];
  driver?: { _id?: string; name?: string; phoneNumber?: string } | null;
  failedAt: string;
  failureReason?: string | null;
  itemsCount: number;
}

export interface AdminOverviewPendingTask {
  _id: string;
  type: AdminDeliveryTask['type'];
  itemsCount: number;
  originRegion?: string;
  destinationRegion?: string;
  createdAt: string;
}

export interface AdminOverviewAuditLog {
  _id: string;
  actorId?: { _id?: string; name?: string } | null;
  action: string;
  targetModel: string;
  targetId: string;
  summary: string;
  createdAt: string;
}

export interface AdminPaymentMethodComparison {
  wallet: {
    ordersCount: number;
    deliveredCount: number;
    totalAmount: number;
    deliveredAmount: number;
  };
  jawwalpay: {
    ordersCount: number;
    deliveredCount: number;
    totalAmount: number;
    deliveredAmount: number;
    totalCommission: number;
    deliveredCommission: number;
  };
}

export interface AdminOverviewMetrics {
  totalStores: number;
  pendingStores: number;
  activeStores: number;
  inactiveStores: number;
  rejectedStores: number;
  totalProducts: number;
  pendingProducts: number;
  rejectedProducts: number;
  outOfStockProducts: number;
  totalCategories: number;
  activeCategories: number;
  totalPayableBalance: number;
  totalPendingStoreBalance: number;
  totalStorePayouts: number;
  totalDeliveredStoreNetEarnings: number;
  totalDriverEarnings: number;
  totalDriverPayouts: number;
  totalDriverPayableBalance: number;
  totalUserWalletBalance: number;
  totalWithdrawableBalance: number;
  totalStoreCreditBalance: number;
  storesByCity: AdminCityDistribution[];
  storesByRegion: AdminRegionDistribution[];
  pendingWalletRequestsCount: number;
  pendingWalletAmount: number;
  pendingDepositsCount: number;
  pendingDepositsAmount: number;
  pendingWithdrawalsCount: number;
  pendingWithdrawalsAmount: number;
  totalOrders: number;
  awaitingStoreOrders: number;
  pendingOrders: number;
  inTransitOrders: number;
  deliveredOrders: number;
  cancelledOrders: number;
  orderStatusBreakdown: AdminOrderStatusBreakdown;
  totalSalesRevenue: number;
  deliveredSalesRevenue: number;
  activeSalesRevenue: number;
  totalDeliveryFees: number;
  realizedPlatformCommission: number;
  deliveredOrderCommission: number;
  deliveredDeliveryCommission: number;
  deliveredJawwalPayCommission: number;
  totalJawwalPayCommission: number;
  netPlatformProfit: number;
  couponDiscounts?: number;
  influencerRewards?: number;
  reversedRewards?: number;
  campaignCost?: number;
  pendingPlatformCommission: number;
  paymentComparison: AdminPaymentMethodComparison;
  todayOrdersCount: number;
  todaySalesRevenue: number;
  todayDeliveredOrdersCount: number;
  totalCustomers: number;
  activeCustomers: number;
  activeDrivers: number;
  totalDrivers: number;
  inProgressDeliveries: number;
  pendingAssignDeliveries: number;
  assignedDeliveries: number;
  failedDeliveries: number;
  delayedDeliveries: number;
  unstartedDeliveries: number;
  completedDeliveriesToday: number;
  readyForDispatchCount: number;
}

export interface AdminOverviewResponse {
  generatedAt?: string;
  timezone?: string;
  metrics: AdminOverviewMetrics;
  weeklySeries: AdminWeeklySeriesPoint[];
  pendingStoresList: AdminStoreItem[];
  pendingDispatchOrders: AdminOverviewPendingOrder[];
  failedDeliveryTasks: AdminOverviewFailedTask[];
  pendingAssignTasks: AdminOverviewPendingTask[];
  pendingWalletItems: AdminWalletTransactionItem[];
  recentAuditLogs: AdminOverviewAuditLog[];
}

export interface AdminWalletLedgerSummary {
  approvedDeposits: number;
  approvedWithdrawals: number;
  approvedStorePayouts: number;
  approvedDriverPayouts: number;
  completedOrderCommissions: number;
  approvedDeliveryCommissions: number;
  approvedJawwalCommissions: number;
  approvedRefunds: number;
}

export interface AdminWalletTransactionItem {
  _id: string;
  walletId?: string;
  userId?: {
    _id: string;
    name: string;
    phoneNumber?: string;
    role?: string;
  } | null;
  storeId?: {
    _id: string;
    name: string;
  } | null;
  verifiedBy?: {
    _id: string;
    name: string;
  } | null;
  type:
    | 'deposit'
    | 'withdrawal'
    | 'purchase'
    | 'refund'
    | 'driver_earning'
    | 'driver_payout'
    | 'store_order_amount'
    | 'store_earning'
    | 'platform_commission'
    | 'platform_commission_refund'
    | 'delivery_platform_commission'
    | 'store_earning_refund'
    | 'return_delivery_charge'
    | 'store_compensation_charge'
    | 'store_debt_settlement'
    | 'store_order_refund'
    | 'store_payout'
    | 'influencer_reward'
    | 'influencer_reward_reversal'
    | 'influencer_payout'
    | 'jawwal_pay_commission';
  status: 'pending' | 'approved' | 'rejected' | 'cancelled' | 'refunded' | 'partially_refund';
  amount: number;
  requestedAmount?: number;
  balanceType?: 'withdrawable' | 'storeCredit';
  transferProvider?: 'palestine' | 'jawwalpay' | 'palpay';
  proofImage?: string;
  proofReviewed?: boolean;
  rejectReason?: string;
  referenceId?: string;
  commissionPercentage?: number;
  grossEligibleAmount?: number;
  commissionAmount?: number;
  storeNetEarnings?: number;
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
  debt?: number;
}

export interface AdminUserItem {
  _id: string;
  name: string;
  phoneNumber?: string;
  addresses?: BackendAddress[];
  role: 'admin' | 'user' | 'seller' | 'driver';
  status: 'active' | 'inActive' | 'pendingApproval';
  isPhoneVerified?: boolean;
  walletBalance?: number;
  withdrawableBalance?: number;
  storeCreditBalance?: number;
  ordersCount?: number;
  totalSpent?: number;
  driverEarnings?: number;
  driverPayouts?: number;
  driverBalance?: number;
  completedTasksCount?: number;
  activeTasksCount?: number;
  failedTasksCount?: number;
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
  items?: Array<OrderTiming & {
    orderId?: string | { _id: string };
    orderGroupId?: string;
    orderNumber?: string;
    storeName?: string;
    customerName?: string;
    customerPhone?: string;
    subtotal?: number;
    cityName?: string;
    regionName?: string;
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
  originRegionId?: string;
  originRegionName?: string;
  destinationRegionId?: string;
  destinationRegionName?: string;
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

export interface BoardReadyOrder extends OrderTiming {
  orderId: string;
  orderNumber: string;
  orderGroupId: string;
  orderStatus?: string;
  storeType?: 'general' | 'restaurant';
  deliveryMode?: string;
  legType: AdminDeliveryTask['type'];
  storeName: string;
  customerName: string;
  customerPhone?: string;
  subtotal?: number;
  itemsCount?: number;
  originRegionId?: string;
  originRegionName?: string;
  destinationRegionId: string;
  destinationRegionName?: string;
  destinationCity: string;
  detailedAddress?: string;
  waitingSince: string;
  requiresFullGroup?: boolean;
  groupOrderIds?: string[];
  groupProgress: {
    readyCount: number;
    totalCount: number;
    missingStores: string[];
    hasCancelledOrder: boolean;
  };
  incomingTransfer: {
    fromRegionId: string | null;
    fromRegionName?: string;
    toRegionId: string | null;
    toRegionName?: string;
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
  hubs: Array<{
    _id: string;
    name: string;
    regionId: string;
    regionName?: string;
    cityName?: string;
    detailedAddress?: string;
  }>;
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
      fromRegionName?: string;
      toRegionId: string;
      toRegionName?: string;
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

export interface AdminCategoryAttribute {
  name: string;
  key: string;
  type: string;
  values?: string[];
}

export interface AdminCategoryItem {
  _id: string;
  title: string;
  slug?: string;
  image?: string;
  isActive?: boolean;
  variantAttributes?: AdminCategoryAttribute[];
  createdAt?: string;
  updatedAt?: string;
}

export interface AdminProductCounts {
  total: number;
  pending: number;
  approved: number;
  rejected: number;
  outOfStock: number;
  featured: number;
}

export interface AdminHeroSliderItem {
  productId: string;
  badge: string;
  isEligible: boolean;
  ineligibleReason?: string | null;
  product: AdminProductItem | null;
}

export interface AdminWalletPendingSummary {
  totalPendingCount: number;
  pendingDepositsCount: number;
  pendingDepositsAmount: number;
  pendingWithdrawalsCount: number;
  pendingWithdrawalsAmount: number;
  totalPendingAmount: number;
}

export interface AdminProductVariant {
  _id: string;
  sku?: string;
  price?: number;
  compareAtPrice?: number;
  stock?: number;
  reservedStock?: number;
  image?: string;
  attributes?: Record<string, string | number | boolean>;
  status?: 'active' | 'inActive' | string;
  approveStatus?: 'pending' | 'approved' | 'rejected' | string;
  isDeleted?: boolean;
}

export interface AdminProductItem {
  archivedAt?: string;
  _id: string;
  title?: string;
  name?: string;
  description?: string;
  images?: string[];
  price?: number;
  minPrice?: number;
  maxPrice?: number;
  stock?: number;
  totalStock?: number;
  inStock?: boolean;
  isFeatured?: boolean;
  status?: string;
  approveStatus?: 'pending' | 'approved' | 'rejected' | string;
  rejectReason?: string;
  storeId?:
    | string
    | {
        _id?: string;
        name?: string;
        logo?: string;
        storeType?: 'general' | 'restaurant' | string;
        status?: string;
        address?: { city?: string; region?: string };
      }
    | null;
  categoryId?: string | AdminCategoryItem | null;
  variants?: AdminProductVariant[];
  createdAt?: string;
  updatedAt?: string;
}

export interface AdminProductCounts {
  total: number;
  pending: number;
  approved: number;
  rejected: number;
  outOfStock: number;
  featured: number;
}

export interface AdminHeroSliderItem {
  productId: string;
  badge: string;
  isEligible: boolean;
  ineligibleReason?: string | null;
  product: AdminProductItem | null;
}

export interface AdminWalletPendingSummary {
  totalPendingCount: number;
  pendingDepositsCount: number;
  pendingDepositsAmount: number;
  pendingWithdrawalsCount: number;
  pendingWithdrawalsAmount: number;
  totalPendingAmount: number;
}

export interface AdminHubItem {
  _id: string;
  name: string;
  isActive?: boolean;
  address?: {
    region?: string;
    city?: string;
    detailedAddress?: string;
    coordinates?: { lat: number; lng: number };
  };
  createdAt?: string;
  updatedAt?: string;
}

export interface AdminProductCounts {
  total: number;
  pending: number;
  approved: number;
  rejected: number;
  outOfStock: number;
  featured: number;
}

export interface AdminHeroSliderItem {
  productId: string;
  badge: string;
  isEligible: boolean;
  ineligibleReason?: string | null;
  product: AdminProductItem | null;
}

export interface AdminWalletPendingSummary {
  totalPendingCount: number;
  pendingDepositsCount: number;
  pendingDepositsAmount: number;
  pendingWithdrawalsCount: number;
  pendingWithdrawalsAmount: number;
  totalPendingAmount: number;
}

export interface AdminRegionCity {
  id: string;
  name: string;
  center?: { lat: number; lng: number };
  isActive?: boolean;
}

export interface AdminRegionItem {
  id: string;
  _id?: string;
  name: string;
  center?: { lat: number; lng: number };
  isActive?: boolean;
  cities?: AdminRegionCity[];
}

export interface AdminAuditLogItem {
  _id: string;
  actorId?: { _id?: string; name?: string; phoneNumber?: string } | null;
  action: string;
  targetModel: string;
  targetId: string;
  summary: string;
  metadata?: Record<string, string | number | boolean | null | undefined> | null;
  createdAt: string;
}

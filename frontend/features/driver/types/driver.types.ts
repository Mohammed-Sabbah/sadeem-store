export type DeliveryLegType =
  | 'LOCAL_DELIVERY'
  | 'COLLECTING'
  | 'HUB_TRANSFER'
  | 'FINAL_DELIVERY'
  | 'RESTAURANT_DIRECT';

export type DeliveryTaskStatus =
  | 'pending'
  | 'assigned'
  | 'inprogress'
  | 'completed'
  | 'failed'
  | 'cancelled';

export type DeliveryTaskItemOutcome =
  | 'pending'
  | 'succeeded'
  | 'failed'
  | 'cancelled';

export type DeliveryLocationKind = 'STORE' | 'HUB' | 'CUSTOMER';

export interface TaskAddressCoordinates {
  lat?: number;
  lng?: number;
}

export interface TaskAddress {
  region?: string;
  city?: string;
  detailedAddress?: string;
  coordinates?: TaskAddressCoordinates;
  isDefault?: boolean;
}

export interface TaskLocation {
  kind: DeliveryLocationKind;
  regionId: string;
  storeId: string | null;
  hubId: string | null;
  address?: TaskAddress;
}

export interface TaskLocationDetails {
  storeName?: string | null;
  storeAddress?: string | null;
  storePhone?: string | null;
  hubName?: string | null;
  hubAddress?: string | null;
}

export interface DriverOrderCustomer {
  name?: string | null;
  phone?: string | null;
}

export interface DriverOrderProductItem {
  variantId: string;
  productTitle: string;
  quantity: number;
  attributes?: Record<string, unknown>;
}

export interface DeliveryTaskItem {
  orderId: string;
  legId: string;
  origin: TaskLocation;
  destination: TaskLocation;
  outcome: DeliveryTaskItemOutcome;
  pickedUpAt: string | null;
  driverEarning: number;
  orderNumber?: string | null;
  orderGroupId?: string | null;
  customer?: DriverOrderCustomer | null;
  orderItems?: DriverOrderProductItem[];
  originDetails?: TaskLocationDetails | null;
  destinationDetails?: TaskLocationDetails | null;
}

export interface DriverDeliveryTask {
  _id: string;
  type: DeliveryLegType;
  origin?: TaskLocation;
  destination?: TaskLocation;
  originDetails?: TaskLocationDetails | null;
  destinationDetails?: TaskLocationDetails | null;
  origins: TaskLocation[];
  destinations: TaskLocation[];
  items: DeliveryTaskItem[];
  driverEarning: number;
  driverId: string | null;
  status: DeliveryTaskStatus;
  assignedAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  failedAt: string | null;
  failureReason: string | null;
  cancellationReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DriverTasksPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface DriverBalanceSummary {
  totalEarnings: number;
  totalPayouts: number;
  balance: number;
  earningsCount: number;
}

export interface CompleteTaskItemInput {
  orderId: string;
  outcome: 'succeeded' | 'failed';
}

export interface CompleteTaskPayload {
  items?: CompleteTaskItemInput[];
  verificationCode?: string;
  orderGroupId?: string;
}

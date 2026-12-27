export type ReturnRequestType = 'return' | 'exchange';

export type ReturnRequestStatus =
  | 'requested'
  | 'merchant_approved'
  | 'merchant_disputed'
  | 'approved'
  | 'pickup_in_progress'
  | 'inspected'
  | 'completed'
  | 'rejected'
  | 'cancelled';

export type ReturnReason =
  | 'damaged'
  | 'wrong_item'
  | 'wrong_size_or_spec'
  | 'not_as_described'
  | 'customer_changed_mind'
  | 'other';

export type ReturnFaultParty = 'merchant' | 'customer';

export interface ReturnSettings {
  returnsEnabled: boolean;
  returnWindowHours: number;
  driverDeliverySharePercentage: number;
}

export interface ReturnFinancialBreakdown {
  grossItemsAmount: number;
  netPaidItemsAmount: number;
  baseDeliveryFee: number;
  driverDeliveryShare: number;
  platformDeliveryShare: number;
  customerDeliveryDeduction: number;
  merchantDeliveryDeduction: number;
  exchangeNewItemsAmount: number;
  exchangePriceDifference: number;
  customerRefundAmount: number;
  storeNetDeduction: number;
  platformCommissionReversed: number;
  refundTarget: 'storeCredit' | 'withdrawable';
}

export interface ReturnRequestItem {
  orderItemId: string;
  productId: string;
  variantId: string;
  productTitle: string;
  variantDetails?: string;
  image?: string | null;
  quantity: number;
  unitPrice: number;
  grossAmount: number;
  netPaidAmount: number;
}

export interface ReturnRequestRecord {
  _id: string;
  returnNumber: string;
  orderId: {
    _id: string;
    orderNumber?: string;
    subtotal?: number;
    deliveredAt?: string;
  } | string;
  orderGroupId: string;
  storeId: {
    _id: string;
    name?: string;
    storeType?: string;
  } | string;
  userId: {
    _id: string;
    name?: string;
    phoneNumber?: string;
  } | string;
  driverId?: {
    _id: string;
    name?: string;
    phoneNumber?: string;
  } | string | null;
  type: ReturnRequestType;
  status: ReturnRequestStatus;
  reason: ReturnReason;
  customerNote?: string;
  images: Array<{ url: string; publicId?: string | null }>;
  items: ReturnRequestItem[];
  exchangeItems: Array<{
    productId: string;
    variantId: string;
    productTitle: string;
    variantDetails?: string;
    quantity: number;
    unitPrice: number;
    subtotal: number;
  }>;
  merchantResponse: {
    status: 'pending' | 'approved' | 'disputed';
    note?: string;
    respondedAt?: string | null;
  };
  inspection: {
    status: 'pending' | 'passed' | 'failed';
    note?: string;
    inspectedAt?: string | null;
  };
  adminDecision: {
    faultParty: ReturnFaultParty | null;
    note?: string;
    decidedAt?: string | null;
  };
  financialBreakdown: ReturnFinancialBreakdown;
  settledAt?: string | null;
  deliveredAtSnapshot: string;
  createdAt: string;
  updatedAt: string;
}

export const RETURN_REASON_LABELS: Record<ReturnReason, string> = {
  damaged: 'منتج تالف أو مكسور',
  wrong_item: 'وصلني منتج خاطئ',
  wrong_size_or_spec: 'مقاس أو مواصفات مخالفة',
  not_as_described: 'غير مطابق للوصف',
  customer_changed_mind: 'رغبة شخصية / تغيير رأي',
  other: 'سبب آخر',
};

export const RETURN_STATUS_LABELS: Record<ReturnRequestStatus, { label: string; tone: string }> = {
  requested: { label: 'بانتظار المراجعة', tone: 'bg-amber-50 text-amber-700 border-amber-200' },
  merchant_approved: { label: 'موافقة مبدئية من التاجر', tone: 'bg-sky-50 text-sky-700 border-sky-200' },
  merchant_disputed: { label: 'اعتراض من التاجر', tone: 'bg-orange-50 text-orange-700 border-orange-200' },
  approved: { label: 'معتمد من الإدارة', tone: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  pickup_in_progress: { label: 'جاري الاستلام مع السائق', tone: 'bg-blue-50 text-blue-700 border-blue-200' },
  inspected: { label: 'تم الفحص والاستلام', tone: 'bg-teal-50 text-teal-700 border-teal-200' },
  completed: { label: 'مكتمل ومسوّى مالياً', tone: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  rejected: { label: 'مرفوض', tone: 'bg-rose-50 text-rose-700 border-rose-200' },
  cancelled: { label: 'ملغى', tone: 'bg-slate-100 text-slate-600 border-slate-200' },
};

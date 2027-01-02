export type ReturnRequestType = 'return' | 'exchange' | 'compensation';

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

export type ReturnFaultParty = 'merchant' | 'customer' | 'platform';
export type ReturnLiabilityParty = 'merchant' | 'platform';
export type RefundTarget = 'storeCredit' | 'withdrawable';
export type ReturnInspectionStatus = 'pending' | 'passed' | 'failed';
export type ReturnMerchantStatus = 'pending' | 'approved' | 'disputed';

export interface ReturnSettings {
  returnsEnabled: boolean;
  returnWindowHours: number;
  earningHoldHours: number;
  driverDeliverySharePercentage: number;
}

export interface StoreBalanceSnapshot {
  pending: number;
  available: number;
  debt: number;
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
  refundTarget: RefundTarget;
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

export interface ReturnExchangeItem {
  productId: string;
  variantId: string;
  productTitle: string;
  variantDetails?: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
}

export interface ReturnOrderRef {
  _id: string;
  orderNumber?: string;
  subtotal?: number;
  total?: number;
  deliveredAt?: string;
  financialSnapshot?: {
    grossEligibleAmount?: number | null;
    commissionPercentage?: number | null;
    commissionAmount?: number | null;
    storeNetEarnings?: number | null;
    financiallyProcessedAt?: string | null;
    refundedEligibleAmount?: number;
    earningReleaseAt?: string | null;
    earningHoldFrozen?: boolean;
    earningHoldReason?: string;
  };
}

export interface ReturnStoreRef {
  _id: string;
  name?: string;
  storeType?: string;
  balance?: StoreBalanceSnapshot;
}

export interface ReturnUserRef {
  _id: string;
  name?: string;
  phoneNumber?: string;
}

export interface ReturnRequestRecord {
  _id: string;
  returnNumber: string;
  orderId: ReturnOrderRef | string;
  orderGroupId: string;
  storeId: ReturnStoreRef | string;
  userId: ReturnUserRef | string;
  driverId?: ReturnUserRef | string | null;
  type: ReturnRequestType;
  status: ReturnRequestStatus;
  reason?: ReturnReason | null;
  customerNote?: string;
  images: Array<{ url: string; publicId?: string | null }>;
  items: ReturnRequestItem[];
  exchangeItems: ReturnExchangeItem[];
  restoreStock?: boolean;
  liabilityParty?: ReturnLiabilityParty;
  merchantResponse?: {
    status: ReturnMerchantStatus;
    note?: string;
    respondedAt?: string | null;
  };
  inspection?: {
    status: ReturnInspectionStatus;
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

export interface OrderLookupItemQuota {
  itemId: string;
  productId: string;
  variantId: string;
  productTitle: string;
  variantDetails: string;
  image: string | null;
  unitPrice: number;
  couponShare?: number;
  purchasedQty: number;
  alreadyClaimedQty: number;
  remainingEligibleQty: number;
}

export interface AdminOrderLookupResult {
  _id: string;
  orderNumber?: string | null;
  orderGroupId: string;
  storeId: ReturnStoreRef;
  userId: ReturnUserRef;
  storeType: 'general' | 'restaurant';
  subtotal: number;
  deliveredAt?: string | null;
  orderGroup?: {
    _id: string;
    subtotal: number;
    deliveryFee: number;
    totalAmount: number;
    couponCode?: string;
    couponDiscountAmount?: number;
  } | null;
  financialSnapshot?: ReturnOrderRef['financialSnapshot'];
  existingSettlements: Array<{
    _id: string;
    returnNumber: string;
    type: ReturnRequestType;
    status: ReturnRequestStatus;
    createdAt: string;
    settledAt?: string | null;
  }>;
  itemQuotas: OrderLookupItemQuota[];
}

export const OPEN_RETURN_STATUSES: ReturnRequestStatus[] = [
  'requested',
  'merchant_approved',
  'merchant_disputed',
  'approved',
  'pickup_in_progress',
  'inspected',
];

export const RETURN_REASON_LABELS: Record<ReturnReason, string> = {
  damaged: 'منتج تالف أو مكسور',
  wrong_item: 'وصلني منتج خاطئ',
  wrong_size_or_spec: 'مقاس أو مواصفات مخالفة',
  not_as_described: 'غير مطابق للوصف',
  customer_changed_mind: 'رغبة شخصية / تغيير رأي',
  other: 'سبب آخر',
};

export const RETURN_TYPE_META: Record<
  ReturnRequestType,
  { label: string; shortLabel: string; description: string }
> = {
  exchange: {
    label: 'استبدال بصنف من نفس المتجر',
    shortLabel: 'استبدال',
    description: 'استبدال قطعة من الطلب ببديل من نفس المتجر وتسوية فرق السعر والتوصيل.',
  },
  return: {
    label: 'ترجيع واسترداد للمحفظة',
    shortLabel: 'ترجيع',
    description: 'إرجاع أصناف واسترداد القيمة إلى محفظة الزبون مع تحديد جهة التحمل.',
  },
  compensation: {
    label: 'تعويض مالي بدون إرجاع',
    shortLabel: 'تعويض',
    description: 'تعويض مباشر لمحفظة الزبون (نفاد البديل أو عيب لا يستدعي شحناً) مع تحميله للمتجر أو المنصة.',
  },
};

export const RETURN_FAULT_META: Record<
  ReturnFaultParty,
  { label: string; shortLabel: string; summary: string }
> = {
  merchant: {
    label: 'خطأ من المتجر',
    shortLabel: 'مسؤولية المتجر',
    summary: 'الزبون لا يدفع توصيل · المتجر يتحمل 70% أجر السائق فقط (وإن لم يكفِ الرصيد يُسجل ذمماً).',
  },
  customer: {
    label: 'رغبة الزبون',
    shortLabel: 'قرار الزبون',
    summary: 'الزبون يتحمل 100% من رسوم التوصيل (70% للسائق + 30% للمنصة).',
  },
  platform: {
    label: 'تتحمله المنصة / إعفاء',
    shortLabel: 'على المنصة',
    summary: 'إعفاء الزبون والمتجر من رسوم التوصيل وتتحمل المنصة تسوية السائق.',
  },
};

export const LIABILITY_PARTY_META: Record<
  ReturnLiabilityParty,
  { label: string; summary: string }
> = {
  merchant: {
    label: 'يُخصم من مستحقات المتجر',
    summary: 'يُخصم من الرصيد المحجوز/المتاح للمتجر، وإن لم يكفِ يُسجل كذمم تُستوفى تلقائياً.',
  },
  platform: {
    label: 'تتحمله المنصة (سديم)',
    summary: 'يحتفظ المتجر بأرباحه وتتحمل المنصة قيمة الاسترداد أو التعويض المالي للزبون.',
  },
};

export const REFUND_TARGET_LABELS: Record<RefundTarget, string> = {
  storeCredit: 'رصيد شراء بالمحفظة (Store Credit)',
  withdrawable: 'رصيد قابل للسحب (Withdrawable)',
};

export interface ReturnStatusMetaEntry {
  label: string;
  description: string;
  tone: string;
  badgeVariant: 'warning' | 'primary' | 'discount' | 'trust' | 'neutral';
}

export const RETURN_STATUS_META: Record<ReturnRequestStatus, ReturnStatusMetaEntry> = {
  requested: {
    label: 'بانتظار المراجعة',
    description: 'طلب سابق قيد المراجعة من الإدارة.',
    tone: 'bg-amber-50 text-amber-800 border-amber-200',
    badgeVariant: 'warning',
  },
  merchant_approved: {
    label: 'موافقة المتجر',
    description: 'بانتظار القرار النهائي من الإدارة.',
    tone: 'bg-sky-50 text-sky-800 border-sky-200',
    badgeVariant: 'primary',
  },
  merchant_disputed: {
    label: 'ملاحظة من المتجر',
    description: 'الإدارة تفصل في الطلب بناءً على التفاصيل.',
    tone: 'bg-orange-50 text-orange-800 border-orange-200',
    badgeVariant: 'warning',
  },
  approved: {
    label: 'معتمد من الإدارة',
    description: 'بانتظار استكمال التسوية.',
    tone: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    badgeVariant: 'primary',
  },
  pickup_in_progress: {
    label: 'جاري الاستلام مع السائق',
    description: 'تم إسناد سائق لاستلام القطعة.',
    tone: 'bg-blue-50 text-blue-800 border-blue-200',
    badgeVariant: 'primary',
  },
  inspected: {
    label: 'تم الفحص',
    description: 'جاهز لإتمام التسوية المالية.',
    tone: 'bg-teal-50 text-teal-800 border-teal-200',
    badgeVariant: 'trust',
  },
  completed: {
    label: 'تمت التسوية بنجاح',
    description: 'تم تنفيذ التسوية المالية وتحديث المحافظ والمخزون وإغلاق الطلب.',
    tone: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    badgeVariant: 'trust',
  },
  rejected: {
    label: 'مغلق / مرفوض',
    description: 'تم إغلاق الطلب دون تسوية.',
    tone: 'bg-rose-50 text-rose-800 border-rose-200',
    badgeVariant: 'discount',
  },
  cancelled: {
    label: 'ملغى',
    description: 'تم إلغاء الطلب.',
    tone: 'bg-slate-100 text-slate-600 border-slate-200',
    badgeVariant: 'neutral',
  },
};

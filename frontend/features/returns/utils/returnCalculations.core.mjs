export const OPEN_RETURN_STATUS_LIST = [
  'requested',
  'merchant_approved',
  'merchant_disputed',
  'approved',
  'pickup_in_progress',
  'inspected',
];

export function roundMoney(val) {
  return Math.round((Number(val || 0) + Number.EPSILON) * 100) / 100;
}

export function formatReturnPrice(val) {
  const rounded = roundMoney(val);
  return Number.isInteger(rounded) ? `${rounded} ₪` : `${rounded.toFixed(2)} ₪`;
}

export function formatReturnDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('ar-EG', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatVariantText(details) {
  if (!details) return '';
  const trimmed = String(details).trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return Object.entries(parsed)
          .filter(([, v]) => v !== null && v !== undefined && String(v).trim() !== '')
          .map(([k, v]) => `${k}: ${String(v)}`)
          .join(' · ');
      }
    } catch {
      return trimmed;
    }
  }
  return trimmed;
}

export function getRefId(ref) {
  if (!ref) return '';
  if (typeof ref === 'string') return ref;
  if (typeof ref === 'object' && '_id' in ref) {
    return String(ref._id || '');
  }
  return '';
}

export function getReturnOrderInfo(record) {
  return typeof record.orderId === 'object' && record.orderId ? record.orderId : null;
}

export function getReturnStoreInfo(record) {
  return typeof record.storeId === 'object' && record.storeId ? record.storeId : null;
}

export function getReturnUserInfo(record) {
  return typeof record.userId === 'object' && record.userId ? record.userId : null;
}

export function getReturnDriverInfo(record) {
  return typeof record.driverId === 'object' && record.driverId ? record.driverId : null;
}

export function formatRemainingHoursLabel(remainingMs) {
  if (remainingMs <= 0) return 'انتهت المهلة';
  const totalMinutes = Math.max(1, Math.floor(remainingMs / 60_000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours >= 24) {
    const days = Math.floor(hours / 24);
    const remHours = hours % 24;
    return remHours > 0 ? `متبقي ${days} يوم و${remHours} ساعة` : `متبقي ${days} يوم`;
  }
  if (hours > 0) {
    return minutes > 0 ? `متبقي ${hours} س و${minutes} د` : `متبقي ${hours} ساعة`;
  }
  return `متبقي ${minutes} دقيقة`;
}

export function getReturnEligibility({ orders, settings, nowMs = Date.now() }) {
  const returnsEnabled = settings?.returnsEnabled ?? true;
  const windowHours = settings?.returnWindowHours || 24;
  const windowMs = windowHours * 3600 * 1000;

  const deliveredOrders = (orders || []).filter((o) => o.status === 'delivered');
  const deliveredGeneral = deliveredOrders.filter(
    (o) => o.storeType !== 'restaurant' && o.storeId?.storeType !== 'restaurant'
  );
  const restaurantExcludedOnly =
    deliveredOrders.length > 0 && deliveredGeneral.length === 0;

  if (!returnsEnabled) {
    return {
      isDisabledByPlatform: true,
      windowHours,
      eligibleOrders: [],
      expiredOrders: deliveredGeneral,
      restaurantExcludedOnly,
      remainingMs: 0,
      remainingLabel: null,
    };
  }

  const eligibleOrders = [];
  const expiredOrders = [];
  let maxRemainingMs = 0;

  for (const order of deliveredGeneral) {
    if (!order.deliveredAt) {
      expiredOrders.push(order);
      continue;
    }
    const deliveredAtMs = new Date(order.deliveredAt).getTime();
    if (Number.isNaN(deliveredAtMs)) {
      expiredOrders.push(order);
      continue;
    }
    const deadlineMs = deliveredAtMs + windowMs;
    const rem = deadlineMs - nowMs;
    if (rem > 0) {
      eligibleOrders.push(order);
      if (rem > maxRemainingMs) maxRemainingMs = rem;
    } else {
      expiredOrders.push(order);
    }
  }

  return {
    isDisabledByPlatform: false,
    windowHours,
    eligibleOrders,
    expiredOrders,
    restaurantExcludedOnly,
    remainingMs: maxRemainingMs,
    remainingLabel: eligibleOrders.length > 0 ? formatRemainingHoursLabel(maxRemainingMs) : null,
  };
}

export function getItemReturnAvailability(order, existingRequests = []) {
  if (!order) return [];

  const orderId = String(order._id);
  const matchingRequests = (existingRequests || []).filter((req) => getRefId(req.orderId) === orderId);

  const openMap = new Map();
  const claimedQtyMap = new Map();

  for (const req of matchingRequests) {
    const isOpen = OPEN_RETURN_STATUS_LIST.includes(req.status);
    const countsTowardQuota = isOpen || req.status === 'completed';
    if (!countsTowardQuota) continue;

    for (const it of req.items || []) {
      const keys = [...new Set([it.orderItemId, it.variantId].filter(Boolean).map(String))];
      for (const key of keys) {
        if (isOpen && !openMap.has(key)) {
          openMap.set(key, req.returnNumber);
        }
        claimedQtyMap.set(key, (claimedQtyMap.get(key) || 0) + (Number(it.quantity) || 0));
      }
    }
  }

  return (order.items || [])
    .filter((item) => item.status !== 'inActive' && Boolean(item._id || item.variantId))
    .map((item) => {
      const itemId = String(item._id || item.variantId);
      const lookupKeys = [...new Set([item._id, item.variantId].filter(Boolean).map(String))];
      const openReturnNumber = lookupKeys.map((k) => openMap.get(k)).find(Boolean);
      const alreadyClaimedQty =
        lookupKeys.map((k) => claimedQtyMap.get(k)).find((val) => val !== undefined) || 0;
      const isLockedByOpenRequest = Boolean(openReturnNumber);
      const remainingEligibleQty = isLockedByOpenRequest
        ? 0
        : Math.max(0, Number(item.quantity || 0) - alreadyClaimedQty);

      return {
        item,
        itemId,
        isLockedByOpenRequest,
        openReturnNumber,
        alreadyClaimedQty,
        remainingEligibleQty,
      };
    });
}

/** @param {any} args */
export function buildReturnWhatsAppMessage({
  orderGroupId,
  subOrders = [],
  remainingLabel = null,
}) {
  const shortGroup = String(orderGroupId || '').slice(-8).toUpperCase();
  const storesSummary = (subOrders || [])
    .filter((o) => o.status === 'delivered' && o.storeType !== 'restaurant')
    .map((o) => {
      const storeName = typeof o.storeId === 'object' ? o.storeId?.name : 'متجر';
      const orderNum = o.orderNumber || String(o._id).slice(-6).toUpperCase();
      const itemNames = (o.items || [])
        .filter((it) => it.status !== 'inActive')
        .map((it) => `${it.productTitle} (×${it.quantity})`)
        .join('، ');
      return `• متجر ${storeName} (طلب #${orderNum}): ${itemNames}`;
    })
    .join('\n');

  const lines = [
    'مرحباً إدارة سديم، أود طلب استبدال أو ترجيع على طلبي:',
    `رقم الطرد: #${shortGroup}`,
    remainingLabel ? `الوقت المتبقي بالمهلة: ${remainingLabel}` : null,
    storesSummary || null,
    'الرجاء إفادتي بالإجراء المناسب.',
  ].filter(Boolean);

  return lines.join('\n');
}

/** @param {any} args */
export function computeReturnFinancialPreview({
  type,
  faultParty = 'merchant',
  liabilityParty = 'merchant',
  netPaidItemsAmount = 0,
  grossItemsAmount = 0,
  baseDeliveryFee = 0,
  exchangeNewItemsAmount = 0,
  compensationAmount = 0,
  customRefundAmount = undefined,
  driverSharePercentage = 70,
  commissionPercentage = 7,
  refundTarget = 'storeCredit',
}) {
  const safeFee = type === 'compensation'
    ? 0
    : roundMoney(Math.max(0, Number(baseDeliveryFee) || 0));
  const driverDeliveryShare = roundMoney(safeFee * (driverSharePercentage / 100));

  let platformDeliveryShare = 0;
  let customerDeliveryDeduction = 0;
  let merchantDeliveryDeduction = 0;

  if (faultParty === 'merchant') {
    platformDeliveryShare = 0;
    customerDeliveryDeduction = 0;
    merchantDeliveryDeduction = driverDeliveryShare;
  } else if (faultParty === 'customer') {
    platformDeliveryShare = roundMoney(safeFee - driverDeliveryShare);
    customerDeliveryDeduction = safeFee;
    merchantDeliveryDeduction = 0;
  } else {
    platformDeliveryShare = 0;
    customerDeliveryDeduction = 0;
    merchantDeliveryDeduction = 0;
  }

  if (type === 'compensation') {
    const safeComp = roundMoney(Math.max(0, Number(compensationAmount) || 0));
    return {
      grossItemsAmount: 0,
      netPaidItemsAmount: 0,
      baseDeliveryFee: 0,
      driverDeliveryShare: 0,
      platformDeliveryShare: 0,
      customerDeliveryDeduction: 0,
      merchantDeliveryDeduction: 0,
      exchangeNewItemsAmount: 0,
      exchangePriceDifference: 0,
      customerRefundAmount: safeComp,
      customerOwes: 0,
      netCustomerEffect: safeComp,
      storeNetDeduction: liabilityParty === 'merchant' ? safeComp : 0,
      platformCommissionReversed: 0,
      refundTarget,
      customerSummaryText: `يُودع تعويض مباشر للزبون بقيمة ${formatReturnPrice(safeComp)}.`,
      merchantSummaryText:
        liabilityParty === 'merchant'
          ? `يُخصم مبلغ التعويض (${formatReturnPrice(safeComp)}) من رصيد المتجر أو يُسجل كذمم.`
          : 'تتحمل منصة سديم مبلغ التعويض دون خصم على المتجر.',
    };
  }

  const safeGross = roundMoney(Math.max(0, Number(grossItemsAmount) || 0));
  const safeNet = roundMoney(Math.max(0, Number(netPaidItemsAmount) || 0));

  const exchangeNewTotal =
    type === 'exchange' ? roundMoney(Math.max(0, Number(exchangeNewItemsAmount) || 0)) : 0;
  const exchangePriceDifference =
    type === 'exchange' ? roundMoney(exchangeNewTotal - safeNet) : 0;

  let customerRefundAmount = 0;
  if (type === 'return') {
    customerRefundAmount =
      customRefundAmount !== undefined && customRefundAmount !== null && customRefundAmount !== ''
        ? roundMoney(Math.max(0, Number(customRefundAmount) || 0))
        : Math.max(0, roundMoney(safeNet - customerDeliveryDeduction));
  } else if (exchangePriceDifference < 0) {
    customerRefundAmount = Math.max(
      0,
      roundMoney(Math.abs(exchangePriceDifference) - customerDeliveryDeduction)
    );
  }

  const customerOwes =
    type === 'exchange'
      ? roundMoney(Math.max(0, exchangePriceDifference + customerDeliveryDeduction))
      : 0;

  const platformCommissionReversed = roundMoney((safeGross * Number(commissionPercentage || 0)) / 100);
  const storeNetItems = roundMoney(safeGross - platformCommissionReversed);
  const reverseStoreItems = type === 'exchange' || liabilityParty === 'merchant';
  const storeNetDeduction = roundMoney(
    (reverseStoreItems ? storeNetItems : 0) + merchantDeliveryDeduction
  );

  let customerSummaryText = '';
  if (type === 'return') {
    customerSummaryText =
      customerRefundAmount > 0
        ? `يُسترد للزبون ${formatReturnPrice(customerRefundAmount)} إلى المحفظة.`
        : 'لا يوجد مبلغ متبقٍ للاسترداد بعد تسوية رسوم التوصيل.';
  } else if (customerOwes > 0) {
    customerSummaryText = `يُخصم من محفظة الزبون ${formatReturnPrice(customerOwes)} (فرق السعر + التوصيل).`;
  } else if (customerRefundAmount > 0) {
    customerSummaryText = `يُسترد لمحفظة الزبون فرق قدره ${formatReturnPrice(customerRefundAmount)}.`;
  } else {
    customerSummaryText = 'استبدال متكافئ القيمة دون أي مبلغ إضافي على الزبون.';
  }

  const merchantSummaryText = reverseStoreItems
    ? faultParty === 'merchant'
      ? `يُعكس صافي القطعة (${formatReturnPrice(storeNetItems)}) + أجر السائق (${formatReturnPrice(merchantDeliveryDeduction)}).`
      : `يُعكس صافي القطعة (${formatReturnPrice(storeNetItems)}) دون تحميل التاجر رسوم توصيل.`
    : 'تتحمل المنصة التكلفة دون خصم ربح القطعة من التاجر.';

  return {
    grossItemsAmount: safeGross,
    netPaidItemsAmount: safeNet,
    baseDeliveryFee: safeFee,
    driverDeliveryShare,
    platformDeliveryShare,
    customerDeliveryDeduction,
    merchantDeliveryDeduction,
    exchangeNewItemsAmount: exchangeNewTotal,
    exchangePriceDifference,
    customerRefundAmount,
    customerOwes,
    netCustomerEffect: roundMoney(customerRefundAmount - customerOwes),
    storeNetDeduction,
    platformCommissionReversed: reverseStoreItems ? platformCommissionReversed : 0,
    refundTarget,
    customerSummaryText,
    merchantSummaryText,
  };
}

export function getReturnTimelineSteps(record) {
  const status = record.status;
  const driver = getReturnDriverInfo(record);

  const isCompleted = status === 'completed';
  const isRejected = status === 'rejected';
  const isCancelled = status === 'cancelled';

  const typeLabel =
    record.type === 'exchange'
      ? 'تسوية استبدال'
      : record.type === 'compensation'
      ? 'تعويض مالي'
      : 'تسوية ترجيع';

  if (isCompleted) {
    return [
      {
        key: 'recorded',
        title: '1. توثيق الاتفاق والتفاصيل',
        subtitle: `تم فتح سجل ${typeLabel} (${record.returnNumber})`,
        timestamp: record.createdAt,
        state: 'completed',
      },
      {
        key: 'decision',
        title: '2. قرار الإدارة والتسعير',
        subtitle:
          record.adminDecision?.faultParty === 'merchant'
            ? 'اعتماد المسؤولية على المتجر مع إعفاء الزبون من التوصيل'
            : record.adminDecision?.faultParty === 'customer'
            ? 'اعتماد رسوم التوصيل على الزبون حسب الاتفاق'
            : 'اعتماد التسوية الإدارية' + (driver?.name ? ` · السائق: ${driver.name}` : ''),
        note: record.adminDecision?.note || undefined,
        timestamp: record.adminDecision?.decidedAt || record.settledAt || record.createdAt,
        state: 'completed',
      },
      {
        key: 'settled',
        title: '3. تنفيذ الأرصدة والمخزون',
        subtitle: 'تمت التسوية المالية بالمحفظة وتحديث رصيد المتجر والمخزون بنجاح',
        timestamp: record.settledAt || record.updatedAt,
        state: 'completed',
      },
    ];
  }

  return [
    {
      key: 'submitted',
      title: '1. تسجيل الطلب',
      subtitle: `سجل (${record.returnNumber})`,
      note: record.customerNote || undefined,
      timestamp: record.createdAt,
      state: 'completed',
    },
    {
      key: 'decision',
      title: '2. مراجعة الإدارة',
      subtitle: isRejected
        ? 'تم إغلاق السجل من الإدارة'
        : isCancelled
        ? 'تم الإلغاء'
        : 'قيد المراجعة الإدارية',
      note: record.adminDecision?.note || undefined,
      timestamp: record.adminDecision?.decidedAt || null,
      state: isRejected ? 'error' : isCancelled ? 'skipped' : 'current',
    },
  ];
}

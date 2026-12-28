import type { StoreRelatedOrder, StoreTransaction } from '../types/merchant.types';

export const transactionTypeLabels: Record<string, string> = {
  store_earning: 'مستحقات طلب',
  store_payout: 'دفعة تسوية',
  store_earning_refund: 'استرداد مستحقات',
  return_delivery_charge: 'رسوم توصيل إرجاع/استبدال',
  store_compensation_charge: 'خصم تعويض عميل',
  store_debt_settlement: 'سداد مديونية متجر تلقائي',
  platform_commission: 'عمولة المنصة',
  platform_commission_refund: 'استرداد عمولة',
  store_order_amount: 'مبلغ طلب',
  store_order_refund: 'استرداد مبلغ طلب',
};

export const transactionStatusLabels: Record<string, string> = {
  pending: 'بانتظار التسليم',
  approved: 'معتمدة',
  cancelled: 'ملغاة',
  refunded: 'مستردة',
  partially_refund: 'استُرد جزء منها',
  rejected: 'مرفوضة',
};

// Money leaving the store balance is negative; platform commission rows are
// informational counterparts of the net earning, so they carry no sign.
const negativeTypes = new Set([
  'store_payout',
  'store_earning_refund',
  'store_order_refund',
  'return_delivery_charge',
  'store_compensation_charge',
]);
const positiveTypes = new Set(['store_earning', 'store_order_amount', 'store_debt_settlement']);

export function walletTransactionSign(type: string) {
  if (negativeTypes.has(type)) return '-';
  if (positiveTypes.has(type)) return '+';
  return '';
}

export function walletMoney(amount: number) {
  return `${amount.toLocaleString('ar', { maximumFractionDigits: 2 })} ₪`;
}

export function formatWalletAmount(transaction: StoreTransaction) {
  return walletTransactionPresentation(transaction).amount;
}

export function walletTransactionPresentation(transaction: StoreTransaction) {
  const sign = transaction.status === 'cancelled' ? '' : walletTransactionSign(transaction.type);
  const status = transactionStatusLabels[transaction.status] || transaction.status;
  const tone: 'cancelled' | 'negative' | 'positive' | 'neutral' = transaction.status === 'cancelled' ? 'cancelled' : sign === '-' ? 'negative' : sign === '+' ? 'positive' : 'neutral';
  return { sign, status, tone, amount: `${sign}${walletMoney(transaction.amount)}` };
}

const walletDateFormat = new Intl.DateTimeFormat('ar-PS', {
  day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Hebron',
});
const walletTimeFormat = new Intl.DateTimeFormat('ar-PS', {
  hour: 'numeric', minute: '2-digit', hourCycle: 'h12', timeZone: 'Asia/Hebron',
});

export function walletDateTime(value: string) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return { date: '—', time: '' };
  return {
    date: walletDateFormat.format(parsed).replace(/‏/g, ''),
    time: walletTimeFormat.format(parsed),
  };
}

// Older orders can lack an order number.
export function relatedOrderLabel(order: StoreRelatedOrder | null | undefined) {
  if (!order) return '';
  return order.orderNumber || `#${order._id.slice(-8).toUpperCase()}`;
}

export type WalletHistoryFilter = '' | 'store_earning' | 'store_payout';

const validFilters = new Set<string>(['store_earning', 'store_payout']);

export function parseWalletListParams(raw: string) {
  const params = new URLSearchParams(raw);
  const requestedType = params.get('type') || '';
  const validType = requestedType === '' || validFilters.has(requestedType);
  const type: WalletHistoryFilter = validFilters.has(requestedType) ? (requestedType as WalletHistoryFilter) : '';
  const candidate = Number(params.get('page') || 1);
  const page = Number.isInteger(candidate) && candidate >= 1 && candidate <= 1000000 ? candidate : 1;
  const apiQuery = new URLSearchParams({ page: String(page), limit: '10', sortOrder: 'desc' });
  if (type) apiQuery.set('type', type);
  const normalized = new URLSearchParams(raw);
  if (type) normalized.set('type', type); else normalized.delete('type');
  if (page > 1) normalized.set('page', String(page)); else normalized.delete('page');
  return { type, validType, page, apiQuery: apiQuery.toString(), normalized: normalized.toString() };
}

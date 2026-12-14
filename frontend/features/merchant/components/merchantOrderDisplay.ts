import type { BackendOrder } from '@/features/orders/types/order.types';

export const orderStatuses: Record<BackendOrder['status'], string> = {
  pending: 'بانتظار التجهيز',
  preparing: 'قيد التحضير',
  ready: 'جاهز للاستلام',
  collecting: 'قيد التجميع',
  collected: 'تم التجميع',
  in_delivery: 'قيد التوصيل',
  delivered: 'تم التسليم',
  cancelled: 'ملغي',
};
export const orderNumber = (order: BackendOrder) => order.orderNumber || `#${order._id.slice(-8).toUpperCase()}`;
export const orderMoney = (amount: number) => `${amount.toLocaleString('ar', { maximumFractionDigits: 2 })} ₪`;
export function orderFinancialDisplay(order: BackendOrder) {
  const snapshot = order.financialSnapshot;
  const valid = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;
  if (order.status === 'cancelled' || !snapshot || !valid(snapshot.commissionPercentage) || snapshot.commissionPercentage > 100 || !valid(snapshot.commissionAmount) || !valid(snapshot.storeNetEarnings)) return null;
  return { rate: snapshot.commissionPercentage, commission: snapshot.commissionAmount, net: snapshot.storeNetEarnings, pending: !snapshot.financiallyProcessedAt };
}
export function orderDate(value: string) {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? '—' : parsed.toLocaleString('ar', { dateStyle: 'medium', timeStyle: 'short' });
}

export function itemCount(count: number) {
  if (count === 1) return 'صنف واحد';
  if (count === 2) return 'صنفان';
  if (count >= 3 && count <= 10) return `${count} أصناف`;
  return `${count} صنف`;
}

// Display labels mirror backend/constants/gaza-regions.js so order addresses never show raw ids.
export const regionLabels: Record<string, string> = {
  central: 'المحافظة الوسطى',
  khan_younis: 'خان يونس',
  gaza: 'مدينة غزة',
  north: 'شمال غزة',
  rafah: 'رفح',
};
export const cityLabels: Record<string, string> = {
  deir_albalah: 'دير البلح',
  nuseirat: 'مخيم النصيرات',
  zawayda: 'الزوايدة',
  bureij: 'مخيم البريج',
  maghazi: 'مخيم المغازي',
  khan_younis_city: 'مدينة خان يونس والبلد',
  khan_younis_camp: 'مخيم خان يونس والأمل',
  qarara: 'القرارة',
  bani_suheila: 'بني سهيلا والشرقية',
  mawasi_ky: 'المواصي - خان يونس',
  rimal: 'الرمال وتل الهوا',
  shujaeyya: 'الشجاعية والدرج والتفاح',
  zaytoun: 'الزيتون والصبرة',
  sheikh_radwan: 'الشيخ رضوان والنصر',
  jabalia: 'جباليا ومخيمها',
  beit_lahia: 'بيت لاهيا',
  beit_hanoun: 'بيت حانون',
  rafah_city: 'مدينة رفح والبلد',
  tel_sultan: 'تل السلطان والمخيم',
  shaboura: 'الشابورة والبرازيل',
  mawasi_rafah: 'المواصي - رفح',
};

export function orderAddress(order: BackendOrder) {
  const details = order.deliveryAddressDetails;
  if (!details) return { detailed: order.deliveryAddress || '', area: '' };
  return {
    detailed: details.detailedAddress?.trim() || order.deliveryAddress || '',
    area: [details.region && regionLabels[details.region], details.city && cityLabels[details.city]].filter(Boolean).join(' · '),
  };
}

// Drawer header: status, item count and date only — no payment status.
export function orderSummary(order: BackendOrder) {
  return [orderStatuses[order.status] || order.status, itemCount(order.items.length), orderDate(order.createdAt)].join(' · ');
}

// Seller-facing delivery section: recipient name and address only. Customer
// contact fields (deliveryPhone / userId.phoneNumber) are never copied here,
// even if a payload somehow still carries them.
export function orderDeliverySection(order: BackendOrder) {
  const address = orderAddress(order);
  return {
    recipient: order.userId?.name || 'مشتري معتمد',
    detailed: address.detailed,
    area: address.area,
  };
}

// Item apology ("اعتذار عن الصنف") is available only while the order is pending
// and the item is still active.
export function canApologizeForItem(orderStatus: BackendOrder['status'], itemStatus: BackendOrder['items'][number]['status']) {
  return orderStatus === 'pending' && itemStatus !== 'inActive';
}

export type RestaurantOrderAction = 'accept' | 'ready' | 'cancel';

// Restaurant actions by status. The detail drawer only mounts these for
// restaurant stores, so general stores never reach this branching.
export function restaurantActionsForStatus(status: BackendOrder['status']): RestaurantOrderAction[] {
  if (status === 'pending') return ['accept', 'cancel'];
  if (status === 'preparing') return ['ready'];
  return [];
}

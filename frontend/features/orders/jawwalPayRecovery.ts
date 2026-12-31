import type { BackendJawwalPayment, OrderTiming } from './types/order.types';

export const JAWAL_PAY_RECOVERY_KEY = 'sadeem_jawwal_pending_checkout';

export interface JawwalPendingCheckout {
  payload: JawwalCheckoutPayload;
  idempotencyKey: string;
  paymentId: string | null;
}

export interface JawwalCheckoutPayload extends OrderTiming {
  ownerId: string;
  cartRevision: number;
  expectedSubtotal: number;
  couponCode?: string;
  expectedTotalAmount?: number;
  items: Array<{ variantId: string; quantity: number }>;
  deliveryAddress: {
    region: string;
    city: string;
    detailedAddress: string;
    coordinates?: { lat: number; lng: number };
    isDefault?: boolean;
  };
  deliveryPhone: string;
  customerNote?: string;
  customerNotesByStore?: Record<string, string>;
  jawwalMobile?: string;
  paymentMethod: 'wallet' | 'jawwalpay';
}

export function saveJawwalPendingCheckout(record: JawwalPendingCheckout): void {
  if (typeof window === 'undefined') return;
  window.sessionStorage.setItem(JAWAL_PAY_RECOVERY_KEY, JSON.stringify(record));
}

export function loadJawwalPendingCheckout(): JawwalPendingCheckout | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(JAWAL_PAY_RECOVERY_KEY);
    if (!raw) return null;
    const record = JSON.parse(raw) as Partial<JawwalPendingCheckout>;
    if (!record.payload || typeof record.idempotencyKey !== 'string') return null;
    return {
      payload: record.payload as JawwalCheckoutPayload,
      idempotencyKey: record.idempotencyKey,
      paymentId: typeof record.paymentId === 'string' ? record.paymentId : null,
    };
  } catch {
    window.sessionStorage.removeItem(JAWAL_PAY_RECOVERY_KEY);
    return null;
  }
}

export function clearJawwalPendingCheckout(): void {
  if (typeof window === 'undefined') return;
  window.sessionStorage.removeItem(JAWAL_PAY_RECOVERY_KEY);
}

export function isJawwalPollable(status: BackendJawwalPayment['status']): boolean {
  return status === 'pending'
    || status === 'otp_sent'
    || status === 'otp_rejected'
    || status === 'paid_pending_order'
    || status === 'unknown';
}

export function shouldAutoPollJawwalPayment(status: BackendJawwalPayment['status']): boolean {
  return status === 'pending'
    || status === 'paid_pending_order'
    || status === 'unknown';
}

export function isJawwalTerminal(status: BackendJawwalPayment['status']): boolean {
  return status === 'paid' || status === 'failed' || status === 'cancelled';
}

export function canCancelJawwalPayment(status: BackendJawwalPayment['status']): boolean {
  return status === 'pending' || status === 'otp_sent' || status === 'otp_rejected';
}

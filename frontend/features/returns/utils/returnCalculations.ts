import type { BackendOrder } from '@/features/orders/types/order.types';
import type {
  RefundTarget,
  ReturnFaultParty,
  ReturnFinancialBreakdown,
  ReturnLiabilityParty,
  ReturnRequestItem,
  ReturnRequestRecord,
  ReturnRequestType,
  ReturnSettings,
} from '../types/return.types';
import {
  buildReturnWhatsAppMessage as buildReturnWhatsAppMessageCore,
  computeReturnFinancialPreview as computeReturnFinancialPreviewCore,
  formatRemainingHoursLabel as formatRemainingHoursLabelCore,
  formatReturnDate as formatReturnDateCore,
  formatReturnPrice as formatReturnPriceCore,
  formatVariantText as formatVariantTextCore,
  getItemReturnAvailability as getItemReturnAvailabilityCore,
  getRefId as getRefIdCore,
  getReturnDriverInfo as getReturnDriverInfoCore,
  getReturnEligibility as getReturnEligibilityCore,
  getReturnOrderInfo as getReturnOrderInfoCore,
  getReturnStoreInfo as getReturnStoreInfoCore,
  getReturnTimelineSteps as getReturnTimelineStepsCore,
  getReturnUserInfo as getReturnUserInfoCore,
  roundMoney as roundMoneyCore,
} from './returnCalculations.core.mjs';

export interface EligibilityResult {
  isDisabledByPlatform: boolean;
  windowHours: number;
  eligibleOrders: BackendOrder[];
  expiredOrders: BackendOrder[];
  restaurantExcludedOnly: boolean;
  remainingMs: number;
  remainingLabel: string | null;
}

export interface ItemReturnAvailability {
  item: BackendOrder['items'][number];
  itemId: string;
  isLockedByOpenRequest: boolean;
  openReturnNumber?: string;
  alreadyClaimedQty: number;
  remainingEligibleQty: number;
}

export interface FinancialPreviewResult extends ReturnFinancialBreakdown {
  customerOwes: number;
  netCustomerEffect: number;
  customerSummaryText: string;
  merchantSummaryText: string;
}

export interface TimelineStep {
  key: string;
  title: string;
  subtitle: string;
  note?: string;
  timestamp?: string | null;
  state: 'completed' | 'current' | 'pending' | 'error' | 'skipped';
}

export const roundMoney = (val: number | undefined | null): number => roundMoneyCore(val);
export const formatReturnPrice = (val: number | undefined | null): string => formatReturnPriceCore(val);
export const formatReturnDate = (value?: string | null): string => formatReturnDateCore(value);
export const formatVariantText = (details?: string | null): string => formatVariantTextCore(details);
export const getRefId = (ref: unknown): string => getRefIdCore(ref);
export const getReturnOrderInfo = (record: ReturnRequestRecord) => getReturnOrderInfoCore(record);
export const getReturnStoreInfo = (record: ReturnRequestRecord) => getReturnStoreInfoCore(record);
export const getReturnUserInfo = (record: ReturnRequestRecord) => getReturnUserInfoCore(record);
export const getReturnDriverInfo = (record: ReturnRequestRecord) => getReturnDriverInfoCore(record);
export const formatRemainingHoursLabel = (remainingMs: number): string =>
  formatRemainingHoursLabelCore(remainingMs);

export function getReturnEligibility(args: {
  orders: BackendOrder[];
  settings?: ReturnSettings | null;
  nowMs?: number;
}): EligibilityResult {
  return getReturnEligibilityCore({
    orders: args.orders,
    settings: args.settings ?? null,
    nowMs: args.nowMs,
  }) as EligibilityResult;
}

export function getItemReturnAvailability(
  order: BackendOrder | undefined,
  existingRequests: ReturnRequestRecord[] = []
): ItemReturnAvailability[] {
  return getItemReturnAvailabilityCore(order, existingRequests) as ItemReturnAvailability[];
}

export function buildReturnWhatsAppMessage(args: {
  orderGroupId: string;
  subOrders: BackendOrder[];
  remainingLabel?: string | null;
}): string {
  return buildReturnWhatsAppMessageCore(args);
}

export function computeReturnFinancialPreview(args: {
  type: ReturnRequestType;
  faultParty?: ReturnFaultParty | null;
  liabilityParty?: ReturnLiabilityParty;
  netPaidItemsAmount?: number;
  grossItemsAmount?: number;
  baseDeliveryFee?: number;
  exchangeNewItemsAmount?: number;
  compensationAmount?: number;
  customRefundAmount?: number | string;
  driverSharePercentage?: number;
  commissionPercentage?: number;
  refundTarget?: RefundTarget;
}): FinancialPreviewResult {
  return computeReturnFinancialPreviewCore({
    ...args,
    faultParty: args.faultParty ?? 'merchant',
  }) as FinancialPreviewResult;
}

export function getReturnTimelineSteps(record: ReturnRequestRecord): TimelineStep[] {
  return getReturnTimelineStepsCore(record) as TimelineStep[];
}

export type { ReturnRequestItem };

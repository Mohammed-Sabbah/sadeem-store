import { BUSINESS_TIME_ZONE, isRestaurantOpenNow, type StoreHoursShape } from '../store/utils/restaurantHours';
import type { OrderTiming } from './types/order.types';

const day = 24 * 60 * 60 * 1000;
const wallClock = new Intl.DateTimeFormat('en-GB', {
  timeZone: BUSINESS_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
const display = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
  timeZone: BUSINESS_TIME_ZONE, weekday: 'long', year: 'numeric', month: 'long',
  day: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true,
});

export function gazaParts(ms: number) {
  const parts = Object.fromEntries(wallClock.formatToParts(ms).map(p => [p.type, p.value]));
  return parts.year + '-' + parts.month + '-' + parts.day + 'T' + parts.hour + ':' + parts.minute;
}

export function scheduleDateRange(now: number) {
  return { min: gazaParts(now).slice(0, 10), max: gazaParts(now + 2 * day).slice(0, 10) };
}

// Round-trip offsets on both sides of a clock change. A gap has no match.
// For a repeated minute use the earliest occurrence still in the future.
export function gazaInstant(date: string, time: string, now: number) {
  const value = date + 'T' + time;
  const wall = Date.parse(value + ':00Z');
  if (!Number.isFinite(wall)) return null;
  const candidates = [wall - day, wall + day]
    .map(probe => wall - (Date.parse(gazaParts(probe) + ':00Z') - probe))
    .filter(ms => gazaParts(ms) === value)
    .sort((a, b) => a - b);
  return candidates.find(ms => ms > now) ?? candidates[0] ?? null;
}

export function formatScheduledAt(iso?: string | null) {
  return iso && Number.isFinite(Date.parse(iso)) ? display.format(new Date(iso)) : '';
}

export function timingLabel(timing?: OrderTiming | null) {
  if (timing?.orderTiming !== 'scheduled') return 'طلب فوري';
  const at = formatScheduledAt(timing.scheduledAt);
  return at ? 'طلب مجدول · موعد الطلب: ' + at : 'طلب مجدول';
}

export type ScheduleSelection = { date: string; time: string; restaurantId: string };

export function checkoutTiming(store: StoreHoursShape | null, selection: ScheduleSelection | null, now: number):
  { payload: OrderTiming; error?: string } {
  if (!selection) return { payload: {} };
  const invalid = (error: string) => ({ payload: { orderTiming: 'scheduled' as const }, error });
  if (store?.storeType !== 'restaurant') return invalid('الجدولة متاحة لطلبات المطاعم فقط');
  const { date, time } = selection;
  if (!date || !time) return invalid('يرجى تحديد موعد الطلب');
  const at = gazaInstant(date, time, now);
  if (at === null) return invalid('موعد الطلب غير صالح بتوقيت غزة');
  if (at <= now) return invalid('يجب أن يكون موعد الطلب في المستقبل');
  if (at > now + 2 * day) return invalid('لا يمكن جدولة الطلب لأكثر من 48 ساعة');
  // isOpen describes the present only. Older carts can lack hours, so always request a server quote.
  if (store.openingTime && store.closingTime &&
      !isRestaurantOpenNow({ ...store, isOpen: undefined }, new Date(at))) {
    return invalid('الموعد المحدد خارج أوقات عمل المطعم');
  }
  return { payload: { orderTiming: 'scheduled', scheduledAt: new Date(at).toISOString() } };
}

export type StoreType = 'general' | 'restaurant';

export interface StoreHoursShape {
  storeType?: StoreType | string | null;
  openingTime?: string | null;
  closingTime?: string | null;
  isOpen?: boolean | null;
}

export const BUSINESS_TIME_ZONE = 'Asia/Gaza';

const TIME_HH_MM_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function getStoreType(storeType?: string | null): StoreType {
  return storeType === 'restaurant' ? 'restaurant' : 'general';
}

export function isRestaurantStore(store?: StoreHoursShape | null): boolean {
  return store?.storeType === 'restaurant';
}

export function parseTimeToMinutes(timeStr?: string | null): number | null {
  if (!timeStr || typeof timeStr !== 'string') return null;
  const trimmed = timeStr.trim();
  const match = TIME_HH_MM_REGEX.exec(trimmed);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  return hours * 60 + minutes;
}

export function getGazaCurrentMinutes(now: Date = new Date()): number {
  try {
    const formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone: BUSINESS_TIME_ZONE,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    const parts = formatter.formatToParts(now);
    const hourPart = parts.find((p) => p.type === 'hour')?.value ?? '0';
    const minutePart = parts.find((p) => p.type === 'minute')?.value ?? '0';
    const h = Number(hourPart) % 24;
    const m = Number(minutePart);
    if (!Number.isNaN(h) && !Number.isNaN(m)) {
      return h * 60 + m;
    }
  } catch {
    // Fallback to UTC+2 / local time if Intl timezone fails
  }
  return now.getHours() * 60 + now.getMinutes();
}

/**
 * Matches backend `isStoreOpenNow` logic (`backend/utils/storeHours.js`) using Asia/Gaza time.
 * For non-restaurant stores returns true.
 */
export function isRestaurantOpenNow(
  store?: StoreHoursShape | null,
  now: Date = new Date()
): boolean {
  if (!store || store.storeType !== 'restaurant') return true;
  if (typeof store.isOpen === 'boolean') return store.isOpen;

  const openMins = parseTimeToMinutes(store.openingTime);
  const closeMins = parseTimeToMinutes(store.closingTime);
  if (openMins === null || closeMins === null) return false;
  if (openMins === closeMins) return false;

  const currentMins = getGazaCurrentMinutes(now);
  if (closeMins > openMins) {
    return currentMins >= openMins && currentMins < closeMins;
  }
  // Spans midnight (e.g., 18:00 -> 02:00)
  return currentMins >= openMins || currentMins < closeMins;
}

export function formatTimeArabic(timeStr?: string | null): string {
  const mins = parseTimeToMinutes(timeStr);
  if (mins === null) return timeStr || '—';
  const hours24 = Math.floor(mins / 60);
  const minutes = mins % 60;
  const period = hours24 >= 12 ? 'م' : 'ص';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  const paddedMin = String(minutes).padStart(2, '0');
  return `${hours12}:${paddedMin} ${period}`;
}

export function formatWorkingHoursRange(
  openingTime?: string | null,
  closingTime?: string | null
): string | null {
  if (!openingTime || !closingTime) return null;
  if (parseTimeToMinutes(openingTime) === null || parseTimeToMinutes(closingTime) === null) {
    return null;
  }
  return `${formatTimeArabic(openingTime)} - ${formatTimeArabic(closingTime)}`;
}

import type { StoreAddressUpdate, StoreProfile } from '../types/merchant.types';
import { cityLabels, regionLabels } from './merchantOrderDisplay.ts';
import { isInsideGaza } from '../../../shared/lib/geolocation.ts';

export interface NormalizedStoreAddress {
  region: string;
  city: string;
  detailedAddress: string;
  coordinates?: { lat: number; lng: number };
}

/** Backend sends `region`; older payloads used `governorate`. Coordinates need both numbers. */
export function normalizedStoreAddress(address: StoreProfile['address'] | undefined | null): NormalizedStoreAddress {
  const coordinates = address?.coordinates;
  const hasCoordinates = typeof coordinates?.lat === 'number' && typeof coordinates?.lng === 'number';
  return {
    region: address?.region || address?.governorate || '',
    city: address?.city || '',
    detailedAddress: address?.detailedAddress || '',
    ...(hasCoordinates ? { coordinates: { lat: coordinates.lat as number, lng: coordinates.lng as number } } : {}),
  };
}

export const storeRegionLabel = (regionId: string) => regionLabels[regionId] || regionId || '—';
export const storeCityLabel = (cityId: string) => cityLabels[cityId] || cityId || '—';

export const storeInitial = (name: string) => name.trim().charAt(0) || 'م';

export const STORE_LOGO_MAX_BYTES = 1024 * 1024;
export const STORE_LOGO_ACCEPT = 'image/png,image/jpeg,image/webp';
const storeLogoTypes = new Set(['image/png', 'image/jpeg', 'image/webp']);

/** Client-side logo checks mirroring the demo spec; the server enforces its own image limits too. */
export function validateStoreLogoFile(file: { type: string; size: number }) {
  if (!storeLogoTypes.has(file.type)) return 'الصورة يجب أن تكون PNG أو JPEG أو WebP.';
  if (file.size > STORE_LOGO_MAX_BYTES) return 'حجم الصورة أكبر من 1 ميغابايت.';
  return null;
}

/** Mirrors PATCH /api/stores/me validation for the store-info section. */
export function validateStoreInfo(name: string, description: string) {
  const trimmedName = name.trim();
  if (!trimmedName) return 'أدخل اسم المتجر.';
  if (trimmedName.length < 2 || trimmedName.length > 150) return 'اسم المتجر يجب أن يكون بين حرفين و150 حرفاً.';
  if (description.length > 3000) return 'وصف المتجر طويل جداً.';
  return null;
}

export function isStoreInfoDirty(store: Pick<StoreProfile, 'name' | 'description'>, name: string, description: string) {
  return name.trim() !== (store.name || '').trim() || description.trim() !== (store.description || '').trim();
}

export interface RegionCatalogEntry {
  id: string;
  cities: { id: string }[];
}

/**
 * Store updates require a verified active region and a city belonging to it.
 */
export function validateAddressAgainstCatalog(
  selection: { region: string; city: string },
  catalog: RegionCatalogEntry[] | null,
) {
  if (!catalog || catalog.length === 0) return 'تعذر التحقق من المحافظات والمدن. أعد المحاولة.';
  const region = catalog.find(item => item.id === selection.region);
  if (!region) return 'المحافظة المختارة غير نشطة حالياً.';
  if (!region.cities.some(city => city.id === selection.city)) return 'المدينة المختارة لا تنتمي إلى المحافظة المختارة.';
  return null;
}

export function suggestedStoreAddress(selection: { region: string; city: string }, suggestion: { suggestedGovernorateId: string; suggestedCityId: string }, catalog: RegionCatalogEntry[]) {
  const region = catalog.find(item => item.id === suggestion.suggestedGovernorateId);
  return region?.cities.some(city => city.id === suggestion.suggestedCityId)
    ? { region: region.id, city: suggestion.suggestedCityId }
    : selection;
}

export function validateStoreAddress(address: { region: string; city: string; detailedAddress: string; coordinates?: { lat: number; lng: number } }) {
  if (!address.region) return 'اختر المحافظة.';
  if (!address.city) return 'اختر المدينة أو المخيم.';
  if (address.detailedAddress.trim().length < 5) return 'أدخل العنوان التفصيلي (5 أحرف على الأقل).';
  const point = address.coordinates;
  if (!point || !isInsideGaza(point.lat, point.lng)) return 'حدد نقطة استلام صالحة ضمن نطاق غزة على الخريطة.';
  return null;
}

export function isStoreAddressDirty(current: NormalizedStoreAddress, next: StoreAddressUpdate) {
  const currentCoordinates = current.coordinates;
  const nextCoordinates = next.coordinates;
  const coordinatesChanged = currentCoordinates?.lat !== nextCoordinates?.lat ||
    currentCoordinates?.lng !== nextCoordinates?.lng;
  return current.region !== next.region ||
    current.city !== next.city ||
    current.detailedAddress.trim() !== next.detailedAddress.trim() ||
    coordinatesChanged;
}

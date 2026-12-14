import type { WishlistProduct } from './wishlist.types';

export const GUEST_WISHLIST_KEY = 'sadeem_wishlist_v1';
const MAX_ITEMS = 50;
const OBJECT_ID_PATTERN = /^[a-f\d]{24}$/i;

type RecordValue = Record<string, unknown>;

function asRecord(value: unknown): RecordValue | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as RecordValue)
    : null;
}

export function isMongoId(value?: string): boolean {
  return Boolean(value && OBJECT_ID_PATTERN.test(value));
}

export function sanitizeWishlistItems(value: unknown): WishlistProduct[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const result: WishlistProduct[] = [];

  for (const entry of value) {
    const row = asRecord(entry);
    if (!row || typeof row.id !== 'string' || !row.id.trim() || typeof row.title !== 'string') {
      continue;
    }
    const id = row.id.trim();
    if (seen.has(id)) continue;
    seen.add(id);

    const vendor = asRecord(row.vendor);
    result.push({
      id,
      title: row.title,
      price: Number.isFinite(Number(row.price)) ? Number(row.price) : 0,
      ...(typeof row.originalPrice === 'number' ? { originalPrice: row.originalPrice } : {}),
      ...(typeof row.discountAmount === 'number' ? { discountAmount: row.discountAmount } : {}),
      currency: typeof row.currency === 'string' ? row.currency : '₪',
      image: typeof row.image === 'string' && row.image.trim() ? row.image : '/placeholder_product.svg',
      category: typeof row.category === 'string' ? row.category : '',
      inStock: row.inStock !== false,
      vendor: {
        id: typeof vendor?.id === 'string' ? vendor.id : '',
        name: typeof vendor?.name === 'string' ? vendor.name : 'متجر محلي',
        city: typeof vendor?.city === 'string' ? vendor.city : '',
        verified: vendor?.verified === true,
        ...(vendor?.storeType === 'restaurant' || vendor?.storeType === 'general'
          ? { storeType: vendor.storeType }
          : {}),
      },
      ...(typeof row.variantId === 'string' ? { variantId: row.variantId } : {}),
    });

    if (result.length >= MAX_ITEMS) break;
  }

  return result;
}

export function readGuestWishlist(storage: Storage): WishlistProduct[] {
  try {
    const raw = storage.getItem(GUEST_WISHLIST_KEY);
    if (!raw) return [];
    return sanitizeWishlistItems(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function saveGuestWishlist(storage: Storage, items: WishlistProduct[]): void {
  const normalized = sanitizeWishlistItems(items);
  storage.setItem(GUEST_WISHLIST_KEY, JSON.stringify(normalized));
}

export function claimGuestWishlist(storage: Storage): WishlistProduct[] {
  const items = readGuestWishlist(storage);
  if (items.length > 0) {
    storage.removeItem(GUEST_WISHLIST_KEY);
  }
  return items;
}

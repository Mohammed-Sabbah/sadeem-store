import type { BackendOrder } from '@/features/orders/types/order.types';
import type { UserWalletData } from '@/features/wallet/types/wallet.types';
import type { CartItem } from '@/types';

export const offlineOwner = 'sadeem:pages:owner';
const prefix = 'sadeem:offline:v2:';
type Records = {
  cart: CartItem[];
  orders: BackendOrder[];
  balance: { totalBalance: number; withdrawableBalance: number; storeCreditBalance: number };
  driver: true;
};
type RecordKey = keyof Records;
type Entry<K extends RecordKey> = { owner: string; saved: number; value: Records[K] };
const keys: RecordKey[] = ['cart', 'orders', 'balance', 'driver'];

export function syncOfflineOwner(id?: string, role?: string) {
  try {
    const owner = id && (role === 'customer' || role === 'courier') ? role + ':' + id : 'guest';
    for (const legacy of ['sadeem:offline:v1', 'sadeem:pages:public:v1', 'sadeem:pages:private:v1']) {
      localStorage.removeItem(legacy);
    }
    if (localStorage.getItem(offlineOwner) === owner) return;
    for (const key of keys) localStorage.removeItem(prefix + key);
    localStorage.setItem(offlineOwner, owner);
  } catch { /* Storage is optional. */ }
}

export function saveOffline<K extends RecordKey>(key: K, owner: string, value: Records[K], saved = Date.now()) {
  try {
    if (localStorage.getItem(offlineOwner) !== owner) return;
    if (key === 'driver' ? !owner.startsWith('courier:') :
        !owner.startsWith('customer:') && !(key === 'cart' && owner === 'guest')) return;
    if (key === 'driver' && (readOffline('driver', owner)?.saved ?? 0) > saved) return;
    const raw = JSON.stringify({ owner, saved, value });
    if (raw.length <= 1_000_000) localStorage.setItem(prefix + key, raw);
    else localStorage.removeItem(prefix + key);
  } catch { /* Never fail a live request because the device is full. */ }
}

// Read only from the isolated offline route. Live queries never hydrate from these records.
export function readOffline<K extends RecordKey>(key: K, owner: string): Entry<K> | null {
  try {
    if (!owner || localStorage.getItem(offlineOwner) !== owner) return null;
    const entry = JSON.parse(localStorage.getItem(prefix + key) || 'null');
    if (entry?.owner !== owner || !Number.isFinite(entry.saved)) return null;
    if (key === 'balance' && ![entry.value.totalBalance, entry.value.withdrawableBalance,
      entry.value.storeCreditBalance].every(Number.isFinite)) return null;
    if ((key === 'orders' || key === 'cart') && !Array.isArray(entry.value)) return null;
    return entry;
  } catch { return null; }
}

export function saveBalance(wallet: UserWalletData) {
  const { userId, balance, withdrawableBalance, storeCreditBalance = 0 } = wallet;
  if (!userId || ![balance, withdrawableBalance, storeCreditBalance].every(Number.isFinite)) return;
  saveOffline('balance', 'customer:' + userId, { totalBalance: balance, withdrawableBalance, storeCreditBalance });
}

export function saveOrders(id: string, orders: BackendOrder[]) {
  if (!id || orders.some(o => !o || !o.storeId || !Array.isArray(o.items) || (typeof o.userId === 'object' ? o.userId?._id : o.userId) !== id)) return;
  saveOffline('orders', 'customer:' + id, orders.map(o => ({
    _id: o._id, orderGroupId: o.orderGroupId, orderGroup: o.orderGroup, status: o.status,
    userId: { _id: id, name: '' }, createdAt: o.createdAt, updatedAt: o.updatedAt, deliveredAt: o.deliveredAt,
    paymentStatus: o.paymentStatus, subtotal: o.subtotal, storeType: o.storeType,
    storeId: typeof o.storeId === 'object' ? { _id: o.storeId._id, name: o.storeId.name, storeType: o.storeId.storeType } : o.storeId,
    deliveryAddress: o.deliveryAddress, deliveryPhone: o.deliveryPhone,
    items: o.items.map(({ productId, variantId, productTitle, unitPrice, quantity, subtotal, status, variantDetails, cancellationReason }) =>
      ({ productId, variantId, productTitle, unitPrice, quantity, subtotal, status, variantDetails, cancellationReason })),
  })));
}

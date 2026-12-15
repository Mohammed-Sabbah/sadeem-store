import { z } from 'zod';
import { getOrThrow, patchOrThrow } from './coreApi';

const response = z.object({
  storeId: z.string(),
  revision: z.number().int().nonnegative(),
  accounts: z.array(z.object({
    transferProvider: z.enum(['jawwalpay', 'palpay', 'palestine']),
    accountName: z.string().trim().min(1).max(100),
    accountNumber: z.string().trim().min(1).max(50),
  })),
});

export type StorePayoutAccounts = z.infer<typeof response>;

function checked(data: unknown, storeId: string) {
  const parsed = response.safeParse(data);
  if (!parsed.success || parsed.data.storeId !== storeId) throw new Error('تعذر التحقق من حسابات المتجر.');
  return parsed.data;
}

export async function getStorePayoutAccounts(storeId: string, admin = false) {
  const scope = admin ? encodeURIComponent(storeId) : 'me';
  return checked(await getOrThrow(`/api/stores/${scope}/payout-accounts`, { cache: 'no-store' }), storeId);
}

export async function updateStorePayoutAccounts(input: StorePayoutAccounts) {
  const saved = checked(await patchOrThrow('/api/stores/me/payout-accounts', input), input.storeId);
  if (saved.revision !== input.revision + 1) throw new Error('تعذر تأكيد حفظ الحسابات.');
  return saved;
}

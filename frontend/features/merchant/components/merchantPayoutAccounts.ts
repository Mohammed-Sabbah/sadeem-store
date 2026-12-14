import type { PayoutAccount } from '../types/merchant.types';

export interface PayoutProvider {
  id: PayoutAccount['transferProvider'];
  name: string;
  icon: string;
  numberLabel: string;
  inputMode: 'tel' | 'text';
}

export const payoutProviders: PayoutProvider[] = [
  { id: 'jawwalpay', name: 'جوال باي', icon: '/icons/payment/jawwal-pay.webp', numberLabel: 'رقم المحفظة', inputMode: 'tel' },
  { id: 'palpay', name: 'بال باي', icon: '/icons/payment/palpay.webp', numberLabel: 'رقم المحفظة', inputMode: 'tel' },
  { id: 'palestine', name: 'بنك فلسطين', icon: '/icons/payment/bank-of-palestine.webp', numberLabel: 'رقم الحساب البنكي', inputMode: 'text' },
];

export const providerById = (id: string) => payoutProviders.find(provider => provider.id === id);

export const payoutAccountsStorageKey = (storeId: string) => `sadeem-merchant-payout-accounts:${storeId}`;

export function normalizeAccountNumber(value: string) {
  return value.replace(/\s/g, '').toUpperCase();
}

export function findDuplicatePayoutAccount(accounts: PayoutAccount[], candidate: PayoutAccount, excludeIndex = -1) {
  const normalized = normalizeAccountNumber(candidate.accountNumber);
  return accounts.some((account, index) =>
    index !== excludeIndex &&
    account.transferProvider === candidate.transferProvider &&
    normalizeAccountNumber(account.accountNumber) === normalized);
}

export function validatePayoutAccountInput(
  candidate: PayoutAccount,
  accounts: PayoutAccount[],
  excludeIndex = -1,
) {
  if (!candidate.accountName.trim()) return 'أدخل اسم صاحب الحساب.';
  if (!candidate.accountNumber.trim()) {
    return `أدخل ${providerById(candidate.transferProvider)?.numberLabel || 'رقم الحساب'}.`;
  }
  if (findDuplicatePayoutAccount(accounts, candidate, excludeIndex)) {
    return 'هذا الحساب مضاف من قبل لدى نفس الجهة.';
  }
  return null;
}

export function maskedAccountNumber(accountNumber: string) {
  const trimmed = accountNumber.trim();
  return `•••• ${trimmed.slice(-4)}`;
}

export function parsePayoutAccounts(raw: string | null): PayoutAccount[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap(entry => {
      if (!entry || typeof entry !== 'object') return [];
      const candidate = entry as Partial<PayoutAccount>;
      if (!providerById(String(candidate.transferProvider))) return [];
      const accountName = typeof candidate.accountName === 'string' ? candidate.accountName.trim() : '';
      const accountNumber = typeof candidate.accountNumber === 'string' ? candidate.accountNumber.trim() : '';
      if (!accountName || !accountNumber) return [];
      return [{ transferProvider: candidate.transferProvider as PayoutAccount['transferProvider'], accountName, accountNumber }];
    });
  } catch {
    return [];
  }
}

export function serializePayoutAccounts(accounts: PayoutAccount[]) {
  return JSON.stringify(accounts);
}

export function savePayoutAccounts(storage: Pick<Storage, 'setItem'>, storeId: string, accounts: PayoutAccount[]) {
  try {
    storage.setItem(payoutAccountsStorageKey(storeId), serializePayoutAccounts(accounts));
    return true;
  } catch {
    return false;
  }
}

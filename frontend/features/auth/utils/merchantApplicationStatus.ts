export type MerchantApplicationStatus = 'pending' | 'rejected';

const KEY = 'sadeem_merchant_application_status';
const MAX_AGE = 10 * 60 * 1000;

// Display only. This value never grants access to merchant routes or APIs.
export function saveApplicationStatus(status: MerchantApplicationStatus) {
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify({ status, at: Date.now() }));
  } catch {}
}

export function readApplicationStatus(): MerchantApplicationStatus | null {
  try {
    const raw = window.sessionStorage.getItem(KEY);
    if (!raw) return null;
    const value = JSON.parse(raw);
    const age = Date.now() - value.at;
    if ((value.status === 'pending' || value.status === 'rejected') &&
        Number.isFinite(age) && age >= 0 && age < MAX_AGE) return value.status;
  } catch {}
  return null;
}

export function clearApplicationStatus() {
  try { window.sessionStorage.removeItem(KEY); } catch {}
}

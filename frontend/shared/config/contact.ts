/**
 * إعدادات الاتصال الرسمية بإدارة منصة سَدِيم
 * Single Source of Truth for management contact channel (from .env)
 */
const PLACEHOLDER_NUMBERS = new Set(['970599123456', '0599123456']);

const rawAdminPhone = (
  process.env.NEXT_PUBLIC_ADMIN_PHONE ||
  process.env.NEXT_PUBLIC_SUPPORT_PHONE ||
  ''
).trim();

export const ADMIN_PHONE = PLACEHOLDER_NUMBERS.has(rawAdminPhone) ? '' : rawAdminPhone;

export function getAdminPhoneHref(): string | null {
  if (!ADMIN_PHONE) return null;
  const normalized = ADMIN_PHONE.replace(/[^\d+]/g, '');
  if (!normalized) return null;
  return `tel:${normalized}`;
}

export function getAdminWhatsAppHref(message?: string): string | null {
  if (!ADMIN_PHONE) return null;
  let digits = ADMIN_PHONE.replace(/[^\d]/g, '');
  if (!digits) return null;
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  } else if (digits.startsWith('0') && digits.length >= 9) {
    digits = `970${digits.slice(1)}`;
  }
  const base = `https://wa.me/${digits}`;
  if (!message?.trim()) return base;
  return `${base}?text=${encodeURIComponent(message.trim())}`;
}

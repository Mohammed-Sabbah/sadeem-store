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

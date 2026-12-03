/**
 * سَدِيم (SADEEM) — مصدر البيانات والروابط الموحد للهيكل والملاحة (Single Source of Truth)
 * أي تعديل على الروابط، مسارات البوابات المعزولة، رقم الدعم، أو نصوص العلامة
 * ينعكس تلقائياً على AppShell و Header و BottomNav و Footer.
 */

export const SITE_BRAND = {
  name: 'سَدِيم',
  copyrightYear: 2026,
  deliveryBadgeLabel: 'التوصيل الموحد',
  defaultRegionLabel: 'المحافظة الوسطى',
  trustTagline: 'دفع آمن بمحفظة سَدِيم • معاينة قبل الاستلام',
  supportWhatsappNumber: '972590000000',
  supportWhatsappUrl: 'https://wa.me/972590000000',
} as const;

export const CHROME_ROUTES = {
  isolatedPortalPrefixes: ['/auth', '/merchant', '/admin'] as const,
  transactionalPaths: ['/checkout', '/order-success', '/tracking'] as const,
};

export function isIsolatedPortalPath(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return CHROME_ROUTES.isolatedPortalPrefixes.some((prefix) => pathname.startsWith(prefix));
}

export function isTransactionalPath(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return (CHROME_ROUTES.transactionalPaths as readonly string[]).includes(pathname);
}

export interface DesktopNavItem {
  href: string;
  label: string;
  requiresAuth?: boolean;
  matchExact?: boolean;
}

export const DESKTOP_NAV_ITEMS: readonly DesktopNavItem[] = [
  { href: '/', label: 'الرئيسية', matchExact: true },
  { href: '/explore', label: 'تسوّق المنتجات', matchExact: true },
  { href: '/#stores', label: 'متاجر الوسطى' },
  { href: '/orders', label: 'طلباتي', requiresAuth: true, matchExact: true },
  { href: '/#home-footer', label: 'خدمة الزبائن' },
] as const;

export type MobileNavIconKey = 'home' | 'explore' | 'wishlist' | 'orders' | 'account';

export interface MobileBottomNavItem {
  href: string;
  label: string;
  icon: MobileNavIconKey;
  matchPrefix?: boolean;
}

export const MOBILE_BOTTOM_NAV_ITEMS: readonly MobileBottomNavItem[] = [
  { href: '/', label: 'الرئيسية', icon: 'home' },
  { href: '/explore', label: 'تسوّق', icon: 'explore' },
  { href: '/wishlist', label: 'المفضلة', icon: 'wishlist' },
  { href: '/orders', label: 'طلباتي', icon: 'orders' },
  { href: '/account', label: 'حسابي', icon: 'account', matchPrefix: true },
] as const;

export interface FooterLinkItem {
  href: string;
  label: string;
  external?: boolean;
}

export const FOOTER_SERVICE_LINKS: readonly FooterLinkItem[] = [
  { href: '/policy', label: 'سياسة المعاينة والاستلام' },
  { href: '/returns', label: 'شروط الاستبدال خلال 7 أيام' },
  { href: '/tracking', label: 'تتبع الشحنة الموحدة' },
  {
    href: SITE_BRAND.supportWhatsappUrl,
    label: 'تواصل معنا (واتساب)',
    external: true,
  },
] as const;

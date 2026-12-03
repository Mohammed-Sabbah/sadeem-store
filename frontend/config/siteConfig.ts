/**
 * سَدِيم (SADEEM) — مصدر البيانات والروابط الموحد للهيكل والملاحة (Single Source of Truth)
 * أي تعديل على الروابط، مسارات البوابات المعزولة، رقم الدعم، أو نصوص العلامة
 * ينعكس تلقائياً على AppShell و Header و BottomNav و Footer.
 */

export const SITE_BRAND = {
  name: 'سَدِيم',
  copyrightYear: 2026,
  tagline: 'منصة تسوّق محلية موثوقة تربط متاجر المحافظة الوسطى بالزبائن مع حق المعاينة قبل الدفع.',
  deliveryBadgeLabel: 'التوصيل الموحد',
  unifiedDeliveryFeeIls: 8,
  unifiedDeliveryBadge: 'طرد موحد 8 ₪',
  defaultRegionLabel: 'المحافظة الوسطى',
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

export type MobileNavIconKey = 'home' | 'explore' | 'orders' | 'wishlist' | 'account';

export interface MobileBottomNavItem {
  href: string;
  label: string;
  icon: MobileNavIconKey;
  matchPrefix?: boolean;
  elevated?: boolean;
}

// Center-elevated Orders dock (RTL: Browse right -> Orders center -> Personal left)
export const MOBILE_BOTTOM_NAV_ITEMS: readonly MobileBottomNavItem[] = [
  { href: '/', label: 'الرئيسية', icon: 'home' },
  { href: '/explore', label: 'تسوّق', icon: 'explore' },
  { href: '/orders', label: 'طلباتي', icon: 'orders', elevated: true },
  { href: '/wishlist', label: 'المفضلة', icon: 'wishlist' },
  { href: '/account', label: 'حسابي', icon: 'account', matchPrefix: true },
] as const;

export interface FooterLinkItem {
  href: string;
  label: string;
  external?: boolean;
}

export const FOOTER_SHOPPING_LINKS: readonly FooterLinkItem[] = [
  { href: '/explore', label: 'تسوّق المنتجات' },
  { href: '/#stores', label: 'متاجر الوسطى' },
  { href: '/orders', label: 'طلباتي والشحنات' },
  { href: '/account/wallet', label: 'محفظة سَدِيم الرقمية' },
] as const;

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

export const FOOTER_TRUST_BADGES: readonly string[] = [
  'محفظة سَدِيم',
  'بنك فلسطين',
  'جوال باي',
  'PalPay',
  'معاينة قبل الدفع',
] as const;

export interface HeroSlideItem {
  id: string;
  layout: 'structured' | 'banner';
  kicker: string;
  title: string;
  description: string;
  cta: string;
  href: string;
  image?: string;
  imageAlt?: string;
  artwork?: {
    desktop: string;
    medium: string;
    mobile: string;
  };
}

export const HOME_HERO_SLIDES: readonly HeroSlideItem[] = [
  {
    id: 'energy',
    layout: 'structured',
    kicker: 'منتج مختار',
    title: 'طاقة تكمل يومك.',
    description: 'اكتشف محطات الطاقة المحمولة وبدائل الكهرباء مع فحص وتشغيل عند الاستلام.',
    cta: 'شاهد المنتجات',
    href: '/explore',
    image: '/images/carousel/energy-640.webp',
    imageAlt: 'تكوين لمحطة طاقة محمولة وراوتر إنترنت',
  },
  {
    id: 'clothes-banner',
    layout: 'banner',
    kicker: 'مجموعة منتجات',
    title: 'تشكيلة كل يوم',
    description: 'راحة وألوان على ذوقك بتوصيل موحد لكل المحافظة الوسطى.',
    cta: 'تصفّح التشكيلة',
    href: '/explore',
    artwork: {
      desktop: '/images/carousel/clothes-desktop-2400.webp',
      medium: '/images/carousel/medium-photo.png',
      mobile: '/images/carousel/clothes-mobile-3-2.webp',
    },
  },
  {
    id: 'stores',
    layout: 'structured',
    kicker: 'متاجر معتمدة',
    title: 'خيرات الوسطى.',
    description: 'اطلب من عدة متاجر محلية في طرد واحد موحد وبأجرة توصيل 8 ₪ ثابتة.',
    cta: 'تعرّف على المتاجر',
    href: '/#stores',
    image: '/images/carousel/food-640.webp',
    imageAlt: 'منتجات مؤونة بلدية وزيت زيتون محلي',
  },
] as const;

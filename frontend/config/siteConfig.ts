/**
 * سَدِيم (SADEEM) — مصدر البيانات والروابط الموحد للهيكل والملاحة (Single Source of Truth)
 */

import { ADMIN_PHONE, getAdminPhoneHref } from '@/shared/config/contact';

export const SITE_BRAND = {
  name: 'سَدِيم',
  copyrightYear: 2026,
  tagline: 'منصة تسوّق محلية تربط المطاعم والمتاجر بالزبائن بسهولة وأمان.',
  deliveryBadgeLabel: 'عنوان التوصيل',
  adminPhone: ADMIN_PHONE,
  adminPhoneHref: getAdminPhoneHref() || '',
} as const;

export const CHROME_ROUTES = {
  isolatedPortalPrefixes: ['/auth', '/merchant', '/admin', '/driver', '/launch'] as const,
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
  { href: '/#food', label: 'المطاعم والوجبات' },
  { href: '/explore', label: 'تسوّق المنتجات', matchExact: true },
  { href: '/#stores', label: 'المتاجر' },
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

// Center-elevated Explore/Shop dock (RTL: Home, Orders -> Shop center -> Wishlist, Account)
export const MOBILE_BOTTOM_NAV_ITEMS: readonly MobileBottomNavItem[] = [
  { href: '/', label: 'الرئيسية', icon: 'home' },
  { href: '/orders', label: 'طلباتي', icon: 'orders' },
  { href: '/explore', label: 'تسوّق', icon: 'explore', elevated: true },
  { href: '/wishlist', label: 'المفضلة', icon: 'wishlist' },
  { href: '/account', label: 'حسابي', icon: 'account', matchPrefix: true },
] as const;

export interface FooterLinkItem {
  href: string;
  label: string;
  external?: boolean;
}

export const FOOTER_SHOPPING_LINKS: readonly FooterLinkItem[] = [
  { href: '/explore?type=restaurant', label: 'المطاعم والوجبات' },
  { href: '/explore', label: 'تسوّق المنتجات' },
  { href: '/#stores', label: 'المتاجر المشاركة' },
  { href: '/orders', label: 'طلباتي والتوصيل' },
  { href: '/account/wallet', label: 'محفظة سَدِيم الرقمية' },
] as const;

export const FOOTER_SERVICE_LINKS: readonly FooterLinkItem[] = [
  { href: '/policy', label: 'سياسة الاستخدام والشحن' },
  { href: '/returns', label: 'الاستبدال والاسترجاع' },
  { href: '/tracking', label: 'تتبع الطلب' },
  ...(SITE_BRAND.adminPhoneHref
    ? [
        {
          href: SITE_BRAND.adminPhoneHref,
          label: `التواصل مع الإدارة (${SITE_BRAND.adminPhone})`,
          external: true,
        } as const,
      ]
    : []),
] as const;

export const FOOTER_TRUST_BADGES: readonly string[] = [
  'محفظة سَدِيم',
  'بنك فلسطين',
  'جوال باي',
  'PalPay',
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
    id: 'food-first',
    layout: 'structured',
    kicker: 'المطاعم والوجبات',
    title: 'وجبات طازجة تصلك ساخنة.',
    description: 'اطلب من المطاعم المتوفرة حولك مع متابعة مباشرة من التحضير حتى الوصول.',
    cta: 'استعرض الوجبات',
    href: '/explore?type=restaurant',
    image: '/images/carousel/food-640.webp',
    imageAlt: 'أطعمة ومؤونة طازجة ومنتجات محلية',
  },
  {
    id: 'energy',
    layout: 'structured',
    kicker: 'الأجهزة والطاقة',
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
    kicker: 'تشكيلة المتاجر',
    title: 'تشكيلة كل يوم',
    description: 'راحة وألوان على ذوقك من متاجرنا المحلية.',
    cta: 'تصفّح التشكيلة',
    href: '/explore',
    artwork: {
      desktop: '/images/carousel/clothes-desktop-2400.webp',
      medium: '/images/carousel/medium-photo.png',
      mobile: '/images/carousel/clothes-mobile-3-2.webp',
    },
  },
] as const;

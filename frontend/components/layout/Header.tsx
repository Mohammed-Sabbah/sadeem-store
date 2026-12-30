'use client';

import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useOfflineData } from '@/features/pwa/OfflineContext';
import { InstallButton } from '@/features/pwa/InstallProvider';
import { useCart } from '@/context/CartContext';
import { useDeliveryAddress } from '@/context/DeliveryAddressContext';
import { useWishlist } from '@/context/WishlistContext';
import { useAuth } from '@/context/AuthContext';
import { useUserWalletQuery } from '@/features/wallet/hooks/useUserWallet';
import { catalogService, type CatalogProduct } from '@/features/catalog/catalog.service';
import { productImageUrl } from '@/shared/lib/productImages';
import { DESKTOP_NAV_ITEMS, SITE_BRAND, isTransactionalPath } from '@/config/siteConfig';
import {
  IconChevronDown,
  IconChevronLeft,
  IconChevronRight,
  IconHeart,
  IconMapPin,
  IconSearch,
  IconShoppingCart,
  IconStore,
  IconUser,
  IconWallet,
  IconX,
} from '@/components/ui/icons';

function normalizeSearchText(text: string): string {
  return (text || '')
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .trim();
}

let cachedCatalogSearchProducts: CatalogProduct[] | null = null;
let cachedCatalogSearchAt = 0;
const SEARCH_CACHE_TTL_MS = 60_000;

export function HeaderSearchInput({
  initialValue,
  isMobileCompact,
  variant = 'header',
  onSearch,
}: {
  initialValue: string;
  isMobileCompact: boolean;
  variant?: 'header' | 'hero';
  onSearch: (query: string) => void;
}) {
  const offline = useOfflineData();
  const [value, setValue] = useState(initialValue);
  const [debouncedQuery, setDebouncedQuery] = useState(initialValue);
  const [isOpen, setIsOpen] = useState(false);
  const [catalogProducts, setCatalogProducts] = useState<CatalogProduct[]>(
    () => cachedCatalogSearchProducts || []
  );
  const [isFetchingCatalog, setIsFetchingCatalog] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const ensureCatalogLoaded = async () => {
    const now = Date.now();
    if (cachedCatalogSearchProducts && now - cachedCatalogSearchAt < SEARCH_CACHE_TTL_MS) {
      if (catalogProducts.length === 0) {
        setCatalogProducts(cachedCatalogSearchProducts);
      }
      return;
    }
    if (isFetchingCatalog) return;
    setIsFetchingCatalog(true);
    try {
      const items = await catalogService.getProducts();
      cachedCatalogSearchProducts = items;
      cachedCatalogSearchAt = Date.now();
      setCatalogProducts(items);
    } catch {
      // Keep graceful fallback to Enter -> /explore?q=...
    } finally {
      setIsFetchingCatalog(false);
    }
  };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(value);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [value]);

  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
        inputRef.current?.blur();
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen]);

  const trimmedQuery = debouncedQuery.trim();

  const matchingProducts = useMemo(() => {
    if (!trimmedQuery) return [];
    const tokens = normalizeSearchText(trimmedQuery).split(/\s+/).filter(Boolean);
    if (tokens.length === 0) return [];

    return catalogProducts
      .filter((product) => {
        const haystack = normalizeSearchText(
          `${product.title} ${product.category || ''} ${product.categoryTitle || ''} ${product.vendor?.name || ''} ${product.vendor?.city || ''}`
        );
        return tokens.every((t) => haystack.includes(t));
      })
      .sort((a, b) => Number(b.inStock) - Number(a.inStock) || Number(b.isFeatured) - Number(a.isFeatured))
      .slice(0, 5);
  }, [catalogProducts, trimmedQuery]);

  const showDropdown = isOpen && value.trim().length > 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setIsOpen(false);
    onSearch(value.trim());
  };

  const handleClear = () => {
    setValue('');
    setDebouncedQuery('');
    inputRef.current?.focus();
  };

  const isHero = variant === 'hero';

  return (
    <div
      ref={containerRef}
      className={
        isHero
          ? 'relative w-full min-w-0 min-[701px]:w-[70%] min-[701px]:mx-auto'
          : `relative w-full min-w-0 ${
              isMobileCompact
                ? 'col-start-1 row-start-1'
                : 'col-span-2 row-start-2 min-[550px]:col-span-1 min-[550px]:col-start-2 min-[550px]:row-start-1 min-[550px]:max-w-[540px] min-[550px]:justify-self-center'
            }`
      }
    >
      <form
        onSubmit={handleSubmit}
        role="search"
        className={`group flex items-center gap-2.5 w-full min-w-0 bg-white text-[var(--brand-muted)] transition-all duration-200 ${
          isHero
            ? 'h-[48px] sm:h-[52px] rounded-[16px] px-4 shadow-[0_7px_22px_rgba(42,30,116,0.10)] border border-[#EEEEF6] focus-within:ring-4 focus-within:ring-[var(--brand-primary)]/18'
            : 'h-[40px] rounded-[14px] ps-3.5 pe-1.5 border border-white/25 shadow-[0_4px_14px_rgba(17,17,45,0.12)] focus-within:ring-4 focus-within:ring-white/25'
        }`}
      >
        <button
          type="submit"
          disabled={Boolean(offline)}
          aria-label="تنفيذ البحث"
          className="p-0 border-0 bg-transparent cursor-pointer flex items-center justify-center shrink-0 text-[var(--brand-muted)] group-focus-within:text-[var(--brand-primary)] transition-colors"
        >
          <IconSearch size={18} className="group-focus-within:scale-110 transition-transform duration-200" aria-hidden="true" />
        </button>
        <input
          ref={inputRef}
          disabled={Boolean(offline)}
          type="search"
          role="combobox"
          value={value}
          onFocus={() => {
            setIsOpen(true);
            void ensureCatalogLoaded();
          }}
          onChange={(e) => {
            const nextVal = e.target.value;
            setValue(nextVal);
            if (!isOpen && nextVal.trim()) setIsOpen(true);
            void ensureCatalogLoaded();
          }}
          placeholder={offline ? 'البحث متاح عند الاتصال' : isHero ? 'شو حابب تطلب اليوم؟' : 'ابحث عن منتج، وجبة أو متجر...'}
          aria-label="ابحث عن منتج أو متجر"
          aria-controls={isHero ? 'hero-search-results' : 'header-search-results'}
          aria-expanded={showDropdown}
          aria-autocomplete="list"
          className="w-full min-w-0 h-full bg-transparent border-0 text-[var(--brand-dark)] placeholder:text-[var(--brand-muted)] text-[13px] min-[801px]:text-sm font-medium focus:outline-none focus-visible:outline-none [&::-webkit-search-cancel-button]:hidden"
        />
        {value.length > 0 ? (
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handleClear}
              aria-label="مسح البحث"
              title="مسح"
              className="min-w-[32px] min-h-[32px] rounded-full flex items-center justify-center text-[var(--brand-muted)] hover:text-[var(--brand-dark)] hover:bg-[var(--brand-surface-alt)] transition-colors cursor-pointer border-0 bg-transparent"
            >
              <IconX size={15} />
            </button>
            <button
              type="submit"
              className="min-h-[32px] px-3 rounded-full bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-xs font-bold border-0 cursor-pointer transition-all active:scale-95"
            >
              بحث
            </button>
          </div>
        ) : isHero ? (
          <span className="shrink-0 text-[var(--brand-primary)] pointer-events-none" aria-hidden="true">
            <IconChevronLeft size={18} />
          </span>
        ) : null}
      </form>

      {/* Live Matching Products Dropdown */}
      {showDropdown && (
        <div
          id={isHero ? 'hero-search-results' : 'header-search-results'}
          role="listbox"
          aria-label="نتائج البحث السريع"
          className="absolute top-[calc(100%+8px)] inset-x-0 z-[calc(var(--z-header)+30)] rounded-[20px] bg-white border border-[var(--brand-border)] ring-1 ring-[#151731]/5 shadow-[0_24px_60px_-12px_rgba(21,23,49,0.22)] overflow-hidden text-right"
        >
          <div className="px-4 py-2 border-b border-[var(--brand-border-subtle)] flex items-center justify-between gap-2 text-[11.5px] text-[var(--brand-muted)]">
            <span className="font-bold">
              {matchingProducts.length > 0
                ? `نتائج البحث (${matchingProducts.length})`
                : 'نتائج البحث'}
            </span>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="text-[11.5px] font-bold text-[var(--brand-muted)] hover:text-[var(--brand-dark)] bg-transparent border-0 p-1 cursor-pointer transition-colors"
            >
              إغلاق
            </button>
          </div>

          {isFetchingCatalog && catalogProducts.length === 0 ? (
            <div className="divide-y divide-[var(--brand-border-subtle)]">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  aria-hidden="true"
                  className="flex items-center gap-3.5 px-4 py-3 animate-pulse"
                >
                  <div className="w-12 h-12 rounded-[12px] bg-[var(--brand-bg)] shrink-0" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3.5 w-3/5 rounded-full bg-[var(--brand-bg)]" />
                    <div className="h-3 w-1/3 rounded-full bg-[var(--brand-bg)]" />
                  </div>
                </div>
              ))}
            </div>
          ) : matchingProducts.length > 0 ? (
            <>
              <div className="divide-y divide-[var(--brand-border-subtle)] max-h-[55vh] overflow-y-auto">
                {matchingProducts.map((product) => {
                  const hasDiscount =
                    typeof product.originalPrice === 'number' &&
                    product.originalPrice > product.price &&
                    product.price > 0;
                  const discountPct = hasDiscount
                    ? Math.round(((product.originalPrice! - product.price) / product.originalPrice!) * 100)
                    : 0;

                  return (
                    <Link
                      key={product.id}
                      href={`/product/${product.id}`}
                      role="option"
                      aria-selected={false}
                      onClick={() => setIsOpen(false)}
                      className="group/item flex items-center justify-between gap-3.5 px-4 py-3 hover:bg-[var(--brand-bg)] transition-colors no-underline"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="w-12 h-12 rounded-[13px] bg-[#F6F6F8] p-1 overflow-hidden shrink-0">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={productImageUrl(product.image?.trim() || '/placeholder_product.svg', 'thumbnail')}
                            alt={product.title}
                            className="w-full h-full object-contain"
                          />
                        </div>

                        <div className="min-w-0">
                          <p className="m-0 text-[13.5px] font-bold text-[var(--brand-dark)] group-hover/item:text-[var(--brand-primary)] transition-colors line-clamp-1">
                            {product.title}
                          </p>
                          <p className="m-0 text-xs text-[var(--brand-muted)] truncate mt-0.5">
                            {product.isAnonymousVendor
                              ? 'توريد مباشر'
                              : product.vendor?.name || 'متجر محلي'}
                            {product.category ? ` · ${product.category}` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="shrink-0 text-left">
                        <strong className="block text-[14px] font-extrabold text-[var(--brand-dark)] tabular-nums whitespace-nowrap">
                          <bdi>{Number(product.price).toLocaleString('en-US')} ₪</bdi>
                        </strong>
                        {!product.inStock ? (
                          <span className="block text-[11px] font-bold text-[var(--brand-rose)] mt-0.5">
                            نفد
                          </span>
                        ) : hasDiscount && discountPct > 0 ? (
                          <span className="block text-[11px] font-bold text-[var(--brand-trust)] mt-0.5 tabular-nums">
                            خصم {discountPct}%
                          </span>
                        ) : null}
                      </div>
                    </Link>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  onSearch(value.trim());
                }}
                className="w-full flex items-center justify-between gap-2 px-4 py-3 bg-[var(--brand-bg)] hover:bg-[var(--brand-primary-soft)] border-0 border-t border-[var(--brand-border-subtle)] text-[var(--brand-primary)] text-xs font-extrabold cursor-pointer transition-colors"
              >
                <span className="truncate">عرض كل النتائج لـ «{value.trim()}»</span>
                <IconChevronLeft size={15} className="shrink-0" aria-hidden="true" />
              </button>
            </>
          ) : (
            <div className="px-4 py-7 text-center space-y-2.5">
              <p className="m-0 text-[13px] font-bold text-[var(--brand-dark)]">
                لا توجد منتجات مطابقة لـ «{value.trim()}»
              </p>
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  onSearch(value.trim());
                }}
                className="inline-flex items-center gap-1 min-h-[36px] px-4 rounded-full bg-[var(--brand-primary-soft)] hover:bg-[var(--brand-primary)] text-[var(--brand-primary)] hover:text-white text-xs font-extrabold border-0 cursor-pointer transition-colors"
              >
                <span>تصفّح في صفحة الاستكشاف</span>
                <IconChevronLeft size={14} aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function HeaderSearchSync({
  isMobileCompact = false,
  variant = 'header',
}: {
  isMobileCompact?: boolean;
  variant?: 'header' | 'hero';
}) {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const urlQuery = pathname === '/explore' ? searchParams.get('q') || '' : '';

  const handleSearch = (q: string) => {
    router.push(q ? `/explore?q=${encodeURIComponent(q)}` : '/explore');
  };

  return (
    <HeaderSearchInput
      key={pathname === '/explore' ? `explore:${urlQuery}` : `${variant}:${pathname || 'root'}`}
      initialValue={urlQuery}
      isMobileCompact={isMobileCompact}
      variant={variant}
      onSearch={handleSearch}
    />
  );
}

export function Header() {
  const offline = useOfflineData();
  const { totalItems: liveCount, openQuickCart } = useCart();
  const totalItems = offline?.cart?.reduce((sum, item) => sum + item.quantity, 0) ?? liveCount;
  const { selectedAddress, openAddressModal } = useDeliveryAddress();
  const { totalWished } = useWishlist();
  const { user, isAuthenticated } = useAuth();
  const { data: walletData } = useUserWalletQuery({ enabled: Boolean(isAuthenticated) });
  const displayWalletBalance = walletData?.balance ?? user?.walletBalance ?? 0;
  const livePath = usePathname();
  const pathname = offline?.path ?? livePath;
  const router = useRouter();

  const isHome = pathname === '/';
  const isCheckout = pathname === '/checkout';
  const isOrderSuccess = pathname === '/order-success';
  const isTracking = pathname === '/tracking';
  const isTransactional = isTransactionalPath(pathname);

  const [isDesktopCompact, setIsDesktopCompact] = useState(false);
  const [isMobileCompact, setIsMobileCompact] = useState(false);
  const [hasScrolled, setHasScrolled] = useState(false);

  const headerRef = useRef<HTMLElement | null>(null);
  const prevScrollYRef = useRef(0);
  const travelledRef = useRef(0);
  const lastDirRef = useRef(0);
  const lockUntilRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const mobileCompactRef = useRef(false);
  const desktopCompactRef = useRef(false);

  // Hysteresis + cooldown scroll compaction (prevents sticky header height feedback jitter on mobile)
  useEffect(() => {
    const applyCompactMobile = (next: boolean) => {
      if (mobileCompactRef.current === next) return;
      mobileCompactRef.current = next;
      lockUntilRef.current = performance.now() + 340;
      travelledRef.current = 0;
      lastDirRef.current = 0;
      setIsMobileCompact(next);
    };

    const applyCompactDesktop = (next: boolean) => {
      if (desktopCompactRef.current === next) return;
      desktopCompactRef.current = next;
      lockUntilRef.current = performance.now() + 260;
      setIsDesktopCompact(next);
    };

    const evaluateScroll = () => {
      rafRef.current = null;
      const now = performance.now();
      const rawY = Math.max(0, window.scrollY);
      setHasScrolled(rawY > 8);

      if (isTransactional || isHome) return;
      const headerEl = headerRef.current;
      if (!headerEl) return;

      const maxY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      const clampedY = Math.min(maxY, rawY);
      const delta = clampedY - prevScrollYRef.current;
      prevScrollYRef.current = clampedY;

      if (now < lockUntilRef.current) {
        travelledRef.current = 0;
        return;
      }

      if (maxY < 220) {
        applyCompactMobile(false);
        applyCompactDesktop(false);
        return;
      }

      const isMobile = window.matchMedia('(max-width: 800px)').matches;
      const isTwoRowMobile = window.matchMedia('(max-width: 549px)').matches;

      if (!isMobile) {
        applyCompactMobile(false);
        if (clampedY <= 48) {
          applyCompactDesktop(false);
        } else if (clampedY >= 148) {
          const active = document.activeElement;
          const navEl = headerEl.querySelector('nav');
          if (!navEl || !navEl.contains(active)) {
            applyCompactDesktop(true);
          }
        }
        return;
      }

      applyCompactDesktop(false);
      if (!isTwoRowMobile || clampedY <= 36) {
        applyCompactMobile(false);
        travelledRef.current = 0;
        lastDirRef.current = 0;
        return;
      }

      if (!mobileCompactRef.current && clampedY < 140) {
        return;
      }

      const active = document.activeElement;
      if (headerEl.contains(active) && active?.matches('input, :focus-visible')) {
        travelledRef.current = 0;
        lastDirRef.current = 0;
        return;
      }

      if (Math.abs(delta) < 2) return;
      const dir = Math.sign(delta);
      travelledRef.current =
        dir === lastDirRef.current ? travelledRef.current + Math.abs(delta) : Math.abs(delta);
      lastDirRef.current = dir;

      if (dir > 0 && !mobileCompactRef.current && travelledRef.current >= 36) {
        applyCompactMobile(true);
      } else if (dir < 0 && mobileCompactRef.current && travelledRef.current >= 56) {
        applyCompactMobile(false);
      }
    };

    const handleScroll = () => {
      if (rafRef.current === null) {
        rafRef.current = window.requestAnimationFrame(evaluateScroll);
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, [isTransactional, isHome]);

  // Dedicated Clean V6 Header for Checkout, Order Confirmation & Tracking
  if (isTransactional) {
    return (
      <header
        className={`w-full [background:var(--sd-hero-gradient)] text-white sticky top-0 z-[var(--z-header)] transition-shadow duration-200 ${
          hasScrolled ? 'shadow-[0_8px_24px_rgba(25,20,70,0.22)]' : ''
        }`}
      >
        <div className="max-w-[var(--container-max)] mx-auto w-[91%] min-[801px]:w-full px-0 min-[801px]:px-6 h-[64px] flex items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2 no-underline shrink-0"
            aria-label={`${SITE_BRAND.name} — الرئيسية`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/logo/v6-logo-dark.png"
              alt={SITE_BRAND.name}
              width={116}
              height={37}
              className="h-[30px] min-[801px]:h-[36px] w-auto object-contain shrink-0"
            />
          </Link>

          <div className="flex items-center gap-2 sm:gap-3">
            {isCheckout && (
              <Link
                href="/cart"
                className="inline-flex items-center gap-1.5 min-h-[38px] px-4 rounded-full bg-white/15 hover:bg-white/25 border border-white/20 text-white text-xs font-bold transition-colors no-underline"
              >
                <IconChevronRight size={15} aria-hidden="true" />
                <span>العودة للسلة</span>
              </Link>
            )}

            {isOrderSuccess && (
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 min-h-[38px] px-4 rounded-full bg-white/15 hover:bg-white/25 border border-white/20 text-white text-xs font-bold transition-colors no-underline"
              >
                <IconChevronRight size={15} aria-hidden="true" />
                <span>الرئيسية</span>
              </Link>
            )}

            {isTracking && (
              <Link
                href="/orders"
                className="inline-flex items-center gap-1.5 min-h-[38px] px-4 rounded-full bg-white/15 hover:bg-white/25 border border-white/20 text-white text-xs font-bold transition-colors no-underline"
              >
                <IconChevronRight size={15} aria-hidden="true" />
                <span>طلباتي</span>
              </Link>
            )}
          </div>
        </div>
      </header>
    );
  }

  const isSeller = isAuthenticated && (user?.role === 'seller' || (user?.role as string) === 'merchant');
  const formattedBalance = `${Number(displayWalletBalance || 0).toLocaleString('en-US', {
    maximumFractionDigits: 2,
  })} ₪`;

  // V6 Integrated Hero Top Bar on Homepage (`/`)
  if (isHome) {
    return (
      <header
        ref={headerRef}
        className={`w-full text-white sticky top-0 z-[var(--z-header)] transition-all duration-200 ${
          hasScrolled
            ? '[background:var(--sd-hero-gradient)] shadow-[0_8px_24px_rgba(25,20,70,0.22)]'
            : 'bg-transparent'
        }`}
      >
        <div className="w-[91%] max-w-[var(--container-max)] mx-auto h-[69px] flex items-center justify-start gap-2 min-[801px]:gap-[18px]">
          {/* Brand Logo */}
          <Link
            href="/"
            className="shrink-0 no-underline flex items-center"
            aria-label={`${SITE_BRAND.name} — الرئيسية`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/logo/v6-logo-dark.png"
              alt={SITE_BRAND.name}
              width={120}
              height={37}
              className="h-[24px] min-[366px]:h-[30px] min-[801px]:h-[37px] w-auto object-contain shrink-0"
            />
          </Link>

          {/* Delivery Location (authenticated users only, preserving exact logic) */}
          {isAuthenticated ? (
            <button
              type="button"
              onClick={() => openAddressModal(selectedAddress ? 'list' : 'add')}
              className="flex items-center gap-1.5 min-[801px]:gap-2 border-0 border-s border-white/25 ps-2 min-[366px]:ps-3 min-[801px]:ps-5 me-auto min-[801px]:me-0 ms-1 bg-transparent text-right leading-[1.55] cursor-pointer hover:opacity-85 transition-opacity min-w-0"
              title={
                selectedAddress
                  ? `${selectedAddress.governorateName} — ${selectedAddress.city}`
                  : 'حدد عنوان التوصيل'
              }
            >
              <span className="min-w-0">
                <small className="block text-[9px] min-[801px]:text-[10px] text-[#E1DBFF] font-normal">
                  {SITE_BRAND.deliveryBadgeLabel}
                </small>
                <strong className="block text-[10.5px] min-[366px]:text-[11px] min-[801px]:text-[13px] font-medium text-white whitespace-nowrap truncate max-w-[110px] sm:max-w-[170px]">
                  {selectedAddress ? selectedAddress.governorateName : 'حدد عنوان'}
                </strong>
              </span>
              <IconChevronDown size={13} className="text-white/90 shrink-0" aria-hidden="true" />
            </button>
          ) : (
            <div className="me-auto min-[801px]:hidden" aria-hidden="true" />
          )}

          {/* Desktop Center Navigation Links */}
          <nav
            aria-label="روابط السوق"
            className="hidden min-[801px]:flex items-center gap-4 lg:gap-5 mx-auto text-[12px] font-medium text-white/95"
          >
            {DESKTOP_NAV_ITEMS.filter(
              (item) => item.href !== '/' && (!item.requiresAuth || isAuthenticated || offline)
            ).map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="text-white/90 hover:text-[#FFDF86] transition-colors no-underline whitespace-nowrap py-1"
              >
                {item.label}
              </Link>
            ))}
          </nav>

          {/* Right/End Action Cluster */}
          <div className="flex items-center gap-1.5 min-[801px]:gap-2.5 shrink-0 ms-auto min-[801px]:ms-0">
            <InstallButton header />
            {/* Desktop Wishlist */}
            <Link
              href="/wishlist"
              className="relative hidden min-[801px]:grid place-items-center w-[34px] h-[34px] rounded-full text-white/90 hover:text-white hover:bg-white/15 transition-colors"
              aria-label={totalWished > 0 ? `المفضلة (${totalWished})` : 'المفضلة'}
              title="المفضلة"
            >
              <IconHeart size={19} aria-hidden="true" />
              {totalWished > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute -top-0.5 -left-0.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#FFCB52] text-[#201854] text-[10px] font-extrabold grid place-items-center tabular-nums"
                >
                  {totalWished > 99 ? '99+' : totalWished}
                </span>
              )}
            </Link>

            {/* Seller Quick Access on Mobile (<801px) */}
            {isSeller && (
              <Link
                href="/merchant/dashboard"
                className="min-[801px]:hidden grid place-items-center w-[34px] h-[34px] rounded-full bg-white/15 text-white hover:bg-white/25 transition-colors"
                aria-label="لوحة تحكم التاجر"
                title="لوحة التاجر"
              >
                <IconStore size={17} aria-hidden="true" />
              </Link>
            )}

            {/* Desktop Account / Merchant Portal */}
            {isSeller ? (
              <Link
                href="/merchant/dashboard"
                className="hidden min-[801px]:inline-flex items-center gap-1.5 h-[36px] px-3.5 rounded-[14px] bg-white text-[#3825B9] hover:bg-[#EFEFFD] text-[11.5px] font-bold transition-colors no-underline"
                title="لوحة تحكم التاجر"
              >
                <IconStore size={14} aria-hidden="true" />
                <span>لوحة التاجر</span>
              </Link>
            ) : (
              <Link
                href={offline || isAuthenticated ? '/account' : '/auth/login?redirect=/account'}
                className="hidden min-[801px]:grid place-items-center w-[34px] h-[34px] rounded-full text-white/90 hover:text-white hover:bg-white/15 transition-colors"
                aria-label={offline ? 'حسابي' : isAuthenticated ? `حسابي (${user?.name?.split(' ')[0] || ''})` : 'تسجيل الدخول وحسابي'}
                title={isAuthenticated ? 'حسابي' : 'دخول / حسابي'}
              >
                <IconUser size={19} aria-hidden="true" />
              </Link>
            )}

            {/* V6 Glass Wallet Pill */}
            <Link
              href={offline || isAuthenticated ? '/account/wallet' : '/auth/login?redirect=/account/wallet'}
              className="flex items-center gap-1.5 h-[37px] px-2.5 min-[366px]:px-3 rounded-[14px] bg-white/14 hover:bg-white/22 text-white text-[11px] min-[366px]:text-[12px] font-semibold transition-colors no-underline"
              title={isAuthenticated ? `محفظة ${SITE_BRAND.name}: ${formattedBalance}` : `محفظة ${SITE_BRAND.name}`}
              aria-label={offline ? 'المحفظة' : isAuthenticated ? `المحفظة، الرصيد ${formattedBalance}` : 'شحن المحفظة'}
            >
              <IconWallet size={17} className="shrink-0 text-[#FFDC7A]" aria-hidden="true" />
              <bdi className="tabular-nums whitespace-nowrap">
                {isAuthenticated ? formattedBalance : 'المحفظة'}
              </bdi>
            </Link>

            {/* Cart Button with V6 Gold Badge */}
            <Link
              href="/cart"
              onClick={(e) => {
                if (
                  !e.metaKey &&
                  !e.ctrlKey &&
                  !e.shiftKey &&
                  !e.altKey
                ) {
                  e.preventDefault();
                  openQuickCart();
                }
              }}
              className="relative grid place-items-center w-[34px] h-[34px] rounded-full text-white hover:bg-white/15 transition-colors"
              aria-label="سلة المشتريات"
              title="سلة المشتريات"
            >
              <IconShoppingCart size={22} aria-hidden="true" />
              {totalItems > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute -top-1 -left-1 grid place-items-center min-w-[18px] h-[18px] px-1 rounded-full bg-[#FFCB52] text-[#201854] text-[10.5px] leading-none font-extrabold tabular-nums"
                >
                  {totalItems > 99 ? '99+' : totalItems}
                </span>
              )}
            </Link>
          </div>
        </div>
      </header>
    );
  }

  // Subpage Storefront Header (Purple V6 Bar + Embedded Search + Nav)
  return (
    <header
      ref={headerRef}
      className={`w-full [background:linear-gradient(121deg,#23166C_0%,#4F36DC_55%,#302087_100%)] text-white sticky top-0 z-[var(--z-header)] transition-shadow duration-200 ${
        hasScrolled ? 'shadow-[0_8px_24px_rgba(25,20,70,0.22)]' : 'shadow-[0_2px_10px_rgba(25,20,70,0.10)]'
      }`}
    >
      <div className="w-[91%] max-w-[var(--container-max)] mx-auto">
        <div
          className={`grid items-center ${
            isMobileCompact
              ? 'grid-cols-[minmax(0,1fr)_auto] gap-2 min-h-[56px] py-1.5'
              : 'grid-cols-[minmax(0,1fr)_auto] min-[550px]:grid-cols-[auto_1fr_auto] gap-x-3 gap-y-2.5 min-[550px]:gap-5 py-2.5 min-[801px]:py-3'
          }`}
        >
          {/* Brand Logo & Delivery Context */}
          <div
            className={`items-center gap-2 min-[801px]:gap-3.5 min-w-0 ${
              isMobileCompact ? 'hidden min-[550px]:flex' : 'flex'
            } min-[550px]:col-start-1 min-[550px]:row-start-1`}
          >
            <Link
              href="/"
              className="shrink-0 no-underline flex items-center"
              aria-label={`${SITE_BRAND.name} — الرئيسية`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/logo/v6-logo-dark.png"
                alt={SITE_BRAND.name}
                width={116}
                height={37}
                className="h-[26px] min-[400px]:h-[30px] min-[801px]:h-[35px] w-auto object-contain shrink-0"
              />
            </Link>

            {isAuthenticated && (
              <button
                type="button"
                onClick={() => openAddressModal(selectedAddress ? 'list' : 'add')}
                className="flex items-center gap-1.5 border-0 border-s border-white/25 ps-2.5 min-[801px]:ps-3.5 bg-transparent text-right leading-tight cursor-pointer hover:opacity-85 transition-opacity"
                title={
                  selectedAddress
                    ? `${selectedAddress.governorateName} — ${selectedAddress.city}`
                    : 'حدد عنوان التوصيل'
                }
              >
                <IconMapPin size={14} className="text-[#FFDC7A] shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <small className="block text-[9.5px] min-[801px]:text-[10.5px] text-[#E1DBFF] font-normal">
                    {SITE_BRAND.deliveryBadgeLabel}
                  </small>
                  <strong className="block text-[11px] min-[801px]:text-[12.5px] font-semibold text-white whitespace-nowrap truncate max-w-[120px] sm:max-w-[160px]">
                    {selectedAddress ? selectedAddress.governorateName : 'حدد عنوان'}
                  </strong>
                </div>
              </button>
            )}
          </div>

          {/* Search Form synced with URL query */}
          <Suspense
            fallback={
              <HeaderSearchInput
                initialValue=""
                isMobileCompact={isMobileCompact}
                onSearch={(q) => router.push(q ? `/explore?q=${encodeURIComponent(q)}` : '/explore')}
              />
            }
          >
            <HeaderSearchSync isMobileCompact={isMobileCompact} />
          </Suspense>

          {/* Action Cluster */}
          <div className="col-start-2 min-[550px]:col-start-3 row-start-1 justify-self-end flex items-center gap-1.5 min-[801px]:gap-2 shrink-0">
            <InstallButton header />
            {/* Wallet Pill */}
            <Link
              href={offline || isAuthenticated ? '/account/wallet' : '/auth/login?redirect=/account/wallet'}
              className={`items-center gap-1.5 h-[37px] px-2.5 min-[801px]:px-3 rounded-[14px] bg-white/14 hover:bg-white/22 text-white text-[11.5px] min-[801px]:text-[12.5px] font-semibold transition-colors no-underline ${
                isMobileCompact ? 'hidden min-[550px]:flex' : 'flex'
              }`}
              title={isAuthenticated ? `محفظة ${SITE_BRAND.name}: ${formattedBalance}` : `محفظة ${SITE_BRAND.name}`}
              aria-label={offline ? 'المحفظة' : isAuthenticated ? `المحفظة، الرصيد ${formattedBalance}` : 'شحن المحفظة'}
            >
              <IconWallet size={17} className="shrink-0 text-[#FFDC7A]" aria-hidden="true" />
              <bdi className="leading-none tabular-nums">
                {isAuthenticated ? formattedBalance : 'المحفظة'}
              </bdi>
            </Link>

            {isSeller && !isMobileCompact && (
              <Link
                href="/merchant/dashboard"
                className="min-[801px]:hidden grid place-items-center w-[36px] h-[36px] rounded-full bg-white/15 text-white hover:bg-white/25 transition-colors"
                aria-label="لوحة تحكم التاجر"
                title="لوحة التاجر"
              >
                <IconStore size={17} aria-hidden="true" />
              </Link>
            )}

            {/* Desktop Favorites */}
            <Link
              href="/wishlist"
              className={`relative hidden min-[801px]:grid place-items-center w-[36px] h-[36px] rounded-full transition-colors ${
                pathname === '/wishlist'
                  ? 'bg-white text-[#3825B9]'
                  : 'text-white/90 hover:text-white hover:bg-white/15'
              }`}
              aria-label={totalWished > 0 ? `المفضلة (${totalWished})` : 'المفضلة'}
              title="المفضلة"
            >
              <IconHeart size={19} filled={pathname === '/wishlist'} aria-hidden="true" />
              {totalWished > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute -top-0.5 -left-0.5 grid place-items-center min-w-[17px] h-[17px] px-1 rounded-full bg-[#FFCB52] text-[#201854] text-[10px] leading-none font-extrabold tabular-nums"
                >
                  {totalWished > 99 ? '99+' : totalWished}
                </span>
              )}
            </Link>

            {/* Cart Button */}
            <Link
              href="/cart"
              onClick={(e) => {
                if (
                  pathname !== '/cart' &&
                  pathname !== '/checkout' &&
                  !e.metaKey &&
                  !e.ctrlKey &&
                  !e.shiftKey &&
                  !e.altKey
                ) {
                  e.preventDefault();
                  openQuickCart();
                }
              }}
              className={`relative grid place-items-center w-[38px] h-[38px] rounded-full transition-colors ${
                pathname === '/cart'
                  ? 'bg-white text-[#3825B9]'
                  : 'text-white hover:bg-white/15'
              }`}
              aria-label="سلة المشتريات"
              title="سلة المشتريات"
            >
              <IconShoppingCart size={21} aria-hidden="true" />
              {totalItems > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute -top-0.5 -left-0.5 grid place-items-center min-w-[18px] h-[18px] px-1 rounded-full bg-[#FFCB52] text-[#201854] text-[10px] leading-none font-extrabold tabular-nums"
                >
                  {totalItems > 99 ? '99+' : totalItems}
                </span>
              )}
            </Link>

            {/* Desktop Account / Merchant Portal */}
            {isSeller ? (
              <Link
                href="/merchant/dashboard"
                className="hidden min-[801px]:inline-flex items-center justify-center gap-1.5 h-[36px] px-3.5 rounded-[14px] bg-white hover:bg-[#EFEFFD] text-[#3825B9] text-[11.5px] font-bold transition-colors no-underline"
                title="لوحة تحكم التاجر"
              >
                <IconStore size={14} aria-hidden="true" />
                <span>لوحة التاجر</span>
              </Link>
            ) : (
              <Link
                href={offline || isAuthenticated ? '/account' : '/auth/login?redirect=/account'}
                className={`hidden min-[801px]:grid place-items-center w-[36px] h-[36px] rounded-full transition-colors ${
                  pathname?.startsWith('/account')
                    ? 'bg-white text-[#3825B9]'
                    : 'text-white/90 hover:text-white hover:bg-white/15'
                }`}
                aria-label={offline ? 'حسابي' : isAuthenticated ? `حسابي (${user?.name?.split(' ')[0] || ''})` : 'تسجيل الدخول وحسابي'}
                title={isAuthenticated ? 'حسابي' : 'دخول / حسابي'}
              >
                <IconUser size={19} aria-hidden="true" />
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Desktop Sub-Navigation Strip */}
      <nav
        aria-label="روابط السوق"
        aria-hidden={isDesktopCompact || undefined}
        className={`hidden min-[801px]:block w-full bg-white/[0.06] border-t border-white/12 text-xs transition-all duration-200 overflow-hidden ${
          isDesktopCompact
            ? 'max-h-0 opacity-0 border-t-transparent pointer-events-none'
            : 'max-h-11 opacity-100'
        }`}
      >
        <div className="w-[91%] max-w-[var(--container-max)] mx-auto py-2 flex items-center gap-6">
          {DESKTOP_NAV_ITEMS.filter((item) => !item.requiresAuth || isAuthenticated || offline).map((item) => {
            const isActive = item.matchExact ? pathname === item.href : false;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`relative py-1 transition-colors duration-200 no-underline ${
                  isActive
                    ? 'text-[#FFDF86] font-bold'
                    : 'text-white/85 hover:text-white font-medium'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </header>
  );
}

'use client';

import React, { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCart } from '@/context/CartContext';
import { useDeliveryAddress } from '@/context/DeliveryAddressContext';
import { useWishlist } from '@/context/WishlistContext';
import { useAuth } from '@/context/AuthContext';
import { useUserWalletQuery } from '@/features/wallet/hooks/useUserWallet';
import { DESKTOP_NAV_ITEMS, SITE_BRAND, isTransactionalPath } from '@/config/siteConfig';
import {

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

function HeaderSearchInput({
  initialValue,
  isMobileCompact,
  onSearch,
}: {
  initialValue: string;
  isMobileCompact: boolean;
  onSearch: (query: string) => void;
}) {
  const [value, setValue] = useState(initialValue);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearch(value.trim());
  };

  const handleClear = () => {
    setValue('');
    inputRef.current?.focus();
  };

  return (
    <form
      onSubmit={handleSubmit}
      role="search"
      className={`group flex items-center gap-2 w-full min-w-0 bg-[var(--brand-surface)] text-[var(--brand-muted)] rounded-full border border-[var(--brand-primary-border)]/80 ps-3.5 pe-1.5 shadow-[var(--shadow-subtle)] focus-within:border-[var(--brand-primary)] focus-within:ring-4 focus-within:ring-[var(--brand-primary-soft)] focus-within:shadow-[0_6px_18px_rgba(3,116,158,0.14)] transition-all duration-200 ${
        isMobileCompact
          ? 'col-start-1 row-start-1 h-[42px]'
          : 'col-span-2 row-start-2 min-[550px]:col-span-1 min-[550px]:col-start-2 min-[550px]:row-start-1 min-[550px]:max-w-[660px] min-[550px]:justify-self-center h-[42px]'
      }`}
    >
      <button
        type="submit"
        aria-label="تنفيذ البحث"
        className="p-0 border-0 bg-transparent cursor-pointer flex items-center justify-center shrink-0 text-[var(--brand-muted)] group-focus-within:text-[var(--brand-primary)] transition-colors"
      >
        <IconSearch size={18} className="group-focus-within:scale-110 transition-transform duration-200" aria-hidden="true" />
      </button>
      <input
        ref={inputRef}
        type="search"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="ابحث عن منتج أو متجر..."
        aria-label="ابحث عن منتج أو متجر"
        className="w-full min-w-0 h-full bg-transparent border-0 text-[var(--brand-dark)] placeholder:text-[var(--brand-muted)] text-base min-[801px]:text-sm font-medium focus:outline-none focus-visible:outline-none [&::-webkit-search-cancel-button]:hidden"
      />
      {value.length > 0 && (
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={handleClear}
            aria-label="مسح البحث"
            title="مسح"
            className="min-w-[34px] min-h-[34px] rounded-full flex items-center justify-center text-[var(--brand-muted)] hover:text-[var(--brand-dark)] hover:bg-[var(--brand-surface-alt)] transition-colors cursor-pointer border-0 bg-transparent"
          >
            <IconX size={15} />
          </button>
          <button
            type="submit"
            className="min-h-[32px] px-3 rounded-full bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-xs font-extrabold border-0 cursor-pointer transition-all active:scale-95"
          >
            بحث
          </button>
        </div>
      )}
    </form>
  );
}

function HeaderSearchSync({ isMobileCompact }: { isMobileCompact: boolean }) {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const urlQuery = pathname === '/explore' ? searchParams.get('q') || '' : '';

  const handleSearch = (q: string) => {
    router.push(q ? `/explore?q=${encodeURIComponent(q)}` : '/explore');
  };

  return (
    <HeaderSearchInput
      key={pathname === '/explore' ? `explore:${urlQuery}` : pathname || 'root'}
      initialValue={urlQuery}
      isMobileCompact={isMobileCompact}
      onSearch={handleSearch}
    />
  );
}

export function Header() {
  const { totalItems, openQuickCart } = useCart();
  const { selectedAddress, openAddressModal } = useDeliveryAddress();
  const { totalWished } = useWishlist();
  const { user, isAuthenticated } = useAuth();
  const { data: walletData } = useUserWalletQuery({ enabled: Boolean(isAuthenticated) });
  const displayWalletBalance = walletData?.balance ?? user?.walletBalance ?? 0;
  const pathname = usePathname();
  const router = useRouter();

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

      if (isTransactional) return;
      const headerEl = headerRef.current;
      if (!headerEl) return;

      const maxY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      const clampedY = Math.min(maxY, rawY);
      const delta = clampedY - prevScrollYRef.current;
      prevScrollYRef.current = clampedY;

      // Ignore layout-shift scroll bounces right after toggling compact height
      if (now < lockUntilRef.current) {
        travelledRef.current = 0;
        return;
      }

      // Skip compaction entirely on short pages to avoid scroll-height feedback loop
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

      // Do not collapse below 140px; keeps clean hysteresis gap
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
  }, [isTransactional]);

  // Dedicated Clean Header for Checkout, Order Confirmation & Tracking
  if (isTransactional) {
    return (
      <header
        className={`w-full [background:var(--header-bg)] backdrop-blur-md text-[var(--brand-dark)] sticky top-0 z-[var(--z-header)] border-b border-[var(--brand-primary-border)]/60 transition-shadow duration-200 ${
          hasScrolled ? 'shadow-[var(--shadow-card)]' : ''
        }`}
      >
        <div className="w-full px-4 min-[801px]:px-8 lg:px-10 h-15 flex items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2 no-underline shrink-0"
            aria-label={`${SITE_BRAND.name} — الرئيسية`}
          >
            <img
              src="/images/logo/beside-light.png"
              alt={SITE_BRAND.name}
              width={108}
              height={44}
              className="h-7 min-[400px]:h-8 sm:h-9 w-auto object-contain shrink-0"
            />
          </Link>

          <div className="flex items-center gap-2 sm:gap-3">
            {isCheckout && (
              <>
                <Link
                  href="/cart"
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-full bg-[var(--brand-bg)] border border-[var(--brand-border)] text-[var(--brand-dark)] hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary-hover)] text-xs font-bold transition-colors no-underline"
                >
                  <IconChevronRight size={15} aria-hidden="true" />
                  <span>العودة للسلة</span>
                </Link>
              </>
            )}

            {isOrderSuccess && (
              <>
                <Link
                  href="/"
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-full bg-[var(--brand-bg)] border border-[var(--brand-border)] text-[var(--brand-dark)] hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary-hover)] text-xs font-bold transition-colors no-underline"
                >
                  <IconChevronRight size={15} aria-hidden="true" />
                  <span>الرئيسية</span>
                </Link>
              </>
            )}

            {isTracking && (
              <>
                <Link
                  href="/orders"
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-full bg-[var(--brand-bg)] border border-[var(--brand-border)] text-[var(--brand-dark)] hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary-hover)] text-xs font-bold transition-colors no-underline"
                >
                  <IconChevronRight size={15} aria-hidden="true" />
                  <span>طلباتي</span>
                </Link>
              </>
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

  return (
    <header
      ref={headerRef}
      className={`w-full [background:var(--header-bg)] backdrop-blur-md text-[var(--brand-dark)] sticky top-0 z-[var(--z-header)] border-b border-[var(--brand-primary-border)]/60 transition-shadow duration-200 ${
        hasScrolled ? 'shadow-[var(--shadow-card)]' : ''
      }`}
    >

      <div className="w-full px-3.5 min-[375px]:px-4 min-[801px]:px-8 lg:px-10">
        {/* Main Header Row */}
        <div
          className={`grid items-center ${
            isMobileCompact
              ? 'grid-cols-[minmax(0,1fr)_auto] gap-2 min-h-[56px] py-1.5'
              : 'grid-cols-[minmax(0,1fr)_auto] min-[550px]:grid-cols-[auto_1fr_auto] gap-x-3 gap-y-2.5 min-[550px]:gap-5 min-[801px]:gap-6 py-2.5 min-[801px]:py-3'
          }`}
        >
          {/* Brand Logo & Delivery Context */}
          <div
            className={`items-center gap-2 min-[801px]:gap-3.5 min-w-0 text-[var(--brand-dark)] ${
              isMobileCompact ? 'hidden min-[550px]:flex' : 'flex'
            } min-[550px]:col-start-1 min-[550px]:row-start-1`}
          >
            <Link
              href="/"
              className="shrink-0 no-underline"
              aria-label={`${SITE_BRAND.name} — الرئيسية`}
            >
              <img
                src="/images/logo/beside-light.png"
                alt={SITE_BRAND.name}
                width={120}
                height={48}
                className="h-7 min-[400px]:h-8 min-[801px]:h-10 w-auto object-contain shrink-0"
              />
            </Link>

            {isAuthenticated && (
              <button
                type="button"
                onClick={() => openAddressModal(selectedAddress ? 'list' : 'add')}
                className="flex items-center gap-1.5 border-0 border-s border-[var(--brand-border)] ps-2.5 min-[801px]:ps-3.5 bg-transparent text-right leading-tight cursor-pointer hover:opacity-80 transition-opacity"
                title={
                  selectedAddress
                    ? `${selectedAddress.governorateName} — ${selectedAddress.city}`
                    : 'حدد عنوان التوصيل'
                }
              >
                <IconMapPin size={14} className="text-[var(--brand-primary)] shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <small className="block text-[10px] min-[801px]:text-[11px] text-[var(--brand-muted)] font-medium">
                    {SITE_BRAND.deliveryBadgeLabel}
                  </small>
                  <strong
                    className={`block text-[11.5px] min-[801px]:text-[13px] font-bold whitespace-nowrap truncate max-w-[130px] sm:max-w-[180px] ${
                      selectedAddress ? 'text-[var(--brand-dark)]' : 'text-amber-700'
                    }`}
                  >
                    {selectedAddress ? selectedAddress.governorateName : 'حدد عنوان'}
                  </strong>
                </div>
              </button>
            )}
          </div>

          {/* Calm Pill Search Form synced with URL query */}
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

          {/* Clean Action Cluster */}
          <div className="col-start-2 min-[550px]:col-start-3 row-start-1 justify-self-end flex items-center gap-1.5 min-[801px]:gap-2 shrink-0">
            {/* Wallet Pill */}
            <Link
              href={isAuthenticated ? '/account/wallet' : '/auth/login?redirect=/account/wallet'}
              className={`items-center gap-1.5 min-h-[40px] min-[801px]:min-h-[42px] px-3 rounded-full bg-[var(--brand-surface)] hover:bg-[var(--brand-primary-soft)] border border-[var(--brand-primary-border)] shadow-[var(--shadow-subtle)] hover:shadow-[var(--shadow-card)] hover:-translate-y-0.5 active:scale-95 text-[var(--brand-primary-hover)] transition-all duration-200 no-underline ${
                isMobileCompact ? 'hidden min-[550px]:flex' : 'flex'
              }`}
              title={isAuthenticated ? `محفظة ${SITE_BRAND.name}: ${formattedBalance}` : `محفظة ${SITE_BRAND.name}`}
              aria-label={isAuthenticated ? `المحفظة، الرصيد ${formattedBalance}` : 'شحن المحفظة'}
            >
              <IconWallet size={17} className="shrink-0 text-[var(--brand-primary)]" aria-hidden="true" />
              <bdi className="text-xs min-[801px]:text-[13px] leading-none font-extrabold text-[var(--brand-primary-hover)] tabular-nums">
                {isAuthenticated ? formattedBalance : 'المحفظة'}
              </bdi>
            </Link>

            {/* Seller Quick Access on Mobile (<801px) */}
            {isSeller && !isMobileCompact && (
              <Link
                href="/merchant/dashboard"
                className="min-[801px]:hidden grid place-items-center w-[42px] h-[42px] rounded-full bg-[var(--brand-primary-soft)] text-[var(--brand-primary-hover)] hover:bg-[var(--brand-primary-hover-soft)] transition-colors"
                aria-label="لوحة تحكم التاجر"
                title="لوحة التاجر"
              >
                <IconStore size={19} aria-hidden="true" />
              </Link>
            )}

            {/* Desktop Favorites (Borderless Airy Ghost Button + Count Badge) */}
            <Link
              href="/wishlist"
              className={`relative hidden min-[801px]:grid place-items-center w-[42px] h-[42px] rounded-full transition-all duration-200 hover:scale-105 active:scale-95 ${
                pathname === '/wishlist'
                  ? 'bg-[var(--brand-primary-soft)] text-[var(--brand-primary-hover)]'
                  : 'text-[var(--brand-dark)] hover:bg-[var(--brand-surface)]'
              }`}
              aria-label={totalWished > 0 ? `المفضلة (${totalWished})` : 'المفضلة'}
              title="المفضلة"
            >
              <IconHeart size={20} filled={pathname === '/wishlist'} aria-hidden="true" />
              {totalWished > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute top-0.5 start-0.5 grid place-items-center min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--brand-rose)] text-white text-[10px] leading-none font-extrabold ring-2 ring-[var(--brand-surface)] tabular-nums"
                >
                  {totalWished > 99 ? '99+' : totalWished}
                </span>
              )}
            </Link>

            {/* Cart Button (Opens Quick Cart Drawer outside cart/checkout) */}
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
              className={`relative grid place-items-center w-[44px] h-[44px] min-[801px]:w-[42px] min-[801px]:h-[42px] rounded-full transition-all duration-200 hover:scale-105 active:scale-95 ${
                pathname === '/cart'
                  ? 'bg-[var(--brand-primary-soft)] text-[var(--brand-primary-hover)]'
                  : 'text-[var(--brand-dark)] hover:bg-[var(--brand-surface)]'
              }`}
              aria-label="سلة المشتريات"
              title="سلة المشتريات"
            >
              <IconShoppingCart size={21} aria-hidden="true" />
              {totalItems > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute top-0.5 start-0.5 grid place-items-center min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--brand-rose)] text-white text-[10px] leading-none font-extrabold ring-2 ring-[var(--brand-surface)] tabular-nums"
                >
                  {totalItems > 99 ? '99+' : totalItems}
                </span>
              )}
            </Link>

            {/* Desktop Account / Merchant Portal */}
            {isSeller ? (
              <Link
                href="/merchant/dashboard"
                className="hidden min-[801px]:inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 rounded-full bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-xs font-extrabold transition-colors no-underline shadow-[var(--shadow-subtle)]"
                title="لوحة تحكم التاجر"
              >
                <IconStore size={15} aria-hidden="true" />
                <span>لوحة التاجر</span>
              </Link>
            ) : (
              <Link
                href={isAuthenticated ? '/account' : '/auth/login?redirect=/account'}
                className={`hidden min-[801px]:grid place-items-center w-[42px] h-[42px] rounded-full transition-colors ${
                  pathname?.startsWith('/account')
                    ? 'bg-[var(--brand-primary-soft)] text-[var(--brand-primary-hover)]'
                    : 'text-[var(--brand-dark)] hover:bg-[var(--brand-surface-alt)]'
                }`}
                aria-label={isAuthenticated ? `حسابي (${user?.name?.split(' ')[0] || ''})` : 'تسجيل الدخول وحسابي'}
                title={isAuthenticated ? 'حسابي' : 'دخول / حسابي'}
              >
                <IconUser size={21} aria-hidden="true" />
              </Link>
            )}
          </div>
        </div>

      </div>

      {/* Calm Full-Width Desktop Navigation Strip aligned to --container-max */}
      <nav
        aria-label="روابط السوق"
        aria-hidden={isDesktopCompact || undefined}
        className={`hidden min-[801px]:block w-full [background:var(--header-subnav-bg)] border-t border-[var(--brand-primary-border)]/45 text-xs transition-all duration-200 overflow-hidden ${
          isDesktopCompact
            ? 'max-h-0 opacity-0 border-t-transparent pointer-events-none'
            : 'max-h-12 opacity-100'
        }`}
      >
        <div className="w-full px-8 lg:px-10 py-2 flex items-center justify-between gap-6">
          <div className="flex items-center gap-6">
            {DESKTOP_NAV_ITEMS.filter((item) => !item.requiresAuth || isAuthenticated).map((item) => {
              const isActive = item.matchExact ? pathname === item.href : false;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`group relative py-1 transition-colors duration-200 no-underline ${
                    isActive
                      ? 'text-[var(--brand-primary-hover)] font-extrabold'
                      : 'text-[var(--brand-muted)] hover:text-[var(--brand-dark)] font-bold'
                  }`}
                >
                  {item.label}
                  <span
                    aria-hidden="true"
                    className={`absolute bottom-0 inset-x-0 h-0.5 rounded-full bg-[var(--brand-primary)] origin-center transition-transform duration-200 ease-out ${
                      isActive ? 'scale-x-100' : 'scale-x-0 group-hover:scale-x-100 opacity-75'
                    }`}
                  />
                </Link>
              );
            })}
          </div>

         
        </div>
      </nav>
    </header>
  );
}

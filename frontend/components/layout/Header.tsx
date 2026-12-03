'use client';

import React, { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCart } from '@/context/CartContext';
import { useAuth } from '@/context/AuthContext';
import { useUserWalletQuery } from '@/features/wallet/hooks/useUserWallet';
import { DESKTOP_NAV_ITEMS, SITE_BRAND, isTransactionalPath } from '@/config/siteConfig';
import {
  IconCheck,
  IconChevronRight,
  IconHeart,
  IconSearch,
  IconShieldCheck,
  IconShoppingCart,
  IconStore,
  IconUser,
  IconWallet,
  IconX,
  IconZap,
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
      className={`flex items-center gap-2 w-full min-w-0 bg-[var(--brand-surface)] text-[var(--brand-muted)] rounded-[var(--radius-field)] ps-3 pe-1.5 focus-within:outline-3 focus-within:outline-[var(--palette-border)] focus-within:outline-offset-2 ${
        isMobileCompact
          ? 'col-start-1 row-start-1 h-[44px]'
          : 'col-span-2 row-start-2 min-[550px]:col-span-1 min-[550px]:col-start-2 min-[550px]:row-start-1 min-[550px]:max-w-[440px] min-[550px]:justify-self-center h-[42px]'
      }`}
    >
      <IconSearch size={19} className="shrink-0 text-[var(--brand-muted)]" aria-hidden="true" />
      <input
        ref={inputRef}
        type="search"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="ابحث عن منتج أو متجر..."
        aria-label="ابحث عن منتج أو متجر"
        className="w-full min-w-0 h-full bg-transparent border-0 text-[var(--brand-dark)] placeholder:text-[var(--brand-muted)] text-base min-[801px]:text-sm font-medium focus:outline-none [&::-webkit-search-cancel-button]:hidden"
      />
      {value.length > 0 && (
        <button
          type="button"
          onClick={handleClear}
          aria-label="مسح البحث"
          title="مسح"
          className="min-w-[36px] min-h-[36px] rounded-full flex items-center justify-center text-[var(--brand-muted)] hover:text-[var(--brand-dark)] hover:bg-[var(--brand-surface-alt)] transition-colors cursor-pointer shrink-0 border-0 bg-transparent"
        >
          <IconX size={15} />
        </button>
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
  const { totalItems } = useCart();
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

  const headerRef = useRef<HTMLElement | null>(null);
  const prevScrollYRef = useRef(0);
  const travelledRef = useRef(0);
  const lastDirRef = useRef(0);

  // Scroll compaction tuned for both mobile single-hand use and desktop sub-nav folding
  useEffect(() => {
    if (isTransactional) return;

    const handleScroll = () => {
      const headerEl = headerRef.current;
      if (!headerEl) return;

      const isMobile = window.matchMedia('(max-width: 800px)').matches;
      const isTwoRowMobile = window.matchMedia('(max-width: 549px)').matches;
      const maxY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      const nextY = Math.min(maxY, Math.max(0, window.scrollY));
      const delta = nextY - prevScrollYRef.current;
      prevScrollYRef.current = nextY;

      if (!isMobile) {
        setIsMobileCompact(false);
        if (nextY < 64) {
          setIsDesktopCompact(false);
        } else if (nextY > headerEl.offsetHeight + 24) {
          const active = document.activeElement;
          const navEl = headerEl.querySelector('nav');
          if (!navEl || !navEl.contains(active)) {
            setIsDesktopCompact(true);
          }
        }
        return;
      }

      setIsDesktopCompact(false);
      if (!isTwoRowMobile || nextY < headerEl.offsetHeight + 24) {
        setIsMobileCompact(false);
        travelledRef.current = 0;
        lastDirRef.current = 0;
        return;
      }

      const active = document.activeElement;
      if (headerEl.contains(active) && active?.matches('input, :focus-visible')) {
        travelledRef.current = 0;
        lastDirRef.current = 0;
        return;
      }

      if (!delta) return;
      const dir = Math.sign(delta);
      travelledRef.current =
        dir === lastDirRef.current ? travelledRef.current + Math.abs(delta) : Math.abs(delta);
      lastDirRef.current = dir;

      if (travelledRef.current >= (dir > 0 ? 48 : 14)) {
        setIsMobileCompact(dir > 0);
        travelledRef.current = 0;
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [isTransactional]);

  // Dedicated Distraction-Free Header for Checkout & Order Confirmation & Tracking
  if (isTransactional) {
    return (
      <header className="w-full bg-[var(--brand-primary)] text-white sticky top-0 z-[var(--z-header)] shadow-xs">
        <div className="max-w-[1180px] mx-auto px-4 min-[801px]:px-7 h-16 flex items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2 no-underline shrink-0"
            aria-label={`${SITE_BRAND.name} — الرئيسية`}
          >
            <picture className="block shrink-0">
              <source media="(max-width: 425px)" srcSet="/images/logo/mark-dark.png" />
              <img
                src="/images/logo/beside-dark.png"
                alt={SITE_BRAND.name}
                width={108}
                height={44}
                className="h-9 sm:h-10 w-auto object-contain"
              />
            </picture>
          </Link>

          <div className="flex items-center gap-2 sm:gap-3">
            {isCheckout && (
              <>
                <div className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 border border-white/25 text-white text-xs font-bold">
                  <IconShieldCheck size={14} aria-hidden="true" />
                  <span>دفع آمن ومعاينة مكفولة</span>
                </div>
                <Link
                  href="/cart"
                  className="inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[40px] px-3.5 rounded-[var(--radius-field)] bg-white/15 border border-white/30 text-white hover:bg-white/25 text-xs font-bold transition-colors no-underline"
                >
                  <IconChevronRight size={15} aria-hidden="true" />
                  <span>العودة للسلة</span>
                </Link>
              </>
            )}

            {isOrderSuccess && (
              <>
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 border border-white/25 text-white text-xs font-bold">
                  <IconCheck size={14} aria-hidden="true" />
                  <span>طلب معتمد وموثق</span>
                </div>
                <Link
                  href="/"
                  className="inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[40px] px-3.5 rounded-[var(--radius-field)] bg-white/15 border border-white/30 text-white hover:bg-white/25 text-xs font-bold transition-colors no-underline"
                >
                  <IconChevronRight size={15} aria-hidden="true" />
                  <span>الرئيسية</span>
                </Link>
              </>
            )}

            {isTracking && (
              <>
                <div className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 border border-white/25 text-white text-xs font-bold">
                  <IconZap size={14} aria-hidden="true" />
                  <span>تتبع ميداني مباشر</span>
                </div>
                <Link
                  href="/orders"
                  className="inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[40px] px-3.5 rounded-[var(--radius-field)] bg-white/15 border border-white/30 text-white hover:bg-white/25 text-xs font-bold transition-colors no-underline"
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
      className="w-full bg-[var(--brand-primary)] text-white sticky top-0 z-[var(--z-header)] shadow-[0_1px_0_rgba(23,23,42,0.14)] transition-all duration-200"
    >
      <div className="max-w-[1180px] mx-auto px-3.5 min-[375px]:px-4 min-[801px]:px-7">
        {/* Main Header Row */}
        <div
          className={`grid items-center transition-all duration-200 ${
            isMobileCompact
              ? 'grid-cols-[minmax(0,1fr)_auto] gap-2 min-h-[56px] py-1.5'
              : 'grid-cols-[minmax(0,1fr)_auto] min-[550px]:grid-cols-[auto_minmax(160px,1fr)_auto] gap-x-2 gap-y-2.5 min-[550px]:gap-4 py-2.5 min-[801px]:py-4'
          }`}
        >
          {/* Brand Logo & Delivery Context */}
          <Link
            href="/"
            className={`items-center gap-2 min-[801px]:gap-4 min-w-0 no-underline text-white ${
              isMobileCompact ? 'hidden min-[550px]:flex' : 'flex'
            } min-[550px]:col-start-1 min-[550px]:row-start-1`}
            aria-label={`${SITE_BRAND.name} — الرئيسية`}
          >
            <picture className="block shrink-0">
              <source media="(max-width: 425px)" srcSet="/images/logo/mark-dark.png" />
              <img
                src="/images/logo/beside-dark.png"
                alt={SITE_BRAND.name}
                width={132}
                height={64}
                className="w-[82px] min-[375px]:w-[96px] h-[38px] min-[375px]:h-[42px] min-[801px]:w-[128px] min-[801px]:h-[52px] object-contain"
              />
            </picture>
            <div className="hidden min-[426px]:block border-s border-[var(--palette-border)]/60 ps-2 min-[801px]:ps-4 leading-tight">
              <small className="block text-[10px] min-[801px]:text-[11px] text-[var(--palette-on-primary)]">
                {SITE_BRAND.deliveryBadgeLabel}
              </small>
              <strong className="block text-[12px] min-[801px]:text-[14px] font-bold text-white whitespace-nowrap">
                {SITE_BRAND.defaultRegionLabel}
              </strong>
            </div>
          </Link>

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

          {/* Header Action Buttons */}
          <div className="col-start-2 min-[550px]:col-start-3 row-start-1 justify-self-end flex items-center gap-1.5 min-[801px]:gap-2 shrink-0">
            {/* Wallet Pill */}
            <Link
              href={isAuthenticated ? '/account/wallet' : '/auth/login?redirect=/account/wallet'}
              className={`items-center gap-1.5 min-[801px]:gap-2 min-h-[44px] px-2.5 min-[801px]:px-3 py-2 rounded-[var(--radius-field)] bg-[var(--brand-primary-soft)] hover:bg-[var(--brand-surface)] text-[var(--brand-primary-hover)] transition-colors no-underline ${
                isMobileCompact ? 'hidden min-[550px]:flex' : 'flex'
              }`}
              title={isAuthenticated ? `محفظة ${SITE_BRAND.name}: ${formattedBalance}` : `محفظة ${SITE_BRAND.name}`}
              aria-label={isAuthenticated ? `المحفظة، الرصيد ${formattedBalance}` : 'شحن المحفظة'}
            >
              <IconWallet size={20} className="shrink-0 min-[801px]:w-[22px] min-[801px]:h-[22px]" aria-hidden="true" />
              <bdi className="text-[12.5px] min-[801px]:text-[14px] leading-none font-extrabold text-[var(--sd-wallet-balance)] tabular-nums">
                {isAuthenticated ? formattedBalance : 'المحفظة'}
              </bdi>
            </Link>

            {/* Seller Quick Access on Mobile (<801px) */}
            {isSeller && !isMobileCompact && (
              <Link
                href="/merchant/dashboard"
                className="min-[801px]:hidden grid place-items-center w-[44px] h-[44px] rounded-[var(--radius-field)] bg-[var(--brand-surface)] text-[var(--brand-primary-hover)] hover:bg-[var(--brand-primary-soft)] transition-colors"
                aria-label="لوحة تحكم التاجر"
                title="لوحة التاجر"
              >
                <IconStore size={20} aria-hidden="true" />
              </Link>
            )}

            {/* Desktop Favorites */}
            <Link
              href="/wishlist"
              className={`hidden min-[801px]:grid place-items-center w-[44px] h-[44px] rounded-[var(--radius-field)] border border-white/35 bg-white/10 hover:bg-white/20 text-white transition-colors ${
                pathname === '/wishlist' ? 'bg-[var(--brand-primary-soft)]! text-[var(--brand-primary-hover)]! border-transparent!' : ''
              }`}
              aria-label="المفضلة"
              title="المفضلة"
            >
              <IconHeart size={20} filled={pathname === '/wishlist'} aria-hidden="true" />
            </Link>

            {/* Cart Button */}
            <Link
              href="/cart"
              className={`relative grid place-items-center w-[44px] h-[44px] rounded-[var(--radius-field)] border border-white/35 bg-white/10 hover:bg-white/20 text-white transition-colors ${
                pathname === '/cart' ? 'bg-[var(--brand-primary-soft)]! text-[var(--brand-primary-hover)]! border-transparent!' : ''
              }`}
              aria-label="سلة المشتريات"
              title="سلة المشتريات"
            >
              <IconShoppingCart size={22} aria-hidden="true" />
              {totalItems > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute -top-0.5 -start-0.5 grid place-items-center min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--brand-rose)] text-white text-[10px] leading-none font-extrabold ring-2 ring-[var(--brand-primary)] tabular-nums"
                >
                  {totalItems > 99 ? '99+' : totalItems}
                </span>
              )}
            </Link>

            {/* Desktop Account / Merchant Portal */}
            {isSeller ? (
              <Link
                href="/merchant/dashboard"
                className="hidden min-[801px]:inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 rounded-[var(--radius-field)] bg-[var(--brand-surface)] text-[var(--brand-primary-hover)] hover:bg-[var(--brand-primary-soft)] text-xs font-extrabold transition-colors no-underline"
                title="لوحة تحكم التاجر"
              >
                <IconStore size={15} aria-hidden="true" />
                <span>لوحة التاجر</span>
              </Link>
            ) : (
              <Link
                href={isAuthenticated ? '/account' : '/auth/login?redirect=/account'}
                className={`hidden min-[801px]:grid place-items-center w-[44px] h-[44px] rounded-[var(--radius-field)] border border-white/35 bg-white/10 hover:bg-white/20 text-white transition-colors ${
                  pathname?.startsWith('/account') ? 'bg-[var(--brand-primary-soft)]! text-[var(--brand-primary-hover)]! border-transparent!' : ''
                }`}
                aria-label={isAuthenticated ? `حسابي (${user?.name?.split(' ')[0] || ''})` : 'تسجيل الدخول وحسابي'}
                title={isAuthenticated ? 'حسابي' : 'دخول / حسابي'}
              >
                <IconUser size={22} aria-hidden="true" />
              </Link>
            )}
          </div>
        </div>

        {/* Desktop Sub-Navigation (Reads from Single Source of Truth) */}
        <nav
          aria-label="روابط السوق"
          aria-hidden={isDesktopCompact || undefined}
          className={`hidden min-[801px]:flex items-center gap-7 border-t border-white/15 text-xs text-white/95 transition-all duration-200 overflow-hidden ${
            isDesktopCompact
              ? 'max-h-0 py-0 opacity-0 border-t-transparent pointer-events-none'
              : 'max-h-12 py-2.5 opacity-100'
          }`}
        >
          {DESKTOP_NAV_ITEMS.filter((item) => !item.requiresAuth || isAuthenticated).map((item) => {
            const isActive = item.matchExact ? pathname === item.href : false;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`py-1 transition-colors hover:text-white no-underline ${
                  isActive ? 'font-extrabold underline underline-offset-[5px]' : 'font-medium'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}

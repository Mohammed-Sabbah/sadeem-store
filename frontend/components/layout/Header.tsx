'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useCart } from '@/context/CartContext';
import { useAuth } from '@/context/AuthContext';
import { useUserWalletQuery } from '@/features/wallet/hooks/useUserWallet';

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
  const isTransactional = isCheckout || isOrderSuccess || isTracking;

  const [searchQuery, setSearchQuery] = useState('');
  const [isDesktopCompact, setIsDesktopCompact] = useState(false);
  const [isMobileCompact, setIsMobileCompact] = useState(false);

  const headerRef = useRef<HTMLElement | null>(null);
  const prevScrollYRef = useRef(0);
  const travelledRef = useRef(0);
  const lastDirRef = useRef(0);

  // Scroll behavior matching Demo NAV-08 / NAV-09 / NAV-12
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
      travelledRef.current = dir === lastDirRef.current ? travelledRef.current + Math.abs(delta) : Math.abs(delta);
      lastDirRef.current = dir;

      if (travelledRef.current >= (dir > 0 ? 48 : 14)) {
        setIsMobileCompact(dir > 0);
        travelledRef.current = 0;
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [isTransactional]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (q) {
      router.push(`/explore?q=${encodeURIComponent(q)}`);
    } else {
      router.push('/explore');
    }
  };

  // Dedicated Distraction-Free Header for Checkout & Order Confirmation & Tracking
  if (isTransactional) {
    return (
      <header className="w-full bg-brand-primary text-white sticky top-0 z-40 shadow-xs">
        <div className="max-w-[1180px] mx-auto px-4 min-[801px]:px-7 h-16 flex items-center justify-between gap-3">
          <Link href="/" className="inline-flex items-center gap-2 no-underline shrink-0" aria-label="سَدِيم — الرئيسية">
            <picture className="block shrink-0">
              <source media="(max-width: 425px)" srcSet="/images/logo/mark-dark.png" />
              <img
                src="/images/logo/beside-dark.png"
                alt="سَدِيم"
                width={108}
                height={44}
                className="h-10 w-auto object-contain"
              />
            </picture>
          </Link>

          <div className="flex items-center gap-2.5 sm:gap-3">
            {isCheckout && (
              <>
                <div className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 border border-white/25 text-white text-xs font-bold">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                  </svg>
                  <span>دفع آمن ومعاينة مكفولة</span>
                </div>
                <Link
                  href="/cart"
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-1.5 rounded-[10px] bg-white/15 border border-white/30 text-white hover:bg-white/25 text-xs font-bold transition-colors no-underline"
                >
                  <span>→</span>
                  <span>العودة للسلة</span>
                </Link>
              </>
            )}

            {isOrderSuccess && (
              <>
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 border border-white/25 text-white text-xs font-bold">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                  <span>طلب معتمد وموثق</span>
                </div>
                <Link
                  href="/"
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-1.5 rounded-[10px] bg-white/15 border border-white/30 text-white hover:bg-white/25 text-xs font-bold transition-colors no-underline"
                >
                  <span>→</span>
                  <span>الرئيسية</span>
                </Link>
              </>
            )}

            {isTracking && (
              <>
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 border border-white/25 text-white text-xs font-bold">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                    <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
                  </svg>
                  <span>تتبع ميداني مباشر</span>
                </div>
                <Link
                  href="/orders"
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-1.5 rounded-[10px] bg-white/15 border border-white/30 text-white hover:bg-white/25 text-xs font-bold transition-colors no-underline"
                >
                  <span>→</span>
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
  const formattedBalance = `${Number(displayWalletBalance || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })} ₪`;

  return (
    <header
      ref={headerRef}
      className="w-full bg-brand-primary text-white sticky top-0 z-40 shadow-[0_1px_0_rgba(23,23,42,0.14)] transition-all duration-200"
    >
      <div className="max-w-[1180px] mx-auto px-4 min-[801px]:px-7">
        {/* Main Header Row */}
        <div
          className={`grid items-center transition-all duration-200 ${
            isMobileCompact
              ? 'grid-cols-[minmax(0,1fr)_auto] gap-2 min-h-[56px] py-1.5'
              : 'grid-cols-[minmax(0,1fr)_auto] min-[550px]:grid-cols-[auto_minmax(160px,1fr)_auto] gap-x-2 gap-y-3 min-[550px]:gap-4 py-3 min-[801px]:py-4'
          }`}
        >
          {/* Brand Logo & Delivery Context */}
          <Link
            href="/"
            className={`items-center gap-2 min-[801px]:gap-4 min-w-0 no-underline text-white ${
              isMobileCompact ? 'hidden min-[550px]:flex' : 'flex'
            } min-[550px]:col-start-1 min-[550px]:row-start-1`}
            aria-label="سَدِيم — الرئيسية"
          >
            <picture className="block shrink-0">
              <source media="(max-width: 425px)" srcSet="/images/logo/mark-dark.png" />
              <img
                src="/images/logo/beside-dark.png"
                alt="سَدِيم"
                width={132}
                height={64}
                className="w-[96px] h-[42px] min-[801px]:w-[128px] min-[801px]:h-[52px] object-contain"
              />
            </picture>
            <div className="hidden min-[426px]:block border-s border-[var(--palette-border)]/60 ps-2 min-[801px]:ps-4 leading-tight">
              <small className="block text-[10px] min-[801px]:text-[11px] text-[var(--palette-on-primary)]">
                التوصيل الموحد
              </small>
              <strong className="block text-[12px] min-[801px]:text-[14px] font-bold text-white whitespace-nowrap">
                المحافظة الوسطى
              </strong>
            </div>
          </Link>

          {/* Search Form */}
          <form
            onSubmit={handleSearchSubmit}
            role="search"
            className={`flex items-center gap-2.5 w-full min-w-0 bg-white text-brand-muted rounded-[10px] px-3.5 focus-within:outline-3 focus-within:outline-[var(--palette-border)] focus-within:outline-offset-2 ${
              isMobileCompact
                ? 'col-start-1 row-start-1 h-[44px]'
                : 'col-span-2 row-start-2 min-[550px]:col-span-1 min-[550px]:col-start-2 min-[550px]:row-start-1 min-[550px]:max-w-[420px] min-[550px]:justify-self-center h-[42px] max-[800px]:h-[40px]'
            }`}
          >
            <svg
              className="w-5 h-5 shrink-0 text-brand-muted"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="10.5" cy="10.5" r="6.5" />
              <path d="m16 16 4 4" />
            </svg>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث عن منتج أو متجر..."
              aria-label="ابحث عن منتج أو متجر"
              className="w-full min-w-0 h-full bg-transparent border-0 text-brand-dark placeholder:text-brand-muted text-base min-[801px]:text-sm font-medium focus:outline-none"
            />
          </form>

          {/* Header Action Buttons */}
          <div className="col-start-2 min-[550px]:col-start-3 row-start-1 justify-self-end flex items-center gap-1.5 min-[801px]:gap-2 shrink-0">
            {/* Wallet Pill */}
            <Link
              href={isAuthenticated ? '/account/wallet' : '/auth/login?redirect=/account/wallet'}
              className={`items-center gap-2 min-h-[44px] px-2.5 min-[801px]:px-3 py-2 rounded-[10px] bg-brand-primary-soft hover:bg-white text-brand-primary-hover transition-colors no-underline ${
                isMobileCompact ? 'hidden min-[550px]:flex' : 'flex'
              }`}
              title={isAuthenticated ? `محفظة سَدِيم: ${formattedBalance}` : 'محفظة سَدِيم'}
              aria-label={isAuthenticated ? `المحفظة، الرصيد ${formattedBalance}` : 'شحن المحفظة'}
            >
              <svg
                className="w-5 h-5 min-[801px]:w-[22px] min-[801px]:h-[22px] shrink-0"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <rect x="3" y="6" width="18" height="15" rx="2" />
                <path d="M3 8V5a2 2 0 0 1 2-2h13v3" />
                <path d="M21 11h-5a1 1 0 0 0-1 1v4a1 1 0 0 0 1 1h5M18 14h.01" />
              </svg>
              <bdi className="text-[13px] min-[801px]:text-[14px] leading-none font-extrabold text-[var(--sd-wallet-balance)]">
                {isAuthenticated ? formattedBalance : 'المحفظة'}
              </bdi>
            </Link>

            {/* Desktop Favorites */}
            <Link
              href="/wishlist"
              className={`hidden min-[801px]:grid place-items-center w-[44px] h-[44px] rounded-[10px] border border-white/35 bg-white/10 hover:bg-white/20 text-white transition-colors ${
                pathname === '/wishlist' ? 'bg-brand-primary-soft! text-brand-primary-hover! border-transparent!' : ''
              }`}
              aria-label="المفضلة"
              title="المفضلة"
            >
              <svg
                className="w-5 h-5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z" />
              </svg>
            </Link>

            {/* Cart Button */}
            <Link
              href="/cart"
              className={`relative grid place-items-center w-[44px] h-[44px] rounded-[10px] border border-white/35 bg-white/10 hover:bg-white/20 text-white transition-colors ${
                pathname === '/cart' ? 'bg-brand-primary-soft! text-brand-primary-hover! border-transparent!' : ''
              }`}
              aria-label="سلة المشتريات"
              title="سلة المشتريات"
            >
              <svg
                className="w-6 h-6"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M3 3h2l2.5 11.5A2 2 0 0 0 9.5 16H18a2 2 0 0 0 2-1.6L21 7H6" />
                <circle cx="10" cy="20" r="1" />
                <circle cx="18" cy="20" r="1" />
              </svg>
              {totalItems > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute -top-0.5 -start-0.5 grid place-items-center min-w-[18px] h-[18px] px-1 rounded-full bg-brand-rose text-white text-[10px] leading-none font-extrabold ring-2 ring-brand-primary"
                >
                  {totalItems > 99 ? '99+' : totalItems}
                </span>
              )}
            </Link>

            {/* Desktop Account / Merchant Portal */}
            {isSeller ? (
              <Link
                href="/merchant/dashboard"
                className="hidden min-[801px]:inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 rounded-[10px] bg-white text-brand-primary-hover hover:bg-brand-primary-soft text-xs font-extrabold transition-colors no-underline"
                title="لوحة تحكم التاجر"
              >
                <span>لوحة التاجر</span>
                <span aria-hidden="true">↗</span>
              </Link>
            ) : (
              <Link
                href={isAuthenticated ? '/account' : '/auth/login?redirect=/account'}
                className={`hidden min-[801px]:grid place-items-center w-[44px] h-[44px] rounded-[10px] border border-white/35 bg-white/10 hover:bg-white/20 text-white transition-colors ${
                  pathname?.startsWith('/account') ? 'bg-brand-primary-soft! text-brand-primary-hover! border-transparent!' : ''
                }`}
                aria-label={isAuthenticated ? `حسابي (${user?.name?.split(' ')[0] || ''})` : 'تسجيل الدخول وحسابي'}
                title={isAuthenticated ? 'حسابي' : 'دخول / حسابي'}
              >
                <svg
                  className="w-6 h-6"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="7" r="3.5" />
                  <path d="M5 21v-1a7 7 0 0 1 14 0v1" />
                </svg>
              </Link>
            )}
          </div>
        </div>

        {/* Desktop Sub-Navigation (Folds smoothly on scroll per NAV-09) */}
        <nav
          aria-label="روابط السوق"
          aria-hidden={isDesktopCompact || undefined}
          className={`hidden min-[801px]:flex items-center gap-7 border-t border-white/15 text-xs text-white/95 transition-all duration-200 overflow-hidden ${
            isDesktopCompact
              ? 'max-h-0 py-0 opacity-0 border-t-transparent pointer-events-none'
              : 'max-h-12 py-2.5 opacity-100'
          }`}
        >
          <Link
            href="/"
            className={`py-1 transition-colors hover:text-white no-underline ${
              pathname === '/' ? 'font-extrabold underline underline-offset-[5px]' : 'font-medium'
            }`}
          >
            الرئيسية
          </Link>
          <Link
            href="/explore"
            className={`py-1 transition-colors hover:text-white no-underline ${
              pathname === '/explore' ? 'font-extrabold underline underline-offset-[5px]' : 'font-medium'
            }`}
          >
            تسوّق المنتجات
          </Link>
          <Link
            href="/#stores"
            className="py-1 font-medium transition-colors hover:text-white no-underline"
          >
            متاجر الوسطى
          </Link>
          {isAuthenticated && (
            <Link
              href="/orders"
              className={`py-1 transition-colors hover:text-white no-underline ${
                pathname === '/orders' ? 'font-extrabold underline underline-offset-[5px]' : 'font-medium'
              }`}
            >
              طلباتي
            </Link>
          )}
          <Link
            href="/#home-footer"
            className="py-1 font-medium transition-colors hover:text-white no-underline"
          >
            خدمة الزبائن
          </Link>
        </nav>
      </div>
    </header>
  );
}

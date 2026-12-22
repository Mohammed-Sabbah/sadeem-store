import React from 'react';
import Link from 'next/link';
import {
  FOOTER_SERVICE_LINKS,
  FOOTER_SHOPPING_LINKS,
  FOOTER_TRUST_BADGES,
  SITE_BRAND,
} from '@/config/siteConfig';

export function Footer() {
  return (
    <footer
      id="home-footer"
      className="w-full bg-[#EEEFF7] text-[#63687C] text-center border-t border-[#E6E5F0] mt-10"
    >
      <div className="max-w-[var(--container-max)] mx-auto px-4 min-[801px]:px-8 py-8 min-[801px]:py-10 flex flex-col items-center gap-4">
        {/* Centered Sadeem Light Logo */}
        <Link href="/" className="inline-flex items-center no-underline" aria-label={SITE_BRAND.name}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/logo/v6-logo-light.png"
            alt={SITE_BRAND.name}
            width={132}
            height={40}
            className="h-9 sm:h-10 w-auto object-contain"
          />
        </Link>

        {/* Primary Horizontal Navigation Links */}
        <nav
          aria-label="روابط التذييل السريعة"
          className="flex items-center justify-center flex-wrap gap-x-4 gap-y-2 text-xs sm:text-[13px] font-semibold text-[#30314D]"
        >
          {FOOTER_SHOPPING_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="hover:text-[var(--brand-primary)] transition-colors no-underline py-1"
            >
              {link.label}
            </Link>
          ))}
          {FOOTER_SERVICE_LINKS.map((link) =>
            link.external ? (
              <a
                key={link.href}
                href={link.href}
                {...(link.href.startsWith('http')
                  ? { target: '_blank', rel: 'noopener noreferrer' }
                  : {})}
                className="hover:text-[var(--brand-primary)] transition-colors no-underline py-1"
              >
                {link.label}
              </a>
            ) : (
              <Link
                key={link.href}
                href={link.href}
                className="hover:text-[var(--brand-primary)] transition-colors no-underline py-1"
              >
                {link.label}
              </Link>
            )
          )}
          <Link
            href="/merchant/join"
            className="text-[var(--brand-primary)] hover:underline underline-offset-4 font-bold transition-colors no-underline py-1"
          >
            انضم كتاجر في {SITE_BRAND.name}
          </Link>
        </nav>

        {/* Payment / Trust Pills */}
        <div className="flex items-center justify-center flex-wrap gap-1.5">
          {FOOTER_TRUST_BADGES.map((badge) => (
            <span
              key={badge}
              className="px-2.5 py-0.5 rounded-full bg-white/80 border border-[#DFDDF0] text-[10.5px] font-semibold text-[#4E516A]"
            >
              {badge}
            </span>
          ))}
        </div>

        {/* Tagline & Copyright */}
        <p className="text-[11px] text-[#63687C] m-0 max-w-md leading-relaxed">
          {SITE_BRAND.tagline} · {SITE_BRAND.name} © {SITE_BRAND.copyrightYear}
        </p>
      </div>
    </footer>
  );
}

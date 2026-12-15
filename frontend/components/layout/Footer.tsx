import React from 'react';
import Link from 'next/link';
import {
  FOOTER_SERVICE_LINKS,
  FOOTER_SHOPPING_LINKS,
  FOOTER_TRUST_BADGES,
  SITE_BRAND,
} from '@/config/siteConfig';
import { IconChevronLeft } from '@/components/ui/icons';

export function Footer() {
  return (
    <footer
      id="home-footer"
      className="w-full bg-[#0D1230] text-[#E0E6FA] text-right relative overflow-hidden"
    >
      <div aria-hidden="true" className="h-[3px] w-full [background:var(--sd-wave-gradient)]" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -start-16 w-64 h-64 rounded-full bg-[#4B3BE0]/18 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -end-16 w-64 h-64 rounded-full bg-[#1AB09D]/14 blur-3xl"
      />

      <div className="relative max-w-[var(--container-max)] mx-auto px-4 min-[801px]:px-8 py-8 min-[801px]:py-11 space-y-6">
        <div className="grid grid-cols-1 min-[801px]:grid-cols-[1.35fr_1fr_1fr] gap-6 min-[801px]:gap-10">
          <div className="space-y-3">
            <Link href="/" className="inline-block no-underline" aria-label={SITE_BRAND.name}>
              <img
                src="/images/logo/beside-dark.png"
                alt={SITE_BRAND.name}
                width={116}
                height={44}
                className="h-9 w-auto object-contain"
              />
            </Link>
            <p className="text-xs text-[#A8B2D8] leading-relaxed m-0 max-w-sm">
              {SITE_BRAND.tagline}
            </p>
          </div>

          <div className="grid grid-cols-2 min-[801px]:contents gap-5">
            <nav aria-labelledby="footer-shop-heading" className="space-y-2.5">
              <h2
                id="footer-shop-heading"
                className="font-almarai text-xs sm:text-sm font-extrabold text-white m-0"
              >
                التسوّق والحساب
              </h2>
              <ul className="list-none p-0 m-0 space-y-1">
                {FOOTER_SHOPPING_LINKS.map((link) => (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      className="inline-flex items-center gap-1 min-h-[36px] text-xs text-[#A8B2D8] hover:text-white font-medium transition-colors no-underline"
                    >
                      <span>{link.label}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>

            <nav
              id="footer-service"
              aria-labelledby="footer-help-heading"
              className="space-y-2.5 scroll-mt-24"
            >
              <h2
                id="footer-help-heading"
                className="font-almarai text-xs sm:text-sm font-extrabold text-white m-0"
              >
                خدمة الزبائن
              </h2>
              <ul className="list-none p-0 m-0 space-y-1">
                {FOOTER_SERVICE_LINKS.map((link) => {
                  const linkClass =
                    'inline-flex items-center justify-between gap-1 min-h-[36px] text-xs text-[#A8B2D8] hover:text-white font-medium transition-colors no-underline';
                  return (
                    <li key={link.href}>
                      {link.external ? (
                        <a
                          href={link.href}
                          {...(link.href.startsWith('http')
                            ? { target: '_blank', rel: 'noopener noreferrer' }
                            : {})}
                          className={linkClass}
                        >
                          <span>{link.label}</span>
                        </a>
                      ) : (
                        <Link href={link.href} className={linkClass}>
                          <span>{link.label}</span>
                        </Link>
                      )}
                    </li>
                  );
                })}
                <li>
                  <Link
                    href="/merchant/join"
                    className="inline-flex items-center gap-1 min-h-[36px] text-xs font-extrabold text-[#FFCF5C] hover:underline underline-offset-4 transition-colors no-underline"
                  >
                    <span>انضم كتاجر في {SITE_BRAND.name}</span>
                    <IconChevronLeft size={13} aria-hidden="true" />
                  </Link>
                </li>
              </ul>
            </nav>
          </div>
        </div>

        <div className="pt-5 border-t border-white/12 flex flex-col min-[801px]:flex-row items-start min-[801px]:items-center justify-between gap-3.5">
          <div className="flex items-center flex-wrap gap-1.5">
            {FOOTER_TRUST_BADGES.map((badge) => (
              <span
                key={badge}
                className="px-2.5 py-1 rounded-[var(--radius-chip)] bg-white/10 border border-white/15 text-[11px] font-bold text-[#E0E6FA]"
              >
                {badge}
              </span>
            ))}
          </div>

          <span className="text-xs text-[#A8B2D8] font-medium shrink-0">
            {SITE_BRAND.name} © {SITE_BRAND.copyrightYear} • جميع الحقوق محفوظة
          </span>
        </div>
      </div>
    </footer>
  );
}

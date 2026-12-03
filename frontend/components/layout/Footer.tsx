import React from 'react';
import Link from 'next/link';
import {
  FOOTER_SERVICE_LINKS,
  FOOTER_SHOPPING_LINKS,
  FOOTER_TRUST_BADGES,
  SITE_BRAND,
} from '@/config/siteConfig';
import { IconChevronLeft, IconMapPin, IconShieldCheck } from '@/components/ui/icons';

export function Footer() {
  return (
    <footer
      id="home-footer"
      className="w-full bg-[var(--brand-surface)] border-t border-[var(--brand-border)] mt-12 text-right"
    >
      <div className="max-w-[var(--container-max)] mx-auto px-4 min-[801px]:px-8 py-7 min-[801px]:py-10 space-y-6">
        <div className="grid grid-cols-1 min-[801px]:grid-cols-[1.35fr_1fr_1fr] gap-6 min-[801px]:gap-10">
          <div className="space-y-3">
            <Link href="/" className="inline-block no-underline" aria-label={SITE_BRAND.name}>
              <img
                src="/images/logo/beside-light.png"
                alt={SITE_BRAND.name}
                width={116}
                height={44}
                className="h-9 w-auto object-contain"
              />
            </Link>
            <p className="text-xs text-[var(--brand-muted)] leading-relaxed m-0 max-w-sm">
              {SITE_BRAND.tagline}
            </p>
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--brand-primary-soft)] border border-[var(--brand-primary-border)]/70 text-xs font-bold text-[var(--brand-primary-hover)]">
              <IconMapPin size={13} aria-hidden="true" />
              <span>{SITE_BRAND.deliveryBadgeLabel}: {SITE_BRAND.defaultRegionLabel}</span>
            </div>
          </div>

          <div className="grid grid-cols-2 min-[801px]:contents gap-5">
            <nav aria-labelledby="footer-shop-heading" className="space-y-2.5">
              <h2
                id="footer-shop-heading"
                className="font-almarai text-xs sm:text-sm font-extrabold text-[var(--brand-dark)] m-0"
              >
                التسوّق والحساب
              </h2>
              <ul className="list-none p-0 m-0 space-y-1">
                {FOOTER_SHOPPING_LINKS.map((link) => (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      className="inline-flex items-center gap-1 min-h-[36px] text-xs text-[var(--brand-muted)] hover:text-[var(--brand-primary-hover)] font-medium transition-colors no-underline"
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
                className="font-almarai text-xs sm:text-sm font-extrabold text-[var(--brand-dark)] m-0"
              >
                خدمة الزبائن
              </h2>
              <ul className="list-none p-0 m-0 space-y-1">
                {FOOTER_SERVICE_LINKS.map((link) => {
                  const linkClass =
                    'inline-flex items-center justify-between gap-1 min-h-[36px] text-xs text-[var(--brand-muted)] hover:text-[var(--brand-primary-hover)] font-medium transition-colors no-underline';
                  return (
                    <li key={link.href}>
                      {link.external ? (
                        <a
                          href={link.href}
                          target="_blank"
                          rel="noopener noreferrer"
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
                    className="inline-flex items-center gap-1 min-h-[36px] text-xs font-extrabold text-[var(--brand-primary-hover)] hover:underline underline-offset-4 transition-colors no-underline"
                  >
                    <span>انضم كتاجر في {SITE_BRAND.name}</span>
                    <IconChevronLeft size={13} aria-hidden="true" />
                  </Link>
                </li>
              </ul>
            </nav>
          </div>
        </div>

        <div className="pt-5 border-t border-[var(--brand-border-subtle)] flex flex-col min-[801px]:flex-row items-start min-[801px]:items-center justify-between gap-3.5">
          <div className="flex items-center flex-wrap gap-1.5">
            <span className="inline-flex items-center gap-1 text-xs font-bold text-[var(--brand-trust)] me-1">
              <IconShieldCheck size={14} aria-hidden="true" />
              <span>موثوق ومعتمد:</span>
            </span>
            {FOOTER_TRUST_BADGES.map((badge) => (
              <span
                key={badge}
                className="px-2.5 py-1 rounded-[var(--radius-chip)] bg-[var(--brand-bg)] border border-[var(--brand-border)] text-[11px] font-bold text-[var(--brand-muted)]"
              >
                {badge}
              </span>
            ))}
          </div>

          <span className="text-xs text-[var(--brand-muted)] font-medium shrink-0">
            {SITE_BRAND.name} © {SITE_BRAND.copyrightYear} • جميع الحقوق محفوظة
          </span>
        </div>
      </div>
    </footer>
  );
}

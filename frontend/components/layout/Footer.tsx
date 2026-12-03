import React from 'react';
import Link from 'next/link';
import { FOOTER_SERVICE_LINKS, SITE_BRAND } from '@/config/siteConfig';
import { IconChevronLeft, IconShieldCheck } from '@/components/ui/icons';

export function Footer() {
  return (
    <footer
      id="home-footer"
      className="w-full bg-[var(--brand-surface)] border-t border-[var(--brand-border)] py-6 mt-10 text-right"
    >
      <div className="max-w-[1180px] mx-auto px-4 min-[801px]:px-7 flex flex-col min-[801px]:flex-row min-[801px]:items-end justify-between gap-4 min-[801px]:gap-6">
        <nav
          id="footer-service"
          aria-labelledby="footer-help-heading"
          className="flex flex-col min-[801px]:flex-row min-[801px]:flex-wrap gap-0 min-[801px]:gap-x-7 min-[801px]:gap-y-1 scroll-mt-24"
        >
          <h2
            id="footer-help-heading"
            className="w-full font-almarai text-sm font-bold text-[var(--brand-dark)] mb-2 m-0"
          >
            المساعدة والمعلومات
          </h2>

          {FOOTER_SERVICE_LINKS.map((link, idx) => {
            const sharedClass = `flex items-center justify-between min-[801px]:justify-start gap-4 min-h-[48px] min-[801px]:min-h-[44px] text-sm min-[801px]:text-[13px] text-[var(--brand-dark)] min-[801px]:text-[var(--brand-muted)] hover:text-[var(--brand-primary-hover)] min-[801px]:hover:underline underline-offset-4 no-underline transition-colors ${
              idx > 0 ? 'border-t border-[var(--brand-border-subtle)] min-[801px]:border-t-0' : ''
            }`;

            if (link.external) {
              return (
                <a
                  key={link.href}
                  href={link.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={sharedClass}
                >
                  <span>{link.label}</span>
                  <IconChevronLeft
                    size={16}
                    className="text-[var(--brand-muted)] shrink-0 min-[801px]:hidden"
                    aria-hidden="true"
                  />
                </a>
              );
            }

            return (
              <Link key={link.href} href={link.href} className={sharedClass}>
                <span>{link.label}</span>
                <IconChevronLeft
                  size={16}
                  className="text-[var(--brand-muted)] shrink-0 min-[801px]:hidden"
                  aria-hidden="true"
                />
              </Link>
            );
          })}
        </nav>

        <div className="shrink-0 border-t border-[var(--brand-border)] pt-3.5 mt-1 min-[801px]:border-t-0 min-[801px]:border-s min-[801px]:border-[var(--brand-border)] min-[801px]:ps-6 min-[801px]:pt-0 min-[801px]:mt-0 flex flex-col gap-2 min-[801px]:items-end">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[var(--brand-trust)]">
            <IconShieldCheck size={14} aria-hidden="true" />
            <span>{SITE_BRAND.trustTagline}</span>
          </div>

          <div className="flex items-center justify-between min-[801px]:flex-col min-[801px]:items-end gap-1.5 w-full">
            <Link
              href="/merchant/join"
              className="inline-flex items-center min-h-[44px] min-[801px]:min-h-0 text-xs font-bold text-[var(--brand-muted)] hover:text-[var(--brand-primary-hover)] underline underline-offset-4 transition-colors"
            >
              انضم كتاجر في {SITE_BRAND.name}
            </Link>
            <span className="text-[11px] text-[var(--brand-subtle)]">
              {SITE_BRAND.name} © {SITE_BRAND.copyrightYear}
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}

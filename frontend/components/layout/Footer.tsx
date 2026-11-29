import React from 'react';
import Link from 'next/link';

export function Footer() {
  const arrowIcon = (
    <svg
      className="w-4 h-4 text-brand-muted shrink-0 min-[801px]:hidden"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m14 6-6 6 6 6" />
    </svg>
  );

  return (
    <footer
      id="home-footer"
      className="w-full bg-white border-t border-brand-border pt-5 pb-24 min-[801px]:py-6 mt-10 text-right"
    >
      <div className="max-w-[1180px] mx-auto px-4 min-[801px]:px-7 flex flex-col min-[801px]:flex-row min-[801px]:items-end justify-between gap-4 min-[801px]:gap-6">
        <nav
          id="footer-service"
          aria-labelledby="footer-help-heading"
          className="flex flex-col min-[801px]:flex-row min-[801px]:flex-wrap gap-0 min-[801px]:gap-x-7 min-[801px]:gap-y-1 scroll-mt-24"
        >
          <h2
            id="footer-help-heading"
            className="w-full font-almarai text-sm font-bold text-brand-dark mb-2 m-0"
          >
            المساعدة والمعلومات
          </h2>

          <Link
            href="/policy"
            className="flex items-center justify-between min-[801px]:justify-start gap-4 min-h-[48px] min-[801px]:min-h-[44px] text-sm min-[801px]:text-[13px] text-brand-dark min-[801px]:text-brand-muted hover:text-brand-primary-hover min-[801px]:hover:underline underline-offset-4 no-underline transition-colors"
          >
            <span>سياسة المعاينة والاستلام</span>
            {arrowIcon}
          </Link>

          <Link
            href="/returns"
            className="flex items-center justify-between min-[801px]:justify-start gap-4 min-h-[48px] min-[801px]:min-h-[44px] text-sm min-[801px]:text-[13px] text-brand-dark min-[801px]:text-brand-muted hover:text-brand-primary-hover min-[801px]:hover:underline underline-offset-4 no-underline border-t border-brand-border min-[801px]:border-t-0 transition-colors"
          >
            <span>شروط الاستبدال خلال 7 أيام</span>
            {arrowIcon}
          </Link>

          <Link
            href="/tracking"
            className="flex items-center justify-between min-[801px]:justify-start gap-4 min-h-[48px] min-[801px]:min-h-[44px] text-sm min-[801px]:text-[13px] text-brand-dark min-[801px]:text-brand-muted hover:text-brand-primary-hover min-[801px]:hover:underline underline-offset-4 no-underline border-t border-brand-border min-[801px]:border-t-0 transition-colors"
          >
            <span>تتبع الشحنة الموحدة</span>
            {arrowIcon}
          </Link>

          <a
            href="https://wa.me/972590000000"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between min-[801px]:justify-start gap-4 min-h-[48px] min-[801px]:min-h-[44px] text-sm min-[801px]:text-[13px] text-brand-dark min-[801px]:text-brand-muted hover:text-brand-primary-hover min-[801px]:hover:underline underline-offset-4 no-underline border-t border-brand-border min-[801px]:border-t-0 transition-colors"
          >
            <span>تواصل معنا (واتساب)</span>
            {arrowIcon}
          </a>
        </nav>

        <div className="shrink-0 border-t border-brand-border pt-3 mt-1 min-[801px]:border-t-0 min-[801px]:border-s min-[801px]:border-brand-border min-[801px]:ps-6 min-[801px]:pt-0 min-[801px]:mt-0 flex items-center justify-between min-[801px]:flex-col min-[801px]:items-end gap-2">
          <Link
            href="/merchant/join"
            className="inline-flex items-center min-h-[44px] text-xs font-bold text-brand-muted hover:text-brand-primary-hover underline underline-offset-4 transition-colors"
          >
            انضم كتاجر في سَدِيم
          </Link>
          <span className="text-[11px] text-brand-subtle">سَدِيم © 2026</span>
        </div>
      </div>
    </footer>
  );
}

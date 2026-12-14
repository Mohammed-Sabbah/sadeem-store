import React from 'react';
import Link from 'next/link';
import { IconChevronLeft } from '@/components/ui/icons';
import { SITE_BRAND } from '@/config/siteConfig';

interface AuthShellProps {
  backHref: string;
  backLabel: string;
  title: string;
  subtitle?: string;
  mode?: 'login' | 'register' | 'recovery';
  redirectQuery?: string;
  children: React.ReactNode;
}

export function AuthShell({
  backHref,
  backLabel,
  title,
  subtitle,
  mode,
  redirectQuery = '',
  children,
}: AuthShellProps) {
  const qs = redirectQuery ? `?redirect=${encodeURIComponent(redirectQuery)}` : '';

  return (
    <div className="min-h-screen relative overflow-hidden bg-[#FAF9FE] text-[var(--brand-dark)] flex flex-col justify-between px-4 py-5 sm:px-6 min-[900px]:py-[clamp(24px,5vh,56px)]">
      {/* Subtle Ambient Pearl Backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_80%_60%_at_50%_0%,#EDE7FD_0%,#FAF9FE_60%,#FFFFFF_100%)]"
      />

      {/* Mobile Top Bar */}
      <div className="relative z-10 w-full max-w-[460px] mx-auto flex items-center justify-between gap-3 min-[900px]:hidden">
        <Link
          href={backHref}
          className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-full bg-white border border-[#E6E1F4] text-xs font-bold text-[var(--brand-dark)] hover:border-[var(--brand-primary)] transition-colors no-underline shadow-2xs"
        >
          <IconChevronLeft size={14} className="rotate-180" aria-hidden="true" />
          <span>{backLabel}</span>
        </Link>

        <Link href="/" aria-label={`${SITE_BRAND.name} — الرئيسية`} className="no-underline">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/logo/beside-light.png"
            alt={SITE_BRAND.name}
            width={126}
            height={44}
            className="h-9 w-auto object-contain"
          />
        </Link>
      </div>

      {/* Balanced Desktop Studio Container (Wide on Desktop, Focused on Mobile) */}
      <main className="relative z-10 w-full max-w-[460px] min-[900px]:max-w-[960px] mx-auto my-auto py-6">
        <div className="rounded-[24px] border border-[#E6E1F4] bg-white shadow-[0_24px_60px_-18px_rgba(32,26,68,0.08)] overflow-hidden min-[900px]:grid min-[900px]:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)]">
          {/* Form Column (Start / RTL Right) */}
          <div className="px-5 py-7 sm:px-9 sm:py-9 min-[900px]:px-11 min-[900px]:py-10 flex flex-col justify-center">
            <div className="hidden min-[900px]:flex items-center justify-between mb-6">
              <Link
                href={backHref}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--brand-muted)] hover:text-[var(--brand-primary-hover)] transition-colors no-underline"
              >
                <IconChevronLeft size={14} className="rotate-180" aria-hidden="true" />
                <span>{backLabel}</span>
              </Link>
            </div>

            {(mode === 'login' || mode === 'register') && (
              <div
                role="tablist"
                aria-label="التنقل بين الدخول والتسجيل"
                className="grid grid-cols-2 p-1 mb-6 rounded-xl bg-[#F5F3FB] border border-[#EBE7F6]"
              >
                <Link
                  href={`/auth/login${qs}`}
                  role="tab"
                  aria-selected={mode === 'login'}
                  className={`min-h-[40px] rounded-[9px] flex items-center justify-center text-[13px] font-bold transition-all no-underline ${
                    mode === 'login'
                      ? 'bg-white text-[var(--brand-dark)] shadow-[0_2px_8px_rgba(32,26,68,0.07)]'
                      : 'text-[var(--brand-muted)] hover:text-[var(--brand-dark)]'
                  }`}
                >
                  تسجيل الدخول
                </Link>
                <Link
                  href={`/auth/register${qs}`}
                  role="tab"
                  aria-selected={mode === 'register'}
                  className={`min-h-[40px] rounded-[9px] flex items-center justify-center text-[13px] font-bold transition-all no-underline ${
                    mode === 'register'
                      ? 'bg-white text-[var(--brand-dark)] shadow-[0_2px_8px_rgba(32,26,68,0.07)]'
                      : 'text-[var(--brand-muted)] hover:text-[var(--brand-dark)]'
                  }`}
                >
                  حساب جديد
                </Link>
              </div>
            )}

            <header className="mb-6">
              <h1 className="font-alexandria text-[22px] sm:text-[26px] font-bold leading-[1.3] text-[var(--brand-dark)] m-0">
                {title}
              </h1>
              {subtitle && (
                <p className="mt-1.5 mb-0 text-[13px] sm:text-sm text-[var(--brand-muted)] leading-[1.6]">
                  {subtitle}
                </p>
              )}
            </header>

            {children}
          </div>

          {/* Pure Minimalist Visual Brand Stage (Sadeem Cosmic Nebula) */}
          <div
            aria-hidden="true"
            className="hidden min-[900px]:flex flex-col items-center justify-center relative overflow-hidden p-10 border-s border-white/10 [background:var(--sd-brand-gradient)]"
          >
            {/* Geometric Concentric Brand Rings & Nebula Glows */}
            <div className="pointer-events-none absolute -top-20 -start-16 w-60 h-60 rounded-full bg-[#6E52F0]/35 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-16 -end-16 w-64 h-64 rounded-full bg-[#1AB09D]/25 blur-3xl" />
            <div className="pointer-events-none absolute w-[360px] h-[360px] rounded-full border border-white/12" />
            <div className="pointer-events-none absolute w-[250px] h-[250px] rounded-full border border-white/18 bg-white/6 backdrop-blur-xs" />

            {/* Crisp Centered Brand Emblem */}
            <div className="relative z-10 flex flex-col items-center text-center gap-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/logo/below-dark.png"
                alt=""
                width={150}
                height={150}
                className="w-36 h-auto object-contain drop-shadow-[0_12px_28px_rgba(0,0,0,0.35)]"
              />
            </div>
          </div>
        </div>
      </main>

      {/* Subtle Footer */}
      <footer className="relative z-10 w-full max-w-[960px] mx-auto text-center text-xs text-[var(--brand-muted)] pt-4 flex items-center justify-center gap-3 flex-wrap">
        <span>
          {SITE_BRAND.name} © {SITE_BRAND.copyrightYear}
        </span>
        <span aria-hidden="true">·</span>
        <Link
          href="/policy"
          className="text-[var(--brand-muted)] hover:text-[var(--brand-primary-hover)] font-bold no-underline"
        >
          السياسة والضمان
        </Link>
      </footer>
    </div>
  );
}

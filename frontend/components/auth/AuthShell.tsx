import React from 'react';
import Link from 'next/link';

interface AuthShellProps {
  backHref: string;
  backLabel: string;
  title: string;
  subtitle: string;
  children: React.ReactNode;
}

export function AuthShell({ backHref, backLabel, title, subtitle, children }: AuthShellProps) {
  return (
    <div className="min-h-screen bg-brand-bg text-brand-dark font-almarai px-4 py-4 min-[800px]:py-[clamp(40px,10vh,96px)] flex flex-col justify-between">
      <main className="w-full max-w-[31rem] min-[800px]:max-w-[58rem] mx-auto my-auto">
        <div className="rounded-[20px] border border-brand-border bg-white shadow-[0_12px_36px_rgba(23,23,42,0.06)] overflow-hidden min-[800px]:grid min-[800px]:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          {/* Masthead Column (Soft Purple Brand Stage per AUTH-DEMO-01) */}
          <div className="flex min-[800px]:grid min-[800px]:grid-rows-[1fr_auto_auto_1fr] items-center min-[800px]:justify-items-center justify-between gap-2 px-4 py-2.5 min-[800px]:px-7 min-[800px]:py-6 bg-brand-primary-soft border-b min-[800px]:border-b-0 min-[800px]:border-e border-brand-border min-[800px]:bg-[radial-gradient(circle_at_bottom_right,transparent_71px,rgba(90,63,208,0.10)_72px_73px,transparent_74px_103px,rgba(90,63,208,0.10)_104px_105px,transparent_106px_135px,rgba(90,63,208,0.10)_136px_137px,transparent_138px),#F0EDFF]">
            <Link
              href={backHref}
              className="inline-flex items-center gap-1.5 min-h-[44px] text-xs sm:text-[13px] font-bold text-brand-primary-hover hover:underline underline-offset-4 no-underline min-[800px]:justify-self-start min-[800px]:self-start"
            >
              <span aria-hidden="true">→</span>
              <span>{backLabel}</span>
            </Link>

            <Link
              href="/"
              aria-label="سَدِيم — الرئيسية"
              className="inline-flex items-center min-h-[44px] no-underline"
            >
              <img
                src="/images/logo/beside-light.png"
                alt="سَدِيم"
                width={200}
                height={72}
                className="w-[116px] h-[42px] min-[800px]:w-[210px] min-[800px]:h-[76px] object-contain"
              />
            </Link>

            <p className="hidden min-[800px]:block m-0 mt-3 text-center font-alexandria text-lg font-semibold leading-[1.7] text-brand-dark">
              متاجر المحافظة الوسطى
              <strong className="block text-2xl font-bold text-brand-primary-hover">
                بسلة واحدة
              </strong>
            </p>
          </div>

          {/* Form Card Column */}
          <div className="min-w-0 px-4 py-6 sm:px-8 min-[800px]:px-10 min-[800px]:py-9">
            <header className="mb-5">
              <h1 className="font-alexandria text-2xl min-[800px]:text-[28px] font-bold leading-[1.4] text-brand-dark m-0">
                {title}
              </h1>
              <p className="mt-1.5 mb-0 text-sm text-brand-muted leading-[1.6] text-pretty">
                {subtitle}
              </p>
            </header>

            {children}
          </div>
        </div>
      </main>

      <footer className="w-full max-w-[58rem] mx-auto text-center text-xs text-brand-muted py-3">
        سَدِيم © {new Date().getFullYear()} · سوق محلي موثوق للمحافظة الوسطى
      </footer>
    </div>
  );
}

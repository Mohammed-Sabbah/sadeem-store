'use client';

import { useOfflineData } from '@/features/pwa/OfflineContext';
import React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { IconLogOut, IconTruck, IconWallet } from '@/components/ui/icons';
import { useDriverBalance } from '../queries/useDriverQueries';
import { formatMoney } from '../utils/driverFormatters';
import NotificationBell from '@/features/notifications/components/NotificationBell';

export function DriverShell({
  children,
  topNotice,
}: {
  children: React.ReactNode;
  topNotice?: React.ReactNode;
}) {
  const offline = useOfflineData();
  const livePath = usePathname();
  const pathname = offline?.path ?? livePath;
  const router = useRouter();
  const { user, logout } = useAuth();
  const { data: balanceRes } = useDriverBalance();

  const isTasksActive =
    pathname === '/driver' || pathname.startsWith('/driver/tasks');
  const isBalanceActive = pathname.startsWith('/driver/balance');
  const currentBalance = balanceRes?.balance?.balance ?? 0;

  const handleLogout = async () => {
    await logout();
    router.replace('/auth/login');
  };

  return (
    <div className="min-h-screen bg-[var(--brand-bg)] text-[var(--brand-dark)] font-almarai antialiased flex flex-col">
      {/* Calm Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[var(--brand-border)]">
        <div aria-hidden="true" className="h-[3px] w-full [background:var(--sd-wave-gradient)]" />
        <div className="max-w-2xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <Link href="/driver" className="flex items-center gap-2.5 min-w-0">
            <img
              src="/images/logo/beside-light.png"
              alt="سَدِيم"
              width={92}
              height={28}
              className="h-7 w-auto object-contain shrink-0"
            />
            <span className="text-[var(--brand-border-darker)]">|</span>
            <span className="text-xs font-bold text-[var(--brand-muted)] truncate">
              {user?.name || 'المندوب'}
            </span>
          </Link>

          <div className="flex items-center gap-3 shrink-0">
            {!offline && <NotificationBell pollUnread={true} align="start" />}
            <nav className="hidden sm:flex items-center gap-1">
              <Link
                href="/driver"
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors no-underline ${
                  isTasksActive
                    ? 'bg-[#0D1230] text-white'
                    : 'text-[var(--brand-muted)] hover:text-[var(--brand-dark)] hover:bg-[var(--brand-surface-alt)]'
                }`}
              >
                المهام
              </Link>
              <Link
                href="/driver/balance"
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors no-underline ${
                  isBalanceActive
                    ? 'bg-[#0D1230] text-white'
                    : 'text-[var(--brand-muted)] hover:text-[var(--brand-dark)] hover:bg-[var(--brand-surface-alt)]'
                }`}
              >
                الرصيد
              </Link>
            </nav>

            <Link
              href="/driver/balance"
              className="text-xs font-extrabold text-[var(--brand-trust)] bg-[var(--brand-trust-soft)] border border-[var(--brand-trust-border)] px-3 py-1.5 rounded-full no-underline tabular-nums"
            >
              {offline ? 'الرصيد' : formatMoney(currentBalance)}
            </Link>

            {!offline && <button
              type="button"
              onClick={handleLogout}
              className="p-2 rounded-full text-[var(--brand-muted)] hover:text-[var(--brand-rose)] hover:bg-[var(--brand-rose-soft)] transition-colors cursor-pointer bg-transparent border-0"
              title="تسجيل الخروج"
              aria-label="تسجيل الخروج"
            >
              <IconLogOut size={17} />
            </button>}
          </div>
        </div>
      </header>

      {/* PWA / Offline Sync Notice */}
      {topNotice}

      {/* Main Content */}
      <main className="flex-1 w-full max-w-2xl mx-auto px-4 sm:px-6 py-6 pb-24 sm:pb-12">
        {children}
      </main>

      {/* Floating Cosmic Navy Mobile Bottom Navigation */}
      <nav
        className="sm:hidden fixed bottom-[calc(8px+env(safe-area-inset-bottom,0px))] inset-x-3 z-30 bg-[#0D1230]/95 backdrop-blur-xl border border-white/10 rounded-[22px] p-1.5 grid grid-cols-2 gap-1.5 shadow-[0_14px_34px_rgba(9,18,31,0.34)]"
        aria-label="التنقل السفلي للمندوب"
      >
        <Link
          href="/driver"
          className={`flex items-center justify-center gap-2 min-h-[46px] px-4 rounded-[16px] text-xs transition-all no-underline ${
            isTasksActive
              ? 'bg-white text-[#0D1230] font-extrabold shadow-sm'
              : 'text-[#9EA6C9] hover:text-white font-medium'
          }`}
        >
          <IconTruck size={18} />
          <span>المهام</span>
        </Link>

        <Link
          href="/driver/balance"
          className={`flex items-center justify-center gap-2 min-h-[46px] px-4 rounded-[16px] text-xs transition-all no-underline ${
            isBalanceActive
              ? 'bg-white text-[#0D1230] font-extrabold shadow-sm'
              : 'text-[#9EA6C9] hover:text-white font-medium'
          }`}
        >
          <IconWallet size={18} />
          <span>الرصيد</span>
        </Link>
      </nav>
    </div>
  );
}

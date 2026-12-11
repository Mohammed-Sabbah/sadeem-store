'use client';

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
  const pathname = usePathname();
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
    <div className="min-h-screen bg-[#F8F9FA] text-stone-900 font-almarai antialiased flex flex-col">
      {/* Calm Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-stone-200/80">
        <div className="max-w-2xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <Link href="/driver" className="flex items-center gap-2.5 min-w-0">
            <img
              src="/images/logo/beside-light.png"
              alt="سَدِيم"
              width={92}
              height={28}
              className="h-7 w-auto object-contain shrink-0"
            />
            <span className="text-stone-300">|</span>
            <span className="text-xs font-bold text-stone-600 truncate">
              {user?.name || 'المندوب'}
            </span>
          </Link>

          <div className="flex items-center gap-3 shrink-0">
            <NotificationBell pollUnread={true} align="start" />
            <nav className="hidden sm:flex items-center gap-1">
              <Link
                href="/driver"
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  isTasksActive
                    ? 'text-brand-primary bg-brand-primary-soft/60'
                    : 'text-stone-500 hover:text-stone-900'
                }`}
              >
                المهام
              </Link>
              <Link
                href="/driver/balance"
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  isBalanceActive
                    ? 'text-brand-primary bg-brand-primary-soft/60'
                    : 'text-stone-500 hover:text-stone-900'
                }`}
              >
                الرصيد
              </Link>
            </nav>

            <Link
              href="/driver/balance"
              className="text-xs font-bold text-brand-trust bg-brand-trust-soft/70 px-2.5 py-1 rounded-lg"
            >
              {formatMoney(currentBalance)}
            </Link>

            <button
              type="button"
              onClick={handleLogout}
              className="p-2 rounded-lg text-stone-400 hover:text-brand-rose hover:bg-stone-100 transition-colors"
              title="تسجيل الخروج"
              aria-label="تسجيل الخروج"
            >
              <IconLogOut size={17} />
            </button>
          </div>
        </div>
      </header>

      {/* PWA / Offline Sync Notice */}
      {topNotice}

      {/* Main Content */}
      <main className="flex-1 w-full max-w-2xl mx-auto px-4 sm:px-6 py-6 pb-24 sm:pb-12">
        {children}
      </main>

      {/* Minimal Mobile Bottom Navigation */}
      <nav
        className="sm:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-stone-200/80 px-6 py-2 flex items-center justify-around"
        aria-label="التنقل السفلي للمندوب"
      >
        <Link
          href="/driver"
          className={`flex flex-col items-center justify-center gap-1 py-1 px-5 text-xs font-bold transition-colors ${
            isTasksActive ? 'text-brand-primary' : 'text-stone-400'
          }`}
        >
          <IconTruck size={19} />
          <span>المهام</span>
        </Link>

        <Link
          href="/driver/balance"
          className={`flex flex-col items-center justify-center gap-1 py-1 px-5 text-xs font-bold transition-colors ${
            isBalanceActive ? 'text-brand-primary' : 'text-stone-400'
          }`}
        >
          <IconWallet size={19} />
          <span>الرصيد</span>
        </Link>
      </nav>
    </div>
  );
}

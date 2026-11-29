'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export function BottomNav() {
  const pathname = usePathname();

  const navItems = [
    {
      href: '/',
      label: 'الرئيسية',
      isActive: pathname === '/',
      icon: (
        <svg className="w-[21px] h-[21px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m3 10 9-7 9 7M5 9v12h5v-7h4v7h5V9" />
        </svg>
      ),
    },
    {
      href: '/wishlist',
      label: 'المفضلة',
      isActive: pathname === '/wishlist',
      icon: (
        <svg className="w-[21px] h-[21px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z" />
        </svg>
      ),
    },
    {
      href: '/orders',
      label: 'طلباتي',
      isActive: pathname === '/orders',
      icon: (
        <svg className="w-[21px] h-[21px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M5 3h14v18l-3-2-4 2-4-2-3 2V3ZM9 8h6M9 12h6" />
        </svg>
      ),
    },
    {
      href: '/account',
      label: 'حسابي',
      isActive: pathname?.startsWith('/account'),
      icon: (
        <svg className="w-[21px] h-[21px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="7" r="3.5" />
          <path d="M5 21v-1a7 7 0 0 1 14 0v1" />
        </svg>
      ),
    },
  ];

  return (
    <nav
      className="min-[801px]:hidden fixed bottom-0 inset-x-0 z-50 bg-white border-t border-brand-border px-1 pt-1 pb-[calc(4px+env(safe-area-inset-bottom))] shadow-[0_-2px_10px_rgba(23,23,42,0.04)]"
      aria-label="تنقل الجوال"
    >
      <div className="max-w-md mx-auto grid grid-cols-4">
        {navItems.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            aria-current={item.isActive ? 'page' : undefined}
            className={`flex flex-col items-center justify-center min-w-0 min-h-[52px] gap-0.5 py-0.5 text-[11px] whitespace-nowrap transition-colors no-underline select-none ${
              item.isActive
                ? 'text-brand-primary-hover font-extrabold'
                : 'text-brand-muted hover:text-brand-primary-hover font-medium'
            }`}
          >
            <span
              className={`inline-flex items-center justify-center px-2.5 py-1 rounded-[10px] transition-colors ${
                item.isActive ? 'bg-brand-primary-soft' : ''
              }`}
            >
              {item.icon}
            </span>
            <span className="leading-tight">{item.label}</span>
          </Link>
        ))}
      </div>
    </nav>
  );
}

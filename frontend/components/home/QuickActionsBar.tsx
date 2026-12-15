'use client';

import React from 'react';
import Link from 'next/link';
import { UtensilsCrossed } from 'lucide-react';
import {
  IconReceipt,
  IconShoppingBag,
  IconWallet,
} from '@/components/ui/icons';

export function QuickActionsBar() {
  const quickTiles = [
    {
      href: '/explore?type=restaurant',
      label: 'المطاعم والوجبات',
      sub: 'وجبات طازجة وطلب سريع',
      icon: UtensilsCrossed,
      tileClass: 'bg-[var(--sd-section-teal)] text-[var(--brand-secondary)] border-[var(--sd-section-teal-border)]',
    },
    {
      href: '/explore',
      label: 'تسوّق المتاجر',
      sub: 'منتجات وأقسام متنوعة',
      icon: IconShoppingBag,
      tileClass: 'bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] border-[var(--brand-primary-border)]',
    },
    {
      href: '/orders',
      label: 'طلباتي',
      sub: 'متابعة التوصيل',
      icon: IconReceipt,
      tileClass: 'bg-[var(--brand-secondary-soft)] text-[var(--brand-secondary)] border-[var(--brand-secondary-border)]',
    },
    {
      href: '/account/wallet',
      label: 'محفظتي',
      sub: 'الرصيد والشحن',
      icon: IconWallet,
      tileClass: 'bg-[var(--sd-section-navy)] text-[var(--brand-navy)] border-[var(--sd-section-navy-border)]',
    },
  ] as const;

  return (
    <section
      className="max-w-[var(--container-max)] mx-auto px-3.5 sm:px-5 min-[801px]:px-8 w-full font-almarai"
      aria-label="الوصول السريع"
    >
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3.5">
        {quickTiles.map((tile) => {
          const Icon = tile.icon;
          return (
            <Link
              key={tile.href}
              href={tile.href}
              className="group rounded-[16px] bg-white border border-[var(--brand-border)] hover:border-[var(--brand-primary-border)] shadow-[var(--shadow-subtle)] hover:shadow-[var(--shadow-card)] hover:-translate-y-0.5 transition-all p-3 sm:p-3.5 flex items-center gap-3 text-right no-underline min-w-0"
            >
              <span
                className={`w-10 h-10 sm:w-11 sm:h-11 rounded-[12px] border flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105 ${tile.tileClass}`}
              >
                <Icon size={19} aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <strong className="block text-[13px] sm:text-sm font-extrabold text-[var(--brand-dark)] group-hover:text-[var(--brand-primary)] truncate">
                  {tile.label}
                </strong>
                <small className="block text-[11px] text-[var(--brand-muted)] font-medium truncate">
                  {tile.sub}
                </small>
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

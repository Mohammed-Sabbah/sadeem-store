'use client';

import React from 'react';
import { BrandLoader } from '@/components/ui/BrandLoader';
import { useDriverBalance } from '@/features/driver/queries/useDriverQueries';
import { formatMoney } from '@/features/driver/utils/driverFormatters';

export default function DriverBalancePage() {
  const { data, isLoading, isError, refetch } = useDriverBalance();

  if (isLoading) {
    return (
      <div className="py-20 flex justify-center">
        <BrandLoader label="جارٍ تحميل الرصيد..." />
      </div>
    );
  }

  if (isError || data?.success === false) {
    return (
      <div className="bg-[var(--brand-surface)] border border-[var(--brand-border)] rounded-[20px] p-6 text-center space-y-3 shadow-[var(--shadow-subtle)]">
        <p className="text-sm font-bold text-brand-rose">
          {data?.message || 'تعذر تحميل بيانات الرصيد'}
        </p>
        <button
          type="button"
          onClick={() => void refetch()}
          className="min-h-[40px] px-5 rounded-full bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-xs font-bold border-0 cursor-pointer"
        >
          إعادة المحاولة
        </button>
      </div>
    );
  }

  const balance = data?.balance || {
    totalEarnings: 0,
    totalPayouts: 0,
    balance: 0,
    earningsCount: 0,
  };

  return (
    <div className="space-y-5">
      <header>
        <h1 className="font-alexandria text-xl font-extrabold text-[var(--brand-dark)] m-0">
          الرصيد والمستحقات
        </h1>
      </header>

      {data?.fromCache && (
        <p role="status" className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
          هذا آخر رصيد محفوظ على جهازك. قد يتغيّر عند عودة الاتصال.
        </p>
      )}

      {/* Sadeem Cosmic Nebula Driver Balance Card */}
      <section className="relative overflow-hidden rounded-[22px] [background:var(--sd-brand-gradient)] text-white border border-white/15 shadow-[0_18px_38px_-14px_rgba(13,18,48,0.42)] p-6 space-y-2">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-12 -start-10 w-40 h-40 rounded-full bg-[#6E52F0]/35 blur-2xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-14 -end-10 w-44 h-44 rounded-full bg-[#1AB09D]/25 blur-2xl"
        />
        <p className="relative text-xs font-bold text-[#DCE3FA] m-0">الرصيد المتاح للصرف</p>
        <p className="relative font-alexandria text-3xl sm:text-4xl font-black text-white m-0 tabular-nums">
          {formatMoney(balance.balance)}
        </p>
        <p className="relative text-xs text-[#B8C2E6] pt-1 m-0">
          يُحدّث تلقائياً بعد إتمام كل مهمة تسليم بنجاح.
        </p>
      </section>

      <section className="bg-[var(--brand-surface)] border border-[var(--brand-border)] rounded-[20px] shadow-[var(--shadow-subtle)] divide-y divide-[var(--brand-border-subtle)] overflow-hidden">
        <div className="px-5 py-4 flex items-center justify-between text-sm">
          <span className="text-[var(--brand-muted)] font-medium">إجمالي الأرباح</span>
          <span className="font-extrabold text-[var(--brand-trust)] tabular-nums">
            {formatMoney(balance.totalEarnings)}
          </span>
        </div>
        <div className="px-5 py-4 flex items-center justify-between text-sm">
          <span className="text-[var(--brand-muted)] font-medium">المبالغ المصروفة</span>
          <span className="font-extrabold text-[var(--brand-dark)] tabular-nums">
            {formatMoney(balance.totalPayouts)}
          </span>
        </div>
        <div className="px-5 py-4 flex items-center justify-between text-sm">
          <span className="text-[var(--brand-muted)] font-medium">الطلبات المكتملة</span>
          <span className="font-extrabold text-[var(--brand-dark)] tabular-nums">
            {balance.earningsCount}
          </span>
        </div>
      </section>
    </div>
  );
}

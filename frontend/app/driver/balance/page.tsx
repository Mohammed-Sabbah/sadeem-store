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
      <div className="bg-white border border-stone-200 rounded-2xl p-6 text-center space-y-3">
        <p className="text-sm font-bold text-brand-rose">
          {data?.message || 'تعذر تحميل بيانات الرصيد'}
        </p>
        <button
          type="button"
          onClick={() => void refetch()}
          className="px-4 py-2 rounded-xl bg-stone-900 text-white text-xs font-bold"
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
        <h1 className="text-xl font-extrabold text-stone-900">الرصيد والمستحقات</h1>
      </header>

      <section className="bg-white border border-stone-200/90 rounded-2xl p-6 space-y-1.5">
        <p className="text-xs font-bold text-stone-500">الرصيد المتاح للصرف</p>
        <p className="text-3xl font-extrabold text-stone-900">
          {formatMoney(balance.balance)}
        </p>
        <p className="text-xs text-stone-400 pt-1">
          يُحدّث تلقائياً بعد إتمام كل مهمة تسليم بنجاح.
        </p>
      </section>

      <section className="bg-white border border-stone-200/90 rounded-2xl divide-y divide-stone-100">
        <div className="px-5 py-4 flex items-center justify-between text-sm">
          <span className="text-stone-600">إجمالي الأرباح</span>
          <span className="font-bold text-brand-trust">
            {formatMoney(balance.totalEarnings)}
          </span>
        </div>
        <div className="px-5 py-4 flex items-center justify-between text-sm">
          <span className="text-stone-600">المبالغ المصروفة</span>
          <span className="font-bold text-stone-900">
            {formatMoney(balance.totalPayouts)}
          </span>
        </div>
        <div className="px-5 py-4 flex items-center justify-between text-sm">
          <span className="text-stone-600">الطلبات المكتملة</span>
          <span className="font-bold text-stone-900">{balance.earningsCount}</span>
        </div>
      </section>
    </div>
  );
}

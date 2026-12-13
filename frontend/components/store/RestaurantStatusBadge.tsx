'use client';

import { Clock, UtensilsCrossed } from 'lucide-react';
import {
  formatWorkingHoursRange,
  isRestaurantOpenNow,
  isRestaurantStore,
  type StoreHoursShape,
} from '@/features/store/utils/restaurantHours';

interface RestaurantStatusBadgeProps {
  store?: StoreHoursShape | null;
  showTypeTag?: boolean;
  showHours?: boolean;
  size?: 'sm' | 'md';
  className?: string;
}

export function RestaurantStatusBadge({
  store,
  showTypeTag = true,
  showHours = true,
  size = 'sm',
  className = '',
}: RestaurantStatusBadgeProps) {
  if (!isRestaurantStore(store)) return null;

  const isOpen = isRestaurantOpenNow(store);
  const hoursRange = showHours
    ? formatWorkingHoursRange(store?.openingTime, store?.closingTime)
    : null;

  const pad = size === 'sm' ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-1 text-[11px]';

  return (
    <span className={`inline-flex flex-wrap items-center gap-1.5 ${className}`} dir="rtl">
      {showTypeTag && (
        <span
          className={`inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-900 border border-amber-300 font-extrabold ${pad}`}
        >
          <UtensilsCrossed className={size === 'sm' ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
          مطعم
        </span>
      )}

      <span
        className={`inline-flex items-center gap-1 rounded-full font-extrabold border ${pad} ${
          isOpen
            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
            : 'bg-rose-50 text-rose-700 border-rose-200'
        }`}
      >
        <span
          className={`w-1.5 h-1.5 rounded-full ${
            isOpen ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'
          }`}
        />
        {isOpen ? 'مفتوح الآن' : 'مغلق حالياً'}
      </span>

      {hoursRange && (
        <span
          className={`inline-flex items-center gap-1 rounded-full bg-gray-100 text-gray-600 border border-gray-200 font-bold ${pad}`}
        >
          <Clock className={size === 'sm' ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
          <span dir="ltr">{hoursRange}</span>
        </span>
      )}
    </span>
  );
}

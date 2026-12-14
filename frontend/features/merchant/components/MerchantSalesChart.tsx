'use client';

import React, { useId, useMemo } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { DashboardSalesOverview } from '../schemas/merchant.schemas';
import { fillDailySalesChart, salesChartLabel } from './merchantDashboardDisplay';

function formatCurrency(amount: number): string {
  return `${Number(amount || 0).toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })} ₪`;
}

function formatCompactAxis(value: number): string {
  if (Math.abs(value) >= 1000) {
    return `${(value / 1000).toLocaleString('en-US', { maximumFractionDigits: 1 })}k`;
  }
  return `${value}`;
}

interface ChartTooltipEntry {
  name?: string;
  value?: number | string;
  color?: string;
  fill?: string;
}

function SalesTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: ChartTooltipEntry[];
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  const salesEntry = payload.find((entry) => entry.name === 'sales');
  return (
    <div className="rounded-[12px] border border-[var(--border)] bg-[var(--surface)] px-3.5 py-3 shadow-[var(--shadow-subtle)] min-w-[150px]">
      <p className="m-0 text-[12px] font-extrabold text-[var(--ink)]">{salesChartLabel(String(label ?? ''))}</p>
      {salesEntry && (
        <p className="mt-2 mb-0 flex items-center justify-between gap-4 text-[12px]">
          <span className="inline-flex items-center gap-1.5 font-bold text-[var(--muted)]">
            <span className="h-2 w-2 rounded-full bg-[var(--primary)]" aria-hidden="true" />
            المبيعات
          </span>
          <bdi className="font-extrabold tabular-nums text-[var(--ink)]">{formatCurrency(Number(salesEntry.value ?? 0))}</bdi>
        </p>
      )}
    </div>
  );
}

export default function MerchantSalesChart({ sales }: { sales?: DashboardSalesOverview }) {
  const gradientId = useId().replace(/[^a-zA-Z0-9]/g, '');
  const data = useMemo(() => fillDailySalesChart(sales), [sales]);
  const hasSales = data.some((point) => point.sales > 0);

  if (!sales || !hasSales) {
    return (
      <div className="flex flex-col items-center justify-center px-5 py-12 text-center">
        <p className="m-0 text-[13px] font-extrabold text-[var(--ink)]">لا توجد مبيعات مسلّمة في هذه الفترة بعد</p>
        <p className="mt-1 mb-0 text-[12px] text-[var(--muted)]">سيظهر الرسم هنا فور تسليم أول طلب ضمن الفترة المحددة.</p>
      </div>
    );
  }

  return (
    <div
      className="h-[200px] w-full sm:h-[240px]"
      role="img"
      aria-label="رسم بياني لمبيعات الفترة"
    >
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 12, right: 4, left: 4, bottom: 0 }}>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.28} />
              <stop offset="100%" stopColor="var(--primary)" stopOpacity={0.03} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" strokeOpacity={0.55} />
          <XAxis
            dataKey="period"
            tickFormatter={(value: string) => salesChartLabel(value)}
            tick={{ fontSize: 11, fill: 'var(--muted)' }}
            axisLine={{ stroke: 'var(--border)' }}
            tickLine={false}
            minTickGap={24}
          />
          <YAxis
            yAxisId="sales"
            orientation="left"
            tickFormatter={formatCompactAxis}
            tick={{ fontSize: 11, fill: 'var(--muted)' }}
            axisLine={false}
            tickLine={false}
            width={48}
          />
          <Tooltip content={<SalesTooltip />} cursor={{ stroke: 'var(--palette-border)', strokeWidth: 1 }} />
          <Area
            yAxisId="sales"
            type="monotone"
            dataKey="sales"
            name="sales"
            stroke="var(--primary)"
            strokeWidth={2.5}
            fill={`url(#${gradientId})`}
            activeDot={{ r: 4.5, strokeWidth: 2, stroke: 'var(--surface)' }}
            dot={{ r: 2.5, fill: 'var(--primary)', strokeWidth: 1.5, stroke: 'var(--surface)' }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

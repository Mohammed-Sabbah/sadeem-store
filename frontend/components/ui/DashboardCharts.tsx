'use client';

import React, { useId, useState, useSyncExternalStore } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, PieChart as PieChartIcon } from 'lucide-react';

export interface DailySeriesPoint {
  dateKey: string;
  dayLabel: string;
  ordersCount: number;
  revenue: number;
}

export interface BreakdownSegment {
  label: string;
  count: number;
  color: string;
}

const emptySubscribe = () => () => {};

function useIsClient(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

/**
 * Builds an ordered 7-day time series (oldest -> today) from timestamped orders.
 */
export function buildLast7DaysSeries<
  T extends { createdAt?: string; status?: string; subtotal?: number; totalAmount?: number }
>(items: T[]): DailySeriesPoint[] {
  const days: DailySeriesPoint[] = [];
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  for (let offset = 6; offset >= 0; offset--) {
    const d = new Date(today);
    d.setDate(today.getDate() - offset);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
    const label =
      offset === 0
        ? 'اليوم'
        : offset === 1
        ? 'أمس'
        : d.toLocaleDateString('ar-EG', { weekday: 'short' });
    days.push({ dateKey: key, dayLabel: label, ordersCount: 0, revenue: 0 });
  }

  const byKey = new Map(days.map((d) => [d.dateKey, d]));
  for (const item of items) {
    if (!item.createdAt || item.status === 'cancelled') continue;
    const dt = new Date(item.createdAt);
    if (Number.isNaN(dt.getTime())) continue;
    const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
      dt.getDate()
    ).padStart(2, '0')}`;
    const bucket = byKey.get(key);
    if (bucket) {
      bucket.ordersCount += 1;
      bucket.revenue += Number(item.subtotal ?? item.totalAmount ?? 0);
    }
  }

  return days;
}

interface AreaTooltipProps {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: DailySeriesPoint }>;
}

function WeeklyAreaTooltip({ active, payload }: AreaTooltipProps) {
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;

  return (
    <div
      dir="rtl"
      className="rounded-xl bg-white/95 backdrop-blur-xs border border-brand-border/90 px-3.5 py-2.5 shadow-md font-almarai text-right space-y-1 min-w-[132px]"
    >
      <div className="text-[11px] font-bold text-brand-muted">{point.dayLabel}</div>
      <div className="text-sm font-extrabold text-brand-dark tabular-nums">
        {point.revenue.toLocaleString('en-US')} <span className="text-[11px] font-normal text-brand-muted">₪</span>
      </div>
      <div className="text-[11px] font-medium text-brand-primary tabular-nums">
        {point.ordersCount} طلب
      </div>
    </div>
  );
}

interface WeeklyActivityChartProps {
  title: string;
  subtitle?: string;
  data: DailySeriesPoint[];
  metric?: 'revenue' | 'orders';
  emptyNote?: string;
}

export function WeeklyActivityChart({
  title,
  subtitle,
  data,
  metric: initialMetric = 'revenue',
  emptyNote = 'لا توجد طلبات مسجلة خلال آخر 7 أيام',
}: WeeklyActivityChartProps) {
  const [activeMetric, setActiveMetric] = useState<'revenue' | 'orders'>(initialMetric);
  const isClient = useIsClient();
  const gradientId = useId().replace(/:/g, '');

  const totalOrders = data.reduce((s, d) => s + d.ordersCount, 0);
  const totalRevenue = data.reduce((s, d) => s + d.revenue, 0);
  const hasAnyData = totalOrders > 0;
  const dataKey = activeMetric === 'revenue' ? 'revenue' : 'ordersCount';

  return (
    <section className="rounded-2xl bg-brand-card border border-brand-border/75 p-5 sm:p-6 shadow-[0_1px_3px_rgba(23,23,42,0.03)] flex flex-col justify-between gap-5 font-almarai text-right h-full">
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-brand-primary-soft text-brand-primary flex items-center justify-center shrink-0 mt-0.5">
            <BarChart3 className="w-4 h-4" strokeWidth={2} />
          </div>
          <div>
            <h3 className="text-[15px] font-bold text-brand-dark m-0 leading-snug">{title}</h3>
            {subtitle && <p className="text-xs text-brand-muted mt-0.5 m-0">{subtitle}</p>}
          </div>
        </div>

        <div className="inline-flex p-1 rounded-xl bg-brand-bg border border-brand-border/70 gap-1 text-[11px]">
          <button
            type="button"
            onClick={() => setActiveMetric('revenue')}
            className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer border-0 transition-all ${
              activeMetric === 'revenue'
                ? 'bg-white text-brand-primary shadow-2xs'
                : 'bg-transparent text-brand-muted hover:text-brand-dark'
            }`}
          >
            المبيعات (₪)
          </button>
          <button
            type="button"
            onClick={() => setActiveMetric('orders')}
            className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer border-0 transition-all ${
              activeMetric === 'orders'
                ? 'bg-white text-brand-primary shadow-2xs'
                : 'bg-transparent text-brand-muted hover:text-brand-dark'
            }`}
          >
            الطلبات
          </button>
        </div>
      </div>

      {/* Calm Inline KPI Totals */}
      <div className="flex flex-wrap items-center gap-6 px-1">
        <div>
          <span className="text-[11px] font-medium text-brand-muted block">مبيعات آخر 7 أيام</span>
          <span className="text-lg font-extrabold text-brand-dark tabular-nums">
            {totalRevenue.toLocaleString('en-US')}{' '}
            <span className="text-xs font-medium text-brand-muted">₪</span>
          </span>
        </div>
        <div className="h-7 w-px bg-brand-border/80 hidden sm:block" />
        <div>
          <span className="text-[11px] font-medium text-brand-muted block">إجمالي الطلبات</span>
          <span className="text-lg font-extrabold text-brand-dark tabular-nums">
            {totalOrders}{' '}
            <span className="text-xs font-medium text-brand-muted">طلب</span>
          </span>
        </div>
      </div>

      {/* Smooth Recharts Area Visualization */}
      <div className="relative h-[220px] w-full" dir="ltr">
        {!isClient ? (
          <div className="w-full h-full rounded-xl bg-brand-bg/70 animate-pulse" />
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#03749E" stopOpacity={0.22} />
                  <stop offset="95%" stopColor="#03749E" stopOpacity={0.01} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="#ECEFF6" strokeDasharray="4 4" />
              <XAxis
                dataKey="dayLabel"
                axisLine={false}
                tickLine={false}
                tick={{ fill: '#6B6D80', fontSize: 11, fontWeight: 500 }}
                dy={8}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                width={46}
                allowDecimals={false}
                tick={{ fill: '#8E90A2', fontSize: 11 }}
                tickFormatter={(val: number) =>
                  val >= 1000 ? `${(val / 1000).toFixed(1)}k` : String(val)
                }
              />
              <Tooltip
                cursor={{ stroke: '#A8D6EA', strokeWidth: 1.5, strokeDasharray: '4 4' }}
                content={<WeeklyAreaTooltip />}
              />
              <Area
                type="monotone"
                dataKey={dataKey}
                stroke="#03749E"
                strokeWidth={2.5}
                fillOpacity={1}
                fill={`url(#${gradientId})`}
                activeDot={{
                  r: 5,
                  stroke: '#03749E',
                  strokeWidth: 2.5,
                  fill: '#FFFFFF',
                }}
              />
            </AreaChart>
          </ResponsiveContainer>
        )}

        {isClient && !hasAnyData && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <span className="px-3.5 py-1.5 rounded-full bg-white/90 border border-brand-border text-xs font-medium text-brand-muted shadow-2xs">
              {emptyNote}
            </span>
          </div>
        )}
      </div>
    </section>
  );
}

interface StatusBreakdownBarProps {
  title: string;
  subtitle?: string;
  segments: BreakdownSegment[];
  totalLabel?: string;
}

export function StatusBreakdownBar({
  title,
  subtitle,
  segments,
  totalLabel = 'الإجمالي',
}: StatusBreakdownBarProps) {
  const isClient = useIsClient();
  const total = segments.reduce((sum, seg) => sum + seg.count, 0);
  const nonZeroSegments = segments.filter((seg) => seg.count > 0);
  const chartData =
    total > 0 ? nonZeroSegments : [{ label: 'فارغ', count: 1, color: '#ECEFF6' }];

  return (
    <section className="rounded-2xl bg-brand-card border border-brand-border/75 p-5 sm:p-6 shadow-[0_1px_3px_rgba(23,23,42,0.03)] space-y-5 font-almarai text-right h-full flex flex-col justify-between">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-brand-bg border border-brand-border/80 text-brand-dark flex items-center justify-center shrink-0 mt-0.5">
            <PieChartIcon className="w-4 h-4 text-brand-muted" strokeWidth={2} />
          </div>
          <div>
            <h3 className="text-[15px] font-bold text-brand-dark m-0 leading-snug">{title}</h3>
            {subtitle && <p className="text-xs text-brand-muted mt-0.5 m-0">{subtitle}</p>}
          </div>
        </div>
      </div>

      {/* Donut Chart + Balanced Legend */}
      <div className="flex flex-col sm:flex-row items-center gap-5 flex-1">
        {/* Ring Container */}
        <div className="relative w-36 h-36 shrink-0" dir="ltr">
          {!isClient ? (
            <div className="w-full h-full rounded-full bg-brand-bg animate-pulse" />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={chartData}
                  dataKey="count"
                  nameKey="label"
                  cx="50%"
                  cy="50%"
                  innerRadius={44}
                  outerRadius={64}
                  paddingAngle={total > 0 && nonZeroSegments.length > 1 ? 3 : 0}
                  cornerRadius={5}
                  stroke="none"
                  isAnimationActive={false}
                >
                  {chartData.map((entry) => (
                    <Cell key={entry.label} fill={entry.color} />
                  ))}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
          )}
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="text-xl font-extrabold text-brand-dark tabular-nums leading-none">
              {total}
            </span>
            <span className="text-[10px] font-medium text-brand-muted mt-1">{totalLabel}</span>
          </div>
        </div>

        {/* Spacious Legend Rows with Subtle Fill Track */}
        <ul className="m-0 p-0 list-none space-y-3 text-xs flex-1 w-full">
          {segments.map((seg) => {
            const pct = total > 0 ? Math.round((seg.count / total) * 100) : 0;
            return (
              <li key={seg.label} className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: seg.color }}
                      aria-hidden="true"
                    />
                    <span className="font-medium text-brand-dark truncate">{seg.label}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 tabular-nums">
                    <span className="font-bold text-brand-dark">{seg.count}</span>
                    <span className="text-[11px] text-brand-muted w-8 text-left">{pct}%</span>
                  </div>
                </div>
                <div className="h-1.5 w-full rounded-full bg-brand-bg overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${pct}%`,
                      backgroundColor: seg.color,
                      opacity: 0.78,
                    }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

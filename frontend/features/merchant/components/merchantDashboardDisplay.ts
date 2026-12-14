import type {
  DashboardSalesChartPoint,
  DashboardSalesOverview,
  MerchantDashboardPeriod,
} from '../schemas/merchant.schemas';

export const MERCHANT_DASHBOARD_PERIODS: Array<{ value: MerchantDashboardPeriod; label: string }> = [
  { value: 'today', label: 'اليوم' },
  { value: 'last7Days', label: 'آخر 7 أيام' },
  { value: 'last30Days', label: 'آخر 30 يومًا' },
  { value: 'thisMonth', label: 'هذا الشهر' },
];

const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

function dateKeyInTimezone(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function nextDayKey(dayKey: string): string {
  const [year, month, day] = dayKey.split('-').map(Number);
  const next = new Date(Date.UTC(year, month - 1, day + 1));
  return next.toISOString().slice(0, 10);
}

/**
 * The backend only returns sales buckets that contain delivered orders.
 * Fill the missing local days so a daily chart starts and ends on the
 * selected range instead of compressing time.
 */
export function fillDailySalesChart(
  sales: DashboardSalesOverview | undefined,
): DashboardSalesChartPoint[] {
  const chart = sales?.chart ?? [];
  const range = sales?.range;
  if (!range) return chart;

  const byPeriod = new Map(chart.map((point) => [point.period, point]));
  const timeZone = range.timezone || 'Asia/Hebron';
  const startKey = dateKeyInTimezone(new Date(range.start), timeZone);
  const endKey = dateKeyInTimezone(new Date(range.endExclusive), timeZone);
  if (!DAY_KEY.test(startKey) || !DAY_KEY.test(endKey) || startKey > endKey) return chart;

  const points: DashboardSalesChartPoint[] = [];
  let current = startKey;
  // Defensive bound: backend custom ranges are capped at 366 days.
  for (let i = 0; current < endKey && i < 366; i += 1) {
    points.push(byPeriod.get(current) ?? { period: current, sales: 0, orders: 0 });
    current = nextDayKey(current);
  }
  return points;
}

export function salesChartLabel(period: string): string {
  if (DAY_KEY.test(period)) {
    const date = new Date(`${period}T12:00:00`);
    if (!Number.isNaN(date.getTime())) {
      return date.toLocaleDateString('ar-EG', { day: 'numeric', month: 'numeric' });
    }
    return period;
  }
  if (/^\d{4}-W\d{2}$/.test(period)) return `أسبوع ${period.slice(-2)}`;
  if (/^\d{4}-\d{2}$/.test(period)) {
    const date = new Date(`${period}-02T12:00:00`);
    if (!Number.isNaN(date.getTime())) {
      return date.toLocaleDateString('ar-EG', { month: 'long', year: 'numeric' });
    }
  }
  return period;
}

export function formatSalesGrowth(growthPercentage: number | null | undefined): string {
  if (growthPercentage === null || growthPercentage === undefined || !Number.isFinite(growthPercentage)) {
    return 'لا مقارنة سابقة';
  }
  const sign = growthPercentage > 0 ? '+' : '';
  const value = Number.isInteger(growthPercentage)
    ? String(growthPercentage)
    : growthPercentage.toFixed(1).replace(/\.0$/, '');
  return `${sign}${value}%`;
}

export function pendingOrdersBadgeLabel(count: number): string {
  if (!Number.isFinite(count) || count <= 0) return '';
  return count > 99 ? '99+' : String(Math.floor(count));
}

/**
 * The sidebar badge is an unread indicator, not the live pending total:
 * orders created after the merchant last opened the orders page.
 * With no seen marker yet, every current pending order counts as unseen.
 */
export function countUnseenPendingOrders(
  pendingOrders: Array<{ createdAt?: string }>,
  totalPending: number,
  lastSeenAt: string | null,
): number {
  const total = Number.isFinite(totalPending) && totalPending > 0 ? Math.floor(totalPending) : 0;
  if (!lastSeenAt) return total;
  const seenTime = new Date(lastSeenAt).getTime();
  if (Number.isNaN(seenTime)) return total;
  return pendingOrders.filter((order) => {
    const createdTime = order.createdAt ? new Date(order.createdAt).getTime() : Number.NaN;
    return Number.isFinite(createdTime) && createdTime > seenTime;
  }).length;
}

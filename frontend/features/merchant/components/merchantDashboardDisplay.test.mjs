import test from 'node:test';
import assert from 'node:assert/strict';
import {
  countUnseenPendingOrders,
  fillDailySalesChart,
  formatSalesGrowth,
  pendingOrdersBadgeLabel,
  salesChartLabel,
} from './merchantDashboardDisplay.ts';

const sales = (chart, start = '2026-01-01T00:00:00.000Z', end = '2026-01-04T00:00:00.000Z') => ({
  range: { period: 'last7Days', start, endExclusive: end, timezone: 'UTC' },
  totalSales: 30,
  completedOrders: 3,
  averageOrderValue: 10,
  previousPeriodSales: 20,
  growthPercentage: 50,
  todaySales: 10,
  thisWeekSales: 20,
  thisMonthSales: 30,
  chart,
  basis: 'Order subtotal for delivered store orders',
});

test('daily chart fills missing days inside the selected range only', () => {
  const filled = fillDailySalesChart(sales([
    { period: '2026-01-01', sales: 10, orders: 1 },
    { period: '2026-01-03', sales: 20, orders: 2 },
  ]));
  assert.deepEqual(filled, [
    { period: '2026-01-01', sales: 10, orders: 1 },
    { period: '2026-01-02', sales: 0, orders: 0 },
    { period: '2026-01-03', sales: 20, orders: 2 },
  ]);
});

test('missing sales range falls back to returned chart buckets', () => {
  const chart = [{ period: '2026-W01', sales: 5, orders: 1 }];
  assert.deepEqual(fillDailySalesChart({ chart }), chart);
  assert.deepEqual(fillDailySalesChart(undefined), []);
});

test('growth and pending badge labels stay merchant-readable', () => {
  assert.equal(formatSalesGrowth(null), 'لا مقارنة سابقة');
  assert.equal(formatSalesGrowth(50), '+50%');
  assert.equal(formatSalesGrowth(-12.5), '-12.5%');
  assert.equal(formatSalesGrowth(0), '0%');
  assert.equal(pendingOrdersBadgeLabel(0), '');
  assert.equal(pendingOrdersBadgeLabel(7), '7');
  assert.equal(pendingOrdersBadgeLabel(120), '99+');
});

test('unseen pending badge counts only orders newer than the last orders-page visit', () => {
  const pending = [
    { createdAt: '2026-01-03T10:00:00.000Z' },
    { createdAt: '2026-01-02T10:00:00.000Z' },
    { createdAt: '2026-01-01T10:00:00.000Z' },
  ];
  assert.equal(countUnseenPendingOrders(pending, 3, null), 3);
  assert.equal(countUnseenPendingOrders(pending, 3, '2026-01-02T12:00:00.000Z'), 1);
  assert.equal(countUnseenPendingOrders(pending, 3, '2026-01-03T12:00:00.000Z'), 0);
  assert.equal(countUnseenPendingOrders(pending, 3, 'invalid-date'), 3);
});

test('chart labels cover day, week and month buckets', () => {
  assert.ok(salesChartLabel('2026-01-03').includes('/'));
  assert.equal(salesChartLabel('2026-W02'), 'أسبوع 02');
  assert.notEqual(salesChartLabel('2026-01'), '2026-01');
  assert.ok(salesChartLabel('2026-01').length > 3);
});

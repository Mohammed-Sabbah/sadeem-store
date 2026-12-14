import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canApologizeForItem,
  orderDeliverySection,
  orderFinancialDisplay,
  orderSummary,
  restaurantActionsForStatus,
} from './merchantOrderDisplay.ts';

const contaminatedOrder = {
  _id: '507f1f77bcf86cd799439011',
  orderNumber: 'DEMO-REST-1001',
  orderGroupId: '507f1f77bcf86cd799439012',
  storeId: { _id: '507f1f77bcf86cd799439013', name: 'مطعم', storeType: 'restaurant' },
  // Even if a payload still carried contact/payment fields, the seller-facing
  // view models below must not surface them (backend also strips them).
  userId: { _id: '507f1f77bcf86cd799439014', name: 'زبون تجريبي', phoneNumber: '0599000111' },
  deliveryPhone: '0598222333',
  deliveryAddress: 'شارع fallback',
  deliveryAddressDetails: { region: 'gaza', city: 'rimal', detailedAddress: 'عمارة النور، شقة 3' },
  paymentStatus: 'paid',
  status: 'pending',
  storeType: 'restaurant',
  subtotal: 20,
  createdAt: '2026-12-13T10:00:00.000Z',
  updatedAt: '2026-12-13T10:00:00.000Z',
  items: [
    { _id: 'i1', productId: 'p1', variantId: 'v1', productTitle: 'بيتزا', unitPrice: 20, quantity: 1, subtotal: 20, status: 'active' },
  ],
};

test('financial display uses valid snapshot values and suppresses cancelled and missing snapshots', () => {
  const financialSnapshot = { commissionPercentage: 5, commissionAmount: 1, storeNetEarnings: 19, financiallyProcessedAt: null };
  assert.deepEqual(orderFinancialDisplay({ ...contaminatedOrder, financialSnapshot }), { rate: 5, commission: 1, net: 19, pending: true });
  assert.equal(orderFinancialDisplay({ ...contaminatedOrder, financialSnapshot: { ...financialSnapshot, financiallyProcessedAt: '2026-12-13' } }).pending, false);
  assert.equal(orderFinancialDisplay({ ...contaminatedOrder, status: 'cancelled', financialSnapshot }), null);
  assert.equal(orderFinancialDisplay(contaminatedOrder), null);
  assert.equal(orderFinancialDisplay({ ...contaminatedOrder, financialSnapshot: { ...financialSnapshot, storeNetEarnings: NaN } }), null);
});

test('seller delivery section shows recipient and address without phone or payment', () => {
  const section = orderDeliverySection(contaminatedOrder);
  assert.deepEqual(Object.keys(section).sort(), ['area', 'detailed', 'recipient']);
  assert.equal(section.recipient, 'زبون تجريبي');
  assert.equal(section.detailed, 'عمارة النور، شقة 3');
  assert.match(section.area, /غزة/);
  assert.match(section.area, /الرمال/);
  const serialized = JSON.stringify(section);
  assert.equal(serialized.includes('0599000111'), false);
  assert.equal(serialized.includes('0598222333'), false);
  assert.equal(serialized.includes('مدفوع'), false);
});

test('order summary has status, items and date but never payment status', () => {
  const summary = orderSummary(contaminatedOrder);
  assert.match(summary, /بانتظار التجهيز/);
  assert.match(summary, /صنف واحد/);
  assert.equal(summary.includes('مدفوع'), false);
  assert.equal(summary.includes('0598'), false);
  assert.equal(summary.includes('0599'), false);
});

test('restaurant actions follow order status', () => {
  assert.deepEqual(restaurantActionsForStatus('pending'), ['accept', 'cancel']);
  assert.deepEqual(restaurantActionsForStatus('preparing'), ['ready']);
  for (const status of ['ready', 'collecting', 'collected', 'in_delivery', 'delivered', 'cancelled']) {
    assert.deepEqual(restaurantActionsForStatus(status), [], status);
  }
});

test('item apology is only available for active items on pending orders', () => {
  assert.equal(canApologizeForItem('pending', 'active'), true);
  assert.equal(canApologizeForItem('pending', 'inActive'), false);
  assert.equal(canApologizeForItem('preparing', 'active'), false);
  assert.equal(canApologizeForItem('delivered', 'active'), false);
  assert.equal(canApologizeForItem('cancelled', 'active'), false);
});

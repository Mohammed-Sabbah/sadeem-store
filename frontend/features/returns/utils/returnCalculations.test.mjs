import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildReturnWhatsAppMessage,
  computeReturnFinancialPreview,
  formatVariantText,
  getItemReturnAvailability,
  getReturnEligibility,
  getReturnTimelineSteps,
} from './returnCalculations.core.mjs';

test('computeReturnFinancialPreview mirrors merchant-fault 70/0 return split', () => {
  const res = computeReturnFinancialPreview({
    type: 'return',
    faultParty: 'merchant',
    liabilityParty: 'merchant',
    netPaidItemsAmount: 90,
    grossItemsAmount: 100,
    baseDeliveryFee: 15,
    commissionPercentage: 7,
  });

  assert.equal(res.driverDeliveryShare, 10.5);
  assert.equal(res.platformDeliveryShare, 0);
  assert.equal(res.customerDeliveryDeduction, 0);
  assert.equal(res.merchantDeliveryDeduction, 10.5);
  assert.equal(res.customerRefundAmount, 90);
  assert.equal(res.customerOwes, 0);
  assert.equal(res.platformCommissionReversed, 7);
  assert.equal(res.storeNetDeduction, 103.5);
});

test('computeReturnFinancialPreview handles platform-funded compensation cleanly', () => {
  const res = computeReturnFinancialPreview({
    type: 'compensation',
    liabilityParty: 'platform',
    compensationAmount: 20,
  });

  assert.equal(res.customerRefundAmount, 20);
  assert.equal(res.storeNetDeduction, 0);
  assert.equal(res.driverDeliveryShare, 0);
});

test('computeReturnFinancialPreview offsets negative exchange price difference against customer delivery fee', () => {
  const res = computeReturnFinancialPreview({
    type: 'exchange',
    faultParty: 'customer',
    netPaidItemsAmount: 100,
    grossItemsAmount: 100,
    exchangeNewItemsAmount: 90,
    baseDeliveryFee: 15,
  });

  assert.equal(res.exchangePriceDifference, -10);
  assert.equal(res.customerDeliveryDeduction, 15);
  assert.equal(res.customerOwes, 5);
  assert.equal(res.customerRefundAmount, 0);
});

test('getReturnEligibility respects platform toggle, restaurant exclusion, and dynamic window hours', () => {
  const nowMs = Date.parse('2026-12-28T12:00:00.000Z');
  const generalFresh = {
    _id: 'ord-1',
    status: 'delivered',
    storeType: 'general',
    deliveredAt: '2026-12-27T18:00:00.000Z',
    items: [],
  };
  const generalExpired = {
    _id: 'ord-2',
    status: 'delivered',
    storeType: 'general',
    deliveredAt: '2026-12-26T08:00:00.000Z',
    items: [],
  };
  const restaurantOrder = {
    _id: 'ord-3',
    status: 'delivered',
    storeType: 'restaurant',
    deliveredAt: '2026-12-28T11:30:00.000Z',
    items: [],
  };

  const result = getReturnEligibility({
    orders: [generalFresh, generalExpired, restaurantOrder],
    settings: { returnsEnabled: true, returnWindowHours: 24 },
    nowMs,
  });

  assert.equal(result.isDisabledByPlatform, false);
  assert.equal(result.eligibleOrders.length, 1);
  assert.equal(result.eligibleOrders[0]._id, 'ord-1');
  assert.equal(result.expiredOrders.length, 1);
  assert.equal(result.expiredOrders[0]._id, 'ord-2');
  assert.equal(result.restaurantExcludedOnly, false);
});

test('getItemReturnAvailability falls back to variantId when order items have no _id ({ _id: false } schema)', () => {
  const realOrder = {
    _id: 'ord-real-1',
    items: [
      { productId: 'p1', variantId: 'var-101', productTitle: 'حذاء', quantity: 2, unitPrice: 50, status: 'active' },
      { productId: 'p2', variantId: 'var-202', productTitle: 'حقيبة', quantity: 1, unitPrice: 70, status: 'inActive' },
    ],
  };

  const availability = getItemReturnAvailability(realOrder, []);
  assert.equal(availability.length, 1);
  assert.equal(availability[0].itemId, 'var-101');
  assert.equal(availability[0].remainingEligibleQty, 2);
});

test('buildReturnWhatsAppMessage includes order reference and general delivered stores', () => {
  const msg = buildReturnWhatsAppMessage({
    orderGroupId: '667788990011223344556677',
    remainingLabel: 'متبقي 20 ساعة',
    subOrders: [
      {
        _id: '66778899001122334455aaaa',
        orderNumber: 'ORD-105',
        status: 'delivered',
        storeType: 'general',
        storeId: { name: 'متجر النور' },
        items: [{ productTitle: 'جاكيت شتوي', quantity: 1, status: 'active' }],
      },
    ],
  });

  assert.match(msg, /44556677/);
  assert.match(msg, /متجر النور/);
  assert.match(msg, /جاكيت شتوي/);
});

test('getReturnTimelineSteps renders clean 3-step summary for completed settlements', () => {
  const steps = getReturnTimelineSteps({
    _id: 'r1',
    returnNumber: 'RET-2026-XYZ',
    type: 'compensation',
    status: 'completed',
    adminDecision: { faultParty: 'platform', note: 'تعويض عن التأخير', decidedAt: '2026-12-28T11:00:00.000Z' },
    settledAt: '2026-12-28T11:00:00.000Z',
    createdAt: '2026-12-28T11:00:00.000Z',
  });

  assert.equal(steps.length, 3);
  assert.equal(steps[0].state, 'completed');
  assert.equal(steps[1].note, 'تعويض عن التأخير');
  assert.equal(steps[2].state, 'completed');
});

test('formatVariantText formats serialized JSON attributes cleanly', () => {
  assert.equal(formatVariantText('{"اللون":"أزرق","المقاس":"XL"}'), 'اللون: أزرق · المقاس: XL');
  assert.equal(formatVariantText('أحمر - كبير'), 'أحمر - كبير');
});

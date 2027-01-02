import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const source = readFileSync(new URL('./jawwalPayRecovery.ts', import.meta.url), 'utf8');
const code = ts.transpileModule(source, {
  compilerOptions: { module: 1, target: 9 },
}).outputText;

function loadWindowHarness() {
  const data = new Map();
  const window = {
    sessionStorage: {
      getItem: (key) => data.get(key) ?? null,
      setItem: (key, value) => data.set(key, value),
      removeItem: (key) => data.delete(key),
    },
  };
  const exports = {};
  vm.runInNewContext(code, { exports, window });
  return { exports, data };
}

test('Jawwal pending checkout survives as payment ID and idempotency context', () => {
  const { exports, data } = loadWindowHarness();
  const record = {
    payload: {
      ownerId: '64b000000000000000000001',
      cartRevision: 3,
      customerNote: 'بدون بصل 🍔\nSeparate bags',
      expectedSubtotal: 50,
      orderTiming: 'scheduled', scheduledAt: new Date(Date.now() + 60000).toISOString(),
      items: [{ variantId: '64b000000000000000000002', quantity: 1 }],
      deliveryAddress: {
        region: 'gaza',
        city: 'rimal',
        detailedAddress: 'شارع 1',
      },
      deliveryPhone: '0591234567',
      jawwalMobile: '0591234567',
      paymentMethod: 'jawwalpay',
    },
    idempotencyKey: 'checkout-key-123',
    paymentId: '64b000000000000000000003',
  };
  exports.saveJawwalPendingCheckout(record);
  assert.equal(exports.loadJawwalPendingCheckout().paymentId, record.paymentId);
  assert.equal(exports.loadJawwalPendingCheckout().idempotencyKey, record.idempotencyKey);
  record.payload.couponCode = 'AHMAD';
  record.payload.expectedTotalAmount = 49.95;
  exports.saveJawwalPendingCheckout(record);
  const restored = exports.loadJawwalPendingCheckout();
  assert.equal(restored.payload.customerNote, record.payload.customerNote);
  assert.equal(restored.payload.couponCode, 'AHMAD');
  assert.equal(restored.payload.orderTiming, 'scheduled');
  assert.equal(restored.payload.scheduledAt, record.payload.scheduledAt);
  assert.equal(restored.payload.expectedTotalAmount, 49.95);
  assert.equal(restored.idempotencyKey, record.idempotencyKey);
  exports.clearJawwalPendingCheckout();
  assert.equal(data.size, 0);
});

test('Jawwal poll and cancellation helpers follow backend state', () => {
  const { exports } = loadWindowHarness();
  for (const status of ['pending', 'otp_sent', 'otp_rejected', 'paid_pending_order', 'unknown']) {
    assert.equal(exports.isJawwalPollable(status), true);
  }
  for (const status of ['paid', 'failed', 'cancelled']) {
    assert.equal(exports.isJawwalPollable(status), false);
    assert.equal(exports.isJawwalTerminal(status), true);
  }
  assert.equal(exports.canCancelJawwalPayment('otp_sent'), true);
  assert.equal(exports.canCancelJawwalPayment('otp_rejected'), true);
  assert.equal(exports.canCancelJawwalPayment('unknown'), false);
  assert.equal(exports.canCancelJawwalPayment('paid_pending_order'), false);
  for (const status of ['pending', 'paid_pending_order', 'unknown']) {
    assert.equal(exports.shouldAutoPollJawwalPayment(status), true);
  }
  for (const status of ['otp_sent', 'otp_rejected', 'paid', 'failed', 'cancelled']) {
    assert.equal(exports.shouldAutoPollJawwalPayment(status), false);
  }
});

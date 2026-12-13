import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MERCHANT_ORDER_DETAIL_REFETCH_INTERVAL_MS,
  MERCHANT_ORDER_LIST_REFETCH_INTERVAL_MS,
  merchantOrderDetailRefetchInterval,
  merchantOrderListRefetchInterval,
} from './merchantOrderPolling.ts';

test('merchant order polling intervals are 15 seconds', () => {
  assert.equal(MERCHANT_ORDER_LIST_REFETCH_INTERVAL_MS, 15_000);
  assert.equal(MERCHANT_ORDER_DETAIL_REFETCH_INTERVAL_MS, 15_000);
});

test('list polling pauses while the tab is hidden', () => {
  assert.equal(merchantOrderListRefetchInterval('hidden'), false);
  assert.equal(merchantOrderListRefetchInterval('visible'), 15_000);
  assert.equal(merchantOrderListRefetchInterval(undefined), 15_000);
});

test('detail polling pauses hidden and stops for terminal orders', () => {
  assert.equal(merchantOrderDetailRefetchInterval('pending', 'hidden'), false);
  assert.equal(merchantOrderDetailRefetchInterval('delivered', 'visible'), false);
  assert.equal(merchantOrderDetailRefetchInterval('cancelled', 'visible'), false);
  assert.equal(merchantOrderDetailRefetchInterval('preparing', 'visible'), 15_000);
  assert.equal(merchantOrderDetailRefetchInterval(undefined, undefined), 15_000);
});

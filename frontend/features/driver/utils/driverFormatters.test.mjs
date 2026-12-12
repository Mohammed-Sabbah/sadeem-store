import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canReportUnavailableItem,
  canStartTask,
  formatMoney,
  formatShortId,
  hasPendingPickupConfirm,
  requiresOrderGroupIdForCompletion,
  requiresPickupConfirm,
  requiresVerificationCode,
} from './driverFormatters.ts';

function makeTask(overrides = {}) {
  return {
    _id: '675f1a2b3c4d5e6f7a8b9c0d',
    type: 'LOCAL_DELIVERY',
    origins: [],
    destinations: [],
    items: [
      {
        orderId: '675f1a2b3c4d5e6f7a8b9c01',
        legId: '675f1a2b3c4d5e6f7a8b9c02',
        origin: { kind: 'STORE', regionId: 'region-a', storeId: 's1', hubId: null },
        destination: { kind: 'CUSTOMER', regionId: 'region-a', storeId: null, hubId: null },
        outcome: 'pending',
        pickedUpAt: null,
        driverEarning: 10,
      },
    ],
    driverEarning: 10,
    driverId: 'd1',
    status: 'assigned',
    assignedAt: '2026-12-10T10:00:00.000Z',
    startedAt: null,
    completedAt: null,
    cancelledAt: null,
    failedAt: null,
    failureReason: null,
    cancellationReason: null,
    createdAt: '2026-12-10T09:55:00.000Z',
    updatedAt: '2026-12-10T10:00:00.000Z',
    ...overrides,
  };
}

test('formatMoney and formatShortId format driver values cleanly', () => {
  assert.equal(formatMoney(15), '15 ₪');
  assert.equal(formatMoney(15.5), '15.50 ₪');
  assert.equal(formatShortId('675f1a2b3c4d5e6f7a8b9c0d'), '#8B9C0D');
});

test('LOCAL_DELIVERY requires pickup confirmation before completion', () => {
  const localTask = makeTask({ type: 'LOCAL_DELIVERY', status: 'inprogress' });
  assert.equal(requiresPickupConfirm(localTask), true);
  assert.equal(hasPendingPickupConfirm(localTask), true);
  assert.equal(requiresVerificationCode(localTask), false);
  assert.equal(requiresOrderGroupIdForCompletion(localTask), true);

  const pickedUpTask = makeTask({
    type: 'LOCAL_DELIVERY',
    status: 'inprogress',
    items: [{ ...localTask.items[0], pickedUpAt: '2026-12-10T10:15:00.000Z' }],
  });
  assert.equal(hasPendingPickupConfirm(pickedUpTask), false);
});

test('COLLECTING, HUB_TRANSFER, and FINAL_DELIVERY verification rules match backend', () => {
  const collecting = makeTask({ type: 'COLLECTING', status: 'inprogress' });
  assert.equal(requiresVerificationCode(collecting), true);
  assert.equal(requiresOrderGroupIdForCompletion(collecting), false);
  assert.equal(canReportUnavailableItem(collecting), true);

  const transfer = makeTask({ type: 'HUB_TRANSFER', status: 'inprogress' });
  assert.equal(requiresVerificationCode(transfer), true);
  assert.equal(requiresOrderGroupIdForCompletion(transfer), false);
  assert.equal(canReportUnavailableItem(transfer), false);

  const finalTask = makeTask({ type: 'FINAL_DELIVERY', status: 'inprogress' });
  assert.equal(requiresVerificationCode(finalTask), true);
  assert.equal(requiresOrderGroupIdForCompletion(finalTask), true);
  assert.equal(canReportUnavailableItem(finalTask), false);

  const restaurantTask = makeTask({ type: 'RESTAURANT_DIRECT', status: 'inprogress' });
  assert.equal(requiresVerificationCode(restaurantTask), true);
  assert.equal(requiresOrderGroupIdForCompletion(restaurantTask), true);
  assert.equal(canReportUnavailableItem(restaurantTask), false);
});

test('canStartTask is true only when task status is assigned', () => {
  assert.equal(canStartTask(makeTask({ status: 'assigned' })), true);
  assert.equal(canStartTask(makeTask({ status: 'inprogress' })), false);
  assert.equal(canStartTask(makeTask({ status: 'completed' })), false);
});

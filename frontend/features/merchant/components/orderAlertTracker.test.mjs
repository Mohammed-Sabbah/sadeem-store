import test from 'node:test';
import assert from 'node:assert/strict';
import { createOrderAlertTracker } from './orderAlertTracker.ts';

const row = n => ({ _id: String(n), createdAt: new Date(n * 1000).toISOString() });

test('existing pending orders and older rows do not ring on mount or refresh', () => {
  const tracker = createOrderAlertTracker();
  assert.deepEqual(tracker.observe([row(3), row(2)]), []);
  assert.deepEqual(tracker.observe([row(2), row(1)]), []);
  assert.deepEqual(tracker.observe([row(5), row(4)]), ['5', '4']);
  assert.deepEqual(tracker.observe([row(5), row(4)]), []);
});

test('push and polling share deduplication in either order', () => {
  const tracker = createOrderAlertTracker();
  tracker.observe([]);
  assert.equal(tracker.accept('1'), true);
  assert.deepEqual(tracker.observe([row(2), row(1)]), ['2']);
  assert.equal(tracker.accept('2'), false);
  assert.equal(tracker.accept('1'), false);
});

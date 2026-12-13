import test from 'node:test';
import assert from 'node:assert/strict';
import { parseOrderListParams } from './orderListParams.ts';

test('server query and return state retain supported filters and pagination', () => {
  const result = parseOrderListParams('status=pending&search=%20shirt%20&page=2&from=home');
  assert.equal(result.apiQuery, 'page=2&limit=10&status=pending&search=shirt');
  assert.equal(result.normalized, 'status=pending&search=shirt&page=2&from=home');
});

test('grouped status is passed to the seller endpoint', () => {
  const result = parseOrderListParams('status=open&page=2');
  assert.equal(result.validStatus, true);
  assert.equal(new URLSearchParams(result.apiQuery).get('status'), 'open');
  assert.equal(result.page, 2);
  assert.equal(parseOrderListParams('status=delivered').validStatus, true);
  assert.equal(parseOrderListParams('status=cancelled').validStatus, true);
  assert.equal(parseOrderListParams('status=invalid').validStatus, false);
});

test('invalid page and long search are normalized before a request', () => {
  const result = parseOrderListParams(`page=1000001&search=${'x'.repeat(110)}`);
  assert.equal(result.page, 1);
  assert.equal(result.search.length, 100);
  assert.equal(new URLSearchParams(result.normalized).has('page'), false);
  assert.equal(new URLSearchParams(result.apiQuery).get('limit'), '10');
});

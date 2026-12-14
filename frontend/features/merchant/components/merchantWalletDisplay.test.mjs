import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatWalletAmount,
  parseWalletListParams,
  relatedOrderLabel,
  transactionStatusLabels,
  transactionTypeLabels,
  walletDateTime,
  walletTransactionSign,
  walletTransactionPresentation,
} from './merchantWalletDisplay.ts';

const tx = (type, amount = 10) => ({ _id: 't1', type, status: 'approved', amount, createdAt: '2026-12-13T10:00:00.000Z' });

test('cancelled amounts are neutral and completed commission is informational', () => {
  for (const type of ['store_earning', 'store_payout']) {
    const display = walletTransactionPresentation({ ...tx(type), status: 'cancelled' });
    assert.equal(display.sign, '');
    assert.equal(display.tone, 'cancelled');
    assert.doesNotMatch(display.amount, /^[+-]/);
    assert.equal(display.status, 'ملغاة');
  }
  assert.equal(walletTransactionPresentation({ ...tx('platform_commission'), status: 'completed' }).status, 'مكتملة');
  assert.equal(walletTransactionPresentation({ ...tx('store_earning'), status: 'completed' }).status, 'أُضيف للمتاح');
});

test('transaction signs follow money direction', () => {
  assert.equal(walletTransactionSign('store_earning'), '+');
  assert.equal(walletTransactionSign('store_order_amount'), '+');
  assert.equal(walletTransactionSign('store_payout'), '-');
  assert.equal(walletTransactionSign('store_earning_refund'), '-');
  assert.equal(walletTransactionSign('store_order_refund'), '-');
  assert.equal(walletTransactionSign('platform_commission'), '');
  assert.equal(walletTransactionSign('platform_commission_refund'), '');
  assert.match(formatWalletAmount(tx('store_payout', 150)), /^-/);
  assert.match(formatWalletAmount(tx('store_earning', 88)), /^\+/);
});

test('labels cover every store transaction type used by the ledger', () => {
  for (const type of ['store_earning', 'store_payout', 'store_earning_refund', 'platform_commission', 'platform_commission_refund', 'store_order_amount', 'store_order_refund']) {
    assert.ok(transactionTypeLabels[type], type);
  }
  assert.equal(transactionStatusLabels.pending, 'بانتظار التسليم');
  assert.equal(transactionStatusLabels.completed, 'أُضيف للمتاح');
  assert.equal(transactionStatusLabels.partially_refund, 'استُرد جزء منها');
});

test('related order label prefers orderNumber and falls back to short id', () => {
  assert.equal(relatedOrderLabel({ _id: '507f1f77bcf86cd799439011', orderNumber: 'DEMO-1' }), 'DEMO-1');
  assert.equal(relatedOrderLabel({ _id: '507f1f77bcf86cd799439011' }), '#99439011');
  assert.equal(relatedOrderLabel(null), '');
});

test('wallet dates use Asia/Hebron and tolerate invalid values', () => {
  const { date, time } = walletDateTime('2026-12-13T10:00:00.000Z');
  assert.match(date, /٢٠٢٦/);
  assert.ok(time.length > 0);
  assert.deepEqual(walletDateTime('not-a-date'), { date: '—', time: '' });
});

test('history params build a paged desc query and normalize type/page', () => {
  const result = parseWalletListParams('type=store_payout&page=2&from=home');
  assert.equal(result.validType, true);
  assert.equal(result.type, 'store_payout');
  assert.equal(result.page, 2);
  assert.equal(result.apiQuery, 'page=2&limit=10&sortOrder=desc&type=store_payout');
  assert.equal(result.normalized, 'type=store_payout&page=2&from=home');
  assert.equal(parseWalletListParams('type=deposit').validType, false);
  assert.equal(parseWalletListParams('page=0').page, 1);
  assert.equal(parseWalletListParams('').apiQuery, 'page=1&limit=10&sortOrder=desc');
});

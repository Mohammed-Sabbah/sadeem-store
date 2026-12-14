import test from 'node:test';
import assert from 'node:assert/strict';
import {
  findDuplicatePayoutAccount,
  maskedAccountNumber,
  parsePayoutAccounts,
  payoutAccountsStorageKey,
  serializePayoutAccounts,
  savePayoutAccounts,
  validatePayoutAccountInput,
} from './merchantPayoutAccounts.ts';

const account = (overrides = {}) => ({
  transferProvider: 'jawwalpay',
  accountName: 'محمد تجريبي',
  accountNumber: '0599 000 111',
  ...overrides,
});

test('storage failure is reported instead of claiming the account was saved', () => {
  assert.equal(savePayoutAccounts({ setItem() { throw new Error('quota'); } }, 'store', [account()]), false);
  let saved;
  assert.equal(savePayoutAccounts({ setItem(key, value) { saved = { key, value }; } }, 'store', [account()]), true);
  assert.equal(saved.key, payoutAccountsStorageKey('store'));
  assert.deepEqual(parsePayoutAccounts(saved.value), [account({ accountNumber: '0599 000 111' })]);
});

test('validation requires name and number and rejects same-provider duplicates', () => {
  assert.equal(validatePayoutAccountInput(account({ accountName: ' ' }), []), 'أدخل اسم صاحب الحساب.');
  assert.equal(validatePayoutAccountInput(account(), []), null);
  assert.match(validatePayoutAccountInput(account({ accountNumber: '' }), []), /رقم المحفظة/);
  assert.equal(validatePayoutAccountInput(account({ transferProvider: 'palestine', accountNumber: '' }), []), 'أدخل رقم الحساب البنكي.');
  const saved = [account()];
  assert.equal(findDuplicatePayoutAccount(saved, account({ accountNumber: '0599000111' })), true);
  assert.equal(findDuplicatePayoutAccount(saved, account({ accountNumber: '0599000111' }), 0), false);
  assert.equal(findDuplicatePayoutAccount(saved, account({ transferProvider: 'palpay' })), false);
  assert.equal(validatePayoutAccountInput(account({ accountNumber: '0599000111' }), saved), 'هذا الحساب مضاف من قبل لدى نفس الجهة.');
});

test('storage round-trip keeps only valid provider accounts', () => {
  const accounts = [account(), account({ transferProvider: 'palestine', accountNumber: ' IBAN-123 ' })];
  const parsed = parsePayoutAccounts(serializePayoutAccounts(accounts));
  assert.equal(parsed.length, 2);
  assert.equal(parsed[1].accountNumber, 'IBAN-123');
  assert.deepEqual(parsePayoutAccounts(null), []);
  assert.deepEqual(parsePayoutAccounts('not json'), []);
  assert.deepEqual(parsePayoutAccounts('{"x":1}'), []);
  assert.deepEqual(parsePayoutAccounts(JSON.stringify([{ transferProvider: 'unknown', accountName: 'x', accountNumber: '1' }, { transferProvider: 'palpay', accountName: '', accountNumber: '1' }])), []);
});

test('masked number shows last four and storage key is store scoped', () => {
  assert.equal(maskedAccountNumber('0599000111'), '•••• 0111');
  assert.equal(payoutAccountsStorageKey('store-1'), 'sadeem-merchant-payout-accounts:store-1');
});

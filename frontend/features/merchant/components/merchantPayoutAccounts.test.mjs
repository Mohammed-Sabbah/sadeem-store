import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import ts from 'typescript';
import {
  findDuplicatePayoutAccount,
  maskedAccountNumber,
  parsePayoutAccounts,
  payoutAccountsStorageKey,
  validatePayoutAccountInput,
} from './merchantPayoutAccounts.ts';

const account = (overrides = {}) => ({
  transferProvider: 'jawwalpay',
  accountName: 'محمد تجريبي',
  accountNumber: '0599 000 111',
  ...overrides,
});

test('private reads check the store and saving requires a confirmed next revision', async () => {
  const source = readFileSync(new URL('../../../shared/lib/storePayoutAccounts.ts', import.meta.url), 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  const require = createRequire(import.meta.url);
  const api = {};
  const paths = [];
  const input = { storeId: 's1', revision: 0, accounts: [account()] };
  let reply = input;
  const transport = {
    getOrThrow: async path => { paths.push(path); return reply; },
    patchOrThrow: async (path, data) => { paths.push(path); assert.equal(data, input); return reply; },
  };
  vm.runInNewContext(code, { exports: api, require: path => path === './coreApi' ? transport : require(path) });
  assert.equal((await api.getStorePayoutAccounts('s1')).revision, 0);
  assert.equal((await api.getStorePayoutAccounts('s1', true)).accounts.length, 1);
  assert.deepEqual(paths, ['/api/stores/me/payout-accounts', '/api/stores/s1/payout-accounts']);
  await assert.rejects(api.getStorePayoutAccounts('s2'));
  await assert.rejects(api.updateStorePayoutAccounts(input));
  reply = { ...input, revision: 1 };
  assert.equal((await api.updateStorePayoutAccounts(input)).revision, 1);
  assert.equal(paths.at(-1), '/api/stores/me/payout-accounts');
  reply = { ...reply, accounts: null };
  await assert.rejects(api.getStorePayoutAccounts('s1'));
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

test('legacy account review keeps only valid provider accounts', () => {
  const accounts = [account(), account({ transferProvider: 'palestine', accountNumber: ' IBAN-123 ' })];
  const parsed = parsePayoutAccounts(JSON.stringify(accounts));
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

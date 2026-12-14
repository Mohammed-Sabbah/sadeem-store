import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const { QueryClient } = require('@tanstack/react-query');
const source = ts.transpileModule(readFileSync(new URL('./merchant.keys.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const keysModule = { exports: {} };
vm.runInNewContext(source, keysModule);
const { merchantKeys } = keysModule.exports;

test('private keys distinguish accounts and stores while public categories remain separate', () => {
  const a = merchantKeys.forOwner({ accountId: 'a', storeId: 'one' });
  const b = merchantKeys.forOwner({ accountId: 'b', storeId: 'two' });
  assert.notEqual(JSON.stringify(a.profile()), JSON.stringify(b.profile()));
  for (const key of ['dashboardRoot', 'products', 'balance', 'walletOrdersSummary']) {
    assert.notEqual(JSON.stringify(a[key]()), JSON.stringify(b[key]()));
  }
  assert.notEqual(JSON.stringify(a.productList('page=1')), JSON.stringify(b.productList('page=1')));
  assert.notEqual(JSON.stringify(a.productEditor('p', 'one')), JSON.stringify(b.productEditor('p', 'two')));
  assert.equal(JSON.stringify(merchantKeys.productCategories()), JSON.stringify(['merchant', 'public', 'product-categories']));
});

test('dashboard invalidation covers every period for the current account and store', async () => {
  const client = new QueryClient();
  const current = merchantKeys.forOwner({ accountId: 'a', storeId: 'one' });
  const otherStore = merchantKeys.forOwner({ accountId: 'a', storeId: 'two' });
  const otherAccount = merchantKeys.forOwner({ accountId: 'b', storeId: 'one' });
  const affected = [current.dashboard('last7Days'), current.dashboard('last30Days')];
  const unaffected = [otherStore.dashboard('last7Days'), otherAccount.dashboard('last7Days')];

  for (const key of [...affected, ...unaffected]) {
    client.setQueryData(key, { totalSales: 100 });
  }
  await client.invalidateQueries({ queryKey: current.dashboardRoot() });
  for (const key of affected) {
    assert.equal(client.getQueryState(key)?.isInvalidated, true);
  }
  for (const key of unaffected) {
    assert.equal(client.getQueryState(key)?.isInvalidated, false);
  }
  client.clear();
});

test('cancelled old owner fetch cannot hydrate the new owner client after resolution', async () => {
  const a = new QueryClient(), b = new QueryClient();
  const aKey = merchantKeys.forOwner({ accountId: 'a', storeId: 'one' }).products();
  const bKey = merchantKeys.forOwner({ accountId: 'b', storeId: 'two' }).products();
  let release;
  const old = a.fetchQuery({ queryKey: aKey, queryFn: () => new Promise((resolve) => { release = resolve; }) }).catch(() => {});
  b.setQueryData(bKey, ['new']);
  await a.cancelQueries();
  a.clear();
  release(['old']);
  await old;
  assert.equal(a.getQueryData(aKey), undefined);
  assert.deepEqual(b.getQueryData(bKey), ['new']);
  a.clear(); b.clear();
});

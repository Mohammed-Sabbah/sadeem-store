import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';

const ts = createRequire(import.meta.url)('typescript');
const compile = (url) => ts.transpileModule(readFileSync(url, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const keysModule = { exports: {} };
vm.runInNewContext(compile(new URL('./merchant.keys.ts', import.meta.url)), keysModule);
const code = compile(new URL('./useMerchantQueries.ts', import.meta.url));

function setup(result) {
  const calls = [];
  let active = true;
  const keys = keysModule.exports.merchantKeys.forOwner({ accountId: 'account', storeId: 'store' });
  const client = {
    invalidateQueries: (options) => { calls.push(['invalidate', options.queryKey]); },
    removeQueries: (options) => { calls.push(['remove', options.queryKey]); },
  };
  const hooksModule = { exports: {} };
  const stubs = {
    '@tanstack/react-query': { useMutation: (options) => options, useQueryClient: () => client },
    './useMerchantKeys': { useMerchantKeys: () => ({ keys, isCurrent: () => active }) },
    '../services/merchant.service': { merchantService: { deleteProduct: async () => result } },
    '@/shared/lib/coreApi': {},
    '@/shared/lib/attributeUtils': {},
    './saveEditedProduct': {},
  };
  vm.runInNewContext(code, { module: hooksModule, exports: hooksModule.exports, require: (name) => stubs[name] });
  return { mutation: hooksModule.exports.useDeleteProductMutation(), calls, dispose: () => { active = false; } };
}

test('failed delete rejects without removing or invalidating cached product data', async () => {
  for (const [statusCode, message, expected] of [
    [403, 'Forbidden', 'Forbidden'],
    [500, 'Server error', 'تعذر التأكد من نتيجة الحذف'],
    [undefined, 'Network error', 'تعذر التأكد من نتيجة الحذف'],
  ]) {
    const { mutation, calls } = setup({ success: false, message, statusCode });
    await assert.rejects(mutation.mutationFn('product'), (error) => error.message.includes(expected));
    assert.equal(mutation.onMutate, undefined);
    assert.equal(mutation.onSettled, undefined);
    assert.equal(calls.length, 0);
  }
});

test('successful delete invalidates product lists and dashboard and removes product detail', async () => {
  const { mutation, calls } = setup({ success: true });
  const result = await mutation.mutationFn('product');
  mutation.onSuccess(result, 'product');
  assert.equal(JSON.stringify(calls), JSON.stringify([
    ['invalidate', ['merchant', 'private', 'account', 'store', 'store', 'dashboard']],
    ['invalidate', ['merchant', 'private', 'account', 'store', 'store', 'products']],
    ['remove', ['merchant', 'private', 'account', 'store', 'store', 'product', 'product']],
  ]));
});

test('late delete completion does not write or invalidate after its owner unmounts', async () => {
  const { mutation, calls, dispose } = setup({ success: true });
  const result = await mutation.mutationFn('product');
  dispose();
  mutation.onSuccess(result, 'product');
  assert.equal(calls.length, 0);
});

test('uncertain delete refreshes list and dashboard without removing editor detail', async () => {
  const { mutation, calls } = setup({ success: false, statusCode: 500 });
  let error;
  try { await mutation.mutationFn('product'); } catch (caught) { error = caught; }
  mutation.onError(error);
  assert.equal(calls.length, 2);
  assert.ok(calls.every(([kind]) => kind === 'invalidate'));
});

test('service treats an explicit failure envelope in a 200 response as a failure', async () => {
  const serviceModule = { exports: {} };
  const source = compile(new URL('../services/merchant.service.ts', import.meta.url));
  vm.runInNewContext(source, { module: serviceModule, exports: serviceModule.exports, require: (name) =>
    name === '@/shared/lib/coreApi' ? { deleteRequest: async () => ({ success: true, statusCode: 200, data: { success: false, message: 'Denied' } }) } : {} });
  const result = await serviceModule.exports.merchantService.deleteProduct('product');
  assert.equal(result.success, false);
  assert.equal(result.message, 'Denied');
});

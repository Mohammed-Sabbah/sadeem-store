import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

function load(relative, globals = {}) {
  const source = fs.readFileSync(new URL(relative, import.meta.url), 'utf8');
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  const exports = {};
  vm.runInNewContext(compiled, { exports, ...globals });
  return exports;
}

test('application status is display only, expires and rejects invalid data', () => {
  const values = new Map();
  const sessionStorage = {
    setItem: (key, value) => values.set(key, value),
    getItem: key => values.get(key),
    removeItem: key => values.delete(key),
  };
  let now = 100000;
  const api = load('../../auth/utils/merchantApplicationStatus.ts', { window: { sessionStorage }, Date: { now: () => now } });
  assert.equal(api.readApplicationStatus(), null);
  api.saveApplicationStatus('rejected');
  assert.equal(api.readApplicationStatus(), 'rejected');
  now += 600001;
  assert.equal(api.readApplicationStatus(), null);
  for (const key of values.keys()) values.set(key, '{"status":"approved","at":100000}');
  assert.equal(api.readApplicationStatus(), null);
  api.clearApplicationStatus();
  assert.equal(values.size, 0);
});

test('order outcomes refresh before allowing another action, including failures', async () => {
  const { reconcileMerchantOrder } = load('./reconcileMerchantOrder.ts');
  for (const success of [true, false]) {
    const calls = [];
    const outcome = await reconcileMerchantOrder({ success }, () => calls.push('related'), async () => {
      calls.push('detail'); return { isSuccess: false };
    });
    assert.deepEqual(calls, ['related', 'detail']);
    assert.equal(outcome.needsRefresh, true);
    assert.equal(outcome.feedback.type, 'error');
  }
  const conflict = await reconcileMerchantOrder({ success: false, message: 'Conflict' }, () => {}, async () => ({ isSuccess: true }));
  assert.equal(conflict.needsRefresh, false);
  assert.equal(conflict.feedback.type, 'error');
  const failed = await reconcileMerchantOrder({ success: true }, () => {}, async () => { throw Error('offline'); });
  assert.equal(failed.needsRefresh, true);
});

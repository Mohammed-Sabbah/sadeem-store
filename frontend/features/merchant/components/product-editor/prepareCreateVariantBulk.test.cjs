const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, 'prepareCreateVariantBulk.ts'), 'utf8');
const helperExports = {};
vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { exports: helperExports });
const { prepareBulk } = helperExports;
const rows = [{ id: 'a', attributes: { color: 'أسود' }, status: 'active', price: 10, compareAtPrice: 15, stock: 3 }, { id: 'b', attributes: { color: 'أبيض' }, status: 'active', price: 12, compareAtPrice: 20, stock: 4 }];
test('rejects all updates when an unchanged comparison price conflicts', () => {
  const result = prepareBulk(rows, '16', '0', '');
  assert.equal(result.error, 'compare');
  assert.equal(result.rows, rows);
  assert.equal(result.row.id, 'a');
});
test('applies supplied values together and keeps blank values, including zero stock', () => {
  const result = prepareBulk(rows, '16', '0', '25');
  assert.equal(result.error, undefined);
  assert.equal(result.rows[0].price, 16);
  assert.equal(result.rows[0].stock, 0);
  assert.equal(result.rows[0].compareAtPrice, 25);
  const stockOnly = prepareBulk(rows, '', '0', '');
  assert.equal(stockOnly.rows[1].price, 12);
  assert.equal(stockOnly.rows[1].compareAtPrice, 20);
  assert.equal(stockOnly.rows[1].stock, 0);
});

test('requires sale price before applying a compare price and validates money precision', () => {
  const missing = [{ ...rows[0], price: '' }];
  assert.equal(prepareBulk(missing, '', '', '20').error, 'missingPrice');
  assert.equal(prepareBulk(missing, '10', '', '20').error, undefined);
  assert.equal(prepareBulk(rows, '10.123', '', '').error, 'money');
});
test('stock-only updates do not block on existing price errors', () => {
  const invalid = [{ ...rows[0], compareAtPrice: 5 }];
  const result = prepareBulk(invalid, '', '0', '');
  assert.equal(result.error, undefined);
  assert.equal(result.rows[0].stock, 0);
});

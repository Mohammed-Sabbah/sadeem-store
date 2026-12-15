import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import * as editOptionPlan from './editOptionPlan.ts';

function createMatrix() {
  const state = [];
  let index = 0;
  const react = {
    useState(initial) {
      const slot = index++;
      if (!(slot in state)) state[slot] = initial;
      return [state[slot], (value) => { state[slot] = typeof value === 'function' ? value(state[slot]) : value; }];
    },
    useCallback: (callback) => callback,
  };
  const code = ts.transpileModule(readFileSync(new URL('./useVariantMatrix.ts', import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText;
  const exports = {};
  vm.runInNewContext(code, {
    exports, Date, Math,
    require(name) {
      if (name === 'react') return react;
      if (name === '@/components/ui/toast') return { useToast: () => ({ error() {}, trust() {} }) };
      if (name === '@/shared/lib/attributeUtils') return { getAttributeDisplayName: (key) => key };
      if (name === './editOptionPlan') return editOptionPlan;
      throw new Error(name);
    },
  });
  return () => { index = 0; return exports.useVariantMatrix(); };
}

test('applied selections detect pending changes and revert without restoring deleted rows', () => {
  const render = createMatrix();
  let matrix = render();
  matrix.setActiveOptionKeys(['color']);
  matrix.setSelectedAttributeValues({ color: ['red', 'blue'] });
  matrix = render();
  matrix.handleGenerateCartesian(10, '', 3);
  matrix = render();
  matrix.handleRemoveVariantRow(0);
  matrix = render();
  assert.equal(matrix.hasPendingOptions, false);
  matrix.setSelectedAttributeValues({ color: ['blue', 'green'] });
  matrix = render();
  assert.equal(matrix.hasPendingOptions, true);
  matrix.revertOptions();
  matrix = render();
  assert.equal(matrix.hasPendingOptions, false);
  assert.equal(matrix.variantsRows.length, 1);
  assert.equal(matrix.variantsRows[0].attributes.color, 'blue');
});

test('option-removed saved rows must be restored instead of manually duplicated', () => {
  const render = createMatrix();
  const white = { id: 'white', dbId: 'white', attributes: { color: 'white' }, price: 30, stock: 4 };
  const black = { id: 'black', dbId: 'black', attributes: { color: 'black' }, price: 25, stock: 3 };
  let matrix = render();
  matrix.setActiveOptionKeys(['color']);
  matrix.setSelectedAttributeValues({ color: ['white', 'black'] });
  matrix.seedAppliedOptions(['color'], { color: ['white', 'black'] });
  matrix.setVariantsRows([white, black]);

  matrix = render();
  matrix.setSelectedAttributeValues({ color: ['black'] });
  render().applyEditOptions(30, '', 4);

  matrix = render();
  assert.equal(matrix.handleAddSingleCustomVariant({ color: 'white' }, 60, 1), false);
  assert.deepEqual(Array.from(matrix.variantsRows, (row) => row.id), ['black']);

  matrix.setSelectedAttributeValues({ color: ['black', 'white'] });
  render().applyEditOptions(30, '', 4);
  assert.equal(render().variantsRows.find((row) => row.dbId === 'white'), white);
});

test('updates keep manual rows and details, including when selections are emptied', () => {
  const render = createMatrix();
  let matrix = render();
  matrix.setActiveOptionKeys(['color']);
  matrix.setSelectedAttributeValues({ color: ['red'] });
  matrix = render();
  matrix.handleGenerateCartesian(10, '', 3);
  matrix = render();
  matrix.handleAddSingleCustomVariant({ color: 'custom' }, 25, 2, 'image');
  matrix.setSelectedAttributeValues({ color: ['red', 'blue'] });
  matrix = render();
  matrix.handleGenerateCartesian(10, '', 3);
  matrix = render();
  assert.equal(matrix.hasPendingOptions, false);
  assert.equal(matrix.variantsRows.length, 3);
  assert.equal(matrix.variantsRows.find((row) => row.attributes.color === 'custom').image, 'image');
  matrix.setActiveOptionKeys([]);
  matrix.setSelectedAttributeValues({});
  matrix = render();
  assert.equal(matrix.hasPendingOptions, true);
  matrix.handleGenerateCartesian();
  matrix = render();
  assert.equal(matrix.hasPendingOptions, false);
  assert.equal(matrix.variantsRows.length, 1);
  assert.equal(matrix.variantsRows[0].attributes.color, 'custom');
});

test('manual-only creation establishes an empty applied selection', () => {
  const render = createMatrix();
  let matrix = render();
  matrix.handleAddSingleCustomVariant({ color: 'red' }, 10, 1);
  matrix = render();
  assert.equal(matrix.hasPendingOptions, false);
  matrix.setActiveOptionKeys(['color']);
  matrix.setSelectedAttributeValues({ color: ['blue'] });
  matrix = render();
  assert.equal(matrix.hasPendingOptions, true);
  matrix.revertOptions();
  matrix = render();
  assert.equal(matrix.hasPendingOptions, false);
  assert.equal(matrix.variantsRows.length, 1);
});

test('restoring generated selections restores draft fields instead of overwriting them with defaults', () => {
  const render = createMatrix();
  let matrix = render();
  matrix.setActiveOptionKeys(['color']);
  matrix.setSelectedAttributeValues({ color: ['red', 'blue'] });
  render().handleGenerateCartesian(10, '', 3);
  matrix = render();
  matrix.handleUpdateVariantRow(0, { price: 35, stock: 11, image: 'red-image' });
  matrix.setSelectedAttributeValues({ color: ['blue'] });
  render().handleGenerateCartesian(10, '', 3);
  matrix = render();
  matrix.setSelectedAttributeValues({ color: ['red', 'blue'] });
  render().handleGenerateCartesian(10, '', 3);
  const red = render().variantsRows.find((row) => row.attributes.color === 'red');
  assert.equal(red.price, 35);
  assert.equal(red.stock, 11);
  assert.equal(red.image, 'red-image');
});

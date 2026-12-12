import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';

const ts = createRequire(import.meta.url)('typescript');
const code = ts.transpileModule(readFileSync(new URL('./saveEditedProduct.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
function setup(overrides = {}) {
  const calls = [];
  const service = Object.fromEntries(['updateProductBase', 'batchUpdateVariants', 'batchCreateVariants', 'batchDeleteVariants'].map((name) => [name, async (...args) => {
    calls.push([name, ...args]);
    return overrides[name] ? overrides[name](...args) : { success: true };
  }]));
  const exports = {};
  vm.runInNewContext(code, { exports, require: (id) => id.includes('attributeUtils') ? { coerceAttributesForSave: (attrs) => attrs } : { merchantService: service } });
  const original = { _id: 'v', price: 10, stock: 3, compareAtPrice: null, status: 'active', attributes: {}, image: 'cover' };
  const payload = { productId: 'p', product: { title: 'A', description: '', categoryId: 'cat', images: ['cover', 'second'], isActive: true }, cleanTitle: 'A', description: '', categoryId: 'cat', isProductActive: true, images: ['cover', 'second'], imageFiles: [], variantsRows: [{ dbId: 'v', price: 10, stock: 3, compareAtPrice: '', status: 'active', attributes: {}, image: 'cover' }], rawDbVariants: [original], deletedDbIds: [], basePrice: 10, baseStock: 3, baseCompareAtPrice: '' };
  return { ...exports, calls, payload };
}

test('rejects removing gallery image referenced by even an explicitly deleted variant before writes', async () => {
  const { saveEditedProduct, payload, calls } = setup();
  payload.images = ['second']; payload.deletedDbIds = ['v']; payload.variantsRows = [];
  await assert.rejects(saveEditedProduct(payload), /صورة مرتبطة/);
  assert.equal(calls.length, 0);
});

test('updates only changed supported fields and does not delete omitted variants', async () => {
  const { saveEditedProduct, payload, calls } = setup();
  payload.variantsRows[0].price = 12;
  payload.rawDbVariants.push({ _id: 'hidden', price: 5, stock: 1, attributes: {}, image: 'cover' });
  await saveEditedProduct(payload);
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], 'batchUpdateVariants');
  assert.equal(JSON.stringify(calls[0][2]), JSON.stringify([{ variantId: 'v', price: 12 }]));
});

test('sends changed stock and compare-at price, including clear, and skips unchanged', async () => {
  const a = setup();
  await a.saveEditedProduct(a.payload);
  assert.equal(a.calls.length, 0);
  a.payload.variantsRows[0].stock = 9; a.payload.variantsRows[0].compareAtPrice = 20;
  await a.saveEditedProduct(a.payload);
  assert.equal(JSON.stringify(a.calls[0][2]), JSON.stringify([{ variantId: 'v', stock: 9, compareAtPrice: 20 }]));
  const b = setup(); b.payload.rawDbVariants[0].compareAtPrice = 20;
  await b.saveEditedProduct(b.payload);
  assert.equal(JSON.stringify(b.calls[0][2]), JSON.stringify([{ variantId: 'v', compareAtPrice: null }]));
});

test('sends simple fallback changes and rejects changed persisted image', async () => {
  const a = setup(); a.payload.variantsRows = []; a.payload.baseStock = 8; a.payload.baseCompareAtPrice = 20;
  await a.saveEditedProduct(a.payload);
  assert.equal(JSON.stringify(a.calls[0][2]), JSON.stringify([{ variantId: 'v', stock: 8, compareAtPrice: 20 }]));
  const b = setup(); b.payload.variantsRows[0].image = 'other';
  await assert.rejects(b.saveEditedProduct(b.payload), /صورة/);
  assert.equal(b.calls.length, 0);
});

test('reconstructs gallery order from upload response', async () => {
  const { saveEditedProduct, payload, calls } = setup({ updateProductBase: async (_id, body) => ({ success: true, data: body.imageFiles?.length ? { product: { images: ['cover', 'second', 'uploaded'] } } : {} }) });
  payload.images = ['data:new', 'cover', 'second']; payload.imageFiles = ['file'];
  await saveEditedProduct(payload);
  assert.equal(calls.length, 2);
  assert.equal(JSON.stringify(calls[1][2].existingImages), JSON.stringify(['uploaded', 'cover', 'second']));
});

test('reports rejected later step as partial and timeout as unknown', async () => {
  const a = setup({ batchUpdateVariants: async () => ({ success: false, statusCode: 409, message: 'conflict' }) });
  a.payload.cleanTitle = 'new'; a.payload.variantsRows[0].price = 12;
  await assert.rejects(a.saveEditedProduct(a.payload), (e) => e.outcome === 'partial');
  const b = setup({ batchUpdateVariants: async () => ({ success: false, statusCode: 408, message: 'timeout' }) });
  b.payload.variantsRows[0].price = 12;
  await assert.rejects(b.saveEditedProduct(b.payload), (e) => e.outcome === 'unknown');
});

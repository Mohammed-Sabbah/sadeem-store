import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';

const ts = createRequire(import.meta.url)('typescript');
const code = ts.transpileModule(readFileSync(new URL('./saveEditedProduct.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const serviceExports = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../services/merchant.service.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, { exports: serviceExports, require: () => ({}) });
function setup(overrides = {}) {
  const calls = [];
  const service = Object.fromEntries(['updateProductBase', 'batchUpdateVariants', 'batchCreateVariants', 'batchDeleteVariants'].map((name) => [name, async (...args) => {
    const write = args.pop();
    assert.ok(write.version);
    const noFiles = args.at(-1) === undefined;
    if (noFiles) args.pop();
    calls.push([name, ...args]);
    return overrides[name]
      ? overrides[name](...args, ...(noFiles ? [undefined] : []), write)
      : { success: true };
  }]));
  const exports = {};
  vm.runInNewContext(code, {
    exports,
    require: (id) => id.includes('attributeUtils') ? { coerceAttributesForSave: (attrs) => attrs } : {
      merchantService: service,
      variantImageBatches: serviceExports.variantImageBatches,
      isDefiniteProductRejection: serviceExports.isDefiniteProductRejection,
      variantStockConflict: serviceExports.variantStockConflict,
    },
  });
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

test('simple product can switch to the current cover, then remove the old image after reloading', async () => {
  const { saveEditedProduct, payload, calls } = setup();
  payload.variantsRows[0].image = 'second';
  payload.images = ['second'];
  await assert.rejects(saveEditedProduct(payload), /صورة مرتبطة/);
  assert.equal(calls.length, 0);

  payload.images = ['second', 'cover'];
  await saveEditedProduct(payload);
  assert.equal(calls[1][0], 'batchUpdateVariants');
  assert.equal(JSON.stringify(calls[1][2]), JSON.stringify([{ variantId: 'v', imageRef: 'second' }]));
  assert.equal(calls[1][3], undefined);

  payload.rawDbVariants[0].image = 'second';
  payload.product.images = ['second', 'cover'];
  payload.images = ['second'];
  await saveEditedProduct(payload);
  assert.equal(calls.length, 3);
  assert.equal(calls[2][0], 'updateProductBase');
  assert.equal(JSON.stringify(calls[2][2].existingImages), JSON.stringify(['second']));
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

for (const isRestaurantStore of [true, false]) {
  test(`editing a ${isRestaurantStore ? 'restaurant' : 'general store'} product sends the correct inventory fields for new and existing variants`, async () => {
    const { saveEditedProduct, payload, calls } = setup();
    payload.isRestaurantStore = isRestaurantStore;
    Object.assign(payload.variantsRows[0], { price: 12, stock: 5 });
    payload.variantsRows.push({ attributes: { size: 2 }, price: 15, stock: 7, image: 'second' });
    await saveEditedProduct(payload);

    const [updated] = calls.find(([name]) => name === 'batchUpdateVariants')[2];
    const [created] = calls.find(([name]) => name === 'batchCreateVariants')[2];
    assert.deepEqual({ ...updated }, { variantId: 'v', price: 12, ...(!isRestaurantStore && { stock: 5, expectedStock: 3 }) });
    assert.deepEqual({ ...created }, { attributes: { size: 2 }, price: 15, imageRef: 'second', ...(!isRestaurantStore && { stock: 7 }) });
  });
}

test('sends changed stock and compare-at price, including clear, and skips unchanged', async () => {
  const a = setup();
  await a.saveEditedProduct(a.payload);
  assert.equal(a.calls.length, 0);
  a.payload.variantsRows[0].stock = 9; a.payload.variantsRows[0].compareAtPrice = 20;
  await a.saveEditedProduct(a.payload);
  assert.equal(JSON.stringify(a.calls[0][2]), JSON.stringify([{ variantId: 'v', stock: 9, expectedStock: 3, compareAtPrice: 20 }]));
  const b = setup(); b.payload.rawDbVariants[0].compareAtPrice = 20;
  await b.saveEditedProduct(b.payload);
  assert.equal(JSON.stringify(b.calls[0][2]), JSON.stringify([{ variantId: 'v', compareAtPrice: null }]));
});

test('sends simple fallback changes and rejects an arbitrary image URL before writing', async () => {
  const a = setup(); a.payload.variantsRows = []; a.payload.baseStock = 8; a.payload.baseCompareAtPrice = 20;
  await a.saveEditedProduct(a.payload);
  assert.equal(JSON.stringify(a.calls[0][2]), JSON.stringify([{ variantId: 'v', stock: 8, expectedStock: 3, compareAtPrice: 20 }]));
  const b = setup(); b.payload.variantsRows[0].image = 'other';
  await assert.rejects(b.saveEditedProduct(b.payload), /صورة/);
  assert.equal(b.calls.length, 0);
});

test('edits a persisted variant image with a file and batches new custom images separately from default cover rows', async () => {
  const { saveEditedProduct, payload, calls } = setup();
  payload.variantsRows[0].image = 'blob:replacement';
  payload.variantsRows[0].imageFile = 'replacement-file';
  payload.variantsRows[0].stock = 4;
  const localImages = Array.from({ length: 9 }, (_, index) => ({
    attributes: { size: index + 1 }, price: 10, stock: 3, image: `blob:new-${index}`, imageFile: `file-${index}`,
  }));
  payload.variantsRows.push(...localImages, { attributes: { size: 10 }, price: 10, stock: 3, image: 'cover' });
  await saveEditedProduct(payload);
  assert.equal(calls.length, 5);
  assert.equal(JSON.stringify(calls[0].slice(2)), JSON.stringify([[{ variantId: 'v', stock: 4, expectedStock: 3 }]]));
  assert.equal(JSON.stringify(calls[1].slice(2)), JSON.stringify([[{ variantId: 'v', uploadIndex: 0 }], ['replacement-file']]));
  assert.equal(JSON.stringify(calls[2][2]), JSON.stringify([{ attributes: { size: 10 }, price: 10, stock: 3 }]));
  assert.equal(JSON.stringify(calls[3][3]), JSON.stringify(localImages.slice(0, 8).map((row) => row.imageFile)));
  assert.equal(JSON.stringify(calls[4][3]), JSON.stringify(['file-8']));
  assert.ok(calls.slice(2).every((call) => call[2].every((row) => !('image' in row))));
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

test('resumes a known partial save at the rejected batch and does not replay a created variant', async () => {
  let attempt = 0;
  const { saveEditedProduct, payload, calls } = setup({
    batchCreateVariants: async (_id, _rows, files) => files && ++attempt === 1
      ? { success: false, statusCode: 400, message: 'rejected' }
      : { success: true },
  });
  payload.editSession = { completed: 0 };
  payload.cleanTitle = 'updated';
  payload.variantsRows.push(
    { attributes: { size: 1 }, price: 10, stock: 3 },
    { attributes: { size: 2 }, price: 10, stock: 3, image: 'blob:x', imageFile: 'file-x' },
  );
  await assert.rejects(saveEditedProduct(payload), (error) => error.outcome === 'partial');
  await saveEditedProduct(payload);
  assert.deepEqual(calls.map(([name]) => name), ['updateProductBase', 'batchCreateVariants', 'batchCreateVariants', 'batchCreateVariants']);
  assert.equal(calls[1][3], undefined);
  assert.equal(JSON.stringify(calls[2]), JSON.stringify(calls[3]));
});

test('never replays an unconfirmed variant create and surfaces a stale stock conflict even before any write is confirmed', async () => {
  const a = setup({ batchCreateVariants: async () => ({ success: false, statusCode: 408 }) });
  a.payload.editSession = { completed: 0 };
  a.payload.variantsRows.push({ attributes: { color: 'red' }, price: 10, stock: 1 });
  await assert.rejects(a.saveEditedProduct(a.payload), (error) => error.outcome === 'unknown');
  await assert.rejects(a.saveEditedProduct(a.payload), (error) => error.outcome === 'unknown');
  assert.equal(a.calls.length, 1);
  const b = setup({ batchUpdateVariants: async () => ({ success: false, statusCode: 409, message: 'Stock changed concurrently. Refresh and try again.' }) });
  b.payload.variantsRows[0].stock = 6;
  await assert.rejects(b.saveEditedProduct(b.payload), (error) => error.outcome === 'conflict');
});

test('stale stock blocks replay after a confirmed product edit with coded and legacy Arabic responses', async () => {
  for (const response of [
    { details: { code: 'VARIANT_STOCK_CHANGED' }, message: 'Conflict' },
    { message: 'تغير المخزون أثناء التعديل. حدّث الصفحة وحاول مجدداً.' },
  ]) {
    const { payload, calls, saveEditedProduct } = setup({
      batchUpdateVariants: async () => ({ success: false, statusCode: 409, ...response }),
    });
    payload.editSession = { completed: 0 };
    payload.cleanTitle = 'new';
    payload.variantsRows[0].stock = 6;
    await assert.rejects(saveEditedProduct(payload), (e) => e.outcome === 'conflict');
    await assert.rejects(saveEditedProduct(payload), (e) => e.outcome === 'conflict');
    assert.deepEqual(calls.map(([name]) => name), ['updateProductBase', 'batchUpdateVariants']);
  }
});

test('inventory recognizes stock errors by code and legacy messages only for 409', () => {
  const classify = serviceExports.variantStockConflict;
  const stale = 'تغير المخزون أثناء التعديل. حدّث الصفحة وحاول مجدداً.';
  assert.equal(classify(409, 'VARIANT_STOCK_RESERVED', stale), 'reserved');
  assert.equal(classify(409, 'HTTP_409', stale), 'changed');
  assert.equal(classify(409, 'HTTP_409', 'لا يمكن أن تكون الكمية أقل من الكمية المحجوزة للطلبات.'), 'reserved');
  assert.equal(classify(409, undefined, 'Variant stock cannot be lower than reserved stock'), 'reserved');
  assert.equal(classify(409, 'OTHER_CONFLICT', stale), undefined);
  assert.equal(classify(400, 'VARIANT_STOCK_CHANGED', stale), undefined);
});

test('reuses uploaded gallery URLs after reordering for both new and persisted rows', async () => {
  const { saveEditedProduct, payload, calls } = setup({ updateProductBase: () => ({ success: true, data: { product: { images: ['cover','second','saved'] } } }) });
  payload.images.splice(1, 0, 'blob:new');
  payload.imageFiles.push('new');
  payload.variantsRows[0].image = 'blob:new';
  payload.variantsRows.push({ attributes: { size: 2 }, price: 10, stock: 3, image: 'blob:new' });
  await saveEditedProduct(payload);
  assert.equal(calls.length, 4);
  for (const call of calls.slice(2)) {
    assert.equal(call[2][0].imageRef, 'saved');
    assert.equal(call[3], undefined);
  }
});

test('one file links persisted and new variants across PATCH and POST', async () => {
  const { saveEditedProduct, payload, calls } = setup({ batchUpdateVariants: () => ({ success: true, data: { uploadedImages: ['saved'] } }) });
  const choice = { image: 'blob:file', imageFile: 'file' };
  Object.assign(payload.variantsRows[0], choice);
  payload.variantsRows.push({ attributes: { size: 2 }, price: 10, stock: 3, ...choice });
  await saveEditedProduct(payload);
  assert.equal(calls.length, 2);
  assert.equal(calls[0][3].length, 1);
  assert.equal(calls[1][2][0].imageRef, 'saved');
  assert.equal(calls[1][3], undefined);
});

test('an unrelated edit preserves the section and an explicit clear patches null', async () => {
  const { saveEditedProduct, payload, calls } = setup();
  payload.product.sectionId = '200000000000000000000000';
  payload.description = 'Changed';
  await saveEditedProduct(payload);
  assert.equal(calls[0][2].description, 'Changed');
  assert.equal(Object.hasOwn(calls[0][2], 'sectionId'), false);

  payload.description = '';
  payload.sectionId = null;
  await saveEditedProduct(payload);
  assert.equal(calls[1][2].sectionId, null);
});

test('admin edit passes the original version then the version from each completed step', async () => {
  const seen = [];
  const step = async (...args) => {
    const { admin, version } = args.at(-1);
    seen.push([admin, version]);
    return { success: true, data: { product: { updatedAt: 'second' } } };
  };
  const { payload, saveEditedProduct } = setup({ updateProductBase: step, batchUpdateVariants: step });
  payload.admin = { storeId: 's' };
  payload.product.updatedAt = 'first';
  payload.cleanTitle = 'B';
  payload.variantsRows[0].price = 12;
  await saveEditedProduct(payload);
  assert.deepEqual(seen, [[true, 'first'], [true, 'second']]);
});

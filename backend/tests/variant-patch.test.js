const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const Variant = require('../models/Variant');
const productService = require('../services/product.service');
const db = require('../config/db');
const productUtils = require('../utils/product');
const { validateVariantPatch } = require('../schemas/variantSchema');

const productId = new mongoose.Types.ObjectId();
const variantId = new mongoose.Types.ObjectId();
const product = { _id: productId, categoryId: { variantAttributes: [] }, images: ['cover'] };
productService.findProduct = async () => product;
db.withMongoTransaction = async (fn) => fn({ transaction: true });
productUtils.getProductResponse = async () => ({});
const { updateVariants } = require('../controllers/variantController');

async function validate(body) {
  const req = { body, files: [] };
  const res = { status(code) { this.code = code; return this; }, json(data) { this.data = data; return this; } };
  for (const middleware of validateVariantPatch) {
    let nextCalled = false;
    await middleware(req, res, () => { nextCalled = true; });
    if (!nextCalled) break;
  }
  return res;
}
async function run(update, conflict = false, reservedStock = 0) {
  const doc = Variant.hydrate({ _id: variantId, productId, attributes: {}, price: 10, stock: 3, reservedStock, compareAtPrice: 20, image: 'cover', status: 'active', isDeleted: false });
  Variant.find = async () => [doc];
  let captured;
  Variant.findOneAndUpdate = async (filter, change, options) => {
    captured = { filter, change, options };
    return conflict ? null : doc;
  };
  const res = { status(code) { this.code = code; return this; }, json(data) { this.data = data; return this; } };
  let failure;
  await updateVariants({ body: [{ variantId: String(variantId), ...update }] }, res, (err) => { failure = err; });
  return { res, captured, failure };
}

test('patch schema accepts compare-at only including null', async () => {
  for (const value of [30, null]) assert.equal((await validate([{ variantId: String(variantId), compareAtPrice: value }])).code, undefined);
  assert.equal((await validate([{ variantId: String(variantId) }])).code, 400);
});
test('expected stock is optional and must be a non-negative integer accompanying a stock edit', async () => {
  const id = { variantId: String(variantId) };
  for (const expectedStock of [0, 3]) {
    assert.equal((await validate([{ ...id, stock: 7, expectedStock }])).code, undefined);
  }
  for (const expectedStock of [-1, 1.5, null, '3', false]) {
    assert.equal((await validate([{ ...id, stock: 7, expectedStock }])).code, 400);
  }
  assert.equal((await validate([{ ...id, price: 15, expectedStock: 3 }])).code, 400);
});
test('stock changed since the drawer opened is rejected before any write', async () => {
  const { res, captured, failure } = await run({ stock: 7, expectedStock: 8 });
  assert.ifError(failure);
  assert.equal(res.code, 409);
  assert.equal(captured, undefined);
});
test('stock updates cannot overwrite a concurrent reservation', async () => {
  const { captured, failure } = await run({ stock: 2, expectedStock: 3 }, true, 1);
  assert.equal(captured.filter.stock, 3);
  assert.deepEqual(captured.filter.$expr, { $lte: [{ $ifNull: ['$reservedStock', 0] }, 2] });
  assert.equal(failure.statusCode, 409);

  const existing = await run({ stock: 2, expectedStock: 3 }, false, 3);
  assert.equal(existing.res.code, 409);
  assert.equal(existing.captured, undefined);
});
test('stock uses original value in transactional conditional update', async () => {
  const { res, captured, failure } = await run({ stock: 7 });
  assert.ifError(failure); assert.equal(res.code, 200); assert.equal(captured.filter.stock, 3);
  assert.equal(captured.change.$set.stock, 7); assert.deepEqual(captured.options.session, { transaction: true });
});
test('concurrent stock change remains a conflict', async () => {
  const { failure, captured } = await run({ stock: 7 }, true);
  assert.equal(captured.filter.stock, 3); assert.equal(failure.statusCode, 409);
});
test('compare-at only writes value or null and unchanged is rejected', async () => {
  for (const value of [30, null]) {
    const { res, captured, failure } = await run({ compareAtPrice: value });
    assert.ifError(failure); assert.equal(res.code, 200); assert.equal(captured.change.$set.compareAtPrice, value);
  }
  const { res, captured } = await run({ compareAtPrice: 20 });
  assert.equal(res.code, 400); assert.equal(captured, undefined);
});

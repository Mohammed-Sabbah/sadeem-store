const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const Variant = require('../models/Variant');
const products = require('../services/product.service');
const productUtils = require('../utils/product');
const { STORE_TYPE } = require('../constants/enums');
const { validateVariantPatch } = require('../schemas/variantSchema');

const variantId = 'a'.repeat(24);
const productId = 'b'.repeat(24);

function setup(t, { restaurant = false, concurrentChange = false } = {}) {
    const product = { unmarkModified() {}, _id: productId, images: ['cover'], categoryId: restaurant ? null : { variantAttributes: [] } };
    t.mock.method(products, 'findProduct', async () => product);
    t.mock.method(productUtils, 'getProductResponse', async () => product);
    const session = { withTransaction: t.mock.fn(async callback => callback()), endSession: t.mock.fn() };
    t.mock.method(mongoose, 'startSession', async () => session);
    t.mock.method(require('../models/Product'), 'updateOne', async (filter, update, options) => {
        assert.equal(filter._id, productId);
        assert.equal(filter.isDeleted, false);
        assert.equal(options.session, session);
        assert.ok(update.$set.updatedAt instanceof Date);
        return { matchedCount: 1 };
    });
    const read = t.mock.method(Variant, 'find', async () => [Variant.hydrate({
        _id: variantId, productId, image: 'cover', price: 10, compareAtPrice: 15,
        ...(restaurant ? {} : { stock: 5, reservedStock: 2 }),
    })]);
    const write = t.mock.method(Variant, 'findOneAndUpdate', async () =>
        concurrentChange ? null : (await read())[0]);

    // The controller captures the product helpers when loaded.
    const controller = require.resolve('../controllers/variantController');
    delete require.cache[controller];
    t.after(() => { delete require.cache[controller]; });
    const { updateVariants } = require(controller);
    async function patch(fields) {
        const req = {
            store: { storeType: restaurant ? STORE_TYPE.RESTAURANT : STORE_TYPE.GENERAL },
            body: [{ variantId, ...fields }],
        };
        const res = {
            status(status) { this.statusCode = status; return this; },
            json(body) { this.body = body; return this; },
        };
        for (const validator of validateVariantPatch.slice(0, -1)) await validator.run(req);
        return validateVariantPatch.at(-1)(req, res, () =>
            updateVariants(req, res, err => { throw err; }));
    }
    return { patch, session, read, write };
}

test('rejects invalid stock before reading or writing variants', async t => {
    const { patch, read, write } = setup(t);
    for (const stock of [false, true, null, '', '  ', [], [1], {}, '1.2', -1, Number.MAX_SAFE_INTEGER + 1]) {
        assert.equal((await patch({ stock, expectedStock: 5 })).statusCode, 400, JSON.stringify(stock));
    }
    assert.equal(read.mock.callCount(), 0);
    assert.equal(write.mock.callCount(), 0);
});

test('numeric stock strings retain the baseline and reservation checks when clearing compare-at price', async t => {
    const { patch, write, session } = setup(t);
    assert.equal((await patch({ stock: '3', expectedStock: 5, compareAtPrice: null })).statusCode, 200);
    const [filter, update, options] = write.mock.calls[0].arguments;
    assert.equal(filter.stock, 5);
    assert.deepEqual(filter.$expr, { $lte: [{ $ifNull: ['$reservedStock', 0] }, 3] });
    assert.equal(update.$set.stock, 3);
    assert.equal(update.$set.compareAtPrice, null);
    assert.equal(options.session, session);
});

test('restaurant prices change without a stock write or stock filter', async t => {
    const { patch, write } = setup(t, { restaurant: true });
    assert.equal((await patch({ price: 11, compareAtPrice: 16 })).statusCode, 200);
    const [filter, update] = write.mock.calls[0].arguments;
    assert.equal(update.$set.price, 11);
    assert.equal(update.$set.compareAtPrice, 16);
    assert.ok(!('stock' in update.$set) && !('stock' in filter) && !('$expr' in filter));
});

test('stale and reserved stock return distinct localized conflicts before writing', async t => {
    const { patch, write } = setup(t);
    for (const [stock, expectedStock, code] of [[6, 4, 'VARIANT_STOCK_CHANGED'], [1, 5, 'VARIANT_STOCK_RESERVED']]) {
        const { statusCode, body } = await patch({ stock, expectedStock });
        assert.equal(statusCode, 409);
        assert.equal(body.status, 'fail');
        assert.equal(body.code, code);
        assert.match(body.msg, /[\u0600-\u06ff]/);
    }
    assert.equal(write.mock.callCount(), 0);
});

test('a missed conditional write rejects the transaction before returning a stock conflict', async t => {
    const { patch, session, write } = setup(t, { concurrentChange: true });
    const res = await patch({ stock: 6 });
    assert.equal(write.mock.calls[0].arguments[0].stock, 5);
    await assert.rejects(session.withTransaction.mock.calls[0].result, { statusCode: 409 });
    assert.equal(session.endSession.mock.callCount(), 1);
    assert.equal(res.statusCode, 409);
    assert.equal(res.body.code, 'VARIANT_STOCK_CHANGED');
});

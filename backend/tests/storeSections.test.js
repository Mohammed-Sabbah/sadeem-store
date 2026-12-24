const { test } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const Store = require('../models/Store');
const Product = require('../models/Product');
const { readSections, requireStoreSection, replaceSections, moveProducts } = require('../services/storeSections.service');
const { validateCreateProduct, validateUpdateProduct } = require('../schemas/productSchema');

const storeId = '100000000000000000000000';
const sectionId = '200000000000000000000000';
const otherId = '300000000000000000000000';
const productId = '400000000000000000000000';

function stubStore(t, row) {
    return t.mock.method(Store, 'findOne', (filter) => {
        assert.equal(filter._id, storeId);
        assert.equal(filter.isDeleted, false);
        return {
            select() { return this; },
            session() { return this; },
            async lean() { return row; },
        };
    });
}

test('legacy store initializes an empty inventory of sections and replaces it at revision zero', async (t) => {
    stubStore(t, {});
    assert.deepEqual(await readSections(storeId), { sections: [], revision: 0 });
    const matches = t.mock.method(Store, 'updateOne', async (filter, update) => {
        assert.equal(filter._id, storeId);
        assert.deepEqual(filter.$or, [{ sectionsRevision: 0 }, { sectionsRevision: { $exists: false } }]);
        assert.equal(update.$set.sectionsRevision, 1);
        return { matchedCount: 1 };
    });
    const result = await replaceSections(storeId, { revision: 0, sections: [{ name: ' وجبات ' }] });
    assert.equal(result.revision, 1);
    assert.equal(result.sections[0].name, 'وجبات');
    assert.ok(result.sections[0]._id instanceof mongoose.Types.ObjectId);
    assert.equal(matches.mock.callCount(), 1);
});

test('replacement preserves IDs, accepts ordered removal and rejects stale revisions and foreign IDs', async (t) => {
    stubStore(t, {
        sectionsRevision: 3,
        sections: [{ _id: sectionId, name: 'Food' }, { _id: otherId, name: 'Drink' }],
    });
    const writes = t.mock.method(Store, 'updateOne', async () => ({ matchedCount: 1 }));
    await assert.rejects(replaceSections(storeId, { revision: 2, sections: [] }), { statusCode: 409 });
    await assert.rejects(replaceSections(storeId, { revision: 3, sections: [{ _id: productId, name: 'Foreign' }] }), { statusCode: 400 });
    await assert.rejects(replaceSections(storeId, { revision: 3, sections: [{ name: 'Tea' }, { name: 'tea' }] }), { statusCode: 400 });
    assert.equal(writes.mock.callCount(), 0);
    const reordered = await replaceSections(storeId, { revision: 3, sections: [{ _id: otherId, name: 'Beverages' }, { _id: sectionId, name: 'Food' }] });
    assert.deepEqual(reordered.sections.map(section => section._id), [otherId, sectionId]);
    const removed = await replaceSections(storeId, { revision: 3, sections: [{ _id: otherId, name: 'Drink' }] });
    assert.deepEqual(removed.sections.map(section => section._id), [otherId]);
    writes.mock.mockImplementation(async () => ({ matchedCount: 0 }));
    await assert.rejects(replaceSections(storeId, { revision: 3, sections: [] }), { statusCode: 409 });
});

test('bulk move checks membership before any write and leaves missing products untouched', async (t) => {
    const session = { withTransaction: fn => fn(), async endSession() {} };
    t.mock.method(mongoose, 'startSession', async () => session);
    stubStore(t, { sections: [{ _id: sectionId, name: 'Food' }] });
    let counted = 0;
    t.mock.method(Product, 'countDocuments', (filter) => {
        assert.deepEqual(filter, { _id: { $in: [productId] }, storeId, isDeleted: false });
        return { session: () => Promise.resolve(counted) };
    });
    const writes = t.mock.method(Product, 'updateMany', async (filter, update, options) => {
        assert.equal(filter.storeId, storeId);
        assert.equal(options.session, session);
        return { matchedCount: 1 };
    });
    await assert.rejects(moveProducts(storeId, { productIds: [productId], sectionId: otherId }), { statusCode: 400 });
    await assert.rejects(moveProducts(storeId, { productIds: [productId], sectionId }), { statusCode: 404 });
    assert.equal(writes.mock.callCount(), 0);
    counted = 1;
    assert.deepEqual(await moveProducts(storeId, { productIds: [productId], sectionId }), { count: 1 });
    assert.deepEqual(await moveProducts(storeId, { productIds: [productId], sectionId: null }), { count: 1 });
    assert.deepEqual(writes.mock.calls.map(call => call.arguments[1].$set.sectionId), [sectionId, null]);
});

test('product forms distinguish omitted section, explicit null and multipart unassignment', async () => {
    for (const tests of [validateCreateProduct, validateUpdateProduct]) {
        const [validateSectionId] = tests;
        for (const [input, expected] of [[{}, undefined], [{ sectionId: null }, null], [{ sectionId: '' }, null], [{ sectionId }, sectionId]]) {
            const request = { body: input };
            const result = await validateSectionId.run(request);
            assert.ok(result.isEmpty());
            assert.equal(request.body.sectionId, expected);
        }
        const result = await validateSectionId.run({ body: { sectionId: 'not-an-id' } });
        assert.equal(result.isEmpty(), false);
    }
    await requireStoreSection(storeId, undefined);
    await requireStoreSection(storeId, null);
});

test('seller section filter accepts a single id or unassigned and rejects malformed values', async () => {
    const { validateSellerProductQuery } = require('../schemas/productSchema');
    for (const value of [undefined, sectionId, 'unassigned', '', 'invalid', [sectionId], { id: sectionId }]) {
        const result = await validateSellerProductQuery[0].run({ query: { sectionId: value } });
        assert.equal(result.isEmpty(), [undefined, sectionId, 'unassigned'].includes(value));
    }
});

test('seller filtering applies before pagination and excludes removed sections from assigned ids', async t => {
    const { listSellerProducts } = require('../services/product.service');
    const id = new mongoose.Types.ObjectId(sectionId);
    stubStore(t, { sections: [{ _id: id, name: 'Food' }] });
    const aggregate = t.mock.method(Product, 'aggregate', async () => []);
    await listSellerProducts(storeId, { sectionId: 'unassigned', page: 2 });
    await listSellerProducts(storeId, { sectionId });
    const [first, second] = aggregate.mock.calls.map(call => call.arguments[0][0].$match);
    assert.equal(String(first.storeId), storeId);
    assert.equal(first.isDeleted, false);
    assert.deepEqual(first.sectionId, { $nin: [id] });
    assert.deepEqual(second.sectionId, id);
    await assert.rejects(listSellerProducts(storeId, { sectionId: otherId }), { statusCode: 400 });
});

test('add drawer excludes the destination before pagination and validates its ID', async t => {
    const { validateSellerProductQuery } = require('../schemas/productSchema');
    const { listSellerProducts } = require('../services/product.service');
    const validator = validateSellerProductQuery[1];
    for (const value of [sectionId, 'invalid', [sectionId]]) {
        const result = await validator.run({ query: { excludeSectionId: value } });
        assert.equal(result.isEmpty(), value === sectionId);
    }
    const aggregate = t.mock.method(Product, 'aggregate', async () => []);
    await listSellerProducts(storeId, { excludeSectionId: sectionId, search: 'Tea' });
    const match = aggregate.mock.calls[0].arguments[0][0].$match;
    assert.equal(String(match.$and[0].sectionId.$ne), sectionId);
    assert.ok(match.$or[0].title.test('Tea'));
    assert.equal(String(match.storeId), storeId);
});

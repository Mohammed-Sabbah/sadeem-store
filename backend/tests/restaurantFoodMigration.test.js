const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { BSON } = require('mongoose').mongo;
const { newCategory, classify, parseArgs, migrate } = require('../scripts/migrateRestaurantFood');

const simple = { attributes: {}, price: 12, image: 'image' };

test('require a matching database for initialization and paused writes for linking or rollback', () => {
    assert.equal(parseArgs([], 'local').mode, 'dry-run');
    assert.throws(() => parseArgs(['--init-only', 'wrong'], 'local'));
    assert.equal(parseArgs(['--init-only', 'local'], 'local').mode, 'init-only');
    for (const flag of ['--apply', '--rollback']) {
        const args = flag === '--rollback' ? [flag, 'local', 'snapshot'] : [flag, 'local'];
        assert.throws(() => parseArgs(args, 'local'));
        args.push('--writes-paused');
        assert.throws(() => parseArgs(args, 'wrong'));
        assert.equal(parseArgs(args, 'local').mode, flag.slice(2));
    }
});

test('new restaurant category accepts simple meals and compatible size and flavor variants', async () => {
    const category = newCategory();
    await category.validate();
    assert.equal(category.slug, 'restaurant-food');
    assert.deepEqual(Array.from(category.variantAttributes, attr => attr.key), ['size', 'flavor', 'piece_count', 'weight']);
    const check = (rows, product = {}) => classify(product, rows, category);
    assert.equal(check([simple]), 'link');
    assert.equal(check([{ ...simple, attributes: { size: 'وسط', flavor: 'حار' } }]), 'link');
    assert.equal(check([simple], { categoryId: category._id }), 'linked');
    assert.equal(check([simple], { categoryId: new BSON.ObjectId() }), 'otherCategory');
    assert.equal(check([], { isDeleted: true }), 'deleted');
    assert.equal(check([{ ...simple, isDeleted: true }]), 'invalidVariants');
    assert.equal(check([simple, simple]), 'incompatible');
    assert.equal(check([simple, { ...simple, attributes: { size: 'وسط' } }]), 'incompatible');
    assert.equal(check([{ ...simple, attributes: { color: 'black' } }]), 'incompatible');
});

// No database connections, filesystem writes or collection drops.
function fixture(t) {
    let bytes;
    t.mock.method(fs, 'mkdirSync', () => {});
    t.mock.method(fs, 'mkdtempSync', () => 'snapshot');
    t.mock.method(fs, 'writeFileSync', (_, data) => { bytes = data; });
    t.mock.method(fs, 'readFileSync', () => bytes);
    const product = { _id: new BSON.ObjectId(), storeId: new BSON.ObjectId(), categoryId: null, title: 'meal' };
    const collections = {
        categories: {
            findOne() { return this.doc; },
            insertOne(doc) { this.doc = doc; },
            deleteOne() { this.doc = null; return { deletedCount: 1 }; },
        },
        stores: { distinct: () => [product.storeId], findOne: () => null },
        products: {
            find: () => [product],
            findOne: query => query._id || (product.categoryId && !query.storeId) ? product : null,
            updateOne(filter, update) {
                assert.deepEqual(filter._id, product._id);
                assert.deepEqual(Object.keys(update.$set), ['categoryId']);
                Object.assign(product, update.$set);
                return { modifiedCount: 1 };
            },
        },
        variants: { find: () => ({ sort: () => ({ toArray: () => [simple] }) }) },
    };
    const client = { startSession: () => ({ endSession() {}, withTransaction: fn => fn() }) };
    const db = { databaseName: 'test', collection: name => collections[name] };
    return { product, categories: collections.categories, run: mode => migrate(client, db, { mode, snapshot: 'snapshot' }) };
}

test('preview, re-run, refuse stale rollback and restore original category only', async t => {
    const { run, product, categories } = fixture(t);
    assert.equal((await run('dry-run')).link.length, 1);
    assert.equal(product.categoryId, null);
    assert.ok((await run('apply')).snapshot);
    assert.equal(product.categoryId, categories.doc._id);
    assert.equal((await run('apply')).linked.length, 1);
    product.title = 'edited';
    await assert.rejects(run('rollback'), /changed/);
    product.title = 'meal';
    assert.equal((await run('rollback')).restored, 1);
    assert.equal(product.categoryId, null);
    assert.equal(categories.doc, null);
});

test('conflicts block the batch, init-only preserves legacy products and protects new references', async t => {
    const { run, product, categories } = fixture(t);
    const other = new BSON.ObjectId();
    product.categoryId = other;
    assert.equal((await run('apply')).conflicts.length, 1);
    assert.equal(categories.doc, undefined);
    assert.ok((await run('init-only')).snapshot);
    assert.equal(product.categoryId, other);
    assert.equal((await run('init-only')).createCategory, false);
    product.categoryId = categories.doc._id;
    await assert.rejects(run('rollback'), /still referenced/);
    product.categoryId = null;
    assert.equal((await run('rollback')).restored, 0);
});

const test = require('node:test');
const assert = require('node:assert/strict');
const { parseArgs, initialize } = require('../scripts/initRestaurantFood');
const { newCategory } = require('../scripts/migrateRestaurantFood');
const Category = require('../models/Category');
const Store = require('../models/Store');
const Product = require('../models/Product');

function fixture({ indexes = [{ unique: true, key: { slug: 1 } }], existing = null, titleConflict = false, meals = 0, unlinked = 0, reference = false } = {}) {
    const inserted = [];
    let current = existing;
    const categories = {};
    categories.indexes = async () => indexes;
    categories.findOne = async (query) => query.slug ? current : (titleConflict ? {} : null);
    categories.insertOne = async (doc, options) => { inserted.push({ doc, options }); current = doc; };
    const stores = { distinct: async () => [], findOne: async () => reference ? {} : null };
    const products = { countDocuments: async (query) => query.categoryId ? unlinked : meals, findOne: async () => reference ? {} : null };
    const collections = { [Category.collection.name]: categories, [Store.collection.name]: stores, [Product.collection.name]: products };
    return { db: { databaseName: 'fixture', collection: (name) => collections[name] }, inserted };

}

test('init requires an exact database and explicit apply', () => {
    assert.equal(parseArgs(['--db', 'fixture'], 'fixture'), false);
    assert.equal(parseArgs(['--db', 'fixture', '--dry-run'], 'fixture'), false);
    assert.equal(parseArgs(['--db', 'fixture', '--apply', 'restaurant-food'], 'fixture'), true);
    assert.throws(() => parseArgs(['--db', 'other'], 'fixture'));
    assert.throws(() => parseArgs(['--db', 'fixture', '--apply'], 'fixture'));
    assert.throws(() => parseArgs(['--db', 'admin'], 'admin'));

});

test('preview is read-only and apply is idempotent', async () => {
    const f = fixture();
    assert.equal((await initialize(f.db)).action, 'would-create');
    assert.equal(f.inserted.length, 0);
    assert.equal((await initialize(f.db, true)).action, 'created');
    assert.equal(f.inserted.length, 1);
    assert.equal(f.inserted[0].doc.slug, 'restaurant-food');
    assert.deepEqual(f.inserted[0].options.writeConcern, { w: 'majority' });
    assert.equal((await initialize(f.db, true)).action, 'unchanged');
    assert.equal(f.inserted.length, 1);

});

test('conflicts block initialization before writing', async () => {
    const cases = [
        [fixture({ indexes: [] }), 'Missing unique slug index'],
        [fixture({ titleConflict: true }), 'Reserved title already in use'],
        [fixture({ meals: 1 }), 'Unlinked meals require separate review'],
        [fixture({ existing: { ...newCategory().toObject(), isActive: false } }), 'Review existing category configuration'],
        [fixture({ existing: newCategory().toObject(), reference: true }), 'Category referenced by a store or unrelated product'],

    ];
    for (const [f, reason] of cases) {
        const result = await initialize(f.db, true);
        assert.equal(result.action, 'blocked');
        assert.ok(result.conflicts.includes(reason));
        assert.equal(f.inserted.length, 0);

    }
});
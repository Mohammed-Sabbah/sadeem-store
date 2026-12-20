const test = require('node:test');
const assert = require('node:assert/strict');
const Category = require('../models/Category');
const Product = require('../models/Product');
const Variant = require('../models/Variant');
const service = require('../services/product.service');
const { createProduct, updateProduct } = require('../controllers/productController');
const { getAllCategories, getCategoryBySlug, updateCategory, deleteCategory, createCategory } = require('../controllers/categoryController');

const food = {
    _id: '6ad272d11340fa558ca45dca',
    title: 'وجبات المطاعم',
    slug: 'restaurant-food',
    variantAttributes: [{ key: 'size' }, { key: 'flavor' }],
};
const store = { _id: 'store', storeType: 'restaurant' };

async function call(handler, body = {}, extra = {}) {
    const res = { status(code) { this.code = code; return this; }, json(data) { this.data = data; } };
    await handler({ params: { id: food._id }, store, body, ...extra }, res, err => { throw err; });
    return res;
}

test('food is visible in admin and by slug, excluded from public category lists', async t => {
    const find = t.mock.method(Category, 'find', () => ({ sort() { return this; }, lean: async () => [] }));
    await call(getAllCategories);
    await call(getAllCategories, {}, { user: { role: 'admin' } });
    assert.deepEqual(find.mock.calls[0].arguments[0], { isActive: true, slug: { $ne: food.slug } });
    assert.deepEqual(find.mock.calls[1].arguments[0], {});
    const one = t.mock.method(Category, 'findOne', () => ({ lean: async () => food }));
    const res = await call(getCategoryBySlug, {}, { params: { slug: food.slug } });
    assert.equal(res.data.category, food);
    assert.deepEqual(one.mock.calls[0].arguments[0], { slug: food.slug, isActive: true });
});

test('protect food identity and availability while allowing title and attribute edits', async t => {
    t.mock.method(Category, 'findById', () => ({ select() { return this; }, lean: async () => food }));
    t.mock.method(Category, 'exists', async () => false);
    t.mock.method(Product, 'find', () => ({ select() { return this; }, lean: async () => [] }));
    const write = t.mock.method(Category, 'findOneAndUpdate', async (filter, update) => {
        if (update.$set.isDeleting) {
            assert.deepEqual(filter.slug, { $ne: food.slug });
            return null;
        }
        return food;
    });
    assert.equal((await call(createCategory, { title: 'Restaurant Food' })).code, 409);
    assert.equal((await call(updateCategory, { isActive: false })).code, 409);
    assert.equal(write.mock.callCount(), 0);
    assert.equal((await call(deleteCategory)).code, 409);
    const res = await call(updateCategory, { title: 'الوجبات', variantAttributes: [{ key: 'bread', name: 'الخبز' }] });
    assert.equal(res.code, 200);
    const updates = write.mock.calls[1].arguments[1].$set;
    assert.equal(updates.slug, undefined);
    assert.equal(updates.title, 'الوجبات');
    assert.equal(updates.variantAttributes.length, 3);
});

test('restaurant creates simple meals and options with automatic reservation and no stock', async t => {
    t.mock.method(Category, 'findOneAndUpdate', (filter, update) => {
        assert.deepEqual(filter, { slug: food.slug, isActive: true, isDeleting: { $ne: true } });
        assert.equal(update.$inc.assignmentCount, 1);
        return { select: async () => food };
    });
    const release = t.mock.method(service, 'releaseCategoryReservation', async () => {});
    const save = t.mock.method(service, 'createProductWithVariants', async product => product);
    t.mock.method(Variant, 'find', async () => []);
    const submit = body => call(createProduct, body, { uploadedImages: ['cover'] });
    assert.equal((await submit({ price: 10 })).code, 201);
    assert.equal((await submit({ variants: [
        { price: 10, attributes: { size: 'صغير', flavor: 'حار' } },
        { price: 15, attributes: { size: 'كبير', flavor: 'حار' } },
    ] })).code, 201);
    assert.equal((await submit({ variants: [{ price: 10, attributes: { color: 'red' } }] })).code, 400);
    assert.equal(save.mock.callCount(), 2);
    assert.equal(save.mock.calls[1].arguments[1].length, 2);
    for (const { arguments: [product, variants] } of save.mock.calls) {
        assert.equal(product.categoryId, food._id);
        for (const variant of variants) assert.equal('stock' in variant, false);
    }
    assert.deepEqual(release.mock.calls.map(c => c.arguments[0]), [food._id, food._id, food._id]);
});

test('general stores cannot reserve food and a missing food category blocks restaurant creation', async t => {
    const reserve = t.mock.method(Category, 'findOneAndUpdate', () => ({ select: async () => null }));
    assert.equal(await service.reserveActiveCategory(food._id), null);
    assert.deepEqual(reserve.mock.calls[0].arguments[0].slug, { $ne: food.slug });
    assert.equal((await call(createProduct, { price: 10 })).code, 409);
});

test('restaurant edits cannot clear or replace the assigned category', async t => {
    t.mock.method(Product, 'findOne', async () => ({ categoryId: food._id }));
    t.mock.method(Variant, 'find', async () => []);
    const update = t.mock.method(service, 'updateProduct', async product => product);
    assert.equal((await call(updateProduct, { title: 'وجبة', categoryId: null })).code, 200);
    assert.equal(update.mock.calls[0].arguments[1].categoryId, undefined);
    assert.equal((await call(updateProduct, { categoryId: food._id })).code, 400);
    assert.equal(update.mock.callCount(), 1);
});

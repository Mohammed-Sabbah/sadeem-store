const test = require('node:test');
const assert = require('node:assert/strict');
const Category = require('../models/Category');
const Product = require('../models/Product');
const Store = require('../models/Store');
const { deleteCategory } = require('../controllers/categoryController');
const id = '6ad272d11340fa558ca45dca';

for (const reference of ['store', 'product', 'none', 'lookup error']) {
    test('category deletion with ' + reference, async t => {
        t.mock.method(Category, 'findOneAndUpdate', async () => ({ _id: id }));
        const unlock = t.mock.method(Category, 'updateOne', async () => ({ matchedCount: 1 }));
        const remove = t.mock.method(Category, 'findOneAndDelete', () => ({ select: async () => ({ _id: id }) }));
        t.mock.method(Product, 'exists', async () => reference === 'product');
        t.mock.method(Store, 'exists', async filter => {
            assert.deepEqual(filter, { categoryId: id });
            if (reference === 'lookup error') throw new Error('lookup failed');
            return reference === 'store';
        });
        const res = { status(code) { this.code = code; return this; }, json(data) { this.data = data; } };
        let failure;
        await deleteCategory({ params: { id } }, res, err => { failure = err; });
        if (reference === 'lookup error') assert.equal(failure.message, 'lookup failed');
        else assert.equal(res.code, reference === 'none' ? 200 : 409);
        if (reference === 'store') assert.match(res.data.msg, /متجر/);
        assert.equal(remove.mock.callCount(), reference === 'none' ? 1 : 0);
        assert.equal(unlock.mock.callCount(), reference === 'none' ? 0 : 1);
    });
}

test('seller registration checks the category in its transaction before saving the store', async t => {
    const session = {};
    t.mock.method(require('../config/db'), 'withMongoTransaction', callback => callback(session));
    t.mock.method(require('../services/user.service'), 'findRegistrationConflict', async () => null);
    t.mock.method(require('../services/user.service'), 'createUserWithWallet', async () => ({ _id: 'seller' }));
    t.mock.method(require('bcryptjs'), 'hash', async () => 'hash');
    const create = t.mock.method(Store, 'create', async () => { throw new Error('unexpected store'); });
    t.mock.method(Category, 'updateOne', async (filter, update, options) => {
        assert.equal(options.session, session);
        assert.deepEqual(filter, { _id: id, slug: { $ne: 'restaurant-food' }, isDeleting: { $ne: true } });
        assert.deepEqual(update, { $currentDate: { updatedAt: true } });
        return { matchedCount: 0 };
    });
    const { registerSeller } = require('../controllers/authController');
    let failure;
    await registerSeller({ body: { user: {}, store: { categoryId: id } } }, {}, err => { failure = err; });
    assert.equal(failure.statusCode, 409);
    assert.equal(create.mock.callCount(), 0);
});

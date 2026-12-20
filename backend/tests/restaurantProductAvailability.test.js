const test = require('node:test');
const assert = require('node:assert/strict');
const Category = require('../models/Category');
const Product = require('../models/Product');
const Store = require('../models/Store');
const User = require('../models/User');
const Variant = require('../models/Variant');
const { getPublicProducts, getPublicProduct } = require('../controllers/productController');

function mockCatalog(t, store) {
    const product = { _id: 'product' };
    const query = {
        populate({ path, select, match }) {
            if (path === 'categoryId') product.categoryId = store.storeType === 'restaurant' ? null : 'category';
            if (path === 'storeId') {
                assert.equal(match.isTemporarilyPaused, undefined);
                const fields = select.split(' ');
                product.storeId = Object.fromEntries(Object.entries(store).filter(([key]) => fields.includes(key)));
            }
            return this;
        },
        sort() { return this; },
        skip() { return this; },
        limit() { return [product]; },
        then(resolve) { resolve(product); },
    };
    for (const model of [User, Store, Category]) {
        t.mock.method(model, 'find', () => ({ distinct: async () => ['id'] }));
    }
    t.mock.method(Store, 'distinct', async () => store.storeType === 'restaurant' ? ['id'] : []);
    t.mock.method(Product, 'distinct', async () => [product._id]);
    t.mock.method(Product, 'find', () => query);
    t.mock.method(Product, 'findOne', () => query);
    t.mock.method(Product, 'countDocuments', async () => 1);
    t.mock.method(User, 'exists', async () => true);
    t.mock.method(Variant, 'exists', async () => true);
    t.mock.method(Variant, 'distinct', async () => [product._id]);
    t.mock.method(Variant, 'find', () => {
        const result = Promise.resolve([{ productId: product._id, stock: 5 }]);
        result.sort = () => result;
        return result;
    });
}

for (const [name, handler] of [['list', getPublicProducts], ['detail', getPublicProduct]]) {
    test('public product ' + name + ' reflects restaurant pause and current hours without hiding products', async t => {
        t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-01-01T10:00:00Z') });
        const store = { storeType: 'restaurant', openingTime: '09:00', closingTime: '18:00', isTemporarilyPaused: true };
        mockCatalog(t, store);
        const res = {
            status(code) { assert.equal(code, 200); return this; },
            json(data) { return data.product || data.products[0]; },
        };
        const load = () => handler({ params: { id: 'product' }, query: {} }, res, err => { throw err; });
        const paused = await load();
        assert.equal(paused.storeId.isOpen, false);
        assert.equal(paused.variants[0].stock, undefined);
        store.isTemporarilyPaused = false;
        assert.equal((await load()).storeId.isOpen, true);
        store.openingTime = '15:00';
        assert.equal((await load()).storeId.isOpen, false);

        store.storeType = 'general';
        store.isTemporarilyPaused = true;
        const general = await load();
        assert.equal(general.storeId.isOpen, undefined);
        assert.equal(general.storeId.isTemporarilyPaused, undefined);
        assert.equal(general.variants[0].stock, 5);
    });
}

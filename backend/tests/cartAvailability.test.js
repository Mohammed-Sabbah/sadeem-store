const test = require('node:test');
const assert = require('node:assert/strict');
const Cart = require('../models/Cart');
const Category = require('../models/Category');
const Product = require('../models/Product');
const Store = require('../models/Store');
const User = require('../models/User');
const Variant = require('../models/Variant');
const { getCart } = require('../services/cart.service');

for (const storeType of ['general', 'restaurant']) {
    test(storeType + ' cart reflects pause and resume without changing items or revision', async t => {
        t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-01-01T10:00:00Z') });
        const restaurant = storeType === 'restaurant';
        const active = { status: 'active', approveStatus: 'approved' };
        const store = {
            ...active, _id: 'store', ownerId: 'seller', storeType, isTemporarilyPaused: true,
            ...(restaurant && { openingTime: '09:00', closingTime: '18:00' }),
        };
        const product = { ...active, _id: 'product', storeId: store._id, categoryId: 'category' };
        const variant = {
            ...active, _id: 'variant', productId: product._id, price: 12,
            ...(!restaurant && { stock: 3, reservedStock: 1 }),
        };
        const cart = { userId: 'buyer', revision: 7, items: [{ variantId: variant._id, quantity: 2 }] };
        const original = structuredClone(cart);
        t.mock.method(Cart, 'init', async () => {});
        t.mock.method(Cart, 'findOneAndUpdate', async () => cart);
        t.mock.method(User, 'find', () => ({ distinct: async () => [store.ownerId] }));
        for (const [model, rows] of [
            [Store, [store]], [Product, [product]], [Variant, [variant]],
            [Category, restaurant ? [] : [{ _id: 'category' }]],
        ]) {
            t.mock.method(model, 'find', () => ({ lean: async () => rows }));
        }

        async function load() {
            const result = await getCart(cart.userId);
            assert.deepEqual(cart, original);
            assert.equal(result.revision, original.revision);
            assert.equal(result.items.length, 1);
            const [item] = result.items;
            assert.equal(item.variantId, variant._id);
            assert.equal(item.quantity, 2);
            assert.equal(item.product.id, product._id);
            assert.equal(item.product.price, 12);
            return item;
        }

        const paused = await load();
        assert.equal(paused.product.inStock, false);
        assert.equal(paused.unavailableReason, restaurant
            ? 'المطعم مغلق حاليًا'
            : 'المتجر متوقف مؤقتاً عن استقبال الطلبات.');
        store.isTemporarilyPaused = false;
        const open = await load();
        assert.equal(open.product.inStock, true);
        assert.equal(open.unavailableReason, undefined);
        if (restaurant) {
            store.closingTime = '11:00';
            assert.equal((await load()).unavailableReason, 'المطعم مغلق حاليًا');
        } else {
            variant.stock = 2;
            assert.equal((await load()).unavailableReason, 'الكمية المتاحة 1');
        }
    });
}

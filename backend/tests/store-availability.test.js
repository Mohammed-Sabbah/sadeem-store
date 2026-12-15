const test = require('node:test');
const assert = require('node:assert/strict');
const Store = require('../models/Store');
const User = require('../models/User');
const Variant = require('../models/Variant');
const Product = require('../models/Product');
const Category = require('../models/Category');
const regionService = require('../services/region.service');
const deliveryService = require('../services/delivery.service');
const walletIdempotency = require('../services/walletIdempotency');
const { PAYMENT_METHODS } = require('../constants/enums');

const session = { transaction: true };
const subtotal = 20;
const stores = [
  { _id: 'one', ownerId: 'seller-one', address: { region: 'gaza' } },
  { _id: 'two', ownerId: 'seller-two', address: { region: 'gaza' }, isTemporarilyPaused: true },
];
const items = stores.map(({ _id }) => ({ variantId: _id, quantity: 1 }));
const deliveryAddress = { region: 'gaza' };

regionService.assertRegionsAreActive = async () => {};
regionService.assertStoresHaveActiveRegions = async () => {};
walletIdempotency.withWalletIdempotency = async (_request, checkout) => checkout(session);
const reachedDeliveryFees = new Error('reached delivery fee calculation');
deliveryService.calculateDeliveryFee = async () => { throw reachedDeliveryFees; };

const { calculateOrderTotal, createOrder, finalizeJawwalPaidOrder } = require('../services/order.service');
const { toggleStoreStatus } = require('../controllers/storeController');

function stubCheckoutModels(t) {
  t.mock.method(Variant, 'findOne', ({ _id }) => ({
    session: async () => ({ _id, productId: _id, price: 10, stock: 2 }),
  }));
  t.mock.method(Product, 'findOne', ({ _id }) => ({
    session: async () => ({ _id, storeId: _id, title: 'Product', categoryId: 'category' }),
  }));
  t.mock.method(Category, 'findOne', () => ({ session: async () => ({}) }));
  t.mock.method(User, 'countDocuments', () => ({ session: async () => stores.length }));
  t.mock.method(Store, 'find', () => ({
    select(fields) {
      assert.match(fields, /\bisTemporarilyPaused\b/);
      return this;
    },
    session() { return this; },
    lean: async () => stores,
  }));
}

test('a paused store blocks quotes and new checkout even when it is the second store', async (t) => {
  stubCheckoutModels(t);
  const paused = { statusCode: 409, message: 'Store is temporarily paused' };
  await assert.rejects(calculateOrderTotal({ items, deliveryAddress }), paused);
  for (const paymentMethod of [PAYMENT_METHODS.WALLET, PAYMENT_METHODS.JAWWALPAY]) {
    await assert.rejects(createOrder({
      userId: 'buyer', ownerId: 'buyer', items, deliveryAddress, expectedSubtotal: subtotal, paymentMethod,
    }), paused);
  }
  await assert.rejects(finalizeJawwalPaidOrder({
    payment: { checkoutPayload: { items, deliveryAddress, expectedSubtotal: subtotal } },
    session,
  }), (error) => error === reachedDeliveryFees);
});

test('seller toggle updates the temporary pause field on their active store', async (t) => {
  const res = {
    status(code) { this.code = code; return this; },
    json(body) { this.body = body; return this; },
  };
  t.mock.method(Store, 'findOneAndUpdate', async (filter, change) => {
    assert.deepEqual(filter, {
      _id: 'store', ownerId: 'seller', isDeleted: false, approveStatus: 'approved', status: 'active',
    });
    assert.deepEqual(change, { $set: { isTemporarilyPaused: true } });
    return {
      toObject: () => ({ status: 'active', isTemporarilyPaused: true }),
    };
  });
  await toggleStoreStatus(
    { params: {}, body: {}, store: { _id: 'store' }, user: { _id: 'seller' } },
    res,
    assert.ifError,
  );
  assert.equal(res.code, 200);
  assert.deepEqual(res.body.store, { status: 'active', isTemporarilyPaused: true });
});

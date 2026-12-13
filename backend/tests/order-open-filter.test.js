const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const Order = require('../models/order.model');
const { listOrders } = require('../services/order.service');
const { validateListOrders, validateStoreListOrders } = require('../schemas/orderSchema');
const { ORDER_STATUS_VALUES } = require('../constants/enums');

const store = new mongoose.Types.ObjectId();
const otherStore = new mongoose.Types.ObjectId();
const actor = { id: 'seller', _id: new mongoose.Types.ObjectId(), role: 'seller' };
const open = ORDER_STATUS_VALUES.filter(status => !['delivered', 'cancelled'].includes(status));
const data = [
  ...Array.from({ length: 11 }, (_, i) => ({ storeId: store, status: open[i % open.length] })),
  { storeId: store, status: 'delivered' }, { storeId: store, status: 'cancelled' },
  { storeId: otherStore, status: 'pending' },
];

async function validate(middlewares, status) {
  const req = { query: { status } };
  const res = { status(code) { this.code = code; return this; }, json(value) { this.body = value; return this; } };
  for (const middleware of middlewares) {
    let next = false;
    await middleware(req, res, () => { next = true; });
    if (!next) break;
  }
  return res.code;
}

test('only the seller validator accepts the grouped status', async () => {
  assert.equal(await validate(validateStoreListOrders, 'open'), undefined);
  assert.equal(await validate(validateListOrders, 'open'), 400);
  assert.equal(await validate(validateStoreListOrders, 'invalid'), 400);
  assert.equal(await validate(validateListOrders, 'delivered'), undefined);
});

test('open filtering scopes store before count and pagination in both query branches', async () => {
  const original = { find: Order.find, aggregate: Order.aggregate, count: Order.countDocuments };
  let captured;
  const match = query => data.filter(item => String(item.storeId) === String(query.storeId) &&
    (query.status?.$in ? query.status.$in.includes(item.status) : !query.status || item.status === query.status));
  Order.countDocuments = async query => { assert.deepEqual(query, captured); return match(query).length; };
  Order.find = query => {
    captured = query;
    const chain = { sort() { return this; }, skip(value) { this.offset = value; return this; }, limit(value) { this.size = value; return this; }, populate() { return this; }, async lean() { return match(query).slice(this.offset, this.offset + this.size); } };
    return chain;
  };
  Order.aggregate = async pipeline => {
    captured = pipeline[0].$match;
    const skip = pipeline.find(stage => '$skip' in stage).$skip;
    const limit = pipeline.find(stage => '$limit' in stage).$limit;
    return match(captured).slice(skip, skip + limit);
  };
  try {
    for (const sortBy of ['createdAt', 'totalAmount']) {
      const result = await listOrders({ actor, storeId: store, page: 2, limit: 10, sortBy }, { sellerOpenStatus: true });
      assert.deepEqual(captured.status, { $in: open });
      assert.equal(result.pagination.totalOrders, 11);
      assert.equal(result.pagination.totalPages, 2);
      assert.equal(result.orders.length, 1);
      assert.equal(result.pagination.hasNextPage, false);
    }
    const exact = await listOrders({ actor, storeId: store, status: 'delivered' });
    assert.equal(captured.status, 'delivered');
    assert.equal(exact.pagination.totalOrders, 1);
    await assert.rejects(listOrders({ actor, storeId: store, status: 'open' }), { statusCode: 400 });
    await assert.rejects(listOrders({ actor: { ...actor, role: 'admin' } }, { sellerOpenStatus: true }), { statusCode: 400 });
  } finally {
    Order.find = original.find; Order.aggregate = original.aggregate; Order.countDocuments = original.count;
  }
});

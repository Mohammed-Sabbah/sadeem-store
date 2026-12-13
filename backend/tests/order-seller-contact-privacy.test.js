const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const Order = require('../models/order.model');
const OrderGroup = require('../models/OrderGroup.model');
const { listOrders, listOrder } = require('../services/order.service');

const storeId = new mongoose.Types.ObjectId();
const buyerId = new mongoose.Types.ObjectId();
const orderId = new mongoose.Types.ObjectId();
const orderGroupId = new mongoose.Types.ObjectId();

const buyerOrder = () => ({
  _id: orderId,
  orderGroupId,
  storeId,
  userId: { _id: buyerId, name: 'مشتري', phoneNumber: '0599000000' },
  deliveryAddress: 'شارع عمر المختار',
  deliveryPhone: '0598111111',
  status: 'pending',
  subtotal: 10,
});

const listChain = () => ({
  sort() { return this; },
  skip() { return this; },
  limit() { return this; },
  populate() { return this; },
  async lean() { return [buyerOrder()]; },
});

const detailChain = () => ({
  populate() { return this; },
  async lean() { return buyerOrder(); },
});

const groupChain = () => ({
  select() { return this; },
  async lean() { return [{ _id: orderGroupId, subtotal: 10 }]; },
});

test('seller order responses omit customer contact while other roles keep it', async () => {
  const original = {
    find: Order.find,
    count: Order.countDocuments,
    findOne: Order.findOne,
    groupFind: OrderGroup.find,
  };
  Order.find = listChain;
  Order.countDocuments = async () => 1;
  Order.findOne = detailChain;
  OrderGroup.find = groupChain;
  try {
    const sellerList = await listOrders({
      actor: { id: 'seller-1', _id: buyerId, role: 'seller' },
      storeId,
    });
    assert.equal(sellerList.orders[0].deliveryPhone, undefined);
    assert.equal(sellerList.orders[0].userId.phoneNumber, undefined);
    assert.equal(sellerList.orders[0].userId.name, 'مشتري');
    assert.equal(sellerList.orders[0].deliveryAddress, 'شارع عمر المختار');

    const sellerDetail = await listOrder({
      orderId,
      actor: { _id: buyerId, role: 'seller' },
      storeId,
    });
    assert.equal(sellerDetail.deliveryPhone, undefined);
    assert.equal(sellerDetail.userId.phoneNumber, undefined);
    assert.equal(sellerDetail.userId.name, 'مشتري');

    const buyerDetail = await listOrder({
      orderId,
      actor: { _id: buyerId, role: 'user' },
    });
    assert.equal(buyerDetail.deliveryPhone, '0598111111');
    assert.equal(buyerDetail.userId.phoneNumber, '0599000000');
  } finally {
    Order.find = original.find;
    Order.countDocuments = original.count;
    Order.findOne = original.findOne;
    OrderGroup.find = original.groupFind;
  }
});

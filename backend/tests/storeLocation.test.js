const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const Store = require('../models/Store');
const Order = require('../models/order.model');
const { ORDER_STATUS, STORE_TYPE } = require('../constants/enums');
const { updateStoreProfile } = require('../services/store.service');

const storeId = 'a'.repeat(24);
const ownerId = 'b'.repeat(24);
const address = {
    region: 'central', city: 'deir_albalah', detailedAddress: 'Original address',
    coordinates: { lat: 31.4, lng: 34.35 }, isDefault: true,
};

function setup(t, open = true) {
    class TestSession {
        withTransaction(callback) { return callback(); }
        endSession = t.mock.fn();
    }
    const session = new TestSession();
    const start = t.mock.method(mongoose, 'startSession', async () => session);
    const read = t.mock.method(Store.collection, 'findOne', async (filter, options) => {
        assert.equal(String(filter._id), storeId);
        assert.equal(String(filter.ownerId), ownerId);
        assert.equal(filter.isDeleted, false);
        if (options.projection.address) assert.equal(options.session, session);
        return { address: structuredClone(address), storeType: STORE_TYPE.RESTAURANT, closingTime: '22:00' };
    });
    const check = t.mock.method(Order.collection, 'findOne', async (filter, options) => {
        assert.equal(String(filter.storeId), storeId);
        assert.deepEqual(filter.status.$nin.sort(), [ORDER_STATUS.CANCELLED, ORDER_STATUS.DELIVERED]);
        assert.equal(options.session, session);
        return open ? { _id: 'order' } : null;
    });
    const write = t.mock.method(Store.collection, 'findOneAndUpdate', async (filter, update, options) => {
        assert.equal(String(filter._id), storeId);
        assert.equal(String(filter.ownerId), ownerId);
        assert.equal(filter.isDeleted, false);
        if (update.$set.address) assert.equal(options.session, session);
        return { _id: filter._id, ...update.$set };
    });
    const save = (updates, storeType = STORE_TYPE.GENERAL) =>
        updateStoreProfile({ storeId, ownerId, storeType, updates });
    return { save, read, check, write, start, session };
}

test('open orders block changes to any pickup location field, including mixed profile edits', async t => {
    const { save, write, check, session } = setup(t);
    for (const change of [
        { region: 'other' }, { city: 'other' },
        { coordinates: { ...address.coordinates, lat: 31.41 } },
        { coordinates: { ...address.coordinates, lng: 34.36 } },
    ]) {
        for (const type of [STORE_TYPE.GENERAL, STORE_TYPE.RESTAURANT]) {
            await assert.rejects(save({ name: 'Updated', address: { ...address, ...change } }, type),
                { statusCode: 409 });
        }
    }
    assert.equal(check.mock.callCount(), 8);
    assert.equal(session.endSession.mock.callCount(), 8);
    assert.equal(write.mock.callCount(), 0);
});

test('open orders allow address text changes without moving the store', async t => {
    const { save, write } = setup(t);
    const next = { ...address, detailedAddress: 'Updated description' };
    delete next.isDefault;
    const result = await save({ address: next });
    assert.equal(result.address.detailedAddress, next.detailedAddress);
    assert.equal(result.address.isDefault, true);
    assert.equal(write.mock.callCount(), 1);
});

test('location can change after all orders are delivered or cancelled', async t => {
    const { save, check, write } = setup(t, false);
    const result = await save({ address: { ...address, city: 'other' } });
    assert.equal(result.address.city, 'other');
    assert.equal(check.mock.callCount(), 1);
    assert.equal(write.mock.callCount(), 1);
});

test('non-address edits skip location checks and transactions', async t => {
    const { save, start, read, check, write } = setup(t);
    await save({ name: 'Updated', description: 'New description', isTemporarilyPaused: true });
    assert.equal(start.mock.callCount(), 0);
    assert.equal(read.mock.callCount(), 0);
    assert.equal(check.mock.callCount(), 0);
    assert.equal(write.mock.calls[0].arguments[1].$set.address, undefined);
    await save({ openingTime: '09:00' }, STORE_TYPE.RESTAURANT);
    assert.equal(write.mock.calls[1].arguments[1].$set.openingTime, '09:00');
    assert.equal(check.mock.callCount(), 0);
    assert.equal(start.mock.callCount(), 0);
});

test('a failed order lookup leaves the entire profile untouched', async t => {
    const { save, check, write, session } = setup(t);
    check.mock.mockImplementation(async () => { throw new Error('Order lookup failed'); });
    await assert.rejects(save({ description: 'New', address: { ...address, city: 'other' } }),
        /Order lookup failed/);
    assert.equal(write.mock.callCount(), 0);
    assert.equal(session.endSession.mock.callCount(), 1);
});

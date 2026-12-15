const test = require('node:test');
const assert = require('node:assert/strict');
const { getOrderGroupStatus } = require('../services/deliveryTask.orderProgression.service');
const { ORDER_STATUS, ORDER_GROUP_STATUS } = require('../constants/enums');

test('getOrderGroupStatus handles all standard and partially cancelled OrderGroup states', () => {
    assert.equal(getOrderGroupStatus([]), null);

    // All cancelled
    assert.equal(
        getOrderGroupStatus([{ status: ORDER_STATUS.CANCELLED }, { status: ORDER_STATUS.CANCELLED }]),
        ORDER_GROUP_STATUS.CANCELLED
    );

    // Partial cancellation while remaining orders are pending
    assert.equal(
        getOrderGroupStatus([{ status: ORDER_STATUS.CANCELLED }, { status: ORDER_STATUS.PENDING }]),
        ORDER_GROUP_STATUS.PARTIALLY_CANCELLED
    );

    // Partial cancellation progresses through preparing, ready, collecting, collected, in_delivery, and delivered
    assert.equal(
        getOrderGroupStatus([{ status: ORDER_STATUS.CANCELLED }, { status: ORDER_STATUS.PREPARING }]),
        ORDER_GROUP_STATUS.PREPARING
    );
    assert.equal(
        getOrderGroupStatus([{ status: ORDER_STATUS.CANCELLED }, { status: ORDER_STATUS.READY }]),
        ORDER_GROUP_STATUS.READY
    );
    assert.equal(
        getOrderGroupStatus([{ status: ORDER_STATUS.CANCELLED }, { status: ORDER_STATUS.COLLECTING }]),
        ORDER_GROUP_STATUS.COLLECTING
    );
    assert.equal(
        getOrderGroupStatus([{ status: ORDER_STATUS.CANCELLED }, { status: ORDER_STATUS.COLLECTED }]),
        ORDER_GROUP_STATUS.COLLECTED
    );
    assert.equal(
        getOrderGroupStatus([{ status: ORDER_STATUS.CANCELLED }, { status: ORDER_STATUS.IN_DELIVERY }]),
        ORDER_GROUP_STATUS.IN_DELIVERY
    );
    assert.equal(
        getOrderGroupStatus([{ status: ORDER_STATUS.CANCELLED }, { status: ORDER_STATUS.DELIVERED }]),
        ORDER_GROUP_STATUS.DELIVERED
    );

    // Mixed active orders (one delivered, one in_delivery, one cancelled)
    assert.equal(
        getOrderGroupStatus([
            { status: ORDER_STATUS.CANCELLED },
            { status: ORDER_STATUS.DELIVERED },
            { status: ORDER_STATUS.IN_DELIVERY },
        ]),
        ORDER_GROUP_STATUS.IN_DELIVERY
    );

    // Standard non-cancelled orders
    assert.equal(
        getOrderGroupStatus([{ status: ORDER_STATUS.PENDING }, { status: ORDER_STATUS.PENDING }]),
        ORDER_GROUP_STATUS.PENDING
    );
    assert.equal(
        getOrderGroupStatus([{ status: ORDER_STATUS.DELIVERED }, { status: ORDER_STATUS.DELIVERED }]),
        ORDER_GROUP_STATUS.DELIVERED
    );
});

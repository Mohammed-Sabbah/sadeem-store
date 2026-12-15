const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

const DeliveryTask = require('../models/delivery.model');
const Order = require('../models/order.model');
const Store = require('../models/Store');
const Hub = require('../models/Hub.model');
const Transaction = require('../models/Transaction.model');
const { getDeliveryTask } = require('../services/deliveryTask.service');
const { getAllTransactions } = require('../services/transaction.service');
const { validateTransactionFilters } = require('../schemas/transactionSchema');

test('getDeliveryTask enriches driver customer name with order.deliveryRecipientName when present', async () => {
    const originalFindById = DeliveryTask.findById;
    const originalOrderFind = Order.find;
    const originalStoreFind = Store.find;
    const originalHubFind = Hub.find;

    const driverId = new mongoose.Types.ObjectId();
    const taskId = new mongoose.Types.ObjectId();
    const orderId = new mongoose.Types.ObjectId();
    const orderGroupId = new mongoose.Types.ObjectId();

    DeliveryTask.findById = async () => ({
        _id: taskId,
        driverId,
        type: 'LOCAL_DELIVERY',
        status: 'assigned',
        items: [{
            orderId,
            origin: { kind: 'HUB', regionId: 'central' },
            destination: { kind: 'CUSTOMER', regionId: 'central' },
            outcome: 'pending',
        }],
        toObject() {
            return {
                _id: taskId,
                driverId,
                type: 'LOCAL_DELIVERY',
                status: 'assigned',
                items: this.items,
            };
        },
    });
    Order.find = () => ({
        select() { return this; },
        populate() { return this; },
        async lean() {
            return [{
                _id: orderId,
                orderNumber: 'ORD-1001',
                orderGroupId,
                deliveryPhone: '0598111111',
                deliveryRecipientName: 'مستلم الهدية',
                userId: { name: 'المشتري الأصلي', phoneNumber: '0599000000' },
                items: [],
            }];
        },
    });
    Store.find = () => ({ select() { return this; }, populate() { return this; }, async lean() { return []; } });
    Hub.find = () => ({ select() { return this; }, async lean() { return []; } });

    try {
        const enriched = await getDeliveryTask({
            taskId,
            actor: { _id: driverId, role: 'driver', status: 'active' },
        });
        assert.equal(enriched.items[0].customer.name, 'مستلم الهدية');
        assert.equal(enriched.items[0].customer.phone, '0598111111');
    } finally {
        DeliveryTask.findById = originalFindById;
        Order.find = originalOrderFind;
        Store.find = originalStoreFind;
        Hub.find = originalHubFind;
    }
});

test('getAllTransactions supports comma-separated type filter and validator accepts deposit,withdrawal', async () => {
    const originalFind = Transaction.find;
    const originalCount = Transaction.countDocuments;
    const originalAgg = Transaction.aggregate;
    let capturedQuery = null;

    Transaction.find = (q) => {
        capturedQuery = q;
        return {
            sort() { return this; },
            populate() { return this; },
            skip() { return this; },
            limit() { return this; },
            async lean() { return []; },
        };
    };
    Transaction.countDocuments = async () => 0;
    Transaction.aggregate = async () => [];

    try {
        await getAllTransactions({ status: 'pending', type: 'deposit,withdrawal' }, { limit: 100 });
        assert.deepEqual(capturedQuery.type, { $in: ['deposit', 'withdrawal'] });
        assert.equal(capturedQuery.status, 'pending');

        const req = { query: { status: 'pending', type: 'deposit,withdrawal', limit: '100' } };
        const res = {
            statusCode: 200,
            status(code) { this.statusCode = code; return this; },
            json(payload) { this.payload = payload; return this; },
        };
        let nextCalled = false;
        for (const mw of validateTransactionFilters) {
            await mw(req, res, () => { nextCalled = true; });
        }
        assert.equal(res.statusCode, 200);
        assert.equal(nextCalled, true);
    } finally {
        Transaction.find = originalFind;
        Transaction.countDocuments = originalCount;
        Transaction.aggregate = originalAgg;
    }
});

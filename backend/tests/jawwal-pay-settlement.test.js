const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const mongoose = require('mongoose');

const Cart = require('../models/Cart');
const Variant = require('../models/Variant');
const JawwalPayment = require('../models/JawwalPayment.model');
const { consumeCart } = require('../services/cart.service');
const { convertJawwalReservation } = require('../services/jawwalPayPayment.service');

test('validateOrderItems allows own active Jawwal Pay reservation and blocks oversell', async () => {
    const code = fs.readFileSync(
        path.join(__dirname, '../services/order.service.js'),
        'utf8'
    );
    const slice = code.slice(
        code.indexOf('const validateOrderItems ='),
        code.indexOf('const divideByStore =')
    );

    const variantDoc = {
        _id: '507f1f77bcf86cd799439011',
        productId: '507f1f77bcf86cd799439012',
        stock: 1,
        reservedStock: 1,
        price: 25,
        attributes: {},
    };
    const model = (doc) => ({
        findOne: () => ({
            session: async () => doc,
        }),
    });

    const validateOrderItems = vm.runInNewContext(
        `${slice}; validateOrderItems`,
        {
            Variant: model(variantDoc),
            Product: model({
                _id: '507f1f77bcf86cd799439012',
                categoryId: '507f1f77bcf86cd799439013',
                storeId: '507f1f77bcf86cd799439014',
                title: 'Test Product',
            }),
            Category: model({ _id: '507f1f77bcf86cd799439013', isActive: true }),
            Store: { exists: () => ({ session: async () => false }) },
            STATUS: { ACTIVE: 'active' },
            APPROVE_STATUS: { APPROVED: 'approved' },
            STORE_TYPE: { RESTAURANT: 'restaurant' },
            error: (msg) => new Error(msg),
            isMoneyAmount: () => true,
            roundMoney: (x) => x,
        }
    );

    const items = [{ variantId: variantDoc._id, quantity: 1 }];

    // Without own reservation, stock=1 and reservedStock=1 must fail
    await assert.rejects(() => validateOrderItems(items, null), /Insufficient Stock/);

    // With own reservation of 1, last unit is accepted
    const ownMap = new Map([[variantDoc._id, 1]]);
    const res = await validateOrderItems(items, null, { reservedQuantitiesByVariantId: ownMap });
    assert.equal(res.orderItems.length, 1);

    // If another buyer also holds a reservation (reservedStock=2), must reject
    variantDoc.reservedStock = 2;
    await assert.rejects(
        () => validateOrderItems(items, null, { reservedQuantitiesByVariantId: ownMap }),
        /Insufficient Stock/
    );
});

test('consumeCart ignores revision mismatch only during paid settlement', async () => {
    const originalFindOne = Cart.findOne;
    const originalUpdateOne = Cart.updateOne;
    const userId = new mongoose.Types.ObjectId();
    const variantId = new mongoose.Types.ObjectId();
    let updatedFilter = null;
    let updatedSet = null;

    Cart.findOne = () => ({
        session: () => ({
            lean: async () => ({
                userId,
                revision: 9,
                items: [
                    { variantId, quantity: 2 },
                    { variantId: new mongoose.Types.ObjectId(), quantity: 1 },
                ],
            }),
        }),
    });
    Cart.updateOne = async (filter, update) => {
        updatedFilter = filter;
        updatedSet = update;
        return { modifiedCount: 1 };
    };

    try {
        await assert.rejects(
            () => consumeCart(userId, [{ variantId, quantity: 2 }], 5, null),
            (err) => err.statusCode === 409
        );

        await consumeCart(
            userId,
            [{ variantId, quantity: 2 }],
            5,
            null,
            { ignoreRevisionMismatch: true }
        );
        assert.equal(updatedFilter.revision, 9);
        assert.equal(updatedSet.$set.items.length, 1);
        assert.equal(updatedSet.$inc.revision, 1);
    } finally {
        Cart.findOne = originalFindOne;
        Cart.updateOne = originalUpdateOne;
    }
});

test('convertJawwalReservation handles both active and previously released reservations', async () => {
    const originalPaymentFindOne = JawwalPayment.findOne;
    const originalVariantFindOneAndUpdate = Variant.findOneAndUpdate;
    const paymentId = new mongoose.Types.ObjectId();
    const variantId = new mongoose.Types.ObjectId();
    const productId = new mongoose.Types.ObjectId();

    const calls = [];
    let currentPayment = null;

    JawwalPayment.findOne = () => ({
        session: async () => currentPayment,
    });
    Variant.findOneAndUpdate = async (filter, update) => {
        calls.push({ filter, update });
        return { _id: variantId };
    };

    try {
        currentPayment = {
            _id: paymentId,
            reservationConvertedAt: null,
            reservationReleasedAt: null,
            save: async () => currentPayment,
        };
        await convertJawwalReservation({
            paymentId,
            orderItems: [{ variantId, productId, quantity: 2 }],
            session: null,
        });
        assert.deepEqual(calls[0].update.$inc, { stock: -2, reservedStock: -2 });
        assert.ok(currentPayment.reservationConvertedAt);

        calls.length = 0;
        currentPayment = {
            _id: paymentId,
            reservationConvertedAt: null,
            reservationReleasedAt: new Date(),
            save: async () => currentPayment,
        };
        await convertJawwalReservation({
            paymentId,
            orderItems: [{ variantId, productId, quantity: 2 }],
            session: null,
        });
        assert.deepEqual(calls[0].update.$inc, { stock: -2 });
        assert.ok(calls[0].filter.$expr);
    } finally {
        JawwalPayment.findOne = originalPaymentFindOne;
        Variant.findOneAndUpdate = originalVariantFindOneAndUpdate;
    }
});

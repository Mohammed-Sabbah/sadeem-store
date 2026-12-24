const test = require('node:test');
const assert = require('node:assert/strict');
const Product = require('../models/Product');
const Variant = require('../models/Variant');
const User = require('../models/User');
const Review = require('../models/Review.model');
const Order = require('../models/order.model');
const { STATUS, APPROVE_STATUS, ORDER_STATUS, STORE_TYPE, ROLE } = require('../constants/enums');
const { getProductReviews, getProductReviewStatus } = require('../services/review.service');

const productId = '111111111111111111111111';
const userId = '222222222222222222222222';
const orderId = '333333333333333333333333';

function query(result) {
    return {
        select() { return this; },
        populate() { return this; },
        sort() { return this; },
        skip() { return this; },
        limit() { return this; },
        async lean() { return result; },
        then(resolve, reject) { return Promise.resolve(result).then(resolve, reject); },
    };
}

test('public reviews use the storefront visibility gates before reading comments', async (t) => {
    const product = {
        _id: productId,
        categoryId: {},
        storeId: { ownerId: userId, storeType: STORE_TYPE.GENERAL },
        ratingAverage: 4,
        ratingCount: 1,
    };
    let row = null;
    let hasVariant = true;
    let hasOwner = true;
    t.mock.method(Product, 'findOne', (filter) => {
        assert.deepEqual(filter, {
            _id: productId, isDeleted: false, status: STATUS.ACTIVE, approveStatus: APPROVE_STATUS.APPROVED,
        });
        return query(row);
    });
    t.mock.method(Variant, 'exists', async (filter) => {
        assert.equal(filter.productId, productId);
        assert.equal(filter.status, STATUS.ACTIVE);
        assert.equal(filter.approveStatus, APPROVE_STATUS.APPROVED);
        if (row.storeId.storeType === STORE_TYPE.GENERAL) {
            assert.deepEqual(filter.stock, { $gt: 0 });
        } else {
            assert.deepEqual(filter.$or[1], { productId: { $in: [productId] } });
        }
        return hasVariant;
    });
    t.mock.method(User, 'exists', async (filter) => {
        assert.deepEqual(filter, { _id: userId, role: ROLE.SELLER, status: STATUS.ACTIVE, isDeleted: false });
        return hasOwner;
    });
    const comments = t.mock.method(Review, 'find', () => query([{ rating: 4 }]));
    t.mock.method(Review, 'countDocuments', async () => 1);
    await assert.rejects(getProductReviews(productId), { statusCode: 404 });
    row = { ...product, categoryId: null };
    await assert.rejects(getProductReviews(productId), { statusCode: 404 });
    row = { ...product, storeId: null };
    await assert.rejects(getProductReviews(productId), { statusCode: 404 });
    row = product;
    hasVariant = false;
    await assert.rejects(getProductReviews(productId), { statusCode: 404 });
    hasVariant = true;
    hasOwner = false;
    await assert.rejects(getProductReviews(productId), { statusCode: 404 });
    assert.equal(comments.mock.callCount(), 0);
    hasOwner = true;
    assert.deepEqual((await getProductReviews(productId)).rating, { average: 4, count: 1 });
    row = { ...product, categoryId: null, storeId: { ...product.storeId, storeType: STORE_TYPE.RESTAURANT } };
    assert.deepEqual((await getProductReviews(productId)).reviews, [{ rating: 4 }]);
});

test('a customer status lookup prefers their existing review and filters eligible orders by active matching item', async (t) => {
    const existing = { productId, rating: 4 };
    let review = existing;
    let order = null;
    let hasProduct = true;
    t.mock.method(Review, 'findOne', (filter) => {
        assert.deepEqual(filter, { productId, userId });
        return query(review);
    });
    const orders = t.mock.method(Order, 'findOne', (filter) => {
        assert.deepEqual(filter, {
            userId, status: ORDER_STATUS.DELIVERED, cancelledAt: null,
            items: { $elemMatch: { productId, status: STATUS.ACTIVE } },
        });
        return query(order);
    });
    t.mock.method(Product, 'exists', async () => hasProduct);
    assert.deepEqual(await getProductReviewStatus({ productId, userId }), { status: 'reviewed', review: existing });
    assert.equal(orders.mock.callCount(), 0);
    review = null;
    assert.deepEqual(await getProductReviewStatus({ productId, userId }), { status: 'ineligible' });
    order = { _id: orderId };
    assert.deepEqual(await getProductReviewStatus({ productId, userId }), { status: 'eligible', orderId });
    hasProduct = false;
    assert.deepEqual(await getProductReviewStatus({ productId, userId }), { status: 'ineligible' });
});

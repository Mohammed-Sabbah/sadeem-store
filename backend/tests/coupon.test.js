const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeCode, calculateDiscount, allocateDiscount, remainingDiscount } = require('../utils/coupon');
const Coupon = require('../models/Coupon.model');
const { Types } = require('mongoose');

test('coupon identity, percentage and conditional ownership', async () => {
    assert.equal(normalizeCode(' ahmad10 '), 'AHMAD10');
    for (const value of [['A', 'B'], 'A B', ' ', { code: 'A' }]) assert.throws(() => normalizeCode(value));
    const base = { code: 'S', type: 'general', discountPercentage: 10, createdBy: new Types.ObjectId() };
    await new Coupon(base).validate();
    for (const bad of [{ fixedRewardAmount: 0 }, { type: 'influencer' }, { discountPercentage: 0 },
        { discountPercentage: 101 }, { type: 'influencer', influencerId: base.createdBy, fixedRewardAmount: -1 }]) {
        await assert.rejects(new Coupon({ ...base, ...bad }).validate());
    }
});

test('gross products only, limits, no zero payment', () => {
    const c = { code: 'S', discountPercentage: 10 };
    assert.equal(calculateDiscount(c, 100, 5).totalAmount, 95);
    assert.equal(calculateDiscount({ ...c, maximumDiscountAmount: 7 }, 100, 5).totalAmount, 98);
    assert.throws(() => calculateDiscount({ ...c, minimumOrderAmount: 101 }, 100, 5));
    assert.throws(() => calculateDiscount({ ...c, discountPercentage: 100 }, 100, 0));
    assert.equal(calculateDiscount(c, 0.15, 5).couponDiscountAmount, 0.02);
});

test('frozen discount allocations conserve every agora after cancellation', () => {
    for (let i = 1; i <= 100; i++) {
        const items = [60, 40, 0.11].map((subtotal, variantId) => ({ variantId, subtotal, quantity: 1 }));
        const allocations = allocateDiscount(items, 100.11, i);
        assert.equal(remainingDiscount({ allocations }, items), i);
        assert.equal(remainingDiscount({ allocations }, items.slice(0, 1)), allocations[0].variantId === 0
            ? allocations[0].discountAmount : allocations.find(a => a.variantId === 0).discountAmount);
    }
});

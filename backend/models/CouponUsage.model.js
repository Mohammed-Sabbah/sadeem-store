const mongoose = require('mongoose');
const { ObjectId } = mongoose.Schema.Types;
const snapshot = new mongoose.Schema({
    code: { type: String, required: true },
    discountPercentage: Number,
    discountMethod: String,
    discountAmount: Number,
    eligibleSubtotal: Number,
    productsDiscount: Number,
    deliveryDiscount: Number,
    fixedRewardAmount: { type: Number, min: 0 },
    originalSubtotal: { type: Number, required: true },
    originalDeliveryFee: { type: Number, required: true },
    originalDiscountAmount: { type: Number, required: true },
    originalTotalAmount: { type: Number, required: true },
    allocations: [new mongoose.Schema({
        eligible: Boolean, storeId: ObjectId,
        variantId: { type: ObjectId, required: true },
        quantity: { type: Number, required: true },
        grossAmount: { type: Number, required: true },
        discountAmount: { type: Number, required: true },
    }, { _id: false })],
}, { _id: false });

const usage = new mongoose.Schema({
    couponId: { type: ObjectId, ref: 'Coupon', required: true, immutable: true },
    userId: { type: ObjectId, ref: 'User', required: true, immutable: true },
    type: { type: String, required: true, enum: ['general', 'influencer'], immutable: true },
    influencerId: { type: ObjectId, ref: 'User', immutable: true },
    orderGroupId: { type: ObjectId, ref: 'OrderGroup' },
    jawwalPaymentId: { type: ObjectId, ref: 'JawwalPayment', immutable: true },
    status: { type: String, enum: ['reserved', 'used', 'released'], default: 'reserved', required: true },
    firstOrder: { type: Boolean, immutable: true },
    singleUse: { type: Boolean, immutable: true },
    reservedAt: { type: Date, default: Date.now, immutable: true },
    usedAt: Date,
    releasedAt: Date,
    snapshot: { type: snapshot, required: true, immutable: true },
    rewardTransactionId: { type: ObjectId, ref: 'Transaction' },
}, { timestamps: true });

for (const field of ['orderGroupId', 'jawwalPaymentId']) {
    usage.index({ [field]: 1 }, { unique: true, partialFilterExpression: { [field]: { $type: 'objectId' } } });
}
// Release frees the slot without deleting history. MongoDB 6+.
const occupied = { $in: ['reserved', 'used'] };
usage.index({ userId: 1 }, {
    unique: true, partialFilterExpression: { type: 'influencer', status: occupied },
});
usage.index({ userId: 1, firstOrder: 1 }, {
    unique: true, partialFilterExpression: { firstOrder: true, status: occupied },
});
usage.index({ userId: 1, couponId: 1, singleUse: 1 }, {
    unique: true, partialFilterExpression: { singleUse: true, status: occupied },
});
usage.index({ couponId: 1, userId: 1, status: 1 });
usage.index({ influencerId: 1, createdAt: -1 });
usage.index({ couponId: 1, status: 1, createdAt: -1 });
module.exports = mongoose.model('CouponUsage', usage);
